-- AAMAZ ERP P3b: owner-managed customer identity and contact directory.
-- Trusted-customer flags, freeform notes and financial policy are excluded.
BEGIN;

CREATE TABLE public.business_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  source_customer_id text CHECK (
    source_customer_id IS NULL OR (source_customer_id = btrim(source_customer_id) AND length(source_customer_id) BETWEEN 1 AND 64)
  ),
  legacy_customer_id text CHECK (
    legacy_customer_id IS NULL OR (legacy_customer_id = btrim(legacy_customer_id) AND length(legacy_customer_id) BETWEEN 1 AND 64)
  ),
  customer_type text NOT NULL CHECK (customer_type IN ('Individual', 'Business', 'Internal', 'Personal')),
  customer_name text NOT NULL CHECK (
    customer_name = btrim(customer_name) AND length(customer_name) BETWEEN 1 AND 160
  ),
  business_name text CHECK (business_name IS NULL OR (business_name = btrim(business_name) AND length(business_name) <= 160)),
  email text CHECK (email IS NULL OR (email = btrim(email) AND length(email) <= 254)),
  phone text CHECK (phone IS NULL OR (phone = btrim(phone) AND length(phone) <= 40)),
  address_line_1 text CHECK (address_line_1 IS NULL OR (address_line_1 = btrim(address_line_1) AND length(address_line_1) <= 200)),
  address_line_2 text CHECK (address_line_2 IS NULL OR (address_line_2 = btrim(address_line_2) AND length(address_line_2) <= 200)),
  suburb text CHECK (suburb IS NULL OR (suburb = btrim(suburb) AND length(suburb) <= 100)),
  state text CHECK (state IS NULL OR (state = btrim(state) AND length(state) <= 100)),
  postcode text CHECK (postcode IS NULL OR (postcode = btrim(postcode) AND length(postcode) <= 24)),
  country text CHECK (country IS NULL OR (country = btrim(country) AND length(country) <= 100)),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_business_customers_source_id
  ON public.business_customers(business_id, lower(btrim(source_customer_id)))
  WHERE source_customer_id IS NOT NULL;
CREATE UNIQUE INDEX idx_business_customers_legacy_id
  ON public.business_customers(business_id, lower(btrim(legacy_customer_id)))
  WHERE legacy_customer_id IS NOT NULL;
CREATE INDEX idx_business_customers_business_active_name
  ON public.business_customers(business_id, is_active, lower(customer_name));

CREATE FUNCTION public.aamaz_track_business_customer()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Customer identity and tenant are immutable' USING ERRCODE = '42501';
  END IF;
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_customers_track
BEFORE UPDATE ON public.business_customers
FOR EACH ROW EXECUTE FUNCTION public.aamaz_track_business_customer();

