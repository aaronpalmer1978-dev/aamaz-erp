-- Core tenant-scoped human-readable identifiers. UUIDs remain all relational
-- keys. Identifier formats and sequences are configuration data, not AAMAZ
-- constants in product, inventory or transaction code.
BEGIN;

CREATE TABLE public.tenant_identifier_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  identifier_type text NOT NULL CHECK (identifier_type ~ '^[a-z][a-z0-9_]{1,49}$'),
  prefix text NOT NULL DEFAULT '' CHECK (prefix ~ '^[A-Z0-9]{0,16}$'),
  separator text NOT NULL DEFAULT '-' CHECK (separator ~ '^[A-Z0-9._/-]{0,4}$'),
  suffix text NOT NULL DEFAULT '' CHECK (suffix ~ '^[A-Z0-9]{0,16}$'),
  sequence_length smallint NOT NULL DEFAULT 5 CHECK (sequence_length BETWEEN 1 AND 18),
  starting_value bigint NOT NULL DEFAULT 1 CHECK (starting_value > 0),
  format_template text NOT NULL DEFAULT '{prefix}{separator}{number}{suffix}'
    CHECK (format_template ~ '^[A-Za-z0-9{}._/-]{1,80}$'
      AND length(format_template)-length(replace(format_template,'{number}',''))=8
      AND replace(replace(replace(replace(format_template,'{prefix}',''),'{separator}',''),'{number}',''),'{suffix}','') !~ '[{}]'),
  automatic_generation_enabled boolean NOT NULL DEFAULT true,
  manual_assignment_enabled boolean NOT NULL DEFAULT false,
  is_enabled boolean NOT NULL DEFAULT true,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  reason text NOT NULL CHECK (reason=btrim(reason) AND length(reason) BETWEEN 3 AND 500),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,identifier_type),
  UNIQUE (business_id,id)
);

CREATE TABLE public.tenant_identifier_sequences (
  business_id uuid NOT NULL,
  identifier_type text NOT NULL,
  config_id uuid NOT NULL,
  next_value bigint NOT NULL CHECK (next_value > 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id,identifier_type),
  FOREIGN KEY (business_id,identifier_type)
    REFERENCES public.tenant_identifier_configs(business_id,identifier_type) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,config_id)
    REFERENCES public.tenant_identifier_configs(business_id,id) ON DELETE RESTRICT
);

CREATE TABLE public.identifier_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  identifier_type text NOT NULL CHECK (identifier_type ~ '^[a-z][a-z0-9_]{1,49}$'),
  identifier_value text NOT NULL CHECK (
    identifier_value=btrim(identifier_value) AND length(identifier_value) BETWEEN 1 AND 100
  ),
  entity_type text NOT NULL CHECK (entity_type ~ '^[a-z][a-z0-9_]{1,49}$'),
  entity_id uuid NOT NULL,
  is_current boolean NOT NULL DEFAULT true,
  supersedes_alias_id uuid,
  reason text NOT NULL CHECK (reason=btrim(reason) AND length(reason) BETWEEN 3 AND 500),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  FOREIGN KEY (business_id,supersedes_alias_id)
    REFERENCES public.identifier_aliases(business_id,id) ON DELETE RESTRICT
);
CREATE UNIQUE INDEX idx_identifier_alias_unique_namespace
  ON public.identifier_aliases(business_id,identifier_type,lower(identifier_value));
CREATE UNIQUE INDEX idx_identifier_alias_one_current_per_entity
  ON public.identifier_aliases(business_id,identifier_type,entity_type,entity_id)
  WHERE is_current;
CREATE INDEX idx_identifier_alias_entity
  ON public.identifier_aliases(business_id,entity_type,entity_id,created_at DESC);

CREATE FUNCTION public.aamaz_reject_identifier_alias_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Identifier aliases are immutable; issue a new alias through the controlled RPC'
    USING ERRCODE='42501';
END;
$$;
CREATE TRIGGER trg_identifier_alias_immutable
BEFORE UPDATE OR DELETE ON public.identifier_aliases
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_identifier_alias_mutation();

