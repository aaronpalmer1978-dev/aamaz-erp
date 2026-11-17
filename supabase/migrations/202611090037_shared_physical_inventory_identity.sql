-- Milestone 1: one tenant-owned physical stock identity can be referenced by
-- several commercial products. Existing product and transaction IDs remain
-- unchanged; the historical one-product/one-item mapping is backfilled only.
BEGIN;

-- Preserve legacy balances that predate the explicit stock-tracking decision.
-- Their product base unit is immutable once stock history exists; when it is
-- missing, the migration stops rather than inventing a physical unit.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.business_stock_control s
    JOIN public.business_products p ON p.business_id=s.business_id AND p.id=s.product_id
    WHERE p.base_unit IS NULL OR s.stock_unit IS NULL OR s.stock_unit IS DISTINCT FROM p.base_unit
  ) OR EXISTS (
    SELECT 1 FROM public.business_stock_movements m
    JOIN public.business_products p ON p.business_id=m.business_id AND p.id=m.product_id
    WHERE p.base_unit IS NULL OR m.stock_unit IS NULL OR m.stock_unit IS DISTINCT FROM p.base_unit
  ) OR EXISTS (
    SELECT 1 FROM public.business_stocktake_lines l
    JOIN public.business_products p ON p.business_id=l.business_id AND p.id=l.product_id
    WHERE p.base_unit IS NULL OR l.stock_unit IS NULL OR l.stock_unit IS DISTINCT FROM p.base_unit
  ) OR EXISTS (
    SELECT 1 FROM public.business_market_event_allocations a
    JOIN public.business_products p ON p.business_id=a.business_id AND p.id=a.product_id
    WHERE p.base_unit IS NULL OR a.stock_unit IS DISTINCT FROM p.base_unit
  ) OR EXISTS (
    SELECT 1 FROM public.business_market_sale_lines l
    JOIN public.business_products p ON p.business_id=l.business_id AND p.id=l.product_id
    WHERE p.base_unit IS NULL OR l.stock_unit IS DISTINCT FROM p.base_unit
  ) OR EXISTS (
    SELECT 1 FROM public.business_sales_order_lines l
    JOIN public.business_products p ON p.business_id=l.business_id AND p.id=l.product_id
    WHERE l.reserved_quantity > l.fulfilled_quantity + l.released_quantity
      AND (p.base_unit IS NULL OR l.quantity_unit IS NULL OR l.quantity_unit IS DISTINCT FROM p.base_unit)
  ) OR EXISTS (
    SELECT 1 FROM public.business_stock_reservation_events e
    JOIN public.business_sales_order_lines l
      ON l.business_id=e.business_id AND l.id=e.order_line_id
    JOIN public.business_products p ON p.business_id=l.business_id AND p.id=l.product_id
    WHERE (l.reserved_quantity > l.fulfilled_quantity + l.released_quantity OR e.event_type='reserved')
      AND (p.base_unit IS NULL OR l.quantity_unit IS NULL OR l.quantity_unit IS DISTINCT FROM p.base_unit
        OR e.quantity_unit IS NULL OR e.quantity_unit IS DISTINCT FROM p.base_unit)
  ) THEN
    RAISE EXCEPTION 'Legacy inventory history with an unknown or inconsistent stock unit must be reconciled before physical inventory identity migration';
  END IF;
END;
$$;

CREATE TABLE public.business_inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  item_class text NOT NULL DEFAULT 'stock_item'
    CHECK (item_class = btrim(item_class) AND item_class ~ '^[a-z][a-z0-9_ -]{0,39}$'),
  base_unit text NOT NULL CHECK (
    base_unit = lower(btrim(base_unit))
    AND base_unit ~ '^[a-z0-9][a-z0-9._/-]{0,23}$'
    AND length(base_unit) BETWEEN 1 AND 24
  ),
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id)
);
CREATE INDEX idx_business_inventory_items_active
  ON public.business_inventory_items(business_id, is_active, created_at);

CREATE TABLE public.business_inventory_item_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  inventory_item_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('created','product_linked','product_unlinked')),
  product_id uuid NOT NULL,
  idempotency_key text NOT NULL CHECK (
    idempotency_key = btrim(idempotency_key)
    AND length(idempotency_key) BETWEEN 1 AND 160
  ),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  actor_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, idempotency_key),
  FOREIGN KEY (business_id, inventory_item_id)
    REFERENCES public.business_inventory_items(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, product_id)
    REFERENCES public.business_products(business_id, id) ON DELETE RESTRICT
);
CREATE INDEX idx_business_inventory_item_events_item
  ON public.business_inventory_item_events(business_id, inventory_item_id, created_at DESC);

ALTER TABLE public.business_products ADD COLUMN inventory_item_id uuid;

-- Give each tracked product and each product with physical stock history its
-- own item. No legacy products are merged by name, SKU, category or heuristic.
CREATE TEMPORARY TABLE _inventory_item_backfill (
  business_id uuid NOT NULL,
  product_id uuid NOT NULL,
  inventory_item_id uuid NOT NULL,
  base_unit text NOT NULL,
  created_by uuid,
  PRIMARY KEY (business_id, product_id)
) ON COMMIT DROP;
INSERT INTO _inventory_item_backfill(business_id, product_id, inventory_item_id, base_unit, created_by)
SELECT p.business_id, p.id, gen_random_uuid(), p.base_unit, NULL
FROM public.business_products p
WHERE p.track_stock = true
   OR EXISTS (
     SELECT 1 FROM public.business_stock_control s
     WHERE s.business_id=p.business_id AND s.product_id=p.id
   ) OR EXISTS (
     SELECT 1 FROM public.business_stock_movements m
     WHERE m.business_id=p.business_id AND m.product_id=p.id
   ) OR EXISTS (
     SELECT 1 FROM public.business_stocktake_lines l
     WHERE l.business_id=p.business_id AND l.product_id=p.id
   ) OR EXISTS (
     SELECT 1 FROM public.business_market_event_allocations a
     WHERE a.business_id=p.business_id AND a.product_id=p.id
   ) OR EXISTS (
     SELECT 1 FROM public.business_market_sale_lines l
     WHERE l.business_id=p.business_id AND l.product_id=p.id
   ) OR EXISTS (
     SELECT 1 FROM public.business_sales_order_lines l
     WHERE l.business_id=p.business_id AND l.product_id=p.id
       AND l.reserved_quantity > l.fulfilled_quantity + l.released_quantity
   ) OR EXISTS (
     SELECT 1 FROM public.business_stock_reservation_events e
     JOIN public.business_sales_order_lines l
       ON l.business_id=e.business_id AND l.id=e.order_line_id
     WHERE l.business_id=p.business_id AND l.product_id=p.id
   );
INSERT INTO public.business_inventory_items(id, business_id, item_class, base_unit, created_by)
SELECT inventory_item_id, business_id, 'stock_item', base_unit, created_by
FROM _inventory_item_backfill;
SELECT set_config('app.physical_inventory_migration', 'on', true);
UPDATE public.business_products p
SET inventory_item_id = b.inventory_item_id
FROM _inventory_item_backfill b
WHERE p.business_id = b.business_id AND p.id = b.product_id;
INSERT INTO public.business_inventory_item_events(
  business_id,inventory_item_id,event_type,product_id,idempotency_key,details,actor_user_id
)
SELECT business_id,inventory_item_id,'created',product_id,'migration-backfill:'||product_id::text,
  jsonb_build_object('source','forward migration 037','base_unit',base_unit,'item_class','stock_item'),created_by
FROM _inventory_item_backfill;

