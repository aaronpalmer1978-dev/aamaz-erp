-- MarketNexa M2 Stage 1: tenant-owned locations and controlled stock transfers.
-- Location balances are the canonical per-location quantities. The existing
-- business_stock_control row remains the backward-compatible tenant/item total
-- projection; its quantity changes are mirrored to the tenant's default location.
-- This migration creates no positive inventory and records no fabricated movement.
BEGIN;

CREATE TABLE public.business_stock_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (name = btrim(name) AND length(name) BETWEEN 1 AND 100),
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id)
);
CREATE UNIQUE INDEX business_stock_locations_one_default
  ON public.business_stock_locations(business_id) WHERE is_default;
CREATE UNIQUE INDEX business_stock_locations_unique_name
  ON public.business_stock_locations(business_id, lower(name));
CREATE INDEX business_stock_locations_active
  ON public.business_stock_locations(business_id, is_active, name);

CREATE TABLE public.business_stock_location_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  location_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('created','renamed','deactivated','default_created')),
  idempotency_key text NOT NULL CHECK (
    idempotency_key = btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120
  ),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  actor_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, idempotency_key),
  FOREIGN KEY (business_id, location_id)
    REFERENCES public.business_stock_locations(business_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.business_stock_location_balances (
  business_id uuid NOT NULL,
  location_id uuid NOT NULL,
  inventory_item_id uuid NOT NULL,
  quantity_on_hand numeric(18,3) NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  stock_revision bigint NOT NULL DEFAULT 0 CHECK (stock_revision >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, location_id, inventory_item_id),
  FOREIGN KEY (business_id, location_id)
    REFERENCES public.business_stock_locations(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, inventory_item_id)
    REFERENCES public.business_inventory_items(business_id, id) ON DELETE RESTRICT
);
CREATE INDEX business_stock_location_balances_item
  ON public.business_stock_location_balances(business_id, inventory_item_id, location_id);

-- One generic, tenant-owned default location is created for each current and
-- future business. Tenants may rename it; no AAMAZ name/type/quantity is seeded.
INSERT INTO public.business_stock_locations(business_id, name, is_default)
SELECT b.id, 'Default location', true
FROM public.businesses b
ON CONFLICT DO NOTHING;
INSERT INTO public.business_stock_location_events(
  business_id, location_id, event_type, idempotency_key, details
)
SELECT l.business_id, l.id, 'default_created', 'system-default-location:' || l.business_id::text,
  jsonb_build_object('name', l.name, 'source', 'forward_migration', 'quantity_created', 0)
FROM public.business_stock_locations l WHERE l.is_default
ON CONFLICT (business_id, idempotency_key) DO NOTHING;
INSERT INTO public.business_audit_events(business_id, actor_user_id, entity_type, entity_id, action, details)
SELECT l.business_id, NULL, 'stock_location', l.id, 'stock_location_default_created',
  jsonb_build_object('name', l.name, 'source', 'forward_migration', 'quantity_created', 0)
FROM public.business_stock_locations l WHERE l.is_default;

-- Existing stock has exactly one location in migrations 001-037. Place the
-- existing single-location balance at the tenant default without adding a
-- movement or changing the aggregate quantity.
INSERT INTO public.business_stock_location_balances(
  business_id, location_id, inventory_item_id, quantity_on_hand, stock_revision
)
SELECT i.business_id, l.id, i.id, COALESCE(s.quantity_on_hand, 0), COALESCE(s.stock_revision, 0)
FROM public.business_inventory_items i
JOIN public.business_stock_locations l ON l.business_id = i.business_id AND l.is_default
LEFT JOIN public.business_stock_control s
  ON s.business_id = i.business_id AND s.inventory_item_id = i.id;

CREATE FUNCTION public.aamaz_seed_new_business_stock_location()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_location_id uuid;
BEGIN
  INSERT INTO public.business_stock_locations(business_id, name, is_default)
  VALUES (NEW.id, 'Default location', true)
  RETURNING id INTO v_location_id;
  INSERT INTO public.business_stock_location_balances(business_id, location_id, inventory_item_id)
  SELECT i.business_id, v_location_id, i.id
  FROM public.business_inventory_items i WHERE i.business_id = NEW.id
  ON CONFLICT (business_id, location_id, inventory_item_id) DO NOTHING;
  INSERT INTO public.business_stock_location_events(
    business_id, location_id, event_type, idempotency_key, details
  ) VALUES (NEW.id, v_location_id, 'default_created', 'system-default-location:' || NEW.id::text,
    jsonb_build_object('name', 'Default location', 'source', 'business_creation', 'quantity_created', 0));
  INSERT INTO public.business_audit_events(business_id, actor_user_id, entity_type, entity_id, action, details)
  VALUES (NEW.id, NULL, 'stock_location', v_location_id, 'stock_location_default_created',
    jsonb_build_object('name', 'Default location', 'source', 'business_creation', 'quantity_created', 0));
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_create_default_stock_location
AFTER INSERT ON public.businesses
FOR EACH ROW EXECUTE FUNCTION public.aamaz_seed_new_business_stock_location();

CREATE FUNCTION public.aamaz_seed_stock_location_balance_for_item()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.business_stock_location_balances(business_id, location_id, inventory_item_id)
  SELECT l.business_id, l.id, NEW.id
  FROM public.business_stock_locations l
  WHERE l.business_id = NEW.business_id AND l.is_active
  ON CONFLICT (business_id, location_id, inventory_item_id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_inventory_item_stock_locations
AFTER INSERT ON public.business_inventory_items
FOR EACH ROW EXECUTE FUNCTION public.aamaz_seed_stock_location_balance_for_item();

ALTER TABLE public.business_products
  ADD CONSTRAINT business_products_business_product_item_key
    UNIQUE (business_id, id, inventory_item_id);

CREATE TABLE public.business_stock_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  source_location_id uuid NOT NULL,
  destination_location_id uuid NOT NULL,
  correction_of_transfer_id uuid,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','submitted','returned','rejected','posted')),
  request_reason text NOT NULL CHECK (request_reason = btrim(request_reason)
    AND length(request_reason) BETWEEN 3 AND 500),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  submitted_by uuid,
  submitted_at timestamptz,
  reviewed_by uuid,
  reviewed_at timestamptz,
  review_reason text,
  posted_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (source_location_id <> destination_location_id),
  CHECK ((status IN ('submitted','returned','rejected','posted') AND submitted_at IS NOT NULL)
      OR status = 'draft'),
  CHECK ((status IN ('rejected','posted') AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL)
      OR status NOT IN ('rejected','posted')),
  CHECK ((status = 'posted') = (posted_at IS NOT NULL)),
  UNIQUE (business_id, id),
  FOREIGN KEY (business_id, source_location_id)
    REFERENCES public.business_stock_locations(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, destination_location_id)
    REFERENCES public.business_stock_locations(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, correction_of_transfer_id)
    REFERENCES public.business_stock_transfers(business_id, id) ON DELETE RESTRICT
);
CREATE INDEX business_stock_transfers_queue
  ON public.business_stock_transfers(business_id, status, created_at DESC);
CREATE UNIQUE INDEX business_stock_transfers_one_active_correction
  ON public.business_stock_transfers(business_id, correction_of_transfer_id)
  WHERE correction_of_transfer_id IS NOT NULL AND status IN ('draft','submitted','returned','posted');

CREATE TABLE public.business_stock_transfer_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  transfer_id uuid NOT NULL,
  product_id uuid NOT NULL,
  inventory_item_id uuid NOT NULL,
  quantity numeric(18,3) NOT NULL CHECK (quantity > 0),
  stock_unit text NOT NULL CHECK (stock_unit = btrim(stock_unit) AND length(stock_unit) BETWEEN 1 AND 24),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, transfer_id, id),
  UNIQUE (business_id, transfer_id, inventory_item_id),
  FOREIGN KEY (business_id, transfer_id)
    REFERENCES public.business_stock_transfers(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, product_id, inventory_item_id)
    REFERENCES public.business_products(business_id, id, inventory_item_id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, inventory_item_id)
    REFERENCES public.business_inventory_items(business_id, id) ON DELETE RESTRICT
);
CREATE INDEX business_stock_transfer_lines_item
  ON public.business_stock_transfer_lines(business_id, inventory_item_id, transfer_id);

