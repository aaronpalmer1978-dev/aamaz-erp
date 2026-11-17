-- Stage 2: tenant-scoped stocktake profiles, immutable submissions and guarded
-- location/variant-aware review and posting RPCs.
BEGIN;

CREATE FUNCTION public.aamaz_stocktake_actor(
  p_business_id uuid,p_action text,p_approval boolean DEFAULT false
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=(SELECT auth.uid()); v_role text;
BEGIN
  SELECT m.role INTO v_role FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active AND b.is_active FOR SHARE OF m,b;
  IF v_actor IS NULL OR v_role IS NULL THEN RAISE EXCEPTION 'Active business membership required' USING ERRCODE='42501'; END IF;
  IF p_approval AND v_role NOT IN ('owner','admin') THEN
    RAISE EXCEPTION 'Owner/Admin stocktake approval required' USING ERRCODE='42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products',p_action) THEN
    RAISE EXCEPTION 'Stocktake permission required' USING ERRCODE='42501';
  END IF;
  RETURN v_actor;
END;
$$;

CREATE FUNCTION public.aamaz_stocktake_reserved_quantity(
  p_business_id uuid,p_inventory_item_id uuid,p_location_id uuid
) RETURNS numeric LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce((SELECT sum(l.reserved_quantity-l.fulfilled_quantity-l.released_quantity)
      FROM public.business_sales_order_lines l WHERE l.business_id=p_business_id
        AND l.inventory_item_id=p_inventory_item_id AND l.location_id=p_location_id),0)
    + coalesce((SELECT sum(a.reserved_quantity-a.sold_quantity-a.released_quantity)
      FROM public.business_market_event_allocations a JOIN public.business_market_events e
        ON e.business_id=a.business_id AND e.id=a.event_id
      WHERE a.business_id=p_business_id AND a.inventory_item_id=p_inventory_item_id
        AND a.location_id=p_location_id AND e.status='open'),0)
$$;

