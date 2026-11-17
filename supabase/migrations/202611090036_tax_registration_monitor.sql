-- D-06: tenant tax registration profiles and advisory compliance monitoring.
-- This migration adds configuration/evidence only. It does not post tax,
-- issue invoices, register a business, or lodge returns.
BEGIN;

ALTER TABLE public.business_settings
  ALTER COLUMN gst_registered SET DEFAULT false,
  ALTER COLUMN gst_rate SET DEFAULT 0.0000;

CREATE TABLE public.tax_jurisdiction_rule_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  jurisdiction_code text NOT NULL CHECK (jurisdiction_code ~ '^[A-Z]{2,3}$'),
  tax_type text NOT NULL CHECK (tax_type ~ '^[A-Z][A-Z0-9_]{1,29}$'),
  version_code text NOT NULL CHECK (version_code = btrim(version_code) AND length(version_code) BETWEEN 1 AND 80),
  calculation_engine text NOT NULL CHECK (calculation_engine ~ '^[a-z][a-z0-9_]{1,49}$'),
  effective_from date NOT NULL,
  effective_to date,
  standard_threshold numeric(18,2) CHECK (standard_threshold IS NULL OR standard_threshold >= 0),
  nonprofit_threshold numeric(18,2) CHECK (nonprofit_threshold IS NULL OR nonprofit_threshold >= 0),
  taxable_rate numeric(7,6) CHECK (taxable_rate IS NULL OR taxable_rate BETWEEN 0 AND 1),
  currency_code text NOT NULL CHECK (currency_code ~ '^[A-Z]{3}$'),
  required_activity_triggers jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(required_activity_triggers) = 'array'),
  source_url text NOT NULL CHECK (source_url ~ '^https://'),
  source_reviewed_at date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (effective_to IS NULL OR effective_to >= effective_from),
  UNIQUE (jurisdiction_code, tax_type, version_code),
  UNIQUE (jurisdiction_code, tax_type, effective_from)
);

CREATE INDEX idx_tax_rule_versions_effective
  ON public.tax_jurisdiction_rule_versions(jurisdiction_code, tax_type, effective_from DESC);

INSERT INTO public.tax_jurisdiction_rule_versions(
  jurisdiction_code, tax_type, version_code, calculation_engine,
  effective_from, standard_threshold, nonprofit_threshold, taxable_rate, currency_code,
  required_activity_triggers, source_url, source_reviewed_at
) VALUES (
  'AU', 'GST', 'AU-GST-registration-2026-11', 'au_gst_turnover_v1',
  '2007-07-01', 75000.00, 150000.00, 0.100000, 'AUD',
  '["taxi_or_ride_sourcing", "fuel_tax_credit_claim"]'::jsonb,
  'https://www.ato.gov.au/businesses-and-organisations/gst-excise-and-indirect-taxes/gst/registering-for-gst',
  '2026-11-09'
);

