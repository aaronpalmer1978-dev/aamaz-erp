-- AAMAZ ERP P4a: non-financial customer orders with stock reservation and fulfilment.
-- Orders do not create prices, invoices, payments, revenue, GST or accounting entries.
BEGIN;

CREATE UNIQUE INDEX idx_business_customers_business_id_id
  ON public.business_customers(business_id, id);

CREATE TABLE public.business_sales_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  customer_id uuid NOT NULL,
  channel text NOT NULL CHECK (channel IN ('online','manual','telephone')),
  status text NOT NULL DEFAULT 'captured'
    CHECK (status IN ('captured','reserved','partially_fulfilled','fulfilled','cancelled')),
  idempotency_key text NOT NULL CHECK (
    idempotency_key = btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 80
  ),
  request_payload jsonb NOT NULL CHECK (jsonb_typeof(request_payload) = 'object'),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, idempotency_key),
  FOREIGN KEY (business_id, customer_id)
    REFERENCES public.business_customers(business_id, id) ON DELETE RESTRICT
);
CREATE INDEX idx_business_sales_orders_business_created
  ON public.business_sales_orders(business_id, created_at DESC);

CREATE TABLE public.business_sales_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  order_id uuid NOT NULL,
  product_id uuid NOT NULL,
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  reserved_quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  fulfilled_quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK (fulfilled_quantity >= 0),
  released_quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK (released_quantity >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, order_id, id),
  UNIQUE (business_id, order_id, product_id),
  CHECK (fulfilled_quantity + released_quantity <= reserved_quantity),
  CHECK (reserved_quantity <= quantity),
  FOREIGN KEY (business_id, order_id)
    REFERENCES public.business_sales_orders(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, product_id)
    REFERENCES public.business_products(business_id, id) ON DELETE RESTRICT
);
CREATE INDEX idx_business_sales_order_lines_product
  ON public.business_sales_order_lines(business_id, product_id, order_id);

CREATE TABLE public.business_sales_order_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  order_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('captured','reserved','fulfilled','cancelled')),
  idempotency_key text NOT NULL CHECK (
    idempotency_key = btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 100
  ),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  actor_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, idempotency_key),
  UNIQUE (business_id, order_id, id),
  FOREIGN KEY (business_id, order_id)
    REFERENCES public.business_sales_orders(business_id, id) ON DELETE RESTRICT
);
CREATE INDEX idx_business_sales_order_events_order_created
  ON public.business_sales_order_events(business_id, order_id, created_at DESC);

CREATE TABLE public.business_stock_reservation_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  order_id uuid NOT NULL,
  order_line_id uuid NOT NULL,
  event_id uuid NOT NULL,
  product_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('reserved','released','fulfilled')),
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  stock_movement_id uuid,
  actor_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((event_type = 'fulfilled' AND stock_movement_id IS NOT NULL)
      OR (event_type <> 'fulfilled' AND stock_movement_id IS NULL)),
  UNIQUE (event_id, order_line_id),
  FOREIGN KEY (business_id, order_id, order_line_id)
    REFERENCES public.business_sales_order_lines(business_id, order_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, order_id, event_id)
    REFERENCES public.business_sales_order_events(business_id, order_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, product_id)
    REFERENCES public.business_products(business_id, id) ON DELETE RESTRICT
);
CREATE INDEX idx_business_stock_reservation_events_line
  ON public.business_stock_reservation_events(business_id, order_line_id, created_at);

ALTER TABLE public.business_stock_movements
  ADD COLUMN source_type text,
  ADD COLUMN source_order_id uuid,
  ADD COLUMN source_order_line_id uuid;
