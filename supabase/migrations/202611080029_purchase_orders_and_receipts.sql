-- P7c: purchase orders, approval and partial goods receipts.
-- Orders do not store prices, GST, payables, payments or accounting entries.
-- Receipt posting always checks the existing default-off inventory gate.
BEGIN;

CREATE TABLE public.business_purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  supplier_id uuid NOT NULL,
  supplier_name_snapshot text NOT NULL CHECK (length(btrim(supplier_name_snapshot)) BETWEEN 1 AND 200),
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','approved','partially_received','received')),
  idempotency_key text NOT NULL CHECK (
    idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 80
  ),
  request_payload jsonb NOT NULL CHECK (jsonb_typeof(request_payload)='array'),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,supplier_id)
    REFERENCES public.business_suppliers(business_id,id) ON DELETE RESTRICT,
  CHECK ((status='draft' AND approved_by IS NULL AND approved_at IS NULL)
      OR (status<>'draft' AND approved_by IS NOT NULL AND approved_at IS NOT NULL))
);

CREATE TABLE public.business_purchase_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  purchase_order_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number BETWEEN 1 AND 100),
  supplier_product_id uuid NOT NULL,
  product_id uuid NOT NULL,
  supplier_item_code_snapshot text,
  supplier_product_name_snapshot text,
  product_sku_snapshot text NOT NULL,
  product_name_snapshot text NOT NULL,
  purchase_unit_snapshot text NOT NULL,
  inventory_unit_snapshot text NOT NULL,
  units_per_purchase_unit_snapshot numeric(18,9) NOT NULL CHECK (units_per_purchase_unit_snapshot>0),
  ordered_purchase_quantity numeric(18,6) NOT NULL CHECK (ordered_purchase_quantity>0),
  ordered_inventory_quantity numeric(36,15) NOT NULL CHECK (ordered_inventory_quantity>0),
  received_purchase_quantity numeric(18,6) NOT NULL DEFAULT 0
    CHECK (received_purchase_quantity>=0 AND received_purchase_quantity<=ordered_purchase_quantity),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,purchase_order_id,line_number),
  UNIQUE (business_id,purchase_order_id,id),
  UNIQUE (business_id,purchase_order_id,supplier_product_id),
  FOREIGN KEY (business_id,purchase_order_id)
    REFERENCES public.business_purchase_orders(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,supplier_product_id)
    REFERENCES public.business_supplier_products(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,product_id)
    REFERENCES public.business_products(business_id,id) ON DELETE RESTRICT
);

CREATE TABLE public.business_purchase_order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  purchase_order_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('created','approved','receipt_posted')),
  idempotency_key text NOT NULL CHECK (
    idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120
  ),
  request_payload jsonb NOT NULL CHECK (jsonb_typeof(request_payload)='object'),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details)='object'),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,purchase_order_id)
    REFERENCES public.business_purchase_orders(business_id,id) ON DELETE RESTRICT
);

CREATE TABLE public.business_purchase_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  purchase_order_id uuid NOT NULL,
  idempotency_key text NOT NULL CHECK (
    idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 80
  ),
  request_payload jsonb NOT NULL CHECK (jsonb_typeof(request_payload)='array'),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,purchase_order_id)
    REFERENCES public.business_purchase_orders(business_id,id) ON DELETE RESTRICT
);

CREATE TABLE public.business_purchase_receipt_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  receipt_id uuid NOT NULL,
  purchase_order_id uuid NOT NULL,
  purchase_order_line_id uuid NOT NULL,
  product_id uuid NOT NULL,
  purchase_quantity numeric(18,6) NOT NULL CHECK (purchase_quantity>0),
  purchase_unit_snapshot text NOT NULL,
  inventory_quantity numeric(18,3) NOT NULL CHECK (inventory_quantity>0),
  inventory_unit_snapshot text NOT NULL,
  units_per_purchase_unit_snapshot numeric(18,9) NOT NULL CHECK (units_per_purchase_unit_snapshot>0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,receipt_id,id),
  UNIQUE (business_id,receipt_id,purchase_order_line_id),
  FOREIGN KEY (business_id,receipt_id)
    REFERENCES public.business_purchase_receipts(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,purchase_order_id,purchase_order_line_id)
    REFERENCES public.business_purchase_order_lines(business_id,purchase_order_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,product_id)
    REFERENCES public.business_products(business_id,id) ON DELETE RESTRICT
);