-- The effective-dated jurisdiction rule pack is the source of a new tenant's
-- initial GST rate. Non-Australian tenants do not inherit an Australian rate.
CREATE OR REPLACE FUNCTION public.aamaz_seed_business_rate_versions(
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
    'Tenant initial defaults; costing values are estimates only and GST collection requires verified registration activation.',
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
  WHERE rates.rate_key <> 'gst.taxable' OR p_gst_rate IS NOT NULL
  ON CONFLICT DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.aamaz_seed_business_rate_versions(uuid, numeric, uuid)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.aamaz_seed_new_business_rate_versions()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_country text;
  v_tax_rate numeric;
BEGIN
  SELECT b.country_code INTO v_country FROM public.businesses b WHERE b.id = NEW.business_id;
  IF v_country = 'AU' THEN
    SELECT rule.taxable_rate INTO v_tax_rate
    FROM public.tax_jurisdiction_rule_versions rule
    WHERE rule.jurisdiction_code = 'AU' AND rule.tax_type = 'GST'
      AND rule.effective_from <= CURRENT_DATE
      AND (rule.effective_to IS NULL OR rule.effective_to >= CURRENT_DATE)
    ORDER BY rule.effective_from DESC
    LIMIT 1;
  END IF;
  PERFORM public.aamaz_seed_business_rate_versions(NEW.business_id, v_tax_rate, (SELECT auth.uid()));
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.aamaz_seed_new_business_rate_versions()
  FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.aamaz_reject_tax_rule_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Tax jurisdiction rule versions are immutable; publish a new effective-dated version'
    USING ERRCODE = '42501';
END;
$$;
CREATE TRIGGER trg_tax_jurisdiction_rule_versions_immutable
BEFORE UPDATE OR DELETE ON public.tax_jurisdiction_rule_versions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_tax_rule_mutation();

REVOKE ALL ON FUNCTION public.aamaz_reject_tax_rule_mutation() FROM PUBLIC, anon, authenticated;
ALTER TABLE public.tax_jurisdiction_rule_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tax_jurisdiction_rule_versions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.tax_jurisdiction_rule_versions TO authenticated;
CREATE POLICY tax_jurisdiction_rule_versions_read
ON public.tax_jurisdiction_rule_versions FOR SELECT TO authenticated
USING (true);

CREATE TABLE public.business_tax_registration_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  jurisdiction_code text NOT NULL CHECK (jurisdiction_code ~ '^[A-Z]{2,3}$'),
  tax_type text NOT NULL CHECK (tax_type ~ '^[A-Z][A-Z0-9_]{1,29}$'),
  registration_status text NOT NULL DEFAULT 'unknown'
    CHECK (registration_status IN ('unknown','not_registered','application_pending','registered','cancelled')),
  entity_classification text NOT NULL DEFAULT 'unknown'
    CHECK (entity_classification IN ('unknown','standard','nonprofit')),
  registration_reference text CHECK (
    registration_reference IS NULL OR
    (registration_reference = btrim(registration_reference) AND length(registration_reference) BETWEEN 1 AND 200)
  ),
  registration_effective_from date,
  registration_effective_to date,
  registration_details_verified boolean NOT NULL DEFAULT false,
  verification_reference text CHECK (
    verification_reference IS NULL OR
    (verification_reference = btrim(verification_reference) AND length(verification_reference) BETWEEN 3 AND 500)
  ),
  verified_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  verified_at timestamptz,
  tax_collection_enabled boolean NOT NULL DEFAULT false,
  activation_reason text CHECK (
    activation_reason IS NULL OR
    (activation_reason = btrim(activation_reason) AND length(activation_reason) BETWEEN 3 AND 500)
  ),
  activated_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT,
  activated_at timestamptz,
  group_scope_status text NOT NULL DEFAULT 'unknown'
    CHECK (group_scope_status IN ('unknown','standalone_confirmed','group_confirmed')),
  registration_triggers jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(registration_triggers) = 'object'),
  created_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (registration_effective_to IS NULL OR registration_effective_from IS NULL
    OR registration_effective_to >= registration_effective_from),
  CHECK ((registration_details_verified AND verification_reference IS NOT NULL
      AND verified_by IS NOT NULL AND verified_at IS NOT NULL)
    OR (NOT registration_details_verified AND verified_by IS NULL AND verified_at IS NULL)),
  CHECK ((tax_collection_enabled AND registration_status = 'registered'
      AND registration_details_verified AND registration_reference IS NOT NULL
      AND registration_effective_from IS NOT NULL AND registration_effective_to IS NULL
      AND activation_reason IS NOT NULL AND activated_by IS NOT NULL AND activated_at IS NOT NULL)
    OR (NOT tax_collection_enabled AND activated_by IS NULL AND activated_at IS NULL)),
  UNIQUE (business_id, jurisdiction_code, tax_type),
  UNIQUE (business_id, id)
);
CREATE INDEX idx_business_tax_profiles_business
  ON public.business_tax_registration_profiles(business_id, jurisdiction_code, tax_type);

