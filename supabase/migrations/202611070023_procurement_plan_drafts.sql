-- P7a: procurement planning drafts only. No order commitment, receipt or posting.
BEGIN;

CREATE UNIQUE INDEX idx_business_supplier_products_business_id_id
  ON public.business_supplier_products(business_id, id);

CREATE TABLE public.business_procurement_plan_drafts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  idempotency_key text NOT NULL CHECK (
    idempotency_key = btrim(idempotency_key)
    AND length(idempotency_key) BETWEEN 1 AND 120
  ),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, idempotency_key)
);

CREATE TABLE public.business_procurement_plan_draft_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  plan_draft_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number BETWEEN 1 AND 100),
  supplier_product_id uuid NOT NULL,
  supplier_id uuid NOT NULL,
  product_id uuid NOT NULL,
  supplier_name_snapshot text NOT NULL,
  product_sku_snapshot text NOT NULL,
  product_name_snapshot text NOT NULL,
  supplier_item_code_snapshot text,
  supplier_product_name_snapshot text,
  purchase_quantity numeric(18,6) NOT NULL CHECK (
    purchase_quantity > 0 AND purchase_quantity <= 999999999999.999999
  ),
  purchase_unit_snapshot text NOT NULL CHECK (
    purchase_unit_snapshot = lower(btrim(purchase_unit_snapshot))
    AND purchase_unit_snapshot ~ '^[a-z0-9][a-z0-9._/-]{0,23}$'
  ),
  inventory_unit_snapshot text NOT NULL CHECK (
    inventory_unit_snapshot = lower(btrim(inventory_unit_snapshot))
    AND inventory_unit_snapshot ~ '^[a-z0-9][a-z0-9._/-]{0,23}$'
  ),
  units_per_purchase_unit_snapshot numeric(18,9) NOT NULL CHECK (
    units_per_purchase_unit_snapshot > 0
  ),
  planned_inventory_quantity numeric(36,15) NOT NULL CHECK (
    planned_inventory_quantity > 0
    AND planned_inventory_quantity = purchase_quantity * units_per_purchase_unit_snapshot
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id),
  UNIQUE (business_id, plan_draft_id, line_number),
  UNIQUE (business_id, plan_draft_id, supplier_product_id),
  FOREIGN KEY (business_id, plan_draft_id)
    REFERENCES public.business_procurement_plan_drafts(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, supplier_product_id)
    REFERENCES public.business_supplier_products(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, supplier_id)
    REFERENCES public.business_suppliers(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, product_id)
    REFERENCES public.business_products(business_id, id) ON DELETE RESTRICT
);

CREATE INDEX idx_business_procurement_plan_drafts_created
  ON public.business_procurement_plan_drafts(business_id, created_at DESC, id DESC);
CREATE INDEX idx_business_procurement_plan_draft_lines_plan
  ON public.business_procurement_plan_draft_lines(business_id, plan_draft_id, line_number);

CREATE FUNCTION public.aamaz_reject_procurement_plan_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Procurement planning drafts are immutable; create a new draft instead'
    USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER trg_business_procurement_plan_drafts_immutable
BEFORE UPDATE OR DELETE ON public.business_procurement_plan_drafts
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_procurement_plan_mutation();
CREATE TRIGGER trg_business_procurement_plan_draft_lines_immutable
BEFORE UPDATE OR DELETE ON public.business_procurement_plan_draft_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_procurement_plan_mutation();

