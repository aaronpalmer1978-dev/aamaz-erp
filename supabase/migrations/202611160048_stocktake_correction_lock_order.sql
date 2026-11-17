-- Avoid upgrading a business row lock after stocktake authorization has taken
-- a shared lock on that same row. The precheck is intentionally nonlocking;
-- the existing RPC repeats the authoritative check after this lock is held.
BEGIN;

ALTER FUNCTION public.aamaz_create_stocktake_correction(uuid,uuid,text,text)
  RENAME TO aamaz_create_stocktake_correction_unserialized;
REVOKE ALL ON FUNCTION public.aamaz_create_stocktake_correction_unserialized(uuid,uuid,text,text)
  FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.aamaz_create_stocktake_correction(
  p_business_id uuid,p_original_stocktake_id uuid,p_reason text,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid:=auth.uid();
  v_role text;
BEGIN
  -- Check the actor without row locks first, so unauthorized callers cannot
  -- hold the per-business serialization lock.
  SELECT m.role INTO v_role
  FROM public.business_memberships m
  JOIN public.businesses b ON b.id=m.business_id
  WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active AND b.is_active;

  IF v_actor IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'Active business membership required' USING ERRCODE='42501';
  END IF;
  IF v_role NOT IN ('owner','admin') THEN
    RAISE EXCEPTION 'Owner/Admin stocktake approval required' USING ERRCODE='42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','approve') THEN
    RAISE EXCEPTION 'Stocktake permission required' USING ERRCODE='42501';
  END IF;

  -- Requests in this tenant now serialize before the underlying RPC takes its
  -- authorization SHARE lock. This preserves its active-stocktake guard and
  -- all of its immutable correction/audit behavior without a lock upgrade.
  PERFORM 1 FROM public.businesses WHERE id=p_business_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business not found' USING ERRCODE='P0002';
  END IF;

  RETURN public.aamaz_create_stocktake_correction_unserialized(
    p_business_id,p_original_stocktake_id,p_reason,p_idempotency_key);
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_create_stocktake_correction(uuid,uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_stocktake_correction(uuid,uuid,text,text) TO authenticated;

COMMIT;