ALTER TABLE public.business_products
  ADD CONSTRAINT business_products_inventory_item_fk
    FOREIGN KEY (business_id, inventory_item_id)
    REFERENCES public.business_inventory_items(business_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT business_products_stock_identity_check CHECK (
    (track_stock AND base_unit IS NOT NULL AND inventory_item_id IS NOT NULL)
    OR (NOT track_stock AND inventory_item_id IS NULL)
    OR (NOT track_stock AND base_unit IS NOT NULL AND inventory_item_id IS NOT NULL)
  );
CREATE INDEX idx_business_products_inventory_item
  ON public.business_products(business_id, inventory_item_id)
  WHERE inventory_item_id IS NOT NULL;

ALTER TABLE public.business_stock_control ADD COLUMN inventory_item_id uuid;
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
  FOR UPDATE;
  IF NOT FOUND OR NOT v_track_stock THEN
    RAISE EXCEPTION 'Product is not marked as stock-tracked'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
SELECT set_config('app.physical_inventory_migration', 'on', true);
UPDATE public.business_stock_control s
SET inventory_item_id = p.inventory_item_id
FROM public.business_products p
WHERE p.business_id = s.business_id AND p.id = s.product_id;
SELECT set_config('app.physical_inventory_migration', 'off', true);
ALTER TABLE public.business_stock_control
  ALTER COLUMN inventory_item_id SET NOT NULL,
  DROP CONSTRAINT business_stock_control_pkey,
  ADD CONSTRAINT business_stock_control_pkey PRIMARY KEY (business_id, inventory_item_id),
  ADD CONSTRAINT business_stock_control_inventory_item_fk
    FOREIGN KEY (business_id, inventory_item_id)
    REFERENCES public.business_inventory_items(business_id, id) ON DELETE RESTRICT;
CREATE INDEX idx_business_stock_control_product_anchor
  ON public.business_stock_control(business_id, product_id);

ALTER TABLE public.business_stock_movements ADD COLUMN inventory_item_id uuid;
-- Historical movements are immutable after posting. The identity backfill only
-- adds linkage metadata; run it inside this migration's transaction without
-- changing any historical movement fields. PostgreSQL rolls the trigger DDL
-- back with the transaction if any part of the migration fails.
DROP TRIGGER trg_business_stock_movements_immutable ON public.business_stock_movements;
UPDATE public.business_stock_movements m
SET inventory_item_id = p.inventory_item_id
FROM public.business_products p
WHERE p.business_id = m.business_id AND p.id = m.product_id;
CREATE TRIGGER trg_business_stock_movements_immutable
BEFORE UPDATE OR DELETE ON public.business_stock_movements
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_stock_movement_mutation();
ALTER TABLE public.business_stock_movements
  ALTER COLUMN inventory_item_id SET NOT NULL,
  ADD CONSTRAINT business_stock_movements_inventory_item_fk
    FOREIGN KEY (business_id, inventory_item_id)
    REFERENCES public.business_inventory_items(business_id, id) ON DELETE RESTRICT;
CREATE INDEX idx_business_stock_movements_item_created
  ON public.business_stock_movements(business_id, inventory_item_id, created_at DESC);

ALTER TABLE public.business_sales_order_lines ADD COLUMN inventory_item_id uuid;
UPDATE public.business_sales_order_lines l
SET inventory_item_id = p.inventory_item_id
FROM public.business_products p
WHERE p.business_id = l.business_id AND p.id = l.product_id;
ALTER TABLE public.business_sales_order_lines
  ADD CONSTRAINT business_sales_order_lines_inventory_item_fk
    FOREIGN KEY (business_id, inventory_item_id)
    REFERENCES public.business_inventory_items(business_id, id) ON DELETE RESTRICT;
CREATE INDEX idx_business_sales_order_lines_item
  ON public.business_sales_order_lines(business_id, inventory_item_id, order_id)
  WHERE inventory_item_id IS NOT NULL;

ALTER TABLE public.business_stock_reservation_events ADD COLUMN inventory_item_id uuid;
UPDATE public.business_stock_reservation_events e
SET inventory_item_id = l.inventory_item_id
FROM public.business_sales_order_lines l
WHERE l.business_id = e.business_id AND l.id = e.order_line_id;
ALTER TABLE public.business_stock_reservation_events
  ADD CONSTRAINT business_stock_reservation_events_inventory_item_fk
    FOREIGN KEY (business_id, inventory_item_id)
    REFERENCES public.business_inventory_items(business_id, id) ON DELETE RESTRICT;

ALTER TABLE public.business_stocktake_lines ADD COLUMN inventory_item_id uuid;
UPDATE public.business_stocktake_lines l
SET inventory_item_id = p.inventory_item_id
FROM public.business_products p
WHERE p.business_id = l.business_id AND p.id = l.product_id;
ALTER TABLE public.business_stocktake_lines
  ALTER COLUMN inventory_item_id SET NOT NULL,
  ADD CONSTRAINT business_stocktake_lines_inventory_item_fk
    FOREIGN KEY (business_id, inventory_item_id)
    REFERENCES public.business_inventory_items(business_id, id) ON DELETE RESTRICT,
  ADD CONSTRAINT business_stocktake_lines_one_physical_item
    UNIQUE (business_id, stocktake_id, inventory_item_id);
CREATE INDEX idx_business_stocktake_lines_item
  ON public.business_stocktake_lines(business_id, stocktake_id, inventory_item_id);

ALTER TABLE public.business_market_event_allocations ADD COLUMN inventory_item_id uuid;
UPDATE public.business_market_event_allocations a
SET inventory_item_id = p.inventory_item_id
FROM public.business_products p
WHERE p.business_id = a.business_id AND p.id = a.product_id;
ALTER TABLE public.business_market_event_allocations
  ALTER COLUMN inventory_item_id SET NOT NULL,
  ADD CONSTRAINT business_market_allocations_inventory_item_fk
    FOREIGN KEY (business_id, inventory_item_id)
    REFERENCES public.business_inventory_items(business_id, id) ON DELETE RESTRICT;
CREATE INDEX idx_business_market_allocations_item
  ON public.business_market_event_allocations(business_id, inventory_item_id, event_id);

ALTER TABLE public.business_market_sale_lines ADD COLUMN inventory_item_id uuid;
UPDATE public.business_market_sale_lines l
SET inventory_item_id = p.inventory_item_id
FROM public.business_products p
WHERE p.business_id = l.business_id AND p.id = l.product_id;
ALTER TABLE public.business_market_sale_lines
  ALTER COLUMN inventory_item_id SET NOT NULL,
  ADD CONSTRAINT business_market_sale_lines_inventory_item_fk
    FOREIGN KEY (business_id, inventory_item_id)
    REFERENCES public.business_inventory_items(business_id, id) ON DELETE RESTRICT;
CREATE INDEX idx_business_market_sale_lines_item
  ON public.business_market_sale_lines(business_id, inventory_item_id, event_id);

CREATE FUNCTION public.aamaz_reject_inventory_item_event_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Physical inventory identity events are immutable'
    USING ERRCODE = '42501';
END;
$$;
CREATE TRIGGER trg_business_inventory_item_events_immutable
BEFORE UPDATE OR DELETE ON public.business_inventory_item_events
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_inventory_item_event_mutation();

CREATE FUNCTION public.aamaz_reject_inventory_item_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.item_class IS DISTINCT FROM OLD.item_class
     OR NEW.base_unit IS DISTINCT FROM OLD.base_unit
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
    RAISE EXCEPTION 'Physical inventory identity and unit are immutable'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.is_active IS DISTINCT FROM OLD.is_active
     AND current_setting('app.physical_inventory_link', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Physical inventory status changes require the controlled workflow'
      USING ERRCODE = '42501';
  END IF;
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_inventory_items_immutable
BEFORE UPDATE ON public.business_inventory_items
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_inventory_item_mutation();

CREATE FUNCTION public.aamaz_sync_product_inventory_identity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_item_id uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.inventory_item_id IS DISTINCT FROM OLD.inventory_item_id
     AND current_setting('app.physical_inventory_link', true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Product physical inventory mapping requires the audited linking workflow'
      USING ERRCODE = '42501';
  END IF;
  IF NEW.track_stock THEN
    IF NEW.base_unit IS NULL THEN
      RAISE EXCEPTION 'Stock-tracked products require an explicit base unit'
        USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'INSERT' AND NEW.inventory_item_id IS NULL THEN
      INSERT INTO public.business_inventory_items(business_id, item_class, base_unit, created_by)
      VALUES (NEW.business_id, 'stock_item', NEW.base_unit, (SELECT auth.uid()))
      RETURNING id INTO v_item_id;
      NEW.inventory_item_id := v_item_id;
    ELSIF TG_OP = 'UPDATE' AND NOT OLD.track_stock AND NEW.inventory_item_id IS NULL THEN
      INSERT INTO public.business_inventory_items(business_id, item_class, base_unit, created_by)
      VALUES (NEW.business_id, 'stock_item', NEW.base_unit, (SELECT auth.uid()))
      RETURNING id INTO v_item_id;
      NEW.inventory_item_id := v_item_id;
    ELSIF NEW.inventory_item_id IS NULL THEN
      RAISE EXCEPTION 'Stock-tracked product requires a physical inventory item'
        USING ERRCODE = '23514';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.business_inventory_items i
      WHERE i.business_id = NEW.business_id AND i.id = NEW.inventory_item_id
        AND i.base_unit = NEW.base_unit AND i.is_active
    ) THEN
      RAISE EXCEPTION 'Physical inventory item must be active in this business and use the product base unit'
        USING ERRCODE = '23514';
    END IF;
  ELSIF TG_OP = 'UPDATE' AND NOT OLD.track_stock
        AND NEW.inventory_item_id IS NOT DISTINCT FROM OLD.inventory_item_id THEN
    -- Keep the identity of a legacy balance that awaits explicit stock
    -- classification. Existing stock-tracking guards still block all writes.
    IF NEW.inventory_item_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.business_inventory_items i
      WHERE i.business_id = NEW.business_id AND i.id = NEW.inventory_item_id
        AND i.base_unit = NEW.base_unit AND i.is_active
    ) THEN
      RAISE EXCEPTION 'Legacy physical inventory identity must remain active and use the configured base unit'
        USING ERRCODE = '23514';
    END IF;
  ELSE
    NEW.inventory_item_id := NULL;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_products_inventory_identity
BEFORE INSERT OR UPDATE OF track_stock, base_unit, inventory_item_id ON public.business_products
FOR EACH ROW EXECUTE FUNCTION public.aamaz_sync_product_inventory_identity();

CREATE FUNCTION public.aamaz_audit_product_inventory_identity()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_item_id uuid;
  v_key text;
BEGIN
  IF TG_OP = 'INSERT' AND NEW.inventory_item_id IS NOT NULL THEN
    v_item_id := NEW.inventory_item_id;
    v_key := 'create-product:' || NEW.id::text;
    INSERT INTO public.business_inventory_item_events(
      business_id, inventory_item_id, event_type, product_id, idempotency_key, details, actor_user_id
    ) VALUES (
      NEW.business_id, v_item_id, 'created', NEW.id, v_key,
      jsonb_build_object('base_unit', NEW.base_unit, 'item_class', 'stock_item'), (SELECT auth.uid())
    ) ON CONFLICT (business_id, idempotency_key) DO NOTHING;
  ELSIF TG_OP = 'UPDATE' AND OLD.inventory_item_id IS NULL AND NEW.inventory_item_id IS NOT NULL THEN
    v_key := 'enable-stock-tracking:' || NEW.id::text || ':' || NEW.inventory_item_id::text;
    INSERT INTO public.business_inventory_item_events(
      business_id, inventory_item_id, event_type, product_id, idempotency_key, details, actor_user_id
    ) VALUES (
      NEW.business_id, NEW.inventory_item_id, 'created', NEW.id, v_key,
      jsonb_build_object('base_unit', NEW.base_unit, 'item_class', 'stock_item', 'created_by_stock_tracking_enable', true),
      (SELECT auth.uid())
    ) ON CONFLICT (business_id, idempotency_key) DO NOTHING;
  ELSIF TG_OP = 'UPDATE' AND OLD.inventory_item_id IS NOT NULL AND NEW.inventory_item_id IS NULL THEN
    v_key := 'disable-stock-tracking:' || NEW.id::text || ':' || OLD.inventory_item_id::text;
    IF NOT EXISTS (
      SELECT 1 FROM public.business_products p
      WHERE p.business_id = NEW.business_id AND p.inventory_item_id = OLD.inventory_item_id
    ) THEN
      PERFORM set_config('app.physical_inventory_link', 'on', true);
      UPDATE public.business_inventory_items SET is_active = false, updated_at = statement_timestamp()
      WHERE business_id = NEW.business_id AND id = OLD.inventory_item_id AND is_active;
      PERFORM set_config('app.physical_inventory_link', '', true);
    END IF;
    INSERT INTO public.business_inventory_item_events(
      business_id, inventory_item_id, event_type, product_id, idempotency_key, details, actor_user_id
    ) VALUES (
      NEW.business_id, OLD.inventory_item_id, 'product_unlinked', NEW.id, v_key,
      jsonb_build_object('reason', 'Stock tracking disabled before transaction history exists'), (SELECT auth.uid())
    ) ON CONFLICT (business_id, idempotency_key) DO NOTHING;
  ELSIF TG_OP = 'UPDATE' AND NEW.inventory_item_id IS DISTINCT FROM OLD.inventory_item_id THEN
    INSERT INTO public.business_audit_events(
      business_id, actor_user_id, entity_type, entity_id, action, details
    ) VALUES (
      NEW.business_id, (SELECT auth.uid()), 'product', NEW.id, 'product_inventory_item_linked',
      jsonb_build_object('before_inventory_item_id', OLD.inventory_item_id,
        'after_inventory_item_id', NEW.inventory_item_id)
    );
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_products_inventory_identity_audit
AFTER INSERT OR UPDATE ON public.business_products
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_product_inventory_identity();

CREATE OR REPLACE FUNCTION public.aamaz_audit_business_product()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_action text;
  v_before jsonb;
  v_after jsonb;
BEGIN
  IF TG_OP='INSERT' THEN
    v_action:='product_created';
    v_before:=NULL;
  ELSE
    v_action:=CASE WHEN OLD.is_active AND NOT NEW.is_active THEN 'product_archived'
      WHEN NOT OLD.is_active AND NEW.is_active THEN 'product_reactivated' ELSE 'product_updated' END;
    v_before:=jsonb_build_object('sku',OLD.sku,'legacy_sku',OLD.legacy_sku,'product_name',OLD.product_name,
      'description',OLD.description,'category',OLD.category,'sub_category',OLD.sub_category,
      'base_unit',OLD.base_unit,'track_stock',OLD.track_stock,'inventory_item_id',OLD.inventory_item_id,
      'is_active',OLD.is_active);
  END IF;
  v_after:=jsonb_build_object('sku',NEW.sku,'legacy_sku',NEW.legacy_sku,'product_name',NEW.product_name,
    'description',NEW.description,'category',NEW.category,'sub_category',NEW.sub_category,
    'base_unit',NEW.base_unit,'track_stock',NEW.track_stock,'inventory_item_id',NEW.inventory_item_id,
    'is_active',NEW.is_active);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(NEW.business_id,(SELECT auth.uid()),'product',NEW.id,v_action,
    jsonb_build_object('before',v_before,'after',v_after));
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.aamaz_fill_inventory_item_snapshot()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_item uuid;
BEGIN
  SELECT p.inventory_item_id INTO v_item
  FROM public.business_products p
  WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product is not part of this business' USING ERRCODE = '23503';
  END IF;
  IF NEW.inventory_item_id IS NULL THEN
    NEW.inventory_item_id := v_item;
  ELSIF NEW.inventory_item_id IS DISTINCT FROM v_item THEN
    RAISE EXCEPTION 'Transaction physical item must match the product mapping at capture time'
      USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'UPDATE' AND OLD.inventory_item_id IS DISTINCT FROM NEW.inventory_item_id THEN
    RAISE EXCEPTION 'Transaction physical item snapshots are immutable' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.aamaz_fill_stock_control_inventory_item()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_item uuid;
BEGIN
  SELECT p.inventory_item_id INTO v_item
  FROM public.business_products p
  WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id AND p.track_stock;
  IF NOT FOUND OR v_item IS NULL THEN
    RAISE EXCEPTION 'Stock Control requires a tracked product with a physical inventory item'
      USING ERRCODE = '23514';
  END IF;
  IF NEW.inventory_item_id IS NULL THEN
    NEW.inventory_item_id := v_item;
  ELSIF NEW.inventory_item_id IS DISTINCT FROM v_item THEN
    IF current_setting('app.physical_inventory_link', true) IS DISTINCT FROM 'on'
       OR NOT EXISTS (
         SELECT 1 FROM public.business_inventory_items i
         JOIN public.business_products p ON p.business_id = i.business_id
           AND p.id = NEW.product_id AND p.base_unit = i.base_unit
         WHERE i.business_id = NEW.business_id AND i.id = NEW.inventory_item_id
           AND i.is_active
       ) THEN
      RAISE EXCEPTION 'Stock Control item must match its source product mapping'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_stock_control_inventory_item
BEFORE INSERT OR UPDATE OF business_id, product_id, inventory_item_id
ON public.business_stock_control
FOR EACH ROW EXECUTE FUNCTION public.aamaz_fill_stock_control_inventory_item();

CREATE TRIGGER trg_zz_business_stock_movement_inventory_item
BEFORE INSERT ON public.business_stock_movements
FOR EACH ROW EXECUTE FUNCTION public.aamaz_fill_inventory_item_snapshot();
CREATE TRIGGER trg_business_sales_order_lines_inventory_item
BEFORE INSERT OR UPDATE ON public.business_sales_order_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_fill_inventory_item_snapshot();
CREATE TRIGGER trg_business_stock_reservation_events_inventory_item
BEFORE INSERT ON public.business_stock_reservation_events
FOR EACH ROW EXECUTE FUNCTION public.aamaz_fill_inventory_item_snapshot();
CREATE TRIGGER trg_business_stocktake_lines_inventory_item
BEFORE INSERT OR UPDATE ON public.business_stocktake_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_fill_inventory_item_snapshot();
CREATE TRIGGER trg_business_market_allocations_inventory_item
BEFORE INSERT OR UPDATE ON public.business_market_event_allocations
FOR EACH ROW EXECUTE FUNCTION public.aamaz_fill_inventory_item_snapshot();
CREATE TRIGGER trg_business_market_sale_lines_inventory_item
BEFORE INSERT OR UPDATE ON public.business_market_sale_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_fill_inventory_item_snapshot();

CREATE OR REPLACE FUNCTION public.aamaz_tag_stock_movement_revision()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.inventory_item_id IS NULL THEN
    SELECT p.inventory_item_id INTO NEW.inventory_item_id
    FROM public.business_products p
    WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id;
  END IF;
  SELECT s.stock_revision INTO NEW.stock_revision_after
  FROM public.business_stock_control s
  WHERE s.business_id = NEW.business_id AND s.inventory_item_id = NEW.inventory_item_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'A stock movement requires an authoritative physical-item balance'
      USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_guard_reserved_stock_floor()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_reserved numeric(18,3);
BEGIN
  SELECT COALESCE(sum(l.reserved_quantity - l.fulfilled_quantity - l.released_quantity), 0)
  INTO v_reserved
  FROM public.business_sales_order_lines l
  WHERE l.business_id = NEW.business_id AND l.inventory_item_id = NEW.inventory_item_id;
  v_reserved := v_reserved + COALESCE((
    SELECT sum(a.reserved_quantity - a.sold_quantity - a.released_quantity)
    FROM public.business_market_event_allocations a
    JOIN public.business_market_events e ON e.business_id = a.business_id AND e.id = a.event_id
    WHERE a.business_id = NEW.business_id AND a.inventory_item_id = NEW.inventory_item_id
      AND e.status = 'open'
  ), 0);
  IF NEW.quantity_on_hand < v_reserved THEN
    RAISE EXCEPTION 'Stock change would put on-hand below active reservations'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_set_stock_movement_unit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_unit text;
  v_item_id uuid;
  v_stock_unit text;
BEGIN
  SELECT p.base_unit,p.inventory_item_id INTO v_unit,v_item_id
  FROM public.business_products p
  WHERE p.business_id=NEW.business_id AND p.id=NEW.product_id AND p.track_stock;
  IF NOT FOUND OR v_unit IS NULL OR v_item_id IS NULL THEN
    RAISE EXCEPTION 'Configure the product physical inventory unit before recording a movement'
      USING ERRCODE='23514';
  END IF;
  IF NEW.inventory_item_id IS NULL THEN NEW.inventory_item_id:=v_item_id; END IF;
  IF NEW.inventory_item_id IS DISTINCT FROM v_item_id THEN
    RAISE EXCEPTION 'Movement item must match the product physical-item snapshot' USING ERRCODE='23514';
  END IF;
  SELECT s.stock_unit INTO v_stock_unit FROM public.business_stock_control s
  WHERE s.business_id=NEW.business_id AND s.inventory_item_id=v_item_id;
  IF NOT FOUND OR v_stock_unit IS DISTINCT FROM v_unit THEN
    RAISE EXCEPTION 'Stock movement requires a matching physical-item balance unit' USING ERRCODE='23514';
  END IF;
  IF NEW.stock_unit IS NOT NULL AND NEW.stock_unit IS DISTINCT FROM v_unit THEN
    RAISE EXCEPTION 'Movement unit must match the physical-item unit' USING ERRCODE='23514';
  END IF;
  NEW.stock_unit:=v_unit;
  RETURN NEW;
END;
$$;

ALTER TABLE public.business_inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_inventory_item_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_inventory_items, public.business_inventory_item_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_inventory_items, public.business_inventory_item_events TO authenticated;
CREATE POLICY business_inventory_items_read ON public.business_inventory_items
FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));
CREATE POLICY business_inventory_item_events_read ON public.business_inventory_item_events
FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'administration'));

