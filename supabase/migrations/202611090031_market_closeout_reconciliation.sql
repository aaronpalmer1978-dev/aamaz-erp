-- Market reconciliation closeout records cash, EFTPOS, fees and variance only.
-- It creates no payment, bank, GST or accounting posting.
BEGIN;

ALTER TABLE public.business_market_events
  ADD COLUMN closed_at timestamptz,
  ADD COLUMN closed_by uuid,
  ADD CONSTRAINT business_market_event_closed_actor_check
    CHECK ((status='closed' AND closed_at IS NOT NULL AND closed_by IS NOT NULL)
      OR (status<>'closed' AND closed_at IS NULL AND closed_by IS NULL));

ALTER TABLE public.business_market_event_log
  DROP CONSTRAINT business_market_event_log_event_type_check,
  ADD CONSTRAINT business_market_event_log_event_type_check
    CHECK (event_type IN (
      'event_created','stock_reserved','sale_recorded','sale_approved','sale_rejected','event_closed'
    ));

CREATE TABLE public.business_market_reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  event_id uuid NOT NULL,
  reported_sales numeric(14,2) NOT NULL CHECK (reported_sales >= 0),
  cash_takings numeric(14,2) NOT NULL CHECK (cash_takings >= 0),
  eftpos_takings numeric(14,2) NOT NULL CHECK (eftpos_takings >= 0),
  eftpos_fees numeric(14,2) NOT NULL CHECK (eftpos_fees >= 0 AND eftpos_fees <= eftpos_takings),
  variance_amount numeric(14,2) NOT NULL,
  variance_reason text,
  close_reason text NOT NULL CHECK (close_reason=btrim(close_reason) AND length(close_reason) BETWEEN 3 AND 500),
  idempotency_key text NOT NULL CHECK (idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 100),
  request_fingerprint text NOT NULL CHECK (length(request_fingerprint)=32),
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (variance_amount=reported_sales-cash_takings-eftpos_takings),
  CHECK (variance_amount=0 OR (variance_reason IS NOT NULL AND variance_reason=btrim(variance_reason) AND length(variance_reason) BETWEEN 3 AND 500)),
  UNIQUE (business_id,id),
  UNIQUE (business_id,event_id),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,event_id) REFERENCES public.business_market_events(business_id,id) ON DELETE RESTRICT
);
CREATE INDEX idx_market_reconciliations_created
  ON public.business_market_reconciliations(business_id,created_at DESC);