ALTER TABLE public.business_stock_movements
  DROP CONSTRAINT business_stock_movements_movement_type_check,
  DROP CONSTRAINT business_stock_movements_check1,
  ADD CONSTRAINT business_stock_movements_movement_type_check
    CHECK (movement_type IN ('adjustment_increase','adjustment_decrease','order_fulfilment')),
  ADD CONSTRAINT business_stock_movements_balance_check
    CHECK (quantity_after = quantity_before + quantity_delta),
  ADD CONSTRAINT business_stock_movements_delta_type_check
    CHECK (
      (movement_type='adjustment_increase' AND quantity_delta > 0)
      OR (movement_type='adjustment_decrease' AND quantity_delta < 0)
      OR (movement_type='order_fulfilment' AND quantity_delta < 0)
    ),
  ADD CONSTRAINT business_stock_movements_order_source_check
    CHECK (
      (movement_type = 'order_fulfilment'
        AND source_type = 'sales_order'
        AND source_order_id IS NOT NULL
        AND source_order_line_id IS NOT NULL)
      OR (movement_type <> 'order_fulfilment'
        AND source_type IS NULL
        AND source_order_id IS NULL
        AND source_order_line_id IS NULL)
    ),
  ADD CONSTRAINT business_stock_movements_order_line_fk
    FOREIGN KEY (business_id, source_order_id, source_order_line_id)
    REFERENCES public.business_sales_order_lines(business_id, order_id, id) ON DELETE RESTRICT;
ALTER TABLE public.business_stock_movements
  ADD CONSTRAINT business_stock_movements_business_id_id_key UNIQUE (business_id,id);
ALTER TABLE public.business_stock_reservation_events
  ADD CONSTRAINT business_stock_reservation_events_movement_fk
  FOREIGN KEY (business_id,stock_movement_id)
  REFERENCES public.business_stock_movements(business_id,id) ON DELETE RESTRICT;

CREATE FUNCTION public.aamaz_guard_stock_adjustment_reversal()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_original public.business_stock_movements%ROWTYPE;
BEGIN
  IF NEW.reverses_movement_id IS NOT NULL THEN
    SELECT * INTO v_original FROM public.business_stock_movements
    WHERE id=NEW.reverses_movement_id AND business_id=NEW.business_id;
    IF NOT FOUND OR v_original.source_type IS NOT NULL
       OR v_original.movement_type NOT IN ('adjustment_increase','adjustment_decrease') THEN
      RAISE EXCEPTION 'Only a manual adjustment can be reversed by another adjustment'
        USING ERRCODE = '22023';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_stock_adjustment_reversal_guard
BEFORE INSERT ON public.business_stock_movements
FOR EACH ROW EXECUTE FUNCTION public.aamaz_guard_stock_adjustment_reversal();

CREATE FUNCTION public.aamaz_reject_sales_order_event_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Sales order and reservation events are immutable'
    USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER trg_business_sales_order_events_immutable
BEFORE UPDATE OR DELETE ON public.business_sales_order_events
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_sales_order_event_mutation();
CREATE TRIGGER trg_business_stock_reservation_events_immutable
BEFORE UPDATE OR DELETE ON public.business_stock_reservation_events
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_sales_order_event_mutation();

CREATE FUNCTION public.aamaz_guard_reserved_stock_floor()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_reserved numeric(18,3);
BEGIN
  SELECT COALESCE(sum(l.reserved_quantity - l.fulfilled_quantity - l.released_quantity), 0)
  INTO v_reserved
  FROM public.business_sales_order_lines l
  WHERE l.business_id = NEW.business_id AND l.product_id = NEW.product_id;
  IF NEW.quantity_on_hand < v_reserved THEN
    RAISE EXCEPTION 'Stock change would put on-hand below active customer reservations'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_stock_reserved_floor
BEFORE UPDATE OF quantity_on_hand ON public.business_stock_control
FOR EACH ROW EXECUTE FUNCTION public.aamaz_guard_reserved_stock_floor();