CREATE FUNCTION public.aamaz_link_business_product_inventory_item(
  p_business_id uuid,
  p_product_id uuid,
  p_inventory_item_id uuid,
  p_reason text,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_role text;
  v_product public.business_products%ROWTYPE;
  v_target public.business_inventory_items%ROWTYPE;
  v_event public.business_inventory_item_events%ROWTYPE;
  v_payload jsonb;
  v_key text;
BEGIN
  SELECT m.role INTO v_role
  FROM public.business_memberships m
  JOIN public.businesses b ON b.id = m.business_id
  WHERE m.business_id = p_business_id AND m.user_id = v_actor
    AND m.is_active AND b.is_active
  FOR SHARE OF m, b;
  IF v_actor IS NULL OR v_role NOT IN ('owner','admin')
     OR NOT public.aamaz_has_module_view_access(p_business_id, 'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id, 'inventory_products', 'edit') THEN
    RAISE EXCEPTION 'Owner or Admin product edit permission required' USING ERRCODE = '42501';
  END IF;
  IF p_product_id IS NULL OR p_inventory_item_id IS NULL
     OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500
     OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Product link requires an item, reason, and idempotency key'
      USING ERRCODE = '22023';
  END IF;
  v_key := 'link:' || btrim(p_idempotency_key);
  SELECT * INTO v_product FROM public.business_products
  WHERE business_id = p_business_id AND id = p_product_id FOR UPDATE;
  IF NOT FOUND OR NOT v_product.is_active OR NOT v_product.track_stock OR v_product.inventory_item_id IS NULL THEN
    RAISE EXCEPTION 'Active stock-tracked product not found' USING ERRCODE = 'P0002';
  END IF;
  SELECT * INTO v_target FROM public.business_inventory_items
  WHERE business_id = p_business_id AND id = p_inventory_item_id FOR UPDATE;
  IF NOT FOUND OR NOT v_target.is_active THEN
    RAISE EXCEPTION 'Active physical item not found in this business' USING ERRCODE = 'P0002';
  END IF;
  IF v_product.base_unit IS DISTINCT FROM v_target.base_unit THEN
    RAISE EXCEPTION 'Product and physical item must use the same explicit base unit'
      USING ERRCODE = '23514';
  END IF;
  v_payload := jsonb_build_object(
    'product_id', p_product_id,
    'from_inventory_item_id', v_product.inventory_item_id,
    'to_inventory_item_id', p_inventory_item_id,
    'reason', btrim(p_reason)
  );
  SELECT * INTO v_event FROM public.business_inventory_item_events
  WHERE business_id = p_business_id AND idempotency_key = v_key;
  IF FOUND THEN
    IF v_event.event_type <> 'product_linked' OR v_event.product_id <> p_product_id
       OR v_event.inventory_item_id <> p_inventory_item_id
       OR v_event.details->>'product_id' IS DISTINCT FROM p_product_id::text
       OR v_event.details->>'to_inventory_item_id' IS DISTINCT FROM p_inventory_item_id::text
       OR v_event.details->>'reason' IS DISTINCT FROM btrim(p_reason) THEN
      RAISE EXCEPTION 'Idempotency key was already used for a different physical-item link'
        USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('product_id', p_product_id,
      'inventory_item_id', p_inventory_item_id, 'replayed', true);
  END IF;
  IF v_product.inventory_item_id = p_inventory_item_id THEN
    RAISE EXCEPTION 'Product already references the selected physical item'
      USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.business_stock_movements m
    WHERE m.business_id = p_business_id AND m.product_id = p_product_id
  ) OR EXISTS (
    SELECT 1 FROM public.business_sales_order_lines l
    WHERE l.business_id = p_business_id AND l.product_id = p_product_id
  ) OR EXISTS (
    SELECT 1 FROM public.business_stocktake_lines l
    WHERE l.business_id = p_business_id AND l.product_id = p_product_id
  ) OR EXISTS (
    SELECT 1 FROM public.business_market_event_allocations a
    WHERE a.business_id = p_business_id AND a.product_id = p_product_id
  ) OR EXISTS (
    SELECT 1 FROM public.business_market_sale_lines l
    WHERE l.business_id = p_business_id AND l.product_id = p_product_id
  ) THEN
    RAISE EXCEPTION 'A product with transaction history cannot be remapped to another physical item'
      USING ERRCODE = '23514';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.business_stock_control s
    WHERE s.business_id = p_business_id AND s.inventory_item_id = v_product.inventory_item_id
      AND (s.quantity_on_hand <> 0 OR s.stock_revision <> 0)
  ) THEN
    RAISE EXCEPTION 'A physical item with stock activity cannot be merged; use an approved inventory correction workflow'
      USING ERRCODE = '23514';
  END IF;

  PERFORM set_config('app.physical_inventory_link', 'on', true);
  IF EXISTS (
    SELECT 1 FROM public.business_stock_control s
    WHERE s.business_id = p_business_id AND s.inventory_item_id = v_product.inventory_item_id
  ) THEN
    IF EXISTS (
      SELECT 1 FROM public.business_stock_control s
      WHERE s.business_id = p_business_id AND s.inventory_item_id = p_inventory_item_id
    ) THEN
      DELETE FROM public.business_stock_control
      WHERE business_id = p_business_id AND inventory_item_id = v_product.inventory_item_id;
    ELSE
      UPDATE public.business_stock_control
      SET inventory_item_id = p_inventory_item_id, updated_at = statement_timestamp()
      WHERE business_id = p_business_id AND inventory_item_id = v_product.inventory_item_id;
    END IF;
  END IF;
  UPDATE public.business_products
  SET inventory_item_id = p_inventory_item_id
  WHERE business_id = p_business_id AND id = p_product_id;
  IF NOT EXISTS (
    SELECT 1 FROM public.business_products p
    WHERE p.business_id = p_business_id AND p.inventory_item_id = v_product.inventory_item_id
  ) THEN
    UPDATE public.business_inventory_items
    SET is_active = false, updated_at = statement_timestamp()
    WHERE business_id = p_business_id AND id = v_product.inventory_item_id;
  END IF;
  PERFORM set_config('app.physical_inventory_link', '', true);

  INSERT INTO public.business_inventory_item_events(
    business_id, inventory_item_id, event_type, product_id, idempotency_key, details, actor_user_id
  ) VALUES (
    p_business_id, p_inventory_item_id, 'product_linked', p_product_id, v_key,
    v_payload, v_actor
  );
  INSERT INTO public.business_inventory_item_events(
    business_id, inventory_item_id, event_type, product_id, idempotency_key, details, actor_user_id
  ) VALUES (
    p_business_id, (v_payload->>'from_inventory_item_id')::uuid, 'product_unlinked', p_product_id,
    'unlink:' || btrim(p_idempotency_key), v_payload, v_actor
  );
  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    p_business_id, v_actor, 'inventory_item', p_inventory_item_id, 'product_linked_to_physical_item',
    v_payload
  );
  RETURN jsonb_build_object('product_id', p_product_id,
    'inventory_item_id', p_inventory_item_id, 'replayed', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_record_inventory_adjustment(
  p_business_id uuid,
  p_product_id uuid,
  p_quantity_delta numeric,
  p_reason text,
  p_idempotency_key text,
  p_reverses_movement_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_product public.business_products%ROWTYPE;
  v_existing public.business_stock_movements%ROWTYPE;
  v_reversed public.business_stock_movements%ROWTYPE;
  v_item_id uuid;
  v_before numeric(18,3);
  v_after numeric(18,3);
  v_movement_id uuid;
  v_type text;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id AND m.user_id = v_actor
      AND m.is_active AND b.is_active AND m.role IN ('owner','admin')
  ) THEN
    RAISE EXCEPTION 'Active owner or admin membership required' USING ERRCODE = '42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id, 'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id, 'inventory_products', 'approve') THEN
    RAISE EXCEPTION 'Inventory approval permission required' USING ERRCODE = '42501';
  END IF;
  IF p_product_id IS NULL OR p_quantity_delta IS NULL OR p_quantity_delta = 0
     OR p_quantity_delta <> round(p_quantity_delta, 3)
     OR p_quantity_delta::text ~* '^(nan|[+-]?infinity)$'
     OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 1 AND 500
     OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid inventory adjustment' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(p_business_id::text || ':stock-adjustment:' || btrim(p_idempotency_key), 0)
  );
  SELECT * INTO v_existing FROM public.business_stock_movements
  WHERE business_id = p_business_id AND idempotency_key = btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_existing.product_id IS DISTINCT FROM p_product_id
       OR v_existing.quantity_delta IS DISTINCT FROM p_quantity_delta
       OR v_existing.reason IS DISTINCT FROM btrim(p_reason)
       OR v_existing.reverses_movement_id IS DISTINCT FROM p_reverses_movement_id THEN
      RAISE EXCEPTION 'Idempotency key was already used for another adjustment'
        USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('movement', to_jsonb(v_existing),
      'quantity_on_hand', v_existing.quantity_after, 'replayed', true);
  END IF;
  SELECT * INTO v_product FROM public.business_products
  WHERE business_id = p_business_id AND id = p_product_id AND is_active AND track_stock
    AND inventory_item_id IS NOT NULL FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active stock-tracked product not found' USING ERRCODE = 'P0002'; END IF;
  v_item_id := v_product.inventory_item_id;
  IF p_reverses_movement_id IS NOT NULL THEN
    SELECT * INTO v_reversed FROM public.business_stock_movements
    WHERE business_id = p_business_id AND id = p_reverses_movement_id FOR UPDATE;
    IF NOT FOUND OR v_reversed.product_id IS DISTINCT FROM p_product_id
       OR v_reversed.inventory_item_id IS DISTINCT FROM v_item_id
       OR v_reversed.source_type IS NOT NULL OR v_reversed.reverses_movement_id IS NOT NULL
       OR v_reversed.quantity_delta <> -p_quantity_delta THEN
      RAISE EXCEPTION 'Reversal must exactly offset one manual adjustment for this item'
        USING ERRCODE = '22023';
    END IF;
    IF EXISTS (SELECT 1 FROM public.business_stock_movements m
      WHERE m.reverses_movement_id = p_reverses_movement_id) THEN
      RAISE EXCEPTION 'Stock adjustment has already been reversed' USING ERRCODE = '22023';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.business_inventory_settings s
    WHERE s.business_id = p_business_id AND s.posting_enabled) THEN
    RAISE EXCEPTION 'Inventory posting is disabled' USING ERRCODE = '55000';
  END IF;
  INSERT INTO public.business_stock_control(business_id, product_id, inventory_item_id, quantity_on_hand)
  VALUES (p_business_id, p_product_id, v_item_id, 0)
  ON CONFLICT (business_id, inventory_item_id) DO NOTHING;
  SELECT quantity_on_hand INTO v_before FROM public.business_stock_control
  WHERE business_id = p_business_id AND inventory_item_id = v_item_id FOR UPDATE;
  v_after := v_before + p_quantity_delta;
  IF v_after < 0 THEN
    RAISE EXCEPTION 'Adjustment would create negative on-hand stock' USING ERRCODE = '23514';
  END IF;
  v_type := CASE WHEN p_quantity_delta > 0 THEN 'adjustment_increase' ELSE 'adjustment_decrease' END;
  UPDATE public.business_stock_control SET quantity_on_hand = v_after, updated_at = statement_timestamp()
  WHERE business_id = p_business_id AND inventory_item_id = v_item_id;
  INSERT INTO public.business_stock_movements(
    business_id, product_id, inventory_item_id, movement_type, quantity_delta,
    quantity_before, quantity_after, reason, idempotency_key,
    reverses_movement_id, actor_user_id
  ) VALUES (
    p_business_id, p_product_id, v_item_id, v_type, p_quantity_delta,
    v_before, v_after, btrim(p_reason), btrim(p_idempotency_key),
    p_reverses_movement_id, v_actor
  ) RETURNING id INTO v_movement_id;
  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    p_business_id, v_actor, 'stock_movement', v_movement_id, 'stock_adjusted',
    jsonb_build_object('product_id', p_product_id, 'inventory_item_id', v_item_id,
      'movement_type', v_type, 'quantity_delta', p_quantity_delta,
      'quantity_before', v_before, 'quantity_after', v_after,
      'reason', btrim(p_reason), 'idempotency_key', btrim(p_idempotency_key),
      'reverses_movement_id', p_reverses_movement_id)
  );
  SELECT * INTO v_existing FROM public.business_stock_movements WHERE id = v_movement_id;
  RETURN jsonb_build_object('movement', to_jsonb(v_existing),
    'quantity_on_hand', v_after, 'replayed', false);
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
      SELECT quantity_on_hand INTO v_on_hand FROM public.business_stock_control
      WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id FOR UPDATE;
      SELECT COALESCE(sum(l.reserved_quantity-l.fulfilled_quantity-l.released_quantity),0)
      INTO v_reserved FROM public.business_sales_order_lines l
      WHERE l.business_id=p_business_id AND l.inventory_item_id=v_line.inventory_item_id;
      v_reserved:=v_reserved+COALESCE((
        SELECT sum(a.reserved_quantity-a.sold_quantity-a.released_quantity)
        FROM public.business_market_event_allocations a
        JOIN public.business_market_events e ON e.business_id=a.business_id AND e.id=a.event_id
        WHERE a.business_id=p_business_id AND a.inventory_item_id=v_line.inventory_item_id AND e.status='open'
      ),0);
      IF v_on_hand-v_reserved<v_line.quantity THEN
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

