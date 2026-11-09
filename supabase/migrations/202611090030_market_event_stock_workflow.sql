-- P0 market event and stock-only sale lifecycle.
-- No price/tender/GL posting is added. Both market and inventory gates default off.
BEGIN;

ALTER TABLE public.business_inventory_settings
  ADD COLUMN market_pos_enabled boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX idx_business_memberships_business_id_id
  ON public.business_memberships(business_id,id);

CREATE TABLE public.business_market_event_access_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  membership_id uuid NOT NULL REFERENCES public.business_memberships(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (reason=btrim(reason) AND length(reason) BETWEEN 3 AND 500),
  granted_by uuid NOT NULL,
  revoked_at timestamptz,
  revoked_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((revoked_at IS NULL)=(revoked_by IS NULL)),
  FOREIGN KEY (business_id,membership_id)
    REFERENCES public.business_memberships(business_id,id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX idx_market_event_access_one_active
  ON public.business_market_event_access_grants(business_id,membership_id)
  WHERE revoked_at IS NULL;

CREATE TABLE public.business_market_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  event_name text NOT NULL CHECK (event_name=btrim(event_name) AND length(event_name) BETWEEN 1 AND 160),
  event_date date NOT NULL,
  venue text CHECK (venue IS NULL OR (venue=btrim(venue) AND length(venue) BETWEEN 1 AND 200)),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed','cancelled')),
  idempotency_key text NOT NULL CHECK (idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 100),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,idempotency_key)
);
CREATE INDEX idx_market_events_business_date
  ON public.business_market_events(business_id,event_date DESC,created_at DESC);

CREATE TABLE public.business_market_event_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  event_id uuid NOT NULL,
  product_id uuid NOT NULL,
  stock_unit text NOT NULL CHECK (stock_unit=btrim(stock_unit) AND length(stock_unit) BETWEEN 1 AND 30),
  reserved_quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  sold_quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK (sold_quantity >= 0),
  released_quantity numeric(18,3) NOT NULL DEFAULT 0 CHECK (released_quantity >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (sold_quantity+released_quantity <= reserved_quantity),
  UNIQUE (business_id,event_id,product_id),
  UNIQUE (business_id,event_id,id),
  FOREIGN KEY (business_id,event_id)
    REFERENCES public.business_market_events(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,product_id)
    REFERENCES public.business_products(business_id,id) ON DELETE RESTRICT
);
CREATE INDEX idx_market_allocations_product
  ON public.business_market_event_allocations(business_id,product_id,event_id);

CREATE TABLE public.business_market_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  event_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  idempotency_key text NOT NULL CHECK (idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 100),
  created_by uuid NOT NULL,
  reviewed_by uuid,
  review_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  CHECK ((status='pending' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_reason IS NULL)
      OR (status IN ('approved','rejected') AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
  CHECK (review_reason IS NULL OR (review_reason=btrim(review_reason) AND length(review_reason) BETWEEN 1 AND 500)),
  UNIQUE (business_id,id),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,event_id)
    REFERENCES public.business_market_events(business_id,id) ON DELETE RESTRICT
);
CREATE INDEX idx_market_sales_event_status
  ON public.business_market_sales(business_id,event_id,status,created_at DESC);

CREATE TABLE public.business_market_sale_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  event_id uuid NOT NULL,
  sale_id uuid NOT NULL,
  product_id uuid NOT NULL,
  stock_unit text NOT NULL CHECK (stock_unit=btrim(stock_unit) AND length(stock_unit) BETWEEN 1 AND 30),
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,sale_id,id),
  UNIQUE (business_id,sale_id,product_id),
  FOREIGN KEY (business_id,sale_id)
    REFERENCES public.business_market_sales(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,event_id,product_id)
    REFERENCES public.business_market_event_allocations(business_id,event_id,product_id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,product_id)
    REFERENCES public.business_products(business_id,id) ON DELETE RESTRICT
);
CREATE INDEX idx_market_sale_lines_event_product
  ON public.business_market_sale_lines(business_id,event_id,product_id,sale_id);

CREATE TABLE public.business_market_event_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  event_id uuid,
  sale_id uuid,
  event_type text NOT NULL CHECK (event_type IN (
    'event_created','stock_reserved','sale_recorded','sale_approved','sale_rejected'
  )),
  idempotency_key text NOT NULL CHECK (idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details)='object'),
  actor_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,event_id)
    REFERENCES public.business_market_events(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,sale_id)
    REFERENCES public.business_market_sales(business_id,id) ON DELETE RESTRICT
);
CREATE INDEX idx_market_event_log_event_created
  ON public.business_market_event_log(business_id,event_id,created_at DESC);

ALTER TABLE public.business_stock_movements
  ADD COLUMN source_market_event_id uuid,
  ADD COLUMN source_market_sale_id uuid,
  ADD COLUMN source_market_sale_line_id uuid;