CREATE FUNCTION public.aamaz_create_sales_order(
  p_business_id uuid,
  p_customer_id uuid,
  p_channel text,
  p_lines jsonb,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_lines jsonb;
  v_payload jsonb;
  v_count integer;
  v_distinct_count integer;
  v_bad integer;
  v_order public.business_sales_orders%ROWTYPE;
  v_event_id uuid;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id AND m.user_id = v_actor
      AND m.is_active = true AND b.is_active = true AND m.role IN ('owner','admin')
  ) THEN
    RAISE EXCEPTION 'Active owner or admin membership required' USING ERRCODE = '42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id, 'sales_markets')
     OR NOT public.aamaz_has_module_view_access(p_business_id, 'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id, 'sales_markets', 'create') THEN
    RAISE EXCEPTION 'Sales order and inventory view permission required' USING ERRCODE = '42501';
  END IF;
  IF p_channel IS NULL OR p_channel NOT IN ('online','manual','telephone')
     OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 80
     OR jsonb_typeof(p_lines) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_lines) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid sales order request' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_lines) AS item
    WHERE jsonb_typeof(item) <> 'object'
       OR NOT (item ? 'product_id') OR NOT (item ? 'quantity')
       OR EXISTS (SELECT 1 FROM jsonb_object_keys(item) AS k WHERE k NOT IN ('product_id','quantity'))
       OR jsonb_typeof(item->'product_id') <> 'string'
       OR jsonb_typeof(item->'quantity') NOT IN ('string','number')
  ) THEN
    RAISE EXCEPTION 'Order lines must contain only product_id and quantity' USING ERRCODE = '22023';
  END IF;
  SELECT count(*), count(*) FILTER (
    WHERE x.product_id IS NULL OR x.quantity IS NULL OR x.quantity <= 0
       OR x.quantity <> round(x.quantity, 3)
       OR x.quantity::text ~* '^(nan|[+-]?infinity)$'
  ), count(DISTINCT x.product_id)
  INTO v_count, v_bad, v_distinct_count
  FROM jsonb_to_recordset(p_lines) AS x(product_id uuid, quantity numeric);
  IF v_bad <> 0 OR v_count <> jsonb_array_length(p_lines)
     OR v_distinct_count <> jsonb_array_length(p_lines) THEN
    RAISE EXCEPTION 'Order quantities must be finite positive values with at most three decimals and unique products'
      USING ERRCODE = '22023';
  END IF;
  SELECT jsonb_agg(jsonb_build_object(
      'product_id', x.product_id::text,
      'quantity', (x.quantity::numeric(18,3))::text
    ) ORDER BY x.product_id)
  INTO v_lines
  FROM jsonb_to_recordset(p_lines) AS x(product_id uuid, quantity numeric);
  v_payload := jsonb_build_object('customer_id', p_customer_id, 'channel', p_channel, 'lines', v_lines);

  SELECT * INTO v_order FROM public.business_sales_orders
  WHERE business_id = p_business_id AND idempotency_key = btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_order.request_payload IS DISTINCT FROM v_payload THEN
      RAISE EXCEPTION 'Idempotency key was already used for a different sales order'
        USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('order_id', v_order.id, 'status', v_order.status, 'replayed', true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.business_customers c
    WHERE c.business_id = p_business_id AND c.id = p_customer_id AND c.is_active = true
  ) THEN
    RAISE EXCEPTION 'Active business customer not found' USING ERRCODE = 'P0002';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(v_lines) AS x(product_id uuid, quantity numeric)
    LEFT JOIN public.business_products p
      ON p.business_id = p_business_id AND p.id = x.product_id AND p.is_active = true
    WHERE p.id IS NULL
  ) THEN
    RAISE EXCEPTION 'One or more active business products were not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.business_sales_orders(
    business_id, customer_id, channel, idempotency_key, request_payload, created_by
  ) VALUES (
    p_business_id, p_customer_id, p_channel, btrim(p_idempotency_key), v_payload, v_actor
  ) ON CONFLICT (business_id,idempotency_key) DO NOTHING RETURNING * INTO v_order;
  IF NOT FOUND THEN
    SELECT * INTO v_order FROM public.business_sales_orders
    WHERE business_id=p_business_id AND idempotency_key=btrim(p_idempotency_key);
    IF NOT FOUND OR v_order.request_payload IS DISTINCT FROM v_payload THEN
      RAISE EXCEPTION 'Idempotency key was already used for a different sales order'
        USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('order_id',v_order.id,'status',v_order.status,'replayed',true);
  END IF;
  INSERT INTO public.business_sales_order_lines(business_id, order_id, product_id, quantity)
  SELECT p_business_id, v_order.id, x.product_id, x.quantity::numeric(18,3)
  FROM jsonb_to_recordset(v_lines) AS x(product_id uuid, quantity numeric);
  INSERT INTO public.business_sales_order_events(
    business_id, order_id, event_type, idempotency_key, details, actor_user_id
  ) VALUES (
    p_business_id, v_order.id, 'captured', 'capture:' || btrim(p_idempotency_key), v_payload, v_actor
  ) RETURNING id INTO v_event_id;
  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    p_business_id, v_actor, 'sales_order', v_order.id, 'sales_order_captured',
    jsonb_build_object('channel',p_channel,'line_count',jsonb_array_length(v_lines),'customer_id',p_customer_id)
  );
  RETURN jsonb_build_object('order_id', v_order.id, 'status', 'captured', 'replayed', false);
