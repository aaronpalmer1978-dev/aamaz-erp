-- Tenant-configured, non-posting physical product variants.
-- VAR records are children of a sellable parent SKU; this migration creates
-- no stock balances, stock movements, sales or accounting entries.
BEGIN;

CREATE FUNCTION public.aamaz_is_unique_identifier_alphabet(p_alphabet text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT p_alphabet IS NOT NULL AND length(p_alphabet) BETWEEN 2 AND 36
    AND p_alphabet ~ '^[a-z0-9]+$'
    AND (SELECT count(DISTINCT digit)=length(p_alphabet)
      FROM regexp_split_to_table(p_alphabet,'') AS digit)
$$;

CREATE TABLE public.tenant_identifier_suffix_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  identifier_type text NOT NULL,
  root_identifier_type text NOT NULL,
  root_segment_source text NOT NULL CHECK (root_segment_source IN ('template_number','parent_identifier')),
  suffix_alphabet text NOT NULL CHECK (
    public.aamaz_is_unique_identifier_alphabet(suffix_alphabet)
  ),
  suffix_separator text NOT NULL DEFAULT '-' CHECK (suffix_separator ~ '^[A-Z0-9._/-]{0,4}$'),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  reason text NOT NULL CHECK (reason=btrim(reason) AND length(reason) BETWEEN 3 AND 500),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,identifier_type),
  FOREIGN KEY (business_id,identifier_type)
    REFERENCES public.tenant_identifier_configs(business_id,identifier_type) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,root_identifier_type)
    REFERENCES public.tenant_identifier_configs(business_id,identifier_type) ON DELETE RESTRICT
);

CREATE TABLE public.business_product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL,
  variant_number bigint NOT NULL CHECK (variant_number > 0),
  variant_code text NOT NULL CHECK (variant_code=btrim(variant_code) AND length(variant_code) BETWEEN 1 AND 100),
  option_values jsonb NOT NULL CHECK (
    jsonb_typeof(option_values)='object' AND option_values <> '{}'::jsonb
    AND pg_column_size(option_values) <= 4000
  ),
  normalized_options jsonb NOT NULL CHECK (jsonb_typeof(normalized_options)='object'),
  lifecycle_status text NOT NULL DEFAULT 'active' CHECK (lifecycle_status IN ('active','archived')),
  idempotency_key text NOT NULL CHECK (idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120),
  request_fingerprint text NOT NULL CHECK (length(request_fingerprint)=32),
  last_change_reason text NOT NULL CHECK (last_change_reason=btrim(last_change_reason) AND length(last_change_reason) BETWEEN 3 AND 500),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,product_id,variant_number),
  UNIQUE (business_id,variant_code),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,product_id)
    REFERENCES public.business_products(business_id,id) ON DELETE RESTRICT
);
CREATE INDEX idx_business_product_variants_active
  ON public.business_product_variants(business_id,product_id,lifecycle_status,variant_number);
CREATE UNIQUE INDEX idx_business_product_variant_active_options
  ON public.business_product_variants(business_id,product_id,normalized_options)
  WHERE lifecycle_status='active';

