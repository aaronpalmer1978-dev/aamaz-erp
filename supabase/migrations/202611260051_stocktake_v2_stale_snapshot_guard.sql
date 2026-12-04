BEGIN;
CREATE FUNCTION public.aamaz_assert_stocktake_v2_fresh(p_business_id uuid,p_stocktake_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Lock canonical balances in deterministic order so a concurrent stock
  -- writer cannot make this review check stale before the transaction ends.
  PERFORM 1 FROM public.business_stock_control s
    WHERE s.business_id=p_business_id AND s.inventory_item_id IN (
      SELECT l.inventory_item_id FROM public.business_stocktake_lines l
        WHERE l.business_id=p_business_id AND l.stocktake_id=p_stocktake_id AND l.counted_quantity IS NOT NULL
      UNION
      SELECT v.inventory_item_id FROM public.business_stocktake_aggregate_observations o
        JOIN public.business_product_variants v ON v.business_id=o.business_id AND v.product_id=o.product_id
          AND v.lifecycle_status='active'
        WHERE o.business_id=p_business_id AND o.stocktake_id=p_stocktake_id AND o.counted_quantity IS NOT NULL
    ) ORDER BY s.inventory_item_id FOR UPDATE OF s;
  PERFORM 1 FROM public.business_stock_location_balances b
    WHERE b.business_id=p_business_id AND (b.inventory_item_id,b.location_id) IN (
      SELECT l.inventory_item_id,l.location_id FROM public.business_stocktake_lines l
        WHERE l.business_id=p_business_id AND l.stocktake_id=p_stocktake_id AND l.counted_quantity IS NOT NULL
      UNION
      SELECT v.inventory_item_id,o.location_id FROM public.business_stocktake_aggregate_observations o
        JOIN public.business_product_variants v ON v.business_id=o.business_id AND v.product_id=o.product_id
          AND v.lifecycle_status='active'
        WHERE o.business_id=p_business_id AND o.stocktake_id=p_stocktake_id AND o.counted_quantity IS NOT NULL
    ) ORDER BY b.inventory_item_id,b.location_id FOR UPDATE OF b;

  IF EXISTS(
    SELECT 1 FROM public.business_stocktake_lines l
    LEFT JOIN public.business_stock_control s ON s.business_id=l.business_id AND s.inventory_item_id=l.inventory_item_id
    LEFT JOIN public.business_stock_location_balances b ON b.business_id=l.business_id
      AND b.inventory_item_id=l.inventory_item_id AND b.location_id=l.location_id
    WHERE l.business_id=p_business_id AND l.stocktake_id=p_stocktake_id AND l.counted_quantity IS NOT NULL
      AND (s.inventory_item_id IS NULL OR s.stock_revision IS DISTINCT FROM l.baseline_revision
        OR b.inventory_item_id IS NULL OR b.stock_revision IS DISTINCT FROM l.baseline_location_revision
        OR public.aamaz_stocktake_reserved_quantity(p_business_id,l.inventory_item_id,l.location_id)
          IS DISTINCT FROM l.baseline_reserved_quantity)
  ) OR EXISTS(
    SELECT 1 FROM public.business_stocktake_aggregate_observations o
    JOIN public.business_product_variants v ON v.business_id=o.business_id AND v.product_id=o.product_id
      AND v.lifecycle_status='active'
    LEFT JOIN public.business_stock_control s ON s.business_id=v.business_id AND s.inventory_item_id=v.inventory_item_id
    LEFT JOIN public.business_stock_location_balances b ON b.business_id=v.business_id
      AND b.inventory_item_id=v.inventory_item_id AND b.location_id=o.location_id
    WHERE o.business_id=p_business_id AND o.stocktake_id=p_stocktake_id AND o.counted_quantity IS NOT NULL
      AND (s.inventory_item_id IS NULL OR b.inventory_item_id IS NULL
        OR o.baseline_revision_snapshot->v.id::text IS NULL
        OR s.stock_revision IS DISTINCT FROM (o.baseline_revision_snapshot->v.id::text->>'global_revision')::bigint
        OR b.stock_revision IS DISTINCT FROM (o.baseline_revision_snapshot->v.id::text->>'location_revision')::bigint
        OR public.aamaz_stocktake_reserved_quantity(p_business_id,v.inventory_item_id,o.location_id)
          IS DISTINCT FROM (o.baseline_revision_snapshot->v.id::text->>'reserved_quantity')::numeric)
  ) THEN
    RAISE EXCEPTION 'Stock or reservations changed after count; recount before review or posting' USING ERRCODE='40001';
  END IF;
END;
$$;
CREATE OR REPLACE FUNCTION public.aamaz_review_stocktake_v2(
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
  IF NOT FOUND OR NOT (
      v_take.status IN ('submitted','under_review')
      OR (v_take.status='reviewed' AND p_decision='return')) THEN
    RAISE EXCEPTION 'Only a submitted stocktake can be reviewed; a reviewed stocktake can be returned only for a stale recount'
      USING ERRCODE='55000';
  END IF;
  IF p_decision='approve' THEN
    PERFORM public.aamaz_assert_stocktake_v2_fresh(p_business_id,p_stocktake_id);
  END IF;

  IF v_take.status='reviewed' AND p_decision='return' AND NOT (
    EXISTS(SELECT 1 FROM public.business_stocktake_lines l
      LEFT JOIN public.business_stock_control s ON s.business_id=l.business_id AND s.inventory_item_id=l.inventory_item_id
      LEFT JOIN public.business_stock_location_balances b ON b.business_id=l.business_id
        AND b.location_id=l.location_id AND b.inventory_item_id=l.inventory_item_id
      WHERE l.business_id=p_business_id AND l.stocktake_id=p_stocktake_id AND l.counted_quantity IS NOT NULL
        AND (s.inventory_item_id IS NULL OR s.stock_revision IS DISTINCT FROM l.baseline_revision
          OR b.inventory_item_id IS NULL OR b.stock_revision IS DISTINCT FROM l.baseline_location_revision
          OR public.aamaz_stocktake_reserved_quantity(p_business_id,l.inventory_item_id,l.location_id)
             IS DISTINCT FROM l.baseline_reserved_quantity))
    OR EXISTS(SELECT 1 FROM public.business_stocktake_aggregate_observations o
      JOIN public.business_product_variants v ON v.business_id=o.business_id AND v.product_id=o.product_id
        AND v.lifecycle_status='active'
      LEFT JOIN public.business_stock_location_balances b ON b.business_id=v.business_id
        AND b.inventory_item_id=v.inventory_item_id AND b.location_id=o.location_id
      LEFT JOIN public.business_stock_control s ON s.business_id=v.business_id AND s.inventory_item_id=v.inventory_item_id
      WHERE o.business_id=p_business_id AND o.stocktake_id=p_stocktake_id AND o.counted_quantity IS NOT NULL
        AND (o.baseline_revision_snapshot->v.id::text IS NULL OR b.inventory_item_id IS NULL OR s.inventory_item_id IS NULL
          OR b.stock_revision IS DISTINCT FROM (o.baseline_revision_snapshot->v.id::text->>'location_revision')::bigint
          OR s.stock_revision IS DISTINCT FROM (o.baseline_revision_snapshot->v.id::text->>'global_revision')::bigint
          OR public.aamaz_stocktake_reserved_quantity(p_business_id,v.inventory_item_id,o.location_id)
             IS DISTINCT FROM (o.baseline_revision_snapshot->v.id::text->>'reserved_quantity')::numeric))
  ) THEN
    RAISE EXCEPTION 'A reviewed stocktake may be returned only after stock or reservations changed; recounting a current approved count requires cancellation and a new session'
      USING ERRCODE='55000';
  END IF;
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
CREATE OR REPLACE FUNCTION public.aamaz_post_stocktake_v2(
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
  PERFORM public.aamaz_assert_stocktake_v2_fresh(p_business_id,p_stocktake_id);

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
REVOKE ALL ON FUNCTION public.aamaz_assert_stocktake_v2_fresh(uuid,uuid) FROM PUBLIC,anon,authenticated;
COMMIT;
