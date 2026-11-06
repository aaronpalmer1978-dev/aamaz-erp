-- AAMAZ ERP 1.9: additive, time-bounded VIEW access only.
-- Apply after 202611060010_user_profiles.sql.
-- Does not grant write/approval access or change permanent roles.
BEGIN;
CREATE TABLE public.business_temporary_access (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
 membership_id uuid NOT NULL REFERENCES public.business_memberships(id) ON DELETE CASCADE,
 grant_kind text NOT NULL CHECK (grant_kind IN ('role','permission')),
 temporary_role text CHECK (temporary_role IN ('admin','manager','staff','accountant','read_only')),
 module_key text CHECK (module_key IN ('dashboard','sales_markets','production','inventory_products','finance_accounting','business_intelligence','administration','roster')),
 starts_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 500),
 granted_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
 revoked_at timestamptz,
 revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT temporary_access_shape CHECK (
   (grant_kind='role' AND temporary_role IS NOT NULL AND module_key IS NULL) OR
   (grant_kind='permission' AND module_key IS NOT NULL AND temporary_role IS NULL)
 ),
 CONSTRAINT temporary_access_window CHECK (expires_at > starts_at AND expires_at <= starts_at + interval '30 days'),
 CONSTRAINT temporary_access_revocation CHECK ((revoked_at IS NULL) = (revoked_by IS NULL))
);
CREATE INDEX idx_temporary_access_member_window ON public.business_temporary_access(membership_id,starts_at,expires_at) WHERE revoked_at IS NULL;
CREATE INDEX idx_temporary_access_business_created ON public.business_temporary_access(business_id,created_at DESC);
CREATE OR REPLACE FUNCTION public.aamaz_validate_temporary_access_membership()
RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.business_memberships m WHERE m.id=NEW.membership_id AND m.business_id=NEW.business_id AND m.role <> 'owner') THEN
   RAISE EXCEPTION 'Invalid target membership' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END; $$;
CREATE TRIGGER trg_temporary_access_member BEFORE INSERT OR UPDATE ON public.business_temporary_access
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_temporary_access_membership();
ALTER TABLE public.business_temporary_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_temporary_access FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_temporary_access TO authenticated;
CREATE POLICY temporary_access_read ON public.business_temporary_access FOR SELECT TO authenticated
USING (public.aamaz_can_manage_users(business_id) OR EXISTS (
 SELECT 1 FROM public.business_memberships m WHERE m.id=membership_id AND m.user_id=(SELECT auth.uid()) AND m.is_active
));

-- Backend-only atomic audited writes. Actor identity must come from verified JWT.
CREATE OR REPLACE FUNCTION public.aamaz_manage_temporary_access(
 p_business_id uuid,p_actor_user_id uuid,p_operation text,p_payload jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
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
 SELECT m.* INTO v_actor FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
 WHERE m.business_id=p_business_id AND m.user_id=p_actor_user_id AND m.is_active AND b.is_active;
 IF NOT FOUND OR v_actor.role <> 'owner' THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload) <> 'object' THEN RAISE EXCEPTION 'Invalid payload' USING ERRCODE='22023'; END IF;
 IF p_operation='grant' THEN
   IF (SELECT count(*) FROM jsonb_object_keys(p_payload)) <> 7 OR
      EXISTS (SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN
      ('membership_id','grant_kind','temporary_role','module_key','starts_at','expires_at','reason')) THEN
      RAISE EXCEPTION 'Invalid grant fields' USING ERRCODE='22023';
   END IF;
   v_id := (p_payload->>'membership_id')::uuid;
   SELECT * INTO v_target FROM public.business_memberships WHERE id=v_id AND business_id=p_business_id FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Membership not found' USING ERRCODE='P0002'; END IF;
   IF NOT v_target.is_active OR v_target.role='owner' OR v_target.user_id=p_actor_user_id THEN
     RAISE EXCEPTION 'Target not eligible' USING ERRCODE='42501';
   END IF;
   v_kind := p_payload->>'grant_kind'; v_role := p_payload->>'temporary_role';
   v_module := p_payload->>'module_key'; v_reason := btrim(p_payload->>'reason');
   v_start := (p_payload->>'starts_at')::timestamptz;
   v_end := (p_payload->>'expires_at')::timestamptz;
   IF v_start IS NULL OR v_end IS NULL OR v_start < now() - interval '1 minute' OR
      v_end <= now() OR v_end <= v_start OR v_end > v_start + interval '30 days' OR
      v_reason IS NULL OR length(v_reason) NOT BETWEEN 3 AND 500 OR
      NOT ((v_kind='role' AND v_role IN ('admin','manager','staff','accountant','read_only') AND v_module IS NULL)
        OR (v_kind='permission' AND v_module IN ('dashboard','sales_markets','production','inventory_products',
          'finance_accounting','business_intelligence','administration','roster') AND v_role IS NULL)) THEN
      RAISE EXCEPTION 'Invalid temporary grant' USING ERRCODE='22023';
   END IF;
   INSERT INTO public.business_temporary_access(business_id,membership_id,grant_kind,temporary_role,module_key,starts_at,expires_at,reason,granted_by)
   VALUES (p_business_id,v_id,v_kind,v_role,v_module,v_start,v_end,v_reason,p_actor_user_id) RETURNING * INTO v_grant;
   v_result := jsonb_build_object('id',v_grant.id,'membership_id',v_id,'grant_kind',v_kind,'starts_at',v_start,'expires_at',v_end);
 ELSIF p_operation='revoke' THEN
   IF (SELECT count(*) FROM jsonb_object_keys(p_payload)) <> 1 OR NOT (p_payload ? 'grant_id') THEN
      RAISE EXCEPTION 'Invalid revoke fields' USING ERRCODE='22023'; END IF;
   v_id := (p_payload->>'grant_id')::uuid;
   SELECT * INTO v_grant FROM public.business_temporary_access WHERE id=v_id AND business_id=p_business_id FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Grant not found' USING ERRCODE='P0002'; END IF;
   IF v_grant.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'Already revoked' USING ERRCODE='22023'; END IF;
   UPDATE public.business_temporary_access SET revoked_at=now(),revoked_by=p_actor_user_id WHERE id=v_id;
   SELECT * INTO v_target FROM public.business_memberships WHERE id=v_grant.membership_id;
   v_result := jsonb_build_object('id',v_id,'revoked',true);
 ELSE RAISE EXCEPTION 'Unsupported operation' USING ERRCODE='22023'; END IF;
 INSERT INTO public.business_access_audit(business_id,actor_user_id,target_user_id,action,details)
 VALUES (p_business_id,p_actor_user_id,v_target.user_id,'temporary_access_'||p_operation,
 jsonb_build_object('request',p_payload,'result',v_result));
 RETURN v_result;
END; $$;
REVOKE ALL ON FUNCTION public.aamaz_manage_temporary_access(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_manage_temporary_access(uuid,uuid,text,jsonb) TO service_role;
COMMIT;