CREATE FUNCTION public.aamaz_variant_alpha_suffix(p_value bigint,p_alphabet text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
  v_value bigint := p_value;
  v_base integer := length(p_alphabet);
  v_result text := '';
BEGIN
  IF p_value < 1 OR v_base < 2 THEN
    RAISE EXCEPTION 'Invalid variant suffix sequence configuration' USING ERRCODE='22023';
  END IF;
  WHILE v_value > 0 LOOP
    v_result := substr(p_alphabet,((v_value-1) % v_base)::integer+1,1) || v_result;
    v_value := (v_value-1) / v_base;
  END LOOP;
  RETURN v_result;
END;
$$;

CREATE FUNCTION public.aamaz_save_tenant_identifier_suffix_settings(
  p_business_id uuid,p_identifier_type text,p_root_identifier_type text,p_root_segment_source text,
  p_suffix_alphabet text,p_suffix_separator text,p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_alphabet text := lower(btrim(coalesce(p_suffix_alphabet,'')));
  v_separator text := coalesce(p_suffix_separator,'');
  v_reason text := btrim(coalesce(p_reason,''));
  v_row public.tenant_identifier_suffix_settings%ROWTYPE;
  v_before jsonb;
BEGIN
  IF v_actor IS NULL OR NOT public.aamaz_has_module_action_access(p_business_id,'business_configuration','edit')
     OR NOT EXISTS (
       SELECT 1 FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
       WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active AND b.is_active
     ) THEN
    RAISE EXCEPTION 'Business configuration edit permission required' USING ERRCODE='42501';
  END IF;
  IF p_identifier_type !~ '^[a-z][a-z0-9_]{1,49}$'
     OR p_root_identifier_type !~ '^[a-z][a-z0-9_]{1,49}$'
     OR p_root_segment_source NOT IN ('template_number','parent_identifier')
     OR (p_root_segment_source='template_number' AND p_root_identifier_type<>'manufacturing_family')
     OR (p_root_segment_source='parent_identifier' AND p_root_identifier_type<>'sellable_product')
     OR NOT public.aamaz_is_unique_identifier_alphabet(v_alphabet)
     OR v_separator !~ '^[A-Z0-9._/-]{0,4}$'
     OR length(v_reason) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'Invalid identifier suffix settings' USING ERRCODE='22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.tenant_identifier_configs
    WHERE business_id=p_business_id AND identifier_type=p_identifier_type AND is_enabled)
     OR NOT EXISTS (SELECT 1 FROM public.tenant_identifier_configs
    WHERE business_id=p_business_id AND identifier_type=p_root_identifier_type AND is_enabled) THEN
    RAISE EXCEPTION 'Enabled root and suffix identifier configurations are required' USING ERRCODE='55000';
  END IF;
  SELECT * INTO v_row FROM public.tenant_identifier_suffix_settings
    WHERE business_id=p_business_id AND identifier_type=p_identifier_type FOR UPDATE;
  IF FOUND THEN
    v_before := jsonb_build_object('root_identifier_type',v_row.root_identifier_type,
      'root_segment_source',v_row.root_segment_source,
      'suffix_alphabet',v_row.suffix_alphabet,'suffix_separator',v_row.suffix_separator,'revision',v_row.revision);
    UPDATE public.tenant_identifier_suffix_settings SET
      root_identifier_type=p_root_identifier_type,root_segment_source=p_root_segment_source,
      suffix_alphabet=v_alphabet,
      suffix_separator=v_separator,revision=revision+1,reason=v_reason,
      created_by=v_actor,updated_at=statement_timestamp()
    WHERE id=v_row.id RETURNING * INTO v_row;
  ELSE
    INSERT INTO public.tenant_identifier_suffix_settings(
      business_id,identifier_type,root_identifier_type,root_segment_source,suffix_alphabet,suffix_separator,reason,created_by
    ) VALUES (p_business_id,p_identifier_type,p_root_identifier_type,p_root_segment_source,v_alphabet,v_separator,v_reason,v_actor)
    RETURNING * INTO v_row;
  END IF;
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES (p_business_id,v_actor,'tenant_identifier_suffix_config',v_row.id,'identifier_suffix_config_saved',
    jsonb_build_object('before',v_before,'after',jsonb_build_object(
      'identifier_type',v_row.identifier_type,'root_identifier_type',v_row.root_identifier_type,
      'root_segment_source',v_row.root_segment_source,
      'suffix_alphabet',v_row.suffix_alphabet,'suffix_separator',v_row.suffix_separator,
      'revision',v_row.revision),'reason',v_reason));
  RETURN jsonb_build_object('settings',to_jsonb(v_row));
END;
$$;

CREATE FUNCTION public.aamaz_audit_business_product_variant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_action text;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.product_id IS DISTINCT FROM OLD.product_id OR NEW.variant_number IS DISTINCT FROM OLD.variant_number
       OR NEW.variant_code IS DISTINCT FROM OLD.variant_code OR NEW.option_values IS DISTINCT FROM OLD.option_values
       OR NEW.normalized_options IS DISTINCT FROM OLD.normalized_options
       OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
       OR NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint
       OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR OLD.lifecycle_status='archived' OR NEW.lifecycle_status<>'archived' THEN
      RAISE EXCEPTION 'Variant identity and options are immutable; archive only' USING ERRCODE='42501';
    END IF;
    NEW.updated_at := statement_timestamp();
    v_action := 'product_variant_archived';
  ELSE
    v_action := 'product_variant_created';
  END IF;
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES (NEW.business_id,(SELECT auth.uid()),'product_variant',NEW.id,v_action,
    jsonb_build_object('product_id',NEW.product_id,'variant_number',NEW.variant_number,
      'variant_code',NEW.variant_code,'option_values',NEW.option_values,
      'lifecycle_status',NEW.lifecycle_status,'reason',NEW.last_change_reason));
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_product_variants_audit
BEFORE INSERT OR UPDATE ON public.business_product_variants
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_product_variant();

CREATE FUNCTION public.aamaz_create_business_product_variant(
  p_business_id uuid,p_product_id uuid,p_option_values jsonb,p_idempotency_key text,p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_product public.business_products%ROWTYPE;
  v_template_number bigint;
  v_root_config public.tenant_identifier_configs%ROWTYPE;
  v_config public.tenant_identifier_configs%ROWTYPE;
  v_suffix_settings public.tenant_identifier_suffix_settings%ROWTYPE;
  v_display jsonb := '{}'::jsonb;
  v_normalized jsonb := '{}'::jsonb;
  v_option record;
  v_key text := btrim(coalesce(p_idempotency_key,''));
  v_reason text := btrim(coalesce(p_reason,''));
  v_fingerprint text;
  v_existing public.business_product_variants%ROWTYPE;
  v_number bigint;
  v_alpha text;
  v_root_segment_value text;
  v_suffix text;
  v_code text;
  v_new public.business_product_variants%ROWTYPE;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active AND b.is_active
  ) OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','create') THEN
    RAISE EXCEPTION 'Product variant create permission required' USING ERRCODE='42501';
  END IF;
  IF p_product_id IS NULL OR jsonb_typeof(p_option_values)<>'object' OR p_option_values='{}'::jsonb
     OR pg_column_size(p_option_values)>4000 OR length(v_key) NOT BETWEEN 1 AND 120
     OR length(v_reason) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'Invalid product variant request' USING ERRCODE='22023';
  END IF;
  IF (SELECT count(*) FROM jsonb_each(p_option_values)) > 20 THEN
    RAISE EXCEPTION 'A variant can have at most 20 option values' USING ERRCODE='22023';
  END IF;
  FOR v_option IN SELECT key,value FROM jsonb_each(p_option_values) LOOP
    IF jsonb_typeof(v_option.value)<>'string' OR length(btrim(v_option.key)) NOT BETWEEN 1 AND 80
       OR length(btrim(v_option.value #>> '{}')) NOT BETWEEN 1 AND 120 THEN
      RAISE EXCEPTION 'Variant options must be named, non-empty text values' USING ERRCODE='22023';
    END IF;
    IF v_normalized ? lower(btrim(v_option.key)) THEN
      RAISE EXCEPTION 'Variant option names must be unique after normalization' USING ERRCODE='22023';
    END IF;
    v_display := v_display || jsonb_build_object(btrim(v_option.key),btrim(v_option.value #>> '{}'));
    v_normalized := v_normalized || jsonb_build_object(lower(btrim(v_option.key)),lower(btrim(v_option.value #>> '{}')));
  END LOOP;
  v_fingerprint := md5(jsonb_build_object('business_id',p_business_id,'product_id',p_product_id,
    'options',v_normalized,'reason',v_reason)::text);

  SELECT * INTO v_product FROM public.business_products
    WHERE business_id=p_business_id AND id=p_product_id AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active parent product is required for variant creation' USING ERRCODE='P0002'; END IF;

  SELECT * INTO v_existing FROM public.business_product_variants
    WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing.request_fingerprint<>v_fingerprint THEN
      RAISE EXCEPTION 'Idempotency key reused with different variant details' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object('variant',to_jsonb(v_existing),'replayed',true);
  END IF;
  SELECT * INTO v_config FROM public.tenant_identifier_configs
    WHERE business_id=p_business_id AND identifier_type='product_variant' AND is_enabled FOR SHARE;
  IF NOT FOUND OR NOT v_config.automatic_generation_enabled THEN
    RAISE EXCEPTION 'Product variant identifiers are not configured for this business' USING ERRCODE='55000';
  END IF;
  SELECT * INTO v_suffix_settings FROM public.tenant_identifier_suffix_settings
    WHERE business_id=p_business_id AND identifier_type='product_variant' FOR SHARE;
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.tenant_identifier_configs
      WHERE business_id=p_business_id AND identifier_type=v_suffix_settings.root_identifier_type AND is_enabled) THEN
    RAISE EXCEPTION 'Product variant suffix settings are not configured for this business' USING ERRCODE='55000';
  END IF;
  IF position('{suffix}' in v_config.format_template)=0 THEN
    RAISE EXCEPTION 'Variant identifier format must include a suffix placeholder' USING ERRCODE='55000';
  END IF;

  SELECT * INTO v_root_config FROM public.tenant_identifier_configs
    WHERE business_id=p_business_id AND identifier_type=v_suffix_settings.root_identifier_type AND is_enabled FOR SHARE;
  IF v_suffix_settings.root_segment_source='template_number' THEN
    IF v_product.source_template_id IS NULL THEN
      RAISE EXCEPTION 'This tenant requires a manufacturing family before creating variants' USING ERRCODE='P0002';
    END IF;
    SELECT template_number INTO v_template_number FROM public.business_product_templates
      WHERE business_id=p_business_id AND id=v_product.source_template_id AND lifecycle_status='promoted';
    IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM public.identifier_aliases
      WHERE business_id=p_business_id AND identifier_type=v_suffix_settings.root_identifier_type
        AND entity_type='product_template' AND entity_id=v_product.source_template_id AND is_current) THEN
      RAISE EXCEPTION 'Promoted manufacturing family identifier is required' USING ERRCODE='P0002';
    END IF;
    v_root_segment_value := lpad(v_template_number::text,v_root_config.sequence_length,'0');
  ELSE
    SELECT identifier_value INTO v_root_segment_value FROM public.identifier_aliases
      WHERE business_id=p_business_id AND identifier_type=v_suffix_settings.root_identifier_type
        AND entity_type='product' AND entity_id=p_product_id AND is_current;
    IF NOT FOUND THEN RAISE EXCEPTION 'Current parent product identifier is required' USING ERRCODE='P0002'; END IF;
  END IF;

  SELECT coalesce(max(variant_number),0)+1 INTO v_number FROM public.business_product_variants
    WHERE business_id=p_business_id AND product_id=p_product_id;
  v_alpha := public.aamaz_variant_alpha_suffix(v_number,v_suffix_settings.suffix_alphabet);
  v_suffix := v_suffix_settings.suffix_separator || v_alpha || v_config.suffix;
  v_code := replace(replace(replace(replace(v_config.format_template,
    '{prefix}',v_config.prefix),'{separator}',v_config.separator),'{number}',v_root_segment_value),'{suffix}',v_suffix);

  INSERT INTO public.business_product_variants(
    business_id,product_id,variant_number,variant_code,option_values,normalized_options,
    idempotency_key,request_fingerprint,last_change_reason,created_by
  ) VALUES (
    p_business_id,p_product_id,v_number,v_code,v_display,v_normalized,v_key,v_fingerprint,v_reason,v_actor
  ) RETURNING * INTO v_new;
  INSERT INTO public.identifier_aliases(
    business_id,identifier_type,identifier_value,entity_type,entity_id,reason,created_by
  ) VALUES (p_business_id,'product_variant',v_code,'product_variant',v_new.id,v_reason,v_actor);
  RETURN jsonb_build_object('variant',to_jsonb(v_new),'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_archive_business_product_variant(
  p_business_id uuid,p_variant_id uuid,p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_row public.business_product_variants%ROWTYPE; v_reason text := btrim(coalesce(p_reason,''));
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=(SELECT auth.uid()) AND m.is_active AND b.is_active
  ) OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','edit') THEN
    RAISE EXCEPTION 'Product variant edit permission required' USING ERRCODE='42501';
  END IF;
  IF length(v_reason) NOT BETWEEN 3 AND 500 THEN RAISE EXCEPTION 'Archive reason is required' USING ERRCODE='22023'; END IF;
  UPDATE public.business_product_variants SET lifecycle_status='archived',last_change_reason=v_reason
    WHERE business_id=p_business_id AND id=p_variant_id AND lifecycle_status='active' RETURNING * INTO v_row;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active variant not found' USING ERRCODE='P0002'; END IF;
  RETURN jsonb_build_object('variant',to_jsonb(v_row));
END;
$$;

ALTER TABLE public.tenant_identifier_suffix_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_product_variants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tenant_identifier_suffix_settings,public.business_product_variants FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.tenant_identifier_suffix_settings,public.business_product_variants TO authenticated;
CREATE POLICY tenant_identifier_suffix_settings_read ON public.tenant_identifier_suffix_settings
  FOR SELECT TO authenticated USING (public.aamaz_is_business_member(business_id));
CREATE POLICY business_product_variants_read ON public.business_product_variants
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));

REVOKE ALL ON FUNCTION public.aamaz_variant_alpha_suffix(bigint,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_is_unique_identifier_alphabet(text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_business_product_variant() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_save_tenant_identifier_suffix_settings(uuid,text,text,text,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_create_business_product_variant(uuid,uuid,jsonb,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_archive_business_product_variant(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_save_tenant_identifier_suffix_settings(uuid,text,text,text,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_create_business_product_variant(uuid,uuid,jsonb,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_archive_business_product_variant(uuid,uuid,text) TO authenticated;

COMMENT ON TABLE public.business_product_variants IS
  'Non-posting physical configurations under one sellable parent SKU. No per-variant stock balance is created; stocktake composition policy is a separate milestone.';
COMMENT ON TABLE public.tenant_identifier_suffix_settings IS
  'Tenant-specific suffix alphabet, suffix separator and root identifier type for identifiers that append a sequence suffix.';

COMMIT;
