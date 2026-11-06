-- AAMAZ ERP Milestone 1.9: additive, time-bounded view access.
-- Apply after 202611060010_user_profiles.sql. Keep the API feature flag off
-- until this migration and the backend enforcement have passed isolated tests.
BEGIN;

-- Business configuration already has a read API. Keep its established role
-- behavior while giving it an explicit module key for consistent API/RLS checks.
ALTER TABLE public.business_member_permissions
  DROP CONSTRAINT IF EXISTS business_member_permissions_module_key_check;
ALTER TABLE public.business_member_permissions
  ADD CONSTRAINT business_member_permissions_module_key_check CHECK (module_key IN (
    'dashboard','sales_markets','production','inventory_products',
    'finance_accounting','business_intelligence','administration','roster',
    'business_configuration'
  ));

CREATE TABLE public.business_temporary_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  membership_id uuid NOT NULL REFERENCES public.business_memberships(id) ON DELETE CASCADE,
  grant_kind text NOT NULL CHECK (grant_kind IN ('role','permission')),
  temporary_role text CHECK (temporary_role IN ('admin','manager','staff','accountant','read_only')),
  module_key text CHECK (module_key IN (
    'dashboard','sales_markets','production','inventory_products',
    'finance_accounting','business_intelligence','administration','roster',
    'business_configuration'
  )),
  starts_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
  -- Keep the actor UUID for the audit trail without blocking Auth account deletion.
  granted_by uuid NOT NULL,
  revoked_at timestamptz,
  revoked_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT temporary_access_shape CHECK (
    (grant_kind = 'role' AND temporary_role IS NOT NULL AND module_key IS NULL) OR
    (grant_kind = 'permission' AND module_key IS NOT NULL AND temporary_role IS NULL)
  ),
  CONSTRAINT temporary_access_window CHECK (
    expires_at > starts_at AND expires_at <= starts_at + interval '30 days'
  ),
  CONSTRAINT temporary_access_revocation CHECK ((revoked_at IS NULL) = (revoked_by IS NULL))
);

CREATE INDEX idx_temporary_access_member_window
  ON public.business_temporary_access(membership_id, starts_at, expires_at)
  WHERE revoked_at IS NULL;
CREATE INDEX idx_temporary_access_business_created
  ON public.business_temporary_access(business_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.aamaz_validate_temporary_access_membership()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.business_memberships AS m
    WHERE m.id = NEW.membership_id
      AND m.business_id = NEW.business_id
      AND m.role <> 'owner'
  ) THEN
    RAISE EXCEPTION 'Invalid target membership' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_temporary_access_member
BEFORE INSERT OR UPDATE ON public.business_temporary_access
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_temporary_access_membership();

-- Management reads are limited to active owners and a member's own grant rows.
-- Normal users have no write grants; all mutations go through the audited RPC.
CREATE OR REPLACE FUNCTION public.aamaz_can_manage_temporary_access(p_business_id uuid)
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
REVOKE ALL ON FUNCTION public.aamaz_can_manage_temporary_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_can_manage_temporary_access(uuid) TO authenticated;

