-- Stage 2: explicit, audited conversion between aggregate and per-variant stock.
-- Existing identities and movement history remain immutable. Conversion rows
-- explain how physical balances moved between canonical identities.
BEGIN;

ALTER TABLE public.business_variant_inventory_events
  DROP CONSTRAINT business_variant_inventory_events_event_type_check,
  ADD CONSTRAINT business_variant_inventory_events_event_type_check CHECK (event_type IN (
    'tracking_mode_changed','tracking_mode_converted','variant_item_linked','variant_item_unlinked'));

CREATE TABLE public.business_inventory_tracking_conversions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  product_id uuid NOT NULL,
  source_mode text NOT NULL CHECK (source_mode IN ('aggregate','variants')),
  target_mode text NOT NULL CHECK (target_mode IN ('aggregate','variants')),
  reason text NOT NULL CHECK (reason=btrim(reason) AND length(reason) BETWEEN 3 AND 500),
  request_payload jsonb NOT NULL CHECK (jsonb_typeof(request_payload)='object'),
  idempotency_key text NOT NULL CHECK (idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 100),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,product_id) REFERENCES public.business_products(business_id,id) ON DELETE RESTRICT
);
CREATE INDEX business_inventory_tracking_conversions_product
  ON public.business_inventory_tracking_conversions(business_id,product_id,created_at DESC);

CREATE TABLE public.business_inventory_tracking_conversion_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  conversion_id uuid NOT NULL,
  location_id uuid NOT NULL,
  source_inventory_item_id uuid NOT NULL,
  target_inventory_item_id uuid NOT NULL,
  source_variant_id uuid,
  target_variant_id uuid,
  quantity_transferred numeric(18,3) NOT NULL CHECK (quantity_transferred>=0),
  source_quantity_before numeric(18,3) NOT NULL CHECK (source_quantity_before>=0),
  source_quantity_after numeric(18,3) NOT NULL CHECK (source_quantity_after>=0),
  target_quantity_before numeric(18,3) NOT NULL CHECK (target_quantity_before>=0),
  target_quantity_after numeric(18,3) NOT NULL CHECK (target_quantity_after>=0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_inventory_item_id<>target_inventory_item_id),
  UNIQUE (business_id,conversion_id,location_id,source_inventory_item_id,target_inventory_item_id),
  FOREIGN KEY (business_id,conversion_id) REFERENCES public.business_inventory_tracking_conversions(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,location_id) REFERENCES public.business_stock_locations(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,source_inventory_item_id) REFERENCES public.business_inventory_items(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,target_inventory_item_id) REFERENCES public.business_inventory_items(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,source_variant_id) REFERENCES public.business_product_variants(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,target_variant_id) REFERENCES public.business_product_variants(business_id,id) ON DELETE RESTRICT
);
CREATE INDEX business_inventory_tracking_conversion_lines_source
  ON public.business_inventory_tracking_conversion_lines(business_id,source_inventory_item_id,location_id);
CREATE INDEX business_inventory_tracking_conversion_lines_target
  ON public.business_inventory_tracking_conversion_lines(business_id,target_inventory_item_id,location_id);

CREATE FUNCTION public.aamaz_reject_inventory_tracking_conversion_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Inventory tracking conversion evidence is immutable' USING ERRCODE='42501';
END;
$$;
CREATE TRIGGER business_inventory_tracking_conversions_immutable
BEFORE UPDATE OR DELETE ON public.business_inventory_tracking_conversions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_inventory_tracking_conversion_mutation();
CREATE TRIGGER business_inventory_tracking_conversion_lines_immutable
BEFORE UPDATE OR DELETE ON public.business_inventory_tracking_conversion_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_inventory_tracking_conversion_mutation();

ALTER TABLE public.business_inventory_tracking_conversions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_inventory_tracking_conversion_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_inventory_tracking_conversions,public.business_inventory_tracking_conversion_lines FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_inventory_tracking_conversions,public.business_inventory_tracking_conversion_lines TO authenticated;
CREATE POLICY business_inventory_tracking_conversions_read ON public.business_inventory_tracking_conversions
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));
CREATE POLICY business_inventory_tracking_conversion_lines_read ON public.business_inventory_tracking_conversion_lines
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));

