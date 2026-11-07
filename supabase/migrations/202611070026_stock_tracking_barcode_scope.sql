-- P2d: explicitly classify products whose quantities belong in inventory.
-- Existing rows default to non-stock until an owner reviews and marks them.
-- This metadata does not enable any stock or financial posting gate.
BEGIN;

ALTER TABLE public.business_products
  ADD COLUMN track_stock boolean NOT NULL DEFAULT false,
  ADD CONSTRAINT business_products_tracked_require_unit CHECK (
    NOT track_stock OR base_unit IS NOT NULL
  );

CREATE INDEX idx_business_products_tracked_active_sku
  ON public.business_products(business_id, sku)
  WHERE is_active AND track_stock;

GRANT INSERT (track_stock), UPDATE (track_stock)
  ON public.business_products TO authenticated;

CREATE FUNCTION public.aamaz_validate_product_stock_tracking()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.track_stock AND NEW.base_unit IS NULL THEN
    RAISE EXCEPTION 'Set the inventory base unit before tracking stock for this product'
      USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.track_stock AND NOT NEW.track_stock AND (
    EXISTS (
      SELECT 1 FROM public.business_stock_control s
      WHERE s.business_id = OLD.business_id AND s.product_id = OLD.id
    )
    OR EXISTS (
      SELECT 1 FROM public.business_stock_movements m
      WHERE m.business_id = OLD.business_id AND m.product_id = OLD.id
    )
    OR EXISTS (
      SELECT 1 FROM public.business_sales_order_lines l
      WHERE l.business_id = OLD.business_id AND l.product_id = OLD.id
    )
    OR EXISTS (
      SELECT 1 FROM public.business_stocktake_lines l
      WHERE l.business_id = OLD.business_id AND l.product_id = OLD.id
    )
  ) THEN
    RAISE EXCEPTION 'Stock tracking cannot be disabled after stock, order or count history exists'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_products_stock_tracking
BEFORE INSERT OR UPDATE OF track_stock, base_unit ON public.business_products
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_product_stock_tracking();

CREATE FUNCTION public.aamaz_require_tracked_stock_product()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_track_stock boolean;
BEGIN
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

CREATE TRIGGER trg_business_stock_control_tracked
BEFORE INSERT OR UPDATE ON public.business_stock_control
FOR EACH ROW EXECUTE FUNCTION public.aamaz_require_tracked_stock_product();

CREATE TRIGGER trg_business_stock_movements_tracked
BEFORE INSERT ON public.business_stock_movements
FOR EACH ROW EXECUTE FUNCTION public.aamaz_require_tracked_stock_product();

CREATE TRIGGER trg_business_sales_order_lines_tracked
BEFORE INSERT OR UPDATE ON public.business_sales_order_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_require_tracked_stock_product();

CREATE TRIGGER trg_business_stocktake_lines_tracked
BEFORE INSERT OR UPDATE ON public.business_stocktake_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_require_tracked_stock_product();

REVOKE ALL ON FUNCTION public.aamaz_validate_product_stock_tracking() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_require_tracked_stock_product() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.aamaz_audit_business_product()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_action text;
  v_before jsonb;
  v_after jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'product_created';
    v_before := NULL;
  ELSE
    v_action := CASE
      WHEN OLD.is_active AND NOT NEW.is_active THEN 'product_archived'
      WHEN NOT OLD.is_active AND NEW.is_active THEN 'product_reactivated'
      ELSE 'product_updated'
    END;
    v_before := jsonb_build_object(
      'sku', OLD.sku, 'legacy_sku', OLD.legacy_sku, 'product_name', OLD.product_name,
      'description', OLD.description, 'category', OLD.category, 'sub_category', OLD.sub_category,
      'base_unit', OLD.base_unit, 'track_stock', OLD.track_stock, 'is_active', OLD.is_active
    );
  END IF;
  v_after := jsonb_build_object(
    'sku', NEW.sku, 'legacy_sku', NEW.legacy_sku, 'product_name', NEW.product_name,
    'description', NEW.description, 'category', NEW.category, 'sub_category', NEW.sub_category,
    'base_unit', NEW.base_unit, 'track_stock', NEW.track_stock, 'is_active', NEW.is_active
  );
  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    NEW.business_id, (SELECT auth.uid()), 'product', NEW.id, v_action,
    jsonb_build_object('before', v_before, 'after', v_after)
  );
  RETURN NEW;
END;
$$;

COMMENT ON COLUMN public.business_products.track_stock IS
  'Owner-confirmed inventory classification. Existing rows default false; stock quantities and stock lifecycle records require true.';
COMMENT ON FUNCTION public.aamaz_require_tracked_stock_product() IS
  'Prevents balances, movements, reservation-backed sales order lines and stocktake counts for products not explicitly classified as stock.';

COMMIT;
