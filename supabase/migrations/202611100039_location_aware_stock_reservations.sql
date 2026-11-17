-- Stage 1 correction: reserve only stock physically held at the snapshotted location.
-- Also standardize tenant/item then location lock order for transfers and all
-- concurrent stock movements. No stock or financial posting is run by migration.
BEGIN;

-- Product tracking classification is stable during stock writes, but concurrent
-- stock writers only need compatible read locks on the product row. FOR UPDATE
-- here caused read-lock upgrades to deadlock under simultaneous adjustments.
-- FOR SHARE still blocks track_stock changes until the posting transaction ends.
CREATE OR REPLACE FUNCTION public.aamaz_require_tracked_stock_product()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_track_stock boolean;
BEGIN
  IF current_setting('app.physical_inventory_migration', true) = 'on' THEN
    RETURN NEW;
  END IF;
  SELECT p.track_stock INTO v_track_stock
  FROM public.business_products p
  WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id
  FOR SHARE;
  IF NOT FOUND OR NOT v_track_stock THEN
    RAISE EXCEPTION 'Product is not marked as stock-tracked'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

-- The unit-validation triggers also used FOR UPDATE on the product row.
-- Change only to a compatible share lock: product-unit edits still wait, while
-- simultaneous stock writers no longer deadlock upgrading the same row lock.
CREATE OR REPLACE FUNCTION public.aamaz_set_stock_control_unit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_unit text;
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.business_id IS DISTINCT FROM OLD.business_id
    OR NEW.product_id IS DISTINCT FROM OLD.product_id
    OR NEW.stock_unit IS DISTINCT FROM OLD.stock_unit
  ) THEN
    RAISE EXCEPTION 'Stock Control identity and unit are immutable'
      USING ERRCODE = '42501';
  END IF;

  SELECT p.base_unit INTO v_unit
  FROM public.business_products p
  WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id
  FOR SHARE;
  IF NOT FOUND OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Configure the product inventory base unit before recording stock'
      USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.stock_unit IS NOT NULL AND NEW.stock_unit IS DISTINCT FROM v_unit THEN
      RAISE EXCEPTION 'Stock Control unit must match the product inventory base unit'
        USING ERRCODE = '23514';
    END IF;
    NEW.stock_unit := v_unit;
  ELSIF OLD.stock_unit IS DISTINCT FROM v_unit THEN
    RAISE EXCEPTION 'Legacy Stock Control unit is unknown; reconcile it before changing stock'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_set_sales_order_line_unit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_unit text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.quantity_unit IS DISTINCT FROM OLD.quantity_unit THEN
    RAISE EXCEPTION 'Sales order line unit is immutable'
      USING ERRCODE = '42501';
  END IF;
  SELECT p.base_unit INTO v_unit
  FROM public.business_products p
  WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id
  FOR SHARE;
  IF NOT FOUND OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Configure the product inventory base unit before creating or reserving an order line'
      USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.quantity_unit IS NOT NULL AND NEW.quantity_unit IS DISTINCT FROM v_unit THEN
      RAISE EXCEPTION 'Sales order line unit must match the product inventory base unit'
        USING ERRCODE = '23514';
    END IF;
    NEW.quantity_unit := v_unit;
  ELSIF OLD.quantity_unit IS DISTINCT FROM v_unit THEN
    RAISE EXCEPTION 'Legacy sales order unit is unknown; reconcile it before changing the order'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_set_stocktake_line_unit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_unit text;
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.business_id IS DISTINCT FROM OLD.business_id
    OR NEW.stocktake_id IS DISTINCT FROM OLD.stocktake_id
    OR NEW.product_id IS DISTINCT FROM OLD.product_id
    OR NEW.stock_unit IS DISTINCT FROM OLD.stock_unit
  ) THEN
    RAISE EXCEPTION 'Stocktake line identity and unit are immutable'
      USING ERRCODE = '42501';
  END IF;
  SELECT p.base_unit INTO v_unit
  FROM public.business_products p
  WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id
  FOR SHARE;
  IF NOT FOUND OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Configure the product inventory base unit before counting stock'
      USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.stock_unit IS NOT NULL AND NEW.stock_unit IS DISTINCT FROM v_unit THEN
      RAISE EXCEPTION 'Stocktake unit must match the product inventory base unit'
        USING ERRCODE = '23514';
    END IF;
    NEW.stock_unit := v_unit;
  ELSIF OLD.stock_unit IS DISTINCT FROM v_unit THEN
    RAISE EXCEPTION 'Legacy stocktake unit is unknown; reconcile it before changing the count'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_transition_sales_order(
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
  v_location_on_hand numeric(18,3);
  v_reserved numeric(18,3);
  v_outstanding numeric(18,3);
  v_after numeric(18,3);
  v_movement_id uuid;
  v_status text;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=v_actor
      AND m.is_active AND b.is_active AND m.role IN ('owner','admin')
  ) THEN
    RAISE EXCEPTION 'Active owner or admin membership required' USING ERRCODE='42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id,'sales_markets')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'sales_markets','approve') THEN
    RAISE EXCEPTION 'Sales order approval and inventory view permission required' USING ERRCODE='42501';
  END IF;
  IF p_action NOT IN ('reserve','fulfil','cancel')
     OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Invalid sales order action' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_order FROM public.business_sales_orders
  WHERE business_id=p_business_id AND id=p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sales order not found' USING ERRCODE='P0002'; END IF;
  IF p_action='reserve' THEN
    IF p_quantities IS DISTINCT FROM '[]'::jsonb OR nullif(btrim(coalesce(p_reason,'')),'') IS NOT NULL THEN
      RAISE EXCEPTION 'Reservation does not accept quantities or a reason' USING ERRCODE='22023';
    END IF;
    v_details:=jsonb_build_object('action','reserve');
  ELSIF p_action='cancel' THEN
    IF length(btrim(coalesce(p_reason,''))) NOT BETWEEN 1 AND 500 OR p_quantities IS DISTINCT FROM '[]'::jsonb THEN
      RAISE EXCEPTION 'Cancellation requires a reason and no quantities' USING ERRCODE='22023';
    END IF;
    v_details:=jsonb_build_object('action','cancel','request_reason',btrim(p_reason));
  ELSE
    IF jsonb_typeof(p_quantities) IS DISTINCT FROM 'array'
       OR jsonb_array_length(p_quantities) NOT BETWEEN 1 AND 100
       OR nullif(btrim(coalesce(p_reason,'')),'') IS NOT NULL
       OR EXISTS (
         SELECT 1 FROM jsonb_array_elements(p_quantities) AS item
         WHERE jsonb_typeof(item)<>'object' OR NOT (item?'line_id') OR NOT (item?'quantity')
           OR EXISTS (SELECT 1 FROM jsonb_object_keys(item) AS k WHERE k NOT IN ('line_id','quantity'))
           OR jsonb_typeof(item->'line_id')<>'string'
           OR jsonb_typeof(item->'quantity') NOT IN ('string','number')
       ) THEN
      RAISE EXCEPTION 'Invalid fulfilment request' USING ERRCODE='22023';
    END IF;
    IF (SELECT count(DISTINCT x.line_id) FROM jsonb_to_recordset(p_quantities) x(line_id uuid,quantity numeric))
       <> jsonb_array_length(p_quantities)
       OR EXISTS (
         SELECT 1 FROM jsonb_to_recordset(p_quantities) x(line_id uuid,quantity numeric)
         LEFT JOIN public.business_sales_order_lines l
           ON l.business_id=p_business_id AND l.order_id=p_order_id AND l.id=x.line_id
         WHERE l.id IS NULL OR x.quantity IS NULL OR x.quantity<=0 OR x.quantity<>round(x.quantity,3)
           OR x.quantity::text~*'^(nan|[+-]?infinity)$'
       ) THEN
      RAISE EXCEPTION 'Fulfilment quantities must be positive finite unique order lines' USING ERRCODE='22023';
    END IF;
    SELECT jsonb_agg(jsonb_build_object('line_id',x.line_id::text,'quantity',(x.quantity::numeric(18,3))::text)
      ORDER BY x.line_id) INTO v_quantities
    FROM jsonb_to_recordset(p_quantities) x(line_id uuid,quantity numeric);
    v_details:=jsonb_build_object('action','fulfil','quantities',coalesce(v_quantities,'[]'::jsonb));
  END IF;
  SELECT * INTO v_existing FROM public.business_sales_order_events
  WHERE business_id=p_business_id AND idempotency_key=btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_existing.order_id<>p_order_id
       OR (p_action='fulfil' AND v_existing.event_type<>'fulfilled')
       OR (p_action='reserve' AND v_existing.event_type<>'reserved')
       OR (p_action='cancel' AND v_existing.event_type<>'cancelled')
       OR v_existing.details IS DISTINCT FROM v_details THEN
      RAISE EXCEPTION 'Idempotency key was already used for another order action' USING ERRCODE='22023';
    END IF;
    SELECT status INTO v_status FROM public.business_sales_orders WHERE business_id=p_business_id AND id=p_order_id;
    RETURN jsonb_build_object('order_id',p_order_id,'status',v_status,'replayed',true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.business_inventory_settings s
    WHERE s.business_id=p_business_id AND s.posting_enabled) THEN
    RAISE EXCEPTION 'Inventory posting is disabled' USING ERRCODE='55000';
  END IF;
  IF p_action='reserve' THEN
    IF v_order.status<>'captured' THEN RAISE EXCEPTION 'Only a captured order can be reserved' USING ERRCODE='22023'; END IF;
    INSERT INTO public.business_sales_order_events(business_id,order_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,p_order_id,'reserved',btrim(p_idempotency_key),v_details,v_actor) RETURNING id INTO v_event_id;
    FOR v_line IN SELECT * FROM public.business_sales_order_lines
      WHERE business_id=p_business_id AND order_id=p_order_id ORDER BY inventory_item_id,product_id FOR UPDATE
    LOOP
      IF v_line.inventory_item_id IS NULL THEN
        RAISE EXCEPTION 'Only stock-tracked physical products can be reserved' USING ERRCODE='23514';
      END IF;
      INSERT INTO public.business_stock_control(business_id,product_id,inventory_item_id,quantity_on_hand)
      VALUES(p_business_id,v_line.product_id,v_line.inventory_item_id,0)
      ON CONFLICT(business_id,inventory_item_id) DO NOTHING;
      -- Lock the tenant/item total first, matching every stock posting path.
      -- The location lock then serializes competing order/market reservations
      -- against transfers and location-specific movements.
      SELECT quantity_on_hand INTO v_on_hand FROM public.business_stock_control
      WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id FOR UPDATE;
      SELECT quantity_on_hand INTO v_location_on_hand FROM public.business_stock_location_balances
      WHERE business_id=p_business_id AND location_id=v_line.location_id
        AND inventory_item_id=v_line.inventory_item_id FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Order stock location balance is missing' USING ERRCODE='23503';
      END IF;
      SELECT COALESCE(sum(l.reserved_quantity-l.fulfilled_quantity-l.released_quantity),0)
      INTO v_reserved FROM public.business_sales_order_lines l
      WHERE l.business_id=p_business_id AND l.inventory_item_id=v_line.inventory_item_id
        AND l.location_id=v_line.location_id;
      v_reserved:=v_reserved+COALESCE((
        SELECT sum(a.reserved_quantity-a.sold_quantity-a.released_quantity)
        FROM public.business_market_event_allocations a
        JOIN public.business_market_events e ON e.business_id=a.business_id AND e.id=a.event_id
        WHERE a.business_id=p_business_id AND a.inventory_item_id=v_line.inventory_item_id
          AND a.location_id=v_line.location_id AND e.status='open'
      ),0);
      IF v_location_on_hand-v_reserved<v_line.quantity THEN
        RAISE EXCEPTION 'Insufficient available physical-item stock for product %',v_line.product_id USING ERRCODE='23514';
      END IF;
      UPDATE public.business_sales_order_lines SET reserved_quantity=quantity
      WHERE business_id=p_business_id AND id=v_line.id;
      INSERT INTO public.business_stock_reservation_events(
        business_id,order_id,order_line_id,event_id,product_id,inventory_item_id,event_type,quantity,actor_user_id
      ) VALUES(p_business_id,p_order_id,v_line.id,v_event_id,v_line.product_id,v_line.inventory_item_id,
        'reserved',v_line.quantity,v_actor);
    END LOOP;
    UPDATE public.business_sales_orders SET status='reserved',updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND id=p_order_id;
    v_status:='reserved';
  ELSIF p_action='fulfil' THEN
    IF v_order.status NOT IN ('reserved','partially_fulfilled') THEN
      RAISE EXCEPTION 'Invalid fulfilment request or order state' USING ERRCODE='22023';
    END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_to_recordset(v_quantities) x(line_id uuid,quantity numeric)
      JOIN public.business_sales_order_lines l ON l.business_id=p_business_id AND l.order_id=p_order_id AND l.id=x.line_id
      WHERE x.quantity>l.reserved_quantity-l.fulfilled_quantity-l.released_quantity
    ) THEN RAISE EXCEPTION 'Fulfilment exceeds remaining reservation' USING ERRCODE='22023'; END IF;
    INSERT INTO public.business_sales_order_events(business_id,order_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,p_order_id,'fulfilled',btrim(p_idempotency_key),v_details,v_actor) RETURNING id INTO v_event_id;
    FOR v_line IN
      SELECT l.id AS line_id,l.product_id,l.inventory_item_id,x.quantity::numeric(18,3) AS quantity
      FROM jsonb_to_recordset(v_quantities) x(line_id uuid,quantity numeric)
      JOIN public.business_sales_order_lines l ON l.business_id=p_business_id AND l.order_id=p_order_id AND l.id=x.line_id
      ORDER BY l.inventory_item_id,l.id
    LOOP
      SELECT quantity_on_hand INTO v_on_hand FROM public.business_stock_control
      WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id FOR UPDATE;
      SELECT reserved_quantity-fulfilled_quantity-released_quantity INTO v_outstanding
      FROM public.business_sales_order_lines WHERE business_id=p_business_id AND order_id=p_order_id AND id=v_line.line_id FOR UPDATE;
      IF v_on_hand IS NULL OR v_on_hand<v_line.quantity OR v_outstanding<v_line.quantity THEN
        RAISE EXCEPTION 'Stock or reservation changed before fulfilment' USING ERRCODE='23514';
      END IF;
      UPDATE public.business_sales_order_lines SET fulfilled_quantity=fulfilled_quantity+v_line.quantity
      WHERE business_id=p_business_id AND id=v_line.line_id;
      v_after:=v_on_hand-v_line.quantity;
      UPDATE public.business_stock_control SET quantity_on_hand=v_after,updated_at=statement_timestamp()
      WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id;
      INSERT INTO public.business_stock_movements(
        business_id,product_id,inventory_item_id,movement_type,quantity_delta,quantity_before,quantity_after,
        reason,idempotency_key,actor_user_id,source_type,source_order_id,source_order_line_id
      ) VALUES(p_business_id,v_line.product_id,v_line.inventory_item_id,'order_fulfilment',-v_line.quantity,
        v_on_hand,v_after,'Customer order fulfilment','fulfil:'||v_event_id::text||':'||v_line.line_id::text,
        v_actor,'sales_order',p_order_id,v_line.line_id) RETURNING id INTO v_movement_id;
      INSERT INTO public.business_stock_reservation_events(
        business_id,order_id,order_line_id,event_id,product_id,inventory_item_id,event_type,quantity,stock_movement_id,actor_user_id
      ) VALUES(p_business_id,p_order_id,v_line.line_id,v_event_id,v_line.product_id,v_line.inventory_item_id,
        'fulfilled',v_line.quantity,v_movement_id,v_actor);
      INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
      VALUES(p_business_id,v_actor,'stock_movement',v_movement_id,'order_fulfilment_posted',
        jsonb_build_object('order_id',p_order_id,'product_id',v_line.product_id,
          'inventory_item_id',v_line.inventory_item_id,'quantity_delta',-v_line.quantity,
          'quantity_before',v_on_hand,'quantity_after',v_after));
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM public.business_sales_order_lines l
      WHERE l.business_id=p_business_id AND l.order_id=p_order_id AND l.fulfilled_quantity<>l.quantity) THEN
      v_status:='fulfilled';
    ELSE v_status:='partially_fulfilled'; END IF;
    UPDATE public.business_sales_orders SET status=v_status,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND id=p_order_id;
  ELSE
    IF v_order.status NOT IN ('captured','reserved','partially_fulfilled') THEN
      RAISE EXCEPTION 'Only an open order can be cancelled' USING ERRCODE='22023';
    END IF;
    INSERT INTO public.business_sales_order_events(business_id,order_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,p_order_id,'cancelled',btrim(p_idempotency_key),v_details,v_actor) RETURNING id INTO v_event_id;
    FOR v_line IN SELECT * FROM public.business_sales_order_lines
      WHERE business_id=p_business_id AND order_id=p_order_id ORDER BY inventory_item_id,product_id FOR UPDATE
    LOOP
      v_outstanding:=v_line.reserved_quantity-v_line.fulfilled_quantity-v_line.released_quantity;
      IF v_outstanding>0 THEN
        UPDATE public.business_sales_order_lines SET released_quantity=released_quantity+v_outstanding
        WHERE business_id=p_business_id AND id=v_line.id;
        INSERT INTO public.business_stock_reservation_events(
          business_id,order_id,order_line_id,event_id,product_id,inventory_item_id,event_type,quantity,actor_user_id
        ) VALUES(p_business_id,p_order_id,v_line.id,v_event_id,v_line.product_id,v_line.inventory_item_id,
          'released',v_outstanding,v_actor);
      END IF;
    END LOOP;
    UPDATE public.business_sales_orders SET status='cancelled',updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND id=p_order_id;
    v_status:='cancelled';
  END IF;
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(p_business_id,v_actor,'sales_order',p_order_id,'sales_order_'||p_action,
    jsonb_build_object('event_id',v_event_id,'details',v_details));
  RETURN jsonb_build_object('order_id',p_order_id,'status',v_status,'replayed',false);
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_reserve_market_stock(
  p_business_id uuid, p_event_id uuid, p_items jsonb, p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_event public.business_market_events%ROWTYPE;
  v_log public.business_market_event_log%ROWTYPE;
  v_item record;
  v_product public.business_products%ROWTYPE;
  v_on_hand numeric(18,3);
  v_reserved numeric(18,3);
  v_location_id uuid;
  v_details jsonb;
BEGIN
  IF v_actor IS NULL OR NOT public.aamaz_can_manage_market_events(p_business_id)
     OR NOT public.aamaz_has_module_view_access(p_business_id,'sales_markets')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products') THEN
    RAISE EXCEPTION 'Event management access required' USING ERRCODE='42501';
  END IF;
  IF NOT public.aamaz_market_posting_is_enabled(p_business_id) THEN
    RAISE EXCEPTION 'Market posting is disabled' USING ERRCODE='55000';
  END IF;
  IF p_event_id IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 100
     OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid market stock reservation' USING ERRCODE='22023';
  END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) item
    WHERE jsonb_typeof(item)<>'object' OR NOT(item?'product_id') OR NOT(item?'quantity')
      OR EXISTS(SELECT 1 FROM jsonb_object_keys(item) k WHERE k NOT IN ('product_id','quantity'))
      OR jsonb_typeof(item->'product_id')<>'string'
      OR jsonb_typeof(item->'quantity') NOT IN ('string','number'))
     OR (SELECT count(DISTINCT x.product_id) FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric))
        <>jsonb_array_length(p_items)
     OR EXISTS(SELECT 1 FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric)
       WHERE x.product_id IS NULL OR x.quantity IS NULL OR x.quantity<=0 OR x.quantity<>round(x.quantity,3)
         OR x.quantity::text~*'^(nan|[+-]?infinity)$') THEN
    RAISE EXCEPTION 'Reservation quantities must be finite, positive and unique by product' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_event FROM public.business_market_events
  WHERE business_id=p_business_id AND id=p_event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Market event not found' USING ERRCODE='P0002'; END IF;
  IF v_event.status<>'open' THEN RAISE EXCEPTION 'Market event is not open' USING ERRCODE='22023'; END IF;
  SELECT jsonb_agg(jsonb_build_object('product_id',x.product_id::text,
    'quantity',(x.quantity::numeric(18,3))::text) ORDER BY x.product_id)
  INTO v_details FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric);
  SELECT * INTO v_log FROM public.business_market_event_log
  WHERE business_id=p_business_id AND idempotency_key=btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_log.event_type<>'stock_reserved' OR v_log.event_id<>p_event_id
       OR v_log.details->'items' IS DISTINCT FROM v_details THEN
      RAISE EXCEPTION 'Idempotency key already used for another market action' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('event_id',p_event_id,'status','open','replayed',true);
  END IF;
  SELECT l.id INTO v_location_id FROM public.business_stock_locations l
  WHERE l.business_id=p_business_id AND l.is_default AND l.is_active FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active default stock location is missing' USING ERRCODE='23503';
  END IF;
  -- Process physical items in the same stable order used by order,
  -- stocktake and transfer posting paths; commercial product ids may alias.
  FOR v_item IN
    SELECT x.product_id,x.quantity::numeric(18,3) quantity,p.inventory_item_id
    FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric)
    LEFT JOIN public.business_products p ON p.business_id=p_business_id AND p.id=x.product_id
    ORDER BY p.inventory_item_id NULLS LAST,x.product_id
  LOOP
    SELECT * INTO v_product FROM public.business_products p
    WHERE p.business_id=p_business_id AND p.id=v_item.product_id AND p.is_active
      AND p.track_stock AND p.inventory_item_id IS NOT NULL AND p.base_unit IS NOT NULL FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Active tracked product with a base unit not found' USING ERRCODE='P0002'; END IF;
    IF v_product.inventory_item_id IS DISTINCT FROM v_item.inventory_item_id THEN
      RAISE EXCEPTION 'Product stock identity changed; retry the reservation' USING ERRCODE='40001';
    END IF;
    INSERT INTO public.business_stock_control(business_id,product_id,inventory_item_id,quantity_on_hand)
    VALUES(p_business_id,v_product.id,v_product.inventory_item_id,0)
    ON CONFLICT(business_id,inventory_item_id) DO NOTHING;
    -- Tenant/item total is the common serialization row for all stock
    -- movements; lock the specific physical location next before counting
    -- its outstanding reservations.
    PERFORM 1 FROM public.business_stock_control s
    WHERE s.business_id=p_business_id AND s.inventory_item_id=v_product.inventory_item_id FOR UPDATE;
    SELECT b.quantity_on_hand INTO v_on_hand FROM public.business_stock_location_balances b
    WHERE b.business_id=p_business_id AND b.location_id=v_location_id
      AND b.inventory_item_id=v_product.inventory_item_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Market stock location balance is missing' USING ERRCODE='23503';
    END IF;
    SELECT COALESCE(sum(l.reserved_quantity-l.fulfilled_quantity-l.released_quantity),0)
    INTO v_reserved FROM public.business_sales_order_lines l
    WHERE l.business_id=p_business_id AND l.inventory_item_id=v_product.inventory_item_id
      AND l.location_id=v_location_id;
    v_reserved:=v_reserved+COALESCE((
      SELECT sum(a.reserved_quantity-a.sold_quantity-a.released_quantity)
      FROM public.business_market_event_allocations a
      JOIN public.business_market_events e ON e.business_id=a.business_id AND e.id=a.event_id
      WHERE a.business_id=p_business_id AND a.inventory_item_id=v_product.inventory_item_id
        AND a.location_id=v_location_id AND e.status='open'
    ),0);
    IF v_item.quantity>v_on_hand-v_reserved THEN
      RAISE EXCEPTION 'Insufficient available physical-item stock for market allocation' USING ERRCODE='23514';
    END IF;
    INSERT INTO public.business_market_event_allocations(
      business_id,event_id,product_id,inventory_item_id,stock_unit,reserved_quantity
    ) VALUES(p_business_id,p_event_id,v_product.id,v_product.inventory_item_id,v_product.base_unit,v_item.quantity)
    ON CONFLICT(business_id,event_id,product_id) DO UPDATE
      SET reserved_quantity=business_market_event_allocations.reserved_quantity+EXCLUDED.reserved_quantity,
          updated_at=statement_timestamp();
  END LOOP;
  INSERT INTO public.business_market_event_log(business_id,event_id,event_type,idempotency_key,details,actor_user_id)
  VALUES(p_business_id,p_event_id,'stock_reserved',btrim(p_idempotency_key),jsonb_build_object('items',v_details),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(p_business_id,v_actor,'market_event',p_event_id,'market_stock_reserved',
    jsonb_build_object('items',v_details,'idempotency_key',btrim(p_idempotency_key)));
  RETURN jsonb_build_object('event_id',p_event_id,'status','open','replayed',false);
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_review_stock_transfer(
  p_business_id uuid, p_transfer_id uuid, p_decision text,
  p_reason text, p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_role text;
  v_transfer public.business_stock_transfers%ROWTYPE;
  v_event public.business_stock_transfer_events%ROWTYPE;
  v_line public.business_stock_transfer_lines%ROWTYPE;
  v_source_before numeric(18,3);
  v_destination_before numeric(18,3);
  v_source_reserved numeric(18,3);
  v_source_after numeric(18,3);
  v_destination_after numeric(18,3);
  v_movement_ids uuid[] := ARRAY[]::uuid[];
  v_movement_id uuid;
  v_type text;
  v_status text;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_key text := btrim(coalesce(p_idempotency_key, ''));
  v_details jsonb;
BEGIN
  SELECT m.role INTO v_role FROM public.business_memberships m
  JOIN public.businesses b ON b.id = m.business_id
  WHERE m.business_id = p_business_id AND m.user_id = v_actor AND m.is_active AND b.is_active
  FOR SHARE OF m, b;
  IF v_actor IS NULL OR v_role NOT IN ('owner','admin')
     OR NOT public.aamaz_has_module_view_access(p_business_id, 'inventory_products') THEN
    RAISE EXCEPTION 'Owner or Admin transfer approval required' USING ERRCODE = '42501';
  END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('approve','reject','return') OR length(v_key) NOT BETWEEN 1 AND 120
     OR (p_decision IN ('reject','return') AND length(v_reason) NOT BETWEEN 3 AND 500)
     OR length(v_reason) > 500 THEN
    RAISE EXCEPTION 'Invalid stock transfer review' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_business_id::text || ':stock-transfer-review:' || v_key, 0)
  );
  SELECT * INTO v_transfer FROM public.business_stock_transfers t
  WHERE t.business_id = p_business_id AND t.id = p_transfer_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock transfer not found' USING ERRCODE = 'P0002'; END IF;
  v_type := CASE p_decision WHEN 'approve' THEN 'posted' ELSE p_decision || 'ed' END;
  IF p_decision = 'return' THEN v_type := 'returned'; END IF;
  v_status := CASE p_decision WHEN 'approve' THEN 'posted' WHEN 'return' THEN 'returned' ELSE 'rejected' END;
  v_details := jsonb_build_object('decision', p_decision, 'reason', nullif(v_reason, ''));
  SELECT * INTO v_event FROM public.business_stock_transfer_events e
  WHERE e.business_id = p_business_id AND e.idempotency_key = v_key;
  IF FOUND THEN
    IF v_event.transfer_id <> p_transfer_id OR v_event.event_type <> v_type
       OR (v_event.details - 'movement_ids') IS DISTINCT FROM v_details THEN
      RAISE EXCEPTION 'Idempotency key was used for another transfer review' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('transfer_id', p_transfer_id, 'status', v_transfer.status, 'replayed', true);
  END IF;
  IF v_transfer.status <> 'submitted' THEN
    RAISE EXCEPTION 'Only submitted transfers can be reviewed' USING ERRCODE = '55000';
  END IF;
  PERFORM set_config('app.stock_transfer_write', 'on', true);
  IF p_decision = 'approve' THEN
    IF NOT EXISTS (SELECT 1 FROM public.business_inventory_settings s
      WHERE s.business_id = p_business_id AND s.posting_enabled) THEN
      RAISE EXCEPTION 'Inventory posting is disabled' USING ERRCODE = '55000';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.business_stock_locations l
      WHERE l.business_id = p_business_id AND l.id = v_transfer.source_location_id AND l.is_active)
       OR NOT EXISTS (SELECT 1 FROM public.business_stock_locations l
      WHERE l.business_id = p_business_id AND l.id = v_transfer.destination_location_id AND l.is_active) THEN
      RAISE EXCEPTION 'Both transfer locations must remain active at approval' USING ERRCODE = '23514';
    END IF;
    -- All stock writers acquire canonical tenant/item rows before location
    -- balances. Pre-lock the complete item set in stable order so a concurrent
    -- transfer cannot invert that lock order with sales or adjustments.
    FOR v_line IN SELECT * FROM public.business_stock_transfer_lines l
      WHERE l.business_id = p_business_id AND l.transfer_id = p_transfer_id
      ORDER BY l.inventory_item_id FOR UPDATE
    LOOP
      PERFORM 1 FROM public.business_stock_control s
      WHERE s.business_id = p_business_id AND s.inventory_item_id = v_line.inventory_item_id FOR UPDATE;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Canonical stock control row is missing for transfer item' USING ERRCODE = '23503';
      END IF;
    END LOOP;
    -- Then lock both location balances in a stable order for every item and
    -- check location-specific outstanding reservations before changing either leg.
    FOR v_line IN SELECT * FROM public.business_stock_transfer_lines l
      WHERE l.business_id = p_business_id AND l.transfer_id = p_transfer_id
      ORDER BY l.inventory_item_id FOR UPDATE
    LOOP
      PERFORM 1 FROM public.business_stock_location_balances b
      WHERE b.business_id = p_business_id AND b.inventory_item_id = v_line.inventory_item_id
        AND b.location_id IN (v_transfer.source_location_id, v_transfer.destination_location_id)
      ORDER BY b.location_id FOR UPDATE;
      SELECT b.quantity_on_hand INTO v_source_before FROM public.business_stock_location_balances b
      WHERE b.business_id = p_business_id AND b.location_id = v_transfer.source_location_id
        AND b.inventory_item_id = v_line.inventory_item_id;
      SELECT b.quantity_on_hand INTO v_destination_before FROM public.business_stock_location_balances b
      WHERE b.business_id = p_business_id AND b.location_id = v_transfer.destination_location_id
        AND b.inventory_item_id = v_line.inventory_item_id;
      IF v_source_before IS NULL OR v_destination_before IS NULL THEN
        RAISE EXCEPTION 'A location balance is missing for this item' USING ERRCODE = '23503';
      END IF;
      SELECT COALESCE(sum(l.reserved_quantity - l.fulfilled_quantity - l.released_quantity), 0)
      INTO v_source_reserved FROM public.business_sales_order_lines l
      WHERE l.business_id = p_business_id AND l.location_id = v_transfer.source_location_id
        AND l.inventory_item_id = v_line.inventory_item_id;
      v_source_reserved := v_source_reserved + COALESCE((
        SELECT sum(a.reserved_quantity - a.sold_quantity - a.released_quantity)
        FROM public.business_market_event_allocations a
        JOIN public.business_market_events e ON e.business_id = a.business_id AND e.id = a.event_id
        WHERE a.business_id = p_business_id AND a.location_id = v_transfer.source_location_id
          AND a.inventory_item_id = v_line.inventory_item_id AND e.status = 'open'
      ), 0);
      IF v_source_before - v_source_reserved < v_line.quantity THEN
        RAISE EXCEPTION 'Insufficient available stock at the source location' USING ERRCODE = '23514';
      END IF;
      v_source_after := v_source_before - v_line.quantity;
      v_destination_after := v_destination_before + v_line.quantity;
      UPDATE public.business_stock_location_balances SET quantity_on_hand = v_source_after,
        stock_revision = stock_revision + 1, updated_at = statement_timestamp()
      WHERE business_id = p_business_id AND location_id = v_transfer.source_location_id
        AND inventory_item_id = v_line.inventory_item_id;
      UPDATE public.business_stock_location_balances SET quantity_on_hand = v_destination_after,
        stock_revision = stock_revision + 1, updated_at = statement_timestamp()
      WHERE business_id = p_business_id AND location_id = v_transfer.destination_location_id
        AND inventory_item_id = v_line.inventory_item_id;
      -- Mark the legacy total revision as changed without changing the tenant total.
      UPDATE public.business_stock_control SET quantity_on_hand = quantity_on_hand,
        updated_at = statement_timestamp()
      WHERE business_id = p_business_id AND inventory_item_id = v_line.inventory_item_id;
      INSERT INTO public.business_stock_movements(
        business_id, product_id, inventory_item_id, location_id, movement_type, quantity_delta,
        quantity_before, quantity_after, reason, idempotency_key, actor_user_id,
        source_type, source_stock_transfer_id, source_stock_transfer_line_id
      ) VALUES
      (p_business_id, v_line.product_id, v_line.inventory_item_id, v_transfer.source_location_id,
        'transfer_out', -v_line.quantity, v_source_before, v_source_after,
        concat_ws(': ', 'Transfer ' || left(p_transfer_id::text, 8), left(v_transfer.request_reason, 450)),
        'stock-transfer:' || v_line.id::text || ':out', v_actor,
        'stock_transfer', p_transfer_id, v_line.id)
      RETURNING id INTO v_movement_id;
      v_movement_ids := array_append(v_movement_ids, v_movement_id);
      INSERT INTO public.business_stock_movements(
        business_id, product_id, inventory_item_id, location_id, movement_type, quantity_delta,
        quantity_before, quantity_after, reason, idempotency_key, actor_user_id,
        source_type, source_stock_transfer_id, source_stock_transfer_line_id
      ) VALUES
      (p_business_id, v_line.product_id, v_line.inventory_item_id, v_transfer.destination_location_id,
        'transfer_in', v_line.quantity, v_destination_before, v_destination_after,
        concat_ws(': ', 'Transfer ' || left(p_transfer_id::text, 8), left(v_transfer.request_reason, 450)),
        'stock-transfer:' || v_line.id::text || ':in', v_actor,
        'stock_transfer', p_transfer_id, v_line.id)
      RETURNING id INTO v_movement_id;
      v_movement_ids := array_append(v_movement_ids, v_movement_id);
    END LOOP;
    UPDATE public.business_stock_transfers SET status = 'posted', reviewed_by = v_actor,
      reviewed_at = statement_timestamp(), review_reason = nullif(v_reason, ''),
      posted_at = statement_timestamp(), updated_at = statement_timestamp()
    WHERE business_id = p_business_id AND id = p_transfer_id;
  ELSE
    UPDATE public.business_stock_transfers SET status = v_status, reviewed_by = v_actor,
      reviewed_at = statement_timestamp(), review_reason = v_reason,
      updated_at = statement_timestamp()
    WHERE business_id = p_business_id AND id = p_transfer_id;
  END IF;
  INSERT INTO public.business_stock_transfer_events(
    business_id, transfer_id, event_type, idempotency_key, details, actor_user_id
  ) VALUES (p_business_id, p_transfer_id, v_type, v_key,
    v_details || jsonb_build_object('movement_ids', to_jsonb(v_movement_ids)), v_actor);
  INSERT INTO public.business_audit_events(business_id, actor_user_id, entity_type, entity_id, action, details)
  VALUES (p_business_id, v_actor, 'stock_transfer', p_transfer_id, 'stock_transfer_' || v_type,
    v_details || jsonb_build_object('movement_ids', to_jsonb(v_movement_ids),
      'source_location_id', v_transfer.source_location_id,
      'destination_location_id', v_transfer.destination_location_id,
      'correction_of_transfer_id', v_transfer.correction_of_transfer_id));
  RETURN jsonb_build_object('transfer_id', p_transfer_id, 'status', v_status,
    'movement_ids', to_jsonb(v_movement_ids), 'replayed', false);
END;
$$;

COMMIT;
