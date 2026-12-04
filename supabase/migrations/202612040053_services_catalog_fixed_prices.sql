-- MarketNexa Services Catalog v1.0: fixed-price-only and tax-neutral.
-- Currency eligibility is pinned to Core manifest v1.0.0 (AUD/scale 2 only;
-- SHA-256 ce52b8358d1905949b354ba005caac320694e0c6878d76e1d0932d4d18414bdf).
-- No sales, checkout, tax, inventory, consumption, accounting, or posting effects.
BEGIN;

CREATE TABLE public.business_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  service_code text NOT NULL CHECK (
    service_code = btrim(service_code) AND length(service_code) BETWEEN 1 AND 64
  ),
  service_name text NOT NULL CHECK (
    service_name = btrim(service_name) AND length(service_name) BETWEEN 1 AND 160
  ),
  description text CHECK (
    description IS NULL OR (description = btrim(description) AND length(description) <= 2000)
  ),
  category text CHECK (category IS NULL OR (category = btrim(category) AND length(category) <= 100)),
  sub_category text CHECK (
    sub_category IS NULL OR (sub_category = btrim(sub_category) AND length(sub_category) <= 100)
  ),
  visibility text NOT NULL DEFAULT 'internal' CHECK (visibility IN ('internal','point_of_sale')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id)
);

CREATE UNIQUE INDEX idx_business_services_code_ci
  ON public.business_services(business_id,lower(btrim(service_code)));
CREATE INDEX idx_business_services_management
  ON public.business_services(business_id,service_name,id);
CREATE INDEX idx_business_services_pos
  ON public.business_services(business_id,service_name,id)
  WHERE is_active AND visibility='point_of_sale';

CREATE FUNCTION public.aamaz_track_business_service()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Service identity and tenant are immutable' USING ERRCODE='42501';
  END IF;
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.aamaz_audit_business_service()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_action text;
  v_before jsonb;
BEGIN
  IF TG_OP='INSERT' THEN
    v_action := 'service_created';
    v_before := NULL;
  ELSE
    v_action := CASE
      WHEN OLD.is_active AND NOT NEW.is_active THEN 'service_archived'
      WHEN NOT OLD.is_active AND NEW.is_active THEN 'service_reactivated'
      ELSE 'service_updated'
    END;
    v_before := jsonb_build_object(
      'service_code',OLD.service_code,'service_name',OLD.service_name,
      'description',OLD.description,'category',OLD.category,
      'sub_category',OLD.sub_category,'visibility',OLD.visibility,'is_active',OLD.is_active
    );
  END IF;
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    NEW.business_id,(SELECT auth.uid()),'service',NEW.id,v_action,
    jsonb_build_object(
      'before',v_before,
      'after',jsonb_build_object(
        'service_code',NEW.service_code,'service_name',NEW.service_name,
        'description',NEW.description,'category',NEW.category,
        'sub_category',NEW.sub_category,'visibility',NEW.visibility,'is_active',NEW.is_active
      )
    )
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_services_track
BEFORE UPDATE ON public.business_services
FOR EACH ROW EXECUTE FUNCTION public.aamaz_track_business_service();
CREATE TRIGGER trg_business_services_audit
AFTER INSERT OR UPDATE ON public.business_services
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_service();

CREATE TABLE public.business_service_price_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  service_id uuid NOT NULL,
  effective_on date NOT NULL,
  amount numeric(18,6) NOT NULL CHECK (amount >= 0),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  currency_scale smallint NOT NULL CHECK (currency_scale BETWEEN 0 AND 6),
  price_basis text NOT NULL DEFAULT 'fixed' CHECK (price_basis='fixed'),
  reason text NOT NULL CHECK (reason=btrim(reason) AND length(reason) BETWEEN 3 AND 500),
  supersedes_price_id uuid,
  idempotency_key text NOT NULL CHECK (
    idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120
  ),
  request_fingerprint text NOT NULL CHECK (length(request_fingerprint)=32),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,service_id)
    REFERENCES public.business_services(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,supersedes_price_id)
    REFERENCES public.business_service_price_versions(business_id,id) ON DELETE RESTRICT
);

CREATE UNIQUE INDEX idx_service_price_roots
  ON public.business_service_price_versions(business_id,service_id,effective_on)
  WHERE supersedes_price_id IS NULL;
CREATE UNIQUE INDEX idx_service_price_supersedes
  ON public.business_service_price_versions(business_id,supersedes_price_id)
  WHERE supersedes_price_id IS NOT NULL;
