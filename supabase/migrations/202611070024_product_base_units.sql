-- P1b: explicit product inventory units for purchasing and production planning.
-- This adds unit metadata and validation only; it does not create stock or money.
BEGIN;

ALTER TABLE public.business_products
  ADD COLUMN base_unit text,
  ADD CONSTRAINT business_products_base_unit_format CHECK (
    base_unit IS NULL OR (
      base_unit = lower(btrim(base_unit))
      AND base_unit ~ '^[a-z0-9][a-z0-9._/-]{0,23}$'
      AND length(base_unit) BETWEEN 1 AND 24
    )
  );

GRANT INSERT (base_unit), UPDATE (base_unit)
  ON public.business_products TO authenticated;

CREATE FUNCTION public.aamaz_validate_business_product_base_unit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.base_unit IS NOT DISTINCT FROM OLD.base_unit THEN
    RETURN NEW;
  END IF;

  IF OLD.base_unit IS NOT NULL AND (
    EXISTS (
      SELECT 1 FROM public.business_supplier_products sp
      WHERE sp.business_id = NEW.business_id AND sp.product_id = NEW.id
    )
    OR EXISTS (
      SELECT 1 FROM public.business_product_recipe_lines rl
      WHERE rl.business_id = NEW.business_id AND rl.child_product_id = NEW.id
    )
    OR EXISTS (
      SELECT 1 FROM public.business_product_recipe_versions rv
      WHERE rv.business_id = NEW.business_id AND rv.parent_product_id = NEW.id
    )
    OR EXISTS (
      SELECT 1 FROM public.business_production_plan_drafts pd
      WHERE pd.business_id = NEW.business_id AND pd.product_id = NEW.id
    )
  ) THEN
    RAISE EXCEPTION 'Product base unit cannot change after it is referenced; use a controlled migration'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.base_unit IS NULL AND (
    EXISTS (
      SELECT 1 FROM public.business_supplier_products sp
      WHERE sp.business_id = NEW.business_id AND sp.product_id = NEW.id
    )
    OR EXISTS (
      SELECT 1 FROM public.business_product_recipe_lines rl
      WHERE rl.business_id = NEW.business_id AND rl.child_product_id = NEW.id
    )
    OR EXISTS (
      SELECT 1 FROM public.business_product_recipe_versions rv
      WHERE rv.business_id = NEW.business_id AND rv.parent_product_id = NEW.id
    )
    OR EXISTS (
      SELECT 1 FROM public.business_production_plan_drafts pd
      WHERE pd.business_id = NEW.business_id AND pd.product_id = NEW.id
    )
  ) THEN
    RAISE EXCEPTION 'Product base unit cannot be cleared while supplier or recipe references exist'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.base_unit IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.business_supplier_products sp
    WHERE sp.business_id = NEW.business_id
      AND sp.product_id = NEW.id
      AND sp.inventory_unit IS DISTINCT FROM NEW.base_unit
  ) THEN
    RAISE EXCEPTION 'Product base unit must match every supplier inventory unit'
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.business_production_plan_drafts pd
    WHERE pd.business_id = NEW.business_id AND pd.product_id = NEW.id
  ) THEN
    RAISE EXCEPTION 'Product base unit cannot change after a production plan exists'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_products_base_unit_validate
BEFORE UPDATE OF base_unit ON public.business_products
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_business_product_base_unit();

CREATE FUNCTION public.aamaz_validate_supplier_product_base_unit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_product_base_unit text;
BEGIN
  SELECT p.base_unit INTO v_product_base_unit
  FROM public.business_products p
  WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supplier product reference must belong to the same business'
      USING ERRCODE = '23503';
  END IF;
  IF v_product_base_unit IS NOT NULL
     AND NEW.inventory_unit IS DISTINCT FROM v_product_base_unit THEN
    RAISE EXCEPTION 'Supplier inventory unit must match the product base unit'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_supplier_products_base_unit_validate
BEFORE INSERT OR UPDATE ON public.business_supplier_products
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_supplier_product_base_unit();

CREATE FUNCTION public.aamaz_validate_product_recipe_line_base_unit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_product_base_unit text;
BEGIN
  SELECT p.base_unit INTO v_product_base_unit
  FROM public.business_products p
  WHERE p.business_id = NEW.business_id AND p.id = NEW.child_product_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recipe item must belong to the same business'
      USING ERRCODE = '23503';
  END IF;
  IF v_product_base_unit IS NOT NULL
     AND coalesce(NEW.base_unit, NEW.quantity_unit) IS DISTINCT FROM v_product_base_unit THEN
    RAISE EXCEPTION 'Recipe line unit or conversion target must match the product base unit'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_product_recipe_lines_base_unit_validate
BEFORE INSERT ON public.business_product_recipe_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_product_recipe_line_base_unit();

CREATE FUNCTION public.aamaz_validate_production_plan_units()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_root_base_unit text;
BEGIN
  SELECT p.base_unit INTO v_root_base_unit
  FROM public.business_products p
  WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id;
  IF NOT FOUND OR v_root_base_unit IS NULL THEN
    RAISE EXCEPTION 'Set the product inventory base unit before creating a production plan'
      USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.business_product_recipe_lines rl
    JOIN public.business_products p
      ON p.business_id = rl.business_id AND p.id = rl.child_product_id
    WHERE rl.business_id = NEW.business_id
      AND rl.recipe_version_id = NEW.recipe_version_id
      AND (
        p.base_unit IS NULL
        OR coalesce(rl.base_unit, rl.quantity_unit) IS DISTINCT FROM p.base_unit
      )
  ) THEN
    RAISE EXCEPTION 'Set matching inventory base units for every recipe item before planning'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_production_plan_drafts_units
BEFORE INSERT ON public.business_production_plan_drafts
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_production_plan_units();

REVOKE ALL ON FUNCTION public.aamaz_validate_business_product_base_unit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_validate_supplier_product_base_unit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_validate_product_recipe_line_base_unit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_validate_production_plan_units() FROM PUBLIC, anon, authenticated;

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
      'base_unit', OLD.base_unit, 'is_active', OLD.is_active
    );
  END IF;
  v_after := jsonb_build_object(
    'sku', NEW.sku, 'legacy_sku', NEW.legacy_sku, 'product_name', NEW.product_name,
    'description', NEW.description, 'category', NEW.category, 'sub_category', NEW.sub_category,
    'base_unit', NEW.base_unit, 'is_active', NEW.is_active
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

COMMENT ON COLUMN public.business_products.base_unit IS
  'Owner-entered product quantity unit. Optional master data; changing a referenced unit requires a controlled migration.';
COMMENT ON FUNCTION public.aamaz_validate_production_plan_units() IS
  'Requires an explicit product base unit and matching recipe item units before saving a non-posting plan.';

COMMIT;