CREATE TABLE public.business_stock_transfer_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  transfer_id uuid NOT NULL,
  event_type text NOT NULL
    CHECK (event_type IN ('draft_created','draft_updated','submitted','returned','rejected','posted','correction_draft_created')),
  idempotency_key text NOT NULL CHECK (
    idempotency_key = btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120
  ),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  actor_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, idempotency_key),
  UNIQUE (business_id, transfer_id, id),
  FOREIGN KEY (business_id, transfer_id)
    REFERENCES public.business_stock_transfers(business_id, id) ON DELETE RESTRICT
);
CREATE INDEX business_stock_transfer_events_history
  ON public.business_stock_transfer_events(business_id, transfer_id, created_at DESC);

-- Reservation ownership is location-scoped from this point forward. Existing
-- open reservations belonged to the sole location present before this migration.
ALTER TABLE public.business_sales_order_lines ADD COLUMN location_id uuid;
UPDATE public.business_sales_order_lines l SET location_id = loc.id
FROM public.business_stock_locations loc
WHERE loc.business_id = l.business_id AND loc.is_default AND l.inventory_item_id IS NOT NULL;
ALTER TABLE public.business_sales_order_lines
  ADD CONSTRAINT business_sales_order_lines_location_fk
    FOREIGN KEY (business_id, location_id)
    REFERENCES public.business_stock_locations(business_id, id) ON DELETE RESTRICT;

ALTER TABLE public.business_market_event_allocations ADD COLUMN location_id uuid;
UPDATE public.business_market_event_allocations a SET location_id = loc.id
FROM public.business_stock_locations loc
WHERE loc.business_id = a.business_id AND loc.is_default;
ALTER TABLE public.business_market_event_allocations
  ALTER COLUMN location_id SET NOT NULL,
  ADD CONSTRAINT business_market_allocations_location_fk
    FOREIGN KEY (business_id, location_id)
    REFERENCES public.business_stock_locations(business_id, id) ON DELETE RESTRICT;

ALTER TABLE public.business_stocktake_lines ADD COLUMN location_id uuid;
UPDATE public.business_stocktake_lines l SET location_id = loc.id
FROM public.business_stock_locations loc
WHERE loc.business_id = l.business_id AND loc.is_default;
ALTER TABLE public.business_stocktake_lines
  ALTER COLUMN location_id SET NOT NULL,
  ADD CONSTRAINT business_stocktake_lines_location_fk
    FOREIGN KEY (business_id, location_id)
    REFERENCES public.business_stock_locations(business_id, id) ON DELETE RESTRICT;

ALTER TABLE public.business_stock_movements
  ADD COLUMN location_id uuid,
  ADD COLUMN source_stock_transfer_id uuid,
  ADD COLUMN source_stock_transfer_line_id uuid;
