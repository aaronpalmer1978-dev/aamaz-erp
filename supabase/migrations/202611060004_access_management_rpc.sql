-- AAMAZ ERP Milestone 1.8: atomic, audited privileged access management.
-- Apply once after migration 202611060003. Invitations are records only;
-- email delivery and acceptance are NOT enabled by this migration.
BEGIN;
CREATE OR REPLACE FUNCTION public.aamaz_manage_access(
    p_business_id uuid, p_actor_user_id uuid, p_operation text, p_payload jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
    v_actor public.business_memberships%ROWTYPE;
    v_target public.business_memberships%ROWTYPE;
    v_invitation public.business_invitations%ROWTYPE;
    v_target_id uuid;
    v_role text;
    v_module text;
    v_email text;
    v_active boolean;
    v_result jsonb;
BEGIN
    -- RPC execution is restricted to service_role; the backend must validate
    -- the user's JWT and pass its verified subject as p_actor_user_id.
    SELECT m.* INTO v_actor FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id AND m.user_id = p_actor_user_id
      AND m.is_active AND b.is_active;
    IF NOT FOUND OR v_actor.role <> 'owner' THEN
        RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
    END IF;
    IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN
        RAISE EXCEPTION 'Invalid payload' USING ERRCODE = '22023';
    END IF;

    IF p_operation = 'invitation_create' THEN
        v_email := lower(btrim(p_payload->>'email'));
        v_role := p_payload->>'role';
        IF v_email IS NULL OR length(v_email) > 254
           OR v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
           OR v_role NOT IN ('admin','manager','staff','accountant','read_only') THEN
            RAISE EXCEPTION 'Invalid invitation' USING ERRCODE = '22023';
        END IF;
        IF EXISTS (
            SELECT 1 FROM auth.users u JOIN public.business_memberships m ON m.user_id = u.id
            WHERE m.business_id = p_business_id AND lower(u.email) = v_email
        ) THEN
            RAISE EXCEPTION 'User already has a membership' USING ERRCODE = '23505';
        END IF;
        -- Expired pending invitations must be marked expired to free unique index.
        UPDATE public.business_invitations SET status = 'expired'
        WHERE business_id = p_business_id AND lower(btrim(email)) = v_email
          AND status = 'pending' AND expires_at <= now();
        INSERT INTO public.business_invitations(business_id,email,proposed_role,invited_by)
        VALUES (p_business_id,v_email,v_role,p_actor_user_id)
        RETURNING * INTO v_invitation;
        v_result := jsonb_build_object('invitation_id',v_invitation.id,'status',v_invitation.status);

    ELSIF p_operation = 'invitation_revoke' THEN
        v_target_id := (p_payload->>'invitation_id')::uuid;
        UPDATE public.business_invitations SET status = 'revoked'
        WHERE id = v_target_id AND business_id = p_business_id AND status = 'pending'
        RETURNING * INTO v_invitation;
        IF NOT FOUND THEN RAISE EXCEPTION 'Pending invitation not found' USING ERRCODE = 'P0002'; END IF;
        v_result := jsonb_build_object('invitation_id',v_invitation.id,'status',v_invitation.status);

    ELSIF p_operation IN ('member_role','member_active','permission_set') THEN
        v_target_id := (p_payload->>'membership_id')::uuid;
        SELECT * INTO v_target FROM public.business_memberships
        WHERE id = v_target_id AND business_id = p_business_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Membership not found' USING ERRCODE = 'P0002'; END IF;
        IF v_target.role = 'owner' OR v_target.user_id = p_actor_user_id THEN
            RAISE EXCEPTION 'Owner and self-management are prohibited' USING ERRCODE = '42501';
        END IF;
        IF p_operation = 'member_role' THEN
            v_role := p_payload->>'role';
            IF v_role IS NULL OR v_role NOT IN ('admin','manager','staff','accountant','read_only') THEN
                RAISE EXCEPTION 'Invalid role' USING ERRCODE = '22023';
            END IF;
            UPDATE public.business_memberships SET role = v_role WHERE id = v_target_id;
            -- Remove overrides so the new role cannot inherit elevated rights.
            DELETE FROM public.business_member_permissions WHERE membership_id = v_target_id;
            v_result := jsonb_build_object('membership_id',v_target_id,'role',v_role);
        ELSIF p_operation = 'member_active' THEN
            IF jsonb_typeof(p_payload->'is_active') IS DISTINCT FROM 'boolean' THEN
                RAISE EXCEPTION 'is_active must be boolean' USING ERRCODE = '22023';
            END IF;
            v_active := (p_payload->>'is_active')::boolean;
            UPDATE public.business_memberships SET is_active = v_active WHERE id = v_target_id;
            v_result := jsonb_build_object('membership_id',v_target_id,'is_active',v_active);
        ELSE
            v_module := p_payload->>'module_key';
            IF v_module IS NULL OR v_module NOT IN (
                'dashboard','sales_markets','production','inventory_products',
                'finance_accounting','business_intelligence','administration','roster'
            ) THEN RAISE EXCEPTION 'Invalid module' USING ERRCODE = '22023'; END IF;
            IF jsonb_typeof(p_payload->'permissions') IS DISTINCT FROM 'object' OR
                (SELECT count(*) FROM jsonb_object_keys(p_payload->'permissions')) <> 5 OR
                EXISTS (SELECT 1 FROM jsonb_each(p_payload->'permissions') x
                    WHERE x.key NOT IN ('can_view','can_create','can_edit','can_delete','can_approve')
                       OR jsonb_typeof(x.value) <> 'boolean') THEN
                RAISE EXCEPTION 'Five boolean permissions required' USING ERRCODE = '22023';
            END IF;
            -- Until all business endpoints enforce per-action checks, no
            -- non-owner may receive write/approval permissions.
            IF (p_payload->'permissions'->>'can_create')::boolean OR
               (p_payload->'permissions'->>'can_edit')::boolean OR
               (p_payload->'permissions'->>'can_delete')::boolean OR
               (p_payload->'permissions'->>'can_approve')::boolean THEN
                RAISE EXCEPTION 'Write permissions not enabled yet' USING ERRCODE = '42501';
            END IF;
            INSERT INTO public.business_member_permissions(
                business_id,membership_id,module_key,can_view,can_create,can_edit,can_delete,can_approve
            ) VALUES (
                p_business_id,v_target_id,v_module,
                (p_payload->'permissions'->>'can_view')::boolean,false,false,false,false
            ) ON CONFLICT (membership_id,module_key) DO UPDATE
            SET can_view = EXCLUDED.can_view,can_create = false,can_edit = false,
                can_delete = false,can_approve = false;
            v_result := jsonb_build_object('membership_id',v_target_id,'module_key',v_module);
        END IF;
    ELSE
        RAISE EXCEPTION 'Unsupported operation' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.business_access_audit(business_id,actor_user_id,target_user_id,action,details)
    VALUES (p_business_id,p_actor_user_id,
        CASE WHEN p_operation LIKE 'member_%' OR p_operation = 'permission_set'
             THEN v_target.user_id ELSE NULL END,
        p_operation, jsonb_build_object('request',p_payload,'result',v_result));
    RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION public.aamaz_manage_access(uuid,uuid,text,jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_manage_access(uuid,uuid,text,jsonb) TO service_role;
COMMIT;