ALTER TABLE public.business_stock_movements
  DROP CONSTRAINT business_stock_movements_movement_type_check,
  DROP CONSTRAINT business_stock_movements_delta_type_check,
  DROP CONSTRAINT business_stock_movements_order_source_check,
  ADD CONSTRAINT business_stock_movements_movement_type_check
    CHECK (movement_type IN ('adjustment_increase','adjustment_decrease','order_fulfilment','stocktake_increase','stocktake_decrease','market_sale')),
  ADD CONSTRAINT business_stock_movements_delta_type_check CHECK (
    (movement_type='adjustment_increase' AND quantity_delta>0)
    OR (movement_type IN ('adjustment_decrease','order_fulfilment','stocktake_decrease','market_sale') AND quantity_delta<0)
    OR (movement_type='stocktake_increase' AND quantity_delta>0)
  ),
  ADD CONSTRAINT business_stock_movements_source_check CHECK (
    (movement_type='order_fulfilment' AND source_type='sales_order'
      AND source_order_id IS NOT NULL AND source_order_line_id IS NOT NULL
      AND source_stocktake_id IS NULL AND source_stocktake_line_id IS NULL
      AND source_market_event_id IS NULL AND source_market_sale_id IS NULL AND source_market_sale_line_id IS NULL)
    OR (movement_type IN ('stocktake_increase','stocktake_decrease') AND source_type='stocktake'
      AND source_order_id IS NULL AND source_order_line_id IS NULL
      AND source_stocktake_id IS NOT NULL AND source_stocktake_line_id IS NOT NULL
      AND source_market_event_id IS NULL AND source_market_sale_id IS NULL AND source_market_sale_line_id IS NULL)
    OR (movement_type='market_sale' AND source_type='market_sale'
      AND source_order_id IS NULL AND source_order_line_id IS NULL
      AND source_stocktake_id IS NULL AND source_stocktake_line_id IS NULL
      AND source_market_event_id IS NOT NULL AND source_market_sale_id IS NOT NULL AND source_market_sale_line_id IS NOT NULL)
    OR (movement_type IN ('adjustment_increase','adjustment_decrease')
      AND source_type IS NULL AND source_order_id IS NULL AND source_order_line_id IS NULL
      AND source_stocktake_id IS NULL AND source_stocktake_line_id IS NULL
      AND source_market_event_id IS NULL AND source_market_sale_id IS NULL AND source_market_sale_line_id IS NULL)
  ),
  ADD CONSTRAINT business_stock_movements_market_event_fk
    FOREIGN KEY (business_id,source_market_event_id)
    REFERENCES public.business_market_events(business_id,id) ON DELETE RESTRICT,
  ADD CONSTRAINT business_stock_movements_market_sale_fk
    FOREIGN KEY (business_id,source_market_sale_id)
    REFERENCES public.business_market_sales(business_id,id) ON DELETE RESTRICT,
  ADD CONSTRAINT business_stock_movements_market_line_fk
    FOREIGN KEY (business_id,source_market_sale_id,source_market_sale_line_id)
    REFERENCES public.business_market_sale_lines(business_id,sale_id,id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX idx_stock_movements_one_market_sale_line
  ON public.business_stock_movements(business_id,source_market_sale_line_id)
  WHERE source_market_sale_line_id IS NOT NULL;

CREATE FUNCTION public.aamaz_can_manage_market_event_access(p_business_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=(SELECT auth.uid())
      AND m.is_active=true AND m.role='owner' AND b.is_active=true
  );
$$;

CREATE FUNCTION public.aamaz_can_manage_market_events(p_business_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=(SELECT auth.uid())
      AND m.is_active=true AND m.role IN ('owner','admin') AND b.is_active=true
  ) OR EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id=m.business_id
    JOIN public.business_market_event_access_grants g
      ON g.business_id=m.business_id AND g.membership_id=m.id
    WHERE m.business_id=p_business_id AND m.user_id=(SELECT auth.uid())
      AND m.is_active=true AND b.is_active=true AND g.revoked_at IS NULL
  );
$$;

CREATE FUNCTION public.aamaz_market_posting_is_enabled(p_business_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.business_inventory_settings s
    JOIN public.businesses b ON b.id=s.business_id
    WHERE s.business_id=p_business_id AND s.posting_enabled=true
      AND s.market_pos_enabled=true AND b.is_active=true
  );
$$;