ALTER TABLE public.tenant_identifier_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_identifier_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.identifier_aliases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tenant_identifier_configs,public.tenant_identifier_sequences,public.identifier_aliases
  FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.tenant_identifier_configs,public.identifier_aliases TO authenticated;
CREATE POLICY tenant_identifier_configs_read ON public.tenant_identifier_configs
  FOR SELECT TO authenticated USING (public.aamaz_is_business_member(business_id));
CREATE POLICY identifier_aliases_read ON public.identifier_aliases
  FOR SELECT TO authenticated USING (public.aamaz_is_business_member(business_id));

CREATE FUNCTION public.aamaz_create_default_identifier_config()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_config uuid;
BEGIN
  INSERT INTO public.tenant_identifier_configs(
    business_id,identifier_type,prefix,separator,sequence_length,starting_value,
    format_template,automatic_generation_enabled,manual_assignment_enabled,reason
  ) VALUES (
    NEW.id,'sellable_product','SKU','-',5,1,'{prefix}{separator}{number}{suffix}',true,true,
    'Initial generic tenant identifier configuration'
  ) RETURNING id INTO v_config;
  INSERT INTO public.tenant_identifier_sequences(business_id,identifier_type,config_id,next_value)
  VALUES (NEW.id,'sellable_product',v_config,1);
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_default_identifier_config
AFTER INSERT ON public.businesses FOR EACH ROW
EXECUTE FUNCTION public.aamaz_create_default_identifier_config();
REVOKE ALL ON FUNCTION public.aamaz_create_default_identifier_config() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.aamaz_save_tenant_identifier_config(
  p_business_id uuid,p_identifier_type text,p_prefix text,p_separator text,p_suffix text,
  p_sequence_length smallint,p_starting_value bigint,p_format_template text,
  p_automatic_generation_enabled boolean,p_manual_assignment_enabled boolean,
  p_is_enabled boolean,p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_config public.tenant_identifier_configs%ROWTYPE;
  v_before jsonb;
  v_prefix text := upper(btrim(coalesce(p_prefix,'')));
  v_separator text := coalesce(p_separator,'');
  v_suffix text := upper(btrim(coalesce(p_suffix,'')));
  v_reason text := btrim(coalesce(p_reason,''));
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active AND b.is_active
  ) OR NOT public.aamaz_has_module_action_access(p_business_id,'business_configuration','edit') THEN
    RAISE EXCEPTION 'Business configuration edit permission required' USING ERRCODE='42501';
  END IF;
  IF p_identifier_type !~ '^[a-z][a-z0-9_]{1,49}$'
     OR v_prefix !~ '^[A-Z0-9]{0,16}$' OR v_separator !~ '^[A-Z0-9._/-]{0,4}$'
     OR v_suffix !~ '^[A-Z0-9]{0,16}$'
     OR p_sequence_length NOT BETWEEN 1 AND 18 OR p_starting_value < 1
     OR p_format_template !~ '^[A-Za-z0-9{}._/-]{1,80}$'
     OR length(p_format_template)-length(replace(p_format_template,'{number}',''))<>8
     OR replace(replace(replace(replace(p_format_template,'{prefix}',''),'{separator}',''),'{number}',''),'{suffix}','') ~ '[{}]'
     OR p_automatic_generation_enabled IS NULL OR p_manual_assignment_enabled IS NULL
     OR p_is_enabled IS NULL OR length(v_reason) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'Invalid identifier configuration' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_config FROM public.tenant_identifier_configs
  WHERE business_id=p_business_id AND identifier_type=p_identifier_type FOR UPDATE;
  IF FOUND THEN
    v_before := jsonb_build_object(
      'prefix',v_config.prefix,'separator',v_config.separator,'suffix',v_config.suffix,
      'sequence_length',v_config.sequence_length,'starting_value',v_config.starting_value,
      'format_template',v_config.format_template,'automatic_generation_enabled',v_config.automatic_generation_enabled,
      'manual_assignment_enabled',v_config.manual_assignment_enabled,'is_enabled',v_config.is_enabled,
      'revision',v_config.revision
    );
    UPDATE public.tenant_identifier_configs SET
      prefix=v_prefix,separator=v_separator,suffix=v_suffix,sequence_length=p_sequence_length,
      starting_value=p_starting_value,format_template=p_format_template,
      automatic_generation_enabled=p_automatic_generation_enabled,
      manual_assignment_enabled=p_manual_assignment_enabled,is_enabled=p_is_enabled,
      revision=revision+1,reason=v_reason,created_by=v_actor,updated_at=statement_timestamp()
    WHERE id=v_config.id RETURNING * INTO v_config;
    UPDATE public.tenant_identifier_sequences SET
      config_id=v_config.id,next_value=greatest(next_value,p_starting_value),updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND identifier_type=p_identifier_type;
  ELSE
    INSERT INTO public.tenant_identifier_configs(
      business_id,identifier_type,prefix,separator,suffix,sequence_length,starting_value,
      format_template,automatic_generation_enabled,manual_assignment_enabled,is_enabled,reason,created_by
    ) VALUES (
      p_business_id,p_identifier_type,v_prefix,v_separator,v_suffix,p_sequence_length,p_starting_value,
      p_format_template,p_automatic_generation_enabled,p_manual_assignment_enabled,p_is_enabled,v_reason,v_actor
    ) RETURNING * INTO v_config;
    INSERT INTO public.tenant_identifier_sequences(business_id,identifier_type,config_id,next_value)
    VALUES (p_business_id,p_identifier_type,v_config.id,p_starting_value);
  END IF;
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES (p_business_id,v_actor,'tenant_identifier_config',v_config.id,'identifier_config_saved',
    jsonb_build_object('before',v_before,'after',jsonb_build_object(
      'identifier_type',p_identifier_type,'prefix',v_config.prefix,'separator',v_config.separator,
      'suffix',v_config.suffix,'sequence_length',v_config.sequence_length,
      'starting_value',v_config.starting_value,'format_template',v_config.format_template,
      'automatic_generation_enabled',v_config.automatic_generation_enabled,
      'manual_assignment_enabled',v_config.manual_assignment_enabled,'is_enabled',v_config.is_enabled,
      'revision',v_config.revision),'reason',v_reason));
  RETURN jsonb_build_object('config',to_jsonb(v_config));
