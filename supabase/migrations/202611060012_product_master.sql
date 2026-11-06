-- AAMAZ ERP P1: tenant-scoped product master and transactional change history.
-- No prices, tax codes, stock balances, or live source imports are defined here.
BEGIN;

CREATE TABLE public.business_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  sku text NOT NULL CHECK (
    sku = upper(btrim(sku)) AND length(sku) BETWEEN 1 AND 64
  ),
  legacy_sku text CHECK (
    legacy_sku IS NULL OR (legacy_sku = btrim(legacy_sku) AND length(legacy_sku) BETWEEN 1 AND 64)
  ),
  product_name text NOT NULL CHECK (
    product_name = btrim(product_name) AND length(product_name) BETWEEN 1 AND 160
  ),
  description text CHECK (
    description IS NULL OR (description = btrim(description) AND length(description) <= 2000)
  ),
  category text CHECK (category IS NULL OR (category = btrim(category) AND length(category) <= 100)),
  sub_category text CHECK (
    sub_category IS NULL OR (sub_category = btrim(sub_category) AND length(sub_category) <= 100)
  ),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_business_products_business_sku
  ON public.business_products(business_id, lower(btrim(sku)));
CREATE INDEX idx_business_products_business_active_sku
  ON public.business_products(business_id, is_active, sku);

CREATE TABLE public.business_audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  actor_user_id uuid,
  entity_type text NOT NULL CHECK (length(btrim(entity_type)) BETWEEN 1 AND 80),
  entity_id uuid NOT NULL,
  action text NOT NULL CHECK (length(btrim(action)) BETWEEN 1 AND 80),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_business_audit_events_entity
  ON public.business_audit_events(business_id, entity_type, entity_id, created_at DESC);
CREATE INDEX idx_business_audit_events_business_created
  ON public.business_audit_events(business_id, created_at DESC);

CREATE FUNCTION public.aamaz_track_business_product()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Product identity and tenant are immutable' USING ERRCODE = '42501';
  END IF;
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_products_track
BEFORE UPDATE ON public.business_products
FOR EACH ROW EXECUTE FUNCTION public.aamaz_track_business_product();

CREATE FUNCTION public.aamaz_audit_business_product()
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
      'sku', OLD.sku, 'legacy_sku', OLD.legacy_sku, 'product_name', OLD.product_name, 'description', OLD.description,
      'category', OLD.category, 'sub_category', OLD.sub_category, 'is_active', OLD.is_active
    );
  END IF;
  v_after := jsonb_build_object(
    'sku', NEW.sku, 'legacy_sku', NEW.legacy_sku, 'product_name', NEW.product_name, 'description', NEW.description,
    'category', NEW.category, 'sub_category', NEW.sub_category, 'is_active', NEW.is_active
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

CREATE TRIGGER trg_business_products_audit
AFTER INSERT OR UPDATE ON public.business_products
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_product();

REVOKE ALL ON FUNCTION public.aamaz_track_business_product() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_business_product() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.business_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_audit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_products, public.business_audit_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_products TO authenticated;
GRANT INSERT (business_id, sku, legacy_sku, product_name, description, category, sub_category)
  ON public.business_products TO authenticated;
GRANT UPDATE (sku, legacy_sku, product_name, description, category, sub_category, is_active)
  ON public.business_products TO authenticated;
GRANT SELECT ON public.business_audit_events TO authenticated;

CREATE POLICY business_products_read
ON public.business_products FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));

CREATE POLICY business_products_create
ON public.business_products FOR INSERT TO authenticated
WITH CHECK (public.aamaz_has_module_action_access(business_id, 'inventory_products', 'create'));

CREATE POLICY business_products_edit
ON public.business_products FOR UPDATE TO authenticated
USING (public.aamaz_has_module_action_access(business_id, 'inventory_products', 'edit'))
WITH CHECK (public.aamaz_has_module_action_access(business_id, 'inventory_products', 'edit'));

CREATE POLICY business_audit_events_read
ON public.business_audit_events FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'administration'));

COMMENT ON TABLE public.business_products IS
  'Business-scoped product identity and descriptive fields. Prices and tax treatment are intentionally outside this foundation.';
COMMENT ON TABLE public.business_audit_events IS
  'Transactional business event history. Operational writes are recorded by database triggers in the same transaction.';
COMMENT ON FUNCTION public.aamaz_audit_business_product() IS
  'Records product create, update, archive, and reactivation with before/after snapshots.';

COMMIT;