CREATE OR REPLACE FUNCTION public.aamaz_has_module_view_access(
  p_business_id uuid,
  p_module_key text
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_membership_id uuid;
  v_role text;
  v_override boolean;
  v_has_override boolean := false;
  v_role_allows boolean := false;
BEGIN
  IF p_business_id IS NULL OR p_module_key NOT IN (
    'dashboard','sales_markets','production','inventory_products',
    'finance_accounting','business_intelligence','administration','roster',
    'business_configuration','purchasing'
  ) THEN RETURN false; END IF;
  SELECT m.id,m.role INTO v_membership_id,v_role
  FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
  WHERE m.business_id=p_business_id AND m.user_id=(SELECT auth.uid())
    AND m.is_active=true AND b.is_active=true;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_role='owner' THEN RETURN true; END IF;
  SELECT p.can_view INTO v_override FROM public.business_member_permissions p
  WHERE p.business_id=p_business_id AND p.membership_id=v_membership_id AND p.module_key=p_module_key;
  v_has_override:=FOUND;
  IF v_has_override THEN
    IF v_override IS TRUE THEN RETURN true; END IF;
    -- Purchasing grants add to role defaults; a false member row cannot
    -- remove the role group's existing view access.
    IF p_module_key <> 'purchasing' THEN RETURN false; END IF;
  END IF;
  v_role_allows:=CASE v_role
    WHEN 'admin' THEN true
    WHEN 'manager' THEN p_module_key IN ('dashboard','sales_markets','production','inventory_products','business_intelligence','roster')
    WHEN 'staff' THEN p_module_key IN ('dashboard','sales_markets','production','inventory_products','roster','business_configuration')
    WHEN 'accountant' THEN p_module_key IN ('dashboard','finance_accounting','sales_markets','business_configuration')
    WHEN 'read_only' THEN p_module_key='dashboard'
    ELSE false END;
  IF v_role_allows THEN RETURN true; END IF;
  IF p_module_key IN ('sales_markets','inventory_products') AND EXISTS (
    SELECT 1 FROM public.business_market_event_access_grants g
    WHERE g.business_id=p_business_id AND g.membership_id=v_membership_id AND g.revoked_at IS NULL
  ) THEN RETURN true; END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.business_temporary_access ta
    WHERE ta.business_id=p_business_id AND ta.membership_id=v_membership_id
      AND ta.revoked_at IS NULL AND ta.starts_at<=statement_timestamp()
      AND statement_timestamp()<ta.expires_at
      AND ((ta.grant_kind='permission' AND ta.module_key=p_module_key)
        OR (ta.grant_kind='role' AND CASE ta.temporary_role
          WHEN 'admin' THEN true
          WHEN 'manager' THEN p_module_key IN ('dashboard','sales_markets','production','inventory_products','business_intelligence','roster')
          WHEN 'staff' THEN p_module_key IN ('dashboard','sales_markets','production','inventory_products','roster','business_configuration')
          WHEN 'accountant' THEN p_module_key IN ('dashboard','finance_accounting','sales_markets','business_configuration')
          WHEN 'read_only' THEN p_module_key='dashboard'
          ELSE false END))
  );
END;
$$;