CREATE FUNCTION public.aamaz_stocktake_actor_role(p_business_id uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT m.role FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
  WHERE m.business_id=p_business_id AND m.user_id=(SELECT auth.uid()) AND m.is_active AND b.is_active
$$;

CREATE FUNCTION public.aamaz_save_stocktake_template(
  p_business_id uuid,p_template_id uuid,p_name text,p_description text,p_scope jsonb,
  p_reason text,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=public.aamaz_stocktake_actor(p_business_id,'edit',true);
  v_template public.business_stocktake_templates%ROWTYPE; v_event public.business_stocktake_template_events%ROWTYPE;
  v_revision public.business_stocktake_template_revisions%ROWTYPE; v_name text:=btrim(coalesce(p_name,''));
  v_description text:=btrim(coalesce(p_description,'')); v_reason text:=btrim(coalesce(p_reason,''));
  v_key text:=btrim(coalesce(p_idempotency_key,'')); v_request jsonb;
BEGIN
  IF length(v_name) NOT BETWEEN 1 AND 120 OR length(v_description)>1000 OR length(v_reason) NOT BETWEEN 3 AND 500
     OR length(v_key) NOT BETWEEN 1 AND 100 OR jsonb_typeof(p_scope) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid stocktake template request' USING ERRCODE='22023';
  END IF;
  v_request:=jsonb_build_object('template_id',p_template_id,'name',v_name,'description',v_description,'scope',p_scope,'reason',v_reason);
  SELECT * INTO v_event FROM public.business_stocktake_template_events
    WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_event.details->'request' IS DISTINCT FROM v_request THEN
      RAISE EXCEPTION 'Stocktake template idempotency key was used for another request' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('template_id',v_event.template_id,'revision_id',v_event.details->>'revision_id',
      'revision_no',(v_event.details->>'revision_no')::integer,'replayed',true);
  END IF;
  IF p_template_id IS NULL THEN
    INSERT INTO public.business_stocktake_templates(business_id,name,description,current_revision,created_by,updated_by)
      VALUES(p_business_id,v_name,v_description,0,v_actor,v_actor) RETURNING * INTO v_template;
  ELSE
    SELECT * INTO v_template FROM public.business_stocktake_templates WHERE business_id=p_business_id AND id=p_template_id FOR UPDATE;
    IF NOT FOUND OR v_template.is_archived THEN RAISE EXCEPTION 'Active stocktake template not found' USING ERRCODE='P0002'; END IF;
    UPDATE public.business_stocktake_templates SET name=v_name,description=v_description,updated_by=v_actor,updated_at=statement_timestamp()
      WHERE business_id=p_business_id AND id=p_template_id RETURNING * INTO v_template;
  END IF;
  INSERT INTO public.business_stocktake_template_revisions(business_id,template_id,revision_no,scope,reason,created_by)
    VALUES(p_business_id,v_template.id,v_template.current_revision+1,p_scope,v_reason,v_actor) RETURNING * INTO v_revision;
  UPDATE public.business_stocktake_templates SET current_revision=v_revision.revision_no,updated_by=v_actor,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND id=v_template.id;
  INSERT INTO public.business_stocktake_template_events(business_id,template_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,v_template.id,CASE WHEN v_template.current_revision=0 THEN 'created' ELSE 'revision_created' END,
      v_key,jsonb_build_object('revision_id',v_revision.id,'revision_no',v_revision.revision_no,'request',v_request),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'stocktake_template',v_template.id,'stocktake_template_saved',
      jsonb_build_object('name',v_name,'revision_no',v_revision.revision_no,'revision_id',v_revision.id,'reason',v_reason));
  RETURN jsonb_build_object('template_id',v_template.id,'revision_id',v_revision.id,'revision_no',v_revision.revision_no,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_archive_stocktake_template(
  p_business_id uuid,p_template_id uuid,p_reason text,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=public.aamaz_stocktake_actor(p_business_id,'edit',true);
  v_template public.business_stocktake_templates%ROWTYPE; v_event public.business_stocktake_template_events%ROWTYPE;
  v_key text:=btrim(coalesce(p_idempotency_key,'')); v_reason text:=btrim(coalesce(p_reason,''));
BEGIN
  IF length(v_key) NOT BETWEEN 1 AND 120 OR length(v_reason) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'Archive reason and idempotency key are required' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_event FROM public.business_stocktake_template_events WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_event.event_type<>'archived' OR v_event.template_id<>p_template_id OR v_event.details->>'reason' IS DISTINCT FROM v_reason THEN
      RAISE EXCEPTION 'Template archive idempotency key was used for another action' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('template_id',p_template_id,'archived',true,'replayed',true);
  END IF;
  UPDATE public.business_stocktake_templates SET is_archived=true,updated_by=v_actor,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND id=p_template_id AND NOT is_archived RETURNING * INTO v_template;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active stocktake template not found' USING ERRCODE='P0002'; END IF;
  INSERT INTO public.business_stocktake_template_events(business_id,template_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,p_template_id,'archived',v_key,jsonb_build_object('reason',v_reason),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'stocktake_template',p_template_id,'stocktake_template_archived',jsonb_build_object('reason',v_reason));
  RETURN jsonb_build_object('template_id',p_template_id,'archived',true,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_create_stocktake_v2(
  p_business_id uuid,p_stocktake_type text,p_template_revision_id uuid,p_product_ids uuid[],
  p_location_ids uuid[],p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid; v_take public.business_stocktakes%ROWTYPE; v_existing public.business_stocktakes%ROWTYPE;
  v_revision public.business_stocktake_template_revisions%ROWTYPE; v_product public.business_products%ROWTYPE;
  v_variant public.business_product_variants%ROWTYPE; v_location uuid; v_item uuid; v_unit text;
  v_qty numeric(18,3); v_scope jsonb:='{}'::jsonb; v_payload jsonb; v_locations uuid[]; v_products uuid[];
  v_variant_ids uuid[]:=ARRAY[]::uuid[]; v_categories text[]:=ARRAY[]::text[];
  v_classes text[]:=ARRAY[]::text[]; v_granularity text:='physical';
  v_lines integer:=0; v_observations integer:=0; v_key text:=btrim(coalesce(p_idempotency_key,''));
BEGIN
  -- Tenant serialization lock comes before membership reads to avoid lock-upgrade races.
  PERFORM 1 FROM public.businesses b WHERE b.id=p_business_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Business not found' USING ERRCODE='P0002'; END IF;
  v_actor:=public.aamaz_stocktake_actor(p_business_id,'create',false);
  IF p_stocktake_type NOT IN ('full','quick','custom') OR length(v_key) NOT BETWEEN 1 AND 90
     OR (p_product_ids IS NOT NULL AND (cardinality(p_product_ids)>500 OR cardinality(p_product_ids)<>cardinality(ARRAY(SELECT DISTINCT x FROM unnest(p_product_ids) x))))
     OR (p_location_ids IS NOT NULL AND (cardinality(p_location_ids)>100 OR cardinality(p_location_ids)<>cardinality(ARRAY(SELECT DISTINCT x FROM unnest(p_location_ids) x)))) THEN
    RAISE EXCEPTION 'Invalid stocktake type, selection or idempotency key' USING ERRCODE='22023';
  END IF;
  IF p_stocktake_type='custom' THEN
    SELECT * INTO v_revision FROM public.business_stocktake_template_revisions
      WHERE business_id=p_business_id AND id=p_template_revision_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Custom stocktake template revision not found' USING ERRCODE='P0002'; END IF;
    v_scope:=v_revision.scope;
    v_granularity:=coalesce(v_scope->>'granularity','physical');
    SELECT coalesce(array_agg(x::uuid ORDER BY x::uuid),ARRAY[]::uuid[]) INTO v_products
      FROM jsonb_array_elements_text(coalesce(v_scope->'product_ids','[]'::jsonb)) x;
    SELECT coalesce(array_agg(x::uuid ORDER BY x::uuid),ARRAY[]::uuid[]) INTO v_variant_ids
      FROM jsonb_array_elements_text(coalesce(v_scope->'variant_ids','[]'::jsonb)) x;
    SELECT coalesce(array_agg(x::text ORDER BY x::text),ARRAY[]::text[]) INTO v_categories
      FROM jsonb_array_elements_text(coalesce(v_scope->'categories','[]'::jsonb)) x;
    SELECT coalesce(array_agg(x::text ORDER BY x::text),ARRAY[]::text[]) INTO v_classes
      FROM jsonb_array_elements_text(coalesce(v_scope->'item_classes','[]'::jsonb)) x;
    IF p_product_ids IS NOT NULL AND cardinality(p_product_ids)>0 THEN v_products:=p_product_ids; END IF;
  ELSIF p_product_ids IS NOT NULL THEN
    v_products:=p_product_ids;
  ELSE v_products:=ARRAY[]::uuid[];
  END IF;
  IF v_granularity NOT IN ('physical','aggregate') THEN RAISE EXCEPTION 'Invalid stocktake granularity' USING ERRCODE='22023'; END IF;
  IF p_location_ids IS NOT NULL AND cardinality(p_location_ids)>0 THEN
    v_locations:=p_location_ids;
  ELSIF jsonb_typeof(v_scope->'location_ids')='array' AND jsonb_array_length(v_scope->'location_ids')>0 THEN
    SELECT array_agg(x::uuid ORDER BY x::uuid) INTO v_locations
      FROM jsonb_array_elements_text(v_scope->'location_ids') x;
  ELSE
    SELECT ARRAY[loc.id] INTO v_locations FROM public.business_stock_locations loc
      WHERE loc.business_id=p_business_id AND loc.is_default AND loc.is_active;
  END IF;
  IF coalesce(cardinality(v_locations),0)=0 OR EXISTS(SELECT 1 FROM unnest(v_locations) x(id)
      LEFT JOIN public.business_stock_locations l ON l.business_id=p_business_id AND l.id=x.id AND l.is_active WHERE l.id IS NULL) THEN
    RAISE EXCEPTION 'Every stocktake location must be active in this business' USING ERRCODE='23503';
  END IF;
  v_locations:=ARRAY(SELECT DISTINCT x FROM unnest(v_locations) x ORDER BY x);
  v_payload:=jsonb_build_object('type',p_stocktake_type,'template_revision_id',p_template_revision_id,
    'product_ids',to_jsonb(v_products),'location_ids',to_jsonb(v_locations),'scope',v_scope);
  SELECT * INTO v_existing FROM public.business_stocktakes
    WHERE business_id=p_business_id AND idempotency_key='v2:'||v_key;
  IF FOUND THEN
    IF v_existing.request_payload IS DISTINCT FROM v_payload THEN
      RAISE EXCEPTION 'Stocktake idempotency key was used for another scope' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',v_existing.id,'status',v_existing.status,'line_count',
      (SELECT count(*) FROM public.business_stocktake_lines l WHERE l.business_id=p_business_id AND l.stocktake_id=v_existing.id),
      'replayed',true);
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_stocktakes WHERE business_id=p_business_id
      AND status IN ('draft','counting','submitted','under_review','reviewed','returned','approved','posted')) THEN
    RAISE EXCEPTION 'Close or cancel the active stocktake before starting another' USING ERRCODE='55000';
  END IF;
  INSERT INTO public.business_stocktakes(business_id,idempotency_key,request_payload,created_by,
      workflow_type,template_revision_id,scope_snapshot,location_scope_snapshot)
    VALUES(p_business_id,'v2:'||v_key,v_payload,v_actor,p_stocktake_type,p_template_revision_id,v_scope,v_locations)
    RETURNING * INTO v_take;
  FOR v_product IN SELECT p.* FROM public.business_products p
    WHERE p.business_id=p_business_id AND p.is_active AND p.track_stock AND p.inventory_item_id IS NOT NULL
      AND (cardinality(v_products)=0 OR p.id=ANY(v_products))
      AND (cardinality(v_categories)=0 OR p.category=ANY(v_categories))
      AND (cardinality(v_classes)=0 OR EXISTS(SELECT 1 FROM public.business_inventory_items i
        WHERE i.business_id=p_business_id AND i.id=p.inventory_item_id AND i.item_class=ANY(v_classes)))
    ORDER BY p.sku,p.id
  LOOP
    IF NOT EXISTS(SELECT 1 FROM public.business_stocktake_lines l WHERE l.business_id=p_business_id AND l.stocktake_id=v_take.id
        AND l.product_id=v_product.id) THEN NULL; END IF;
    FOREACH v_location IN ARRAY v_locations LOOP
      IF v_product.inventory_tracking_mode='variants' AND (p_stocktake_type='quick' OR v_granularity='aggregate') THEN
        IF EXISTS(SELECT 1 FROM public.business_product_variants v WHERE v.business_id=p_business_id
          AND v.product_id=v_product.id AND v.lifecycle_status='active' AND v.inventory_item_id IS NULL) THEN
          RAISE EXCEPTION 'Every active physical variant needs a canonical inventory identity before counting' USING ERRCODE='55000';
        END IF;
        SELECT coalesce(sum(b.quantity_on_hand),0)::numeric(18,3) INTO v_qty
          FROM public.business_product_variants v LEFT JOIN public.business_stock_location_balances b
            ON b.business_id=v.business_id AND b.inventory_item_id=v.inventory_item_id AND b.location_id=v_location
          WHERE v.business_id=p_business_id AND v.product_id=v_product.id AND v.lifecycle_status='active';
        SELECT base_unit INTO v_unit FROM public.business_products WHERE business_id=p_business_id AND id=v_product.id;
        INSERT INTO public.business_stocktake_aggregate_observations(
          business_id,stocktake_id,product_id,location_id,unit,expected_quantity)
        VALUES(p_business_id,v_take.id,v_product.id,v_location,v_unit,v_qty)
        ON CONFLICT(business_id,stocktake_id,product_id,location_id) DO NOTHING;
        v_observations:=v_observations+1;
      ELSIF v_product.inventory_tracking_mode='aggregate' THEN
        v_item:=v_product.inventory_item_id; v_unit:=v_product.base_unit;
        INSERT INTO public.business_stock_control(business_id,product_id,inventory_item_id,quantity_on_hand)
          VALUES(p_business_id,v_product.id,v_item,0) ON CONFLICT(business_id,inventory_item_id) DO NOTHING;
        INSERT INTO public.business_stock_location_balances(business_id,location_id,inventory_item_id,quantity_on_hand)
          VALUES(p_business_id,v_location,v_item,0) ON CONFLICT(business_id,location_id,inventory_item_id) DO NOTHING;
        SELECT quantity_on_hand INTO v_qty FROM public.business_stock_location_balances
          WHERE business_id=p_business_id AND location_id=v_location AND inventory_item_id=v_item;
        INSERT INTO public.business_stocktake_lines(business_id,stocktake_id,product_id,inventory_item_id,location_id,opening_quantity,stock_unit)
          VALUES(p_business_id,v_take.id,v_product.id,v_item,v_location,v_qty,v_unit)
          ON CONFLICT DO NOTHING;
        v_lines:=v_lines+1;
      ELSE
        IF EXISTS(SELECT 1 FROM public.business_product_variants v WHERE v.business_id=p_business_id
          AND v.product_id=v_product.id AND v.lifecycle_status='active' AND v.inventory_item_id IS NULL) THEN
          RAISE EXCEPTION 'Every active physical variant needs a canonical inventory identity before counting' USING ERRCODE='55000';
        END IF;
        FOR v_variant IN SELECT * FROM public.business_product_variants v
          WHERE v.business_id=p_business_id AND v.product_id=v_product.id AND v.lifecycle_status='active'
            AND v.inventory_item_id IS NOT NULL
            AND (cardinality(v_variant_ids)=0 OR v.id=ANY(v_variant_ids))
            AND (cardinality(v_classes)=0 OR EXISTS(SELECT 1 FROM public.business_inventory_items i
              WHERE i.business_id=v.business_id AND i.id=v.inventory_item_id AND i.item_class=ANY(v_classes)))
          ORDER BY v.variant_number,v.id
        LOOP
          v_item:=v_variant.inventory_item_id;
          SELECT base_unit INTO v_unit FROM public.business_inventory_items
            WHERE business_id=p_business_id AND id=v_item;
          IF NOT EXISTS(SELECT 1 FROM public.business_stock_control s
              WHERE s.business_id=p_business_id AND s.inventory_item_id=v_item AND s.product_id=v_product.id) THEN
            RAISE EXCEPTION 'Variant canonical inventory identity is missing its stock control row' USING ERRCODE='55000';
          END IF;
          INSERT INTO public.business_stock_location_balances(business_id,location_id,inventory_item_id,quantity_on_hand)
            VALUES(p_business_id,v_location,v_item,0) ON CONFLICT(business_id,location_id,inventory_item_id) DO NOTHING;
          SELECT quantity_on_hand INTO v_qty FROM public.business_stock_location_balances
            WHERE business_id=p_business_id AND location_id=v_location AND inventory_item_id=v_item;
          INSERT INTO public.business_stocktake_lines(business_id,stocktake_id,product_id,variant_id,inventory_item_id,
              location_id,opening_quantity,stock_unit)
            VALUES(p_business_id,v_take.id,v_product.id,v_variant.id,v_item,v_location,v_qty,v_unit)
            ON CONFLICT DO NOTHING;
          v_lines:=v_lines+1;
        END LOOP;
      END IF;
    END LOOP;
  END LOOP;
  IF v_lines=0 AND v_observations=0 THEN RAISE EXCEPTION 'Stocktake scope contains no tracked physical inventory' USING ERRCODE='22023'; END IF;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,v_take.id,'created','create-v2:'||v_key,
      jsonb_build_object('workflow_type',p_stocktake_type,'template_revision_id',p_template_revision_id,
        'line_count',v_lines,'aggregate_observation_count',v_observations,'location_ids',to_jsonb(v_locations)),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'stocktake',v_take.id,'stocktake_v2_created',
      jsonb_build_object('workflow_type',p_stocktake_type,'template_revision_id',p_template_revision_id,
        'line_count',v_lines,'aggregate_observation_count',v_observations,'location_ids',to_jsonb(v_locations)));
  RETURN jsonb_build_object('stocktake_id',v_take.id,'status',v_take.status,'line_count',v_lines,
    'aggregate_observation_count',v_observations,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_save_stocktake_count_v2(
  p_business_id uuid,p_stocktake_id uuid,p_line_id uuid,p_observation_id uuid,
  p_counted_quantity numeric,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=public.aamaz_stocktake_actor(p_business_id,'create',false);
  v_take public.business_stocktakes%ROWTYPE; v_line public.business_stocktake_lines%ROWTYPE;
  v_obs public.business_stocktake_aggregate_observations%ROWTYPE; v_event public.business_stocktake_events%ROWTYPE;
  v_on_hand numeric(18,3); v_revision bigint; v_reserved numeric(18,3); v_request jsonb;
  v_revision_snapshot jsonb;
  v_key text:='count-v2:'||btrim(coalesce(p_idempotency_key,'')); v_recorded timestamptz;
BEGIN
  IF p_stocktake_id IS NULL OR (p_line_id IS NULL)=(p_observation_id IS NULL)
     OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 100
     OR (p_counted_quantity IS NOT NULL AND (p_counted_quantity::text~*'^(nan|[+-]?infinity)$'
       OR p_counted_quantity<0 OR p_counted_quantity<>round(p_counted_quantity,3))) THEN
    RAISE EXCEPTION 'Invalid stocktake count request' USING ERRCODE='22023';
  END IF;
  v_request:=jsonb_build_object('line_id',p_line_id,'observation_id',p_observation_id,'counted_quantity',p_counted_quantity);
  SELECT * INTO v_event FROM public.business_stocktake_events WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_event.event_type<>'count_saved' OR v_event.stocktake_id<>p_stocktake_id OR v_event.details->'request' IS DISTINCT FROM v_request THEN
      RAISE EXCEPTION 'Stocktake count idempotency key was used for another request' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'replayed',true);
  END IF;
  SELECT * INTO v_take FROM public.business_stocktakes WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_take.status NOT IN ('draft','counting','returned') THEN RAISE EXCEPTION 'Stocktake is not open for count entry' USING ERRCODE='55000'; END IF;
  v_recorded:=clock_timestamp();
  IF p_line_id IS NOT NULL THEN
    SELECT * INTO v_line FROM public.business_stocktake_lines WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_line_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Stocktake line not found' USING ERRCODE='P0002'; END IF;
    IF p_counted_quantity IS NULL THEN
      UPDATE public.business_stocktake_lines SET counted_quantity=NULL,baseline_quantity=NULL,baseline_revision=NULL,
        baseline_location_revision=NULL,baseline_reserved_quantity=NULL,count_recorded_at=NULL,counted_by=NULL,variance_classification=NULL
        WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_line_id;
    ELSE
      PERFORM 1 FROM public.business_stock_control WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id FOR UPDATE;
      SELECT quantity_on_hand,stock_revision INTO v_on_hand,v_revision FROM public.business_stock_location_balances
        WHERE business_id=p_business_id AND location_id=v_line.location_id AND inventory_item_id=v_line.inventory_item_id FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'Stocktake location balance not found' USING ERRCODE='23503'; END IF;
      v_reserved:=public.aamaz_stocktake_reserved_quantity(p_business_id,v_line.inventory_item_id,v_line.location_id);
      UPDATE public.business_stocktake_lines SET counted_quantity=p_counted_quantity,baseline_quantity=v_on_hand,
        baseline_revision=(SELECT stock_revision FROM public.business_stock_control WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id),
        baseline_location_revision=v_revision,baseline_reserved_quantity=v_reserved,count_recorded_at=v_recorded,counted_by=v_actor,
        variance_classification=NULL WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_line_id;
    END IF;
  ELSE
    SELECT * INTO v_obs FROM public.business_stocktake_aggregate_observations
      WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_observation_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Aggregate stocktake observation not found' USING ERRCODE='P0002'; END IF;
    IF p_counted_quantity IS NULL THEN
      UPDATE public.business_stocktake_aggregate_observations SET counted_quantity=NULL,baseline_revision_snapshot='{}'::jsonb,
        baseline_location_revision=NULL,
        baseline_reserved_quantity=NULL,count_recorded_at=NULL,counted_by=NULL,updated_at=statement_timestamp()
        WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_observation_id;
    ELSE
      SELECT coalesce(sum(b.quantity_on_hand),0),coalesce(max(b.stock_revision),0),
        coalesce(jsonb_object_agg(v.id::text,jsonb_build_object(
          'inventory_item_id',v.inventory_item_id,
          'location_revision',coalesce(b.stock_revision,0),
          'global_revision',coalesce(s.stock_revision,0),
          'reserved_quantity',public.aamaz_stocktake_reserved_quantity(p_business_id,v.inventory_item_id,v_obs.location_id)
        ) ORDER BY v.id),'{}'::jsonb),
        coalesce(sum(public.aamaz_stocktake_reserved_quantity(p_business_id,v.inventory_item_id,v_obs.location_id)),0)
        INTO v_on_hand,v_revision,v_revision_snapshot,v_reserved
        FROM public.business_product_variants v
        LEFT JOIN public.business_stock_location_balances b ON b.business_id=v.business_id
          AND b.inventory_item_id=v.inventory_item_id AND b.location_id=v_obs.location_id
        LEFT JOIN public.business_stock_control s ON s.business_id=v.business_id AND s.inventory_item_id=v.inventory_item_id
        WHERE v.business_id=p_business_id AND v.product_id=v_obs.product_id AND v.lifecycle_status='active';
      UPDATE public.business_stocktake_aggregate_observations SET counted_quantity=p_counted_quantity,
        baseline_revision_snapshot=v_revision_snapshot,baseline_location_revision=v_revision,
        baseline_reserved_quantity=v_reserved,count_recorded_at=v_recorded,
        counted_by=v_actor,updated_at=statement_timestamp()
        WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_observation_id;
    END IF;
  END IF;
  UPDATE public.business_stocktakes SET status='counting',updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,line_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,p_stocktake_id,p_line_id,'count_saved',v_key,
      jsonb_build_object('request',v_request,'recorded_at',v_recorded),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_v2_count_saved',v_request||jsonb_build_object('recorded_at',v_recorded));
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'line_id',p_line_id,'observation_id',p_observation_id,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_submit_stocktake_v2(
  p_business_id uuid,p_stocktake_id uuid,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=public.aamaz_stocktake_actor(p_business_id,'create',false);
  v_take public.business_stocktakes%ROWTYPE; v_event public.business_stocktake_events%ROWTYPE;
  v_key text:='submit-v2:'||btrim(coalesce(p_idempotency_key,'')); v_snapshot jsonb; v_revision integer; v_count integer;
  v_obs record;
BEGIN
  IF p_stocktake_id IS NULL OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid stocktake submission request' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_event FROM public.business_stocktake_events WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_event.event_type<>'submitted' OR v_event.stocktake_id<>p_stocktake_id THEN
      RAISE EXCEPTION 'Stocktake submit key was used for another request' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','submitted','replayed',true);
  END IF;
  SELECT * INTO v_take FROM public.business_stocktakes WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_take.status NOT IN ('draft','counting','returned') THEN RAISE EXCEPTION 'Stocktake is not ready to submit' USING ERRCODE='55000'; END IF;
  IF EXISTS(SELECT 1 FROM public.business_stocktake_lines l WHERE l.business_id=p_business_id AND l.stocktake_id=p_stocktake_id
      AND l.counted_quantity IS NULL)
     OR EXISTS(SELECT 1 FROM public.business_stocktake_aggregate_observations o WHERE o.business_id=p_business_id
      AND o.stocktake_id=p_stocktake_id AND o.counted_quantity IS NULL) THEN
    RAISE EXCEPTION 'Every item in the selected scope needs an explicit count; zero is a count and blank is incomplete' USING ERRCODE='22023';
  END IF;
  v_revision:=v_take.submission_revision+1;
  SELECT jsonb_build_object(
      'workflow_type',v_take.workflow_type,'template_revision_id',v_take.template_revision_id,
      'scope',v_take.scope_snapshot,'locations',to_jsonb(v_take.location_scope_snapshot),
      'lines',coalesce((SELECT jsonb_agg(jsonb_build_object(
        'line_id',l.id,'product_id',l.product_id,'variant_id',l.variant_id,'inventory_item_id',l.inventory_item_id,
        'location_id',l.location_id,'unit',l.stock_unit,'expected_quantity',l.baseline_quantity,
        'counted_quantity',l.counted_quantity,'baseline_revision',l.baseline_revision,
        'baseline_location_revision',l.baseline_location_revision,'baseline_reserved_quantity',l.baseline_reserved_quantity,
        'counted_by',l.counted_by,'count_recorded_at',l.count_recorded_at) ORDER BY l.location_id,l.inventory_item_id)
        FROM public.business_stocktake_lines l WHERE l.business_id=p_business_id AND l.stocktake_id=p_stocktake_id),'[]'::jsonb),
      'aggregate_observations',coalesce((SELECT jsonb_agg(jsonb_build_object(
        'observation_id',o.id,'product_id',o.product_id,'location_id',o.location_id,'unit',o.unit,
        'expected_quantity',o.expected_quantity,'counted_quantity',o.counted_quantity,
        'baseline_revision_snapshot',o.baseline_revision_snapshot,
        'baseline_location_revision',o.baseline_location_revision,'baseline_reserved_quantity',o.baseline_reserved_quantity,
        'counted_by',o.counted_by,'count_recorded_at',o.count_recorded_at) ORDER BY o.location_id,o.product_id)
        FROM public.business_stocktake_aggregate_observations o WHERE o.business_id=p_business_id AND o.stocktake_id=p_stocktake_id),'[]'::jsonb)
    ) INTO v_snapshot;
  INSERT INTO public.business_stocktake_submissions(business_id,stocktake_id,revision_no,submitted_by,snapshot,idempotency_key)
    VALUES(p_business_id,p_stocktake_id,v_revision,v_actor,v_snapshot,v_key);
  UPDATE public.business_stocktakes SET status='submitted',submitted_by=v_actor,submitted_at=statement_timestamp(),
    submission_revision=v_revision,updated_at=statement_timestamp() WHERE business_id=p_business_id AND id=p_stocktake_id;
  FOR v_obs IN SELECT o.* FROM public.business_stocktake_aggregate_observations o
    WHERE o.business_id=p_business_id AND o.stocktake_id=p_stocktake_id
      AND o.counted_quantity IS DISTINCT FROM o.expected_quantity FOR UPDATE
  LOOP
    INSERT INTO public.business_stocktake_reconciliation_cases(business_id,stocktake_id,observation_id,
      observed_quantity,created_by)
    VALUES(p_business_id,p_stocktake_id,v_obs.id,v_obs.counted_quantity,v_actor)
    ON CONFLICT(business_id,stocktake_id,observation_id) DO UPDATE SET case_status='open',observed_quantity=EXCLUDED.observed_quantity,
      evidence='{}'::jsonb,created_by=v_actor,created_at=statement_timestamp(),resolved_by=NULL,resolved_at=NULL;
  END LOOP;
  SELECT count(*) INTO v_count FROM public.business_stocktake_lines WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,p_stocktake_id,'submitted',v_key,
      jsonb_build_object('revision_no',v_revision,'line_count',v_count,'snapshot_id',
        (SELECT id FROM public.business_stocktake_submissions WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND revision_no=v_revision)),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_v2_submitted',
      jsonb_build_object('revision_no',v_revision,'line_count',v_count,'snapshot',v_snapshot));
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','submitted','submission_revision',v_revision,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_resolve_stocktake_aggregate_case(
  p_business_id uuid,p_stocktake_id uuid,p_case_id uuid,p_variant_counts jsonb,p_reason text,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=public.aamaz_stocktake_actor(p_business_id,'approve',true); v_take public.business_stocktakes%ROWTYPE;
  v_case public.business_stocktake_reconciliation_cases%ROWTYPE; v_obs public.business_stocktake_aggregate_observations%ROWTYPE;
  v_variant record; v_item uuid; v_unit text; v_count numeric(18,3); v_on_hand numeric(18,3); v_global_revision bigint;
  v_location_revision bigint; v_reserved numeric(18,3); v_sum numeric(18,3):=0; v_ids uuid[]; v_key text:='resolve-v2:'||btrim(coalesce(p_idempotency_key,''));
  v_event public.business_stocktake_events%ROWTYPE; v_evidence jsonb; v_baseline jsonb;
BEGIN
  IF length(btrim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500 OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 100
     OR jsonb_typeof(p_variant_counts) IS DISTINCT FROM 'array' OR jsonb_array_length(p_variant_counts)=0
     OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_variant_counts) x(v)
       WHERE jsonb_typeof(v)<>'object' OR (SELECT count(*) FROM jsonb_object_keys(v) k WHERE k IN ('variant_id','counted_quantity'))<>2
         OR jsonb_typeof(v->'variant_id')<>'string' OR jsonb_typeof(v->'counted_quantity') NOT IN ('string','number')) THEN
    RAISE EXCEPTION 'Provide each variant and its verified physical count with a reconciliation reason' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_event FROM public.business_stocktake_events WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_event.event_type<>'reconciliation_resolved' OR v_event.stocktake_id<>p_stocktake_id OR v_event.details->>'case_id' IS DISTINCT FROM p_case_id::text THEN
      RAISE EXCEPTION 'Reconciliation idempotency key was used for another case' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'case_id',p_case_id,'replayed',true);
  END IF;
  SELECT * INTO v_take FROM public.business_stocktakes WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  SELECT * INTO v_case FROM public.business_stocktake_reconciliation_cases WHERE business_id=p_business_id
    AND stocktake_id=p_stocktake_id AND id=p_case_id FOR UPDATE;
  SELECT * INTO v_obs FROM public.business_stocktake_aggregate_observations WHERE business_id=p_business_id
    AND stocktake_id=p_stocktake_id AND id=v_case.observation_id;
  IF NOT FOUND OR v_take.status<>'submitted' OR v_case.case_status<>'open' THEN
    RAISE EXCEPTION 'Open aggregate reconciliation case in a submitted stocktake not found' USING ERRCODE='55000';
  END IF;
  IF (SELECT count(*) FROM jsonb_to_recordset(p_variant_counts) x(variant_id uuid,counted_quantity numeric)) <>
     (SELECT count(*) FROM public.business_product_variants v WHERE v.business_id=p_business_id
       AND v.product_id=v_obs.product_id AND v.lifecycle_status='active')
     OR (SELECT count(DISTINCT x.variant_id) FROM jsonb_to_recordset(p_variant_counts) x(variant_id uuid,counted_quantity numeric)) <>
        jsonb_array_length(p_variant_counts) THEN
    RAISE EXCEPTION 'Reconcile every active variant exactly once' USING ERRCODE='22023';
  END IF;
  IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_variant_counts) x(variant_id uuid,counted_quantity numeric)
      LEFT JOIN public.business_product_variants v ON v.business_id=p_business_id AND v.product_id=v_obs.product_id
        AND v.id=x.variant_id AND v.lifecycle_status='active'
      WHERE v.id IS NULL OR x.counted_quantity IS NULL OR x.counted_quantity<0
        OR x.counted_quantity<>round(x.counted_quantity,3) OR x.counted_quantity::text~*'^(nan|[+-]?infinity)$') THEN
    RAISE EXCEPTION 'Variant counts must be finite nonnegative values for active variants in this product' USING ERRCODE='22023';
  END IF;
  SELECT array_agg(x.variant_id ORDER BY x.variant_id),sum(x.counted_quantity)::numeric(18,3)
    INTO v_ids,v_sum FROM jsonb_to_recordset(p_variant_counts) x(variant_id uuid,counted_quantity numeric);
  IF v_sum IS DISTINCT FROM v_obs.counted_quantity THEN
    RAISE EXCEPTION 'Verified variant counts must sum exactly to the aggregate physical count' USING ERRCODE='23514';
  END IF;
  FOR v_variant IN SELECT v.* FROM public.business_product_variants v
    WHERE v.business_id=p_business_id AND v.product_id=v_obs.product_id AND v.lifecycle_status='active'
    ORDER BY v.inventory_item_id FOR UPDATE
  LOOP
    v_item:=v_variant.inventory_item_id;
    IF v_item IS NULL THEN RAISE EXCEPTION 'Variant physical inventory identity is missing' USING ERRCODE='55000'; END IF;
    SELECT quantity_on_hand,stock_revision INTO v_on_hand,v_location_revision FROM public.business_stock_location_balances
      WHERE business_id=p_business_id AND location_id=v_obs.location_id AND inventory_item_id=v_item FOR UPDATE;
    SELECT stock_revision INTO v_global_revision FROM public.business_stock_control
      WHERE business_id=p_business_id AND inventory_item_id=v_item FOR UPDATE;
    v_reserved:=public.aamaz_stocktake_reserved_quantity(p_business_id,v_item,v_obs.location_id);
    v_baseline:=v_obs.baseline_revision_snapshot->v_variant.id::text;
    IF v_location_revision IS NULL OR v_global_revision IS NULL OR v_baseline IS NULL
       OR (v_baseline->>'inventory_item_id')::uuid<>v_item
       OR v_location_revision<>(v_baseline->>'location_revision')::bigint
       OR v_global_revision<>(v_baseline->>'global_revision')::bigint
       OR v_reserved<>(v_baseline->>'reserved_quantity')::numeric THEN
      RAISE EXCEPTION 'Stock or reservation changed since the aggregate count; recount before variant reconciliation' USING ERRCODE='40001';
    END IF;
    SELECT x.counted_quantity::numeric(18,3) INTO v_count FROM jsonb_to_recordset(p_variant_counts) x(variant_id uuid,counted_quantity numeric)
      WHERE x.variant_id=v_variant.id;
    SELECT base_unit INTO v_unit FROM public.business_inventory_items WHERE business_id=p_business_id AND id=v_item;
    INSERT INTO public.business_stocktake_lines(business_id,stocktake_id,product_id,variant_id,inventory_item_id,location_id,
      opening_quantity,stock_unit,counted_quantity,baseline_quantity,baseline_revision,baseline_location_revision,
      baseline_reserved_quantity,count_recorded_at,counted_by)
    VALUES(p_business_id,p_stocktake_id,v_obs.product_id,v_variant.id,v_item,v_obs.location_id,v_on_hand,v_unit,
      v_count,v_on_hand,v_global_revision,v_location_revision,v_reserved,clock_timestamp(),v_actor);
  END LOOP;
  v_evidence:=jsonb_build_object('variant_counts',p_variant_counts,'reason',btrim(p_reason),'aggregate_observation_id',v_obs.id);
  UPDATE public.business_stocktake_reconciliation_cases SET case_status='resolved',evidence=v_evidence,
    resolved_by=v_actor,resolved_at=statement_timestamp()
    WHERE business_id=p_business_id AND id=p_case_id;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,p_stocktake_id,'reconciliation_resolved',v_key,
      jsonb_build_object('case_id',p_case_id,'variant_counts',p_variant_counts,'reason',btrim(p_reason)),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'stocktake_reconciliation_case',p_case_id,'stocktake_aggregate_reconciled',v_evidence);
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'case_id',p_case_id,'reconciled_variants',cardinality(v_ids),'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_review_stocktake_v2(
  p_business_id uuid,p_stocktake_id uuid,p_decision text,p_comment text,p_classifications jsonb,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=public.aamaz_stocktake_actor(p_business_id,'approve',true); v_take public.business_stocktakes%ROWTYPE;
  v_event public.business_stocktake_events%ROWTYPE; v_line record; v_class text; v_key text:='review-v2:'||btrim(coalesce(p_idempotency_key,''));
  v_comment text:=btrim(coalesce(p_comment,'')); v_request jsonb;
