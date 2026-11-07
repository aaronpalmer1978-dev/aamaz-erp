-- P7b foundation: keep role defaults and add explicit, per-member purchasing actions.
-- These grants authorize internal PO drafts/approval only; they do not receive goods or post stock/money.
BEGIN;

ALTER TABLE public.business_member_permissions
  DROP CONSTRAINT business_member_permissions_module_key_check,
  ADD CONSTRAINT business_member_permissions_module_key_check CHECK (module_key IN (
    'dashboard','sales_markets','production','inventory_products','finance_accounting',
    'business_intelligence','administration','roster','business_configuration','purchasing'
  ));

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
  ) THEN
    RETURN false;
  END IF;

  SELECT m.id,m.role INTO v_membership_id,v_role
  FROM public.business_memberships AS m
  JOIN public.businesses AS b ON b.id=m.business_id
  WHERE m.business_id=p_business_id AND m.user_id=(SELECT auth.uid())
    AND m.is_active=true AND b.is_active=true;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_role='owner' THEN RETURN true; END IF;

  SELECT p.can_view INTO v_override
  FROM public.business_member_permissions AS p
  WHERE p.business_id=p_business_id AND p.membership_id=v_membership_id
    AND p.module_key=p_module_key;
  v_has_override := FOUND;
  IF v_has_override THEN
    IF v_override IS TRUE THEN RETURN true; END IF;
    -- Purchasing permissions are additive to role defaults. A false member
    -- row cannot remove the role group's view access.
    IF p_module_key <> 'purchasing' THEN RETURN false; END IF;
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
    WHEN 'read_only' THEN p_module_key='dashboard'
    ELSE false
  END;
  IF v_role_allows THEN RETURN true; END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.business_temporary_access AS ta
    WHERE ta.business_id=p_business_id AND ta.membership_id=v_membership_id
      AND ta.revoked_at IS NULL AND ta.starts_at<=statement_timestamp()
      AND statement_timestamp()<ta.expires_at
      AND (
        (ta.grant_kind='permission' AND ta.module_key=p_module_key)
        OR (ta.grant_kind='role' AND CASE ta.temporary_role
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
          WHEN 'read_only' THEN p_module_key='dashboard'
          ELSE false
        END)
      )
  );
END;
$$;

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
       'business_configuration','purchasing'
     )
     OR p_action NOT IN ('create','edit','delete','approve') THEN
    RETURN false;
  END IF;

  SELECT m.id,m.role INTO v_membership_id,v_role
  FROM public.business_memberships AS m
  JOIN public.businesses AS b ON b.id=m.business_id
  WHERE m.business_id=p_business_id AND m.user_id=(SELECT auth.uid())
    AND m.is_active=true AND b.is_active=true;
  IF NOT FOUND THEN RETURN false; END IF;
  IF v_role='owner' THEN RETURN true; END IF;

  SELECT CASE p_action
    WHEN 'create' THEN p.can_create
    WHEN 'edit' THEN p.can_edit
    WHEN 'delete' THEN p.can_delete
    WHEN 'approve' THEN p.can_approve
  END INTO v_allowed
  FROM public.business_member_permissions AS p
  WHERE p.business_id=p_business_id AND p.membership_id=v_membership_id
    AND p.module_key=p_module_key;
  IF FOUND THEN
    RETURN v_allowed IS TRUE
      AND (p_module_key<>'purchasing' OR p_action<>'approve' OR v_role IN ('owner','admin'));
  END IF;

  RETURN v_role='admin'
    AND p_module_key='business_configuration'
    AND p_action='edit';
END;
$$;

