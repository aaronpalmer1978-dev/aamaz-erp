-- AAMAZ ERP P3c: owner-managed supplier item references and explicit pack units.
-- This catalogue stores no price, tax, purchase order, receipt, stock or ledger data.
BEGIN;

-- Composite references document and enforce that both parents belong to the
-- same tenant as the supplier-product row.
CREATE UNIQUE INDEX idx_business_suppliers_business_id_id
  ON public.business_suppliers(business_id, id);

CREATE TABLE public.business_supplier_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  supplier_id uuid NOT NULL,
  product_id uuid NOT NULL,
  supplier_item_code text CHECK (
    supplier_item_code IS NULL OR
    (supplier_item_code = btrim(supplier_item_code) AND length(supplier_item_code) BETWEEN 1 AND 80)
  ),
  supplier_product_name text CHECK (
    supplier_product_name IS NULL OR
    (supplier_product_name = btrim(supplier_product_name) AND length(supplier_product_name) BETWEEN 1 AND 160)
  ),
  purchase_unit text NOT NULL CHECK (
    purchase_unit = lower(btrim(purchase_unit)) AND purchase_unit ~ '^[a-z0-9][a-z0-9._/-]{0,23}$'
  ),
  inventory_unit text NOT NULL CHECK (
    inventory_unit = lower(btrim(inventory_unit)) AND inventory_unit ~ '^[a-z0-9][a-z0-9._/-]{0,23}$'
  ),
  units_per_purchase_unit numeric(18,9) NOT NULL CHECK (units_per_purchase_unit > 0),
  notes text CHECK (notes IS NULL OR (notes = btrim(notes) AND length(notes) <= 1000)),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, supplier_id)
    REFERENCES public.business_suppliers(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, product_id)
    REFERENCES public.business_products(business_id, id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX idx_business_supplier_products_supplier_code
  ON public.business_supplier_products(business_id, supplier_id, lower(supplier_item_code))
  WHERE supplier_item_code IS NOT NULL;
CREATE UNIQUE INDEX idx_business_supplier_products_identity
  ON public.business_supplier_products(
    business_id, supplier_id, product_id, lower(purchase_unit), coalesce(lower(supplier_item_code), '')
  );
CREATE INDEX idx_business_supplier_products_product
  ON public.business_supplier_products(business_id, product_id, is_active);

CREATE FUNCTION public.aamaz_validate_business_supplier_product()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_supplier_active boolean;
  v_product_active boolean;
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.id IS DISTINCT FROM OLD.id
    OR NEW.business_id IS DISTINCT FROM OLD.business_id
    OR NEW.supplier_id IS DISTINCT FROM OLD.supplier_id
    OR NEW.product_id IS DISTINCT FROM OLD.product_id
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Supplier product identity is immutable; create a new reference'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.is_active THEN
    SELECT s.is_active INTO v_supplier_active
    FROM public.business_suppliers AS s
    WHERE s.business_id = NEW.business_id AND s.id = NEW.supplier_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Supplier product reference must belong to the same business'
        USING ERRCODE = '23503';
    END IF;
    SELECT p.is_active INTO v_product_active
    FROM public.business_products AS p
    WHERE p.business_id = NEW.business_id AND p.id = NEW.product_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Supplier product reference must belong to the same business'
        USING ERRCODE = '23503';
    END IF;
    IF v_supplier_active IS DISTINCT FROM true OR v_product_active IS DISTINCT FROM true THEN
      RAISE EXCEPTION 'Active supplier product references require active supplier and product'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.business_supplier_products AS other
    WHERE other.business_id = NEW.business_id
      AND other.product_id = NEW.product_id
      AND other.id IS DISTINCT FROM NEW.id
      AND other.inventory_unit <> NEW.inventory_unit
  ) THEN
    RAISE EXCEPTION 'A product must use one consistent inventory unit across supplier references'
      USING ERRCODE = '23514';
  END IF;

  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_supplier_products_validate
BEFORE INSERT OR UPDATE ON public.business_supplier_products
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_business_supplier_product();