BEGIN
  IF p_decision NOT IN ('approve','return','reject') OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 100
     OR (p_decision IN ('return','reject') AND length(v_comment) NOT BETWEEN 3 AND 500)
     OR length(v_comment)>500 OR (p_classifications IS NOT NULL AND jsonb_typeof(p_classifications)<>'array') THEN
    RAISE EXCEPTION 'Invalid stocktake review request' USING ERRCODE='22023';
  END IF;
  v_request:=jsonb_build_object('decision',p_decision,'comment',v_comment,'classifications',coalesce(p_classifications,'[]'::jsonb));
  SELECT * INTO v_event FROM public.business_stocktake_events WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_event.stocktake_id<>p_stocktake_id OR v_event.details->'request' IS DISTINCT FROM v_request THEN
      RAISE EXCEPTION 'Stocktake review idempotency key was used for another action' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status',v_event.details->>'status','replayed',true);
  END IF;
  SELECT * INTO v_take FROM public.business_stocktakes WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_take.status NOT IN ('submitted','under_review') THEN RAISE EXCEPTION 'Only a submitted stocktake can be reviewed' USING ERRCODE='55000'; END IF;
  IF p_decision='approve' AND EXISTS(SELECT 1 FROM public.business_stocktake_reconciliation_cases
      WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND case_status='open') THEN
    RAISE EXCEPTION 'Resolve every aggregate stocktake discrepancy before approval' USING ERRCODE='55000';
  END IF;
  IF p_decision='approve' AND EXISTS(SELECT 1 FROM public.business_stocktake_lines l
      WHERE l.business_id=p_business_id AND l.stocktake_id=p_stocktake_id
        AND l.counted_quantity IS DISTINCT FROM l.baseline_quantity) AND length(v_comment)<3 THEN
    RAISE EXCEPTION 'An explanatory review comment is required for every approved variance' USING ERRCODE='22023';
  END IF;
  IF p_decision='approve' THEN
    IF p_classifications IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements(p_classifications) x(v)
        WHERE jsonb_typeof(v)<>'object' OR jsonb_typeof(v->'line_id')<>'string'
          OR v->>'classification' NOT IN ('inventory_adjustment','service_consumption')) THEN
      RAISE EXCEPTION 'Invalid variance classification' USING ERRCODE='22023';
    END IF;
    IF p_classifications IS NOT NULL AND (SELECT count(DISTINCT (v->>'line_id')::uuid) FROM jsonb_array_elements(p_classifications) x(v))
        <>jsonb_array_length(p_classifications) THEN RAISE EXCEPTION 'A variance line may be classified once' USING ERRCODE='22023'; END IF;
    IF p_classifications IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements(p_classifications) x(v)
        LEFT JOIN public.business_stocktake_lines l ON l.business_id=p_business_id AND l.stocktake_id=p_stocktake_id
          AND l.id=(v->>'line_id')::uuid AND l.counted_quantity IS DISTINCT FROM l.baseline_quantity
        WHERE l.id IS NULL) THEN
      RAISE EXCEPTION 'Classification must reference a variance line in this stocktake' USING ERRCODE='22023';
    END IF;
    FOR v_line IN SELECT l.* FROM public.business_stocktake_lines l
      WHERE l.business_id=p_business_id AND l.stocktake_id=p_stocktake_id FOR UPDATE
    LOOP
      IF v_line.counted_quantity IS DISTINCT FROM v_line.baseline_quantity THEN
        v_class:='inventory_adjustment';
        IF p_classifications IS NOT NULL THEN
          SELECT x.v->>'classification' INTO v_class FROM jsonb_array_elements(p_classifications) x(v)
            WHERE (x.v->>'line_id')::uuid=v_line.id;
          v_class:=coalesce(v_class,'inventory_adjustment');
        END IF;
        IF p_classifications IS NOT NULL AND EXISTS(SELECT 1 FROM jsonb_array_elements(p_classifications) x(v)
          WHERE (x.v->>'line_id')::uuid=v_line.id) AND v_class IS NULL THEN
          RAISE EXCEPTION 'Invalid variance classification' USING ERRCODE='22023';
        END IF;
        INSERT INTO public.business_stocktake_review_lines(business_id,stocktake_id,submission_revision,line_id,
          is_selected,variance_classification,review_comment,reviewed_by)
        VALUES(p_business_id,p_stocktake_id,v_take.submission_revision,v_line.id,true,v_class,v_comment,v_actor);
      ELSE
        INSERT INTO public.business_stocktake_review_lines(business_id,stocktake_id,submission_revision,line_id,
          is_selected,variance_classification,review_comment,reviewed_by)
        VALUES(p_business_id,p_stocktake_id,v_take.submission_revision,v_line.id,false,NULL,NULL,v_actor);
      END IF;
    END LOOP;
  END IF;
  UPDATE public.business_stocktakes SET status=CASE p_decision WHEN 'approve' THEN 'reviewed'
      WHEN 'return' THEN 'returned' ELSE 'rejected' END,
    reviewed_by=v_actor,reviewed_at=statement_timestamp(),review_comment=nullif(v_comment,''),updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,p_stocktake_id,CASE p_decision WHEN 'approve' THEN 'reviewed' WHEN 'return' THEN 'returned' ELSE 'rejected' END,
      v_key,jsonb_build_object('request',v_request,'status',CASE p_decision WHEN 'approve' THEN 'reviewed' WHEN 'return' THEN 'returned' ELSE 'rejected' END),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_v2_'||p_decision,v_request);
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status',CASE p_decision WHEN 'approve' THEN 'reviewed' WHEN 'return' THEN 'returned' ELSE 'rejected' END,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_post_stocktake_v2(
  p_business_id uuid,p_stocktake_id uuid,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=public.aamaz_stocktake_actor(p_business_id,'approve',true); v_take public.business_stocktakes%ROWTYPE;
  v_event public.business_stocktake_events%ROWTYPE; v_line record; v_current numeric(18,3); v_location_revision bigint;
  v_current_reserved numeric(18,3); v_total_before numeric(18,3); v_total_after numeric(18,3); v_delta numeric(18,3);
  v_movement uuid; v_ids uuid[]:=ARRAY[]::uuid[]; v_key text:='post-v2:'||btrim(coalesce(p_idempotency_key,'')); v_count integer:=0;