CREATE FUNCTION public.aamaz_close_market_event(
  p_business_id uuid,
  p_event_id uuid,
  p_reported_sales numeric,
  p_cash_takings numeric,
  p_eftpos_takings numeric,
  p_eftpos_fees numeric,
  p_variance_reason text,
  p_close_reason text,
  p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_event public.business_market_events%ROWTYPE;
  v_existing public.business_market_reconciliations%ROWTYPE;
  v_new public.business_market_reconciliations%ROWTYPE;
  v_variance numeric(14,2);
  v_reason text := nullif(btrim(p_variance_reason),'');
  v_close_reason text := nullif(btrim(p_close_reason),'');
  v_key text := nullif(btrim(p_idempotency_key),'');
  v_fingerprint text;
  v_details jsonb;
  v_result jsonb;
BEGIN
  IF v_actor IS NULL OR p_business_id IS NULL OR p_event_id IS NULL THEN
    RAISE EXCEPTION 'Active business and user context required' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.role='owner'
      AND m.is_active=true AND b.is_active=true
  ) THEN RAISE EXCEPTION 'Active owner required to close market events' USING ERRCODE='42501'; END IF;
  IF NOT public.aamaz_market_posting_is_enabled(p_business_id) THEN
    RAISE EXCEPTION 'Market posting is disabled' USING ERRCODE='55000';
  END IF;
  IF p_reported_sales IS NULL OR p_cash_takings IS NULL OR p_eftpos_takings IS NULL OR p_eftpos_fees IS NULL
    OR p_reported_sales<0 OR p_cash_takings<0 OR p_eftpos_takings<0 OR p_eftpos_fees<0
    OR p_reported_sales<>round(p_reported_sales,2) OR p_cash_takings<>round(p_cash_takings,2)
    OR p_eftpos_takings<>round(p_eftpos_takings,2) OR p_eftpos_fees<>round(p_eftpos_fees,2)
    OR p_eftpos_fees>p_eftpos_takings
    OR p_reported_sales>999999999999.99 OR p_cash_takings>999999999999.99
    OR p_eftpos_takings>999999999999.99 OR p_eftpos_fees>999999999999.99 THEN
    RAISE EXCEPTION 'Market totals must be non-negative AUD amounts to two decimal places and fees cannot exceed EFTPOS takings' USING ERRCODE='22023';
  END IF;
  IF v_key IS NULL OR length(v_key)>100 OR v_close_reason IS NULL OR length(v_close_reason)<3 OR length(v_close_reason)>500 THEN
    RAISE EXCEPTION 'A valid idempotency key and close reason are required' USING ERRCODE='22023';
  END IF;
  v_variance:=p_reported_sales-p_cash_takings-p_eftpos_takings;
  IF v_variance<>0 AND (v_reason IS NULL OR length(v_reason)<3 OR length(v_reason)>500) THEN
    RAISE EXCEPTION 'Explain a non-zero market takings variance' USING ERRCODE='22023';
  END IF;
  v_fingerprint:=md5(jsonb_build_object(
    'business_id',p_business_id,'event_id',p_event_id,'reported_sales',p_reported_sales,
    'cash_takings',p_cash_takings,'eftpos_takings',p_eftpos_takings,'eftpos_fees',p_eftpos_fees,
    'variance_reason',v_reason,'close_reason',v_close_reason
  )::text);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_business_id::text||':'||p_event_id::text,0));
  SELECT * INTO v_existing FROM public.business_market_reconciliations
    WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing.request_fingerprint<>v_fingerprint THEN
      RAISE EXCEPTION 'Idempotency key was used for different market closeout content' USING ERRCODE='23505';
    END IF;
    v_result:=jsonb_build_object(
      'id',v_existing.id,'business_id',v_existing.business_id,'event_id',v_existing.event_id,
      'reported_sales',v_existing.reported_sales::text,'cash_takings',v_existing.cash_takings::text,
      'eftpos_takings',v_existing.eftpos_takings::text,'eftpos_fees',v_existing.eftpos_fees::text,
      'variance_amount',v_existing.variance_amount::text,'variance_reason',v_existing.variance_reason,
      'close_reason',v_existing.close_reason,'created_by',v_existing.created_by,'created_at',v_existing.created_at
    );
    RETURN jsonb_build_object('reconciliation',v_result,'replayed',true);
  END IF;
  SELECT * INTO v_event FROM public.business_market_events
    WHERE business_id=p_business_id AND id=p_event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Market event not found' USING ERRCODE='P0002'; END IF;
  IF v_event.status<>'open' THEN RAISE EXCEPTION 'Only an open market event can be closed' USING ERRCODE='55000'; END IF;
  IF EXISTS (SELECT 1 FROM public.business_market_sales s
      WHERE s.business_id=p_business_id AND s.event_id=p_event_id AND s.status='pending') THEN
    RAISE EXCEPTION 'Review every pending sale before closing this event' USING ERRCODE='55000';
  END IF;

  INSERT INTO public.business_market_reconciliations(
    business_id,event_id,reported_sales,cash_takings,eftpos_takings,eftpos_fees,
    variance_amount,variance_reason,close_reason,idempotency_key,request_fingerprint,created_by
  ) VALUES (
    p_business_id,p_event_id,p_reported_sales,p_cash_takings,p_eftpos_takings,p_eftpos_fees,
    v_variance,v_reason,v_close_reason,v_key,v_fingerprint,v_actor
  ) RETURNING * INTO v_new;
  UPDATE public.business_market_event_allocations a
    SET released_quantity=a.reserved_quantity-a.sold_quantity,
        updated_at=statement_timestamp()
    WHERE a.business_id=p_business_id AND a.event_id=p_event_id;
  UPDATE public.business_market_events e SET status='closed',closed_at=statement_timestamp(),closed_by=v_actor
    WHERE e.business_id=p_business_id AND e.id=p_event_id;
  v_details:=jsonb_build_object(
    'reconciliation_id',v_new.id,'reported_sales',v_new.reported_sales::text,
    'cash_takings',v_new.cash_takings::text,'eftpos_takings',v_new.eftpos_takings::text,
    'eftpos_fees',v_new.eftpos_fees::text,'net_eftpos', (v_new.eftpos_takings-v_new.eftpos_fees)::text,
    'variance_amount',v_new.variance_amount::text,'variance_reason',v_new.variance_reason,
    'close_reason',v_new.close_reason,'releases_unused_event_reservations',true
  );
  INSERT INTO public.business_market_event_log(
    business_id,event_id,event_type,idempotency_key,details,actor_user_id
  ) VALUES (p_business_id,p_event_id,'event_closed','closeout:'||v_key,v_details,v_actor);
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (p_business_id,v_actor,'market_event',p_event_id,'market_event_closed',v_details);
  v_result:=jsonb_build_object(
    'id',v_new.id,'business_id',v_new.business_id,'event_id',v_new.event_id,
    'reported_sales',v_new.reported_sales::text,'cash_takings',v_new.cash_takings::text,
    'eftpos_takings',v_new.eftpos_takings::text,'eftpos_fees',v_new.eftpos_fees::text,
    'variance_amount',v_new.variance_amount::text,'variance_reason',v_new.variance_reason,
    'close_reason',v_new.close_reason,'created_by',v_new.created_by,'created_at',v_new.created_at
  );
  RETURN jsonb_build_object('reconciliation',v_result,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_market_event_close_state_only()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP='DELETE' THEN
    RAISE EXCEPTION 'Market event can only be closed through its audited closeout RPC' USING ERRCODE='42501';
  END IF;
  IF NEW.business_id IS DISTINCT FROM OLD.business_id
    OR NEW.id IS DISTINCT FROM OLD.id
    OR NEW.event_name IS DISTINCT FROM OLD.event_name
    OR NEW.event_date IS DISTINCT FROM OLD.event_date
    OR NEW.venue IS DISTINCT FROM OLD.venue
    OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
    OR NEW.created_by IS DISTINCT FROM OLD.created_by
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
    OR OLD.status<>'open' OR NEW.status<>'closed'
    OR OLD.closed_at IS NOT NULL OR OLD.closed_by IS NOT NULL
    OR NEW.closed_at IS NULL OR NEW.closed_by IS NULL THEN
    RAISE EXCEPTION 'Market event can only be closed through its audited closeout RPC' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER trg_market_event_identity_immutable ON public.business_market_events;
CREATE TRIGGER trg_market_event_identity_immutable BEFORE UPDATE OR DELETE ON public.business_market_events
  FOR EACH ROW EXECUTE FUNCTION public.aamaz_market_event_close_state_only();

CREATE FUNCTION public.aamaz_reject_market_reconciliation_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Market closeout history is immutable' USING ERRCODE='42501';
END;
$$;
CREATE TRIGGER trg_market_reconciliation_immutable
  BEFORE UPDATE OR DELETE ON public.business_market_reconciliations
  FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_market_reconciliation_mutation();

ALTER TABLE public.business_market_reconciliations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_market_reconciliations FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_market_reconciliations TO authenticated;
CREATE POLICY market_reconciliation_read ON public.business_market_reconciliations FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'sales_markets'));

REVOKE ALL ON FUNCTION public.aamaz_close_market_event(uuid,uuid,numeric,numeric,numeric,numeric,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_close_market_event(uuid,uuid,numeric,numeric,numeric,numeric,text,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_market_reconciliation_mutation() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_market_event_close_state_only() FROM PUBLIC,anon,authenticated;

COMMENT ON TABLE public.business_market_reconciliations IS
  'Immutable non-posting market closeout totals. This records cash, EFTPOS, fees and explained variance; it is not a payment, bank settlement or accounting entry.';
COMMENT ON FUNCTION public.aamaz_close_market_event(uuid,uuid,numeric,numeric,numeric,numeric,text,text,text) IS
  'Owner-only market closeout. Requires all sale entries reviewed, records cash/EFTPOS/fees/variance, releases unused event reservations atomically, and creates no accounting posting.';

COMMIT;
