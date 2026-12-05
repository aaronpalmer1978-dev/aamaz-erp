-- C1 first-run business setup. Forward-only; migration 049 remains excluded.
-- Creates a tenant, its initial Owner membership, settings, and (for AU)
-- unverified GST registration status atomically. Tax collection is never enabled.
BEGIN;

CREATE TABLE public.business_creation_idempotency (
  actor_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  idempotency_key uuid NOT NULL,
  business_id uuid NOT NULL UNIQUE REFERENCES public.businesses(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_user_id, idempotency_key)
);
ALTER TABLE public.business_creation_idempotency ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_creation_idempotency FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.business_creation_idempotency TO service_role;

CREATE FUNCTION public.aamaz_valid_abn(p_abn text)
RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  v_weights integer[] := ARRAY[10,1,3,5,7,9,11,13,15,17,19];
  v_total integer := 0;
  v_digit integer;
  v_index integer;
BEGIN
  IF p_abn IS NULL OR p_abn !~ '^[0-9]{11}$' THEN RETURN false; END IF;
  FOR v_index IN 1..11 LOOP
    v_digit := substring(p_abn, v_index, 1)::integer;
    IF v_index = 1 THEN v_digit := v_digit - 1; END IF;
    v_total := v_total + v_digit * v_weights[v_index];
  END LOOP;
  RETURN v_total % 89 = 0;
