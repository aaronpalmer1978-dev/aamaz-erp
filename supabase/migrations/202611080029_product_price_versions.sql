-- AAMAZ ERP P0: effective-dated, audited product selling prices.
-- Prices are GST-inclusive catalog settings; this migration posts no stock or money.
BEGIN;

CREATE TABLE public.business_product_price_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL,
  effective_on date NOT NULL,
  price_inclusive numeric(14,2) NOT NULL CHECK (price_inclusive > 0),
  tax_class text NOT NULL CHECK (tax_class IN ('taxable','gst_free','input_taxed','out_of_scope')),
  gst_registered boolean NOT NULL,
  gst_rate numeric(7,6) NOT NULL CHECK (gst_rate BETWEEN 0 AND 1),
  pricing_method text NOT NULL CHECK (pricing_method IN ('target_margin','markup','manual')),
  pricing_percentage numeric(9,4),
  unit_cost_estimate numeric(16,6) CHECK (unit_cost_estimate IS NULL OR unit_cost_estimate >= 0),
  rate_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(rate_snapshot) = 'object'),
  reason text NOT NULL CHECK (reason = btrim(reason) AND length(reason) BETWEEN 3 AND 500),
  supersedes_price_id uuid,
  idempotency_key text NOT NULL CHECK (
    idempotency_key = btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120
  ),
  request_fingerprint text NOT NULL CHECK (length(request_fingerprint) = 32),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,product_id)
    REFERENCES public.business_products(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,supersedes_price_id)
    REFERENCES public.business_product_price_versions(business_id,id) ON DELETE RESTRICT,
  CHECK (
    (pricing_method = 'manual' AND pricing_percentage IS NULL)
    OR (pricing_method = 'target_margin' AND pricing_percentage >= 0 AND pricing_percentage < 100)
    OR (pricing_method = 'markup' AND pricing_percentage >= 0 AND pricing_percentage <= 100000)
  ),
  CHECK ((gst_registered AND tax_class = 'taxable') OR gst_rate = 0)
);

CREATE UNIQUE INDEX idx_product_price_version_roots
  ON public.business_product_price_versions(business_id,product_id,effective_on)
  WHERE supersedes_price_id IS NULL;
CREATE UNIQUE INDEX idx_product_price_version_supersedes
  ON public.business_product_price_versions(business_id,supersedes_price_id)
  WHERE supersedes_price_id IS NOT NULL;
CREATE INDEX idx_product_price_versions_history
  ON public.business_product_price_versions(business_id,product_id,effective_on DESC,created_at DESC);

CREATE FUNCTION public.aamaz_reject_product_price_version_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Product price history is append-only; create a linked version instead'
    USING ERRCODE = '42501';
END;
$$;
CREATE TRIGGER trg_business_product_price_versions_immutable
BEFORE UPDATE OR DELETE ON public.business_product_price_versions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_product_price_version_mutation();

CREATE FUNCTION public.aamaz_audit_business_product_price_version()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    NEW.business_id,NEW.created_by,'product_price',NEW.id,
    CASE WHEN NEW.supersedes_price_id IS NULL
      THEN 'product_price_created' ELSE 'product_price_revised' END,
    jsonb_build_object(
      'product_id',NEW.product_id,
      'effective_on',NEW.effective_on::text,
      'price_inclusive',NEW.price_inclusive::text,
      'tax_class',NEW.tax_class,
      'gst_registered',NEW.gst_registered,
      'gst_rate',NEW.gst_rate::text,
      'pricing_method',NEW.pricing_method,
      'pricing_percentage',NEW.pricing_percentage::text,
      'unit_cost_estimate',NEW.unit_cost_estimate::text,
      'reason',NEW.reason,
      'supersedes_price_id',NEW.supersedes_price_id
    )
  );
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_product_price_versions_audit
AFTER INSERT ON public.business_product_price_versions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_product_price_version();