-- This metadata-only backfill is the sole migration-time update to the
-- append-only movement table; quantity, source and actor history remain intact.
ALTER TABLE public.business_stock_movements DISABLE TRIGGER trg_business_stock_movements_immutable;
UPDATE public.business_stock_movements m SET location_id = l.id
FROM public.business_stock_locations l
WHERE l.business_id = m.business_id AND l.is_default;
ALTER TABLE public.business_stock_movements ENABLE TRIGGER trg_business_stock_movements_immutable;
ALTER TABLE public.business_stock_movements
  ALTER COLUMN location_id SET NOT NULL,
  ADD CONSTRAINT business_stock_movements_location_fk
    FOREIGN KEY (business_id, location_id)
    REFERENCES public.business_stock_locations(business_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT business_stock_movements_transfer_line_fk
    FOREIGN KEY (business_id, source_stock_transfer_id, source_stock_transfer_line_id)
    REFERENCES public.business_stock_transfer_lines(business_id, transfer_id, id) ON DELETE RESTRICT;

ALTER TABLE public.business_stock_movements
  DROP CONSTRAINT business_stock_movements_movement_type_check,
  DROP CONSTRAINT business_stock_movements_delta_type_check,
  DROP CONSTRAINT business_stock_movements_source_check,
  ADD CONSTRAINT business_stock_movements_movement_type_check CHECK (movement_type IN (
    'adjustment_increase','adjustment_decrease','order_fulfilment','stocktake_increase',
    'stocktake_decrease','market_sale','transfer_out','transfer_in')),
  ADD CONSTRAINT business_stock_movements_delta_type_check CHECK (
    (movement_type IN ('adjustment_increase','stocktake_increase','transfer_in') AND quantity_delta > 0)
    OR (movement_type IN ('adjustment_decrease','order_fulfilment','stocktake_decrease','market_sale','transfer_out') AND quantity_delta < 0)
  ),
  ADD CONSTRAINT business_stock_movements_source_check CHECK (
    (movement_type='order_fulfilment' AND source_type='sales_order'
      AND source_order_id IS NOT NULL AND source_order_line_id IS NOT NULL
      AND source_stocktake_id IS NULL AND source_stocktake_line_id IS NULL
      AND source_market_event_id IS NULL AND source_market_sale_id IS NULL AND source_market_sale_line_id IS NULL
      AND source_stock_transfer_id IS NULL AND source_stock_transfer_line_id IS NULL)
    OR (movement_type IN ('stocktake_increase','stocktake_decrease') AND source_type='stocktake'
      AND source_order_id IS NULL AND source_order_line_id IS NULL
      AND source_stocktake_id IS NOT NULL AND source_stocktake_line_id IS NOT NULL
      AND source_market_event_id IS NULL AND source_market_sale_id IS NULL AND source_market_sale_line_id IS NULL
      AND source_stock_transfer_id IS NULL AND source_stock_transfer_line_id IS NULL)
    OR (movement_type='market_sale' AND source_type='market_sale'
      AND source_order_id IS NULL AND source_order_line_id IS NULL
      AND source_stocktake_id IS NULL AND source_stocktake_line_id IS NULL
      AND source_market_event_id IS NOT NULL AND source_market_sale_id IS NOT NULL AND source_market_sale_line_id IS NOT NULL
      AND source_stock_transfer_id IS NULL AND source_stock_transfer_line_id IS NULL)
    OR (movement_type IN ('adjustment_increase','adjustment_decrease')
      AND source_type IS NULL AND source_order_id IS NULL AND source_order_line_id IS NULL
      AND source_stocktake_id IS NULL AND source_stocktake_line_id IS NULL
      AND source_market_event_id IS NULL AND source_market_sale_id IS NULL AND source_market_sale_line_id IS NULL
      AND source_stock_transfer_id IS NULL AND source_stock_transfer_line_id IS NULL)
    OR (movement_type IN ('transfer_out','transfer_in') AND source_type='stock_transfer'
      AND source_order_id IS NULL AND source_order_line_id IS NULL
      AND source_stocktake_id IS NULL AND source_stocktake_line_id IS NULL
      AND source_market_event_id IS NULL AND source_market_sale_id IS NULL AND source_market_sale_line_id IS NULL
      AND source_stock_transfer_id IS NOT NULL AND source_stock_transfer_line_id IS NOT NULL)
  );
CREATE UNIQUE INDEX business_stock_movements_transfer_leg_once
  ON public.business_stock_movements(business_id, source_stock_transfer_line_id, movement_type)
  WHERE source_stock_transfer_line_id IS NOT NULL;

CREATE FUNCTION public.aamaz_sync_legacy_stock_total_to_default_location()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_location_id uuid;
  v_delta numeric(18,3);
  v_location_quantity numeric(18,3);
BEGIN
  SELECT l.id INTO v_location_id FROM public.business_stock_locations l
  WHERE l.business_id = NEW.business_id AND l.is_default AND l.is_active FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business default stock location is missing or inactive' USING ERRCODE = '23503';
  END IF;
  v_delta := CASE WHEN TG_OP = 'INSERT' THEN NEW.quantity_on_hand
                  ELSE NEW.quantity_on_hand - OLD.quantity_on_hand END;
  SELECT b.quantity_on_hand INTO v_location_quantity
  FROM public.business_stock_location_balances b
  WHERE b.business_id = NEW.business_id AND b.location_id = v_location_id
    AND b.inventory_item_id = NEW.inventory_item_id FOR UPDATE;
  IF NOT FOUND THEN
    IF v_delta < 0 THEN
      RAISE EXCEPTION 'Default location balance is missing for a stock decrease' USING ERRCODE = '23503';
    END IF;
    INSERT INTO public.business_stock_location_balances(
      business_id, location_id, inventory_item_id, quantity_on_hand, stock_revision, updated_at
    ) VALUES (NEW.business_id, v_location_id, NEW.inventory_item_id, v_delta, 0, statement_timestamp());
  ELSIF v_delta <> 0 THEN
    UPDATE public.business_stock_location_balances SET quantity_on_hand = quantity_on_hand + v_delta,
      stock_revision = stock_revision + 1, updated_at = statement_timestamp()
    WHERE business_id = NEW.business_id AND location_id = v_location_id
      AND inventory_item_id = NEW.inventory_item_id;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_stock_total_to_default_location
AFTER INSERT OR UPDATE OF quantity_on_hand ON public.business_stock_control
FOR EACH ROW EXECUTE FUNCTION public.aamaz_sync_legacy_stock_total_to_default_location();

CREATE FUNCTION public.aamaz_set_stock_location_for_movement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_location_id uuid;
  v_item_id uuid;
  v_product_unit text;
  v_location_after numeric(18,3);
  v_location_before numeric(18,3);
BEGIN
  SELECT p.inventory_item_id, p.base_unit INTO v_item_id, v_product_unit
  FROM public.business_products p
  WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id AND p.track_stock;
  IF NOT FOUND OR v_item_id IS NULL THEN
    RAISE EXCEPTION 'Stock movement requires an active tracked product and physical item' USING ERRCODE = '23514';
  END IF;
  IF NEW.inventory_item_id IS NULL THEN NEW.inventory_item_id := v_item_id; END IF;
  IF NEW.inventory_item_id IS DISTINCT FROM v_item_id THEN
    RAISE EXCEPTION 'Movement physical item must match its product snapshot' USING ERRCODE = '23514';
  END IF;
  IF NEW.location_id IS NULL THEN
    SELECT l.id INTO v_location_id FROM public.business_stock_locations l
    WHERE l.business_id = NEW.business_id AND l.is_default AND l.is_active;
    NEW.location_id := v_location_id;
  ELSE
    v_location_id := NEW.location_id;
  END IF;
  IF v_location_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_stock_locations l
    WHERE l.business_id = NEW.business_id AND l.id = v_location_id AND l.is_active
  ) THEN
    RAISE EXCEPTION 'Movement location must be active in this business' USING ERRCODE = '23514';
  END IF;
  IF NEW.stock_unit IS NOT NULL AND NEW.stock_unit IS DISTINCT FROM v_product_unit THEN
    RAISE EXCEPTION 'Movement unit must match its physical-item unit' USING ERRCODE = '23514';
  END IF;
  NEW.stock_unit := v_product_unit;
  SELECT b.quantity_on_hand INTO v_location_after
  FROM public.business_stock_location_balances b
  WHERE b.business_id = NEW.business_id AND b.location_id = v_location_id
    AND b.inventory_item_id = v_item_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Location balance is missing for this physical item' USING ERRCODE = '23503';
  END IF;
  v_location_before := v_location_after - NEW.quantity_delta;
  IF v_location_before < 0 OR v_location_after < 0 THEN
    RAISE EXCEPTION 'Movement would create negative location stock' USING ERRCODE = '23514';
  END IF;
  NEW.quantity_before := v_location_before;
  NEW.quantity_after := v_location_after;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_zzz_stock_movement_location