CREATE TABLE public.business_tax_monitoring_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  early_warning_amount numeric(18,2) CHECK (early_warning_amount IS NULL OR early_warning_amount > 0),
  early_warning_fraction numeric(7,6) CHECK (early_warning_fraction IS NULL OR early_warning_fraction BETWEEN 0.01 AND 0.99),
  updated_by uuid REFERENCES auth.users(id) ON DELETE RESTRICT DEFAULT auth.uid(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, profile_id),
  FOREIGN KEY (business_id, profile_id)
    REFERENCES public.business_tax_registration_profiles(business_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.business_tax_turnover_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  source_type text NOT NULL CHECK (source_type ~ '^[a-z][a-z0-9_]{1,39}$'),
  source_entity_id uuid NOT NULL,
  source_line_id uuid NOT NULL,
  supply_date date NOT NULL,
  is_forecast boolean NOT NULL DEFAULT false,
  value_ex_gst numeric(18,2) NOT NULL CHECK (value_ex_gst >= 0),
  tax_classification text NOT NULL CHECK (tax_classification IN ('taxable','gst_free','input_taxed','out_of_scope','unknown')),
  consideration_provided boolean,
  taxable_associate_supply boolean,
  connected_with_enterprise boolean,
  connected_with_australia boolean,
  internal_group_supply boolean,
  capital_asset_supply boolean,
  solely_due_to_cessation_or_reduction boolean,
  review_status text NOT NULL DEFAULT 'pending_review'
    CHECK (review_status IN ('pending_review','accepted','excluded','needs_review')),
  classification_reason text,
  evidence_revision integer NOT NULL DEFAULT 1 CHECK (evidence_revision > 0),
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, profile_id)
    REFERENCES public.business_tax_registration_profiles(business_id, id) ON DELETE RESTRICT,
  UNIQUE (business_id, profile_id, source_type, source_entity_id, source_line_id, evidence_revision),
  CHECK (classification_reason IS NULL OR
    (classification_reason = btrim(classification_reason) AND length(classification_reason) BETWEEN 3 AND 500)),
  CHECK (NOT is_forecast OR solely_due_to_cessation_or_reduction IS NOT NULL)
);
CREATE INDEX idx_business_tax_turnover_evidence_window
  ON public.business_tax_turnover_evidence(business_id, profile_id, supply_date, review_status);

CREATE TABLE public.business_tax_turnover_coverage (
  business_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  period_month date NOT NULL CHECK (extract(day FROM period_month) = 1),
  actual_complete boolean NOT NULL DEFAULT false,
  projection_complete boolean NOT NULL DEFAULT false,
  source_manifest_hash text CHECK (source_manifest_hash IS NULL OR source_manifest_hash ~ '^[0-9a-f]{64}$'),
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, profile_id)
    REFERENCES public.business_tax_registration_profiles(business_id, id) ON DELETE RESTRICT,
  PRIMARY KEY (business_id, profile_id, period_month),
  CHECK ((actual_complete OR projection_complete) = (reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL))
);

CREATE TABLE public.business_tax_monitor_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  profile_id uuid NOT NULL,
  as_of_month date NOT NULL CHECK (extract(day FROM as_of_month) = 1),
  rule_version_id uuid REFERENCES public.tax_jurisdiction_rule_versions(id) ON DELETE RESTRICT,
  current_turnover numeric(18,2),
  projected_turnover numeric(18,2),
  legal_threshold numeric(18,2),
  assessment_status text NOT NULL CHECK (assessment_status IN (
    'not_configured','insufficient_evidence','needs_review','below_threshold',
    'early_warning','threshold_reached','mandatory_trigger_review','registration_active','rule_unavailable'
  )),
  early_warning_status text NOT NULL CHECK (early_warning_status IN ('not_configured','not_triggered','triggered')),
  profile_snapshot jsonb NOT NULL CHECK (jsonb_typeof(profile_snapshot) = 'object'),
  input_snapshot jsonb NOT NULL CHECK (jsonb_typeof(input_snapshot) = 'object'),
  input_hash text NOT NULL CHECK (input_hash ~ '^[0-9a-f]{64}$'),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  assessed_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, profile_id)
    REFERENCES public.business_tax_registration_profiles(business_id, id) ON DELETE RESTRICT,
  UNIQUE (business_id, profile_id, as_of_month, input_hash)
);
CREATE INDEX idx_business_tax_assessments_recent
  ON public.business_tax_monitor_assessments(business_id, profile_id, assessed_at DESC);