CREATE INDEX idx_service_price_history
  ON public.business_service_price_versions(business_id,service_id,effective_on DESC,created_at DESC,id DESC);

CREATE FUNCTION public.aamaz_reject_service_price_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Service price history is immutable; append a revision' USING ERRCODE='42501';
END;
$$;
CREATE TRIGGER trg_business_service_price_immutable
BEFORE UPDATE OR DELETE ON public.business_service_price_versions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_service_price_mutation();

CREATE FUNCTION public.aamaz_audit_business_service_price()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    NEW.business_id,NEW.created_by,'service_price',NEW.id,
    CASE WHEN NEW.supersedes_price_id IS NULL THEN 'service_price_created' ELSE 'service_price_revised' END,
    jsonb_build_object(
      'service_id',NEW.service_id,'effective_on',NEW.effective_on::text,
      'amount',NEW.amount::numeric(18,6)::text,'currency_code',NEW.currency_code,
      'currency_scale',NEW.currency_scale,'price_basis',NEW.price_basis,
      'supersedes_price_id',NEW.supersedes_price_id,'reason',NEW.reason
    )
  );
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_service_price_audit
AFTER INSERT ON public.business_service_price_versions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_service_price();

REVOKE ALL ON FUNCTION public.aamaz_track_business_service() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_business_service() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_service_price_mutation() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_business_service_price() FROM PUBLIC,anon,authenticated;

ALTER TABLE public.business_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_service_price_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_services,public.business_service_price_versions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_services,public.business_service_price_versions TO authenticated;
GRANT INSERT (business_id,service_code,service_name,description,category,sub_category,visibility,is_active)
  ON public.business_services TO authenticated;
GRANT UPDATE (service_code,service_name,description,category,sub_category,visibility,is_active)
  ON public.business_services TO authenticated;

CREATE POLICY business_services_read ON public.business_services
FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));
CREATE POLICY business_services_create ON public.business_services
FOR INSERT TO authenticated
WITH CHECK (public.aamaz_has_module_action_access(business_id,'inventory_products','create'));
CREATE POLICY business_services_edit ON public.business_services
FOR UPDATE TO authenticated
USING (public.aamaz_has_module_action_access(business_id,'inventory_products','edit'))
WITH CHECK (public.aamaz_has_module_action_access(business_id,'inventory_products','edit'));
CREATE POLICY service_price_history_read ON public.business_service_price_versions
FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));

CREATE FUNCTION public.aamaz_save_business_service_price(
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
  -- Bounded to the single currency in the pinned Core v1.0.0 manifest.
  IF v_currency_code <> 'AUD' THEN
    RAISE EXCEPTION 'Unsupported service currency' USING ERRCODE='23514';
  END IF;
  v_currency_scale := 2;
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

CREATE FUNCTION public.aamaz_list_business_services_for_pos(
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
  v_currency_scale := CASE WHEN v_currency_code='AUD' THEN 2 ELSE NULL END;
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

CREATE FUNCTION public.aamaz_get_effective_business_service_price(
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
  v_currency_scale := CASE WHEN v_currency_code='AUD' THEN 2 ELSE NULL END;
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

REVOKE ALL ON FUNCTION public.aamaz_save_business_service_price(uuid,uuid,date,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_save_business_service_price(uuid,uuid,date,text,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_list_business_services_for_pos(uuid,date,integer,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_list_business_services_for_pos(uuid,date,integer,integer) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_get_effective_business_service_price(uuid,uuid,date) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_get_effective_business_service_price(uuid,uuid,date) TO authenticated;

COMMENT ON TABLE public.business_services IS
  'Tenant-owned Services Catalog identity and display fields. Service sales and fulfillment are separate contracts.';
COMMENT ON TABLE public.business_service_price_versions IS
  'Immutable tenant-scoped fixed-price history for Services. No tax, inventory, checkout, or accounting effects.';
COMMENT ON FUNCTION public.aamaz_save_business_service_price(uuid,uuid,date,text,text,text) IS
  'Creates or replays an immutable AUD fixed-price revision with tenant permissions, locking, idempotency, and atomic audit.';
COMMENT ON FUNCTION public.aamaz_list_business_services_for_pos(uuid,date,integer,integer) IS
  'Narrow read-only POS Services projection authorized by the existing sales_markets:view grant.';
COMMENT ON FUNCTION public.aamaz_get_effective_business_service_price(uuid,uuid,date) IS
  'Returns the terminal effective Services price only when its snapshotted currency matches current tenant currency.';

COMMIT;