BEFORE INSERT ON public.business_stock_movements
FOR EACH ROW EXECUTE FUNCTION public.aamaz_set_stock_location_for_movement();

-- Existing order/market reservations remain assigned to the default location.
CREATE FUNCTION public.aamaz_set_default_stock_location_snapshot()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_location_id uuid;
BEGIN
  SELECT l.id INTO v_location_id FROM public.business_stock_locations l
  WHERE l.business_id = NEW.business_id AND l.is_default AND l.is_active;
  IF NEW.location_id IS NULL THEN NEW.location_id := v_location_id; END IF;
  IF NEW.location_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_stock_locations l
    WHERE l.business_id = NEW.business_id AND l.id = NEW.location_id AND l.is_active
  ) THEN
    RAISE EXCEPTION 'Reservation or stocktake location must be active in this business' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.location_id IS DISTINCT FROM NEW.location_id THEN
    RAISE EXCEPTION 'Reservation and stocktake location snapshots are immutable' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_zzz_sales_order_line_location
BEFORE INSERT OR UPDATE ON public.business_sales_order_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_set_default_stock_location_snapshot();
CREATE TRIGGER trg_zzz_market_allocation_location
BEFORE INSERT OR UPDATE ON public.business_market_event_allocations
FOR EACH ROW EXECUTE FUNCTION public.aamaz_set_default_stock_location_snapshot();
CREATE TRIGGER trg_zzz_stocktake_line_location
BEFORE INSERT OR UPDATE ON public.business_stocktake_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_set_default_stock_location_snapshot();

CREATE FUNCTION public.aamaz_reject_stock_location_event_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Stock location and transfer events are immutable' USING ERRCODE = '42501';
END;
$$;
CREATE TRIGGER trg_business_stock_location_events_immutable
BEFORE UPDATE OR DELETE ON public.business_stock_location_events
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_stock_location_event_mutation();

CREATE FUNCTION public.aamaz_reject_stock_transfer_event_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Stock transfer events are immutable' USING ERRCODE = '42501';
END;
$$;
CREATE TRIGGER trg_business_stock_transfer_events_immutable
BEFORE UPDATE OR DELETE ON public.business_stock_transfer_events
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_stock_transfer_event_mutation();