CREATE FUNCTION public.aamaz_validate_business_tax_profile()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := coalesce(v_actor, NEW.created_by);
    NEW.created_at := now();
  ELSIF NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.jurisdiction_code IS DISTINCT FROM OLD.jurisdiction_code
     OR NEW.tax_type IS DISTINCT FROM OLD.tax_type THEN
    RAISE EXCEPTION 'Tax profile identity is immutable'
      USING ERRCODE = '42501';
  END IF;
  NEW.updated_by := coalesce(v_actor, NEW.updated_by);
  NEW.updated_at := now();

  IF NEW.tax_collection_enabled AND NOT NEW.registration_details_verified THEN
    RAISE EXCEPTION 'Tax collection cannot be activated before registration details are verified'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.registration_details_verified THEN
    IF NEW.registration_status <> 'registered'
       OR NEW.registration_reference IS NULL OR NEW.verification_reference IS NULL
       OR NEW.registration_effective_from IS NULL THEN
      RAISE EXCEPTION 'Verified registration requires registered status, registration and verification references, and an effective date'
        USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'INSERT' OR NOT OLD.registration_details_verified
       OR NEW.verification_reference IS DISTINCT FROM OLD.verification_reference THEN
      NEW.verified_by := coalesce(v_actor, NEW.verified_by);
      NEW.verified_at := now();
    END IF;
  ELSE
    NEW.verified_by := NULL;
    NEW.verified_at := NULL;
    NEW.tax_collection_enabled := false;
    NEW.activated_by := NULL;
    NEW.activated_at := NULL;
  END IF;

  IF NEW.tax_collection_enabled THEN
    IF NOT NEW.registration_details_verified
       OR NEW.registration_status <> 'registered'
       OR NEW.registration_effective_from > CURRENT_DATE
       OR (NEW.registration_effective_to IS NOT NULL AND NEW.registration_effective_to < CURRENT_DATE)
       OR length(btrim(coalesce(NEW.activation_reason,''))) < 3 THEN
      RAISE EXCEPTION 'Tax collection requires verified, currently effective registration and an activation reason'
        USING ERRCODE = '23514';
    END IF;
    IF TG_OP = 'INSERT' OR NOT OLD.tax_collection_enabled
       OR NEW.activation_reason IS DISTINCT FROM OLD.activation_reason THEN
      NEW.activated_by := coalesce(v_actor, NEW.activated_by);
      NEW.activated_at := now();
    END IF;
  ELSE
    NEW.activated_by := NULL;
    NEW.activated_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_tax_profiles_validate
BEFORE INSERT OR UPDATE ON public.business_tax_registration_profiles
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_business_tax_profile();

CREATE FUNCTION public.aamaz_audit_business_tax_configuration()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_business_id uuid := NEW.business_id;
  v_entity_id uuid := NEW.id;
  v_actor uuid;
  v_details jsonb;