END;
$$;

CREATE FUNCTION public.aamaz_transition_sales_order(
  p_business_id uuid,
  p_order_id uuid,
  p_action text,
  p_quantities jsonb,
  p_reason text,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_order public.business_sales_orders%ROWTYPE;
  v_existing public.business_sales_order_events%ROWTYPE;
  v_details jsonb;
  v_quantities jsonb;
  v_event_id uuid;
  v_line record;
  v_on_hand numeric(18,3);
  v_reserved numeric(18,3);
  v_outstanding numeric(18,3);
  v_after numeric(18,3);
  v_movement_id uuid;
  v_status text;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id AND m.user_id = v_actor
      AND m.is_active = true AND b.is_active = true AND m.role IN ('owner','admin')
  ) THEN
    RAISE EXCEPTION 'Active owner or admin membership required' USING ERRCODE = '42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id, 'sales_markets')
     OR NOT public.aamaz_has_module_view_access(p_business_id, 'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id, 'sales_markets', 'approve') THEN
    RAISE EXCEPTION 'Sales order approval and inventory view permission required' USING ERRCODE = '42501';
  END IF;
  IF p_action IS NULL OR p_action NOT IN ('reserve','fulfil','cancel')
     OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Invalid sales order action' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_order FROM public.business_sales_orders
  WHERE business_id = p_business_id AND id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sales order not found' USING ERRCODE = 'P0002';
  END IF;
  IF p_action = 'reserve' THEN
    IF p_quantities IS DISTINCT FROM '[]'::jsonb OR nullif(btrim(coalesce(p_reason,'')), '') IS NOT NULL THEN
      RAISE EXCEPTION 'Reservation does not accept quantities or a reason' USING ERRCODE = '22023';
    END IF;
    v_details := jsonb_build_object('action','reserve');
  ELSIF p_action = 'cancel' THEN
    IF length(btrim(coalesce(p_reason,''))) NOT BETWEEN 1 AND 500
       OR p_quantities IS DISTINCT FROM '[]'::jsonb THEN
      RAISE EXCEPTION 'Cancellation requires a reason and no quantities' USING ERRCODE = '22023';
    END IF;
    v_details := jsonb_build_object('action','cancel','request_reason',btrim(p_reason));
  ELSE
    IF jsonb_typeof(p_quantities) IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_quantities) NOT BETWEEN 1 AND 100
       OR nullif(btrim(coalesce(p_reason,'')), '') IS NOT NULL THEN
      RAISE EXCEPTION 'Fulfilment requires quantity lines and no reason' USING ERRCODE = '22023';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_quantities) AS item
      WHERE jsonb_typeof(item) <> 'object'
         OR NOT (item ? 'line_id') OR NOT (item ? 'quantity')
         OR EXISTS (SELECT 1 FROM jsonb_object_keys(item) AS k WHERE k NOT IN ('line_id','quantity'))
         OR jsonb_typeof(item->'line_id') <> 'string'
         OR jsonb_typeof(item->'quantity') NOT IN ('string','number')
    ) THEN
      RAISE EXCEPTION 'Fulfilment lines must contain only line_id and quantity' USING ERRCODE = '22023';
    END IF;
    IF (SELECT count(DISTINCT x.line_id) FROM jsonb_to_recordset(p_quantities) AS x(line_id uuid,quantity numeric))
       <> jsonb_array_length(p_quantities)
       OR EXISTS (
         SELECT 1 FROM jsonb_to_recordset(p_quantities) AS x(line_id uuid,quantity numeric)
         LEFT JOIN public.business_sales_order_lines l
           ON l.business_id=p_business_id AND l.order_id=p_order_id AND l.id=x.line_id
         WHERE l.id IS NULL OR x.quantity IS NULL OR x.quantity <= 0
            OR x.quantity <> round(x.quantity,3)
            OR x.quantity::text ~* '^(nan|[+-]?infinity)$'
       ) THEN
      RAISE EXCEPTION 'Fulfilment quantity must be positive and no greater than the remaining reservation'
        USING ERRCODE = '22023';
    END IF;
    SELECT jsonb_agg(jsonb_build_object(
      'line_id',x.line_id::text,'quantity',(x.quantity::numeric(18,3))::text
    ) ORDER BY x.line_id)
    INTO v_quantities FROM jsonb_to_recordset(p_quantities) AS x(line_id uuid,quantity numeric);
    v_details := jsonb_build_object('action','fulfil','quantities',coalesce(v_quantities,'[]'::jsonb));
  END IF;

  SELECT * INTO v_existing FROM public.business_sales_order_events
  WHERE business_id = p_business_id AND idempotency_key = btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_existing.order_id <> p_order_id
       OR (p_action='fulfil' AND v_existing.event_type<>'fulfilled')
       OR (p_action='reserve' AND v_existing.event_type<>'reserved')
       OR (p_action='cancel' AND v_existing.event_type<>'cancelled')
       OR v_existing.details IS DISTINCT FROM v_details THEN
      RAISE EXCEPTION 'Idempotency key was already used for another order action'
        USING ERRCODE = '22023';
    END IF;
    SELECT status INTO v_status FROM public.business_sales_orders WHERE id = p_order_id;
    RETURN jsonb_build_object('order_id',p_order_id,'status',v_status,'replayed',true);
  END IF;

  IF p_action = 'reserve' THEN
    IF v_order.status <> 'captured' THEN
      RAISE EXCEPTION 'Only a captured order can be reserved' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.business_inventory_settings s
      WHERE s.business_id = p_business_id AND s.posting_enabled = true
    ) THEN
      RAISE EXCEPTION 'Inventory posting is disabled' USING ERRCODE = '55000';
    END IF;
    INSERT INTO public.business_sales_order_events(
      business_id,order_id,event_type,idempotency_key,details,actor_user_id
    ) VALUES (p_business_id,p_order_id,'reserved',btrim(p_idempotency_key),v_details,v_actor)
    RETURNING id INTO v_event_id;
    FOR v_line IN
      SELECT * FROM public.business_sales_order_lines
      WHERE business_id = p_business_id AND order_id = p_order_id ORDER BY product_id
    LOOP
      INSERT INTO public.business_stock_control(business_id,product_id,quantity_on_hand)
      VALUES (p_business_id,v_line.product_id,0) ON CONFLICT (business_id,product_id) DO NOTHING;
      SELECT quantity_on_hand INTO v_on_hand FROM public.business_stock_control
      WHERE business_id = p_business_id AND product_id = v_line.product_id FOR UPDATE;
      SELECT COALESCE(sum(l.reserved_quantity-l.fulfilled_quantity-l.released_quantity),0)
      INTO v_reserved FROM public.business_sales_order_lines l
      WHERE l.business_id = p_business_id AND l.product_id = v_line.product_id;
      IF v_on_hand-v_reserved < v_line.quantity THEN
        RAISE EXCEPTION 'Insufficient available stock for product %', v_line.product_id
          USING ERRCODE = '23514';
      END IF;
      UPDATE public.business_sales_order_lines
      SET reserved_quantity = quantity
      WHERE business_id = p_business_id AND id = v_line.id;
      INSERT INTO public.business_stock_reservation_events(
        business_id,order_id,order_line_id,event_id,product_id,event_type,quantity,actor_user_id
      ) VALUES (p_business_id,p_order_id,v_line.id,v_event_id,v_line.product_id,'reserved',v_line.quantity,v_actor);
    END LOOP;
    UPDATE public.business_sales_orders SET status='reserved',updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND id=p_order_id;
    v_status := 'reserved';

  ELSIF p_action = 'fulfil' THEN
    IF v_order.status NOT IN ('reserved','partially_fulfilled')
       OR jsonb_typeof(p_quantities) IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_quantities) NOT BETWEEN 1 AND 100 THEN
      RAISE EXCEPTION 'Invalid fulfilment request or order state' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.business_inventory_settings s
      WHERE s.business_id = p_business_id AND s.posting_enabled = true
    ) THEN
      RAISE EXCEPTION 'Inventory posting is disabled' USING ERRCODE = '55000';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(p_quantities) AS item
      WHERE jsonb_typeof(item) <> 'object'
         OR NOT (item ? 'line_id') OR NOT (item ? 'quantity')
         OR EXISTS (SELECT 1 FROM jsonb_object_keys(item) AS k WHERE k NOT IN ('line_id','quantity'))
         OR jsonb_typeof(item->'line_id') <> 'string'
         OR jsonb_typeof(item->'quantity') NOT IN ('string','number')
    ) THEN
      RAISE EXCEPTION 'Fulfilment lines must contain only line_id and quantity' USING ERRCODE = '22023';
    END IF;
    IF (SELECT count(DISTINCT x.line_id) FROM jsonb_to_recordset(p_quantities) AS x(line_id uuid,quantity numeric))
       <> jsonb_array_length(p_quantities)
       OR EXISTS (
         SELECT 1 FROM jsonb_to_recordset(p_quantities) AS x(line_id uuid,quantity numeric)
         LEFT JOIN public.business_sales_order_lines l
           ON l.business_id=p_business_id AND l.order_id=p_order_id AND l.id=x.line_id
         WHERE l.id IS NULL OR x.quantity IS NULL OR x.quantity <= 0
            OR x.quantity <> round(x.quantity,3)
            OR x.quantity::text ~* '^(nan|[+-]?infinity)$'
            OR x.quantity > l.reserved_quantity-l.fulfilled_quantity-l.released_quantity
       ) THEN
      RAISE EXCEPTION 'Fulfilment quantity must be positive and no greater than the remaining reservation'
        USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.business_sales_order_events(
      business_id,order_id,event_type,idempotency_key,details,actor_user_id
    ) VALUES (p_business_id,p_order_id,'fulfilled',btrim(p_idempotency_key),v_details,v_actor)
    RETURNING id INTO v_event_id;

    FOR v_line IN
      SELECT l.id AS line_id,l.product_id,x.quantity::numeric(18,3) AS quantity
      FROM jsonb_to_recordset(v_quantities) AS x(line_id uuid,quantity numeric)
      JOIN public.business_sales_order_lines l
        ON l.business_id=p_business_id AND l.order_id=p_order_id AND l.id=x.line_id
      ORDER BY l.product_id
    LOOP
      SELECT quantity_on_hand INTO v_on_hand FROM public.business_stock_control
      WHERE business_id=p_business_id AND product_id=v_line.product_id FOR UPDATE;
      SELECT reserved_quantity-fulfilled_quantity-released_quantity INTO v_outstanding
      FROM public.business_sales_order_lines
      WHERE business_id=p_business_id AND order_id=p_order_id AND id=v_line.line_id FOR UPDATE;
      IF v_on_hand < v_line.quantity OR v_outstanding < v_line.quantity THEN
        RAISE EXCEPTION 'Stock or reservation changed before fulfilment' USING ERRCODE = '23514';
      END IF;
      UPDATE public.business_sales_order_lines
      SET fulfilled_quantity=fulfilled_quantity+v_line.quantity
      WHERE business_id=p_business_id AND order_id=p_order_id AND id=v_line.line_id;
      v_after := v_on_hand-v_line.quantity;
      UPDATE public.business_stock_control SET quantity_on_hand=v_after,updated_at=statement_timestamp()
      WHERE business_id=p_business_id AND product_id=v_line.product_id;
      INSERT INTO public.business_stock_movements(
        business_id,product_id,movement_type,quantity_delta,quantity_before,quantity_after,
        reason,idempotency_key,actor_user_id,source_type,source_order_id,source_order_line_id
      ) VALUES (
        p_business_id,v_line.product_id,'order_fulfilment',-v_line.quantity,v_on_hand,v_after,
        'Customer order fulfilment',
        'fulfil:'||v_event_id::text||':'||v_line.line_id::text,
        v_actor,'sales_order',p_order_id,v_line.line_id
      ) RETURNING id INTO v_movement_id;
      INSERT INTO public.business_stock_reservation_events(
        business_id,order_id,order_line_id,event_id,product_id,event_type,quantity,
        stock_movement_id,actor_user_id
      ) VALUES (p_business_id,p_order_id,v_line.line_id,v_event_id,v_line.product_id,'fulfilled',
        v_line.quantity,v_movement_id,v_actor);
    END LOOP;
    IF NOT EXISTS (
      SELECT 1 FROM public.business_sales_order_lines l
      WHERE l.business_id=p_business_id AND l.order_id=p_order_id
        AND l.fulfilled_quantity <> l.quantity
    ) THEN
      v_status := 'fulfilled';
    ELSE
      v_status := 'partially_fulfilled';
    END IF;
    UPDATE public.business_sales_orders SET status=v_status,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND id=p_order_id;

  ELSE
    IF v_order.status NOT IN ('captured','reserved','partially_fulfilled') THEN
      RAISE EXCEPTION 'Only an open order can be cancelled and a reason is required' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.business_sales_order_events(
      business_id,order_id,event_type,idempotency_key,details,actor_user_id
    ) VALUES (p_business_id,p_order_id,'cancelled',btrim(p_idempotency_key),v_details,v_actor)
    RETURNING id INTO v_event_id;
    FOR v_line IN
      SELECT * FROM public.business_sales_order_lines
      WHERE business_id=p_business_id AND order_id=p_order_id ORDER BY product_id
    LOOP
      v_outstanding := v_line.reserved_quantity-v_line.fulfilled_quantity-v_line.released_quantity;
      IF v_outstanding > 0 THEN
        UPDATE public.business_sales_order_lines
        SET released_quantity=released_quantity+v_outstanding
        WHERE business_id=p_business_id AND order_id=p_order_id AND id=v_line.id;
        INSERT INTO public.business_stock_reservation_events(
          business_id,order_id,order_line_id,event_id,product_id,event_type,quantity,actor_user_id
        ) VALUES (p_business_id,p_order_id,v_line.id,v_event_id,v_line.product_id,'released',v_outstanding,v_actor);
      END IF;
    END LOOP;
    UPDATE public.business_sales_orders SET status='cancelled',updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND id=p_order_id;
    v_status := 'cancelled';
  END IF;

  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    p_business_id,v_actor,'sales_order',p_order_id,'sales_order_'||p_action,
    jsonb_build_object('event_id',v_event_id,'details',v_details)
  );
  RETURN jsonb_build_object('order_id',p_order_id,'status',v_status,'replayed',false);
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_reject_sales_order_event_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_guard_reserved_stock_floor() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_guard_stock_adjustment_reversal() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_create_sales_order(uuid,uuid,text,jsonb,text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.aamaz_transition_sales_order(uuid,uuid,text,jsonb,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_sales_order(uuid,uuid,text,jsonb,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_transition_sales_order(uuid,uuid,text,jsonb,text,text) TO authenticated;

ALTER TABLE public.business_sales_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_sales_order_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_sales_order_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stock_reservation_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_sales_orders,public.business_sales_order_lines,
  public.business_sales_order_events,public.business_stock_reservation_events
  FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_sales_orders,public.business_sales_order_lines,
  public.business_sales_order_events,public.business_stock_reservation_events TO authenticated;

CREATE POLICY business_sales_orders_read ON public.business_sales_orders FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'sales_markets'));
CREATE POLICY business_sales_order_lines_read ON public.business_sales_order_lines FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'sales_markets'));
CREATE POLICY business_sales_order_events_read ON public.business_sales_order_events FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'sales_markets'));
CREATE POLICY business_stock_reservation_events_read ON public.business_stock_reservation_events FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'sales_markets'));

COMMENT ON TABLE public.business_sales_orders IS
  'Non-financial customer order shell. Pricing, invoices, payments, GST and journals are intentionally excluded pending accounting policy approval.';
COMMENT ON TABLE public.business_sales_order_lines IS
  'Quantity-only order lines; reservations do not change physical stock, fulfilment does.';
COMMENT ON TABLE public.business_stock_reservation_events IS
  'Append-only reservation, fulfilment and release ledger for customer order lines.';
COMMENT ON FUNCTION public.aamaz_create_sales_order(uuid,uuid,text,jsonb,text) IS
  'Captures a business-scoped, quantity-only customer order with idempotency and audited transaction boundaries.';
COMMENT ON FUNCTION public.aamaz_transition_sales_order(uuid,uuid,text,jsonb,text,text) IS
  'Reserves available stock, fulfils reserved quantities once, or releases outstanding reservations on cancellation; stock postings remain gated by the business inventory flag.';

COMMIT;