END;
$$;
REVOKE ALL ON FUNCTION public.aamaz_valid_abn(text) FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.aamaz_create_first_business(
  p_actor_user_id uuid,
  p_idempotency_key uuid,
  p_business_profile jsonb,
  p_contact_profile jsonb,
  p_gst_profile jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_email text;
  v_confirmed_at timestamptz;
  v_business_id uuid;
  v_existing_business_id uuid;
  v_existing_business_name text;
  v_legal_name text;
  v_trading_name text;
  v_country_code text;
  v_currency_code text;
  v_timezone text;
  v_abn text;
  v_status text;
  v_effective_from date;
BEGIN
  IF p_actor_user_id IS NULL OR p_idempotency_key IS NULL
     OR jsonb_typeof(p_business_profile) <> 'object'
     OR jsonb_typeof(p_contact_profile) <> 'object'
     OR jsonb_typeof(p_gst_profile) <> 'object' THEN
    RAISE EXCEPTION 'Invalid first-business setup request' USING ERRCODE = '22023';
  END IF;

  -- Serialize setup attempts for this authenticated identity. The verified
  -- backend supplies the actor from its validated JWT; clients cannot pass it.
  SELECT lower(btrim(u.email)), u.email_confirmed_at
    INTO v_email, v_confirmed_at
  FROM auth.users AS u WHERE u.id = p_actor_user_id FOR UPDATE;
  IF NOT FOUND OR v_confirmed_at IS NULL THEN
    RAISE EXCEPTION 'Confirmed authenticated account required' USING ERRCODE = '42501';
  END IF;

  SELECT r.business_id, coalesce(b.trading_name,b.legal_name)
    INTO v_existing_business_id, v_existing_business_name
  FROM public.business_creation_idempotency AS r
  JOIN public.businesses AS b ON b.id=r.business_id
  WHERE r.actor_user_id = p_actor_user_id AND r.idempotency_key = p_idempotency_key;
  IF FOUND THEN
    RETURN jsonb_build_object('status','replayed','business_id',v_existing_business_id,
      'business_name',v_existing_business_name,'role','owner');
  END IF;

  IF EXISTS (SELECT 1 FROM public.business_memberships AS m WHERE m.user_id = p_actor_user_id) THEN
    RAISE EXCEPTION 'Account is already associated with a business' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.business_invitations AS i
    WHERE lower(btrim(i.email)) = v_email AND i.status = 'pending' AND i.expires_at > now()
  ) THEN
    RAISE EXCEPTION 'Accept the existing business invitation before creating a business' USING ERRCODE = '42501';
  END IF;

  IF p_business_profile - ARRAY['legal_name','trading_name','country_code','currency_code','timezone']::text[] <> '{}'::jsonb
     OR p_contact_profile - ARRAY[
       'abn','contact_email','contact_phone','website','address_line_1','address_line_2',
       'suburb','state_region','postcode'
     ]::text[] <> '{}'::jsonb
     OR p_gst_profile - ARRAY['registration_status','registration_effective_from']::text[] <> '{}'::jsonb THEN
    RAISE EXCEPTION 'Unsupported first-business setup field' USING ERRCODE = '22023';
  END IF;

  v_legal_name := btrim(coalesce(p_business_profile->>'legal_name',''));
  v_trading_name := nullif(btrim(coalesce(p_business_profile->>'trading_name','')),'');
  v_country_code := p_business_profile->>'country_code';
  v_currency_code := p_business_profile->>'currency_code';
  v_timezone := p_business_profile->>'timezone';
  v_abn := nullif(btrim(coalesce(p_contact_profile->>'abn','')),'');
  v_status := coalesce(p_gst_profile->>'registration_status','');
  IF nullif(p_gst_profile->>'registration_effective_from','') IS NOT NULL THEN
    IF p_gst_profile->>'registration_effective_from' !~ '^\d{4}-\d{2}-\d{2}$' THEN
      RAISE EXCEPTION 'Invalid registration effective date' USING ERRCODE = '22023';
    END IF;
    v_effective_from := (p_gst_profile->>'registration_effective_from')::date;
  END IF;

  IF length(v_legal_name) NOT BETWEEN 1 AND 200
     OR (v_trading_name IS NOT NULL AND length(v_trading_name) > 200)
     OR v_country_code !~ '^[A-Z]{2}$'
     OR v_currency_code !~ '^[A-Z]{3}$'
     OR NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names z WHERE z.name = v_timezone)
     OR (v_country_code = 'AU' AND (
       v_status NOT IN ('unknown','not_registered','application_pending','registered','cancelled')
       OR (v_status = 'registered' AND v_effective_from IS NULL)
       OR (v_status <> 'registered' AND v_effective_from IS NOT NULL)
     ))
     OR (v_country_code <> 'AU' AND (v_status <> '' OR v_effective_from IS NOT NULL)) THEN
    RAISE EXCEPTION 'Invalid first-business profile values' USING ERRCODE = '22023';
  END IF;
  IF v_abn IS NOT NULL AND v_country_code = 'AU' AND NOT public.aamaz_valid_abn(v_abn) THEN
    RAISE EXCEPTION 'Invalid Australian Business Number' USING ERRCODE = '22023';
  ELSIF v_abn IS NOT NULL AND v_country_code <> 'AU' THEN
    RAISE EXCEPTION 'ABN is only supported for Australian businesses' USING ERRCODE = '22023';
  END IF;
  IF v_country_code = 'AU' AND nullif(p_contact_profile->>'state_region','') IS NOT NULL
     AND p_contact_profile->>'state_region' NOT IN ('ACT','NSW','NT','QLD','SA','TAS','VIC','WA') THEN
    RAISE EXCEPTION 'Invalid Australian state or territory' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.businesses(legal_name,trading_name,country_code,currency_code,timezone)
  VALUES (v_legal_name,v_trading_name,v_country_code,v_currency_code,v_timezone)
  RETURNING id INTO v_business_id;

  INSERT INTO public.business_memberships(business_id,user_id,role,is_active)
  VALUES (v_business_id,p_actor_user_id,'owner',true);

  INSERT INTO public.business_settings(
    business_id,abn,contact_email,contact_phone,website,address_line_1,address_line_2,
    suburb,state_region,postcode
  ) VALUES (
    v_business_id,v_abn,nullif(btrim(p_contact_profile->>'contact_email'),''),
    nullif(btrim(p_contact_profile->>'contact_phone'),''),nullif(btrim(p_contact_profile->>'website'),''),
    nullif(btrim(p_contact_profile->>'address_line_1'),''),nullif(btrim(p_contact_profile->>'address_line_2'),''),
    nullif(btrim(p_contact_profile->>'suburb'),''),nullif(btrim(p_contact_profile->>'state_region'),''),
    nullif(btrim(p_contact_profile->>'postcode'),'')
  );

  IF v_country_code = 'AU' THEN
    INSERT INTO public.business_tax_registration_profiles(
      business_id,jurisdiction_code,tax_type,registration_status,registration_effective_from,
      registration_details_verified,tax_collection_enabled,created_by,updated_by
    ) VALUES (
      v_business_id,'AU','GST',v_status,v_effective_from,false,false,p_actor_user_id,p_actor_user_id
    );
  END IF;

  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES (
    v_business_id,p_actor_user_id,'business',v_business_id,'business_created',
    jsonb_build_object('fields_supplied',jsonb_build_array(
      'legal_name','trading_name','country_code','currency_code','timezone','abn',
      'business_contacts','business_address','gst_registration_status'
    ))
  );
  INSERT INTO public.business_creation_idempotency(actor_user_id,idempotency_key,business_id)
  VALUES (p_actor_user_id,p_idempotency_key,v_business_id);

  RETURN jsonb_build_object(
    'status','created','business_id',v_business_id,'role','owner',
    'business_name',coalesce(v_trading_name,v_legal_name)
  );