CREATE FUNCTION public.aamaz_create_procurement_plan_draft(
  p_business_id uuid,
  p_idempotency_key text,
  p_lines jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_plan_id uuid;
  v_existing public.business_procurement_plan_drafts%ROWTYPE;
  v_line_count integer;
  v_locked_count integer;
  v_inserted_count integer;
BEGIN
  IF v_actor IS NULL OR p_business_id IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id
      AND m.user_id = v_actor
      AND m.role = 'owner'
      AND m.is_active = true
      AND b.is_active = true
  ) THEN
    RAISE EXCEPTION 'Active business owner required' USING ERRCODE = '42501';
  END IF;
  IF length(btrim(coalesce(p_idempotency_key, ''))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid procurement plan draft' USING ERRCODE = '22023';
  END IF;
  IF p_lines IS NULL OR jsonb_typeof(p_lines) <> 'array' THEN
    RAISE EXCEPTION 'Invalid procurement plan draft' USING ERRCODE = '22023';
  END IF;
  IF jsonb_array_length(p_lines) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid procurement plan draft' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_lines) AS entry(value)
    WHERE CASE
      WHEN jsonb_typeof(entry.value) = 'object' THEN
        (SELECT count(*) FROM jsonb_object_keys(entry.value)) <> 2
        OR jsonb_typeof(entry.value->'supplier_product_id') <> 'string'
        OR (entry.value->>'supplier_product_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        OR CASE
          WHEN jsonb_typeof(entry.value->'purchase_quantity') = 'string'
            AND (entry.value->>'purchase_quantity') ~ '^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$'
            THEN (entry.value->>'purchase_quantity')::numeric <= 0
          ELSE true
        END
      ELSE true
    END
  ) THEN
    RAISE EXCEPTION 'Invalid procurement plan line' USING ERRCODE = '22023';
  END IF;

  IF (SELECT count(DISTINCT (entry.value->>'supplier_product_id')::uuid)
      FROM jsonb_array_elements(p_lines) AS entry(value)) <> jsonb_array_length(p_lines) THEN
    RAISE EXCEPTION 'A supplier item may appear only once in a procurement plan'
      USING ERRCODE = '22023';
  END IF;

  v_line_count := jsonb_array_length(p_lines);
  PERFORM pg_advisory_xact_lock(hashtextextended(
    p_business_id::text || ':procurement-plan:' || btrim(p_idempotency_key), 0
  ));
  SELECT * INTO v_existing
  FROM public.business_procurement_plan_drafts
  WHERE business_id = p_business_id AND idempotency_key = btrim(p_idempotency_key);
  IF FOUND THEN
    IF (SELECT count(*) FROM public.business_procurement_plan_draft_lines
        WHERE business_id = p_business_id AND plan_draft_id = v_existing.id) <> v_line_count
       OR EXISTS (
         SELECT 1
         FROM jsonb_array_elements(p_lines) AS entry(value)
         LEFT JOIN public.business_procurement_plan_draft_lines line
           ON line.business_id = p_business_id
          AND line.plan_draft_id = v_existing.id
          AND line.supplier_product_id = (entry.value->>'supplier_product_id')::uuid
          AND line.purchase_quantity = (entry.value->>'purchase_quantity')::numeric(18,6)
         WHERE line.id IS NULL
       ) THEN
      RAISE EXCEPTION 'Idempotency key was already used for different procurement plan content'
        USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('plan_draft_id', v_existing.id, 'replayed', true);
  END IF;

  -- Lock each active mapping and its parents so the captured conversion and
  -- identity snapshot cannot race a concurrent catalogue edit or deactivation.
  PERFORM 1
  FROM jsonb_array_elements(p_lines) AS entry(value)
  JOIN public.business_supplier_products sp
    ON sp.business_id = p_business_id
   AND sp.id = (entry.value->>'supplier_product_id')::uuid
   AND sp.is_active = true
  JOIN public.business_suppliers supplier
    ON supplier.business_id = p_business_id
   AND supplier.id = sp.supplier_id
   AND supplier.is_active = true
  JOIN public.business_products product
    ON product.business_id = p_business_id
   AND product.id = sp.product_id
   AND product.is_active = true
  ORDER BY sp.id
  FOR SHARE OF sp, supplier, product;
  GET DIAGNOSTICS v_locked_count = ROW_COUNT;
  IF v_locked_count <> v_line_count THEN
    RAISE EXCEPTION 'Every supplier item must be active and belong to the current business'
      USING ERRCODE = '23503';
  END IF;

  INSERT INTO public.business_procurement_plan_drafts(
    business_id, idempotency_key, created_by
  ) VALUES (
    p_business_id, btrim(p_idempotency_key), v_actor
  ) RETURNING id INTO v_plan_id;

  INSERT INTO public.business_procurement_plan_draft_lines(
    business_id, plan_draft_id, line_number, supplier_product_id,
    supplier_id, product_id, supplier_name_snapshot, product_sku_snapshot,
    product_name_snapshot, supplier_item_code_snapshot,
    supplier_product_name_snapshot, purchase_quantity, purchase_unit_snapshot,
    inventory_unit_snapshot, units_per_purchase_unit_snapshot,
    planned_inventory_quantity
  )
  SELECT
    p_business_id, v_plan_id, entry.ordinality::integer, sp.id,
    supplier.id, product.id, supplier.supplier_name, product.sku,
    product.product_name, sp.supplier_item_code, sp.supplier_product_name,
    (entry.value->>'purchase_quantity')::numeric(18,6), sp.purchase_unit,
    sp.inventory_unit, sp.units_per_purchase_unit,
    (entry.value->>'purchase_quantity')::numeric(18,6) * sp.units_per_purchase_unit
  FROM jsonb_array_elements(p_lines) WITH ORDINALITY AS entry(value, ordinality)
  JOIN public.business_supplier_products sp
    ON sp.business_id = p_business_id
   AND sp.id = (entry.value->>'supplier_product_id')::uuid
   AND sp.is_active = true
  JOIN public.business_suppliers supplier
    ON supplier.business_id = p_business_id
   AND supplier.id = sp.supplier_id
   AND supplier.is_active = true
  JOIN public.business_products product
    ON product.business_id = p_business_id
   AND product.id = sp.product_id
   AND product.is_active = true
  ORDER BY entry.ordinality;
  GET DIAGNOSTICS v_inserted_count = ROW_COUNT;
  IF v_inserted_count <> v_line_count THEN
    RAISE EXCEPTION 'Procurement plan lines could not be fully saved'
      USING ERRCODE = '23503';
  END IF;

  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    p_business_id, v_actor, 'procurement_plan', v_plan_id,
    'procurement_plan_draft_created',
    jsonb_build_object(
      'changed_fields', ARRAY['lines'],
      'line_count', v_line_count,
      'posting_effect', 'none'
    )
  );
  RETURN jsonb_build_object('plan_draft_id', v_plan_id, 'replayed', false);
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_reject_procurement_plan_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_create_procurement_plan_draft(uuid,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_procurement_plan_draft(uuid,text,jsonb) TO authenticated;

ALTER TABLE public.business_procurement_plan_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_procurement_plan_draft_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_procurement_plan_drafts FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.business_procurement_plan_draft_lines FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_procurement_plan_drafts TO authenticated;
GRANT SELECT ON public.business_procurement_plan_draft_lines TO authenticated;

CREATE POLICY business_procurement_plan_drafts_read
ON public.business_procurement_plan_drafts FOR SELECT TO authenticated
USING (public.aamaz_is_active_business_owner(business_id));
CREATE POLICY business_procurement_plan_draft_lines_read
ON public.business_procurement_plan_draft_lines FOR SELECT TO authenticated
USING (public.aamaz_is_active_business_owner(business_id));

COMMENT ON TABLE public.business_procurement_plan_drafts IS
  'Owner-only immutable planning drafts. They do not constitute a purchase order and create no supplier commitment, receipt, stock, payable, tax or accounting event.';
COMMENT ON TABLE public.business_procurement_plan_draft_lines IS
  'Synthetic-safe purchasing plan quantities with immutable supplier/product/unit-conversion snapshots. No price or receipt is recorded.';
COMMENT ON FUNCTION public.aamaz_create_procurement_plan_draft(uuid,text,jsonb) IS
  'Creates an owner-only idempotent procurement planning draft with exact unit snapshots; no external order, stock, or financial event is created.';

COMMIT;
