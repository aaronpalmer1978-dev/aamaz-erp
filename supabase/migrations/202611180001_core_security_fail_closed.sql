-- Core security correction: hide inactive-business metadata and make the
-- temporary-access feature state authoritative at the database boundary.
-- Applies after the published migration source through 048. No historic
-- migration is rewritten and no grant or business record is changed.
BEGIN;

-- Platform-wide switch: only the database owner controls the row. The
-- default-off value intentionally matches the former FastAPI default.
CREATE TABLE public.platform_feature_flags (
  feature_key text PRIMARY KEY CHECK (feature_key IN ('temporary_access')),
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

INSERT INTO public.platform_feature_flags(feature_key, enabled)
VALUES ('temporary_access', false);

ALTER TABLE public.platform_feature_flags ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.platform_feature_flags FROM PUBLIC, anon, authenticated, service_role;

-- FastAPI reads this no-argument RPC with the caller's authenticated JWT, so
-- its feature decision uses the same database state and role as direct RLS.
-- Missing rows evaluate to false; the function returns no tenant data.
CREATE FUNCTION public.aamaz_temporary_access_is_enabled()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE((
    SELECT f.enabled
    FROM public.platform_feature_flags AS f
    WHERE f.feature_key = 'temporary_access'
  ), false);
$$;
REVOKE ALL ON FUNCTION public.aamaz_temporary_access_is_enabled() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_temporary_access_is_enabled() TO authenticated;

COMMENT ON TABLE public.platform_feature_flags IS
  'Platform-owned feature switches. No authenticated client or service-role table access; use narrowly scoped read RPCs.';
COMMENT ON FUNCTION public.aamaz_temporary_access_is_enabled() IS
  'Authenticated read-only value of the default-off temporary-access switch shared by FastAPI and database RLS.';

-- Central membership lookup now rejects inactive businesses as well as
-- inactive memberships. This preserves active-tenant behavior and closes
-- policies that depend on this helper for tenant visibility.
CREATE OR REPLACE FUNCTION public.aamaz_is_business_member(
  p_business_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_memberships AS m
    JOIN public.businesses AS b ON b.id = m.business_id
    WHERE m.business_id = p_business_id
      AND m.user_id = (SELECT auth.uid())
      AND m.is_active = TRUE
      AND b.is_active = TRUE
  );
$$;
REVOKE ALL ON FUNCTION public.aamaz_is_business_member(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_is_business_member(UUID) TO authenticated;

-- A user may see their own membership only while the business is active.
DROP POLICY memberships_select_self ON public.business_memberships;
CREATE POLICY memberships_select_self
ON public.business_memberships
FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND is_active = TRUE
  AND public.aamaz_is_business_member(business_id)
);

-- Own permission rows also contain business-linked access metadata. Keep the
-- owner/admin path unchanged and require an active tenant for a self-read.
DROP POLICY member_permissions_read ON public.business_member_permissions;
CREATE POLICY member_permissions_read ON public.business_member_permissions
FOR SELECT TO authenticated USING (
  public.aamaz_can_manage_users(business_id)
  OR EXISTS (
    SELECT 1 FROM public.business_memberships AS m
    WHERE m.id = business_member_permissions.membership_id
      AND m.business_id = business_member_permissions.business_id
      AND m.user_id = (SELECT auth.uid())
      AND m.is_active = TRUE
      AND public.aamaz_is_business_member(business_member_permissions.business_id)
  )
);

-- Preserve normal role and explicit-permission behavior. Only the final
-- temporary-grant contribution is controlled by the shared platform flag;
-- the separate market-event grant remains unaffected.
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
  IF NOT public.aamaz_temporary_access_is_enabled() THEN RETURN false; END IF;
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

-- The grant metadata read boundary follows the same feature switch and active
-- tenant check. Owner-managed reads remain otherwise unchanged.
DROP POLICY temporary_access_read ON public.business_temporary_access;
CREATE POLICY temporary_access_read
ON public.business_temporary_access FOR SELECT TO authenticated
USING (
  public.aamaz_temporary_access_is_enabled()
  AND public.aamaz_is_business_member(business_id)
  AND (
    public.aamaz_can_manage_temporary_access(business_id)
    OR EXISTS (
      SELECT 1 FROM public.business_memberships AS m
      WHERE m.id = business_temporary_access.membership_id
        AND m.business_id = business_temporary_access.business_id
        AND m.user_id = (SELECT auth.uid())
        AND m.is_active = TRUE
    )
  )
);

-- Database guard for service-role RPC writes. New grants cannot be created
-- while disabled; revocation remains available as a risk-reducing correction.
CREATE FUNCTION public.aamaz_guard_temporary_access_feature_state()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF public.aamaz_temporary_access_is_enabled() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND OLD.revoked_at IS NULL
     AND NEW.revoked_at IS NOT NULL
     AND NEW.revoked_by IS NOT NULL
     AND NEW.id = OLD.id
     AND NEW.business_id = OLD.business_id
     AND NEW.membership_id = OLD.membership_id
     AND NEW.grant_kind = OLD.grant_kind
     AND NEW.temporary_role IS NOT DISTINCT FROM OLD.temporary_role
     AND NEW.module_key IS NOT DISTINCT FROM OLD.module_key
     AND NEW.starts_at = OLD.starts_at
     AND NEW.expires_at = OLD.expires_at
     AND NEW.reason = OLD.reason
     AND NEW.granted_by = OLD.granted_by
     AND NEW.created_at = OLD.created_at THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Temporary access is disabled'
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER trg_temporary_access_feature_state
BEFORE INSERT OR UPDATE ON public.business_temporary_access
FOR EACH ROW EXECUTE FUNCTION public.aamaz_guard_temporary_access_feature_state();
REVOKE ALL ON FUNCTION public.aamaz_guard_temporary_access_feature_state() FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
