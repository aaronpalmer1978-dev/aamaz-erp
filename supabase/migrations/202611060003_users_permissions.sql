-- AAMAZ ERP Milestone 1.8: users and permissions foundation
-- Run AFTER 202611060001 and 202611060002. Execute once in Supabase SQL Editor.
BEGIN;

-- Extend roles without replacing existing memberships.
ALTER TABLE public.business_memberships
  DROP CONSTRAINT IF EXISTS business_memberships_role_check;
ALTER TABLE public.business_memberships
  ADD CONSTRAINT business_memberships_role_check
  CHECK (role IN ('owner','admin','manager','staff','accountant','read_only'));

-- Explicit permission overrides. Missing row means use server-defined role defaults;
-- never interpret missing permissions as automatic unrestricted access.
CREATE TABLE public.business_member_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  membership_id uuid NOT NULL REFERENCES public.business_memberships(id) ON DELETE CASCADE,
  module_key text NOT NULL CHECK (module_key IN (
    'dashboard','sales_markets','production','inventory_products',
    'finance_accounting','business_intelligence','administration','roster'
  )),
  can_view boolean NOT NULL DEFAULT false,
  can_create boolean NOT NULL DEFAULT false,
  can_edit boolean NOT NULL DEFAULT false,
  can_delete boolean NOT NULL DEFAULT false,
  can_approve boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (membership_id, module_key)
);
CREATE INDEX idx_member_permissions_business ON public.business_member_permissions(business_id);
CREATE TRIGGER trg_member_permissions_updated BEFORE UPDATE ON public.business_member_permissions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_set_updated_at();

-- Ensure a permission record cannot be attached to a membership in another business.
CREATE FUNCTION public.aamaz_validate_permission_membership()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    WHERE m.id = NEW.membership_id AND m.business_id = NEW.business_id
  ) THEN
    RAISE EXCEPTION 'Membership does not belong to business';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_validate_permission_membership
BEFORE INSERT OR UPDATE ON public.business_member_permissions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_permission_membership();

-- Invitation metadata only. Secure token generation, delivery, acceptance and
-- expiry enforcement must be implemented in the trusted backend later.
CREATE TABLE public.business_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  email text NOT NULL CHECK (length(btrim(email)) > 3),
  proposed_role text NOT NULL CHECK (proposed_role IN
    ('admin','manager','staff','accountant','read_only')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN
    ('pending','accepted','revoked','expired')),
  invited_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  accepted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_invitations_business_status ON public.business_invitations(business_id,status);
CREATE UNIQUE INDEX idx_invitations_one_pending_email
  ON public.business_invitations(business_id,lower(btrim(email)))
  WHERE status = 'pending';
CREATE TRIGGER trg_business_invitations_updated BEFORE UPDATE ON public.business_invitations
FOR EACH ROW EXECUTE FUNCTION public.aamaz_set_updated_at();

CREATE TABLE public.business_access_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  target_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_access_audit_business_created ON public.business_access_audit(business_id,created_at DESC);

-- SECURITY DEFINER avoids membership RLS recursion; only checks the caller's role.
CREATE FUNCTION public.aamaz_can_manage_users(p_business_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id
      AND m.user_id = (SELECT auth.uid())
      AND m.is_active = true AND b.is_active = true
      AND m.role IN ('owner','admin')
  );
$$;
REVOKE ALL ON FUNCTION public.aamaz_can_manage_users(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aamaz_can_manage_users(uuid) TO authenticated;

ALTER TABLE public.business_member_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_access_audit ENABLE ROW LEVEL SECURITY;

-- Read permissions only for the user's own membership or an owner/admin.
CREATE POLICY member_permissions_read ON public.business_member_permissions
FOR SELECT TO authenticated USING (
  public.aamaz_can_manage_users(business_id)
  OR EXISTS (
    SELECT 1 FROM public.business_memberships m
    WHERE m.id = membership_id AND m.user_id = (SELECT auth.uid()) AND m.is_active = true
  )
);
CREATE POLICY invitations_read_managers ON public.business_invitations
FOR SELECT TO authenticated USING (public.aamaz_can_manage_users(business_id));
CREATE POLICY access_audit_read_managers ON public.business_access_audit
FOR SELECT TO authenticated USING (public.aamaz_can_manage_users(business_id));

REVOKE ALL ON public.business_member_permissions, public.business_invitations,
  public.business_access_audit FROM anon, authenticated;
GRANT SELECT ON public.business_member_permissions, public.business_invitations,
  public.business_access_audit TO authenticated;
-- No INSERT/UPDATE/DELETE grants or policies for authenticated users.
-- Trusted backend must enforce owner protection, invitation lifecycle, permissions,
-- and audit writes before using privileged database credentials.
COMMIT;