CREATE FUNCTION public.aamaz_manage_market_event_access(
  p_business_id uuid,
  p_membership_id uuid,
  p_operation text,
  p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_target public.business_memberships%ROWTYPE;
  v_grant public.business_market_event_access_grants%ROWTYPE;
BEGIN
  IF v_actor IS NULL OR NOT public.aamaz_can_manage_market_event_access(p_business_id) THEN
    RAISE EXCEPTION 'Active owner required' USING ERRCODE='42501';
  END IF;
  IF p_operation IS NULL OR p_operation NOT IN ('grant','revoke') OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'Invalid market event access request' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_target FROM public.business_memberships
  WHERE id=p_membership_id AND business_id=p_business_id FOR UPDATE;
  IF NOT FOUND OR NOT v_target.is_active THEN
    RAISE EXCEPTION 'Active membership not found' USING ERRCODE='P0002';
  END IF;
  IF v_target.role='owner' OR v_target.user_id=v_actor THEN
    RAISE EXCEPTION 'Owner and self-grants are prohibited' USING ERRCODE='42501';
  END IF;
  IF p_operation='grant' THEN
    INSERT INTO public.business_market_event_access_grants(
      business_id,membership_id,reason,granted_by
    ) VALUES (p_business_id,p_membership_id,btrim(p_reason),v_actor)
    RETURNING * INTO v_grant;
    INSERT INTO public.business_access_audit(
      business_id,actor_user_id,target_user_id,action,details
    ) VALUES (
      p_business_id,v_actor,v_target.user_id,'market_event_access_granted',
      jsonb_build_object('membership_id',p_membership_id,'reason',btrim(p_reason))
    );
    RETURN jsonb_build_object('id',v_grant.id,'membership_id',p_membership_id,'granted',true);
  END IF;
  SELECT * INTO v_grant FROM public.business_market_event_access_grants
  WHERE business_id=p_business_id AND membership_id=p_membership_id AND revoked_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active event grant not found' USING ERRCODE='P0002'; END IF;
  UPDATE public.business_market_event_access_grants
  SET revoked_at=statement_timestamp(),revoked_by=v_actor
  WHERE id=v_grant.id;
  INSERT INTO public.business_access_audit(
    business_id,actor_user_id,target_user_id,action,details
  ) VALUES (
    p_business_id,v_actor,v_target.user_id,'market_event_access_revoked',
    jsonb_build_object('membership_id',p_membership_id,'grant_id',v_grant.id,'reason',btrim(p_reason))
  );
  RETURN jsonb_build_object('id',v_grant.id,'membership_id',p_membership_id,'revoked',true);
END;
$$;

CREATE FUNCTION public.aamaz_create_market_event(
  p_business_id uuid,
  p_event_name text,
  p_event_date date,
  p_venue text,
  p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_event public.business_market_events%ROWTYPE;
  v_log public.business_market_event_log%ROWTYPE;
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
  IF length(btrim(coalesce(p_event_name,''))) NOT BETWEEN 1 AND 160 OR p_event_date IS NULL
     OR (p_venue IS NOT NULL AND length(btrim(p_venue)) NOT BETWEEN 1 AND 200)
     OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid market event' USING ERRCODE='22023';
  END IF;
  v_details:=jsonb_build_object('event_name',btrim(p_event_name),'event_date',p_event_date,'venue',nullif(btrim(p_venue),''));
  SELECT * INTO v_log FROM public.business_market_event_log
  WHERE business_id=p_business_id AND idempotency_key=btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_log.event_type<>'event_created' OR v_log.details IS DISTINCT FROM v_details THEN
      RAISE EXCEPTION 'Idempotency key already used for another market action' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('event_id',v_log.event_id,'status','open','replayed',true);
  END IF;
  INSERT INTO public.business_market_events(
    business_id,event_name,event_date,venue,idempotency_key,created_by
  ) VALUES (
    p_business_id,btrim(p_event_name),p_event_date,nullif(btrim(p_venue),''),btrim(p_idempotency_key),v_actor
  ) RETURNING * INTO v_event;
  INSERT INTO public.business_market_event_log(
    business_id,event_id,event_type,idempotency_key,details,actor_user_id
  ) VALUES (p_business_id,v_event.id,'event_created',btrim(p_idempotency_key),v_details,v_actor);
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (p_business_id,v_actor,'market_event',v_event.id,'market_event_created',v_details);
  RETURN jsonb_build_object('event_id',v_event.id,'status','open','replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_reserve_market_stock(
  p_business_id uuid,
  p_event_id uuid,
  p_items jsonb,
  p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_event public.business_market_events%ROWTYPE;
  v_log public.business_market_event_log%ROWTYPE;
  v_item record;
  v_product public.business_products%ROWTYPE;
  v_on_hand numeric(18,3);
  v_reserved numeric(18,3);
  v_available numeric(18,3);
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
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) AS item
    WHERE jsonb_typeof(item)<>'object' OR NOT (item ? 'product_id') OR NOT (item ? 'quantity')
      OR EXISTS (SELECT 1 FROM jsonb_object_keys(item) k WHERE k NOT IN ('product_id','quantity'))
      OR jsonb_typeof(item->'product_id')<>'string'
      OR jsonb_typeof(item->'quantity') NOT IN ('string','number')
  ) THEN RAISE EXCEPTION 'Invalid market reservation lines' USING ERRCODE='22023'; END IF;
  IF (SELECT count(DISTINCT x.product_id) FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric))
       <> jsonb_array_length(p_items)
     OR EXISTS (
       SELECT 1 FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric)
       WHERE x.product_id IS NULL OR x.quantity IS NULL OR x.quantity<=0 OR x.quantity<>round(x.quantity,3)
         OR x.quantity::text~* '^(nan|[+-]?infinity)$'
     ) THEN RAISE EXCEPTION 'Reservation quantities must be finite, positive and unique by product' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_event FROM public.business_market_events
  WHERE business_id=p_business_id AND id=p_event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Market event not found' USING ERRCODE='P0002'; END IF;
  IF v_event.status<>'open' THEN RAISE EXCEPTION 'Market event is not open' USING ERRCODE='22023'; END IF;
  SELECT jsonb_agg(jsonb_build_object('product_id',x.product_id::text,'quantity',(x.quantity::numeric(18,3))::text) ORDER BY x.product_id)
  INTO v_details FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric);
  SELECT * INTO v_log FROM public.business_market_event_log
  WHERE business_id=p_business_id AND idempotency_key=btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_log.event_type<>'stock_reserved' OR v_log.event_id<>p_event_id OR v_log.details->'items' IS DISTINCT FROM v_details THEN
      RAISE EXCEPTION 'Idempotency key already used for another market action' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('event_id',p_event_id,'status','open','replayed',true);
  END IF;
  FOR v_item IN SELECT x.product_id,x.quantity::numeric(18,3) AS quantity
    FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric) ORDER BY x.product_id
  LOOP
    SELECT * INTO v_product FROM public.business_products
    WHERE business_id=p_business_id AND id=v_item.product_id AND is_active=true AND track_stock=true
      AND base_unit IS NOT NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Active stock-tracked product with a base unit not found' USING ERRCODE='P0002'; END IF;
    INSERT INTO public.business_stock_control(business_id,product_id,quantity_on_hand)
      VALUES (p_business_id,v_item.product_id,0) ON CONFLICT (business_id,product_id) DO NOTHING;
    SELECT quantity_on_hand INTO v_on_hand FROM public.business_stock_control
      WHERE business_id=p_business_id AND product_id=v_item.product_id FOR UPDATE;
    SELECT COALESCE(sum(l.reserved_quantity-l.fulfilled_quantity-l.released_quantity),0)
      INTO v_reserved FROM public.business_sales_order_lines l
      WHERE l.business_id=p_business_id AND l.product_id=v_item.product_id;
    v_reserved:=v_reserved+COALESCE((
      SELECT sum(a.reserved_quantity-a.sold_quantity-a.released_quantity)
      FROM public.business_market_event_allocations a
      JOIN public.business_market_events e ON e.business_id=a.business_id AND e.id=a.event_id
      WHERE a.business_id=p_business_id AND a.product_id=v_item.product_id AND e.status='open'
    ),0);
    v_available:=v_on_hand-v_reserved;
    IF v_item.quantity>v_available THEN RAISE EXCEPTION 'Insufficient available stock for market allocation' USING ERRCODE='23514'; END IF;
    INSERT INTO public.business_market_event_allocations(
      business_id,event_id,product_id,stock_unit,reserved_quantity
    ) VALUES (p_business_id,p_event_id,v_item.product_id,v_product.base_unit,v_item.quantity)
    ON CONFLICT (business_id,event_id,product_id) DO UPDATE
      SET reserved_quantity=business_market_event_allocations.reserved_quantity+EXCLUDED.reserved_quantity,
          updated_at=statement_timestamp();
  END LOOP;
  INSERT INTO public.business_market_event_log(
    business_id,event_id,event_type,idempotency_key,details,actor_user_id
  ) VALUES (p_business_id,p_event_id,'stock_reserved',btrim(p_idempotency_key),jsonb_build_object('items',v_details),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES (p_business_id,v_actor,'market_event',p_event_id,'market_stock_reserved',jsonb_build_object('items',v_details,'idempotency_key',btrim(p_idempotency_key)));
  RETURN jsonb_build_object('event_id',p_event_id,'status','open','replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_record_market_sale(
  p_business_id uuid,
  p_event_id uuid,
  p_items jsonb,
  p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_membership_role text;
  v_event public.business_market_events%ROWTYPE;
  v_sale public.business_market_sales%ROWTYPE;
  v_log public.business_market_event_log%ROWTYPE;
  v_item record;
  v_allocation public.business_market_event_allocations%ROWTYPE;
  v_pending numeric(18,3);
  v_details jsonb;
BEGIN
  SELECT role INTO v_membership_role FROM public.business_memberships m
  JOIN public.businesses b ON b.id=m.business_id
  WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active=true AND b.is_active=true;
  IF v_actor IS NULL OR v_membership_role NOT IN ('owner','admin','manager','staff')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'sales_markets')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products') THEN
    RAISE EXCEPTION 'Market sale entry access required' USING ERRCODE='42501';
  END IF;
  IF NOT public.aamaz_market_posting_is_enabled(p_business_id) THEN RAISE EXCEPTION 'Market posting is disabled' USING ERRCODE='55000'; END IF;
  IF p_event_id IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 100
     OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid market sale' USING ERRCODE='22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) item
    WHERE jsonb_typeof(item)<>'object' OR NOT (item?'product_id') OR NOT (item?'quantity')
      OR EXISTS (SELECT 1 FROM jsonb_object_keys(item) k WHERE k NOT IN ('product_id','quantity'))
      OR jsonb_typeof(item->'product_id')<>'string'
      OR jsonb_typeof(item->'quantity') NOT IN ('string','number')
  ) THEN RAISE EXCEPTION 'Invalid market sale lines' USING ERRCODE='22023'; END IF;
  IF (SELECT count(DISTINCT x.product_id) FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric))<>jsonb_array_length(p_items)
     OR EXISTS (SELECT 1 FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric)
       WHERE x.product_id IS NULL OR x.quantity IS NULL OR x.quantity<=0 OR x.quantity<>round(x.quantity,3)
         OR x.quantity::text~* '^(nan|[+-]?infinity)$') THEN
    RAISE EXCEPTION 'Sale quantities must be finite, positive and unique by product' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_event FROM public.business_market_events
    WHERE business_id=p_business_id AND id=p_event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Market event not found' USING ERRCODE='P0002'; END IF;
  IF v_event.status<>'open' THEN RAISE EXCEPTION 'Market event is not open' USING ERRCODE='22023'; END IF;
  SELECT jsonb_agg(jsonb_build_object('product_id',x.product_id::text,'quantity',(x.quantity::numeric(18,3))::text) ORDER BY x.product_id)
    INTO v_details FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric);
  SELECT * INTO v_log FROM public.business_market_event_log
    WHERE business_id=p_business_id AND idempotency_key=btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_log.event_type<>'sale_recorded' OR v_log.event_id<>p_event_id OR v_log.details->'items' IS DISTINCT FROM v_details THEN
      RAISE EXCEPTION 'Idempotency key already used for another market action' USING ERRCODE='22023';
    END IF;
    SELECT status INTO v_sale.status FROM public.business_market_sales
      WHERE business_id=p_business_id AND id=v_log.sale_id;
    RETURN jsonb_build_object('sale_id',v_log.sale_id,'status',v_sale.status,'replayed',true);
  END IF;
  INSERT INTO public.business_market_sales(business_id,event_id,idempotency_key,created_by)
    VALUES (p_business_id,p_event_id,btrim(p_idempotency_key),v_actor) RETURNING * INTO v_sale;
  FOR v_item IN SELECT x.product_id,x.quantity::numeric(18,3) quantity
    FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric) ORDER BY x.product_id
  LOOP
    SELECT * INTO v_allocation FROM public.business_market_event_allocations
      WHERE business_id=p_business_id AND event_id=p_event_id AND product_id=v_item.product_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Product is not allocated to this event' USING ERRCODE='P0002'; END IF;
    SELECT COALESCE(sum(l.quantity),0) INTO v_pending
      FROM public.business_market_sale_lines l JOIN public.business_market_sales s
        ON s.business_id=l.business_id AND s.id=l.sale_id
      WHERE l.business_id=p_business_id AND l.event_id=p_event_id AND l.product_id=v_item.product_id
        AND s.status='pending';
    IF v_item.quantity>v_allocation.reserved_quantity-v_allocation.sold_quantity-v_allocation.released_quantity-v_pending THEN
      RAISE EXCEPTION 'Sale exceeds uncommitted event allocation' USING ERRCODE='23514';
    END IF;
    INSERT INTO public.business_market_sale_lines(business_id,event_id,sale_id,product_id,stock_unit,quantity)
      VALUES (p_business_id,p_event_id,v_sale.id,v_item.product_id,v_allocation.stock_unit,v_item.quantity);
  END LOOP;
  INSERT INTO public.business_market_event_log(business_id,event_id,sale_id,event_type,idempotency_key,details,actor_user_id)
    VALUES (p_business_id,p_event_id,v_sale.id,'sale_recorded',btrim(p_idempotency_key),jsonb_build_object('items',v_details),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES (p_business_id,v_actor,'market_sale',v_sale.id,'market_sale_recorded',jsonb_build_object('event_id',p_event_id,'items',v_details));
  RETURN jsonb_build_object('sale_id',v_sale.id,'status','pending','replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_review_market_sale(
  p_business_id uuid,
  p_sale_id uuid,
  p_decision text,
  p_reason text,
  p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_role text;
  v_sale public.business_market_sales%ROWTYPE;
  v_event public.business_market_events%ROWTYPE;
  v_log public.business_market_event_log%ROWTYPE;
  v_line record;
  v_allocation public.business_market_event_allocations%ROWTYPE;
  v_on_hand numeric(18,3);
  v_after numeric(18,3);
  v_other_committed numeric(18,3);
  v_movement_id uuid;
  v_event_type text;
  v_details jsonb;
BEGIN
  SELECT role INTO v_role FROM public.business_memberships m
  JOIN public.businesses b ON b.id=m.business_id
  WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active=true AND b.is_active=true;
  IF v_actor IS NULL OR v_role NOT IN ('owner','admin')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'sales_markets')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products') THEN
    RAISE EXCEPTION 'Owner or Admin sale approval access required' USING ERRCODE='42501';
  END IF;
  IF NOT public.aamaz_market_posting_is_enabled(p_business_id) THEN RAISE EXCEPTION 'Market posting is disabled' USING ERRCODE='55000'; END IF;
  IF p_decision IS NULL OR p_decision NOT IN ('approve','reject') OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 120
     OR (p_decision='reject' AND length(btrim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500)
     OR (p_reason IS NOT NULL AND length(btrim(p_reason))>500) THEN
    RAISE EXCEPTION 'Invalid market sale review' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_sale FROM public.business_market_sales
    WHERE business_id=p_business_id AND id=p_sale_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Market sale not found' USING ERRCODE='P0002'; END IF;
  IF v_sale.created_by=v_actor AND v_role<>'owner' THEN
    RAISE EXCEPTION 'Sale must be reviewed by a different member unless the active Owner is the sole reviewer' USING ERRCODE='42501';
  END IF;
  v_event_type:=CASE WHEN p_decision='approve' THEN 'sale_approved' ELSE 'sale_rejected' END;
  v_details:=jsonb_build_object('decision',p_decision,'reason',nullif(btrim(p_reason),''));
  SELECT * INTO v_log FROM public.business_market_event_log
    WHERE business_id=p_business_id AND idempotency_key=btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_log.event_type<>v_event_type OR v_log.sale_id<>p_sale_id OR v_log.details IS DISTINCT FROM v_details THEN
      RAISE EXCEPTION 'Idempotency key already used for another market action' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('sale_id',p_sale_id,'status',CASE WHEN p_decision='approve' THEN 'approved' ELSE 'rejected' END,'replayed',true);
  END IF;
  IF v_sale.status<>'pending' THEN RAISE EXCEPTION 'Only a pending market sale can be reviewed' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_event FROM public.business_market_events
    WHERE business_id=p_business_id AND id=v_sale.event_id FOR UPDATE;
  IF NOT FOUND OR v_event.status<>'open' THEN RAISE EXCEPTION 'Market event is not open' USING ERRCODE='22023'; END IF;
  IF p_decision='approve' THEN
    FOR v_line IN SELECT * FROM public.business_market_sale_lines
      WHERE business_id=p_business_id AND sale_id=p_sale_id ORDER BY product_id FOR UPDATE
    LOOP
      SELECT * INTO v_allocation FROM public.business_market_event_allocations
        WHERE business_id=p_business_id AND event_id=v_sale.event_id AND product_id=v_line.product_id FOR UPDATE;
      SELECT COALESCE(sum(l.quantity),0) INTO v_other_committed
        FROM public.business_market_sale_lines l JOIN public.business_market_sales s
          ON s.business_id=l.business_id AND s.id=l.sale_id
        WHERE l.business_id=p_business_id AND l.event_id=v_sale.event_id AND l.product_id=v_line.product_id
          AND s.status='pending' AND s.id<>p_sale_id;
      IF v_line.quantity>v_allocation.reserved_quantity-v_allocation.sold_quantity-v_allocation.released_quantity-v_other_committed THEN
        RAISE EXCEPTION 'Approved sale exceeds remaining event allocation' USING ERRCODE='23514';
      END IF;
      SELECT quantity_on_hand INTO v_on_hand FROM public.business_stock_control
        WHERE business_id=p_business_id AND product_id=v_line.product_id FOR UPDATE;
      IF v_on_hand IS NULL OR v_on_hand<v_line.quantity THEN
        RAISE EXCEPTION 'Insufficient on-hand stock for sale approval' USING ERRCODE='23514';
      END IF;
      UPDATE public.business_market_event_allocations
        SET sold_quantity=sold_quantity+v_line.quantity,updated_at=statement_timestamp()
        WHERE business_id=p_business_id AND event_id=v_sale.event_id AND product_id=v_line.product_id;
      v_after:=v_on_hand-v_line.quantity;
      UPDATE public.business_stock_control SET quantity_on_hand=v_after,updated_at=statement_timestamp()
        WHERE business_id=p_business_id AND product_id=v_line.product_id;
      INSERT INTO public.business_stock_movements(
        business_id,product_id,movement_type,quantity_delta,quantity_before,quantity_after,
        reason,idempotency_key,actor_user_id,source_type,source_market_event_id,
        source_market_sale_id,source_market_sale_line_id
      ) VALUES (
        p_business_id,v_line.product_id,'market_sale',-v_line.quantity,v_on_hand,v_after,
        'Approved market sale','market-sale:'||v_line.id::text,v_actor,'market_sale',
        v_sale.event_id,v_sale.id,v_line.id
      ) RETURNING id INTO v_movement_id;
    END LOOP;
  END IF;
  UPDATE public.business_market_sales SET
    status=CASE WHEN p_decision='approve' THEN 'approved' ELSE 'rejected' END,
    reviewed_by=v_actor,reviewed_at=statement_timestamp(),review_reason=nullif(btrim(p_reason),'')
  WHERE business_id=p_business_id AND id=p_sale_id;
  INSERT INTO public.business_market_event_log(
    business_id,event_id,sale_id,event_type,idempotency_key,details,actor_user_id
  ) VALUES (p_business_id,v_sale.event_id,p_sale_id,v_event_type,btrim(p_idempotency_key),v_details,v_actor);
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (p_business_id,v_actor,'market_sale',p_sale_id,
    'market_sale_'||p_decision,jsonb_build_object('event_id',v_sale.event_id,'created_by',v_sale.created_by,
      'reason',nullif(btrim(p_reason),''),'idempotency_key',btrim(p_idempotency_key)));
  RETURN jsonb_build_object('sale_id',p_sale_id,'status',CASE WHEN p_decision='approve' THEN 'approved' ELSE 'rejected' END,'replayed',false);
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_guard_reserved_stock_floor()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_reserved numeric(18,3);
BEGIN
  SELECT COALESCE(sum(l.reserved_quantity-l.fulfilled_quantity-l.released_quantity),0)
  INTO v_reserved FROM public.business_sales_order_lines l
  WHERE l.business_id=NEW.business_id AND l.product_id=NEW.product_id;
  v_reserved:=v_reserved+COALESCE((
    SELECT sum(a.reserved_quantity-a.sold_quantity-a.released_quantity)
    FROM public.business_market_event_allocations a
    JOIN public.business_market_events e ON e.business_id=a.business_id AND e.id=a.event_id
    WHERE a.business_id=NEW.business_id AND a.product_id=NEW.product_id AND e.status='open'
  ),0);
  IF NEW.quantity_on_hand<v_reserved THEN
    RAISE EXCEPTION 'Stock change would put on-hand below active reservations' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.aamaz_reject_market_event_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Market events and event logs are changed only through audited RPCs' USING ERRCODE='42501';
END;
$$;
CREATE TRIGGER trg_market_event_log_immutable BEFORE UPDATE OR DELETE ON public.business_market_event_log
  FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_market_event_mutation();
CREATE TRIGGER trg_market_event_identity_immutable BEFORE UPDATE OR DELETE ON public.business_market_events
  FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_market_event_mutation();
CREATE TRIGGER trg_market_sale_line_immutable BEFORE UPDATE OR DELETE ON public.business_market_sale_lines
  FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_market_event_mutation();

ALTER TABLE public.business_market_event_access_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_market_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_market_event_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_market_sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_market_sale_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_market_event_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_market_event_access_grants,public.business_market_events,
  public.business_market_event_allocations,public.business_market_sales,
  public.business_market_sale_lines,public.business_market_event_log FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_market_event_access_grants,public.business_market_events,
  public.business_market_event_allocations,public.business_market_sales,
  public.business_market_sale_lines,public.business_market_event_log TO authenticated;
CREATE POLICY market_event_access_read ON public.business_market_event_access_grants FOR SELECT TO authenticated
  USING (public.aamaz_can_manage_market_event_access(business_market_event_access_grants.business_id) OR EXISTS (
    SELECT 1 FROM public.business_memberships m
    WHERE m.id=business_market_event_access_grants.membership_id
      AND m.business_id=business_market_event_access_grants.business_id
      AND m.user_id=(SELECT auth.uid()) AND m.is_active=true));
CREATE POLICY market_events_read ON public.business_market_events FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'sales_markets'));
CREATE POLICY market_allocations_read ON public.business_market_event_allocations FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'sales_markets')
    AND public.aamaz_has_module_view_access(business_id,'inventory_products'));