CREATE INDEX idx_business_purchase_orders_recent
  ON public.business_purchase_orders(business_id,created_at DESC,id DESC);
CREATE INDEX idx_business_purchase_order_lines_order
  ON public.business_purchase_order_lines(business_id,purchase_order_id,line_number);
CREATE INDEX idx_business_purchase_receipts_order
  ON public.business_purchase_receipts(business_id,purchase_order_id,created_at DESC);

ALTER TABLE public.business_stock_movements
  ADD COLUMN source_purchase_receipt_id uuid,
  ADD COLUMN source_purchase_receipt_line_id uuid;

ALTER TABLE public.business_stock_movements
  DROP CONSTRAINT business_stock_movements_movement_type_check,
  DROP CONSTRAINT business_stock_movements_delta_type_check,
  DROP CONSTRAINT business_stock_movements_order_source_check,
  ADD CONSTRAINT business_stock_movements_movement_type_check CHECK (movement_type IN (
    'adjustment_increase','adjustment_decrease','order_fulfilment',
    'stocktake_increase','stocktake_decrease','purchase_receipt'
  )),
  ADD CONSTRAINT business_stock_movements_delta_type_check CHECK (
    (movement_type='adjustment_increase' AND quantity_delta>0)
    OR (movement_type='adjustment_decrease' AND quantity_delta<0)
    OR (movement_type='order_fulfilment' AND quantity_delta<0)
    OR (movement_type='stocktake_increase' AND quantity_delta>0)
    OR (movement_type='stocktake_decrease' AND quantity_delta<0)
    OR (movement_type='purchase_receipt' AND quantity_delta>0)
  ),
  ADD CONSTRAINT business_stock_movements_order_source_check CHECK (
    (movement_type='order_fulfilment'
      AND source_type='sales_order'
      AND source_order_id IS NOT NULL AND source_order_line_id IS NOT NULL
      AND source_stocktake_id IS NULL AND source_stocktake_line_id IS NULL
      AND source_purchase_receipt_id IS NULL AND source_purchase_receipt_line_id IS NULL)
    OR (movement_type IN ('stocktake_increase','stocktake_decrease')
      AND source_type='stocktake'
      AND source_order_id IS NULL AND source_order_line_id IS NULL
      AND source_stocktake_id IS NOT NULL AND source_stocktake_line_id IS NOT NULL
      AND source_purchase_receipt_id IS NULL AND source_purchase_receipt_line_id IS NULL)
    OR (movement_type IN ('adjustment_increase','adjustment_decrease')
      AND source_type IS NULL
      AND source_order_id IS NULL AND source_order_line_id IS NULL
      AND source_stocktake_id IS NULL AND source_stocktake_line_id IS NULL
      AND source_purchase_receipt_id IS NULL AND source_purchase_receipt_line_id IS NULL)
    OR (movement_type='purchase_receipt'
      AND source_type='purchase_receipt'
      AND source_order_id IS NULL AND source_order_line_id IS NULL
      AND source_stocktake_id IS NULL AND source_stocktake_line_id IS NULL
      AND source_purchase_receipt_id IS NOT NULL AND source_purchase_receipt_line_id IS NOT NULL)
  );