BEGIN
  IF TG_TABLE_NAME = 'business_tax_registration_profiles' THEN
    v_actor := coalesce(NEW.updated_by, NEW.created_by, NEW.activated_by, NEW.verified_by);
    v_details := jsonb_build_object(
      'jurisdiction_code', NEW.jurisdiction_code,
      'tax_type', NEW.tax_type,
      'registration_status', NEW.registration_status,
      'entity_classification', NEW.entity_classification,
      'registration_effective_from', NEW.registration_effective_from,
      'registration_effective_to', NEW.registration_effective_to,
      'registration_details_verified', NEW.registration_details_verified,
      'tax_collection_enabled', NEW.tax_collection_enabled,
      'group_scope_status', NEW.group_scope_status,
      'registration_triggers', NEW.registration_triggers
    );
  ELSE
    v_actor := NEW.updated_by;
    v_details := jsonb_build_object(
      'early_warning_amount', NEW.early_warning_amount::text,
      'early_warning_fraction', NEW.early_warning_fraction::text
    );
  END IF;
  INSERT INTO public.business_audit_events(business_id, actor_user_id, entity_type, entity_id, action, details)
  VALUES (
    v_business_id, v_actor,
    CASE WHEN TG_TABLE_NAME = 'business_tax_registration_profiles' THEN 'business_tax_registration_profile'
      ELSE 'business_tax_monitoring_policy' END,
    v_entity_id,
    CASE WHEN TG_OP = 'INSERT' THEN 'tax_configuration_created' ELSE 'tax_configuration_updated' END,
    v_details
  );
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_tax_profiles_audit
AFTER INSERT OR UPDATE ON public.business_tax_registration_profiles
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_tax_configuration();
CREATE TRIGGER trg_business_tax_monitoring_policy_audit
AFTER INSERT OR UPDATE ON public.business_tax_monitoring_policies
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_tax_configuration();

CREATE FUNCTION public.aamaz_seed_tax_monitoring_policy()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.business_tax_monitoring_policies(business_id, profile_id)
  VALUES (NEW.business_id, NEW.id)
  ON CONFLICT (business_id, profile_id) DO NOTHING;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_tax_profile_seed_policy
AFTER INSERT ON public.business_tax_registration_profiles
FOR EACH ROW EXECUTE FUNCTION public.aamaz_seed_tax_monitoring_policy();

CREATE FUNCTION public.aamaz_touch_tax_monitoring_policy()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  NEW.updated_by := coalesce((SELECT auth.uid()), NEW.updated_by);
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_tax_monitoring_policy_touch
BEFORE UPDATE ON public.business_tax_monitoring_policies
FOR EACH ROW EXECUTE FUNCTION public.aamaz_touch_tax_monitoring_policy();

CREATE FUNCTION public.aamaz_sync_legacy_gst_registration()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_active boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.business_tax_registration_profiles p
    WHERE p.business_id = NEW.business_id AND p.jurisdiction_code = 'AU' AND p.tax_type = 'GST'
      AND p.registration_status = 'registered' AND p.registration_details_verified
      AND p.tax_collection_enabled AND p.registration_effective_from <= CURRENT_DATE
      AND (p.registration_effective_to IS NULL OR p.registration_effective_to >= CURRENT_DATE)
  ) INTO v_active;
  UPDATE public.business_settings SET gst_registered = v_active
  WHERE business_id = NEW.business_id AND gst_registered IS DISTINCT FROM v_active;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_tax_profile_sync_legacy_flag
AFTER INSERT OR UPDATE ON public.business_tax_registration_profiles
FOR EACH ROW EXECUTE FUNCTION public.aamaz_sync_legacy_gst_registration();

CREATE FUNCTION public.aamaz_validate_legacy_gst_flag()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.gst_registered AND NOT EXISTS (
    SELECT 1 FROM public.business_tax_registration_profiles p
    WHERE p.business_id = NEW.business_id AND p.jurisdiction_code = 'AU' AND p.tax_type = 'GST'
      AND p.registration_status = 'registered' AND p.registration_details_verified
      AND p.tax_collection_enabled AND p.registration_effective_from <= CURRENT_DATE
      AND (p.registration_effective_to IS NULL OR p.registration_effective_to >= CURRENT_DATE)
  ) THEN
    RAISE EXCEPTION 'GST cannot be enabled without a verified and currently effective AU GST registration profile'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_settings_validate_gst_flag
BEFORE INSERT OR UPDATE OF gst_registered ON public.business_settings
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_legacy_gst_flag();