CREATE FUNCTION public.aamaz_guard_stock_transfer_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Stock transfers cannot be deleted' USING ERRCODE = '42501';
  END IF;
  IF current_setting('app.stock_transfer_write', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Stock transfers must use the audited workflow' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_stock_transfers_guard
BEFORE UPDATE OR DELETE ON public.business_stock_transfers
FOR EACH ROW EXECUTE FUNCTION public.aamaz_guard_stock_transfer_mutation();

CREATE FUNCTION public.aamaz_guard_stock_transfer_line_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF current_setting('app.stock_transfer_write', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Stock transfer lines must use the audited draft workflow' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND (OLD.business_id IS DISTINCT FROM NEW.business_id
      OR OLD.transfer_id IS DISTINCT FROM NEW.transfer_id OR OLD.inventory_item_id IS DISTINCT FROM NEW.inventory_item_id) THEN
    RAISE EXCEPTION 'Transfer line identity is immutable' USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;
CREATE TRIGGER trg_business_stock_transfer_lines_guard
BEFORE INSERT OR UPDATE OR DELETE ON public.business_stock_transfer_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_guard_stock_transfer_line_mutation();

-- Location changes never create inventory. Deactivation archives a location;
-- foreign keys preserve historical records and physical deletion is never granted.
CREATE FUNCTION public.aamaz_manage_stock_location(
  p_business_id uuid, p_location_id uuid, p_operation text, p_name text,
  p_reason text, p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_role text;
  v_location public.business_stock_locations%ROWTYPE;
  v_event public.business_stock_location_events%ROWTYPE;
  v_type text;
  v_details jsonb;
  v_key text := btrim(coalesce(p_idempotency_key, ''));
  v_reason text := btrim(coalesce(p_reason, ''));
  v_name text := btrim(coalesce(p_name, ''));
  v_expected_name text;
BEGIN
  SELECT m.role INTO v_role FROM public.business_memberships m
  JOIN public.businesses b ON b.id = m.business_id
  WHERE m.business_id = p_business_id AND m.user_id = v_actor AND m.is_active AND b.is_active
  FOR SHARE OF m, b;
  IF v_actor IS NULL OR v_role NOT IN ('owner','admin')
     OR NOT public.aamaz_has_module_view_access(p_business_id, 'inventory_products') THEN
    RAISE EXCEPTION 'Owner or Admin location management access required' USING ERRCODE = '42501';
  END IF;
  IF p_operation IS NULL OR p_operation NOT IN ('create','rename','deactivate')
     OR length(v_reason) NOT BETWEEN 3 AND 500
     OR length(v_key) NOT BETWEEN 1 AND 120
     OR (p_operation IN ('create','rename') AND length(v_name) NOT BETWEEN 1 AND 100)
     OR (p_operation = 'create' AND p_location_id IS NOT NULL)
     OR (p_operation <> 'create' AND p_location_id IS NULL) THEN
    RAISE EXCEPTION 'Invalid stock location request' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_business_id::text || ':stock-location:' || v_key, 0)
  );
  v_type := CASE p_operation WHEN 'create' THEN 'created' WHEN 'rename' THEN 'renamed' ELSE 'deactivated' END;
  v_details := jsonb_build_object('operation', p_operation, 'location_id', p_location_id,
    'name', CASE WHEN p_operation IN ('create','rename') THEN v_name ELSE NULL END,
    'reason', v_reason);
  SELECT * INTO v_event FROM public.business_stock_location_events e
  WHERE e.business_id = p_business_id AND e.idempotency_key = v_key;
  IF FOUND THEN
    v_expected_name := CASE WHEN p_operation IN ('create','rename') THEN v_name ELSE NULL END;
    IF v_event.event_type <> v_type
       OR v_event.details->>'operation' IS DISTINCT FROM p_operation
       OR v_event.details->>'reason' IS DISTINCT FROM v_reason
       OR v_event.details->>'name' IS DISTINCT FROM v_expected_name
       OR (p_location_id IS NOT NULL AND v_event.location_id IS DISTINCT FROM p_location_id) THEN
      RAISE EXCEPTION 'Idempotency key was used for another location action' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('location_id', v_event.location_id, 'replayed', true);
  END IF;
  IF p_operation = 'create' THEN
    INSERT INTO public.business_stock_locations(business_id, name, created_by, updated_by)
    VALUES (p_business_id, v_name, v_actor, v_actor) RETURNING * INTO v_location;
    INSERT INTO public.business_stock_location_balances(business_id, location_id, inventory_item_id)
    SELECT i.business_id, v_location.id, i.id FROM public.business_inventory_items i
    WHERE i.business_id = p_business_id
    ON CONFLICT (business_id, location_id, inventory_item_id) DO NOTHING;
    v_details := jsonb_set(v_details, '{location_id}', to_jsonb(v_location.id), true);
  ELSE
    SELECT * INTO v_location FROM public.business_stock_locations l
    WHERE l.business_id = p_business_id AND l.id = p_location_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Stock location not found' USING ERRCODE = 'P0002'; END IF;
    IF NOT v_location.is_active THEN RAISE EXCEPTION 'Inactive stock location cannot be changed' USING ERRCODE = '55000'; END IF;
    v_details := v_details || jsonb_build_object('location_id', v_location.id, 'previous_name', v_location.name);
    IF p_operation = 'rename' THEN
      UPDATE public.business_stock_locations SET name = v_name, updated_by = v_actor,
        updated_at = statement_timestamp()
      WHERE business_id = p_business_id AND id = p_location_id RETURNING * INTO v_location;
      v_details := v_details || jsonb_build_object('name', v_name);
    ELSE
      IF v_location.is_default THEN
        RAISE EXCEPTION 'The default stock location cannot be deactivated' USING ERRCODE = '23514';
      END IF;
      IF EXISTS (SELECT 1 FROM public.business_stock_location_balances b
          WHERE b.business_id = p_business_id AND b.location_id = p_location_id AND b.quantity_on_hand <> 0)
         OR EXISTS (SELECT 1 FROM public.business_stock_transfers t
          WHERE t.business_id = p_business_id AND p_location_id IN (t.source_location_id, t.destination_location_id)
            AND t.status IN ('draft','submitted','returned')) THEN
        RAISE EXCEPTION 'Move stock and close pending transfers before deactivating this location' USING ERRCODE = '23514';
      END IF;
      UPDATE public.business_stock_locations SET is_active = false, updated_by = v_actor,
        updated_at = statement_timestamp()
      WHERE business_id = p_business_id AND id = p_location_id RETURNING * INTO v_location;
    END IF;
  END IF;
  INSERT INTO public.business_stock_location_events(
    business_id, location_id, event_type, idempotency_key, details, actor_user_id
  ) VALUES (p_business_id, v_location.id, v_type, v_key, v_details, v_actor);
  INSERT INTO public.business_audit_events(business_id, actor_user_id, entity_type, entity_id, action, details)
  VALUES (p_business_id, v_actor, 'stock_location', v_location.id, 'stock_location_' || v_type,
    v_details || jsonb_build_object('idempotency_key', v_key));
  RETURN jsonb_build_object('location_id', v_location.id, 'replayed', false);
