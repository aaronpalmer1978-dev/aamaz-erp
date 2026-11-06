-- AAMAZ ERP P3a: owner-managed supplier identity and contact directory.
-- Bank/payment details, tax fields, purchase orders and receipts are excluded.
BEGIN;

CREATE TABLE public.business_suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  source_supplier_id text CHECK (
    source_supplier_id IS NULL OR (source_supplier_id = btrim(source_supplier_id) AND length(source_supplier_id) BETWEEN 1 AND 64)
  ),
  legacy_supplier_id text CHECK (
    legacy_supplier_id IS NULL OR (legacy_supplier_id = btrim(legacy_supplier_id) AND length(legacy_supplier_id) BETWEEN 1 AND 64)
  ),
  supplier_name text NOT NULL CHECK (
    supplier_name = btrim(supplier_name) AND length(supplier_name) BETWEEN 1 AND 160
  ),
  website text CHECK (website IS NULL OR (website = btrim(website) AND length(website) <= 500)),
  contact_name text CHECK (contact_name IS NULL OR (contact_name = btrim(contact_name) AND length(contact_name) <= 160)),
  email text CHECK (email IS NULL OR (email = btrim(email) AND length(email) <= 254)),
  phone text CHECK (phone IS NULL OR (phone = btrim(phone) AND length(phone) <= 40)),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_business_suppliers_source_id
  ON public.business_suppliers(business_id, lower(btrim(source_supplier_id)))
  WHERE source_supplier_id IS NOT NULL;
CREATE UNIQUE INDEX idx_business_suppliers_legacy_id
  ON public.business_suppliers(business_id, lower(btrim(legacy_supplier_id)))
  WHERE legacy_supplier_id IS NOT NULL;
CREATE INDEX idx_business_suppliers_business_active_name
  ON public.business_suppliers(business_id, is_active, lower(supplier_name));

CREATE FUNCTION public.aamaz_is_active_business_owner(p_business_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_memberships AS m
    JOIN public.businesses AS b ON b.id = m.business_id
    WHERE m.business_id = p_business_id
      AND m.user_id = (SELECT auth.uid())
      AND m.is_active = true
      AND m.role = 'owner'
      AND b.is_active = true
  );
$$;
REVOKE ALL ON FUNCTION public.aamaz_is_active_business_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_is_active_business_owner(uuid) TO authenticated;

CREATE FUNCTION public.aamaz_track_business_supplier()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Supplier identity and tenant are immutable' USING ERRCODE = '42501';
  END IF;
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_suppliers_track
BEFORE UPDATE ON public.business_suppliers
FOR EACH ROW EXECUTE FUNCTION public.aamaz_track_business_supplier();

CREATE FUNCTION public.aamaz_audit_business_supplier()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_action text;
  v_before jsonb;
  v_after jsonb;
  v_changed text[] := ARRAY[]::text[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'supplier_created';
    v_before := NULL;
    v_changed := ARRAY[
      'source_supplier_id', 'legacy_supplier_id', 'supplier_name', 'website',
      'contact_name', 'email', 'phone', 'is_active'
    ];
  ELSE
    IF NEW.source_supplier_id IS DISTINCT FROM OLD.source_supplier_id THEN v_changed := array_append(v_changed, 'source_supplier_id'); END IF;
    IF NEW.legacy_supplier_id IS DISTINCT FROM OLD.legacy_supplier_id THEN v_changed := array_append(v_changed, 'legacy_supplier_id'); END IF;
    IF NEW.supplier_name IS DISTINCT FROM OLD.supplier_name THEN v_changed := array_append(v_changed, 'supplier_name'); END IF;
    IF NEW.website IS DISTINCT FROM OLD.website THEN v_changed := array_append(v_changed, 'website'); END IF;
    IF NEW.contact_name IS DISTINCT FROM OLD.contact_name THEN v_changed := array_append(v_changed, 'contact_name'); END IF;
    IF NEW.email IS DISTINCT FROM OLD.email THEN v_changed := array_append(v_changed, 'email'); END IF;
    IF NEW.phone IS DISTINCT FROM OLD.phone THEN v_changed := array_append(v_changed, 'phone'); END IF;
    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN v_changed := array_append(v_changed, 'is_active'); END IF;
    v_action := CASE
      WHEN OLD.is_active AND NOT NEW.is_active THEN 'supplier_deactivated'
      WHEN NOT OLD.is_active AND NEW.is_active THEN 'supplier_reactivated'
      ELSE 'supplier_updated'
    END;
    v_before := jsonb_build_object(
      'source_supplier_id', OLD.source_supplier_id,
      'legacy_supplier_id', OLD.legacy_supplier_id,
      'supplier_name', OLD.supplier_name,
      'website', OLD.website,
      'is_active', OLD.is_active
    );
  END IF;
  v_after := jsonb_build_object(
    'source_supplier_id', NEW.source_supplier_id,
    'legacy_supplier_id', NEW.legacy_supplier_id,
    'supplier_name', NEW.supplier_name,
    'website', NEW.website,
    'is_active', NEW.is_active
  );
  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    NEW.business_id, (SELECT auth.uid()), 'supplier', NEW.id, v_action,
    jsonb_build_object('changed_fields', v_changed, 'before', v_before, 'after', v_after)
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_suppliers_audit
AFTER INSERT OR UPDATE ON public.business_suppliers
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_supplier();

REVOKE ALL ON FUNCTION public.aamaz_track_business_supplier() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_business_supplier() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.business_suppliers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_suppliers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_suppliers TO authenticated;
GRANT INSERT (
  business_id, source_supplier_id, legacy_supplier_id, supplier_name,
  website, contact_name, email, phone
) ON public.business_suppliers TO authenticated;
GRANT UPDATE (
  source_supplier_id, legacy_supplier_id, supplier_name,
  website, contact_name, email, phone, is_active
) ON public.business_suppliers TO authenticated;

CREATE POLICY business_suppliers_read
ON public.business_suppliers FOR SELECT TO authenticated
USING (public.aamaz_is_active_business_owner(business_id));

CREATE POLICY business_suppliers_create
ON public.business_suppliers FOR INSERT TO authenticated
WITH CHECK (public.aamaz_is_active_business_owner(business_id));

CREATE POLICY business_suppliers_edit
ON public.business_suppliers FOR UPDATE TO authenticated
USING (public.aamaz_is_active_business_owner(business_id))
WITH CHECK (public.aamaz_is_active_business_owner(business_id));

COMMENT ON TABLE public.business_suppliers IS
  'Owner-managed supplier identity/contact directory. Supplier account numbers, bank data, tax and purchasing lifecycle fields are intentionally excluded.';
COMMENT ON FUNCTION public.aamaz_audit_business_supplier() IS
  'Records supplier identity changes transactionally; contact field values are omitted from audit snapshots.';

COMMIT;