CREATE FUNCTION public.aamaz_manage_purchasing_permissions(
  p_business_id uuid,
  p_actor_user_id uuid,
  p_membership_id uuid,
  p_can_create boolean,
  p_can_approve boolean,
  p_reason text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor public.business_memberships%ROWTYPE;
  v_target public.business_memberships%ROWTYPE;
  v_before jsonb;
  v_after jsonb;
  v_changed boolean;
BEGIN
  SELECT m.* INTO v_actor
  FROM public.business_memberships m
  JOIN public.businesses b ON b.id=m.business_id
  WHERE m.business_id=p_business_id AND m.user_id=p_actor_user_id
    AND m.role='owner' AND m.is_active AND b.is_active
  FOR UPDATE OF m,b;
  IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  IF p_can_create IS NULL OR p_can_approve IS NULL
     OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'Invalid purchasing permission request' USING ERRCODE='22023';
  END IF;

  SELECT * INTO v_target FROM public.business_memberships
  WHERE id=p_membership_id AND business_id=p_business_id FOR UPDATE;
  IF NOT FOUND OR NOT v_target.is_active THEN
    RAISE EXCEPTION 'Active membership not found' USING ERRCODE='P0002';
  END IF;
  IF v_target.role='owner' OR v_target.user_id=p_actor_user_id THEN
    RAISE EXCEPTION 'Owner and self-grants are prohibited' USING ERRCODE='42501';
  END IF;
  IF p_can_approve AND v_target.role<>'admin' THEN
    RAISE EXCEPTION 'Purchase approval grants are restricted to Admin members' USING ERRCODE='42501';
  END IF;

  SELECT jsonb_build_object('can_view',p.can_view,'can_create',p.can_create,'can_approve',p.can_approve)
  INTO v_before FROM public.business_member_permissions p
  WHERE p.business_id=p_business_id AND p.membership_id=p_membership_id AND p.module_key='purchasing';
  IF NOT FOUND THEN v_before:=jsonb_build_object('can_view',false,'can_create',false,'can_approve',false); END IF;
  v_after:=jsonb_build_object(
    'can_view',(p_can_create OR p_can_approve),
    'can_create',p_can_create,
    'can_approve',p_can_approve
  );
  v_changed:=v_before IS DISTINCT FROM v_after;

  IF p_can_create OR p_can_approve THEN
    INSERT INTO public.business_member_permissions(
      business_id,membership_id,module_key,can_view,can_create,can_edit,can_delete,can_approve
    ) VALUES (
      p_business_id,p_membership_id,'purchasing',(p_can_create OR p_can_approve),
      p_can_create,false,false,p_can_approve
    ) ON CONFLICT (membership_id,module_key) DO UPDATE
    SET can_view=EXCLUDED.can_view,can_create=EXCLUDED.can_create,
      can_edit=false,can_delete=false,can_approve=EXCLUDED.can_approve;
  ELSE
    DELETE FROM public.business_member_permissions
    WHERE business_id=p_business_id AND membership_id=p_membership_id AND module_key='purchasing';
  END IF;

  IF v_changed THEN
    INSERT INTO public.business_access_audit(
      business_id,actor_user_id,target_user_id,action,details
    ) VALUES (
      p_business_id,p_actor_user_id,v_target.user_id,'purchasing_permissions_updated',
      jsonb_build_object('reason',btrim(p_reason),'before',v_before,'after',v_after)
    );
  END IF;
  RETURN jsonb_build_object(
    'membership_id',p_membership_id,'module_key','purchasing',
    'can_create',p_can_create,'can_approve',p_can_approve,'changed',v_changed
  );
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_manage_purchasing_permissions(uuid,uuid,uuid,boolean,boolean,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_manage_purchasing_permissions(uuid,uuid,uuid,boolean,boolean,text) TO service_role;

COMMENT ON FUNCTION public.aamaz_manage_purchasing_permissions(uuid,uuid,uuid,boolean,boolean,text) IS
  'Owner-managed additive purchase-order create and Admin approval permissions; never changes role or enables receipt posting.';
COMMENT ON FUNCTION public.aamaz_has_module_action_access(uuid,text,text) IS
  'Database action authorization; purchasing create/approve are per-member additions to their role group defaults.';

COMMIT;
