-- AAMAZ ERP P3d: append-only effective-dated GST and costing assumptions.
-- Estimates are configuration only; they do not calculate invoices or post stock/ledger.
BEGIN;

CREATE TABLE public.business_rate_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  rate_key text NOT NULL CHECK (rate_key IN (
    'gst.taxable',
    'material.pla', 'material.petg', 'material.tpu', 'material.abs',
    'electricity.tariff', 'printer.power', 'labour.hourly'
  )),
  rate_value numeric(18,6) NOT NULL CHECK (
    rate_value >= 0 AND CASE
      WHEN rate_key = 'gst.taxable' THEN rate_value <= 1
      WHEN rate_key IN ('material.pla','material.petg','material.tpu','material.abs') THEN rate_value <= 100000
      WHEN rate_key = 'electricity.tariff' THEN rate_value <= 10000
      WHEN rate_key = 'printer.power' THEN rate_value <= 1000
      WHEN rate_key = 'labour.hourly' THEN rate_value <= 100000
      ELSE false
    END
  ),
  rate_unit text NOT NULL CHECK (rate_unit IN ('fraction','AUD/kg','AUD/kWh','kW','AUD/hour')),
  effective_on date NOT NULL,
  reason text NOT NULL CHECK (reason = btrim(reason) AND length(reason) BETWEEN 3 AND 500),
  supersedes_rate_id uuid,
  idempotency_key text NOT NULL CHECK (
    idempotency_key = btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120
  ),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, idempotency_key),
  FOREIGN KEY (business_id, supersedes_rate_id)
    REFERENCES public.business_rate_versions(business_id, id) ON DELETE RESTRICT
);

-- Each effective date starts with one root record. Corrections append a linked
-- child; unique parent links prevent branching and keep the final version clear.
CREATE UNIQUE INDEX idx_business_rate_versions_root
  ON public.business_rate_versions(business_id, rate_key, effective_on)
  WHERE supersedes_rate_id IS NULL;
CREATE UNIQUE INDEX idx_business_rate_versions_supersedes
  ON public.business_rate_versions(business_id, supersedes_rate_id)
  WHERE supersedes_rate_id IS NOT NULL;
CREATE INDEX idx_business_rate_versions_history
  ON public.business_rate_versions(business_id, rate_key, effective_on DESC, created_at DESC);

CREATE FUNCTION public.aamaz_validate_business_rate_version()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_unit text;
  v_parent public.business_rate_versions%ROWTYPE;
BEGIN
  v_unit := CASE NEW.rate_key
    WHEN 'gst.taxable' THEN 'fraction'
    WHEN 'material.pla' THEN 'AUD/kg'
    WHEN 'material.petg' THEN 'AUD/kg'
    WHEN 'material.tpu' THEN 'AUD/kg'
    WHEN 'material.abs' THEN 'AUD/kg'
    WHEN 'electricity.tariff' THEN 'AUD/kWh'
    WHEN 'printer.power' THEN 'kW'
    WHEN 'labour.hourly' THEN 'AUD/hour'
    ELSE NULL
  END;
  IF v_unit IS NULL THEN
    RAISE EXCEPTION 'Rate unit does not match the supported rate type'
      USING ERRCODE = '23514';
  END IF;
  NEW.rate_unit := v_unit;
  IF NEW.effective_on < CURRENT_DATE THEN
    RAISE EXCEPTION 'Rate versions cannot be backdated'
      USING ERRCODE = '22023';
  END IF;
  IF NEW.created_by IS DISTINCT FROM (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Rate version actor must match the authenticated user'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.supersedes_rate_id IS NOT NULL THEN
    SELECT parent.* INTO v_parent
    FROM public.business_rate_versions AS parent
    WHERE parent.business_id = NEW.business_id
      AND parent.id = NEW.supersedes_rate_id
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Rate correction must reference a version in this business'
        USING ERRCODE = '23503';
    END IF;
    IF v_parent.rate_key IS DISTINCT FROM NEW.rate_key
       OR v_parent.effective_on IS DISTINCT FROM NEW.effective_on
       OR v_parent.rate_unit IS DISTINCT FROM NEW.rate_unit THEN
      RAISE EXCEPTION 'Rate correction must preserve its rate type, unit and effective date'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_rate_versions_validate
BEFORE INSERT ON public.business_rate_versions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_business_rate_version();

CREATE FUNCTION public.aamaz_reject_business_rate_version_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Rate history is append-only; add a linked correction instead'
    USING ERRCODE = '42501';
END;
$$;
CREATE TRIGGER trg_business_rate_versions_immutable
BEFORE UPDATE OR DELETE ON public.business_rate_versions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_business_rate_version_mutation();

CREATE FUNCTION public.aamaz_audit_business_rate_version()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    NEW.business_id,
    NEW.created_by,
    'business_rate_version',
    NEW.id,
    CASE WHEN NEW.supersedes_rate_id IS NULL
      THEN 'business_rate_version_created'
      ELSE 'business_rate_version_corrected'
    END,
    jsonb_build_object(
      'changed_fields', ARRAY['rate_key','rate_value','rate_unit','effective_on','reason'],
      'rate_key', NEW.rate_key,
      'rate_value', NEW.rate_value::text,
      'rate_unit', NEW.rate_unit,
      'effective_on', NEW.effective_on::text,
      'reason', NEW.reason,
      'supersedes_rate_id', NEW.supersedes_rate_id
    )
  );
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_rate_versions_audit
AFTER INSERT ON public.business_rate_versions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_rate_version();