BEGIN
  IF length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Idempotency key is required' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_event FROM public.business_stocktake_events WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_event.event_type<>'posted' OR v_event.stocktake_id<>p_stocktake_id THEN RAISE EXCEPTION 'Stocktake post key was used for another request' USING ERRCODE='22023'; END IF;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','posted','posted_lines',coalesce(jsonb_array_length(v_event.details->'movement_ids'),0),'replayed',true);
  END IF;
  SELECT * INTO v_take FROM public.business_stocktakes WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_take.status<>'reviewed' THEN RAISE EXCEPTION 'Only an approved stocktake can be posted' USING ERRCODE='55000'; END IF;
  IF NOT EXISTS(SELECT 1 FROM public.business_inventory_settings WHERE business_id=p_business_id AND posting_enabled) THEN
    RAISE EXCEPTION 'Inventory posting is disabled' USING ERRCODE='55000';
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_stocktake_reconciliation_cases WHERE business_id=p_business_id
      AND stocktake_id=p_stocktake_id AND case_status='open') THEN RAISE EXCEPTION 'Unresolved aggregate stocktake discrepancy blocks posting' USING ERRCODE='55000'; END IF;
  IF EXISTS(SELECT 1 FROM public.business_stocktake_review_lines WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id
      AND submission_revision=v_take.submission_revision AND is_selected AND variance_classification='service_consumption') THEN
    RAISE EXCEPTION 'Service-consumption classification is retained for review; its posting ledger is not implemented' USING ERRCODE='55000';
  END IF;
  FOR v_line IN SELECT l.*,r.review_comment FROM public.business_stocktake_lines l
    JOIN public.business_stocktake_review_lines r ON r.business_id=l.business_id AND r.stocktake_id=l.stocktake_id
      AND r.line_id=l.id AND r.submission_revision=v_take.submission_revision AND r.is_selected
    WHERE l.business_id=p_business_id AND l.stocktake_id=p_stocktake_id
    ORDER BY l.inventory_item_id,l.location_id FOR UPDATE OF l
  LOOP
    PERFORM 1 FROM public.business_stock_control WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id FOR UPDATE;
    SELECT quantity_on_hand,stock_revision INTO v_current,v_location_revision FROM public.business_stock_location_balances
      WHERE business_id=p_business_id AND location_id=v_line.location_id AND inventory_item_id=v_line.inventory_item_id FOR UPDATE;
    IF NOT FOUND OR v_location_revision<>v_line.baseline_location_revision THEN
      RAISE EXCEPTION 'Stock moved after count; recount and approval are required' USING ERRCODE='40001';
    END IF;
    v_current_reserved:=public.aamaz_stocktake_reserved_quantity(p_business_id,v_line.inventory_item_id,v_line.location_id);
    IF v_current_reserved<>v_line.baseline_reserved_quantity THEN
      RAISE EXCEPTION 'Reservations changed after count; recount and approval are required' USING ERRCODE='40001';
    END IF;
    v_delta:=v_line.counted_quantity-v_line.baseline_quantity;
    IF v_delta=0 THEN RAISE EXCEPTION 'Selected stocktake line has no variance' USING ERRCODE='22023'; END IF;
    IF v_line.counted_quantity<v_current_reserved THEN
      RAISE EXCEPTION 'Counted quantity would consume stock committed to orders or events' USING ERRCODE='23514';
    END IF;
    SELECT quantity_on_hand INTO v_total_before FROM public.business_stock_control
      WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id;
    IF v_total_before IS NULL OR v_total_before+v_delta<0 THEN RAISE EXCEPTION 'Stocktake would create negative stock' USING ERRCODE='23514'; END IF;
    UPDATE public.business_stock_location_balances SET quantity_on_hand=v_line.counted_quantity,
      stock_revision=stock_revision+1,updated_at=statement_timestamp()
      WHERE business_id=p_business_id AND location_id=v_line.location_id AND inventory_item_id=v_line.inventory_item_id;
    PERFORM set_config('app.location_balance_write','on',true);
    UPDATE public.business_stock_control SET quantity_on_hand=quantity_on_hand+v_delta,updated_at=statement_timestamp()
      WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id;
    v_total_after:=v_total_before+v_delta;
    INSERT INTO public.business_stock_movements(business_id,product_id,variant_id,inventory_item_id,location_id,
      movement_type,quantity_delta,quantity_before,quantity_after,reason,idempotency_key,actor_user_id,
      source_type,source_stocktake_id,source_stocktake_line_id)
    VALUES(p_business_id,v_line.product_id,v_line.variant_id,v_line.inventory_item_id,v_line.location_id,
      CASE WHEN v_delta>0 THEN 'stocktake_increase' ELSE 'stocktake_decrease' END,v_delta,v_current,
      v_line.counted_quantity,v_line.review_comment,
      'stocktake-v2:'||p_stocktake_id::text||':'||v_line.id::text,v_actor,'stocktake',p_stocktake_id,v_line.id)
    RETURNING id INTO v_movement;
    v_ids:=array_append(v_ids,v_movement); v_count:=v_count+1;
    INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'stock_movement',v_movement,'stocktake_v2_adjusted',jsonb_build_object(
      'stocktake_id',p_stocktake_id,'line_id',v_line.id,'product_id',v_line.product_id,'variant_id',v_line.variant_id,
      'inventory_item_id',v_line.inventory_item_id,'location_id',v_line.location_id,'unit',v_line.stock_unit,
      'delta',v_delta,'location_before',v_current,'location_after',v_line.counted_quantity,
      'tenant_total_before',v_total_before,'tenant_total_after',v_total_after,'review_comment',v_line.review_comment));
  END LOOP;
  UPDATE public.business_stocktakes SET status='posted',posted_by=v_actor,posted_at=statement_timestamp(),updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,p_stocktake_id,'posted',v_key,jsonb_build_object('movement_ids',to_jsonb(v_ids),'posted_lines',v_count),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_v2_posted',jsonb_build_object('movement_ids',to_jsonb(v_ids),'posted_lines',v_count));
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','posted','posted_lines',v_count,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_cancel_stocktake_v2(
  p_business_id uuid,p_stocktake_id uuid,p_reason text,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=public.aamaz_stocktake_actor(p_business_id,'approve',true); v_take public.business_stocktakes%ROWTYPE;
  v_event public.business_stocktake_events%ROWTYPE; v_key text:='cancel-v2:'||btrim(coalesce(p_idempotency_key,'')); v_reason text:=btrim(coalesce(p_reason,''));