CREATE FUNCTION public.aamaz_audit_business_supplier_product()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_action text;
  v_before jsonb;
  v_after jsonb;
  v_changed text[] := ARRAY[]::text[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'supplier_product_created';
    v_before := NULL;
    v_changed := ARRAY[
      'supplier_id', 'product_id', 'supplier_item_code', 'supplier_product_name',
      'purchase_unit', 'inventory_unit', 'units_per_purchase_unit', 'notes', 'is_active'
    ];
  ELSE
    IF NEW.supplier_item_code IS DISTINCT FROM OLD.supplier_item_code THEN v_changed := array_append(v_changed, 'supplier_item_code'); END IF;
    IF NEW.supplier_product_name IS DISTINCT FROM OLD.supplier_product_name THEN v_changed := array_append(v_changed, 'supplier_product_name'); END IF;
    IF NEW.purchase_unit IS DISTINCT FROM OLD.purchase_unit THEN v_changed := array_append(v_changed, 'purchase_unit'); END IF;
    IF NEW.inventory_unit IS DISTINCT FROM OLD.inventory_unit THEN v_changed := array_append(v_changed, 'inventory_unit'); END IF;
    IF NEW.units_per_purchase_unit IS DISTINCT FROM OLD.units_per_purchase_unit THEN v_changed := array_append(v_changed, 'units_per_purchase_unit'); END IF;
    IF NEW.notes IS DISTINCT FROM OLD.notes THEN v_changed := array_append(v_changed, 'notes'); END IF;
    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN v_changed := array_append(v_changed, 'is_active'); END IF;
    v_action := CASE
      WHEN OLD.is_active AND NOT NEW.is_active THEN 'supplier_product_deactivated'
      WHEN NOT OLD.is_active AND NEW.is_active THEN 'supplier_product_reactivated'
      ELSE 'supplier_product_updated'
    END;
    v_before := jsonb_build_object(
      'supplier_item_code', OLD.supplier_item_code,
      'supplier_product_name', OLD.supplier_product_name,
      'purchase_unit', OLD.purchase_unit,
      'inventory_unit', OLD.inventory_unit,
      'units_per_purchase_unit', OLD.units_per_purchase_unit::text,
      'notes', OLD.notes,
      'is_active', OLD.is_active
    );
  END IF;
  v_after := jsonb_build_object(
    'supplier_item_code', NEW.supplier_item_code,
    'supplier_product_name', NEW.supplier_product_name,
    'purchase_unit', NEW.purchase_unit,
    'inventory_unit', NEW.inventory_unit,
    'units_per_purchase_unit', NEW.units_per_purchase_unit::text,
    'notes', NEW.notes,
    'is_active', NEW.is_active
  );
  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    NEW.business_id, (SELECT auth.uid()), 'supplier_product', NEW.id, v_action,
    jsonb_build_object(
      'changed_fields', v_changed,
      'supplier_id', NEW.supplier_id,
      'product_id', NEW.product_id,
      'before', v_before,
      'after', v_after
    )
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_supplier_products_audit
AFTER INSERT OR UPDATE ON public.business_supplier_products
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_supplier_product();

REVOKE ALL ON FUNCTION public.aamaz_validate_business_supplier_product() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_business_supplier_product() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.business_supplier_products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_supplier_products FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_supplier_products TO authenticated;
GRANT INSERT (
  business_id, supplier_id, product_id, supplier_item_code, supplier_product_name,
  purchase_unit, inventory_unit, units_per_purchase_unit, notes
) ON public.business_supplier_products TO authenticated;
GRANT UPDATE (
  supplier_item_code, supplier_product_name, purchase_unit, inventory_unit,
  units_per_purchase_unit, notes, is_active
) ON public.business_supplier_products TO authenticated;

CREATE POLICY business_supplier_products_read
ON public.business_supplier_products FOR SELECT TO authenticated
USING (public.aamaz_is_active_business_owner(business_id));

CREATE POLICY business_supplier_products_create
ON public.business_supplier_products FOR INSERT TO authenticated
WITH CHECK (public.aamaz_is_active_business_owner(business_id));

CREATE POLICY business_supplier_products_edit
ON public.business_supplier_products FOR UPDATE TO authenticated
USING (public.aamaz_is_active_business_owner(business_id))
WITH CHECK (public.aamaz_is_active_business_owner(business_id));

COMMENT ON TABLE public.business_supplier_products IS
  'Owner-managed supplier item references with explicit unit labels and pack conversion. Values are master data only; no purchasing or stock posting occurs.';
COMMENT ON COLUMN public.business_supplier_products.units_per_purchase_unit IS
  'Explicit conversion quantity supplied by the owner. Future receipt lines must snapshot this factor; this table does not post stock.';

COMMIT;