CREATE FUNCTION public.aamaz_audit_business_customer()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_action text;
  v_before jsonb;
  v_after jsonb;
  v_changed text[] := ARRAY[]::text[];
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'customer_created';
    v_before := NULL;
    v_changed := ARRAY[
      'source_customer_id', 'legacy_customer_id', 'customer_type', 'customer_name', 'business_name',
      'email', 'phone', 'address_line_1', 'address_line_2', 'suburb', 'state', 'postcode', 'country', 'is_active'
    ];
  ELSE
    IF NEW.source_customer_id IS DISTINCT FROM OLD.source_customer_id THEN v_changed := array_append(v_changed, 'source_customer_id'); END IF;
    IF NEW.legacy_customer_id IS DISTINCT FROM OLD.legacy_customer_id THEN v_changed := array_append(v_changed, 'legacy_customer_id'); END IF;
    IF NEW.customer_type IS DISTINCT FROM OLD.customer_type THEN v_changed := array_append(v_changed, 'customer_type'); END IF;
    IF NEW.customer_name IS DISTINCT FROM OLD.customer_name THEN v_changed := array_append(v_changed, 'customer_name'); END IF;
    IF NEW.business_name IS DISTINCT FROM OLD.business_name THEN v_changed := array_append(v_changed, 'business_name'); END IF;
    IF NEW.email IS DISTINCT FROM OLD.email THEN v_changed := array_append(v_changed, 'email'); END IF;
    IF NEW.phone IS DISTINCT FROM OLD.phone THEN v_changed := array_append(v_changed, 'phone'); END IF;
    IF NEW.address_line_1 IS DISTINCT FROM OLD.address_line_1 THEN v_changed := array_append(v_changed, 'address_line_1'); END IF;
    IF NEW.address_line_2 IS DISTINCT FROM OLD.address_line_2 THEN v_changed := array_append(v_changed, 'address_line_2'); END IF;
    IF NEW.suburb IS DISTINCT FROM OLD.suburb THEN v_changed := array_append(v_changed, 'suburb'); END IF;
    IF NEW.state IS DISTINCT FROM OLD.state THEN v_changed := array_append(v_changed, 'state'); END IF;
    IF NEW.postcode IS DISTINCT FROM OLD.postcode THEN v_changed := array_append(v_changed, 'postcode'); END IF;
    IF NEW.country IS DISTINCT FROM OLD.country THEN v_changed := array_append(v_changed, 'country'); END IF;
    IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN v_changed := array_append(v_changed, 'is_active'); END IF;
    v_action := CASE
      WHEN OLD.is_active AND NOT NEW.is_active THEN 'customer_deactivated'
      WHEN NOT OLD.is_active AND NEW.is_active THEN 'customer_reactivated'
      ELSE 'customer_updated'
    END;
    v_before := jsonb_build_object(
      'source_customer_id', OLD.source_customer_id,
      'legacy_customer_id', OLD.legacy_customer_id,
      'customer_type', OLD.customer_type,
      'is_active', OLD.is_active
    );
  END IF;
  v_after := jsonb_build_object(
    'source_customer_id', NEW.source_customer_id,
    'legacy_customer_id', NEW.legacy_customer_id,
    'customer_type', NEW.customer_type,
    'is_active', NEW.is_active
  );
  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    NEW.business_id, (SELECT auth.uid()), 'customer', NEW.id, v_action,
    jsonb_build_object('changed_fields', v_changed, 'before', v_before, 'after', v_after)
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_customers_audit
AFTER INSERT OR UPDATE ON public.business_customers
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_customer();

REVOKE ALL ON FUNCTION public.aamaz_track_business_customer() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_business_customer() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.business_customers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_customers FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_customers TO authenticated;
GRANT INSERT (
  business_id, source_customer_id, legacy_customer_id, customer_type, customer_name,
  business_name, email, phone, address_line_1, address_line_2, suburb, state, postcode, country
) ON public.business_customers TO authenticated;
GRANT UPDATE (
  source_customer_id, legacy_customer_id, customer_type, customer_name,
  business_name, email, phone, address_line_1, address_line_2, suburb, state, postcode, country, is_active
) ON public.business_customers TO authenticated;

CREATE POLICY business_customers_read
ON public.business_customers FOR SELECT TO authenticated
USING (public.aamaz_is_active_business_owner(business_id));

CREATE POLICY business_customers_create
ON public.business_customers FOR INSERT TO authenticated
WITH CHECK (public.aamaz_is_active_business_owner(business_id));

CREATE POLICY business_customers_edit
ON public.business_customers FOR UPDATE TO authenticated
USING (public.aamaz_is_active_business_owner(business_id))
WITH CHECK (public.aamaz_is_active_business_owner(business_id));

COMMENT ON TABLE public.business_customers IS
  'Owner-managed customer identity/contact directory. Trust classification, notes, financial balances, tax and sales lifecycle fields are intentionally excluded.';
COMMENT ON FUNCTION public.aamaz_audit_business_customer() IS
  'Records customer changes transactionally; names, contact and address values are omitted from audit snapshots.';

COMMIT;