ALTER TABLE public.business_stock_movements
  ADD CONSTRAINT business_stock_movements_purchase_receipt_line_fk
    FOREIGN KEY (business_id,source_purchase_receipt_id,source_purchase_receipt_line_id)
    REFERENCES public.business_purchase_receipt_lines(business_id,receipt_id,id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX idx_business_stock_movements_one_purchase_receipt_post
  ON public.business_stock_movements(business_id,source_purchase_receipt_line_id)
  WHERE source_purchase_receipt_line_id IS NOT NULL;

CREATE FUNCTION public.aamaz_reject_purchase_event_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Purchase order and receipt history is immutable'
    USING ERRCODE='42501';
END;
$$;

CREATE TRIGGER trg_business_purchase_order_events_immutable
BEFORE UPDATE OR DELETE ON public.business_purchase_order_events
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_purchase_event_mutation();
CREATE TRIGGER trg_business_purchase_receipts_immutable
BEFORE UPDATE OR DELETE ON public.business_purchase_receipts
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_purchase_event_mutation();
CREATE TRIGGER trg_business_purchase_receipt_lines_immutable
BEFORE UPDATE OR DELETE ON public.business_purchase_receipt_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_purchase_event_mutation();

CREATE FUNCTION public.aamaz_list_purchasing_supplier_items(p_business_id uuid)
RETURNS TABLE (
  id uuid, supplier_id uuid, product_id uuid, supplier_item_code text,
  supplier_product_name text, purchase_unit text, inventory_unit text,
  units_per_purchase_unit numeric, supplier_name text, sku text, product_name text
)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.aamaz_has_module_view_access(p_business_id,'purchasing') THEN
    RAISE EXCEPTION 'Purchasing view permission required' USING ERRCODE='42501';
  END IF;
  RETURN QUERY
  SELECT sp.id,sp.supplier_id,sp.product_id,sp.supplier_item_code,
    sp.supplier_product_name,sp.purchase_unit,sp.inventory_unit,
    sp.units_per_purchase_unit,s.supplier_name,p.sku,p.product_name
  FROM public.business_supplier_products sp
  JOIN public.business_suppliers s ON s.business_id=sp.business_id AND s.id=sp.supplier_id
  JOIN public.business_products p ON p.business_id=sp.business_id AND p.id=sp.product_id
  WHERE sp.business_id=p_business_id AND sp.is_active AND s.is_active
    AND p.is_active AND p.track_stock AND p.base_unit=sp.inventory_unit
  ORDER BY s.supplier_name,p.sku,sp.id;
END;
$$;

CREATE FUNCTION public.aamaz_create_purchase_order(
  p_business_id uuid,
  p_idempotency_key text,
  p_lines jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_supplier_id uuid;
  v_supplier_name text;
  v_order_id uuid;
  v_existing public.business_purchase_orders%ROWTYPE;
  v_count integer;
  v_locked integer;
  v_inserted integer;
BEGIN
  IF v_actor IS NULL OR NOT public.aamaz_has_module_view_access(p_business_id,'purchasing')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'purchasing','create') THEN
    RAISE EXCEPTION 'Purchasing create permission required' USING ERRCODE='42501';
  END IF;
  IF length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 80
     OR p_lines IS NULL OR jsonb_typeof(p_lines)<>'array'
     OR jsonb_array_length(p_lines) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid purchase order' USING ERRCODE='22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_lines) AS e(value)
    WHERE CASE WHEN jsonb_typeof(e.value)='object' THEN
      (SELECT count(*) FROM jsonb_object_keys(e.value))<>2
      OR jsonb_typeof(e.value->'supplier_product_id')<>'string'
      OR (e.value->>'supplier_product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR jsonb_typeof(e.value->'purchase_quantity')<>'string'
      OR CASE WHEN jsonb_typeof(e.value->'purchase_quantity')='string'
        AND (e.value->>'purchase_quantity') ~ '^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$'
        THEN (e.value->>'purchase_quantity')::numeric<=0 ELSE true END
      ELSE true END
  ) THEN RAISE EXCEPTION 'Invalid purchase order line' USING ERRCODE='22023'; END IF;
  v_count:=jsonb_array_length(p_lines);
  IF (SELECT count(DISTINCT (e.value->>'supplier_product_id')::uuid)
      FROM jsonb_array_elements(p_lines) AS e(value))<>v_count THEN
    RAISE EXCEPTION 'A supplier item may appear only once per purchase order' USING ERRCODE='22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(
    p_business_id::text||':purchase-order:'||btrim(p_idempotency_key),0));
  SELECT * INTO v_existing FROM public.business_purchase_orders
  WHERE business_id=p_business_id AND idempotency_key=btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_existing.request_payload IS DISTINCT FROM p_lines THEN
      RAISE EXCEPTION 'Idempotency key was used for different purchase order content' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('purchase_order_id',v_existing.id,'status',v_existing.status,'replayed',true);
  END IF;

  SELECT sp.supplier_id,s.supplier_name INTO v_supplier_id,v_supplier_name
  FROM jsonb_array_elements(p_lines) WITH ORDINALITY AS e(value,ordinality)
  JOIN public.business_supplier_products sp
    ON sp.business_id=p_business_id AND sp.id=(e.value->>'supplier_product_id')::uuid
  JOIN public.business_suppliers s ON s.business_id=p_business_id AND s.id=sp.supplier_id
  ORDER BY e.ordinality LIMIT 1;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active supplier item not found' USING ERRCODE='23503'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_lines) AS e(value)
    JOIN public.business_supplier_products sp
      ON sp.business_id=p_business_id AND sp.id=(e.value->>'supplier_product_id')::uuid
    WHERE sp.supplier_id<>v_supplier_id
  ) THEN RAISE EXCEPTION 'A purchase order must contain items from one supplier' USING ERRCODE='22023'; END IF;

  PERFORM 1
  FROM jsonb_array_elements(p_lines) AS e(value)
  JOIN public.business_supplier_products sp
    ON sp.business_id=p_business_id AND sp.id=(e.value->>'supplier_product_id')::uuid AND sp.is_active
  JOIN public.business_suppliers s
    ON s.business_id=p_business_id AND s.id=sp.supplier_id AND s.is_active
  JOIN public.business_products p
    ON p.business_id=p_business_id AND p.id=sp.product_id AND p.is_active AND p.track_stock
    AND p.base_unit=sp.inventory_unit
  ORDER BY sp.id FOR SHARE OF sp,s,p;
  GET DIAGNOSTICS v_locked=ROW_COUNT;
  IF v_locked<>v_count THEN
    RAISE EXCEPTION 'Every order line must reference an active tracked product and supplier item in this business'
      USING ERRCODE='23503';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_lines) AS e(value)
    JOIN public.business_supplier_products sp
      ON sp.business_id=p_business_id AND sp.id=(e.value->>'supplier_product_id')::uuid
    WHERE round((e.value->>'purchase_quantity')::numeric*sp.units_per_purchase_unit,3)
          <> (e.value->>'purchase_quantity')::numeric*sp.units_per_purchase_unit
       OR (e.value->>'purchase_quantity')::numeric*sp.units_per_purchase_unit
          > 999999999999999.999
  ) THEN
    RAISE EXCEPTION 'Converted order quantities must fit the inventory precision of three decimal places'
      USING ERRCODE='22023';
  END IF;

  INSERT INTO public.business_purchase_orders(
    business_id,supplier_id,supplier_name_snapshot,idempotency_key,request_payload,created_by
  ) VALUES (
    p_business_id,v_supplier_id,v_supplier_name,btrim(p_idempotency_key),p_lines,v_actor
  ) RETURNING id INTO v_order_id;

  INSERT INTO public.business_purchase_order_lines(
    business_id,purchase_order_id,line_number,supplier_product_id,product_id,
    supplier_item_code_snapshot,supplier_product_name_snapshot,product_sku_snapshot,
    product_name_snapshot,purchase_unit_snapshot,inventory_unit_snapshot,
    units_per_purchase_unit_snapshot,ordered_purchase_quantity,ordered_inventory_quantity
  )
  SELECT p_business_id,v_order_id,e.ordinality::integer,sp.id,p.id,
    sp.supplier_item_code,sp.supplier_product_name,p.sku,p.product_name,sp.purchase_unit,
    sp.inventory_unit,sp.units_per_purchase_unit,
    (e.value->>'purchase_quantity')::numeric(18,6),
    ((e.value->>'purchase_quantity')::numeric*sp.units_per_purchase_unit)::numeric(36,15)
  FROM jsonb_array_elements(p_lines) WITH ORDINALITY AS e(value,ordinality)
  JOIN public.business_supplier_products sp
    ON sp.business_id=p_business_id AND sp.id=(e.value->>'supplier_product_id')::uuid
  JOIN public.business_products p ON p.business_id=p_business_id AND p.id=sp.product_id
  ORDER BY e.ordinality;
  GET DIAGNOSTICS v_inserted=ROW_COUNT;
  IF v_inserted<>v_count THEN RAISE EXCEPTION 'Purchase order lines could not be saved' USING ERRCODE='23503'; END IF;

  INSERT INTO public.business_purchase_order_events(
    business_id,purchase_order_id,event_type,idempotency_key,request_payload,details,actor_user_id
  ) VALUES (
    p_business_id,v_order_id,'created','create:'||btrim(p_idempotency_key),
    jsonb_build_object('lines',p_lines),jsonb_build_object('supplier_id',v_supplier_id,'line_count',v_count),v_actor
  );
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES (p_business_id,v_actor,'purchase_order',v_order_id,'purchase_order_created',
    jsonb_build_object('supplier_id',v_supplier_id,'line_count',v_count,'financial_effect','none'));
  RETURN jsonb_build_object('purchase_order_id',v_order_id,'status','draft','replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_approve_purchase_order(
  p_business_id uuid,
  p_purchase_order_id uuid,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_order public.business_purchase_orders%ROWTYPE;
  v_event public.business_purchase_order_events%ROWTYPE;
  v_key text := 'approve:'||btrim(coalesce(p_idempotency_key,''));
BEGIN
  IF v_actor IS NULL OR NOT public.aamaz_has_module_view_access(p_business_id,'purchasing')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'purchasing','approve') THEN
    RAISE EXCEPTION 'Owner or explicitly granted Admin purchase approval is required' USING ERRCODE='42501';
  END IF;
  IF length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 80 OR p_purchase_order_id IS NULL THEN
    RAISE EXCEPTION 'Invalid purchase order approval' USING ERRCODE='22023';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_business_id::text||':'||v_key,0));
  SELECT * INTO v_event FROM public.business_purchase_order_events
  WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_event.purchase_order_id IS DISTINCT FROM p_purchase_order_id OR v_event.event_type<>'approved' THEN
      RAISE EXCEPTION 'Idempotency key was used for another purchase order action' USING ERRCODE='22023';
    END IF;
    SELECT * INTO v_order FROM public.business_purchase_orders
    WHERE business_id=p_business_id AND id=p_purchase_order_id;
    RETURN jsonb_build_object('purchase_order_id',p_purchase_order_id,'status',v_order.status,'replayed',true);
  END IF;
  SELECT * INTO v_order FROM public.business_purchase_orders
  WHERE business_id=p_business_id AND id=p_purchase_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Purchase order not found' USING ERRCODE='P0002'; END IF;
  IF v_order.status<>'draft' THEN RAISE EXCEPTION 'Only draft purchase orders can be approved' USING ERRCODE='55000'; END IF;
  UPDATE public.business_purchase_orders
  SET status='approved',approved_by=v_actor,approved_at=statement_timestamp(),updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND id=p_purchase_order_id;
  INSERT INTO public.business_purchase_order_events(
    business_id,purchase_order_id,event_type,idempotency_key,request_payload,details,actor_user_id
  ) VALUES (
    p_business_id,p_purchase_order_id,'approved',v_key,'{}'::jsonb,'{}'::jsonb,v_actor
  );
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES (p_business_id,v_actor,'purchase_order',p_purchase_order_id,'purchase_order_approved',
    jsonb_build_object('supplier_id',v_order.supplier_id));
  RETURN jsonb_build_object('purchase_order_id',p_purchase_order_id,'status','approved','replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_receive_purchase_order(
  p_business_id uuid,
  p_purchase_order_id uuid,
  p_idempotency_key text,
  p_lines jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_order public.business_purchase_orders%ROWTYPE;
  v_existing public.business_purchase_receipts%ROWTYPE;
  v_receipt_id uuid;
  v_receipt_line_id uuid;
  v_movement_id uuid;
  v_key text := btrim(coalesce(p_idempotency_key,''));
  v_count integer;
  v_locked integer;
  v_input record;
  v_inventory_quantity numeric(18,3);
  v_before numeric(18,3);
  v_after numeric(18,3);
  v_final_status text;
BEGIN
  IF v_actor IS NULL OR NOT public.aamaz_has_module_view_access(p_business_id,'purchasing')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'purchasing','receive') THEN
    RAISE EXCEPTION 'Owner or specifically granted purchasing receiver required' USING ERRCODE='42501';
  END IF;
  IF length(v_key) NOT BETWEEN 1 AND 80 OR p_purchase_order_id IS NULL
     OR p_lines IS NULL OR jsonb_typeof(p_lines)<>'array'
     OR jsonb_array_length(p_lines) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid purchase receipt' USING ERRCODE='22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_lines) AS e(value)
    WHERE CASE WHEN jsonb_typeof(e.value)='object' THEN
      (SELECT count(*) FROM jsonb_object_keys(e.value))<>2
      OR jsonb_typeof(e.value->'purchase_order_line_id')<>'string'
      OR (e.value->>'purchase_order_line_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR jsonb_typeof(e.value->'purchase_quantity')<>'string'
      OR CASE WHEN jsonb_typeof(e.value->'purchase_quantity')='string'
        AND (e.value->>'purchase_quantity') ~ '^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$'
        THEN (e.value->>'purchase_quantity')::numeric<=0 ELSE true END
      ELSE true END
  ) THEN RAISE EXCEPTION 'Invalid purchase receipt line' USING ERRCODE='22023'; END IF;
  v_count:=jsonb_array_length(p_lines);
  IF (SELECT count(DISTINCT (e.value->>'purchase_order_line_id')::uuid)
      FROM jsonb_array_elements(p_lines) AS e(value))<>v_count THEN
    RAISE EXCEPTION 'A purchase order line may appear only once per receipt' USING ERRCODE='22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_business_id::text||':purchase-receipt:'||v_key,0));
  SELECT * INTO v_existing FROM public.business_purchase_receipts
  WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing.purchase_order_id IS DISTINCT FROM p_purchase_order_id
       OR v_existing.request_payload IS DISTINCT FROM p_lines THEN
      RAISE EXCEPTION 'Idempotency key was used for different receipt content' USING ERRCODE='22023';
    END IF;
    SELECT * INTO v_order FROM public.business_purchase_orders
    WHERE business_id=p_business_id AND id=p_purchase_order_id;
    RETURN jsonb_build_object('receipt_id',v_existing.id,'purchase_order_id',p_purchase_order_id,
      'status',v_order.status,'replayed',true);
  END IF;

  SELECT * INTO v_order FROM public.business_purchase_orders
  WHERE business_id=p_business_id AND id=p_purchase_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Purchase order not found' USING ERRCODE='P0002'; END IF;
  IF v_order.status NOT IN ('approved','partially_received') THEN
    RAISE EXCEPTION 'Only approved purchase orders can receive goods' USING ERRCODE='55000';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.business_inventory_settings
      WHERE business_id=p_business_id AND posting_enabled=true) THEN
    RAISE EXCEPTION 'Inventory posting is disabled' USING ERRCODE='55000';
  END IF;

  PERFORM 1
  FROM jsonb_array_elements(p_lines) AS e(value)
  JOIN public.business_purchase_order_lines l
    ON l.business_id=p_business_id AND l.purchase_order_id=p_purchase_order_id
    AND l.id=(e.value->>'purchase_order_line_id')::uuid
  ORDER BY l.product_id,l.id FOR UPDATE OF l;
  GET DIAGNOSTICS v_locked=ROW_COUNT;
  IF v_locked<>v_count THEN RAISE EXCEPTION 'Receipt lines must belong to this purchase order' USING ERRCODE='23503'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_lines) AS e(value)
    JOIN public.business_purchase_order_lines l
      ON l.business_id=p_business_id AND l.purchase_order_id=p_purchase_order_id
      AND l.id=(e.value->>'purchase_order_line_id')::uuid
    WHERE l.received_purchase_quantity+(e.value->>'purchase_quantity')::numeric(18,6)>l.ordered_purchase_quantity
       OR round((e.value->>'purchase_quantity')::numeric*l.units_per_purchase_unit_snapshot,3)
          <> (e.value->>'purchase_quantity')::numeric*l.units_per_purchase_unit_snapshot
       OR (e.value->>'purchase_quantity')::numeric*l.units_per_purchase_unit_snapshot
          > 999999999999999.999
  ) THEN RAISE EXCEPTION 'Receipt exceeds the remaining order quantity or inventory unit precision' USING ERRCODE='23514'; END IF;

  INSERT INTO public.business_stock_control(business_id,product_id,quantity_on_hand)
  SELECT DISTINCT p_business_id,l.product_id,0
  FROM jsonb_array_elements(p_lines) AS e(value)
  JOIN public.business_purchase_order_lines l
    ON l.business_id=p_business_id AND l.purchase_order_id=p_purchase_order_id
    AND l.id=(e.value->>'purchase_order_line_id')::uuid
  ORDER BY l.product_id
  ON CONFLICT (business_id,product_id) DO NOTHING;
  PERFORM 1 FROM public.business_stock_control s
  JOIN (
    SELECT DISTINCT l.product_id FROM jsonb_array_elements(p_lines) AS e(value)
    JOIN public.business_purchase_order_lines l
      ON l.business_id=p_business_id AND l.purchase_order_id=p_purchase_order_id
      AND l.id=(e.value->>'purchase_order_line_id')::uuid
  ) chosen ON chosen.product_id=s.product_id
  WHERE s.business_id=p_business_id ORDER BY s.product_id FOR UPDATE OF s;

  INSERT INTO public.business_purchase_receipts(
    business_id,purchase_order_id,idempotency_key,request_payload,created_by
  ) VALUES (p_business_id,p_purchase_order_id,v_key,p_lines,v_actor)
  RETURNING id INTO v_receipt_id;

  FOR v_input IN
    SELECT l.id AS order_line_id,l.product_id,l.purchase_unit_snapshot,l.inventory_unit_snapshot,
      l.units_per_purchase_unit_snapshot,(e.value->>'purchase_quantity')::numeric(18,6) AS purchase_quantity,
      ((e.value->>'purchase_quantity')::numeric*l.units_per_purchase_unit_snapshot)::numeric(18,3) AS inventory_quantity
    FROM jsonb_array_elements(p_lines) AS e(value)
    JOIN public.business_purchase_order_lines l
      ON l.business_id=p_business_id AND l.purchase_order_id=p_purchase_order_id
      AND l.id=(e.value->>'purchase_order_line_id')::uuid
    ORDER BY l.product_id,l.id
  LOOP
    INSERT INTO public.business_purchase_receipt_lines(
      business_id,receipt_id,purchase_order_id,purchase_order_line_id,product_id,
      purchase_quantity,purchase_unit_snapshot,inventory_quantity,inventory_unit_snapshot,
      units_per_purchase_unit_snapshot
    ) VALUES (
      p_business_id,v_receipt_id,p_purchase_order_id,v_input.order_line_id,v_input.product_id,
      v_input.purchase_quantity,v_input.purchase_unit_snapshot,v_input.inventory_quantity,
      v_input.inventory_unit_snapshot,v_input.units_per_purchase_unit_snapshot
    ) RETURNING id INTO v_receipt_line_id;

    SELECT quantity_on_hand INTO v_before FROM public.business_stock_control
    WHERE business_id=p_business_id AND product_id=v_input.product_id FOR UPDATE;
    v_after:=v_before+v_input.inventory_quantity;
    UPDATE public.business_stock_control SET quantity_on_hand=v_after,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND product_id=v_input.product_id;
    INSERT INTO public.business_stock_movements(
      business_id,product_id,movement_type,quantity_delta,quantity_before,quantity_after,
      reason,idempotency_key,actor_user_id,source_type,
      source_purchase_receipt_id,source_purchase_receipt_line_id
    ) VALUES (
      p_business_id,v_input.product_id,'purchase_receipt',v_input.inventory_quantity,
      v_before,v_after,'Supplier goods receipt',
      'pr:'||v_receipt_id::text||':'||v_receipt_line_id::text,v_actor,'purchase_receipt',
      v_receipt_id,v_receipt_line_id
    ) RETURNING id INTO v_movement_id;
    UPDATE public.business_purchase_order_lines
    SET received_purchase_quantity=received_purchase_quantity+v_input.purchase_quantity
    WHERE business_id=p_business_id AND purchase_order_id=p_purchase_order_id AND id=v_input.order_line_id;
    INSERT INTO public.business_audit_events(
      business_id,actor_user_id,entity_type,entity_id,action,details
    ) VALUES (
      p_business_id,v_actor,'stock_movement',v_movement_id,'purchase_receipt_posted',
      jsonb_build_object('purchase_order_id',p_purchase_order_id,'receipt_id',v_receipt_id,
        'receipt_line_id',v_receipt_line_id,'product_id',v_input.product_id,
        'purchase_quantity',v_input.purchase_quantity::text,'purchase_unit',v_input.purchase_unit_snapshot,
        'inventory_quantity',v_input.inventory_quantity::text,'inventory_unit',v_input.inventory_unit_snapshot)
    );
  END LOOP;

  IF EXISTS (SELECT 1 FROM public.business_purchase_order_lines
      WHERE business_id=p_business_id AND purchase_order_id=p_purchase_order_id
        AND received_purchase_quantity<ordered_purchase_quantity) THEN
    v_final_status:='partially_received';
  ELSE
    v_final_status:='received';
  END IF;
  UPDATE public.business_purchase_orders SET status=v_final_status,updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND id=p_purchase_order_id;
  INSERT INTO public.business_purchase_order_events(
    business_id,purchase_order_id,event_type,idempotency_key,request_payload,details,actor_user_id
  ) VALUES (
    p_business_id,p_purchase_order_id,'receipt_posted','receipt:'||v_key,
    jsonb_build_object('lines',p_lines),jsonb_build_object('receipt_id',v_receipt_id,'line_count',v_count),v_actor
  );
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES (p_business_id,v_actor,'purchase_receipt',v_receipt_id,'purchase_receipt_posted',
    jsonb_build_object('purchase_order_id',p_purchase_order_id,'line_count',v_count,'status',v_final_status));
  RETURN jsonb_build_object('receipt_id',v_receipt_id,'purchase_order_id',p_purchase_order_id,
    'status',v_final_status,'replayed',false);