END;
$$;

CREATE FUNCTION public.aamaz_update_business_profile(
  p_actor_user_id uuid,
  p_business_id uuid,
  p_business_profile jsonb,
  p_contact_profile jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_legal_name text;
  v_trading_name text;
  v_timezone text;
  v_abn text;
  v_old_business public.businesses%ROWTYPE;
  v_old_settings public.business_settings%ROWTYPE;
  v_new_business public.businesses%ROWTYPE;
  v_new_settings public.business_settings%ROWTYPE;
  v_changed text[] := ARRAY[]::text[];
BEGIN
  IF p_actor_user_id IS NULL OR p_business_id IS NULL
     OR jsonb_typeof(p_business_profile) <> 'object'
     OR jsonb_typeof(p_contact_profile) <> 'object'
     OR (p_business_profile - ARRAY['legal_name','trading_name','timezone']::text[] <> '{}'::jsonb)
     OR (p_contact_profile - ARRAY[
       'abn','contact_email','contact_phone','website','address_line_1','address_line_2',
       'suburb','state_region','postcode','invoice_prefix','invoice_due_days','invoice_notes'
     ]::text[] <> '{}'::jsonb) THEN
    RAISE EXCEPTION 'Invalid business profile update' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=p_actor_user_id AND m.is_active
      AND b.is_active AND m.role IN ('owner','admin')
  ) THEN
    RAISE EXCEPTION 'Owner or Admin access required for this business' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_old_business FROM public.businesses WHERE id=p_business_id FOR UPDATE;
  SELECT * INTO v_old_settings FROM public.business_settings WHERE business_id=p_business_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Business settings unavailable' USING ERRCODE = 'P0002'; END IF;

  IF p_business_profile ? 'legal_name' THEN
    v_legal_name := btrim(coalesce(p_business_profile->>'legal_name',''));
    IF length(v_legal_name) NOT BETWEEN 1 AND 200 THEN
      RAISE EXCEPTION 'Invalid legal name' USING ERRCODE = '22023';
    END IF;
  ELSE v_legal_name := v_old_business.legal_name; END IF;
  IF p_business_profile ? 'trading_name' THEN
    v_trading_name := nullif(btrim(coalesce(p_business_profile->>'trading_name','')),'');
    IF v_trading_name IS NOT NULL AND length(v_trading_name) > 200 THEN
      RAISE EXCEPTION 'Invalid trading name' USING ERRCODE = '22023';
    END IF;
  ELSE v_trading_name := v_old_business.trading_name; END IF;
  IF p_business_profile ? 'timezone' THEN
    v_timezone := p_business_profile->>'timezone';
    IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_timezone_names z WHERE z.name=v_timezone) THEN
      RAISE EXCEPTION 'Invalid timezone' USING ERRCODE = '22023';
    END IF;
  ELSE v_timezone := v_old_business.timezone; END IF;

  v_abn := CASE WHEN p_contact_profile ? 'abn'
    THEN nullif(btrim(coalesce(p_contact_profile->>'abn','')),'') ELSE v_old_settings.abn END;
  IF v_abn IS NOT NULL AND v_old_business.country_code='AU' AND NOT public.aamaz_valid_abn(v_abn) THEN
    RAISE EXCEPTION 'Invalid Australian Business Number' USING ERRCODE = '22023';
  ELSIF v_abn IS NOT NULL AND v_old_business.country_code<>'AU' THEN
    RAISE EXCEPTION 'ABN is only supported for Australian businesses' USING ERRCODE = '22023';
  END IF;

  UPDATE public.businesses SET legal_name=v_legal_name,trading_name=v_trading_name,timezone=v_timezone
  WHERE id=p_business_id RETURNING * INTO v_new_business;
  UPDATE public.business_settings SET
    abn=v_abn,
    contact_email=CASE WHEN p_contact_profile ? 'contact_email' THEN nullif(btrim(p_contact_profile->>'contact_email'),'') ELSE contact_email END,
    contact_phone=CASE WHEN p_contact_profile ? 'contact_phone' THEN nullif(btrim(p_contact_profile->>'contact_phone'),'') ELSE contact_phone END,
    website=CASE WHEN p_contact_profile ? 'website' THEN nullif(btrim(p_contact_profile->>'website'),'') ELSE website END,
    address_line_1=CASE WHEN p_contact_profile ? 'address_line_1' THEN nullif(btrim(p_contact_profile->>'address_line_1'),'') ELSE address_line_1 END,
    address_line_2=CASE WHEN p_contact_profile ? 'address_line_2' THEN nullif(btrim(p_contact_profile->>'address_line_2'),'') ELSE address_line_2 END,
    suburb=CASE WHEN p_contact_profile ? 'suburb' THEN nullif(btrim(p_contact_profile->>'suburb'),'') ELSE suburb END,
    state_region=CASE WHEN p_contact_profile ? 'state_region' THEN nullif(btrim(p_contact_profile->>'state_region'),'') ELSE state_region END,
    postcode=CASE WHEN p_contact_profile ? 'postcode' THEN nullif(btrim(p_contact_profile->>'postcode'),'') ELSE postcode END,
    invoice_prefix=CASE WHEN p_contact_profile ? 'invoice_prefix' THEN btrim(p_contact_profile->>'invoice_prefix') ELSE invoice_prefix END,
    invoice_due_days=CASE WHEN p_contact_profile ? 'invoice_due_days' THEN (p_contact_profile->>'invoice_due_days')::integer ELSE invoice_due_days END,
    invoice_notes=CASE WHEN p_contact_profile ? 'invoice_notes' THEN nullif(btrim(p_contact_profile->>'invoice_notes'),'') ELSE invoice_notes END
  WHERE business_id=p_business_id RETURNING * INTO v_new_settings;

  IF v_old_business.legal_name IS DISTINCT FROM v_new_business.legal_name THEN v_changed := array_append(v_changed,'legal_name'); END IF;
  IF v_old_business.trading_name IS DISTINCT FROM v_new_business.trading_name THEN v_changed := array_append(v_changed,'trading_name'); END IF;
  IF v_old_business.timezone IS DISTINCT FROM v_new_business.timezone THEN v_changed := array_append(v_changed,'timezone'); END IF;
  IF v_old_settings.abn IS DISTINCT FROM v_new_settings.abn THEN v_changed := array_append(v_changed,'abn'); END IF;
  IF v_old_settings.contact_email IS DISTINCT FROM v_new_settings.contact_email THEN v_changed := array_append(v_changed,'contact_email'); END IF;
  IF v_old_settings.contact_phone IS DISTINCT FROM v_new_settings.contact_phone THEN v_changed := array_append(v_changed,'contact_phone'); END IF;
  IF v_old_settings.website IS DISTINCT FROM v_new_settings.website THEN v_changed := array_append(v_changed,'website'); END IF;
  IF v_old_settings.address_line_1 IS DISTINCT FROM v_new_settings.address_line_1 THEN v_changed := array_append(v_changed,'address_line_1'); END IF;
  IF v_old_settings.address_line_2 IS DISTINCT FROM v_new_settings.address_line_2 THEN v_changed := array_append(v_changed,'address_line_2'); END IF;
  IF v_old_settings.suburb IS DISTINCT FROM v_new_settings.suburb THEN v_changed := array_append(v_changed,'suburb'); END IF;
  IF v_old_settings.state_region IS DISTINCT FROM v_new_settings.state_region THEN v_changed := array_append(v_changed,'state_region'); END IF;
  IF v_old_settings.postcode IS DISTINCT FROM v_new_settings.postcode THEN v_changed := array_append(v_changed,'postcode'); END IF;
  IF v_old_settings.invoice_prefix IS DISTINCT FROM v_new_settings.invoice_prefix THEN v_changed := array_append(v_changed,'invoice_prefix'); END IF;
  IF v_old_settings.invoice_due_days IS DISTINCT FROM v_new_settings.invoice_due_days THEN v_changed := array_append(v_changed,'invoice_due_days'); END IF;
  IF v_old_settings.invoice_notes IS DISTINCT FROM v_new_settings.invoice_notes THEN v_changed := array_append(v_changed,'invoice_notes'); END IF;

  IF cardinality(v_changed) > 0 THEN
    INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES (p_business_id,p_actor_user_id,'business',p_business_id,'business_profile_updated',
      jsonb_build_object('fields_changed',to_jsonb(v_changed)));
  END IF;
  RETURN jsonb_build_object('status','updated','business_id',p_business_id,'fields_changed',to_jsonb(v_changed));
