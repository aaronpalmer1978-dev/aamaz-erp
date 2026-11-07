-- P1c: preserve the configured inventory unit across every stock quantity.
-- Legacy rows remain nullable so unknown historical units are never guessed.
-- New stock, order and count records require a configured product base unit.
BEGIN;

ALTER TABLE public.business_stock_control
  ADD COLUMN stock_unit text;
ALTER TABLE public.business_stock_movements
  ADD COLUMN stock_unit text;
ALTER TABLE public.business_sales_order_lines
  ADD COLUMN quantity_unit text;
ALTER TABLE public.business_stock_reservation_events
  ADD COLUMN quantity_unit text;
ALTER TABLE public.business_stocktake_lines
  ADD COLUMN stock_unit text;

CREATE FUNCTION public.aamaz_reject_product_base_unit_after_stock_history()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.base_unit IS NOT DISTINCT FROM OLD.base_unit THEN
    RETURN NEW;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.business_stock_control s
    WHERE s.business_id = NEW.business_id AND s.product_id = NEW.id
  ) OR EXISTS (
    SELECT 1 FROM public.business_stock_movements m
    WHERE m.business_id = NEW.business_id AND m.product_id = NEW.id
  ) OR EXISTS (
    SELECT 1 FROM public.business_sales_order_lines l
    WHERE l.business_id = NEW.business_id AND l.product_id = NEW.id
  ) OR EXISTS (
    SELECT 1 FROM public.business_stocktake_lines l
    WHERE l.business_id = NEW.business_id AND l.product_id = NEW.id
  ) THEN
    RAISE EXCEPTION 'Product base unit cannot change after stock, order or count history exists; use a controlled migration'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_products_base_unit_stock_history
BEFORE UPDATE OF base_unit ON public.business_products
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_product_base_unit_after_stock_history();

CREATE FUNCTION public.aamaz_set_stock_control_unit()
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
  FOR UPDATE;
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

CREATE TRIGGER trg_business_stock_control_unit
BEFORE INSERT OR UPDATE ON public.business_stock_control
FOR EACH ROW EXECUTE FUNCTION public.aamaz_set_stock_control_unit();

CREATE FUNCTION public.aamaz_set_stock_movement_unit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_unit text;
  v_stock_unit text;
BEGIN
  SELECT p.base_unit INTO v_unit
  FROM public.business_products p
  WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id;
  IF NOT FOUND OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Configure the product inventory base unit before recording a stock movement'
      USING ERRCODE = '23514';
  END IF;

  SELECT s.stock_unit INTO v_stock_unit
  FROM public.business_stock_control s
  WHERE s.business_id = NEW.business_id AND s.product_id = NEW.product_id;
  IF NOT FOUND OR v_stock_unit IS DISTINCT FROM v_unit THEN
    RAISE EXCEPTION 'Stock movement requires a matching Stock Control unit'
      USING ERRCODE = '23514';
  END IF;
  IF NEW.stock_unit IS NOT NULL AND NEW.stock_unit IS DISTINCT FROM v_unit THEN
    RAISE EXCEPTION 'Stock movement unit must match the product inventory base unit'
      USING ERRCODE = '23514';
  END IF;
  NEW.stock_unit := v_unit;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_stock_movements_unit
BEFORE INSERT ON public.business_stock_movements
FOR EACH ROW EXECUTE FUNCTION public.aamaz_set_stock_movement_unit();

CREATE FUNCTION public.aamaz_set_sales_order_line_unit()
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
  FOR UPDATE;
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

CREATE TRIGGER trg_business_sales_order_lines_unit
BEFORE INSERT OR UPDATE ON public.business_sales_order_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_set_sales_order_line_unit();

CREATE FUNCTION public.aamaz_set_stock_reservation_event_unit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_unit text;
BEGIN
  SELECT l.quantity_unit INTO v_unit
  FROM public.business_sales_order_lines l
  WHERE l.business_id = NEW.business_id
    AND l.order_id = NEW.order_id
    AND l.id = NEW.order_line_id
    AND l.product_id = NEW.product_id;
  IF NOT FOUND OR v_unit IS NULL THEN
    RAISE EXCEPTION 'Reservation event requires a sales order line with a configured unit'
      USING ERRCODE = '23514';
  END IF;
  IF NEW.quantity_unit IS NOT NULL AND NEW.quantity_unit IS DISTINCT FROM v_unit THEN
    RAISE EXCEPTION 'Reservation event unit must match its sales order line'
      USING ERRCODE = '23514';
  END IF;
  NEW.quantity_unit := v_unit;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_stock_reservation_events_unit
BEFORE INSERT ON public.business_stock_reservation_events
FOR EACH ROW EXECUTE FUNCTION public.aamaz_set_stock_reservation_event_unit();

CREATE FUNCTION public.aamaz_set_stocktake_line_unit()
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
  FOR UPDATE;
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

CREATE TRIGGER trg_business_stocktake_lines_unit
BEFORE INSERT OR UPDATE ON public.business_stocktake_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_set_stocktake_line_unit();

CREATE FUNCTION public.aamaz_add_stock_unit_to_audit_details()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_unit text;
BEGIN
  IF NEW.entity_type = 'stock_movement' THEN
    SELECT m.stock_unit INTO v_unit
    FROM public.business_stock_movements m
    WHERE m.id = NEW.entity_id AND m.business_id = NEW.business_id;
    IF FOUND AND v_unit IS NOT NULL THEN
      NEW.details := coalesce(NEW.details, '{}'::jsonb)
        || jsonb_build_object('stock_unit', v_unit);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_audit_stock_unit
BEFORE INSERT ON public.business_audit_events
FOR EACH ROW EXECUTE FUNCTION public.aamaz_add_stock_unit_to_audit_details();

REVOKE ALL ON FUNCTION public.aamaz_reject_product_base_unit_after_stock_history() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_set_stock_control_unit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_set_stock_movement_unit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_set_sales_order_line_unit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_set_stock_reservation_event_unit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_set_stocktake_line_unit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_add_stock_unit_to_audit_details() FROM PUBLIC, anon, authenticated;

COMMENT ON COLUMN public.business_stock_control.stock_unit IS
  'Inventory unit snapshot copied from product base_unit. NULL means legacy stock unit is unknown.';
COMMENT ON COLUMN public.business_stock_movements.stock_unit IS
  'Immutable inventory unit snapshot for the movement. NULL means legacy movement unit is unknown.';
COMMENT ON COLUMN public.business_sales_order_lines.quantity_unit IS
  'Inventory unit snapshot for order quantities. NULL means legacy order unit is unknown.';
COMMENT ON COLUMN public.business_stock_reservation_events.quantity_unit IS
  'Unit snapshot copied from the linked sales order line.';
COMMENT ON COLUMN public.business_stocktake_lines.stock_unit IS
  'Inventory unit snapshot for physical count quantities. NULL means legacy count unit is unknown.';

COMMIT;