CREATE FUNCTION public.aamaz_save_business_product_price(
  p_business_id uuid,
  p_product_id uuid,
  p_effective_on date,
  p_price_inclusive numeric,
  p_tax_class text,
  p_pricing_method text,
  p_pricing_percentage numeric,
  p_unit_cost_estimate numeric,
  p_rate_snapshot jsonb,
  p_reason text,
  p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_reason text := btrim(coalesce(p_reason,''));
  v_key text := btrim(coalesce(p_idempotency_key,''));
  v_fingerprint text;
  v_existing public.business_product_price_versions%ROWTYPE;
  v_current public.business_product_price_versions%ROWTYPE;
  v_gst_registered boolean;
  v_gst_rate numeric(7,6) := 0;
  v_new public.business_product_price_versions%ROWTYPE;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=v_actor
      AND m.is_active=true AND b.is_active=true
  ) THEN
    RAISE EXCEPTION 'Active business membership required' USING ERRCODE = '42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','edit') THEN
    RAISE EXCEPTION 'Product price edit permission required' USING ERRCODE = '42501';
  END IF;
  IF p_product_id IS NULL OR p_effective_on IS NULL OR p_effective_on < CURRENT_DATE
     OR p_price_inclusive IS NULL OR p_price_inclusive <= 0
     OR p_price_inclusive <> round(p_price_inclusive,2)
     OR p_price_inclusive > 999999999999.99
     OR p_tax_class NOT IN ('taxable','gst_free','input_taxed','out_of_scope')
     OR p_pricing_method NOT IN ('target_margin','markup','manual')
     OR (p_pricing_method='manual' AND p_pricing_percentage IS NOT NULL)
     OR (p_pricing_method='target_margin' AND (p_pricing_percentage IS NULL OR p_pricing_percentage < 0 OR p_pricing_percentage >= 100))
     OR (p_pricing_method='markup' AND (p_pricing_percentage IS NULL OR p_pricing_percentage < 0 OR p_pricing_percentage > 100000))
     OR (p_pricing_percentage IS NOT NULL AND p_pricing_percentage <> round(p_pricing_percentage,4))
     OR (p_unit_cost_estimate IS NOT NULL AND (p_unit_cost_estimate < 0 OR p_unit_cost_estimate > 9999999999.999999
       OR p_unit_cost_estimate <> round(p_unit_cost_estimate,6)))
     OR p_rate_snapshot IS NULL OR jsonb_typeof(p_rate_snapshot) <> 'object'
     OR pg_column_size(p_rate_snapshot) > 12000
     OR length(v_reason) NOT BETWEEN 3 AND 500
     OR length(v_key) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid product price request' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.business_products p
    WHERE p.business_id=p_business_id AND p.id=p_product_id AND p.is_active=true
  ) THEN
    RAISE EXCEPTION 'Active product not found' USING ERRCODE = 'P0002';
  END IF;

  SELECT s.gst_registered INTO v_gst_registered
  FROM public.business_settings s WHERE s.business_id=p_business_id;
  IF NOT FOUND OR v_gst_registered IS NULL THEN
    RAISE EXCEPTION 'Business GST registration setting is unavailable' USING ERRCODE = '23514';
  END IF;
  IF v_gst_registered AND p_tax_class='taxable' THEN
    SELECT r.rate_value INTO v_gst_rate
    FROM public.business_rate_versions r
    WHERE r.business_id=p_business_id AND r.rate_key='gst.taxable'
      AND r.effective_on <= p_effective_on
    ORDER BY r.effective_on DESC,r.created_at DESC
    LIMIT 1;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'No effective taxable GST rate is configured' USING ERRCODE = '23514';
    END IF;
  END IF;

  v_fingerprint := md5(jsonb_build_object(
    'business_id',p_business_id,'product_id',p_product_id,'effective_on',p_effective_on,
    'price_inclusive',p_price_inclusive,'tax_class',p_tax_class,
    'gst_registered',v_gst_registered,'gst_rate',v_gst_rate,
    'pricing_method',p_pricing_method,'pricing_percentage',p_pricing_percentage,
    'unit_cost_estimate',p_unit_cost_estimate,'rate_snapshot',p_rate_snapshot,
    'reason',v_reason
  )::text);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_business_id::text || ':' || p_product_id::text || ':' || p_effective_on::text,0));

  SELECT * INTO v_existing FROM public.business_product_price_versions
  WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing.request_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'Idempotency key was used for different product price content' USING ERRCODE = '23505';
    END IF;
    RETURN jsonb_build_object('price',jsonb_build_object(
      'id',v_existing.id,'product_id',v_existing.product_id,'effective_on',v_existing.effective_on,
      'price_inclusive',v_existing.price_inclusive::text,'tax_class',v_existing.tax_class,
      'gst_registered',v_existing.gst_registered,'gst_rate',v_existing.gst_rate::text,
      'pricing_method',v_existing.pricing_method,'pricing_percentage',v_existing.pricing_percentage::text,
      'unit_cost_estimate',v_existing.unit_cost_estimate::text,'rate_snapshot',v_existing.rate_snapshot,
      'reason',v_existing.reason,'supersedes_price_id',v_existing.supersedes_price_id,
      'created_at',v_existing.created_at),'replayed',true);
  END IF;

  SELECT * INTO v_current FROM public.business_product_price_versions
  WHERE business_id=p_business_id AND product_id=p_product_id AND effective_on=p_effective_on
  ORDER BY created_at DESC,id DESC LIMIT 1 FOR UPDATE;
  INSERT INTO public.business_product_price_versions(
    business_id,product_id,effective_on,price_inclusive,tax_class,gst_registered,gst_rate,
    pricing_method,pricing_percentage,unit_cost_estimate,rate_snapshot,reason,
    supersedes_price_id,idempotency_key,request_fingerprint,created_by
  ) VALUES (
    p_business_id,p_product_id,p_effective_on,p_price_inclusive,p_tax_class,v_gst_registered,v_gst_rate,
    p_pricing_method,p_pricing_percentage,p_unit_cost_estimate,p_rate_snapshot,v_reason,
    CASE WHEN FOUND THEN v_current.id ELSE NULL END,v_key,v_fingerprint,v_actor
  ) RETURNING * INTO v_new;

  RETURN jsonb_build_object('price',jsonb_build_object(
    'id',v_new.id,'product_id',v_new.product_id,'effective_on',v_new.effective_on,
    'price_inclusive',v_new.price_inclusive::text,'tax_class',v_new.tax_class,
    'gst_registered',v_new.gst_registered,'gst_rate',v_new.gst_rate::text,
    'pricing_method',v_new.pricing_method,'pricing_percentage',v_new.pricing_percentage::text,
    'unit_cost_estimate',v_new.unit_cost_estimate::text,'rate_snapshot',v_new.rate_snapshot,
    'reason',v_new.reason,'supersedes_price_id',v_new.supersedes_price_id,
    'created_at',v_new.created_at),'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_get_effective_business_product_price(
  p_business_id uuid,p_product_id uuid,p_as_of date
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_price public.business_product_price_versions%ROWTYPE;
BEGIN
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products') THEN
    RAISE EXCEPTION 'Product view permission required' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.business_products p
    WHERE p.business_id=p_business_id AND p.id=p_product_id
  ) THEN
    RAISE EXCEPTION 'Product not found' USING ERRCODE = 'P0002';
  END IF;
  SELECT price.* INTO v_price FROM public.business_product_price_versions price
  WHERE price.business_id=p_business_id AND price.product_id=p_product_id
    AND price.effective_on <= p_as_of
    AND NOT EXISTS (
      SELECT 1 FROM public.business_product_price_versions child
      WHERE child.business_id=price.business_id AND child.supersedes_price_id=price.id
    )
  ORDER BY price.effective_on DESC,price.created_at DESC,price.id DESC
  LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  RETURN jsonb_build_object(
    'id',v_price.id,'product_id',v_price.product_id,'effective_on',v_price.effective_on,
    'price_inclusive',v_price.price_inclusive::text,'tax_class',v_price.tax_class,
    'gst_registered',v_price.gst_registered,'gst_rate',v_price.gst_rate::text,
    'pricing_method',v_price.pricing_method,'pricing_percentage',v_price.pricing_percentage::text,
    'unit_cost_estimate',v_price.unit_cost_estimate::text,'rate_snapshot',v_price.rate_snapshot,
    'reason',v_price.reason,'supersedes_price_id',v_price.supersedes_price_id,
    'created_at',v_price.created_at
  );