END;
$$;

CREATE FUNCTION public.aamaz_allocate_tenant_identifier(
  p_business_id uuid,p_identifier_type text,p_entity_type text,p_entity_id uuid,
  p_manual_value text DEFAULT NULL,p_reason text DEFAULT 'Catalog record created'
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_config public.tenant_identifier_configs%ROWTYPE;
  v_sequence public.tenant_identifier_sequences%ROWTYPE;
  v_value bigint;
  v_code text;
  v_reason text := btrim(coalesce(p_reason,''));
  v_manual text := upper(btrim(coalesce(p_manual_value,'')));
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=(SELECT auth.uid()) AND m.is_active AND b.is_active
  ) OR p_entity_id IS NULL OR p_entity_type !~ '^[a-z][a-z0-9_]{1,49}$'
     OR length(v_reason) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'Active business membership and a valid entity are required' USING ERRCODE='42501';
  END IF;
  SELECT * INTO v_config FROM public.tenant_identifier_configs
  WHERE business_id=p_business_id AND identifier_type=p_identifier_type AND is_enabled=true FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Identifier type is not configured for this business' USING ERRCODE='55000'; END IF;
  IF v_manual <> '' THEN
    IF NOT v_config.manual_assignment_enabled OR length(v_manual)>100
       OR v_manual !~ '^[A-Z0-9._/-]+$' THEN
      RAISE EXCEPTION 'Controlled manual identifiers are not enabled or the value is invalid' USING ERRCODE='22023';
    END IF;
    v_code := v_manual;
  ELSE
    IF NOT v_config.automatic_generation_enabled THEN
      RAISE EXCEPTION 'Automatic identifiers are disabled for this business' USING ERRCODE='55000';
    END IF;
    SELECT * INTO v_sequence FROM public.tenant_identifier_sequences
    WHERE business_id=p_business_id AND identifier_type=p_identifier_type FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Identifier sequence is not configured' USING ERRCODE='55000'; END IF;
    v_value := v_sequence.next_value;
    LOOP
      v_code := replace(replace(replace(replace(v_config.format_template,'{prefix}',v_config.prefix),
        '{separator}',v_config.separator),'{number}',
        CASE WHEN length(v_value::text)>=v_config.sequence_length THEN v_value::text
             ELSE lpad(v_value::text,v_config.sequence_length,'0') END),'{suffix}',v_config.suffix);
      EXIT WHEN NOT EXISTS (
        SELECT 1 FROM public.identifier_aliases a
        WHERE a.business_id=p_business_id AND a.identifier_type=p_identifier_type
          AND lower(a.identifier_value)=lower(v_code)
      );
      v_value := v_value+1;
      IF v_value=9223372036854775807 THEN RAISE EXCEPTION 'Identifier sequence exhausted' USING ERRCODE='22003'; END IF;
    END LOOP;
    UPDATE public.tenant_identifier_sequences SET next_value=v_value+1,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND identifier_type=p_identifier_type;
  END IF;
  INSERT INTO public.identifier_aliases(
    business_id,identifier_type,identifier_value,entity_type,entity_id,reason,created_by
  ) VALUES (p_business_id,p_identifier_type,v_code,p_entity_type,p_entity_id,v_reason,(SELECT auth.uid()));
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES (p_business_id,(SELECT auth.uid()),'identifier_alias',p_entity_id,'identifier_issued',
    jsonb_build_object('identifier_type',p_identifier_type,'identifier_value',v_code,'entity_type',p_entity_type,'reason',v_reason));
  RETURN jsonb_build_object('identifier_value',v_code,'sequence_value',v_value,'config_revision',v_config.revision);
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_save_tenant_identifier_config(uuid,text,text,text,text,smallint,bigint,text,boolean,boolean,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_save_tenant_identifier_config(uuid,text,text,text,text,smallint,bigint,text,boolean,boolean,boolean,text) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_allocate_tenant_identifier(uuid,text,text,uuid,text,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_identifier_alias_mutation() FROM PUBLIC,anon,authenticated;

-- Existing tenants receive a generic product-code configuration. AAMAZ-specific
-- identifiers are installed as tenant data in the owner seed, not in shared
-- formatting constraints or application code.
INSERT INTO public.tenant_identifier_configs(
  business_id,identifier_type,prefix,separator,suffix,sequence_length,starting_value,
  format_template,automatic_generation_enabled,manual_assignment_enabled,is_enabled,reason
)
SELECT b.id,'sellable_product','SKU','-','',5,1,'{prefix}{separator}{number}{suffix}',true,true,true,
  'Initial generic tenant identifier configuration'
FROM public.businesses b
ON CONFLICT (business_id,identifier_type) DO NOTHING;
INSERT INTO public.tenant_identifier_sequences(business_id,identifier_type,config_id,next_value)
SELECT c.business_id,c.identifier_type,c.id,c.starting_value
FROM public.tenant_identifier_configs c
ON CONFLICT (business_id,identifier_type) DO NOTHING;

-- Existing TPL rows prove that this tenant used a manufacturing-family code.
INSERT INTO public.tenant_identifier_configs(
  business_id,identifier_type,prefix,separator,suffix,sequence_length,starting_value,
  format_template,automatic_generation_enabled,manual_assignment_enabled,is_enabled,reason
)
SELECT DISTINCT t.business_id,'manufacturing_family','TPL','-','',5,1,
  '{prefix}{separator}{number}{suffix}',true,true,true,'Preserve existing TPL identifier convention'
FROM public.business_product_templates t
ON CONFLICT (business_id,identifier_type) DO NOTHING;
INSERT INTO public.tenant_identifier_sequences(business_id,identifier_type,config_id,next_value)
SELECT c.business_id,c.identifier_type,c.id,greatest(c.starting_value,coalesce(max(t.template_number),0)+1)
FROM public.tenant_identifier_configs c
LEFT JOIN public.business_product_templates t ON t.business_id=c.business_id
WHERE c.identifier_type='manufacturing_family'
GROUP BY c.business_id,c.identifier_type,c.id,c.starting_value
ON CONFLICT (business_id,identifier_type) DO NOTHING;

-- Convert the previously generated TPL display column to a persisted identifier.
ALTER TABLE public.business_product_templates ALTER COLUMN template_code DROP EXPRESSION;
INSERT INTO public.identifier_aliases(business_id,identifier_type,identifier_value,entity_type,entity_id,reason)
SELECT business_id,'manufacturing_family',template_code,'product_template',id,'Preserved identifier from prior TPL workflow'
FROM public.business_product_templates
ON CONFLICT DO NOTHING;
INSERT INTO public.identifier_aliases(business_id,identifier_type,identifier_value,entity_type,entity_id,reason)
SELECT business_id,'sellable_product',sku,'product',id,'Preserved existing product identifier'
FROM public.business_products
ON CONFLICT DO NOTHING;

CREATE FUNCTION public.aamaz_register_business_product_identifier()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_existing public.identifier_aliases%ROWTYPE;
  v_config public.tenant_identifier_configs%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.sku IS DISTINCT FROM OLD.sku THEN
      RAISE EXCEPTION 'Use the controlled identifier-change workflow to preserve aliases'
        USING ERRCODE='42501';
    END IF;
    RETURN NEW;
  END IF;
  SELECT * INTO v_existing FROM public.identifier_aliases
  WHERE business_id=NEW.business_id AND identifier_type='sellable_product'
    AND entity_type='product' AND entity_id=NEW.id AND is_current=true;
  IF FOUND THEN
    IF v_existing.identifier_value <> NEW.sku THEN
      RAISE EXCEPTION 'Product identifier does not match its current tenant alias'
        USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END IF;
  SELECT * INTO v_config FROM public.tenant_identifier_configs
  WHERE business_id=NEW.business_id AND identifier_type='sellable_product' AND is_enabled=true;
  IF NOT FOUND OR NOT v_config.manual_assignment_enabled THEN
    RAISE EXCEPTION 'Manual product identifiers are disabled for this business'
      USING ERRCODE='55000';
  END IF;
  INSERT INTO public.identifier_aliases(
    business_id,identifier_type,identifier_value,entity_type,entity_id,reason,created_by
  ) VALUES (
    NEW.business_id,'sellable_product',NEW.sku,'product',NEW.id,
    'Registered with product creation',(SELECT auth.uid())
  );
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    NEW.business_id,(SELECT auth.uid()),'identifier_alias',NEW.id,'identifier_registered',
    jsonb_build_object('identifier_type','sellable_product','identifier_value',NEW.sku,
      'entity_type','product','reason','Registered with product creation')
  );
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_products_identifier_insert
BEFORE INSERT ON public.business_products
FOR EACH ROW EXECUTE FUNCTION public.aamaz_register_business_product_identifier();
CREATE TRIGGER trg_business_products_identifier_update
BEFORE UPDATE OF sku ON public.business_products
FOR EACH ROW EXECUTE FUNCTION public.aamaz_register_business_product_identifier();
REVOKE ALL ON FUNCTION public.aamaz_register_business_product_identifier() FROM PUBLIC,anon,authenticated;

-- Future template creation allocates the configured manufacturing-family code.
DROP FUNCTION public.aamaz_create_business_product_template(uuid,text,text,text,text,numeric,jsonb,text);
CREATE FUNCTION public.aamaz_create_business_product_template(
  p_business_id uuid,p_template_name text,p_description text,p_category text,
  p_viability_notes text,p_expected_rrp numeric,p_costing_snapshot jsonb,p_idempotency_key text,
  p_manual_template_identifier text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_name text := btrim(coalesce(p_template_name,''));
  v_description text := nullif(btrim(coalesce(p_description,'')),'');
  v_category text := nullif(btrim(coalesce(p_category,'')),'');
  v_notes text := nullif(btrim(coalesce(p_viability_notes,'')),'');
  v_key text := btrim(coalesce(p_idempotency_key,''));
  v_fingerprint text;
  v_existing public.business_product_templates%ROWTYPE;
  v_new public.business_product_templates%ROWTYPE;
  v_identifier jsonb;
  v_number bigint;
  v_id uuid := gen_random_uuid();
BEGIN
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','create') THEN
    RAISE EXCEPTION 'Product template create permission required' USING ERRCODE='42501';
  END IF;
  IF length(v_name) NOT BETWEEN 1 AND 160 OR length(v_description)>2000 OR length(v_category)>100
     OR length(v_notes)>2000 OR p_expected_rrp IS NULL OR p_expected_rrp<=0
     OR p_expected_rrp<>round(p_expected_rrp,2) OR p_costing_snapshot IS NULL
     OR jsonb_typeof(p_costing_snapshot)<>'object' OR p_costing_snapshot='{}'::jsonb
     OR pg_column_size(p_costing_snapshot)>12000 OR length(v_key) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid product template request' USING ERRCODE='22023';
  END IF;
  v_fingerprint := md5(jsonb_build_object(
    'business_id',p_business_id,'template_name',v_name,'description',v_description,
    'category',v_category,'viability_notes',v_notes,'expected_rrp',p_expected_rrp,
    'costing_snapshot',p_costing_snapshot,'manual_template_identifier',nullif(upper(btrim(coalesce(p_manual_template_identifier,''))),'')
  )::text);
  SELECT * INTO v_existing FROM public.business_product_templates
  WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing.request_fingerprint<>v_fingerprint THEN
      RAISE EXCEPTION 'Idempotency key was already used for different template content' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object('template',jsonb_set(to_jsonb(v_existing),'{expected_rrp}',to_jsonb(v_existing.expected_rrp::text),true),'replayed',true);
  END IF;
  INSERT INTO public.business_product_template_counters(business_id,last_template_number)
  VALUES (p_business_id,0) ON CONFLICT (business_id) DO NOTHING;
  UPDATE public.business_product_template_counters SET last_template_number=last_template_number+1
  WHERE business_id=p_business_id RETURNING last_template_number INTO v_number;
  v_identifier := public.aamaz_allocate_tenant_identifier(
    p_business_id,'manufacturing_family','product_template',v_id,p_manual_template_identifier,
    'Product viability template created'
  );
  INSERT INTO public.business_product_templates(
    id,business_id,template_number,template_code,template_name,description,category,viability_notes,
    expected_rrp,costing_snapshot,last_change_reason,idempotency_key,request_fingerprint,created_by
  ) VALUES (
    v_id,p_business_id,v_number,v_identifier->>'identifier_value',v_name,v_description,v_category,v_notes,
    p_expected_rrp,p_costing_snapshot,'Initial viability estimate',v_key,v_fingerprint,v_actor
  ) RETURNING * INTO v_new;
  RETURN jsonb_build_object('template',jsonb_set(to_jsonb(v_new),'{expected_rrp}',to_jsonb(v_new.expected_rrp::text),true),'replayed',false);
END;
$$;
REVOKE ALL ON FUNCTION public.aamaz_create_business_product_template(uuid,text,text,text,text,numeric,jsonb,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_business_product_template(uuid,text,text,text,text,numeric,jsonb,text,text) TO authenticated;

-- Preserve the existing API signature. It delegates to the configurable form
-- and lets existing clients omit an optional manual TPL identifier.
CREATE FUNCTION public.aamaz_create_business_product_template(
  p_business_id uuid,p_template_name text,p_description text,p_category text,
  p_viability_notes text,p_expected_rrp numeric,p_costing_snapshot jsonb,p_idempotency_key text
) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.aamaz_create_business_product_template(
    p_business_id,p_template_name,p_description,p_category,p_viability_notes,
    p_expected_rrp,p_costing_snapshot,p_idempotency_key,NULL
  );
$$;
REVOKE ALL ON FUNCTION public.aamaz_create_business_product_template(uuid,text,text,text,text,numeric,jsonb,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_business_product_template(uuid,text,text,text,text,numeric,jsonb,text) TO authenticated;

COMMENT ON TABLE public.tenant_identifier_configs IS 'Business-specific, revisioned human-readable identifier format configuration. UUIDs remain relational keys.';
COMMENT ON TABLE public.tenant_identifier_sequences IS 'Atomic per-business/per-identifier-type sequence state; values are never decremented or reused.';
COMMENT ON TABLE public.identifier_aliases IS 'Immutable current and historical human-readable identifier aliases by tenant and namespace.';

COMMIT;
