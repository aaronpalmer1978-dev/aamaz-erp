-- Promote an accepted TPL into exactly one stocked parent SKU.
-- This creates catalog configuration only: no on-hand balance or movement.
BEGIN;

ALTER TABLE public.business_product_templates
  DROP CONSTRAINT business_product_templates_lifecycle_status_check,
  ADD CONSTRAINT business_product_templates_lifecycle_status_check
    CHECK (lifecycle_status IN ('draft','archived','promoted'));

ALTER TABLE public.business_products
  ADD COLUMN source_template_id uuid;

ALTER TABLE public.business_products
  ADD CONSTRAINT business_products_source_template_fk
    FOREIGN KEY (business_id,source_template_id)
    REFERENCES public.business_product_templates(business_id,id) ON DELETE RESTRICT;

CREATE UNIQUE INDEX idx_business_products_source_template
  ON public.business_products(business_id,source_template_id)
  WHERE source_template_id IS NOT NULL;

ALTER TABLE public.business_product_templates
  ADD COLUMN promoted_product_id uuid,
  ADD COLUMN promotion_idempotency_key text,
  ADD COLUMN promotion_fingerprint text,
  ADD COLUMN promotion_price_id uuid,
  ADD CONSTRAINT business_product_templates_promoted_product_fk
    FOREIGN KEY (business_id,promoted_product_id)
    REFERENCES public.business_products(business_id,id) ON DELETE RESTRICT,
  ADD CONSTRAINT business_product_templates_promotion_price_fk
    FOREIGN KEY (business_id,promotion_price_id)
    REFERENCES public.business_product_price_versions(business_id,id) ON DELETE RESTRICT,
  ADD CONSTRAINT business_product_templates_promotion_state_check CHECK (
    (lifecycle_status = 'promoted') =
    (promoted_product_id IS NOT NULL AND promotion_idempotency_key IS NOT NULL
      AND promotion_fingerprint IS NOT NULL AND promotion_price_id IS NOT NULL)
  ),
  ADD CONSTRAINT business_product_templates_promotion_key_check CHECK (
    promotion_idempotency_key IS NULL OR
      (promotion_idempotency_key = btrim(promotion_idempotency_key)
        AND length(promotion_idempotency_key) BETWEEN 1 AND 100)
  ),
  ADD CONSTRAINT business_product_templates_promotion_fingerprint_check CHECK (
    promotion_fingerprint IS NULL OR length(promotion_fingerprint) = 32
  );

CREATE UNIQUE INDEX idx_business_product_templates_promotion_key
  ON public.business_product_templates(business_id,promotion_idempotency_key)
  WHERE promotion_idempotency_key IS NOT NULL;

CREATE TABLE public.business_product_manufacturing_specs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL,
  source_template_id uuid NOT NULL,
  print_minutes_per_unit numeric(12,6) NOT NULL CHECK (
    print_minutes_per_unit > 0 AND print_minutes_per_unit <= 1000000
  ),
  filament_slots jsonb NOT NULL CHECK (
    jsonb_typeof(filament_slots) = 'array' AND jsonb_array_length(filament_slots) BETWEEN 1 AND 50
  ),
  colour_count smallint GENERATED ALWAYS AS (jsonb_array_length(filament_slots)::smallint) STORED,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,product_id),
  UNIQUE (business_id,source_template_id),
  FOREIGN KEY (business_id,product_id)
    REFERENCES public.business_products(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,source_template_id)
    REFERENCES public.business_product_templates(business_id,id) ON DELETE RESTRICT
);

CREATE INDEX idx_business_product_manufacturing_specs_template
  ON public.business_product_manufacturing_specs(business_id,source_template_id);

ALTER TABLE public.business_product_manufacturing_specs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_product_manufacturing_specs FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_product_manufacturing_specs TO authenticated;
CREATE POLICY business_product_manufacturing_specs_read
  ON public.business_product_manufacturing_specs FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));