CREATE FUNCTION public.aamaz_preview_product_inventory_tracking_conversion(
  p_business_id uuid,p_product_id uuid,p_target_mode text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=(SELECT auth.uid()); v_role text; v_product public.business_products%ROWTYPE;
  v_balances jsonb; v_variants jsonb; v_blockers jsonb:='[]'::jsonb;
BEGIN
  SELECT m.role INTO v_role FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active AND b.is_active;
  IF v_actor IS NULL OR v_role NOT IN ('owner','admin')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','edit') THEN
    RAISE EXCEPTION 'Owner/Admin inventory edit access required' USING ERRCODE='42501';
  END IF;
  IF p_target_mode NOT IN ('aggregate','variants') THEN RAISE EXCEPTION 'Invalid target tracking mode' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_product FROM public.business_products WHERE business_id=p_business_id AND id=p_product_id AND track_stock;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock-tracked product not found' USING ERRCODE='P0002'; END IF;
  IF p_target_mode=v_product.inventory_tracking_mode THEN
    RAISE EXCEPTION 'Product already uses the requested tracking mode' USING ERRCODE='22023';
  END IF;
  IF v_product.inventory_tracking_mode='aggregate' THEN
    SELECT coalesce(jsonb_agg(jsonb_build_object('location_id',l.id,'location_name',l.name,
        'quantity',coalesce(b.quantity_on_hand,0)::text) ORDER BY l.name,l.id),'[]'::jsonb)
      INTO v_balances FROM public.business_stock_locations l
      LEFT JOIN public.business_stock_location_balances b ON b.business_id=l.business_id
        AND b.location_id=l.id AND b.inventory_item_id=v_product.inventory_item_id
      WHERE l.business_id=p_business_id;
    SELECT coalesce(jsonb_agg(jsonb_build_object('variant_id',v.id,'variant_code',v.variant_code,
        'option_values',v.option_values,'inventory_item_id',v.inventory_item_id) ORDER BY v.variant_number),'[]'::jsonb)
      INTO v_variants FROM public.business_product_variants v
      WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.lifecycle_status='active';
  ELSE
    SELECT coalesce(jsonb_agg(jsonb_build_object('location_id',l.id,'location_name',l.name,
        'quantity',coalesce(sum(b.quantity_on_hand),0)::text) ORDER BY l.name,l.id),'[]'::jsonb)
      INTO v_balances FROM public.business_stock_locations l
      LEFT JOIN public.business_stock_location_balances b ON b.business_id=l.business_id AND b.location_id=l.id
      LEFT JOIN public.business_product_variants v ON v.business_id=b.business_id AND v.inventory_item_id=b.inventory_item_id
        AND v.product_id=p_product_id
      WHERE l.business_id=p_business_id GROUP BY l.id,l.name;
    SELECT coalesce(jsonb_agg(jsonb_build_object('variant_id',v.id,'variant_code',v.variant_code,
        'option_values',v.option_values,'inventory_item_id',v.inventory_item_id) ORDER BY v.variant_number),'[]'::jsonb)
      INTO v_variants FROM public.business_product_variants v
      WHERE v.business_id=p_business_id AND v.product_id=p_product_id;
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_sales_order_lines l JOIN public.business_product_variants v
      ON v.business_id=l.business_id AND v.inventory_item_id=l.inventory_item_id
      WHERE l.business_id=p_business_id AND (l.inventory_item_id=v_product.inventory_item_id OR v.product_id=p_product_id)
        AND l.reserved_quantity>l.fulfilled_quantity+l.released_quantity)
     OR EXISTS(SELECT 1 FROM public.business_sales_order_lines l WHERE l.business_id=p_business_id
      AND l.inventory_item_id=v_product.inventory_item_id AND l.reserved_quantity>l.fulfilled_quantity+l.released_quantity)
     OR EXISTS(SELECT 1 FROM public.business_market_event_allocations a JOIN public.business_market_events e
      ON e.business_id=a.business_id AND e.id=a.event_id WHERE a.business_id=p_business_id
        AND a.inventory_item_id IN (SELECT v.inventory_item_id FROM public.business_product_variants v
          WHERE v.business_id=p_business_id AND v.product_id=p_product_id UNION SELECT v_product.inventory_item_id)
        AND e.status='open' AND a.reserved_quantity>a.sold_quantity+a.released_quantity) THEN
    v_blockers:=v_blockers||jsonb_build_array('Outstanding reservations exist for this physical stock.');
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_stock_transfers t JOIN public.business_stock_transfer_lines l
      ON l.business_id=t.business_id AND l.transfer_id=t.id WHERE t.business_id=p_business_id
      AND l.inventory_item_id IN (SELECT v.inventory_item_id FROM public.business_product_variants v
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id UNION SELECT v_product.inventory_item_id)
      AND t.status IN ('draft','submitted','returned')) THEN
    v_blockers:=v_blockers||jsonb_build_array('Draft or awaiting-review transfers exist for this physical stock.');
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_stocktakes t JOIN public.business_stocktake_lines l
      ON l.business_id=t.business_id AND l.stocktake_id=t.id WHERE t.business_id=p_business_id
      AND t.status IN ('draft','counting','submitted','under_review','reviewed','returned','approved','posted')
      AND (l.inventory_item_id=v_product.inventory_item_id OR l.inventory_item_id IN (
        SELECT v.inventory_item_id FROM public.business_product_variants v
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.inventory_item_id IS NOT NULL)))
     OR EXISTS(SELECT 1 FROM public.business_stocktakes t JOIN public.business_stocktake_aggregate_observations o
      ON o.business_id=t.business_id AND o.stocktake_id=t.id WHERE t.business_id=p_business_id
        AND t.status IN ('draft','counting','submitted','under_review','reviewed','returned','approved','posted')
        AND o.product_id=p_product_id) THEN
    v_blockers:=v_blockers||jsonb_build_array('An active stocktake contains evidence for this product or physical identity.');
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_products p WHERE p.business_id=p_business_id AND p.id<>p_product_id
        AND p.inventory_item_id=v_product.inventory_item_id)
     OR EXISTS(SELECT 1 FROM public.business_product_variants v JOIN public.business_product_variants other
        ON other.business_id=v.business_id AND other.inventory_item_id=v.inventory_item_id AND other.product_id<>p_product_id
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id)
     OR EXISTS(SELECT 1 FROM public.business_product_variants v JOIN public.business_products p
        ON p.business_id=v.business_id AND p.inventory_item_id=v.inventory_item_id AND p.id<>p_product_id
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id)
     OR EXISTS(SELECT 1 FROM public.business_product_variants v WHERE v.business_id=p_business_id
        AND v.product_id<>p_product_id AND v.inventory_item_id=v_product.inventory_item_id) THEN
    v_blockers:=v_blockers||jsonb_build_array('This product shares a physical identity with another commercial product; convert the linked set together.');
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_stock_control s WHERE s.business_id=p_business_id
      AND s.inventory_item_id IN (SELECT v.inventory_item_id FROM public.business_product_variants v
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.inventory_item_id IS NOT NULL
        UNION SELECT v_product.inventory_item_id)
      AND s.quantity_on_hand<>(SELECT coalesce(sum(b.quantity_on_hand),0) FROM public.business_stock_location_balances b
        WHERE b.business_id=s.business_id AND b.inventory_item_id=s.inventory_item_id)) THEN
    v_blockers:=v_blockers||jsonb_build_array('Global and per-location balances disagree and must be reconciled first.');
  END IF;
  RETURN jsonb_build_object('product_id',p_product_id,'tracking_mode',v_product.inventory_tracking_mode,
    'target_mode',p_target_mode,'base_unit',v_product.base_unit,'locations',v_balances,'variants',v_variants,'blockers',v_blockers,
    'allocation_required',v_product.inventory_tracking_mode='aggregate');