CREATE FUNCTION public.aamaz_validate_product_price_tax_registration()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_registered boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.business_tax_registration_profiles p
    WHERE p.business_id = NEW.business_id AND p.jurisdiction_code = 'AU' AND p.tax_type = 'GST'
      AND p.registration_status = 'registered' AND p.registration_details_verified
      AND p.tax_collection_enabled AND p.registration_effective_from <= NEW.effective_on
      AND (p.registration_effective_to IS NULL OR p.registration_effective_to >= NEW.effective_on)
  ) INTO v_registered;
  IF NEW.gst_registered IS DISTINCT FROM v_registered THEN
    RAISE EXCEPTION 'Product price tax snapshot must match verified effective AU GST registration'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_product_price_tax_registration
BEFORE INSERT ON public.business_product_price_versions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_product_price_tax_registration();

CREATE FUNCTION public.aamaz_is_business_tax_collection_active(
  p_business_id uuid,
  p_as_of date
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_business_id IS NULL OR p_as_of IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id AND m.user_id = (SELECT auth.uid())
      AND m.is_active AND b.is_active
  ) THEN
    RAISE EXCEPTION 'Active business membership required'
      USING ERRCODE = '42501';
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.business_tax_registration_profiles p
    WHERE p.business_id = p_business_id AND p.jurisdiction_code = 'AU' AND p.tax_type = 'GST'
      AND p.registration_status = 'registered' AND p.registration_details_verified
      AND p.tax_collection_enabled AND p.registration_effective_from <= p_as_of
      AND (p.registration_effective_to IS NULL OR p.registration_effective_to >= p_as_of)
  );
END;
$$;

CREATE FUNCTION public.aamaz_reject_tax_history_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Tax evidence and assessment history are immutable; add a new revision or assessment'
    USING ERRCODE = '42501';
END;
$$;
CREATE TRIGGER trg_business_tax_turnover_evidence_immutable
BEFORE UPDATE OR DELETE ON public.business_tax_turnover_evidence
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_tax_history_mutation();
CREATE TRIGGER trg_business_tax_assessments_immutable
BEFORE UPDATE OR DELETE ON public.business_tax_monitor_assessments
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_tax_history_mutation();

CREATE FUNCTION public.aamaz_audit_tax_monitor_assessment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.business_audit_events(business_id, actor_user_id, entity_type, entity_id, action, details)
  VALUES (NEW.business_id, NEW.actor_user_id, 'business_tax_monitor_assessment', NEW.id,
    'tax_monitor_assessed', jsonb_build_object(
      'as_of_month', NEW.as_of_month::text,
      'assessment_status', NEW.assessment_status,
      'current_turnover', NEW.current_turnover::text,
      'projected_turnover', NEW.projected_turnover::text,
      'legal_threshold', NEW.legal_threshold::text,
      'rule_version_id', NEW.rule_version_id,
      'input_hash', NEW.input_hash
    ));
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_tax_assessments_audit
AFTER INSERT ON public.business_tax_monitor_assessments
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_tax_monitor_assessment();

