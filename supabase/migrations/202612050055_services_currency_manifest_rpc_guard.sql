-- Services fail-closed parity with the C1/Core pinned currency manifest verifier.
-- Forward-only correction for the three already-callable fixed-price RPCs.
-- Migration 053 remains unchanged; this migration adds no new currency policy.
BEGIN;

CREATE OR REPLACE FUNCTION public.aamaz_save_business_service_price(
  p_business_id uuid,
  p_service_id uuid,
  p_effective_on date,
  p_amount text,
  p_reason text,
  p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_currency_code text;
  v_currency_scale integer;
  v_reason text := btrim(coalesce(p_reason,''));
  v_key text := btrim(coalesce(p_idempotency_key,''));
  v_amount numeric(18,6);
  v_amount_text text;
  v_fingerprint text;
  v_existing public.business_service_price_versions%ROWTYPE;
  v_current public.business_service_price_versions%ROWTYPE;
  v_terminal_count integer;
  v_any_count integer;
  v_new public.business_service_price_versions%ROWTYPE;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=v_actor
      AND m.is_active=true AND b.is_active=true
  ) THEN
    RAISE EXCEPTION 'Active business membership required' USING ERRCODE='42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','edit') THEN
    RAISE EXCEPTION 'Service price edit permission required' USING ERRCODE='42501';
  END IF;
  IF p_service_id IS NULL OR p_effective_on IS NULL OR p_amount IS NULL
     OR length(v_reason) NOT BETWEEN 3 AND 500 OR length(v_key) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid service price request' USING ERRCODE='22023';
  END IF;
  SELECT b.currency_code INTO v_currency_code FROM public.businesses b
  WHERE b.id=p_business_id AND b.is_active=true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business currency configuration unavailable' USING ERRCODE='23514';
  END IF;
  v_currency_scale := public.aamaz_core_currency_scale(
    '1.0.0','ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf',v_currency_code
  );
  IF p_amount !~ '^(0|[1-9][0-9]*)(\.[0-9]{1,2})?$' THEN
    RAISE EXCEPTION 'Invalid service price amount' USING ERRCODE='22023';
  END IF;
  v_amount := p_amount::numeric;
  IF v_amount < 0 OR v_amount > 999999999999.999999
     OR v_amount <> round(v_amount,v_currency_scale) THEN
    RAISE EXCEPTION 'Invalid service price amount' USING ERRCODE='22023';
  END IF;
  v_amount_text := to_char(v_amount,'FM999999999999990.00');

  PERFORM pg_advisory_xact_lock(hashtextextended(
    p_business_id::text || ':' || p_service_id::text || ':' || p_effective_on::text,0
  ));

  SELECT * INTO v_existing FROM public.business_service_price_versions p
  WHERE p.business_id=p_business_id AND p.idempotency_key=v_key;
  IF FOUND THEN
    v_fingerprint := md5(jsonb_build_object(
      'business_id',p_business_id,'service_id',p_service_id,'effective_on',p_effective_on,
      'amount',v_amount_text,'currency_code',v_currency_code,'currency_scale',v_currency_scale,'reason',v_reason
    )::text);
    IF v_existing.request_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'Idempotency key conflicts with prior service price' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object('price',jsonb_build_object(
      'id',v_existing.id,'service_id',v_existing.service_id,'effective_on',v_existing.effective_on,
      'amount',to_char(v_existing.amount,'FM999999999999990.00'),
      'currency_code',v_existing.currency_code,'currency_scale',v_existing.currency_scale,
      'price_basis',v_existing.price_basis,'supersedes_price_id',v_existing.supersedes_price_id,
      'reason',v_existing.reason,'created_at',v_existing.created_at
    ),'replayed',true);
  END IF;

  IF p_effective_on < CURRENT_DATE THEN
    RAISE EXCEPTION 'Backdated service prices are not allowed' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.business_services s
    WHERE s.business_id=p_business_id AND s.id=p_service_id AND s.is_active=true
  ) THEN
    RAISE EXCEPTION 'Active service not found' USING ERRCODE='P0002';
  END IF;

  SELECT count(*) INTO v_any_count FROM public.business_service_price_versions p
  WHERE p.business_id=p_business_id AND p.service_id=p_service_id AND p.effective_on=p_effective_on;
  SELECT count(*) INTO v_terminal_count FROM public.business_service_price_versions p
  WHERE p.business_id=p_business_id AND p.service_id=p_service_id AND p.effective_on=p_effective_on
    AND NOT EXISTS (
      SELECT 1 FROM public.business_service_price_versions child
      WHERE child.business_id=p.business_id AND child.supersedes_price_id=p.id
    );
  IF v_terminal_count > 1 OR (v_any_count > 0 AND v_terminal_count <> 1) THEN
    RAISE EXCEPTION 'Service price history is ambiguous' USING ERRCODE='55000';
  END IF;
  IF v_terminal_count=1 THEN
    SELECT p.* INTO v_current FROM public.business_service_price_versions p
    WHERE p.business_id=p_business_id AND p.service_id=p_service_id AND p.effective_on=p_effective_on
      AND NOT EXISTS (
        SELECT 1 FROM public.business_service_price_versions child
        WHERE child.business_id=p.business_id AND child.supersedes_price_id=p.id
      )
    FOR UPDATE;
  END IF;
  v_fingerprint := md5(jsonb_build_object(
    'business_id',p_business_id,'service_id',p_service_id,'effective_on',p_effective_on,
    'amount',v_amount_text,'currency_code',v_currency_code,'currency_scale',v_currency_scale,'reason',v_reason
  )::text);
  INSERT INTO public.business_service_price_versions(
    business_id,service_id,effective_on,amount,currency_code,currency_scale,price_basis,
    reason,supersedes_price_id,idempotency_key,request_fingerprint,created_by
  ) VALUES (
    p_business_id,p_service_id,p_effective_on,v_amount,v_currency_code,v_currency_scale,'fixed',
    v_reason,v_current.id,v_key,v_fingerprint,v_actor
  ) RETURNING * INTO v_new;
  RETURN jsonb_build_object('price',jsonb_build_object(
    'id',v_new.id,'service_id',v_new.service_id,'effective_on',v_new.effective_on,
    'amount',to_char(v_new.amount,'FM999999999999990.00'),
    'currency_code',v_new.currency_code,'currency_scale',v_new.currency_scale,
    'price_basis',v_new.price_basis,'supersedes_price_id',v_new.supersedes_price_id,
    'reason',v_new.reason,'created_at',v_new.created_at
  ),'replayed',false);
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_list_business_services_for_pos(
  p_business_id uuid,
  p_as_of date,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_currency_code text;
  v_currency_scale integer;
  v_result jsonb;
BEGIN
  IF NOT public.aamaz_has_module_view_access(p_business_id,'sales_markets') THEN
    RAISE EXCEPTION 'Market service discovery permission required' USING ERRCODE='42501';
  END IF;
  IF p_as_of IS NULL OR p_limit NOT BETWEEN 1 AND 200 OR p_offset < 0 THEN
    RAISE EXCEPTION 'Invalid service discovery request' USING ERRCODE='22023';
  END IF;
  SELECT b.currency_code INTO v_currency_code FROM public.businesses b
  WHERE b.id=p_business_id AND b.is_active=true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active business unavailable' USING ERRCODE='P0002';
  END IF;
  BEGIN
    v_currency_scale := public.aamaz_core_currency_scale(
      '1.0.0','ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf',v_currency_code
    );
  EXCEPTION WHEN SQLSTATE '22023' THEN
    -- Unsupported tenant currency has no price eligibility; metadata-integrity errors still raise.
    v_currency_scale := NULL;
  END;
  WITH visible AS (
    SELECT s.id,s.service_code,s.service_name,s.description,s.category,s.is_active,s.visibility,
      p.id AS price_id,p.effective_on,p.amount,p.currency_code,p.currency_scale,p.price_basis
    FROM public.business_services s
    LEFT JOIN LATERAL (
      SELECT v.* FROM public.business_service_price_versions v
      WHERE v.business_id=s.business_id AND v.service_id=s.id AND v.effective_on<=p_as_of
        AND NOT EXISTS (
          SELECT 1 FROM public.business_service_price_versions child
          WHERE child.business_id=v.business_id AND child.supersedes_price_id=v.id
        )
      ORDER BY v.effective_on DESC,v.created_at DESC,v.id DESC
      LIMIT 1
    ) p ON true
    WHERE s.business_id=p_business_id AND s.is_active=true AND s.visibility='point_of_sale'
    ORDER BY s.service_name,s.id
    OFFSET p_offset LIMIT p_limit+1
  ), page AS (
    SELECT * FROM visible ORDER BY service_name,id LIMIT p_limit
  )
  SELECT jsonb_build_object(
    'services',coalesce(jsonb_agg(jsonb_build_object(
      'id',page.id,'service_code',page.service_code,'service_name',page.service_name,
      'description',page.description,'category',page.category,'is_active',page.is_active,
      'visibility',page.visibility,
      'pricing_status',CASE WHEN v_currency_scale IS NOT NULL
        AND page.price_id IS NOT NULL AND page.currency_code=v_currency_code
        AND page.currency_scale=v_currency_scale AND page.price_basis='fixed'
        THEN 'fixed_price' ELSE 'quote_required' END,
      'price',CASE WHEN v_currency_scale IS NOT NULL
        AND page.price_id IS NOT NULL AND page.currency_code=v_currency_code
        AND page.currency_scale=v_currency_scale AND page.price_basis='fixed'
        THEN jsonb_build_object(
          'id',page.price_id,'effective_on',page.effective_on,
          'amount',to_char(page.amount,'FM999999999999990.00'),
          'currency_code',page.currency_code,'currency_scale',page.currency_scale,
          'price_basis','fixed'
        ) ELSE NULL END
    ) ORDER BY page.service_name,page.id),'[]'::jsonb),
    'limit',p_limit,'offset',p_offset,'has_more',(SELECT count(*)>p_limit FROM visible)
  ) INTO v_result FROM page;
  RETURN v_result;
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_get_effective_business_service_price(
  p_business_id uuid,
  p_service_id uuid,
  p_as_of date
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_currency_code text;
  v_currency_scale integer;
  v_effective_on date;
  v_any_count integer;
  v_terminal_count integer;
  v_price public.business_service_price_versions%ROWTYPE;
BEGIN
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products') THEN
    RAISE EXCEPTION 'Service price view permission required' USING ERRCODE='42501';
  END IF;
  IF p_as_of IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_services s
    WHERE s.business_id=p_business_id AND s.id=p_service_id
  ) THEN
    RAISE EXCEPTION 'Service not found' USING ERRCODE='P0002';
  END IF;
  SELECT b.currency_code INTO v_currency_code FROM public.businesses b
  WHERE b.id=p_business_id AND b.is_active=true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business currency configuration unavailable' USING ERRCODE='23514';
  END IF;
  BEGIN
    v_currency_scale := public.aamaz_core_currency_scale(
      '1.0.0','ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf',v_currency_code
    );
  EXCEPTION WHEN SQLSTATE '22023' THEN
    -- Unsupported tenant currency has no price eligibility; metadata-integrity errors still raise.
    v_currency_scale := NULL;
  END;
  SELECT max(p.effective_on) INTO v_effective_on FROM public.business_service_price_versions p
  WHERE p.business_id=p_business_id AND p.service_id=p_service_id AND p.effective_on<=p_as_of;
  IF v_effective_on IS NULL OR v_currency_scale IS NULL THEN
    RETURN jsonb_build_object('price',NULL,'pricing_status','quote_required','as_of',p_as_of);
  END IF;
  SELECT count(*) INTO v_any_count FROM public.business_service_price_versions p
  WHERE p.business_id=p_business_id AND p.service_id=p_service_id AND p.effective_on=v_effective_on;
  SELECT count(*) INTO v_terminal_count FROM public.business_service_price_versions p
  WHERE p.business_id=p_business_id AND p.service_id=p_service_id AND p.effective_on=v_effective_on
    AND NOT EXISTS (
      SELECT 1 FROM public.business_service_price_versions child
      WHERE child.business_id=p.business_id AND child.supersedes_price_id=p.id
    );
  IF v_terminal_count<>1 OR v_any_count=0 THEN
    RAISE EXCEPTION 'Service price history is ambiguous' USING ERRCODE='55000';
  END IF;
  SELECT p.* INTO v_price FROM public.business_service_price_versions p
  WHERE p.business_id=p_business_id AND p.service_id=p_service_id AND p.effective_on=v_effective_on
    AND NOT EXISTS (
      SELECT 1 FROM public.business_service_price_versions child
      WHERE child.business_id=p.business_id AND child.supersedes_price_id=p.id
    );
  IF v_price.currency_code<>v_currency_code OR v_price.currency_scale<>v_currency_scale
     OR v_price.price_basis<>'fixed' THEN
    RETURN jsonb_build_object('price',NULL,'pricing_status','quote_required','as_of',p_as_of);
  END IF;
  RETURN jsonb_build_object(
    'price',jsonb_build_object(
      'id',v_price.id,'effective_on',v_price.effective_on,
      'amount',to_char(v_price.amount,'FM999999999999990.00'),
      'currency_code',v_price.currency_code,'currency_scale',v_price.currency_scale,
      'price_basis','fixed'
    ),'pricing_status','fixed_price','as_of',p_as_of
  );
END;
$$;

COMMENT ON FUNCTION public.aamaz_save_business_service_price(uuid,uuid,date,text,text,text) IS
  'Creates or replays an immutable fixed-price revision only when the Core-pinned currency manifest verifies.';
COMMENT ON FUNCTION public.aamaz_list_business_services_for_pos(uuid,date,integer,integer) IS
  'Read-only POS Services projection; current currency eligibility is validated against the Core-pinned manifest.';
COMMENT ON FUNCTION public.aamaz_get_effective_business_service_price(uuid,uuid,date) IS
  'Returns an effective fixed price only when currency metadata verifies and the immutable snapshot matches the tenant.';

COMMIT;