REVOKE ALL ON FUNCTION public.aamaz_validate_business_rate_version() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_business_rate_version_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_business_rate_version() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.business_rate_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_rate_versions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_rate_versions TO authenticated;
GRANT INSERT (
  business_id, rate_key, rate_value, effective_on, reason,
  supersedes_rate_id, idempotency_key
) ON public.business_rate_versions TO authenticated;

CREATE POLICY business_rate_versions_read
ON public.business_rate_versions FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'business_configuration'));

CREATE POLICY business_rate_versions_create
ON public.business_rate_versions FOR INSERT TO authenticated
WITH CHECK (
  public.aamaz_has_module_view_access(business_id, 'business_configuration')
  AND public.aamaz_has_module_action_access(business_id, 'business_configuration', 'edit')
);

COMMENT ON TABLE public.business_rate_versions IS
  'Append-only effective-dated GST and costing assumptions. Estimates are non-posting and do not determine inventory valuation.';
COMMENT ON COLUMN public.business_rate_versions.rate_value IS
  'Exact decimal configuration value. GST taxable rate is stored as a fraction; costing estimates use the currency/unit in rate_unit.';
COMMENT ON COLUMN public.business_rate_versions.supersedes_rate_id IS
  'Optional same-business, same-rate, same-effective-date prior version. Corrections append a linked row; prior history is never edited.';

CREATE FUNCTION public.aamaz_seed_business_rate_versions(
  p_business_id uuid,
  p_gst_rate numeric,
  p_actor uuid DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.business_rate_versions(
    business_id, rate_key, rate_value, rate_unit, effective_on, reason,
    idempotency_key, created_by
  )
  SELECT p_business_id, rates.rate_key, rates.rate_value, rates.rate_unit,
    CURRENT_DATE,
    'Initial confirmed AAMAZ configuration baseline; costing values are estimates only.',
    'initial:' || rates.rate_key,
    p_actor
  FROM (VALUES
    ('gst.taxable', p_gst_rate, 'fraction'),
    ('material.pla', 35::numeric, 'AUD/kg'),
    ('material.petg', 38::numeric, 'AUD/kg'),
    ('material.tpu', 40::numeric, 'AUD/kg'),
    ('material.abs', 45::numeric, 'AUD/kg'),
    ('electricity.tariff', 0.19::numeric, 'AUD/kWh'),
    ('printer.power', 0.10::numeric, 'kW'),
    ('labour.hourly', 30::numeric, 'AUD/hour')
  ) AS rates(rate_key, rate_value, rate_unit)
  ON CONFLICT DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.aamaz_seed_business_rate_versions(uuid, numeric, uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.aamaz_seed_new_business_rate_versions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.aamaz_seed_business_rate_versions(NEW.business_id, NEW.gst_rate, (SELECT auth.uid()));
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_settings_seed_rate_versions
AFTER INSERT ON public.business_settings
FOR EACH ROW EXECUTE FUNCTION public.aamaz_seed_new_business_rate_versions();
REVOKE ALL ON FUNCTION public.aamaz_seed_new_business_rate_versions() FROM PUBLIC, anon, authenticated;

-- Preserve an existing GST setting as its initial rate history instead of
-- overwriting it. New settings retain the confirmed 10% default from migration 002.
SELECT public.aamaz_seed_business_rate_versions(business_id, gst_rate, NULL)
FROM public.business_settings;

CREATE FUNCTION public.aamaz_protect_legacy_gst_rate()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.gst_rate IS DISTINCT FROM OLD.gst_rate THEN
    RAISE EXCEPTION 'GST rate changes must be recorded in business_rate_versions'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_settings_protect_legacy_gst_rate
BEFORE UPDATE ON public.business_settings
FOR EACH ROW EXECUTE FUNCTION public.aamaz_protect_legacy_gst_rate();
REVOKE ALL ON FUNCTION public.aamaz_protect_legacy_gst_rate() FROM PUBLIC, anon, authenticated;

COMMIT;