CREATE OR REPLACE FUNCTION public.aamaz_audit_business_product_template()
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
      WHEN OLD.lifecycle_status = 'draft' AND NEW.lifecycle_status = 'archived'
        THEN 'product_template_archived'
      WHEN OLD.lifecycle_status = 'draft' AND NEW.lifecycle_status = 'promoted'
        THEN 'product_template_promoted'
      ELSE 'product_template_updated'
    END;
    v_before := jsonb_build_object(
      'template_code',OLD.template_code,'template_name',OLD.template_name,
      'description',OLD.description,'category',OLD.category,
      'viability_notes',OLD.viability_notes,'lifecycle_status',OLD.lifecycle_status,
      'expected_rrp',OLD.expected_rrp::text,'costing_snapshot',OLD.costing_snapshot,
      'promoted_product_id',OLD.promoted_product_id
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
        'expected_rrp',NEW.expected_rrp::text,'costing_snapshot',NEW.costing_snapshot,
        'promoted_product_id',NEW.promoted_product_id
      ),
      'reason',NEW.last_change_reason
    )
  );
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.aamaz_audit_business_product_manufacturing_spec()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    NEW.business_id,NEW.created_by,'product_manufacturing_spec',NEW.id,
    'product_manufacturing_spec_created',
    jsonb_build_object(
      'product_id',NEW.product_id,'source_template_id',NEW.source_template_id,
      'print_minutes_per_unit',NEW.print_minutes_per_unit::text,
      'colour_count',NEW.colour_count,'filament_slots',NEW.filament_slots
    )
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_product_manufacturing_specs_audit
  AFTER INSERT ON public.business_product_manufacturing_specs
  FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_business_product_manufacturing_spec();

