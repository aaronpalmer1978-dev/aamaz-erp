-- AAMAZ ERP: persist non-sellable product viability estimates as TPL records.
-- This migration creates no sellable SKU, stock, sale, tax posting, or journal.
BEGIN;

CREATE TABLE public.business_product_template_counters (
  business_id uuid PRIMARY KEY REFERENCES public.businesses(id) ON DELETE RESTRICT,
  last_template_number bigint NOT NULL DEFAULT 0 CHECK (last_template_number >= 0)
);

CREATE TABLE public.business_product_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  template_number bigint NOT NULL CHECK (template_number > 0),
  template_code text GENERATED ALWAYS AS ('TPL-' || template_number::text) STORED,
  template_name text NOT NULL CHECK (
    template_name = btrim(template_name) AND length(template_name) BETWEEN 1 AND 160
  ),
  description text CHECK (description IS NULL OR (description = btrim(description) AND length(description) <= 2000)),
  category text CHECK (category IS NULL OR (category = btrim(category) AND length(category) <= 100)),
  viability_notes text CHECK (
    viability_notes IS NULL OR (viability_notes = btrim(viability_notes) AND length(viability_notes) <= 2000)
  ),
  lifecycle_status text NOT NULL DEFAULT 'draft' CHECK (lifecycle_status IN ('draft','archived')),
  expected_rrp numeric(14,2) NOT NULL CHECK (expected_rrp > 0),
  expected_rrp_text text GENERATED ALWAYS AS (expected_rrp::text) STORED,
  costing_snapshot jsonb NOT NULL CHECK (jsonb_typeof(costing_snapshot) = 'object' AND costing_snapshot <> '{}'::jsonb),
  last_change_reason text NOT NULL CHECK (length(btrim(last_change_reason)) BETWEEN 3 AND 500),
  idempotency_key text NOT NULL CHECK (idempotency_key = btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120),
  request_fingerprint text NOT NULL CHECK (length(request_fingerprint) = 32),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,template_number),
  UNIQUE (business_id,template_code),
  UNIQUE (business_id,idempotency_key)
);

CREATE INDEX idx_business_product_templates_status
  ON public.business_product_templates(business_id,lifecycle_status,template_number DESC);

CREATE FUNCTION public.aamaz_track_business_product_template()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.business_id IS DISTINCT FROM OLD.business_id
     OR NEW.template_number IS DISTINCT FROM OLD.template_number
     OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
     OR NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'TPL identity is immutable' USING ERRCODE='42501';
  END IF;
  IF OLD.lifecycle_status = 'archived' AND NEW IS DISTINCT FROM OLD THEN
    RAISE EXCEPTION 'Archived TPL records cannot be changed' USING ERRCODE='42501';
  END IF;
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.aamaz_audit_business_product_template()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_action text;
  v_before jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'product_template_created';
    v_before := NULL;
  ELSE
    v_action := CASE
      WHEN OLD.lifecycle_status <> NEW.lifecycle_status AND NEW.lifecycle_status = 'archived'
        THEN 'product_template_archived'
      ELSE 'product_template_updated'
    END;
    v_before := jsonb_build_object(
      'template_code',OLD.template_code,'template_name',OLD.template_name,
      'description',OLD.description,'category',OLD.category,
      'viability_notes',OLD.viability_notes,'lifecycle_status',OLD.lifecycle_status,
      'expected_rrp',OLD.expected_rrp::text,'costing_snapshot',OLD.costing_snapshot
    );
  END IF;
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    NEW.business_id,(SELECT auth.uid()),'product_template',NEW.id,v_action,
    jsonb_build_object(
      'before',v_before,
      'after',jsonb_build_object(
        'template_code',NEW.template_code,'template_name',NEW.template_name,
        'description',NEW.description,'category',NEW.category,
        'viability_notes',NEW.viability_notes,'lifecycle_status',NEW.lifecycle_status,
        'expected_rrp',NEW.expected_rrp::text,'costing_snapshot',NEW.costing_snapshot
      ),
      'reason',NEW.last_change_reason
    )
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_product_templates_track
BEFORE UPDATE ON public.business_product_templates
FOR EACH ROW EXECUTE FUNCTION public.aamaz_track_business_product_template();
CREATE TRIGGER trg_business_product_templates_audit
AFTER INSERT OR UPDATE ON public.business_product_templates
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_product_template();