END;
$$;

CREATE FUNCTION public.aamaz_audit_business_settings_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_fields jsonb;
BEGIN
  -- Service-only profile updates write their audit event inside the RPC with
  -- the validated actor id. Direct JWT updates still receive this redacted row.
  IF (SELECT auth.uid()) IS NULL THEN RETURN NEW; END IF;
  SELECT coalesce(jsonb_agg(key ORDER BY key),'[]'::jsonb) INTO v_fields
  FROM jsonb_each(to_jsonb(NEW)) n(key,value)
  WHERE value IS DISTINCT FROM (to_jsonb(OLD)->key)
    AND key NOT IN ('business_id','created_at','updated_at');
  IF jsonb_array_length(v_fields) > 0 THEN
    INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES (NEW.business_id,(SELECT auth.uid()),'business_settings',NEW.business_id,'business_settings_updated',
      jsonb_build_object('fields_changed',v_fields));
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_settings_audit_fields
AFTER UPDATE ON public.business_settings
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_settings_fields();

REVOKE ALL ON FUNCTION public.aamaz_create_first_business(uuid,uuid,jsonb,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_create_first_business(uuid,uuid,jsonb,jsonb,jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.aamaz_update_business_profile(uuid,uuid,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_update_business_profile(uuid,uuid,jsonb,jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.aamaz_audit_business_settings_fields() FROM PUBLIC,anon,authenticated,service_role;

COMMENT ON FUNCTION public.aamaz_create_first_business(uuid,uuid,jsonb,jsonb,jsonb) IS
'Service-only atomic first-business setup. Requires confirmed Auth user with no prior membership or pending invitation; grants only the initial Owner role, records field-name-only audit, and never activates tax collection.';
COMMENT ON FUNCTION public.aamaz_update_business_profile(uuid,uuid,jsonb,jsonb) IS
'Service-only atomic Owner/Admin business identity and contact update. Currency, country, tax registration and tax collection are excluded; audit stores changed field names only.';

COMMIT;