END;
$$;

ALTER TABLE public.business_purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_purchase_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_purchase_order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_purchase_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_purchase_receipt_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_purchase_orders,public.business_purchase_order_lines,
  public.business_purchase_order_events,public.business_purchase_receipts,
  public.business_purchase_receipt_lines FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_purchase_orders,public.business_purchase_order_lines,
  public.business_purchase_order_events,public.business_purchase_receipts,
  public.business_purchase_receipt_lines TO authenticated;

CREATE POLICY business_purchase_orders_read ON public.business_purchase_orders
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'purchasing'));
CREATE POLICY business_purchase_order_lines_read ON public.business_purchase_order_lines
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'purchasing'));
CREATE POLICY business_purchase_order_events_read ON public.business_purchase_order_events
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'purchasing'));
CREATE POLICY business_purchase_receipts_read ON public.business_purchase_receipts
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'purchasing'));
CREATE POLICY business_purchase_receipt_lines_read ON public.business_purchase_receipt_lines
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'purchasing'));

REVOKE ALL ON FUNCTION public.aamaz_reject_purchase_event_mutation() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_list_purchasing_supplier_items(uuid) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_create_purchase_order(uuid,text,jsonb) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_approve_purchase_order(uuid,uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_receive_purchase_order(uuid,uuid,text,jsonb) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_list_purchasing_supplier_items(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_create_purchase_order(uuid,text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_approve_purchase_order(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_receive_purchase_order(uuid,uuid,text,jsonb) TO authenticated;

COMMENT ON TABLE public.business_purchase_orders IS
  'Tenant-scoped purchase orders with immutable supplier/product/unit snapshots. No supplier price, GST, payable or payment fields are recorded.';
COMMENT ON TABLE public.business_purchase_receipts IS
  'Immutable partial or complete goods receipts. Each receipt posts only quantity to stock after explicit approval and inventory gate checks.';
COMMENT ON FUNCTION public.aamaz_receive_purchase_order(uuid,uuid,text,jsonb) IS
  'Owner or explicitly granted receiver posts an idempotent approved-PO receipt atomically with stock, movement and audit; inventory gate remains default-off.';

COMMIT;