END;
$$;

CREATE FUNCTION public.aamaz_save_stock_transfer(
  p_business_id uuid, p_transfer_id uuid, p_source_location_id uuid,
  p_destination_location_id uuid, p_lines jsonb, p_reason text,
  p_action text, p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_role text;
  v_transfer public.business_stock_transfers%ROWTYPE;
  v_event public.business_stock_transfer_events%ROWTYPE;
  v_line record;
  v_product public.business_products%ROWTYPE;
  v_lines jsonb;
  v_details jsonb;
  v_event_type text;
  v_key text := btrim(coalesce(p_idempotency_key, ''));
  v_reason text := btrim(coalesce(p_reason, ''));
  v_status text;
  v_count integer;
BEGIN
  SELECT m.role INTO v_role FROM public.business_memberships m
  JOIN public.businesses b ON b.id = m.business_id
  WHERE m.business_id = p_business_id AND m.user_id = v_actor AND m.is_active AND b.is_active
  FOR SHARE OF m, b;
  IF v_actor IS NULL OR v_role IS NULL OR NOT public.aamaz_has_module_view_access(p_business_id, 'inventory_products')
     OR (v_role NOT IN ('owner','admin')
         AND NOT public.aamaz_has_module_action_access(p_business_id, 'inventory_products',
           CASE WHEN p_transfer_id IS NULL THEN 'create' ELSE 'edit' END)) THEN
    RAISE EXCEPTION 'Stock transfer request permission required' USING ERRCODE = '42501';
  END IF;
  IF p_action IS NULL OR p_action NOT IN ('save_draft','submit') OR length(v_key) NOT BETWEEN 1 AND 120
     OR length(v_reason) NOT BETWEEN 3 AND 500 OR p_source_location_id IS NULL
     OR p_destination_location_id IS NULL OR p_source_location_id = p_destination_location_id
     OR jsonb_typeof(p_lines) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_lines) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid stock transfer request' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_lines) AS elem(value)
    WHERE jsonb_typeof(elem.value) <> 'object' OR (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(elem.value) k)
      IS DISTINCT FROM ARRAY['product_id','quantity']::text[]
      OR jsonb_typeof(elem.value->'product_id') <> 'string'
      OR jsonb_typeof(elem.value->'quantity') NOT IN ('string','number')
  ) OR (SELECT count(DISTINCT x.product_id) FROM jsonb_to_recordset(p_lines) x(product_id uuid, quantity numeric))
      <> jsonb_array_length(p_lines)
    OR EXISTS (SELECT 1 FROM jsonb_to_recordset(p_lines) x(product_id uuid, quantity numeric)
      WHERE x.product_id IS NULL OR x.quantity IS NULL OR x.quantity <= 0 OR x.quantity <> round(x.quantity, 3)
        OR x.quantity::text ~* '^(nan|[+-]?infinity)$') THEN
    RAISE EXCEPTION 'Transfer lines must contain unique tracked products and positive finite quantities' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.business_stock_locations l
      WHERE l.business_id = p_business_id AND l.id = p_source_location_id AND l.is_active)
     OR NOT EXISTS (SELECT 1 FROM public.business_stock_locations l
      WHERE l.business_id = p_business_id AND l.id = p_destination_location_id AND l.is_active) THEN
    RAISE EXCEPTION 'Both transfer locations must be active in this business' USING ERRCODE = 'P0002';
  END IF;
  SELECT jsonb_agg(jsonb_build_object('product_id', x.product_id::text,
      'inventory_item_id', p.inventory_item_id::text, 'quantity', x.quantity::numeric(18,3)::text,
      'stock_unit', p.base_unit) ORDER BY p.inventory_item_id)
  INTO v_lines
  FROM jsonb_to_recordset(p_lines) x(product_id uuid, quantity numeric)
  JOIN public.business_products p ON p.business_id = p_business_id AND p.id = x.product_id
    AND p.track_stock AND p.is_active AND p.inventory_item_id IS NOT NULL AND p.base_unit IS NOT NULL;
  SELECT count(*) INTO v_count FROM jsonb_to_recordset(p_lines) x(product_id uuid, quantity numeric)
  JOIN public.business_products p ON p.business_id = p_business_id AND p.id = x.product_id
    AND p.track_stock AND p.is_active AND p.inventory_item_id IS NOT NULL AND p.base_unit IS NOT NULL;
  IF v_count <> jsonb_array_length(p_lines) THEN
    RAISE EXCEPTION 'Every transfer product must be active, stock-tracked, and owned by this business' USING ERRCODE = 'P0002';
  END IF;
  IF jsonb_array_length(v_lines) <> jsonb_array_length(p_lines) OR EXISTS (
    SELECT 1 FROM jsonb_to_recordset(v_lines) x(product_id uuid, inventory_item_id uuid, quantity numeric, stock_unit text)
    GROUP BY x.inventory_item_id HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'A physical stock item may appear only once in a transfer' USING ERRCODE = '22023';
  END IF;
  v_event_type := CASE WHEN p_action = 'submit' THEN 'submitted'
    WHEN p_transfer_id IS NULL THEN 'draft_created' ELSE 'draft_updated' END;
  v_details := jsonb_build_object('action', p_action, 'transfer_id', p_transfer_id,
    'source_location_id', p_source_location_id, 'destination_location_id', p_destination_location_id,
    'lines', v_lines, 'reason', v_reason);
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_business_id::text || ':stock-transfer:' || v_key, 0)
  );
  SELECT * INTO v_event FROM public.business_stock_transfer_events e
  WHERE e.business_id = p_business_id AND e.idempotency_key = v_key;
  IF FOUND THEN
    IF v_event.event_type <> v_event_type OR v_event.details - 'transfer_id' IS DISTINCT FROM v_details - 'transfer_id'
       OR (p_transfer_id IS NOT NULL AND (v_event.details->>'transfer_id')::uuid IS DISTINCT FROM p_transfer_id) THEN
      RAISE EXCEPTION 'Idempotency key was used for another transfer action' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('transfer_id', v_event.transfer_id, 'status',
      (SELECT t.status FROM public.business_stock_transfers t WHERE t.business_id = p_business_id AND t.id = v_event.transfer_id),
      'replayed', true);
  END IF;
  PERFORM set_config('app.stock_transfer_write', 'on', true);
  IF p_transfer_id IS NULL THEN
    INSERT INTO public.business_stock_transfers(
      business_id, source_location_id, destination_location_id, status, request_reason, created_by,
      submitted_by, submitted_at, updated_at
    ) VALUES (p_business_id, p_source_location_id, p_destination_location_id,
      CASE WHEN p_action = 'submit' THEN 'submitted' ELSE 'draft' END, v_reason, v_actor,
      CASE WHEN p_action = 'submit' THEN v_actor ELSE NULL END,
      CASE WHEN p_action = 'submit' THEN statement_timestamp() ELSE NULL END, statement_timestamp())
    RETURNING * INTO v_transfer;
  ELSE
    SELECT * INTO v_transfer FROM public.business_stock_transfers t
    WHERE t.business_id = p_business_id AND t.id = p_transfer_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Stock transfer not found' USING ERRCODE = 'P0002'; END IF;
    IF v_transfer.created_by IS DISTINCT FROM v_actor AND v_role NOT IN ('owner','admin') THEN
      RAISE EXCEPTION 'Only the request creator or Owner/Admin may edit this transfer' USING ERRCODE = '42501';
    END IF;
    IF v_transfer.status NOT IN ('draft','returned') THEN
      RAISE EXCEPTION 'Only draft or returned transfers may be edited or submitted' USING ERRCODE = '55000';
    END IF;
    UPDATE public.business_stock_transfers SET source_location_id = p_source_location_id,
      destination_location_id = p_destination_location_id,
      request_reason = v_reason,
      status = CASE WHEN p_action = 'submit' THEN 'submitted' ELSE 'draft' END,
      submitted_by = CASE WHEN p_action = 'submit' THEN v_actor ELSE submitted_by END,
      submitted_at = CASE WHEN p_action = 'submit' THEN statement_timestamp() ELSE submitted_at END,
      review_reason = NULL, reviewed_by = NULL, reviewed_at = NULL, posted_at = NULL,
      updated_at = statement_timestamp()
    WHERE business_id = p_business_id AND id = p_transfer_id RETURNING * INTO v_transfer;
    DELETE FROM public.business_stock_transfer_lines
    WHERE business_id = p_business_id AND transfer_id = p_transfer_id;
  END IF;
  FOR v_line IN SELECT x.product_id, x.quantity::numeric(18,3) AS quantity,
      p.inventory_item_id, p.base_unit
    FROM jsonb_to_recordset(p_lines) x(product_id uuid, quantity numeric)
    JOIN public.business_products p ON p.business_id = p_business_id AND p.id = x.product_id
      AND p.track_stock AND p.is_active AND p.inventory_item_id IS NOT NULL AND p.base_unit IS NOT NULL
    ORDER BY p.inventory_item_id
  LOOP
    INSERT INTO public.business_stock_transfer_lines(
      business_id, transfer_id, product_id, inventory_item_id, quantity, stock_unit
    ) VALUES (p_business_id, v_transfer.id, v_line.product_id, v_line.inventory_item_id,
      v_line.quantity, v_line.base_unit);
  END LOOP;
  INSERT INTO public.business_stock_transfer_events(
    business_id, transfer_id, event_type, idempotency_key, details, actor_user_id
  ) VALUES (p_business_id, v_transfer.id, v_event_type, v_key,
    jsonb_set(v_details, '{transfer_id}', to_jsonb(v_transfer.id), true), v_actor);
  INSERT INTO public.business_audit_events(business_id, actor_user_id, entity_type, entity_id, action, details)
  VALUES (p_business_id, v_actor, 'stock_transfer', v_transfer.id, 'stock_transfer_' || v_event_type,
    jsonb_set(v_details, '{transfer_id}', to_jsonb(v_transfer.id), true));
  RETURN jsonb_build_object('transfer_id', v_transfer.id, 'status', v_transfer.status, 'replayed', false);