END;
$$;

CREATE FUNCTION public.aamaz_convert_product_inventory_tracking_mode(
  p_business_id uuid,p_product_id uuid,p_target_mode text,p_allocation jsonb,p_reason text,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=(SELECT auth.uid()); v_role text; v_product public.business_products%ROWTYPE;
  v_existing public.business_inventory_tracking_conversions%ROWTYPE; v_conversion uuid;
  v_reason text:=btrim(coalesce(p_reason,'')); v_key text:=btrim(coalesce(p_idempotency_key,''));
  v_expected integer; v_count integer; v_bad boolean; v_location record; v_variant record; v_item uuid;
  v_allocation_sum numeric(18,3); v_quantity numeric(18,3); v_source_before numeric(18,3);
  v_target_before numeric(18,3); v_target_after numeric(18,3); v_request jsonb; v_actor_role text;
BEGIN
  -- Serialize with stocktake sessions and all location-aware movements.
  PERFORM 1 FROM public.businesses b WHERE b.id=p_business_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Business not found' USING ERRCODE='P0002'; END IF;
  SELECT m.role INTO v_role FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active AND b.is_active FOR SHARE OF m,b;
  IF v_actor IS NULL OR v_role NOT IN ('owner','admin')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','edit')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','approve') THEN
    RAISE EXCEPTION 'Owner/Admin inventory edit and approval access required' USING ERRCODE='42501';
  END IF;
  IF p_target_mode NOT IN ('aggregate','variants') OR length(v_reason) NOT BETWEEN 3 AND 500
     OR length(v_key) NOT BETWEEN 1 AND 100 OR jsonb_typeof(p_allocation) IS DISTINCT FROM 'array'
     OR pg_column_size(p_allocation)>1000000 THEN
    RAISE EXCEPTION 'Invalid tracking conversion request' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_product FROM public.business_products WHERE business_id=p_business_id AND id=p_product_id AND track_stock FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock-tracked product not found' USING ERRCODE='P0002'; END IF;
  SELECT * INTO v_existing FROM public.business_inventory_tracking_conversions
    WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing.product_id<>p_product_id OR v_existing.target_mode<>p_target_mode
       OR v_existing.reason<>v_reason OR v_existing.request_payload->'allocation' IS DISTINCT FROM p_allocation THEN
      RAISE EXCEPTION 'Tracking conversion key was used for another request' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('conversion_id',v_existing.id,'product_id',p_product_id,
      'tracking_mode',v_existing.target_mode,'replayed',true);
  END IF;
  IF p_target_mode=v_product.inventory_tracking_mode THEN
    RAISE EXCEPTION 'Product already uses the requested tracking mode' USING ERRCODE='22023';
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_products p WHERE p.business_id=p_business_id
        AND p.id<>p_product_id AND p.inventory_item_id=v_product.inventory_item_id)
     OR EXISTS(SELECT 1 FROM public.business_product_variants v JOIN public.business_product_variants x
        ON x.business_id=v.business_id AND x.inventory_item_id=v.inventory_item_id
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND x.product_id<>p_product_id)
     OR EXISTS(SELECT 1 FROM public.business_product_variants v JOIN public.business_products p
        ON p.business_id=v.business_id AND p.inventory_item_id=v.inventory_item_id
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND p.id<>p_product_id)
     OR EXISTS(SELECT 1 FROM public.business_product_variants v WHERE v.business_id=p_business_id
        AND v.product_id<>p_product_id AND v.inventory_item_id=v_product.inventory_item_id) THEN
    RAISE EXCEPTION 'A shared physical identity cannot be re-granularized for one commercial product; reconcile every linked product first'
      USING ERRCODE='55000';
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_stock_transfers t JOIN public.business_stock_transfer_lines l
      ON l.business_id=t.business_id AND l.transfer_id=t.id WHERE t.business_id=p_business_id
      AND l.inventory_item_id IN (SELECT v.inventory_item_id FROM public.business_product_variants v
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.inventory_item_id IS NOT NULL
        UNION SELECT v_product.inventory_item_id)
      AND t.status IN ('draft','submitted','returned'))
     OR EXISTS(SELECT 1 FROM public.business_sales_order_lines l WHERE l.business_id=p_business_id
      AND l.inventory_item_id IN (SELECT v.inventory_item_id FROM public.business_product_variants v
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.inventory_item_id IS NOT NULL
        UNION SELECT v_product.inventory_item_id)
      AND l.reserved_quantity>l.fulfilled_quantity+l.released_quantity)
     OR EXISTS(SELECT 1 FROM public.business_market_event_allocations a JOIN public.business_market_events e
      ON e.business_id=a.business_id AND e.id=a.event_id WHERE a.business_id=p_business_id
      AND a.inventory_item_id IN (SELECT v.inventory_item_id FROM public.business_product_variants v
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.inventory_item_id IS NOT NULL
        UNION SELECT v_product.inventory_item_id)
      AND e.status='open' AND a.reserved_quantity>a.sold_quantity+a.released_quantity)
     OR EXISTS(SELECT 1 FROM public.business_stocktakes t JOIN public.business_stocktake_lines l
      ON l.business_id=t.business_id AND l.stocktake_id=t.id WHERE t.business_id=p_business_id
      AND t.status IN ('draft','counting','submitted','under_review','reviewed','returned','approved','posted')
      AND l.inventory_item_id IN (SELECT v.inventory_item_id FROM public.business_product_variants v
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.inventory_item_id IS NOT NULL
        UNION SELECT v_product.inventory_item_id))
     OR EXISTS(SELECT 1 FROM public.business_stocktakes t JOIN public.business_stocktake_aggregate_observations o
      ON o.business_id=t.business_id AND o.stocktake_id=t.id WHERE t.business_id=p_business_id
        AND t.status IN ('draft','counting','submitted','under_review','reviewed','returned','approved','posted')
        AND o.product_id=p_product_id) THEN
    RAISE EXCEPTION 'Outstanding reservations, transfers or stocktake evidence must be resolved before conversion' USING ERRCODE='55000';
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_stock_control s WHERE s.business_id=p_business_id
      AND s.inventory_item_id IN (SELECT v.inventory_item_id FROM public.business_product_variants v
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.inventory_item_id IS NOT NULL
        UNION SELECT v_product.inventory_item_id)
      AND s.quantity_on_hand<>(SELECT coalesce(sum(b.quantity_on_hand),0) FROM public.business_stock_location_balances b
        WHERE b.business_id=s.business_id AND b.inventory_item_id=s.inventory_item_id)) THEN
    RAISE EXCEPTION 'Global and per-location stock balances disagree; reconcile before conversion' USING ERRCODE='55000';
  END IF;
  IF v_product.inventory_tracking_mode='aggregate' THEN
    SELECT count(*) INTO v_expected FROM public.business_product_variants v
      CROSS JOIN public.business_stock_locations l WHERE v.business_id=p_business_id AND v.product_id=p_product_id
        AND v.lifecycle_status='active' AND l.business_id=p_business_id;
    SELECT count(*) INTO v_count FROM jsonb_array_elements(p_allocation);
    IF v_expected=0 OR v_count<>v_expected THEN
      RAISE EXCEPTION 'Provide exactly one explicit quantity for each active variant and stock location' USING ERRCODE='22023';
    END IF;
    IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_allocation) x(value)
        WHERE jsonb_typeof(x.value)<>'object' OR NOT (x.value ?& ARRAY['variant_id','location_id','quantity'])
          OR jsonb_typeof(x.value->'variant_id')<>'string' OR jsonb_typeof(x.value->'location_id')<>'string'
          OR jsonb_typeof(x.value->'quantity') NOT IN ('number','string')) THEN
      RAISE EXCEPTION 'Allocation rows require variant_id, location_id and a numeric quantity' USING ERRCODE='22023';
    END IF;
    IF EXISTS(SELECT 1 FROM (SELECT (x.value->>'variant_id')::uuid variant_id,(x.value->>'location_id')::uuid location_id
        FROM jsonb_array_elements(p_allocation) x(value) GROUP BY 1,2 HAVING count(*)>1) duplicate_rows) THEN
      RAISE EXCEPTION 'Each variant and location allocation may be supplied once' USING ERRCODE='22023';
    END IF;
    IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_allocation) x(value)
        LEFT JOIN public.business_product_variants v ON v.business_id=p_business_id
          AND v.id=(x.value->>'variant_id')::uuid AND v.product_id=p_product_id AND v.lifecycle_status='active'
        LEFT JOIN public.business_stock_locations l ON l.business_id=p_business_id AND l.id=(x.value->>'location_id')::uuid
        WHERE v.id IS NULL OR l.id IS NULL OR (x.value->>'quantity')::numeric<0
          OR (x.value->>'quantity')::numeric<>round((x.value->>'quantity')::numeric,3)) THEN
      RAISE EXCEPTION 'Allocation references an invalid variant/location or has an invalid quantity' USING ERRCODE='23514';
    END IF;
    IF EXISTS(SELECT 1 FROM public.business_stock_locations l
        LEFT JOIN public.business_stock_location_balances b ON b.business_id=l.business_id
          AND b.location_id=l.id AND b.inventory_item_id=v_product.inventory_item_id
        WHERE l.business_id=p_business_id AND coalesce((SELECT sum((x.value->>'quantity')::numeric)
          FROM jsonb_array_elements(p_allocation) x(value) WHERE (x.value->>'location_id')::uuid=l.id),0)
          <>coalesce(b.quantity_on_hand,0)) THEN
      RAISE EXCEPTION 'Variant allocations must exactly reconcile to the aggregate quantity at every location' USING ERRCODE='23514';
    END IF;
  ELSIF jsonb_array_length(p_allocation)<>0 THEN
    RAISE EXCEPTION 'Variant-to-aggregate conversion derives quantities from existing physical stock; allocation must be empty' USING ERRCODE='22023';
  END IF;
  IF v_product.inventory_tracking_mode='variants' AND EXISTS(SELECT 1 FROM public.business_product_variants v
      WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.lifecycle_status='active'
        AND v.inventory_item_id IS NULL) THEN
    RAISE EXCEPTION 'Every active variant must have a canonical physical inventory identity' USING ERRCODE='55000';
  END IF;
  IF v_product.inventory_tracking_mode='aggregate' AND NOT EXISTS(SELECT 1 FROM public.business_product_variants v
      WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.lifecycle_status='active') THEN
    RAISE EXCEPTION 'At least one active physical variant is required' USING ERRCODE='23514';
  END IF;
  IF v_product.inventory_tracking_mode='aggregate' THEN
    PERFORM set_config('app.physical_inventory_link','on',true);
    FOR v_variant IN SELECT v.id,v.inventory_item_id FROM public.business_product_variants v
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.lifecycle_status='active'
        ORDER BY v.id FOR UPDATE
    LOOP
      v_item:=v_variant.inventory_item_id;
      IF v_item IS NULL THEN
        INSERT INTO public.business_inventory_items(business_id,item_class,base_unit,created_by)
          VALUES(p_business_id,'product_variant',v_product.base_unit,v_actor) RETURNING id INTO v_item;
        PERFORM set_config('app.variant_inventory_link','on',true);
        UPDATE public.business_product_variants SET inventory_item_id=v_item,last_change_reason=v_reason
          WHERE business_id=p_business_id AND id=v_variant.id;
        PERFORM set_config('app.variant_inventory_link','off',true);
      END IF;
      INSERT INTO public.business_stock_control(business_id,product_id,inventory_item_id,quantity_on_hand)
        VALUES(p_business_id,p_product_id,v_item,0) ON CONFLICT(business_id,inventory_item_id) DO NOTHING;
    END LOOP;
  END IF;
  INSERT INTO public.business_stock_location_balances(business_id,location_id,inventory_item_id,quantity_on_hand)
    SELECT p_business_id,l.id,v.inventory_item_id,0 FROM public.business_product_variants v
      CROSS JOIN public.business_stock_locations l WHERE v.business_id=p_business_id AND v.product_id=p_product_id
        AND v.inventory_item_id IS NOT NULL AND l.business_id=p_business_id
    ON CONFLICT(business_id,location_id,inventory_item_id) DO NOTHING;

  v_request:=jsonb_build_object('target_mode',p_target_mode,'allocation',p_allocation,'reason',v_reason);
  INSERT INTO public.business_inventory_tracking_conversions(business_id,product_id,source_mode,target_mode,
      reason,request_payload,idempotency_key,actor_user_id)
    VALUES(p_business_id,p_product_id,v_product.inventory_tracking_mode,p_target_mode,v_reason,v_request,v_key,v_actor)
    RETURNING id INTO v_conversion;
  IF v_product.inventory_tracking_mode='aggregate' THEN
    FOR v_location IN SELECT l.id,coalesce(b.quantity_on_hand,0)::numeric(18,3) AS source_qty
      FROM public.business_stock_locations l LEFT JOIN public.business_stock_location_balances b
        ON b.business_id=l.business_id AND b.location_id=l.id AND b.inventory_item_id=v_product.inventory_item_id
      WHERE l.business_id=p_business_id ORDER BY l.id FOR UPDATE OF l
    LOOP
      FOR v_variant IN SELECT v.id,v.inventory_item_id,(x->>'quantity')::numeric(18,3) AS allocated_qty,
          coalesce(b.quantity_on_hand,0)::numeric(18,3) AS target_before
        FROM public.business_product_variants v CROSS JOIN LATERAL jsonb_array_elements(p_allocation) x(value)
        LEFT JOIN public.business_stock_location_balances b ON b.business_id=p_business_id
          AND b.location_id=v_location.id AND b.inventory_item_id=v.inventory_item_id
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.lifecycle_status='active'
          AND v.id=(x.value->>'variant_id')::uuid AND (x.value->>'location_id')::uuid=v_location.id ORDER BY v.id
      LOOP
        INSERT INTO public.business_inventory_tracking_conversion_lines(business_id,conversion_id,location_id,
          source_inventory_item_id,target_inventory_item_id,target_variant_id,quantity_transferred,
          source_quantity_before,source_quantity_after,target_quantity_before,target_quantity_after)
        VALUES(p_business_id,v_conversion,v_location.id,v_product.inventory_item_id,v_variant.inventory_item_id,
          v_variant.id,v_variant.allocated_qty,v_location.source_qty,0,v_variant.target_before,v_variant.target_before+v_variant.allocated_qty);
      END LOOP;
    END LOOP;
    PERFORM set_config('app.location_balance_write','on',true);
    UPDATE public.business_stock_location_balances SET quantity_on_hand=0,stock_revision=stock_revision+1,updated_at=statement_timestamp()
      WHERE business_id=p_business_id AND inventory_item_id=v_product.inventory_item_id;
    UPDATE public.business_stock_control SET quantity_on_hand=0,updated_at=statement_timestamp()
      WHERE business_id=p_business_id AND inventory_item_id=v_product.inventory_item_id;
    UPDATE public.business_products SET inventory_tracking_mode='variants' WHERE business_id=p_business_id AND id=p_product_id;
    UPDATE public.business_stock_location_balances b SET quantity_on_hand=(x->>'quantity')::numeric(18,3),
        stock_revision=b.stock_revision+1,updated_at=statement_timestamp()
      FROM jsonb_array_elements(p_allocation) x(value) JOIN public.business_product_variants v
        ON v.business_id=p_business_id AND v.id=(x.value->>'variant_id')::uuid
      WHERE b.business_id=p_business_id AND b.location_id=(x.value->>'location_id')::uuid AND b.inventory_item_id=v.inventory_item_id;
    UPDATE public.business_stock_control s SET quantity_on_hand=(SELECT coalesce(sum(b.quantity_on_hand),0)
        FROM public.business_stock_location_balances b WHERE b.business_id=s.business_id AND b.inventory_item_id=s.inventory_item_id),
        updated_at=statement_timestamp()
      WHERE s.business_id=p_business_id AND s.inventory_item_id IN (SELECT v.inventory_item_id
        FROM public.business_product_variants v WHERE v.business_id=p_business_id AND v.product_id=p_product_id
          AND v.lifecycle_status='active');
  ELSE
    SELECT coalesce(sum(b.quantity_on_hand),0)::numeric(18,3) INTO v_target_before
      FROM public.business_stock_location_balances b WHERE b.business_id=p_business_id
        AND b.inventory_item_id=v_product.inventory_item_id;
    FOR v_variant IN SELECT v.id,v.inventory_item_id FROM public.business_product_variants v
        WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND v.inventory_item_id IS NOT NULL ORDER BY v.id FOR UPDATE
    LOOP
      SELECT coalesce(sum(b.quantity_on_hand),0)::numeric(18,3) INTO v_source_before
        FROM public.business_stock_location_balances b WHERE b.business_id=p_business_id AND b.inventory_item_id=v_variant.inventory_item_id;
      FOR v_location IN SELECT l.id,coalesce(b.quantity_on_hand,0)::numeric(18,3) AS source_qty
        FROM public.business_stock_locations l LEFT JOIN public.business_stock_location_balances b
          ON b.business_id=l.business_id AND b.location_id=l.id AND b.inventory_item_id=v_variant.inventory_item_id
        WHERE l.business_id=p_business_id ORDER BY l.id FOR UPDATE OF l
      LOOP
        SELECT coalesce(b.quantity_on_hand,0)::numeric(18,3) INTO v_target_before
          FROM public.business_stock_location_balances b WHERE b.business_id=p_business_id
            AND b.location_id=v_location.id AND b.inventory_item_id=v_product.inventory_item_id;
        INSERT INTO public.business_inventory_tracking_conversion_lines(business_id,conversion_id,location_id,
          source_inventory_item_id,target_inventory_item_id,source_variant_id,quantity_transferred,
          source_quantity_before,source_quantity_after,target_quantity_before,target_quantity_after)
        VALUES(p_business_id,v_conversion,v_location.id,v_variant.inventory_item_id,v_product.inventory_item_id,
          v_variant.id,v_location.source_qty,v_location.source_qty,0,v_target_before,v_target_before+v_location.source_qty);
      END LOOP;
    END LOOP;
    PERFORM set_config('app.location_balance_write','on',true);
    UPDATE public.business_stock_location_balances b SET quantity_on_hand=0,stock_revision=b.stock_revision+1,updated_at=statement_timestamp()
      WHERE b.business_id=p_business_id AND b.inventory_item_id IN (SELECT v.inventory_item_id
        FROM public.business_product_variants v WHERE v.business_id=p_business_id AND v.product_id=p_product_id
          AND v.inventory_item_id IS NOT NULL);
    UPDATE public.business_stock_control SET quantity_on_hand=0,updated_at=statement_timestamp()
      WHERE business_id=p_business_id AND inventory_item_id IN (SELECT v.inventory_item_id
        FROM public.business_product_variants v WHERE v.business_id=p_business_id AND v.product_id=p_product_id
          AND v.inventory_item_id IS NOT NULL);
    UPDATE public.business_products SET inventory_tracking_mode='aggregate' WHERE business_id=p_business_id AND id=p_product_id;
    UPDATE public.business_stock_location_balances b SET quantity_on_hand=x.quantity,
        stock_revision=b.stock_revision+1,updated_at=statement_timestamp()
      FROM (SELECT l.id AS location_id,coalesce(sum(c.quantity_transferred),0)::numeric(18,3) AS quantity
        FROM public.business_stock_locations l LEFT JOIN public.business_inventory_tracking_conversion_lines c
          ON c.business_id=p_business_id AND c.conversion_id=v_conversion AND c.location_id=l.id
        WHERE l.business_id=p_business_id GROUP BY l.id) x
      WHERE b.business_id=p_business_id AND b.location_id=x.location_id AND b.inventory_item_id=v_product.inventory_item_id;
    UPDATE public.business_stock_control SET quantity_on_hand=(SELECT coalesce(sum(c.quantity_transferred),0)
        FROM public.business_inventory_tracking_conversion_lines c WHERE c.business_id=p_business_id
          AND c.conversion_id=v_conversion),updated_at=statement_timestamp()
      WHERE business_id=p_business_id AND inventory_item_id=v_product.inventory_item_id;
  END IF;
  INSERT INTO public.business_variant_inventory_events(business_id,product_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,p_product_id,'tracking_mode_converted','tracking-conversion:'||v_key,
      jsonb_build_object('conversion_id',v_conversion,'from_mode',v_product.inventory_tracking_mode,'target_mode',p_target_mode,
        'reason',v_reason,'allocation_required',v_product.inventory_tracking_mode='aggregate'),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'product',p_product_id,'inventory_tracking_mode_converted',
      jsonb_build_object('conversion_id',v_conversion,'from_mode',v_product.inventory_tracking_mode,
        'target_mode',p_target_mode,'reason',v_reason,'idempotency_key',v_key));
  RETURN jsonb_build_object('conversion_id',v_conversion,'product_id',p_product_id,'tracking_mode',p_target_mode,
    'converted_lines',(SELECT count(*) FROM public.business_inventory_tracking_conversion_lines
      WHERE business_id=p_business_id AND conversion_id=v_conversion),'replayed',false);
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_preview_product_inventory_tracking_conversion(uuid,uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_convert_product_inventory_tracking_mode(uuid,uuid,text,jsonb,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_preview_product_inventory_tracking_conversion(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_convert_product_inventory_tracking_mode(uuid,uuid,text,jsonb,text,text) TO authenticated;

COMMIT;
