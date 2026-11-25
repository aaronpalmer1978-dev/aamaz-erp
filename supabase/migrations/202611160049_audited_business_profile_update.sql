-- A1: tenant-scoped business profile update through the authenticated API.
-- Keeps the existing business/settings tables and explicitly excludes tax activation.
BEGIN;

CREATE OR REPLACE FUNCTION public.aamaz_is_valid_australian_abn(p_abn text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_abn IS NULL OR p_abn !~ '^[0-9]{11}$' THEN false
    ELSE (
      ((substring(p_abn, 1, 1)::integer - 1) * 10)
      + substring(p_abn, 2, 1)::integer
      + substring(p_abn, 3, 1)::integer * 3
      + substring(p_abn, 4, 1)::integer * 5
      + substring(p_abn, 5, 1)::integer * 7
      + substring(p_abn, 6, 1)::integer * 9
      + substring(p_abn, 7, 1)::integer * 11
      + substring(p_abn, 8, 1)::integer * 13
      + substring(p_abn, 9, 1)::integer * 15
      + substring(p_abn, 10, 1)::integer * 17
      + substring(p_abn, 11, 1)::integer * 19
    ) % 89 = 0
  END;
$$;
REVOKE ALL ON FUNCTION public.aamaz_is_valid_australian_abn(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.aamaz_update_business_profile(
  p_business_id uuid,
  p_changes jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_role text;
  v_business public.businesses%ROWTYPE;
  v_settings public.business_settings%ROWTYPE;
  v_country text;
  v_region text;
  v_abn text;
  v_key text;
  v_value jsonb;
  v_text text;
  v_max_length integer;
  v_changed_fields text[];
BEGIN
  IF v_actor IS NULL OR p_business_id IS NULL THEN
    RAISE EXCEPTION 'Authenticated business membership required' USING ERRCODE = '42501';
  END IF;
  IF p_changes IS NULL OR jsonb_typeof(p_changes) <> 'object' OR p_changes = '{}'::jsonb THEN
    RAISE EXCEPTION 'Business profile changes must be a non-empty object' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(p_changes) AS supplied(key)
    WHERE supplied.key NOT IN (
      'legal_name','trading_name','abn','contact_email','contact_phone','website',
      'address_line_1','address_line_2','suburb','state_region','postcode',
      'country_code','currency_code','timezone','invoice_prefix','invoice_due_days','invoice_notes'
    )
  ) THEN
    RAISE EXCEPTION 'Unsupported business profile field' USING ERRCODE = '22023';
  END IF;

  SELECT m.role INTO v_role
  FROM public.business_memberships AS m
  JOIN public.businesses AS b ON b.id = m.business_id
  WHERE m.business_id = p_business_id
    AND m.user_id = v_actor
    AND m.is_active
    AND b.is_active
  FOR UPDATE OF m, b;
  IF NOT FOUND OR v_role NOT IN ('owner','admin')
     OR NOT public.aamaz_has_module_action_access(p_business_id, 'business_configuration', 'edit') THEN
    RAISE EXCEPTION 'Owner or Admin business profile access is required' USING ERRCODE = '42501';
  END IF;

  SELECT b.* INTO v_business
  FROM public.businesses AS b
  WHERE b.id = p_business_id
  FOR UPDATE;
  SELECT s.* INTO v_settings
  FROM public.business_settings AS s
  WHERE s.business_id = p_business_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business settings record unavailable' USING ERRCODE = 'P0002';
  END IF;

  FOR v_key, v_value IN SELECT key, value FROM jsonb_each(p_changes) LOOP
    IF v_key = 'invoice_due_days' THEN
      IF jsonb_typeof(v_value) <> 'number'
         OR (p_changes ->> v_key) !~ '^(0|[1-9][0-9]{0,2})$'
         OR (p_changes ->> v_key)::integer > 365 THEN
        RAISE EXCEPTION 'Invoice due-days must be between 0 and 365' USING ERRCODE = '22023';
      END IF;
      CONTINUE;
    END IF;
    IF jsonb_typeof(v_value) NOT IN ('string','null') THEN
      RAISE EXCEPTION 'Business profile fields must be strings or null' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(v_value) = 'null' THEN
      IF v_key IN ('legal_name','country_code','currency_code','timezone','invoice_prefix') THEN
        RAISE EXCEPTION 'Required business profile field cannot be null' USING ERRCODE = '22023';
      END IF;
      CONTINUE;
    END IF;
    v_text := btrim(v_value #>> '{}');
    v_max_length := CASE v_key
      WHEN 'legal_name' THEN 200 WHEN 'trading_name' THEN 200 WHEN 'abn' THEN 11
      WHEN 'contact_email' THEN 254 WHEN 'contact_phone' THEN 40 WHEN 'website' THEN 500
      WHEN 'address_line_1' THEN 200 WHEN 'address_line_2' THEN 200 WHEN 'suburb' THEN 100
      WHEN 'state_region' THEN 100 WHEN 'postcode' THEN 12 WHEN 'country_code' THEN 2
      WHEN 'currency_code' THEN 3 WHEN 'timezone' THEN 100 WHEN 'invoice_prefix' THEN 20
      WHEN 'invoice_notes' THEN 4000 ELSE 0 END;
    IF length(v_text) > v_max_length THEN
      RAISE EXCEPTION 'Business profile field exceeds its permitted length' USING ERRCODE = '22023';
    END IF;
    IF v_key IN ('legal_name','country_code','currency_code','timezone','invoice_prefix') AND v_text = '' THEN
      RAISE EXCEPTION 'Required business profile field cannot be blank' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  v_country := CASE WHEN p_changes ? 'country_code' THEN p_changes ->> 'country_code' ELSE v_business.country_code END;
  v_region := CASE WHEN p_changes ? 'state_region' THEN nullif(btrim(p_changes ->> 'state_region'), '') ELSE v_settings.state_region END;
  v_abn := CASE WHEN p_changes ? 'abn' THEN nullif(btrim(p_changes ->> 'abn'), '') ELSE v_settings.abn END;

  IF p_changes ? 'country_code' AND v_country !~ '^[A-Z]{2}$' THEN
    RAISE EXCEPTION 'Country must be an ISO alpha-2 code' USING ERRCODE = '22023';
  END IF;
  IF p_changes ? 'currency_code' AND (p_changes ->> 'currency_code') !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Currency must be an ISO alpha-3 code' USING ERRCODE = '22023';
  END IF;
  IF p_changes ? 'timezone' AND NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_timezone_names AS tz WHERE tz.name = p_changes ->> 'timezone'
  ) THEN
    RAISE EXCEPTION 'Timezone must be a valid IANA timezone' USING ERRCODE = '22023';
  END IF;
  IF (p_changes ? 'country_code' OR p_changes ? 'state_region')
     AND v_country = 'AU' AND v_region IS NOT NULL
     AND upper(v_region) NOT IN ('ACT','NSW','NT','QLD','SA','TAS','VIC','WA')
     AND lower(v_region) NOT IN (
       'australian capital territory','new south wales','northern territory','queensland',
       'south australia','tasmania','victoria','western australia'
     ) THEN
    RAISE EXCEPTION 'Select a valid Australian state or territory' USING ERRCODE = '22023';
  END IF;
  IF (p_changes ? 'abn' OR p_changes ? 'country_code')
     AND v_country = 'AU' AND v_abn IS NOT NULL
     AND NOT public.aamaz_is_valid_australian_abn(v_abn) THEN
    RAISE EXCEPTION 'Australian ABN checksum is invalid' USING ERRCODE = '23514';
  END IF;

  IF p_changes ?| ARRAY['legal_name','trading_name','country_code','currency_code','timezone'] THEN
    UPDATE public.businesses AS b SET
      legal_name = CASE WHEN p_changes ? 'legal_name' THEN btrim(p_changes ->> 'legal_name') ELSE b.legal_name END,
      trading_name = CASE WHEN p_changes ? 'trading_name' THEN nullif(btrim(p_changes ->> 'trading_name'), '') ELSE b.trading_name END,
      country_code = CASE WHEN p_changes ? 'country_code' THEN p_changes ->> 'country_code' ELSE b.country_code END,
      currency_code = CASE WHEN p_changes ? 'currency_code' THEN p_changes ->> 'currency_code' ELSE b.currency_code END,
      timezone = CASE WHEN p_changes ? 'timezone' THEN p_changes ->> 'timezone' ELSE b.timezone END
    WHERE b.id = p_business_id;
  END IF;

  IF p_changes ?| ARRAY[
    'abn','contact_email','contact_phone','website','address_line_1','address_line_2',
    'suburb','state_region','postcode','invoice_prefix','invoice_due_days','invoice_notes'
  ] THEN
    UPDATE public.business_settings AS s SET
      abn = CASE WHEN p_changes ? 'abn' THEN nullif(btrim(p_changes ->> 'abn'), '') ELSE s.abn END,
      contact_email = CASE WHEN p_changes ? 'contact_email' THEN nullif(btrim(p_changes ->> 'contact_email'), '') ELSE s.contact_email END,
      contact_phone = CASE WHEN p_changes ? 'contact_phone' THEN nullif(btrim(p_changes ->> 'contact_phone'), '') ELSE s.contact_phone END,
      website = CASE WHEN p_changes ? 'website' THEN nullif(btrim(p_changes ->> 'website'), '') ELSE s.website END,
      address_line_1 = CASE WHEN p_changes ? 'address_line_1' THEN nullif(btrim(p_changes ->> 'address_line_1'), '') ELSE s.address_line_1 END,
      address_line_2 = CASE WHEN p_changes ? 'address_line_2' THEN nullif(btrim(p_changes ->> 'address_line_2'), '') ELSE s.address_line_2 END,
      suburb = CASE WHEN p_changes ? 'suburb' THEN nullif(btrim(p_changes ->> 'suburb'), '') ELSE s.suburb END,
      state_region = CASE WHEN p_changes ? 'state_region' THEN nullif(btrim(p_changes ->> 'state_region'), '') ELSE s.state_region END,
      postcode = CASE WHEN p_changes ? 'postcode' THEN nullif(btrim(p_changes ->> 'postcode'), '') ELSE s.postcode END,
      invoice_prefix = CASE WHEN p_changes ? 'invoice_prefix' THEN btrim(p_changes ->> 'invoice_prefix') ELSE s.invoice_prefix END,
      invoice_due_days = CASE WHEN p_changes ? 'invoice_due_days' THEN (p_changes ->> 'invoice_due_days')::integer ELSE s.invoice_due_days END,
      invoice_notes = CASE WHEN p_changes ? 'invoice_notes' THEN nullif(btrim(p_changes ->> 'invoice_notes'), '') ELSE s.invoice_notes END
    WHERE s.business_id = p_business_id;
  END IF;

  SELECT array_agg(key ORDER BY key) INTO v_changed_fields FROM jsonb_object_keys(p_changes) AS supplied(key);
  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    p_business_id, v_actor, 'business_profile', p_business_id, 'business_profile_updated',
    jsonb_build_object('changed_fields', to_jsonb(v_changed_fields))
  );

  SELECT b.* INTO v_business FROM public.businesses AS b WHERE b.id = p_business_id;
  SELECT s.* INTO v_settings FROM public.business_settings AS s WHERE s.business_id = p_business_id;
  RETURN jsonb_build_object(
    'business_id', v_business.id, 'legal_name', v_business.legal_name, 'trading_name', v_business.trading_name,
    'country_code', v_business.country_code, 'currency_code', v_business.currency_code, 'timezone', v_business.timezone,
    'abn', v_settings.abn, 'contact_email', v_settings.contact_email, 'contact_phone', v_settings.contact_phone,
    'website', v_settings.website, 'address_line_1', v_settings.address_line_1, 'address_line_2', v_settings.address_line_2,
    'suburb', v_settings.suburb, 'state_region', v_settings.state_region, 'postcode', v_settings.postcode,
    'invoice_prefix', v_settings.invoice_prefix, 'invoice_due_days', v_settings.invoice_due_days,
    'invoice_notes', v_settings.invoice_notes
  );
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_update_business_profile(uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_update_business_profile(uuid, jsonb) TO authenticated;

COMMENT ON FUNCTION public.aamaz_update_business_profile(uuid, jsonb) IS
  'Atomically updates tenant business identity and contact settings for an authorized Owner/Admin; GST activation is deliberately excluded.';

COMMIT;