BEGIN
  IF length(v_reason) NOT BETWEEN 3 AND 500 OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Cancellation reason and idempotency key are required' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_event FROM public.business_stocktake_events WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_event.event_type<>'cancelled' OR v_event.stocktake_id<>p_stocktake_id OR v_event.details->>'reason' IS DISTINCT FROM v_reason THEN
      RAISE EXCEPTION 'Stocktake cancellation key was used for another request' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','cancelled','replayed',true);
  END IF;
  SELECT * INTO v_take FROM public.business_stocktakes WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_take.status NOT IN ('draft','counting') THEN RAISE EXCEPTION 'Only an unsubmitted stocktake can be cancelled' USING ERRCODE='55000'; END IF;
  UPDATE public.business_stocktakes SET status='cancelled',cancelled_by=v_actor,cancelled_at=statement_timestamp(),
    cancellation_reason=v_reason,updated_at=statement_timestamp() WHERE business_id=p_business_id AND id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,p_stocktake_id,'cancelled',v_key,jsonb_build_object('reason',v_reason),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_v2_cancelled',jsonb_build_object('reason',v_reason));
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','cancelled','replayed',false);
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_stocktake_actor(uuid,text,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_stocktake_reserved_quantity(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_stocktake_actor_role(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_save_stocktake_template(uuid,uuid,text,text,jsonb,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_archive_stocktake_template(uuid,uuid,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_create_stocktake_v2(uuid,text,uuid,uuid[],uuid[],text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_save_stocktake_count_v2(uuid,uuid,uuid,uuid,numeric,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_submit_stocktake_v2(uuid,uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_resolve_stocktake_aggregate_case(uuid,uuid,uuid,jsonb,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_review_stocktake_v2(uuid,uuid,text,text,jsonb,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_post_stocktake_v2(uuid,uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_cancel_stocktake_v2(uuid,uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_save_stocktake_template(uuid,uuid,text,text,jsonb,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_archive_stocktake_template(uuid,uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_create_stocktake_v2(uuid,text,uuid,uuid[],uuid[],text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_save_stocktake_count_v2(uuid,uuid,uuid,uuid,numeric,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_submit_stocktake_v2(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_resolve_stocktake_aggregate_case(uuid,uuid,uuid,jsonb,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_review_stocktake_v2(uuid,uuid,text,text,jsonb,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_post_stocktake_v2(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_cancel_stocktake_v2(uuid,uuid,text,text) TO authenticated;

COMMENT ON TABLE public.business_stocktake_submissions IS
  'Append-only exact submitted count evidence; returning a session never mutates an earlier submission snapshot.';
COMMENT ON TABLE public.business_stocktake_reconciliation_cases IS
  'Non-posting cases for aggregate physical counts of separately tracked variants; variant quantities require explicit verified evidence.';

COMMIT;
