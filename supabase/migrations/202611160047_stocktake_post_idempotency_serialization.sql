-- Serialize posting attempts by tenant-scoped idempotency key before the
-- posting RPC checks for an existing event. This makes simultaneous retries
-- return the committed result instead of a misleading "already posted" error.
BEGIN;

ALTER FUNCTION public.aamaz_post_stocktake(uuid,uuid,text)
  RENAME TO aamaz_post_stocktake_unserialized;
REVOKE ALL ON FUNCTION public.aamaz_post_stocktake_unserialized(uuid,uuid,text)
  FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.aamaz_post_stocktake(
  p_business_id uuid,p_stocktake_id uuid,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Preserve the original backend permission gate before acquiring a lock.
  PERFORM public.aamaz_require_stocktake_actor(p_business_id,'approve',true);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_business_id::text||':stocktake-post-legacy:'||btrim(coalesce(p_idempotency_key,'')),0));
  RETURN public.aamaz_post_stocktake_unserialized(p_business_id,p_stocktake_id,p_idempotency_key);
END;
$$;
REVOKE ALL ON FUNCTION public.aamaz_post_stocktake(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_post_stocktake(uuid,uuid,text) TO authenticated;

ALTER FUNCTION public.aamaz_post_stocktake_v2(uuid,uuid,text)
  RENAME TO aamaz_post_stocktake_v2_unserialized;
REVOKE ALL ON FUNCTION public.aamaz_post_stocktake_v2_unserialized(uuid,uuid,text)
  FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.aamaz_post_stocktake_v2(
  p_business_id uuid,p_stocktake_id uuid,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- Validate the Owner/Admin authority before allowing the request to hold an
  -- idempotency lock. The underlying posting RPC repeats this check.
  PERFORM public.aamaz_stocktake_actor(p_business_id,'approve',true);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_business_id::text||':stocktake-post-v2:'||btrim(coalesce(p_idempotency_key,'')),0));
  RETURN public.aamaz_post_stocktake_v2_unserialized(p_business_id,p_stocktake_id,p_idempotency_key);
END;
$$;
REVOKE ALL ON FUNCTION public.aamaz_post_stocktake_v2(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_post_stocktake_v2(uuid,uuid,text) TO authenticated;

COMMIT;