REVOKE ALL ON FUNCTION public.aamaz_transition_sales_order(uuid,uuid,text,jsonb,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_transition_sales_order(uuid,uuid,text,jsonb,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.aamaz_create_stocktake(
  p_business_id uuid, p_product_ids uuid[], p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := public.aamaz_require_stocktake_actor(p_business_id,'create',false);
  v_product_ids uuid[];
  v_payload jsonb;
  v_stocktake public.business_stocktakes%ROWTYPE;
  v_existing public.business_stocktakes%ROWTYPE;
  v_count integer;
BEGIN
  IF length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 100
     OR p_product_ids IS NULL OR cardinality(p_product_ids) NOT BETWEEN 1 AND 500
     OR EXISTS(SELECT 1 FROM unnest(p_product_ids) x(id) WHERE id IS NULL)
     OR cardinality(p_product_ids)<>(SELECT count(DISTINCT id) FROM unnest(p_product_ids) x(id)) THEN
    RAISE EXCEPTION 'Stocktake requires a unique selection of 1 to 500 products and an idempotency key'
      USING ERRCODE='22023';
  END IF;
  SELECT array_agg(id ORDER BY id) INTO v_product_ids FROM unnest(p_product_ids) x(id);
  v_payload:=jsonb_build_object('product_ids',to_jsonb(v_product_ids));
  SELECT * INTO v_existing FROM public.business_stocktakes
  WHERE business_id=p_business_id AND idempotency_key=btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_existing.request_payload IS DISTINCT FROM v_payload THEN
      RAISE EXCEPTION 'Stocktake idempotency key was used for another selection' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',v_existing.id,'status',v_existing.status,
      'line_count',(SELECT count(*) FROM public.business_stocktake_lines l WHERE l.business_id=p_business_id AND l.stocktake_id=v_existing.id),
      'replayed',true);
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_stocktakes s
    WHERE s.business_id=p_business_id AND s.status IN ('draft','reviewed','posted')) THEN
    RAISE EXCEPTION 'Close or cancel the active stocktake before starting another' USING ERRCODE='55000';
  END IF;
  IF (SELECT count(*) FROM public.business_products p WHERE p.business_id=p_business_id
      AND p.id=ANY(v_product_ids) AND p.is_active AND p.track_stock AND p.inventory_item_id IS NOT NULL)
      <>cardinality(v_product_ids) THEN
    RAISE EXCEPTION 'Every selected product must be active and stock-tracked in this business' USING ERRCODE='P0002';
  END IF;
  IF (SELECT count(DISTINCT p.inventory_item_id) FROM public.business_products p
      WHERE p.business_id=p_business_id AND p.id=ANY(v_product_ids))<>cardinality(v_product_ids) THEN
    RAISE EXCEPTION 'Select one commercial product per physical item in a stocktake'
      USING ERRCODE='22023';
  END IF;
  INSERT INTO public.business_stocktakes(business_id,idempotency_key,request_payload,created_by)
  VALUES(p_business_id,btrim(p_idempotency_key),v_payload,v_actor) RETURNING * INTO v_stocktake;
  INSERT INTO public.business_stocktake_lines(business_id,stocktake_id,product_id,inventory_item_id,opening_quantity)
  SELECT p_business_id,v_stocktake.id,p.id,p.inventory_item_id,coalesce(s.quantity_on_hand,0)
  FROM unnest(v_product_ids) x(id)
  JOIN public.business_products p ON p.business_id=p_business_id AND p.id=x.id
  LEFT JOIN public.business_stock_control s
    ON s.business_id=p.business_id AND s.inventory_item_id=p.inventory_item_id
  ORDER BY p.sku,p.id;
  GET DIAGNOSTICS v_count=ROW_COUNT;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id)
  VALUES(p_business_id,v_stocktake.id,'created','create:'||btrim(p_idempotency_key),
    jsonb_build_object('product_ids',to_jsonb(v_product_ids),'line_count',v_count),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(p_business_id,v_actor,'stocktake',v_stocktake.id,'stocktake_created',
    jsonb_build_object('line_count',v_count,'product_ids',to_jsonb(v_product_ids)));
  RETURN jsonb_build_object('stocktake_id',v_stocktake.id,'status',v_stocktake.status,'line_count',v_count,'replayed',false);
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_save_stocktake_count(
  p_business_id uuid, p_stocktake_id uuid, p_line_id uuid,
  p_counted_quantity numeric, p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := public.aamaz_require_stocktake_actor(p_business_id,'create',false);
  v_stocktake public.business_stocktakes%ROWTYPE;
  v_line public.business_stocktake_lines%ROWTYPE;
  v_existing_event public.business_stocktake_events%ROWTYPE;
  v_stock public.business_stock_control%ROWTYPE;
  v_request jsonb;
  v_key text := 'count:'||btrim(coalesce(p_idempotency_key,''));
  v_recorded_at timestamptz;
BEGIN
  IF p_stocktake_id IS NULL OR p_line_id IS NULL
     OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 110
     OR (p_counted_quantity IS NOT NULL AND (p_counted_quantity::text IN ('NaN','Infinity','-Infinity')
       OR p_counted_quantity<0 OR p_counted_quantity<>round(p_counted_quantity,3))) THEN
    RAISE EXCEPTION 'Invalid stocktake count request' USING ERRCODE='22023';
  END IF;
  v_request:=jsonb_build_object('counted_quantity',p_counted_quantity);
  SELECT * INTO v_existing_event FROM public.business_stocktake_events
  WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing_event.event_type<>'count_saved' OR v_existing_event.stocktake_id<>p_stocktake_id
       OR v_existing_event.line_id<>p_line_id OR v_existing_event.details->'request' IS DISTINCT FROM v_request THEN
      RAISE EXCEPTION 'Stocktake count idempotency key was used for another request' USING ERRCODE='22023';
    END IF;
    SELECT * INTO v_line FROM public.business_stocktake_lines
    WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_line_id;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'line_id',p_line_id,
      'counted_quantity',v_line.counted_quantity,'replayed',true);
  END IF;
  SELECT * INTO v_stocktake FROM public.business_stocktakes
  WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_stocktake.status NOT IN ('draft','reviewed') THEN
    RAISE EXCEPTION 'Stocktake is not open for count entry' USING ERRCODE='55000';
  END IF;
  SELECT * INTO v_line FROM public.business_stocktake_lines
  WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_line_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stocktake line not found' USING ERRCODE='P0002'; END IF;
  IF p_counted_quantity IS NULL THEN
    UPDATE public.business_stocktake_lines SET counted_quantity=NULL,baseline_quantity=NULL,
      baseline_revision=NULL,count_recorded_at=NULL,is_selected=false,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_line_id;
  ELSE
    INSERT INTO public.business_stock_control(business_id,product_id,inventory_item_id,quantity_on_hand)
    VALUES(p_business_id,v_line.product_id,v_line.inventory_item_id,0)
    ON CONFLICT(business_id,inventory_item_id) DO NOTHING;
    SELECT * INTO v_stock FROM public.business_stock_control
    WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id FOR UPDATE;
    v_recorded_at:=clock_timestamp();
    UPDATE public.business_stocktake_lines SET counted_quantity=p_counted_quantity,
      baseline_quantity=v_stock.quantity_on_hand,baseline_revision=v_stock.stock_revision,
      count_recorded_at=v_recorded_at,is_selected=false,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_line_id;
  END IF;
  UPDATE public.business_stocktake_lines SET is_selected=false,updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id<>p_line_id AND is_selected;
  UPDATE public.business_stocktakes SET status='draft',reviewed_by=NULL,reviewed_at=NULL,updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,line_id,event_type,idempotency_key,details,actor_user_id)
  VALUES(p_business_id,p_stocktake_id,p_line_id,'count_saved',v_key,
    jsonb_build_object('request',v_request,'counted_quantity',p_counted_quantity,
      'baseline_quantity',CASE WHEN p_counted_quantity IS NULL THEN NULL ELSE v_stock.quantity_on_hand END,
      'baseline_revision',CASE WHEN p_counted_quantity IS NULL THEN NULL ELSE v_stock.stock_revision END,
      'count_recorded_at',v_recorded_at),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_count_saved',
    jsonb_build_object('line_id',p_line_id,'product_id',v_line.product_id,
      'inventory_item_id',v_line.inventory_item_id,'counted_quantity',p_counted_quantity,
      'baseline_quantity',CASE WHEN p_counted_quantity IS NULL THEN NULL ELSE v_stock.quantity_on_hand END,
      'count_recorded_at',v_recorded_at));
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'line_id',p_line_id,
    'counted_quantity',p_counted_quantity,
    'baseline_quantity',CASE WHEN p_counted_quantity IS NULL THEN NULL ELSE v_stock.quantity_on_hand END,
    'replayed',false);
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_review_stocktake(
  p_business_id uuid, p_stocktake_id uuid, p_selected_line_ids uuid[], p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := public.aamaz_require_stocktake_actor(p_business_id,'approve',true);
  v_stocktake public.business_stocktakes%ROWTYPE;
  v_existing_event public.business_stocktake_events%ROWTYPE;
  v_line public.business_stocktake_lines%ROWTYPE;
  v_stock public.business_stock_control%ROWTYPE;
  v_line_ids uuid[];
  v_request jsonb;
  v_key text := 'review:'||btrim(coalesce(p_idempotency_key,''));
  v_selected jsonb := '[]'::jsonb;
BEGIN
  IF p_stocktake_id IS NULL OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 110
     OR p_selected_line_ids IS NULL OR cardinality(p_selected_line_ids) NOT BETWEEN 1 AND 500
     OR EXISTS(SELECT 1 FROM unnest(p_selected_line_ids) x(id) WHERE id IS NULL)
     OR cardinality(p_selected_line_ids)<>(SELECT count(DISTINCT id) FROM unnest(p_selected_line_ids) x(id)) THEN
    RAISE EXCEPTION 'Select unique counted variance lines to review' USING ERRCODE='22023';
  END IF;
  SELECT array_agg(id ORDER BY id) INTO v_line_ids FROM unnest(p_selected_line_ids) x(id);
  v_request:=jsonb_build_object('selected_line_ids',to_jsonb(v_line_ids));
  SELECT * INTO v_existing_event FROM public.business_stocktake_events
  WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing_event.event_type<>'reviewed' OR v_existing_event.stocktake_id<>p_stocktake_id
       OR v_existing_event.details->'request' IS DISTINCT FROM v_request THEN
      RAISE EXCEPTION 'Stocktake review idempotency key was used for another request' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','reviewed',
      'selected_count',cardinality(v_line_ids),'replayed',true);
  END IF;
  SELECT * INTO v_stocktake FROM public.business_stocktakes
  WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_stocktake.status NOT IN ('draft','reviewed') THEN
    RAISE EXCEPTION 'Stocktake is not open for review' USING ERRCODE='55000';
  END IF;
  FOR v_line IN SELECT * FROM public.business_stocktake_lines
    WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=ANY(v_line_ids)
    ORDER BY inventory_item_id FOR UPDATE
  LOOP
    IF v_line.counted_quantity IS NULL OR v_line.baseline_quantity IS NULL OR v_line.baseline_revision IS NULL
       OR v_line.counted_quantity=v_line.baseline_quantity THEN
      RAISE EXCEPTION 'Selected stocktake lines must be counted and have a nonzero variance' USING ERRCODE='22023';
    END IF;
    SELECT * INTO v_stock FROM public.business_stock_control
    WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id FOR UPDATE;
    IF NOT FOUND OR v_stock.stock_revision<>v_line.baseline_revision THEN
      RAISE EXCEPTION 'Stock moved after count; recount the affected line before review' USING ERRCODE='40001';
    END IF;
    v_selected:=v_selected||jsonb_build_array(jsonb_build_object('line_id',v_line.id,
      'product_id',v_line.product_id,'inventory_item_id',v_line.inventory_item_id,
      'counted_quantity',v_line.counted_quantity,'baseline_quantity',v_line.baseline_quantity,
      'variance',v_line.counted_quantity-v_line.baseline_quantity,'baseline_revision',v_line.baseline_revision));
  END LOOP;
  IF jsonb_array_length(v_selected)<>cardinality(v_line_ids) THEN
    RAISE EXCEPTION 'Selected stocktake line was not found in this business session' USING ERRCODE='P0002';
  END IF;
  UPDATE public.business_stocktake_lines SET is_selected=(id=ANY(v_line_ids)),updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id;
  UPDATE public.business_stocktakes SET status='reviewed',reviewed_by=v_actor,
    reviewed_at=statement_timestamp(),updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id)
  VALUES(p_business_id,p_stocktake_id,'reviewed',v_key,
    jsonb_build_object('request',v_request,'selected_lines',v_selected),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_reviewed',
    jsonb_build_object('selected_lines',v_selected));
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','reviewed',
    'selected_count',cardinality(v_line_ids),'replayed',false);
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_post_stocktake(
  p_business_id uuid, p_stocktake_id uuid, p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := public.aamaz_require_stocktake_actor(p_business_id,'approve',true);
  v_stocktake public.business_stocktakes%ROWTYPE;
  v_existing_event public.business_stocktake_events%ROWTYPE;
  v_line public.business_stocktake_lines%ROWTYPE;
  v_stock public.business_stock_control%ROWTYPE;
  v_delta numeric(18,3);
  v_after numeric(18,3);
  v_movement_id uuid;
  v_movement_ids uuid[]:=ARRAY[]::uuid[];
  v_count integer:=0;
  v_key text:='post:'||btrim(coalesce(p_idempotency_key,''));
BEGIN
  IF p_stocktake_id IS NULL OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 110 THEN
    RAISE EXCEPTION 'Invalid stocktake posting request' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_existing_event FROM public.business_stocktake_events
  WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing_event.event_type<>'posted' OR v_existing_event.stocktake_id<>p_stocktake_id THEN
      RAISE EXCEPTION 'Stocktake posting idempotency key was used for another request' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','posted',
      'posted_lines',coalesce(jsonb_array_length(v_existing_event.details->'movement_ids'),0),'replayed',true);
  END IF;
  SELECT * INTO v_stocktake FROM public.business_stocktakes
  WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_stocktake.status<>'reviewed' THEN
    RAISE EXCEPTION 'Only a reviewed stocktake can be posted' USING ERRCODE='55000';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.business_inventory_settings s
    WHERE s.business_id=p_business_id AND s.posting_enabled) THEN
    RAISE EXCEPTION 'Inventory posting is disabled' USING ERRCODE='55000';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.business_stocktake_lines l
    WHERE l.business_id=p_business_id AND l.stocktake_id=p_stocktake_id AND l.is_selected) THEN
    RAISE EXCEPTION 'Stocktake has no selected variance lines' USING ERRCODE='22023';
  END IF;
  FOR v_line IN SELECT * FROM public.business_stocktake_lines
    WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND is_selected
    ORDER BY inventory_item_id FOR UPDATE
  LOOP
    INSERT INTO public.business_stock_control(business_id,product_id,inventory_item_id,quantity_on_hand)
    VALUES(p_business_id,v_line.product_id,v_line.inventory_item_id,0)
    ON CONFLICT(business_id,inventory_item_id) DO NOTHING;
    SELECT * INTO v_stock FROM public.business_stock_control
    WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id FOR UPDATE;
    IF v_stock.stock_revision<>v_line.baseline_revision THEN
      RAISE EXCEPTION 'Stock moved after review; recount and obtain Admin approval again' USING ERRCODE='40001';
    END IF;
    v_delta:=v_line.counted_quantity-v_line.baseline_quantity;
    IF v_delta=0 THEN RAISE EXCEPTION 'Selected stocktake line has no variance' USING ERRCODE='22023'; END IF;
    v_after:=v_stock.quantity_on_hand+v_delta;
    IF v_after<0 THEN RAISE EXCEPTION 'Stocktake variance would create negative on-hand stock' USING ERRCODE='23514'; END IF;
    UPDATE public.business_stock_control SET quantity_on_hand=v_after,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id;
    INSERT INTO public.business_stock_movements(
      business_id,product_id,inventory_item_id,movement_type,quantity_delta,quantity_before,quantity_after,
      reason,idempotency_key,actor_user_id,source_type,source_stocktake_id,source_stocktake_line_id
    ) VALUES(p_business_id,v_line.product_id,v_line.inventory_item_id,
      CASE WHEN v_delta>0 THEN 'stocktake_increase' ELSE 'stocktake_decrease' END,
      v_delta,v_stock.quantity_on_hand,v_after,'Approved stocktake '||left(p_stocktake_id::text,8),
      'stocktake:'||p_stocktake_id::text||':'||v_line.id::text,v_actor,
      'stocktake',p_stocktake_id,v_line.id) RETURNING id INTO v_movement_id;
    v_movement_ids:=array_append(v_movement_ids,v_movement_id);
    v_count:=v_count+1;
    INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'stock_movement',v_movement_id,'stocktake_adjusted',
      jsonb_build_object('stocktake_id',p_stocktake_id,'line_id',v_line.id,
        'product_id',v_line.product_id,'inventory_item_id',v_line.inventory_item_id,
        'quantity_delta',v_delta,'quantity_before',v_stock.quantity_on_hand,
        'quantity_after',v_after,'baseline_revision',v_line.baseline_revision));
  END LOOP;
  UPDATE public.business_stocktakes SET status='posted',posted_by=v_actor,
    posted_at=statement_timestamp(),updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id)
  VALUES(p_business_id,p_stocktake_id,'posted',v_key,
    jsonb_build_object('movement_ids',to_jsonb(v_movement_ids),'posted_lines',v_count),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_posted',
    jsonb_build_object('posted_lines',v_count,'movement_ids',to_jsonb(v_movement_ids)));
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','posted','posted_lines',v_count,'replayed',false);
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_create_stocktake(uuid,uuid[],text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_stocktake(uuid,uuid[],text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_save_stocktake_count(uuid,uuid,uuid,numeric,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_save_stocktake_count(uuid,uuid,uuid,numeric,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_review_stocktake(uuid,uuid,uuid[],text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_review_stocktake(uuid,uuid,uuid[],text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_post_stocktake(uuid,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_post_stocktake(uuid,uuid,text) TO authenticated;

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
  FOR v_item IN SELECT x.product_id,x.quantity::numeric(18,3) quantity
    FROM jsonb_to_recordset(p_items) x(product_id uuid,quantity numeric) ORDER BY x.product_id
  LOOP
    SELECT * INTO v_product FROM public.business_products p
    WHERE p.business_id=p_business_id AND p.id=v_item.product_id AND p.is_active
      AND p.track_stock AND p.inventory_item_id IS NOT NULL AND p.base_unit IS NOT NULL FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Active tracked product with a base unit not found' USING ERRCODE='P0002'; END IF;
    INSERT INTO public.business_stock_control(business_id,product_id,inventory_item_id,quantity_on_hand)
    VALUES(p_business_id,v_product.id,v_product.inventory_item_id,0)
    ON CONFLICT(business_id,inventory_item_id) DO NOTHING;
    SELECT quantity_on_hand INTO v_on_hand FROM public.business_stock_control
    WHERE business_id=p_business_id AND inventory_item_id=v_product.inventory_item_id FOR UPDATE;
    SELECT COALESCE(sum(l.reserved_quantity-l.fulfilled_quantity-l.released_quantity),0)
    INTO v_reserved FROM public.business_sales_order_lines l
    WHERE l.business_id=p_business_id AND l.inventory_item_id=v_product.inventory_item_id;
    v_reserved:=v_reserved+COALESCE((
      SELECT sum(a.reserved_quantity-a.sold_quantity-a.released_quantity)
      FROM public.business_market_event_allocations a
      JOIN public.business_market_events e ON e.business_id=a.business_id AND e.id=a.event_id
      WHERE a.business_id=p_business_id AND a.inventory_item_id=v_product.inventory_item_id AND e.status='open'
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

CREATE OR REPLACE FUNCTION public.aamaz_review_market_sale(
  p_business_id uuid, p_sale_id uuid, p_decision text, p_reason text, p_idempotency_key text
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
  SELECT m.role INTO v_role FROM public.business_memberships m
  JOIN public.businesses b ON b.id=m.business_id
  WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active AND b.is_active;
  IF v_actor IS NULL OR v_role NOT IN ('owner','admin')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'sales_markets')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products') THEN
    RAISE EXCEPTION 'Owner or Admin sale approval access required' USING ERRCODE='42501';
  END IF;
  IF NOT public.aamaz_market_posting_is_enabled(p_business_id) THEN
    RAISE EXCEPTION 'Market posting is disabled' USING ERRCODE='55000';
  END IF;
  IF p_decision NOT IN ('approve','reject') OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 120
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
      WHERE business_id=p_business_id AND sale_id=p_sale_id ORDER BY inventory_item_id,product_id FOR UPDATE
    LOOP
      SELECT * INTO v_allocation FROM public.business_market_event_allocations
      WHERE business_id=p_business_id AND event_id=v_sale.event_id AND product_id=v_line.product_id FOR UPDATE;
      SELECT COALESCE(sum(l.quantity),0) INTO v_other_committed
      FROM public.business_market_sale_lines l JOIN public.business_market_sales s
        ON s.business_id=l.business_id AND s.id=l.sale_id
      WHERE l.business_id=p_business_id AND l.event_id=v_sale.event_id AND l.product_id=v_line.product_id
        AND s.status='pending' AND s.id<>p_sale_id;
      IF v_allocation.id IS NULL OR v_line.quantity>v_allocation.reserved_quantity-v_allocation.sold_quantity
          -v_allocation.released_quantity-v_other_committed THEN
        RAISE EXCEPTION 'Approved sale exceeds remaining event allocation' USING ERRCODE='23514';
      END IF;
      SELECT quantity_on_hand INTO v_on_hand FROM public.business_stock_control
      WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id FOR UPDATE;
      IF v_on_hand IS NULL OR v_on_hand<v_line.quantity THEN
        RAISE EXCEPTION 'Insufficient on-hand physical-item stock for sale approval' USING ERRCODE='23514';
      END IF;
      UPDATE public.business_market_event_allocations
      SET sold_quantity=sold_quantity+v_line.quantity,updated_at=statement_timestamp()
      WHERE business_id=p_business_id AND event_id=v_sale.event_id AND product_id=v_line.product_id;
      v_after:=v_on_hand-v_line.quantity;
      UPDATE public.business_stock_control SET quantity_on_hand=v_after,updated_at=statement_timestamp()
      WHERE business_id=p_business_id AND inventory_item_id=v_line.inventory_item_id;
      INSERT INTO public.business_stock_movements(
        business_id,product_id,inventory_item_id,movement_type,quantity_delta,quantity_before,quantity_after,
        reason,idempotency_key,actor_user_id,source_type,source_market_event_id,source_market_sale_id,source_market_sale_line_id
      ) VALUES(p_business_id,v_line.product_id,v_line.inventory_item_id,'market_sale',-v_line.quantity,
        v_on_hand,v_after,'Approved market sale','market-sale:'||v_line.id::text,v_actor,'market_sale',
        v_sale.event_id,v_sale.id,v_line.id) RETURNING id INTO v_movement_id;
      INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
      VALUES(p_business_id,v_actor,'stock_movement',v_movement_id,'market_sale_stock_deducted',
        jsonb_build_object('event_id',v_sale.event_id,'sale_id',v_sale.id,'sale_line_id',v_line.id,
          'product_id',v_line.product_id,'inventory_item_id',v_line.inventory_item_id,
          'quantity_delta',-v_line.quantity,'quantity_before',v_on_hand,'quantity_after',v_after));
    END LOOP;
  END IF;
  UPDATE public.business_market_sales SET status=CASE WHEN p_decision='approve' THEN 'approved' ELSE 'rejected' END,
    reviewed_by=v_actor,reviewed_at=statement_timestamp(),review_reason=nullif(btrim(p_reason),'')
  WHERE business_id=p_business_id AND id=p_sale_id;
  INSERT INTO public.business_market_event_log(business_id,event_id,sale_id,event_type,idempotency_key,details,actor_user_id)
  VALUES(p_business_id,v_sale.event_id,p_sale_id,v_event_type,btrim(p_idempotency_key),v_details,v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(p_business_id,v_actor,'market_sale',p_sale_id,'market_sale_'||p_decision,
    jsonb_build_object('event_id',v_sale.event_id,'created_by',v_sale.created_by,
      'reason',nullif(btrim(p_reason),''),'idempotency_key',btrim(p_idempotency_key)));
  RETURN jsonb_build_object('sale_id',p_sale_id,'status',CASE WHEN p_decision='approve' THEN 'approved' ELSE 'rejected' END,'replayed',false);
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_reserve_market_stock(uuid,uuid,jsonb,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_reserve_market_stock(uuid,uuid,jsonb,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_review_market_sale(uuid,uuid,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_review_market_sale(uuid,uuid,text,text,text) TO authenticated;

REVOKE ALL ON FUNCTION public.aamaz_link_business_product_inventory_item(uuid,uuid,uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_link_business_product_inventory_item(uuid,uuid,uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_record_inventory_adjustment(uuid,uuid,numeric,text,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_record_inventory_adjustment(uuid,uuid,numeric,text,text,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_inventory_item_event_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_inventory_item_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_sync_product_inventory_identity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_product_inventory_identity() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_fill_inventory_item_snapshot() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_fill_stock_control_inventory_item() FROM PUBLIC, anon, authenticated;

COMMIT;