END;
$$;

CREATE FUNCTION public.aamaz_create_stock_transfer_correction(
  p_business_id uuid, p_transfer_id uuid, p_reason text, p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_transfer public.business_stock_transfers%ROWTYPE;
  v_correction public.business_stock_transfers%ROWTYPE;
  v_event public.business_stock_transfer_events%ROWTYPE;
  v_key text := btrim(coalesce(p_idempotency_key, ''));
  v_reason text := btrim(coalesce(p_reason, ''));
  v_details jsonb;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id AND m.user_id = v_actor AND m.role IN ('owner','admin')
      AND m.is_active AND b.is_active
  ) OR NOT public.aamaz_has_module_view_access(p_business_id, 'inventory_products') THEN
    RAISE EXCEPTION 'Owner or Admin correction access required' USING ERRCODE = '42501';
  END IF;
  IF p_transfer_id IS NULL OR length(v_reason) NOT BETWEEN 3 AND 500 OR length(v_key) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid stock transfer correction request' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_business_id::text || ':stock-transfer-correction:' || v_key, 0)
  );
  SELECT * INTO v_event FROM public.business_stock_transfer_events e
  WHERE e.business_id = p_business_id AND e.idempotency_key = v_key;
  IF FOUND THEN
    IF v_event.event_type <> 'correction_draft_created'
       OR v_event.details->>'original_transfer_id' IS DISTINCT FROM p_transfer_id::text
       OR v_event.details->>'reason' IS DISTINCT FROM v_reason THEN
      RAISE EXCEPTION 'Idempotency key was used for another correction' USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('transfer_id', v_event.transfer_id, 'status', 'draft', 'replayed', true);
  END IF;
  SELECT * INTO v_transfer FROM public.business_stock_transfers t
  WHERE t.business_id = p_business_id AND t.id = p_transfer_id FOR SHARE;
  IF NOT FOUND OR v_transfer.status <> 'posted' THEN
    RAISE EXCEPTION 'Only a posted transfer can be corrected' USING ERRCODE = '55000';
  END IF;
  PERFORM set_config('app.stock_transfer_write', 'on', true);
  INSERT INTO public.business_stock_transfers(
    business_id, source_location_id, destination_location_id, correction_of_transfer_id,
    status, request_reason, created_by, updated_at
  ) VALUES (p_business_id, v_transfer.destination_location_id, v_transfer.source_location_id,
    v_transfer.id, 'draft', v_reason, v_actor, statement_timestamp())
  RETURNING * INTO v_correction;
  INSERT INTO public.business_stock_transfer_lines(
    business_id, transfer_id, product_id, inventory_item_id, quantity, stock_unit
  ) SELECT business_id, v_correction.id, product_id, inventory_item_id, quantity, stock_unit
    FROM public.business_stock_transfer_lines
    WHERE business_id = p_business_id AND transfer_id = v_transfer.id;
  v_details := jsonb_build_object('original_transfer_id', v_transfer.id, 'correction_transfer_id', v_correction.id,
    'reason', v_reason, 'source_location_id', v_correction.source_location_id,
    'destination_location_id', v_correction.destination_location_id);
  INSERT INTO public.business_stock_transfer_events(
    business_id, transfer_id, event_type, idempotency_key, details, actor_user_id
  ) VALUES (p_business_id, v_correction.id, 'correction_draft_created', v_key, v_details, v_actor);
  INSERT INTO public.business_audit_events(business_id, actor_user_id, entity_type, entity_id, action, details)
  VALUES (p_business_id, v_actor, 'stock_transfer', v_correction.id, 'stock_transfer_correction_drafted', v_details);
  RETURN jsonb_build_object('transfer_id', v_correction.id, 'status', 'draft', 'replayed', false);