CREATE POLICY market_sales_read ON public.business_market_sales FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'sales_markets'));
CREATE POLICY market_sale_lines_read ON public.business_market_sale_lines FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'sales_markets')
    AND public.aamaz_has_module_view_access(business_id,'inventory_products'));
CREATE POLICY market_event_log_read ON public.business_market_event_log FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'sales_markets'));

REVOKE ALL ON FUNCTION public.aamaz_can_manage_market_event_access(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_can_manage_market_event_access(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_can_manage_market_events(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_can_manage_market_events(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_market_posting_is_enabled(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_market_posting_is_enabled(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_has_module_view_access(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_has_module_view_access(uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_manage_market_event_access(uuid,uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_manage_market_event_access(uuid,uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_create_market_event(uuid,text,date,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_market_event(uuid,text,date,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reserve_market_stock(uuid,uuid,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_reserve_market_stock(uuid,uuid,jsonb,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_record_market_sale(uuid,uuid,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_record_market_sale(uuid,uuid,jsonb,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_review_market_sale(uuid,uuid,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_review_market_sale(uuid,uuid,text,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_market_event_mutation() FROM PUBLIC,anon,authenticated;

COMMENT ON COLUMN public.business_inventory_settings.market_pos_enabled IS
  'Default-off market stock workflow gate. Both this and inventory posting_enabled must be true for market stock posting.';
COMMENT ON TABLE public.business_market_sales IS
  'Stock-only market sale lifecycle. Pending entries have no stock effect; approval is separate and creates one audited stock movement. No price, tender or GL posting is represented.';
COMMENT ON FUNCTION public.aamaz_review_market_sale(uuid,uuid,text,text,text) IS
  'Requires an active Owner/Admin approver. A single Owner may approve their own manually entered sale; Manager/Staff entries require a different approver. Approval posts the stock movement and audit atomically.';

COMMIT;