CREATE FUNCTION public.aamaz_create_business_product_template(
  p_business_id uuid,p_template_name text,p_description text,p_category text,
  p_viability_notes text,p_expected_rrp numeric,p_costing_snapshot jsonb,p_idempotency_key text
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
  v_number bigint;
  v_new public.business_product_templates%ROWTYPE;
BEGIN
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','create') THEN
    RAISE EXCEPTION 'Product template create permission required' USING ERRCODE='42501';
  END IF;
  IF length(v_name) NOT BETWEEN 1 AND 160 OR length(v_description) > 2000
     OR length(v_category) > 100 OR length(v_notes) > 2000
     OR p_expected_rrp IS NULL OR p_expected_rrp <= 0
     OR p_expected_rrp <> round(p_expected_rrp,2) OR p_expected_rrp > 999999999999.99
     OR p_costing_snapshot IS NULL OR jsonb_typeof(p_costing_snapshot) <> 'object'
     OR p_costing_snapshot = '{}'::jsonb OR pg_column_size(p_costing_snapshot) > 12000
     OR length(v_key) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid product template request' USING ERRCODE='22023';
  END IF;
  v_fingerprint := md5(jsonb_build_object(
    'business_id',p_business_id,'template_name',v_name,'description',v_description,
    'category',v_category,'viability_notes',v_notes,'expected_rrp',p_expected_rrp,
    'costing_snapshot',p_costing_snapshot
  )::text);

  -- Serialize each business's allocation and idempotency lookup. Replays do
  -- not consume a number; concurrent creates cannot allocate duplicate IDs.
  INSERT INTO public.business_product_template_counters(business_id,last_template_number)
  VALUES (p_business_id,0) ON CONFLICT (business_id) DO NOTHING;
  PERFORM 1 FROM public.business_product_template_counters
    WHERE business_id=p_business_id FOR UPDATE;
  SELECT * INTO v_existing FROM public.business_product_templates
    WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing.request_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'Idempotency key was used for different template content' USING ERRCODE='23505';
    END IF;
    RETURN jsonb_build_object('template',jsonb_set(
      to_jsonb(v_existing),'{expected_rrp}',to_jsonb(v_existing.expected_rrp::text),true
    ),'replayed',true);
  END IF;

  UPDATE public.business_product_template_counters
    SET last_template_number=last_template_number+1
    WHERE business_id=p_business_id
    RETURNING last_template_number INTO v_number;
  INSERT INTO public.business_product_templates(
    business_id,template_number,template_name,description,category,viability_notes,
    expected_rrp,costing_snapshot,last_change_reason,idempotency_key,request_fingerprint,created_by
  ) VALUES (
    p_business_id,v_number,v_name,v_description,v_category,v_notes,p_expected_rrp,
    p_costing_snapshot,'Initial viability estimate',v_key,v_fingerprint,v_actor
  ) RETURNING * INTO v_new;
  RETURN jsonb_build_object('template',jsonb_set(
    to_jsonb(v_new),'{expected_rrp}',to_jsonb(v_new.expected_rrp::text),true
  ),'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_update_business_product_template(
  p_business_id uuid,p_template_id uuid,p_template_name text,p_description text,
  p_category text,p_viability_notes text,p_expected_rrp numeric,
  p_costing_snapshot jsonb,p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_name text := btrim(coalesce(p_template_name,''));
  v_description text := nullif(btrim(coalesce(p_description,'')),'');
  v_category text := nullif(btrim(coalesce(p_category,'')),'');
  v_notes text := nullif(btrim(coalesce(p_viability_notes,'')),'');
  v_reason text := btrim(coalesce(p_reason,''));
  v_new public.business_product_templates%ROWTYPE;
BEGIN
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','edit') THEN
    RAISE EXCEPTION 'Product template edit permission required' USING ERRCODE='42501';
  END IF;
  IF p_template_id IS NULL OR length(v_name) NOT BETWEEN 1 AND 160
     OR length(v_description) > 2000 OR length(v_category) > 100 OR length(v_notes) > 2000
     OR p_expected_rrp IS NULL OR p_expected_rrp <= 0 OR p_expected_rrp <> round(p_expected_rrp,2)
     OR p_expected_rrp > 999999999999.99 OR p_costing_snapshot IS NULL
     OR jsonb_typeof(p_costing_snapshot) <> 'object' OR p_costing_snapshot = '{}'::jsonb
     OR pg_column_size(p_costing_snapshot) > 12000 OR length(v_reason) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'Invalid product template update' USING ERRCODE='22023';
  END IF;
  UPDATE public.business_product_templates SET
    template_name=v_name,description=v_description,category=v_category,
    viability_notes=v_notes,expected_rrp=p_expected_rrp,
    costing_snapshot=p_costing_snapshot,last_change_reason=v_reason
  WHERE business_id=p_business_id AND id=p_template_id AND lifecycle_status='draft'
  RETURNING * INTO v_new;
  IF NOT FOUND THEN RAISE EXCEPTION 'Draft product template not found' USING ERRCODE='P0002'; END IF;
  RETURN jsonb_build_object('template',jsonb_set(
    to_jsonb(v_new),'{expected_rrp}',to_jsonb(v_new.expected_rrp::text),true
  ));
END;
$$;

CREATE FUNCTION public.aamaz_archive_business_product_template(
  p_business_id uuid,p_template_id uuid,p_reason text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_reason text := btrim(coalesce(p_reason,''));
  v_new public.business_product_templates%ROWTYPE;
BEGIN
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','edit') THEN
    RAISE EXCEPTION 'Product template edit permission required' USING ERRCODE='42501';
  END IF;
  IF p_template_id IS NULL OR length(v_reason) NOT BETWEEN 3 AND 500 THEN
    RAISE EXCEPTION 'Invalid template archive request' USING ERRCODE='22023';
  END IF;
  UPDATE public.business_product_templates SET lifecycle_status='archived',last_change_reason=v_reason
  WHERE business_id=p_business_id AND id=p_template_id AND lifecycle_status='draft'
  RETURNING * INTO v_new;
  IF NOT FOUND THEN RAISE EXCEPTION 'Draft product template not found' USING ERRCODE='P0002'; END IF;
  RETURN jsonb_build_object('template',jsonb_set(
    to_jsonb(v_new),'{expected_rrp}',to_jsonb(v_new.expected_rrp::text),true
  ));
END;
$$;

ALTER TABLE public.business_product_templates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_product_template_counters FROM PUBLIC,anon,authenticated;
REVOKE ALL ON public.business_product_templates FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_product_templates TO authenticated;
CREATE POLICY business_product_templates_read ON public.business_product_templates FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));

REVOKE ALL ON FUNCTION public.aamaz_track_business_product_template() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_business_product_template() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_create_business_product_template(uuid,text,text,text,text,numeric,jsonb,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_update_business_product_template(uuid,uuid,text,text,text,text,numeric,jsonb,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_archive_business_product_template(uuid,uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_business_product_template(uuid,text,text,text,text,numeric,jsonb,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_update_business_product_template(uuid,uuid,text,text,text,text,numeric,jsonb,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_archive_business_product_template(uuid,uuid,text) TO authenticated;

COMMENT ON TABLE public.business_product_templates IS
  'Non-sellable TPL viability estimates. A TPL reserves its numeric identity for a later SKU but creates no product, stock, sale, or accounting event.';
COMMENT ON COLUMN public.business_product_templates.costing_snapshot IS
  'Exact-decimal inputs, selected effective rate snapshots, calculated batch/unit cost, pricing method, GST estimate, and selected expected RRP.';

COMMIT;
