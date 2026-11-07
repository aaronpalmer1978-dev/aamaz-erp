-- P5a: recipe-backed production plan drafts. Plans do not issue or produce stock.
BEGIN;

CREATE TABLE public.business_production_plan_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL,
  recipe_version_id uuid NOT NULL,
  planned_quantity numeric(18,6) NOT NULL CHECK (
    planned_quantity > 0 AND planned_quantity <= 999999999999.999999
  ),
  due_on date NOT NULL,
  idempotency_key text NOT NULL CHECK (
    idempotency_key = btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120
  ),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, product_id)
    REFERENCES public.business_products(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, recipe_version_id)
    REFERENCES public.business_product_recipe_versions(business_id, id) ON DELETE RESTRICT,
  UNIQUE (business_id, id),
  UNIQUE (business_id, idempotency_key)
);

CREATE INDEX idx_business_production_plan_drafts_due
  ON public.business_production_plan_drafts(business_id, due_on, created_at DESC);
CREATE INDEX idx_business_production_plan_drafts_recipe
  ON public.business_production_plan_drafts(business_id, recipe_version_id);

CREATE FUNCTION public.aamaz_validate_production_plan_draft()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_parent_product_id uuid;
BEGIN
  IF NEW.created_by IS DISTINCT FROM (SELECT auth.uid()) THEN
    RAISE EXCEPTION 'Production plan actor must match the authenticated user'
      USING ERRCODE = '42501';
  END IF;
  SELECT parent_product_id INTO v_parent_product_id
  FROM public.business_product_recipe_versions
  WHERE business_id = NEW.business_id AND id = NEW.recipe_version_id;
  IF NOT FOUND OR v_parent_product_id IS DISTINCT FROM NEW.product_id THEN
    RAISE EXCEPTION 'Recipe version must belong to the planned product and business'
      USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_production_plan_drafts_validate
BEFORE INSERT ON public.business_production_plan_drafts
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_production_plan_draft();

CREATE FUNCTION public.aamaz_reject_production_plan_draft_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Production plan drafts are immutable; create a new plan instead'
    USING ERRCODE = '42501';
END;
$$;
CREATE TRIGGER trg_business_production_plan_drafts_immutable
BEFORE UPDATE OR DELETE ON public.business_production_plan_drafts
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_production_plan_draft_mutation();

CREATE FUNCTION public.aamaz_create_production_plan_draft(
  p_business_id uuid,
  p_product_id uuid,
  p_recipe_version_id uuid,
  p_planned_quantity numeric,
  p_due_on date,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_existing public.business_production_plan_drafts%ROWTYPE;
  v_plan_id uuid;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id
      AND m.user_id = v_actor
      AND m.is_active = true
      AND b.is_active = true
  ) THEN
    RAISE EXCEPTION 'Active business membership required' USING ERRCODE = '42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id, 'production')
     OR NOT public.aamaz_has_module_view_access(p_business_id, 'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id, 'production', 'create') THEN
    RAISE EXCEPTION 'Production planning permission required' USING ERRCODE = '42501';
  END IF;
  IF p_business_id IS NULL OR p_product_id IS NULL OR p_recipe_version_id IS NULL
     OR p_planned_quantity IS NULL OR p_due_on IS NULL
     OR p_planned_quantity <= 0
     OR p_planned_quantity > 999999999999.999999
     OR p_planned_quantity::text IN ('NaN','Infinity','-Infinity')
     OR p_planned_quantity <> round(p_planned_quantity, 6)
     OR length(btrim(coalesce(p_idempotency_key, ''))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid production plan draft' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(
    p_business_id::text || ':production-plan:' || btrim(p_idempotency_key), 0
  ));
  SELECT * INTO v_existing
  FROM public.business_production_plan_drafts
  WHERE business_id = p_business_id AND idempotency_key = btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_existing.product_id IS DISTINCT FROM p_product_id
       OR v_existing.recipe_version_id IS DISTINCT FROM p_recipe_version_id
       OR v_existing.planned_quantity IS DISTINCT FROM p_planned_quantity
       OR v_existing.due_on IS DISTINCT FROM p_due_on THEN
      RAISE EXCEPTION 'Idempotency key was already used for a different production plan'
        USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('plan_draft_id', v_existing.id, 'replayed', true);
  END IF;

  PERFORM 1 FROM public.business_products
  WHERE business_id = p_business_id AND id = p_product_id AND is_active = true
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active product not found' USING ERRCODE = 'P0002';
  END IF;
  PERFORM 1 FROM public.business_product_recipe_versions
  WHERE business_id = p_business_id
    AND id = p_recipe_version_id
    AND parent_product_id = p_product_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Recipe version not found for planned product'
      USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.business_production_plan_drafts(
    business_id, product_id, recipe_version_id, planned_quantity,
    due_on, idempotency_key, created_by
  ) VALUES (
    p_business_id, p_product_id, p_recipe_version_id, p_planned_quantity,
    p_due_on, btrim(p_idempotency_key), v_actor
  ) RETURNING id INTO v_plan_id;

  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    p_business_id, v_actor, 'production_plan', v_plan_id, 'production_plan_draft_created',
    jsonb_build_object(
      'changed_fields', ARRAY['product_id','recipe_version_id','planned_quantity','due_on'],
      'product_id', p_product_id,
      'recipe_version_id', p_recipe_version_id,
      'planned_quantity', p_planned_quantity::text,
      'due_on', p_due_on::text,
      'posting_effect', 'none'
    )
  );
  RETURN jsonb_build_object('plan_draft_id', v_plan_id, 'replayed', false);
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_validate_production_plan_draft() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_production_plan_draft_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_create_production_plan_draft(uuid,uuid,uuid,numeric,date,text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_production_plan_draft(uuid,uuid,uuid,numeric,date,text)
  TO authenticated;

ALTER TABLE public.business_production_plan_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_production_plan_drafts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_production_plan_drafts TO authenticated;
CREATE POLICY business_production_plan_drafts_read
ON public.business_production_plan_drafts FOR SELECT TO authenticated
USING (
  public.aamaz_has_module_view_access(business_id, 'production')
  AND public.aamaz_has_module_view_access(business_id, 'inventory_products')
);

COMMENT ON TABLE public.business_production_plan_drafts IS
  'Immutable recipe-backed production planning drafts. No reservation, material issue, output, stock, cost or accounting event is created.';
COMMENT ON FUNCTION public.aamaz_create_production_plan_draft(uuid,uuid,uuid,numeric,date,text) IS
  'Creates an idempotent, audited production plan draft under existing production permissions. No stock or money is posted.';

COMMIT;