REVOKE ALL ON FUNCTION public.aamaz_validate_business_tax_profile() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_business_tax_configuration() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_seed_tax_monitoring_policy() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_touch_tax_monitoring_policy() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_sync_legacy_gst_registration() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_validate_legacy_gst_flag() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_validate_product_price_tax_registration() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_is_business_tax_collection_active(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_is_business_tax_collection_active(uuid, date) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_tax_history_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_tax_monitor_assessment() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.business_tax_registration_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_tax_monitoring_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_tax_turnover_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_tax_turnover_coverage ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_tax_monitor_assessments ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.business_tax_registration_profiles, public.business_tax_monitoring_policies,
  public.business_tax_turnover_evidence, public.business_tax_turnover_coverage,
  public.business_tax_monitor_assessments FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_tax_registration_profiles, public.business_tax_monitoring_policies,
  public.business_tax_turnover_evidence, public.business_tax_turnover_coverage,
  public.business_tax_monitor_assessments TO authenticated;
GRANT INSERT (
  business_id, jurisdiction_code, tax_type, registration_status, entity_classification,
  registration_reference, registration_effective_from, registration_effective_to,
  registration_details_verified, verification_reference, tax_collection_enabled,
  activation_reason, group_scope_status, registration_triggers
) ON public.business_tax_registration_profiles TO authenticated;
GRANT UPDATE (
  registration_status, entity_classification, registration_reference,
  registration_effective_from, registration_effective_to, registration_details_verified,
  verification_reference, tax_collection_enabled, activation_reason,
  group_scope_status, registration_triggers
) ON public.business_tax_registration_profiles TO authenticated;
GRANT UPDATE (early_warning_amount, early_warning_fraction)
  ON public.business_tax_monitoring_policies TO authenticated;
GRANT INSERT ON public.business_tax_monitor_assessments TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.business_tax_turnover_evidence,
  public.business_tax_turnover_coverage TO service_role;

CREATE POLICY business_tax_registration_profile_read
ON public.business_tax_registration_profiles FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'finance_accounting')
  OR public.aamaz_can_manage_business_settings(business_id));
CREATE POLICY business_tax_registration_profile_create
ON public.business_tax_registration_profiles FOR INSERT TO authenticated
WITH CHECK (public.aamaz_can_manage_business_settings(business_id));
CREATE POLICY business_tax_registration_profile_update
ON public.business_tax_registration_profiles FOR UPDATE TO authenticated
USING (public.aamaz_can_manage_business_settings(business_id))
WITH CHECK (public.aamaz_can_manage_business_settings(business_id));

CREATE POLICY business_tax_monitoring_policy_read
ON public.business_tax_monitoring_policies FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'finance_accounting')
  OR public.aamaz_can_manage_business_settings(business_id));
CREATE POLICY business_tax_monitoring_policy_update
ON public.business_tax_monitoring_policies FOR UPDATE TO authenticated
USING (public.aamaz_can_manage_business_settings(business_id))
WITH CHECK (public.aamaz_can_manage_business_settings(business_id));

CREATE POLICY business_tax_turnover_evidence_read
ON public.business_tax_turnover_evidence FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'finance_accounting')
  OR public.aamaz_can_manage_business_settings(business_id));
CREATE POLICY business_tax_turnover_coverage_read
ON public.business_tax_turnover_coverage FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'finance_accounting')
  OR public.aamaz_can_manage_business_settings(business_id));
CREATE POLICY business_tax_assessment_read
ON public.business_tax_monitor_assessments FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'finance_accounting')
  OR public.aamaz_can_manage_business_settings(business_id));

COMMENT ON TABLE public.tax_jurisdiction_rule_versions IS
  'Immutable, global, effective-dated jurisdiction rule packs. Australia is implemented first; other jurisdictions are not represented as implemented.';
COMMENT ON TABLE public.business_tax_registration_profiles IS
  'Tenant-specific jurisdiction, registration, verification and explicit tax activation state. Activation never follows from a turnover alert.';
COMMENT ON TABLE public.business_tax_monitoring_policies IS
  'Tenant-configurable early-warning thresholds, kept separate from legal registration thresholds.';
COMMENT ON TABLE public.business_tax_turnover_evidence IS
  'Immutable, source-linked, reviewed supply facts needed for jurisdiction-specific turnover calculations; incomplete or unknown facts must not be treated as zero.';
COMMENT ON TABLE public.business_tax_turnover_coverage IS
  'Month-by-month source completeness declarations for actual and projected turnover inputs.';
COMMENT ON TABLE public.business_tax_monitor_assessments IS
  'Immutable snapshots of advisory tax-registration monitoring results tied to the rule, tenant profile and exact source input hash.';
COMMENT ON COLUMN public.business_tax_turnover_evidence.value_ex_gst IS
  'Value of the supply excluding GST, per the jurisdiction rule. It is not profit and is not a gross payment where GST must be excluded.';

COMMIT;