END;
$$;

CREATE FUNCTION public.aamaz_review_stock_transfer(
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
    -- Lock both location balances in a stable order for every item, then check
    -- location-specific outstanding reservations before changing either leg.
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

-- The stock-movement insert trigger runs after location balance updates and
-- captures each leg's actual before/after quantity. The transfer rows themselves
-- are the source for linked corrections; no journal or sale is created.

CREATE FUNCTION public.aamaz_block_total_only_stocktake_with_distributed_stock()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.status = 'posted' AND OLD.status IS DISTINCT FROM NEW.status AND EXISTS (
    SELECT 1 FROM public.business_stocktake_lines sl
    JOIN public.business_stock_location_balances b
      ON b.business_id = sl.business_id AND b.inventory_item_id = sl.inventory_item_id
    JOIN public.business_stock_locations l ON l.business_id = b.business_id AND l.id = b.location_id
    WHERE sl.business_id = NEW.business_id AND sl.stocktake_id = NEW.id AND sl.is_selected
      AND NOT l.is_default AND b.quantity_on_hand <> 0
  ) THEN
    RAISE EXCEPTION 'This stocktake is tenant-total only; complete location-level counts before posting distributed stock'
      USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_stocktake_location_distribution_guard
BEFORE UPDATE OF status ON public.business_stocktakes
FOR EACH ROW EXECUTE FUNCTION public.aamaz_block_total_only_stocktake_with_distributed_stock();

ALTER TABLE public.business_stock_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stock_location_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stock_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stock_transfer_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stock_transfer_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stock_location_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.business_stock_locations, public.business_stock_location_balances,
  public.business_stock_transfers, public.business_stock_transfer_lines,
  public.business_stock_transfer_events, public.business_stock_location_events
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_stock_locations, public.business_stock_location_balances,
  public.business_stock_transfers, public.business_stock_transfer_lines,
  public.business_stock_transfer_events, public.business_stock_location_events TO authenticated;

CREATE POLICY business_stock_locations_read ON public.business_stock_locations FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));
CREATE POLICY business_stock_location_balances_read ON public.business_stock_location_balances FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));
CREATE POLICY business_stock_transfers_read ON public.business_stock_transfers FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));
CREATE POLICY business_stock_transfer_lines_read ON public.business_stock_transfer_lines FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));
CREATE POLICY business_stock_transfer_events_read ON public.business_stock_transfer_events FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));
CREATE POLICY business_stock_location_events_read ON public.business_stock_location_events FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));

REVOKE ALL ON FUNCTION public.aamaz_manage_stock_location(uuid,uuid,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_manage_stock_location(uuid,uuid,text,text,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_save_stock_transfer(uuid,uuid,uuid,uuid,jsonb,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_save_stock_transfer(uuid,uuid,uuid,uuid,jsonb,text,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_create_stock_transfer_correction(uuid,uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_stock_transfer_correction(uuid,uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_review_stock_transfer(uuid,uuid,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_review_stock_transfer(uuid,uuid,text,text,text) TO authenticated;

REVOKE ALL ON FUNCTION public.aamaz_seed_new_business_stock_location() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_seed_stock_location_balance_for_item() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_sync_legacy_stock_total_to_default_location() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_set_stock_location_for_movement() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_set_default_stock_location_snapshot() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_stock_location_event_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_stock_transfer_event_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_guard_stock_transfer_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_guard_stock_transfer_line_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_block_total_only_stocktake_with_distributed_stock() FROM PUBLIC, anon, authenticated;

COMMIT;