END;
$$;

CREATE FUNCTION public.aamaz_list_business_product_price_history(
  p_business_id uuid,p_product_id uuid,p_limit integer DEFAULT 20
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_rows jsonb;
BEGIN
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products') THEN
    RAISE EXCEPTION 'Product view permission required' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.business_products p
    WHERE p.business_id=p_business_id AND p.id=p_product_id
  ) THEN
    RAISE EXCEPTION 'Product not found' USING ERRCODE = 'P0002';
  END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid product price history limit' USING ERRCODE = '22023';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id',items.id,'product_id',items.product_id,'effective_on',items.effective_on::text,
    'price_inclusive',items.price_inclusive::text,'tax_class',items.tax_class,
    'gst_registered',items.gst_registered,'gst_rate',items.gst_rate::text,
    'pricing_method',items.pricing_method,'pricing_percentage',items.pricing_percentage::text,
    'unit_cost_estimate',items.unit_cost_estimate::text,'reason',items.reason,
    'supersedes_price_id',items.supersedes_price_id,'created_at',items.created_at::text
  ) ORDER BY items.effective_on DESC,items.created_at DESC,items.id DESC),'[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT price.* FROM public.business_product_price_versions price
    WHERE price.business_id=p_business_id AND price.product_id=p_product_id
    ORDER BY price.effective_on DESC,price.created_at DESC,price.id DESC
    LIMIT p_limit
  ) items;
  RETURN jsonb_build_object('prices',v_rows,'product_id',p_product_id);
END;
$$;

ALTER TABLE public.business_product_price_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_product_price_versions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_product_price_versions TO authenticated;
CREATE POLICY business_product_price_versions_read
ON public.business_product_price_versions FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));

REVOKE ALL ON FUNCTION public.aamaz_reject_product_price_version_mutation() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_business_product_price_version() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_save_business_product_price(uuid,uuid,date,numeric,text,text,numeric,numeric,jsonb,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_get_effective_business_product_price(uuid,uuid,date) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_list_business_product_price_history(uuid,uuid,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_save_business_product_price(uuid,uuid,date,numeric,text,text,numeric,numeric,jsonb,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_get_effective_business_product_price(uuid,uuid,date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_list_business_product_price_history(uuid,uuid,integer) TO authenticated;

COMMENT ON TABLE public.business_product_price_versions IS
  'Append-only effective-dated GST-inclusive selling prices for existing SKU/product rows. This is catalog configuration, not an invoice or accounting posting.';
COMMENT ON FUNCTION public.aamaz_save_business_product_price(uuid,uuid,date,numeric,text,text,numeric,numeric,jsonb,text,text) IS
  'Saves an idempotent, audited product price version and snapshots the effective GST setting. It changes no stock or accounting state.';
COMMENT ON FUNCTION public.aamaz_list_business_product_price_history(uuid,uuid,integer) IS
  'Lists exact-decimal historical product price versions to members with inventory view access.';

COMMIT;