REVOKE ALL ON FUNCTION public.aamaz_audit_business_product_manufacturing_spec() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.aamaz_promote_business_product_template(
  p_business_id uuid,
  p_template_id uuid,
  p_product_name text,
  p_description text,
  p_category text,
  p_print_minutes_per_unit numeric,
  p_filament_slots jsonb,
  p_use_expected_rrp boolean,
  p_manual_price_inclusive numeric,
  p_effective_on date,
  p_reason text,
  p_idempotency_key text,
  p_manual_sku text DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_name text := btrim(coalesce(p_product_name,''));
  v_description text := nullif(btrim(coalesce(p_description,'')), '');
  v_category text := nullif(btrim(coalesce(p_category,'')), '');
  v_reason text := btrim(coalesce(p_reason,''));
  v_key text := btrim(coalesce(p_idempotency_key,''));
  v_fingerprint text;
  v_template public.business_product_templates%ROWTYPE;
  v_product public.business_products%ROWTYPE;
  v_spec public.business_product_manufacturing_specs%ROWTYPE;
  v_price_result jsonb;
  v_price jsonb;
  v_template_snapshot jsonb;
  v_final_price numeric(14,2);
  v_tax_class text;
  v_pricing_method text;
  v_pricing_percentage numeric;
  v_unit_cost numeric;
  v_rate_snapshot jsonb;
  v_sku text;
  v_identifier jsonb;
  v_product_id uuid := gen_random_uuid();
  v_slot jsonb;
  v_slot_number integer;
  v_slot_count integer := 0;
  v_material_key text;
  v_grams numeric;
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
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','create')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','edit') THEN
    RAISE EXCEPTION 'Product create and price edit permissions required' USING ERRCODE='42501';
  END IF;

  IF p_template_id IS NULL OR length(v_name) NOT BETWEEN 1 AND 160
     OR length(v_description) > 2000 OR length(v_category) > 100
     OR p_print_minutes_per_unit IS NULL OR p_print_minutes_per_unit <= 0
     OR p_print_minutes_per_unit > 1000000
     OR p_print_minutes_per_unit <> round(p_print_minutes_per_unit,6)
     OR p_filament_slots IS NULL OR jsonb_typeof(p_filament_slots) <> 'array'
     OR jsonb_array_length(p_filament_slots) NOT BETWEEN 1 AND 50
     OR p_use_expected_rrp IS NULL
     OR (p_use_expected_rrp AND p_manual_price_inclusive IS NOT NULL)
     OR (NOT p_use_expected_rrp AND (p_manual_price_inclusive IS NULL
       OR p_manual_price_inclusive <= 0 OR p_manual_price_inclusive <> round(p_manual_price_inclusive,2)))
     OR p_effective_on IS NULL OR p_effective_on < CURRENT_DATE
     OR length(v_reason) NOT BETWEEN 3 AND 500
     OR length(v_key) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid TPL promotion request' USING ERRCODE='22023';
  END IF;

  FOR v_slot IN SELECT value FROM jsonb_array_elements(p_filament_slots) LOOP
    v_slot_count := v_slot_count + 1;
    IF jsonb_typeof(v_slot) <> 'object'
       OR (SELECT count(*) FROM jsonb_object_keys(v_slot)) <> 3 THEN
      RAISE EXCEPTION 'Each filament slot must have exactly three fields' USING ERRCODE='22023';
    END IF;
    v_slot_number := (v_slot->>'slot_number')::integer;
    v_material_key := v_slot->>'rate_key';
    v_grams := (v_slot->>'grams_per_unit')::numeric;
    IF v_slot_number <> v_slot_count
       OR v_material_key NOT IN ('material.pla','material.petg','material.tpu','material.abs')
       OR v_grams IS NULL OR v_grams <= 0 OR v_grams > 1000000
       OR v_grams <> round(v_grams,6)
       OR NOT (v_slot ? 'slot_number' AND v_slot ? 'rate_key' AND v_slot ? 'grams_per_unit') THEN
      RAISE EXCEPTION 'Invalid or out-of-order filament slot' USING ERRCODE='22023';
    END IF;
  END LOOP;

  v_fingerprint := md5(jsonb_build_object(
    'business_id',p_business_id,'template_id',p_template_id,
    'product_name',v_name,'description',v_description,'category',v_category,
    'print_minutes_per_unit',p_print_minutes_per_unit,
    'filament_slots',p_filament_slots,'use_expected_rrp',p_use_expected_rrp,
    'manual_price_inclusive',p_manual_price_inclusive,
    'effective_on',p_effective_on,'reason',v_reason,
    'manual_sku',nullif(upper(btrim(coalesce(p_manual_sku,''))),'')
  )::text);

  SELECT * INTO v_template FROM public.business_product_templates
  WHERE business_id=p_business_id AND id=p_template_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Product template not found' USING ERRCODE='P0002'; END IF;

  IF v_template.lifecycle_status = 'promoted' THEN
    IF v_template.promotion_idempotency_key <> v_key
       OR v_template.promotion_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'TPL is already promoted with different content' USING ERRCODE='23505';
    END IF;
    SELECT * INTO v_product FROM public.business_products
    WHERE business_id=p_business_id AND id=v_template.promoted_product_id;
    SELECT * INTO v_spec FROM public.business_product_manufacturing_specs
    WHERE business_id=p_business_id AND product_id=v_template.promoted_product_id;
    SELECT jsonb_build_object(
      'id',price.id,'product_id',price.product_id,'effective_on',price.effective_on::text,
      'price_inclusive',price.price_inclusive::text,'tax_class',price.tax_class,
      'gst_registered',price.gst_registered,'gst_rate',price.gst_rate::text,
      'pricing_method',price.pricing_method,'pricing_percentage',price.pricing_percentage::text,
      'unit_cost_estimate',price.unit_cost_estimate::text,'rate_snapshot',price.rate_snapshot,
      'reason',price.reason,'supersedes_price_id',price.supersedes_price_id,
      'created_at',price.created_at::text
    ) INTO v_price FROM public.business_product_price_versions price
    WHERE business_id=p_business_id AND id=v_template.promotion_price_id;
    RETURN jsonb_build_object(
      'template',jsonb_set(to_jsonb(v_template),'{expected_rrp}',to_jsonb(v_template.expected_rrp::text),true),
      'product',to_jsonb(v_product),
      'manufacturing_spec',jsonb_build_object(
        'id',v_spec.id,'business_id',v_spec.business_id,'product_id',v_spec.product_id,
        'source_template_id',v_spec.source_template_id,
        'print_minutes_per_unit',v_spec.print_minutes_per_unit::text,
        'filament_slots',v_spec.filament_slots,'colour_count',v_spec.colour_count,
        'created_by',v_spec.created_by,'created_at',v_spec.created_at::text
      ),
      'price',v_price,'replayed',true
    );
  END IF;
  IF v_template.lifecycle_status <> 'draft' THEN
    RAISE EXCEPTION 'Only a draft TPL can be promoted' USING ERRCODE='55000';
  END IF;

  v_template_snapshot := v_template.costing_snapshot;
  v_tax_class := v_template_snapshot->>'tax_class';
  v_rate_snapshot := coalesce(v_template_snapshot->'rate_snapshot','{}'::jsonb);
  v_unit_cost := nullif(v_template_snapshot->>'unit_cost','')::numeric;
  IF v_tax_class NOT IN ('taxable','gst_free','input_taxed','out_of_scope')
     OR jsonb_typeof(v_rate_snapshot) <> 'object' THEN
    RAISE EXCEPTION 'TPL pricing snapshot is invalid' USING ERRCODE='23514';
  END IF;
  IF p_use_expected_rrp THEN
    v_final_price := v_template.expected_rrp;
    v_pricing_method := coalesce(v_template_snapshot->>'pricing_method','manual');
    v_pricing_percentage := nullif(v_template_snapshot->>'pricing_percentage','')::numeric;
  ELSE
    v_final_price := p_manual_price_inclusive;
    v_pricing_method := 'manual';
    v_pricing_percentage := NULL;
  END IF;

  -- Allocate the display code from this tenant's independent sellable-product
  -- sequence. Dynamic SQL keeps this migration valid before migration 034
  -- installs the shared identifier engine; promotion is used after the full
  -- forward migration chain is applied.
  EXECUTE 'SELECT public.aamaz_allocate_tenant_identifier($1,$2,$3,$4,$5,$6)'
    INTO v_identifier
    USING p_business_id,'sellable_product','product',v_product_id,
      nullif(upper(btrim(coalesce(p_manual_sku,''))),''),'TPL promoted to sellable product';
  v_sku := v_identifier->>'identifier_value';

  INSERT INTO public.business_products(
    id,business_id,sku,product_name,description,category,base_unit,track_stock,source_template_id
  ) VALUES (
    v_product_id,p_business_id,v_sku,v_name,v_description,v_category,'each',true,p_template_id
  ) RETURNING * INTO v_product;

  INSERT INTO public.business_product_manufacturing_specs(
    business_id,product_id,source_template_id,print_minutes_per_unit,filament_slots,created_by
  ) VALUES (
    p_business_id,v_product.id,p_template_id,p_print_minutes_per_unit,p_filament_slots,v_actor
  ) RETURNING * INTO v_spec;

  v_price_result := public.aamaz_save_business_product_price(
    p_business_id,v_product.id,p_effective_on,v_final_price,v_tax_class,
    v_pricing_method,v_pricing_percentage,v_unit_cost,v_rate_snapshot,
    v_reason,v_key || ':price'
  );
  v_price := v_price_result->'price';
  IF v_price IS NULL OR (v_price_result->>'replayed')::boolean IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'Unable to create the initial SKU price atomically' USING ERRCODE='23514';
  END IF;

  UPDATE public.business_product_templates SET
    lifecycle_status='promoted',promoted_product_id=v_product.id,
    promotion_idempotency_key=v_key,promotion_fingerprint=v_fingerprint,
    promotion_price_id=(v_price->>'id')::uuid,last_change_reason=v_reason
  WHERE business_id=p_business_id AND id=p_template_id
  RETURNING * INTO v_template;

  RETURN jsonb_build_object(
    'template',jsonb_set(to_jsonb(v_template),'{expected_rrp}',to_jsonb(v_template.expected_rrp::text),true),
    'product',to_jsonb(v_product),
    'manufacturing_spec',jsonb_build_object(
      'id',v_spec.id,'business_id',v_spec.business_id,'product_id',v_spec.product_id,
      'source_template_id',v_spec.source_template_id,
      'print_minutes_per_unit',v_spec.print_minutes_per_unit::text,
      'filament_slots',v_spec.filament_slots,'colour_count',v_spec.colour_count,
      'created_by',v_spec.created_by,'created_at',v_spec.created_at::text
    ),
    'price',v_price,'replayed',false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_promote_business_product_template(uuid,uuid,text,text,text,numeric,jsonb,boolean,numeric,date,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_promote_business_product_template(uuid,uuid,text,text,text,numeric,jsonb,boolean,numeric,date,text,text,text) TO authenticated;

COMMENT ON COLUMN public.business_products.source_template_id IS
  'TPL source for a generated parent SKU; variants remain separate child identities under this SKU.';
COMMENT ON TABLE public.business_product_manufacturing_specs IS
  'Initial parent-SKU print details: time and usage per colour/material slot. Actual colours and printer-specific measurements are separate later workflows.';
COMMENT ON FUNCTION public.aamaz_promote_business_product_template(uuid,uuid,text,text,text,numeric,jsonb,boolean,numeric,date,text,text,text) IS
  'Creates a tenant-configured sellable identifier, its print specification and initial catalog price atomically. Does not create a variant or stock movement.';

COMMIT;
