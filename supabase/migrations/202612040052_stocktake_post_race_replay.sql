-- Make concurrent retries of one V2 stocktake post return the committed
-- posting, even when overlapping HTTP requests carry different retry keys.
-- Keep migration 051 immutable; serialize V2 calls with two tenant-scoped
-- advisory locks, then recheck the posted event after waiting for the lock.
BEGIN;

ALTER FUNCTION public.aamaz_post_stocktake_v2(uuid,uuid,text)
  RENAME TO aamaz_post_stocktake_v2_pre052;
REVOKE ALL ON FUNCTION public.aamaz_post_stocktake_v2_pre052(uuid,uuid,text)
  FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.aamaz_post_stocktake_v2(
  p_business_id uuid,p_stocktake_id uuid,p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_key text:=btrim(coalesce(p_idempotency_key,''));
  v_event_key text:='post-v2:'||btrim(coalesce(p_idempotency_key,''));
  v_event public.business_stocktake_events%ROWTYPE;
BEGIN
  -- Preserve the existing Owner/Admin approval gate before taking locks.
  PERFORM public.aamaz_stocktake_actor(p_business_id,'approve',true);
  IF length(v_key) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Idempotency key is required' USING ERRCODE='22023';
  END IF;

  -- Use the established key lock first, preserving cross-stocktake key
  -- collision behavior, then serialize all V2 posts for this stocktake.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_business_id::text||':stocktake-post-v2:'||v_key,0));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_business_id::text||':stocktake-post-v2-id:'||p_stocktake_id::text,0));

  -- Re-read after acquiring the locks. A concurrent transaction may have
  -- committed while this request waited; return its result rather than
  -- reaching the inner function's reviewed-status guard.
  SELECT e.* INTO v_event
  FROM public.business_stocktake_events e
  WHERE e.business_id=p_business_id AND e.idempotency_key=v_event_key;
  IF FOUND THEN
    IF v_event.event_type<>'posted' OR v_event.stocktake_id<>p_stocktake_id THEN
      RAISE EXCEPTION 'Stocktake post key was used for another request' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object(
      'stocktake_id',p_stocktake_id,'status','posted',
      'posted_lines',coalesce(jsonb_array_length(v_event.details->'movement_ids'),0),
      'replayed',true
    );
  END IF;

  -- A concurrent duplicate may have used another request key. The successful
  -- post remains the single authoritative result for this stocktake.
  SELECT e.* INTO v_event
  FROM public.business_stocktake_events e
  WHERE e.business_id=p_business_id
    AND e.stocktake_id=p_stocktake_id
    AND e.event_type='posted'
  ORDER BY e.id
  LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'stocktake_id',p_stocktake_id,'status','posted',
      'posted_lines',coalesce(jsonb_array_length(v_event.details->'movement_ids'),0),
      'replayed',true
    );
  END IF;

  RETURN public.aamaz_post_stocktake_v2_pre052(
    p_business_id,p_stocktake_id,p_idempotency_key
  );
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_post_stocktake_v2(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_post_stocktake_v2(uuid,uuid,text) TO authenticated;

COMMIT;
