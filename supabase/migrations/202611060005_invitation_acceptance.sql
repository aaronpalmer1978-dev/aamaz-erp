-- AAMAZ ERP Milestone 1.8: verified invitation acceptance.
-- Run after 202611060004_access_management_rpc.sql.
-- This function is callable only by the backend service role.
CREATE OR REPLACE FUNCTION public.aamaz_accept_invitation(
    p_invitation_id uuid,
    p_actor_user_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_invitation public.business_invitations%ROWTYPE;
    v_user_email text;
    v_confirmed timestamptz;
    v_business_active boolean;
    v_membership_id uuid;
    v_result jsonb;
BEGIN
    IF p_invitation_id IS NULL OR p_actor_user_id IS NULL THEN
        RAISE EXCEPTION 'Invalid acceptance request' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_invitation
    FROM public.business_invitations
    WHERE id = p_invitation_id
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Invitation not found' USING ERRCODE = 'P0002';
    END IF;

    IF v_invitation.status <> 'pending' THEN
        RAISE EXCEPTION 'Invitation is not pending' USING ERRCODE = '42501';
    END IF;
    IF v_invitation.expires_at <= now() THEN
        RAISE EXCEPTION 'Invitation expired' USING ERRCODE = '42501';
    END IF;

    SELECT lower(btrim(u.email)), u.email_confirmed_at
    INTO v_user_email, v_confirmed
    FROM auth.users AS u
    WHERE u.id = p_actor_user_id;
    IF NOT FOUND OR v_confirmed IS NULL
       OR v_user_email IS DISTINCT FROM lower(btrim(v_invitation.email)) THEN
        RAISE EXCEPTION 'Verified email does not match invitation' USING ERRCODE = '42501';
    END IF;

    SELECT b.is_active INTO v_business_active
    FROM public.businesses AS b
    WHERE b.id = v_invitation.business_id
    FOR SHARE;
    IF NOT FOUND OR NOT v_business_active THEN
        RAISE EXCEPTION 'Business unavailable' USING ERRCODE = '42501';
    END IF;

    -- No role upgrades, reactivation, or duplicate membership via invitations.
    IF EXISTS (
        SELECT 1 FROM public.business_memberships AS m
        WHERE m.business_id = v_invitation.business_id
          AND m.user_id = p_actor_user_id
    ) THEN
        RAISE EXCEPTION 'Membership already exists' USING ERRCODE = '23505';
    END IF;

    INSERT INTO public.business_memberships (business_id, user_id, role, is_active)
    VALUES (v_invitation.business_id, p_actor_user_id, v_invitation.proposed_role, true)
    RETURNING id INTO v_membership_id;

    UPDATE public.business_invitations
    SET status = 'accepted', accepted_by = p_actor_user_id,
        accepted_at = now(), updated_at = now()
    WHERE id = p_invitation_id;

    v_result := jsonb_build_object(
        'invitation_id', p_invitation_id,
        'business_id', v_invitation.business_id,
        'membership_id', v_membership_id,
        'role', v_invitation.proposed_role,
        'status', 'accepted'
    );

    INSERT INTO public.business_access_audit
        (business_id, actor_user_id, target_user_id, action, details)
    VALUES (v_invitation.business_id, p_actor_user_id, p_actor_user_id,
            'invitation_accept', jsonb_build_object('result', v_result));
    RETURN v_result;
END;
$function$;

REVOKE ALL ON FUNCTION public.aamaz_accept_invitation(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.aamaz_accept_invitation(uuid, uuid) FROM anon;
REVOKE ALL ON FUNCTION public.aamaz_accept_invitation(uuid, uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_accept_invitation(uuid, uuid) TO service_role;