-- This helper is the database read boundary for a module. Explicit can_view
-- overrides take precedence over temporary grants, including explicit denies.
-- Temporary role grants add only modules the temporary role could view; they
-- never grant create/edit/delete/approve actions or owner status.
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
    'business_configuration'
  ) THEN
    RETURN false;
  END IF;

  SELECT m.id, m.role INTO v_membership_id, v_role
  FROM public.business_memberships AS m
  JOIN public.businesses AS b ON b.id = m.business_id
  WHERE m.business_id = p_business_id
    AND m.user_id = (SELECT auth.uid())
    AND m.is_active = true
    AND b.is_active = true;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_role = 'owner' THEN
    RETURN true;
  END IF;

  SELECT p.can_view INTO v_override
  FROM public.business_member_permissions AS p
  WHERE p.business_id = p_business_id
    AND p.membership_id = v_membership_id
    AND p.module_key = p_module_key;
  v_has_override := FOUND;
  IF v_has_override THEN
    IF v_override IS DISTINCT FROM true THEN
      RETURN false;
    END IF;
    RETURN true;
  END IF;

  v_role_allows := CASE v_role
    WHEN 'admin' THEN true
    WHEN 'manager' THEN p_module_key IN (
      'dashboard','sales_markets','production','inventory_products','business_intelligence','roster'
    )
    WHEN 'staff' THEN p_module_key IN (
      'dashboard','sales_markets','production','inventory_products','roster','business_configuration'
    )
    WHEN 'accountant' THEN p_module_key IN (
      'dashboard','finance_accounting','sales_markets','business_configuration'
    )
    WHEN 'read_only' THEN p_module_key = 'dashboard'
    ELSE false
  END;
  IF v_role_allows THEN
    RETURN true;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.business_temporary_access AS ta
    WHERE ta.business_id = p_business_id
      AND ta.membership_id = v_membership_id
      AND ta.revoked_at IS NULL
      AND ta.starts_at <= statement_timestamp()
      AND statement_timestamp() < ta.expires_at
      AND (
        (ta.grant_kind = 'permission' AND ta.module_key = p_module_key)
        OR (ta.grant_kind = 'role' AND CASE ta.temporary_role
          WHEN 'admin' THEN true
          WHEN 'manager' THEN p_module_key IN (
            'dashboard','sales_markets','production','inventory_products','business_intelligence','roster'
          )
          WHEN 'staff' THEN p_module_key IN (
            'dashboard','sales_markets','production','inventory_products','roster','business_configuration'
          )
          WHEN 'accountant' THEN p_module_key IN (
            'dashboard','finance_accounting','sales_markets','business_configuration'
          )
          WHEN 'read_only' THEN p_module_key = 'dashboard'
          ELSE false
        END)
      )
  );
END;
$$;
REVOKE ALL ON FUNCTION public.aamaz_has_module_view_access(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_has_module_view_access(uuid, text) TO authenticated;

-- Reuse verified membership and permission overrides for mutations.
-- The only existing non-owner write path is admin editing business settings.
CREATE OR REPLACE FUNCTION public.aamaz_has_module_action_access(
  p_business_id uuid,
  p_module_key text,
  p_action text
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_membership_id uuid;
  v_role text;
  v_allowed boolean;
BEGIN
  IF p_business_id IS NULL
     OR p_module_key NOT IN (
       'dashboard','sales_markets','production','inventory_products',
       'finance_accounting','business_intelligence','administration','roster',
       'business_configuration'
     )
     OR p_action NOT IN ('create','edit','delete','approve') THEN
    RETURN false;
  END IF;

  SELECT m.id, m.role INTO v_membership_id, v_role
  FROM public.business_memberships AS m
  JOIN public.businesses AS b ON b.id = m.business_id
  WHERE m.business_id = p_business_id
    AND m.user_id = (SELECT auth.uid())
    AND m.is_active = true
    AND b.is_active = true;
  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_role = 'owner' THEN
    RETURN true;
  END IF;

  SELECT CASE p_action
    WHEN 'create' THEN p.can_create
    WHEN 'edit' THEN p.can_edit
    WHEN 'delete' THEN p.can_delete
    WHEN 'approve' THEN p.can_approve
  END INTO v_allowed
  FROM public.business_member_permissions AS p
  WHERE p.business_id = p_business_id
    AND p.membership_id = v_membership_id
    AND p.module_key = p_module_key;
  IF FOUND THEN
    RETURN v_allowed IS TRUE;
  END IF;

  RETURN v_role = 'admin'
    AND p_module_key = 'business_configuration'
    AND p_action = 'edit';
END;
$$;
REVOKE ALL ON FUNCTION public.aamaz_has_module_action_access(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_has_module_action_access(uuid, text, text) TO authenticated;

ALTER TABLE public.business_temporary_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_temporary_access FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_temporary_access TO authenticated;

CREATE POLICY temporary_access_read
ON public.business_temporary_access FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.businesses AS b
    WHERE b.id = business_temporary_access.business_id AND b.is_active = true
  )
  AND (
    public.aamaz_can_manage_temporary_access(business_id)
    OR EXISTS (
      SELECT 1 FROM public.business_memberships AS m
      WHERE m.id = membership_id
        AND m.business_id = business_temporary_access.business_id
        AND m.user_id = (SELECT auth.uid())
        AND m.is_active = true
    )
  )
);

-- Align direct database reads of the existing settings resource with its API.
DROP POLICY IF EXISTS business_settings_read_member ON public.business_settings;
CREATE POLICY business_settings_read_authorized
ON public.business_settings FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'business_configuration'));

DROP POLICY IF EXISTS business_settings_update_manager ON public.business_settings;
CREATE POLICY business_settings_update_authorized
ON public.business_settings FOR UPDATE TO authenticated
USING (public.aamaz_has_module_action_access(business_id, 'business_configuration', 'edit'))
WITH CHECK (public.aamaz_has_module_action_access(business_id, 'business_configuration', 'edit'));

-- Backend-only atomic audited writes. Actor identity is supplied from a
-- verified JWT by the trusted backend and independently checked here.
CREATE OR REPLACE FUNCTION public.aamaz_manage_temporary_access(
  p_business_id uuid,
  p_actor_user_id uuid,
  p_operation text,
  p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor public.business_memberships%ROWTYPE;
  v_target public.business_memberships%ROWTYPE;
  v_grant public.business_temporary_access%ROWTYPE;
  v_id uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_kind text;
  v_role text;
  v_module text;
  v_reason text;
  v_result jsonb;
BEGIN
  SELECT m.* INTO v_actor
  FROM public.business_memberships AS m
  JOIN public.businesses AS b ON b.id = m.business_id
  WHERE m.business_id = p_business_id
    AND m.user_id = p_actor_user_id
    AND m.is_active = true
    AND m.role = 'owner'
    AND b.is_active = true
  FOR UPDATE OF m, b;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
  END IF;

  IF p_payload IS NULL OR jsonb_typeof(p_payload) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'Invalid payload' USING ERRCODE = '22023';
  END IF;

  IF p_operation = 'grant' THEN
    IF (SELECT count(*) FROM jsonb_object_keys(p_payload)) <> 7
       OR EXISTS (
         SELECT 1 FROM jsonb_object_keys(p_payload) AS k
         WHERE k NOT IN ('membership_id','grant_kind','temporary_role','module_key',
                         'starts_at','expires_at','reason')
       ) THEN
      RAISE EXCEPTION 'Invalid grant fields' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(p_payload->'membership_id') IS DISTINCT FROM 'string'
       OR jsonb_typeof(p_payload->'grant_kind') IS DISTINCT FROM 'string'
       OR jsonb_typeof(p_payload->'starts_at') IS DISTINCT FROM 'string'
       OR jsonb_typeof(p_payload->'expires_at') IS DISTINCT FROM 'string'
       OR jsonb_typeof(p_payload->'reason') IS DISTINCT FROM 'string'
       OR (p_payload->>'starts_at') !~ '(Z|[+-][0-9]{2}:[0-9]{2})$'
       OR (p_payload->>'expires_at') !~ '(Z|[+-][0-9]{2}:[0-9]{2})$' THEN
      RAISE EXCEPTION 'Invalid grant fields' USING ERRCODE = '22023';
    END IF;

    v_id := (p_payload->>'membership_id')::uuid;
    SELECT * INTO v_target
    FROM public.business_memberships
    WHERE id = v_id AND business_id = p_business_id
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Membership not found' USING ERRCODE = 'P0002';
    END IF;
    IF NOT v_target.is_active OR v_target.role = 'owner' OR v_target.user_id = p_actor_user_id THEN
      RAISE EXCEPTION 'Target not eligible' USING ERRCODE = '42501';
    END IF;

    v_kind := p_payload->>'grant_kind';
    v_role := nullif(p_payload->>'temporary_role', 'null');
    v_module := nullif(p_payload->>'module_key', 'null');
    v_reason := btrim(p_payload->>'reason');
    v_start := (p_payload->>'starts_at')::timestamptz;
    v_end := (p_payload->>'expires_at')::timestamptz;

    IF v_kind IS NULL OR v_kind NOT IN ('role','permission')
       OR v_start IS NULL OR v_end IS NULL
       OR v_start < statement_timestamp() - interval '1 minute'
       OR v_end <= statement_timestamp()
       OR v_end <= v_start
       OR v_end > v_start + interval '30 days'
       OR v_reason IS NULL
       OR length(v_reason) NOT BETWEEN 3 AND 500
       OR NOT (
         (v_kind = 'role' AND v_role IN ('admin','manager','staff','accountant','read_only') AND v_module IS NULL)
         OR (v_kind = 'permission' AND v_module IN (
           'dashboard','sales_markets','production','inventory_products',
           'finance_accounting','business_intelligence','administration','roster',
           'business_configuration'
         ) AND v_role IS NULL)
       ) THEN
      RAISE EXCEPTION 'Invalid temporary grant' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.business_temporary_access(
      business_id,membership_id,grant_kind,temporary_role,module_key,
      starts_at,expires_at,reason,granted_by
    ) VALUES (
      p_business_id,v_id,v_kind,v_role,v_module,v_start,v_end,v_reason,p_actor_user_id
    ) RETURNING * INTO v_grant;
    v_result := jsonb_build_object(
      'id',v_grant.id,'membership_id',v_id,'grant_kind',v_kind,
      'starts_at',v_start,'expires_at',v_end
    );
  ELSIF p_operation = 'revoke' THEN
    IF (SELECT count(*) FROM jsonb_object_keys(p_payload)) <> 1
       OR NOT (p_payload ? 'grant_id')
       OR jsonb_typeof(p_payload->'grant_id') IS DISTINCT FROM 'string' THEN
      RAISE EXCEPTION 'Invalid revoke fields' USING ERRCODE = '22023';
    END IF;
    v_id := (p_payload->>'grant_id')::uuid;
    SELECT * INTO v_grant
    FROM public.business_temporary_access
    WHERE id = v_id AND business_id = p_business_id
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Grant not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_grant.revoked_at IS NOT NULL THEN
      RAISE EXCEPTION 'Already revoked' USING ERRCODE = '22023';
    END IF;
    SELECT * INTO v_target
    FROM public.business_memberships
    WHERE id = v_grant.membership_id AND business_id = p_business_id
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Membership not found' USING ERRCODE = 'P0002';
    END IF;
    UPDATE public.business_temporary_access
    SET revoked_at = statement_timestamp(), revoked_by = p_actor_user_id
    WHERE id = v_id;
    v_result := jsonb_build_object('id',v_id,'revoked',true);
  ELSE
    RAISE EXCEPTION 'Unsupported operation' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.business_access_audit(
    business_id,actor_user_id,target_user_id,action,details
  ) VALUES (
    p_business_id,p_actor_user_id,v_target.user_id,'temporary_access_' || p_operation,
    jsonb_build_object('request',p_payload,'result',v_result)
  );
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_manage_temporary_access(uuid,uuid,text,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_manage_temporary_access(uuid,uuid,text,jsonb)
  TO service_role;

COMMENT ON TABLE public.business_temporary_access IS
  'Owner-managed, time-bounded, additive view grants. No write or approval authority.';
COMMENT ON COLUMN public.business_temporary_access.granted_by IS
  'Verified actor UUID retained for audit even if the Auth account is later deleted.';
COMMENT ON COLUMN public.business_temporary_access.revoked_by IS
  'Verified revoker UUID retained for audit even if the Auth account is later deleted.';
COMMENT ON FUNCTION public.aamaz_has_module_view_access(uuid,text) IS
  'Database enforcement for module reads; explicit denials override temporary view grants.';
COMMENT ON FUNCTION public.aamaz_has_module_action_access(uuid,text,text) IS
  'Database enforcement for actions; temporary grants never satisfy write or approval checks.';

COMMIT;
