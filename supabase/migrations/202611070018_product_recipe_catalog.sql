-- P4b: tenant-scoped, versioned, non-posting product recipe catalog.
-- Recipe records are configuration only; this migration creates no stock or money posting path.
BEGIN;

CREATE TABLE public.business_product_recipe_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  parent_product_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  idempotency_key text NOT NULL CHECK (
    idempotency_key = btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120
  ),
  request_fingerprint text NOT NULL CHECK (length(request_fingerprint) = 32),
  line_count integer NOT NULL CHECK (line_count BETWEEN 1 AND 100),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, parent_product_id)
    REFERENCES public.business_products(business_id, id) ON DELETE RESTRICT,
  UNIQUE (business_id, parent_product_id, revision),
  UNIQUE (business_id, idempotency_key),
  UNIQUE (business_id, id)
);

CREATE TABLE public.business_product_recipe_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  recipe_version_id uuid NOT NULL,
  line_number integer NOT NULL CHECK (line_number BETWEEN 1 AND 100),
  line_type text NOT NULL CHECK (line_type IN ('PRINT','HARDWARE','BUILD','PACKAGING')),
  child_product_id uuid NOT NULL,
  quantity numeric(18,6) NOT NULL CHECK (quantity > 0),
  quantity_unit text NOT NULL CHECK (
    quantity_unit = lower(btrim(quantity_unit))
    AND quantity_unit ~ '^[a-z0-9][a-z0-9._/-]*$'
    AND length(quantity_unit) BETWEEN 1 AND 24
  ),
  base_unit text,
  conversion_to_base numeric(18,9),
  is_required boolean NOT NULL DEFAULT true,
  notes text CHECK (notes IS NULL OR (notes = btrim(notes) AND length(notes) <= 500)),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (business_id, recipe_version_id)
    REFERENCES public.business_product_recipe_versions(business_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id, child_product_id)
    REFERENCES public.business_products(business_id, id) ON DELETE RESTRICT,
  UNIQUE (recipe_version_id, line_number),
  CHECK ((base_unit IS NULL) = (conversion_to_base IS NULL)),
  CHECK (base_unit IS NULL OR (
    base_unit = lower(btrim(base_unit))
    AND base_unit ~ '^[a-z0-9][a-z0-9._/-]*$'
    AND length(base_unit) BETWEEN 1 AND 24
  )),
  CHECK (conversion_to_base IS NULL OR conversion_to_base > 0)
);
CREATE INDEX idx_product_recipe_versions_parent
  ON public.business_product_recipe_versions(business_id, parent_product_id, revision DESC);
CREATE INDEX idx_product_recipe_lines_version
  ON public.business_product_recipe_lines(business_id, recipe_version_id, line_number);

CREATE FUNCTION public.aamaz_reject_product_recipe_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Recipe versions are immutable; create a new version'
    USING ERRCODE = '42501';
END;
$$;
CREATE TRIGGER trg_product_recipe_versions_immutable
BEFORE UPDATE OR DELETE ON public.business_product_recipe_versions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_product_recipe_mutation();
CREATE TRIGGER trg_product_recipe_lines_immutable
BEFORE UPDATE OR DELETE ON public.business_product_recipe_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_product_recipe_mutation();

CREATE FUNCTION public.aamaz_create_product_recipe_version(
  p_business_id uuid,
  p_parent_product_id uuid,
  p_idempotency_key text,
  p_lines jsonb
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_revision integer;
  v_recipe_id uuid;
  v_existing public.business_product_recipe_versions%ROWTYPE;
  v_fingerprint text;
  v_line jsonb;
  v_child_product_id uuid;
  v_line_type text;
  v_quantity numeric;
  v_quantity_unit text;
  v_base_unit text;
  v_conversion numeric;
  v_is_required boolean;
  v_notes text;
  v_line_count integer;
  v_has_cycle boolean;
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
  IF NOT public.aamaz_has_module_view_access(p_business_id, 'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id, 'inventory_products', 'create') THEN
    RAISE EXCEPTION 'Product configuration permission required' USING ERRCODE = '42501';
  END IF;
  IF p_parent_product_id IS NULL OR length(btrim(coalesce(p_idempotency_key, ''))) NOT BETWEEN 1 AND 120
     OR jsonb_typeof(p_lines) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Invalid recipe request' USING ERRCODE = '22023';
  END IF;
  v_line_count := jsonb_array_length(p_lines);
  IF v_line_count NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Recipe must contain between 1 and 100 lines' USING ERRCODE = '22023';
  END IF;
  v_fingerprint := md5(p_lines::text);
  PERFORM pg_advisory_xact_lock(hashtextextended(
    p_business_id::text || ':' || btrim(p_idempotency_key), 0
  ));

  SELECT * INTO v_existing
  FROM public.business_product_recipe_versions
  WHERE business_id = p_business_id AND idempotency_key = btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_existing.parent_product_id IS DISTINCT FROM p_parent_product_id
       OR v_existing.request_fingerprint IS DISTINCT FROM v_fingerprint THEN
      RAISE EXCEPTION 'Idempotency key was already used for a different recipe'
        USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('recipe_version_id', v_existing.id,
      'revision', v_existing.revision, 'line_count', v_existing.line_count, 'replayed', true);
  END IF;

  PERFORM 1 FROM public.business_products
  WHERE business_id = p_business_id AND id = p_parent_product_id AND is_active = true
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Active parent product not found' USING ERRCODE = 'P0002';
  END IF;
  SELECT * INTO v_existing
  FROM public.business_product_recipe_versions
  WHERE business_id = p_business_id AND idempotency_key = btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_existing.parent_product_id IS DISTINCT FROM p_parent_product_id
       OR v_existing.request_fingerprint IS DISTINCT FROM v_fingerprint THEN
      RAISE EXCEPTION 'Idempotency key was already used for a different recipe'
        USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object('recipe_version_id', v_existing.id,
      'revision', v_existing.revision, 'line_count', v_existing.line_count, 'replayed', true);
  END IF;
  SELECT coalesce(max(revision), 0) + 1 INTO v_revision
  FROM public.business_product_recipe_versions
  WHERE business_id = p_business_id AND parent_product_id = p_parent_product_id;

  INSERT INTO public.business_product_recipe_versions(
    business_id, parent_product_id, revision, idempotency_key,
    request_fingerprint, line_count, created_by
  ) VALUES (
    p_business_id, p_parent_product_id, v_revision, btrim(p_idempotency_key),
    v_fingerprint, v_line_count, v_actor
  ) RETURNING id INTO v_recipe_id;

  FOR v_line IN SELECT value FROM jsonb_array_elements(p_lines) LOOP
    IF jsonb_typeof(v_line) IS DISTINCT FROM 'object'
       OR coalesce(v_line->>'line_type','') NOT IN ('PRINT','HARDWARE','BUILD','PACKAGING')
       OR nullif(btrim(v_line->>'child_product_id'), '') IS NULL
       OR nullif(btrim(v_line->>'quantity'), '') IS NULL
       OR nullif(btrim(v_line->>'quantity_unit'), '') IS NULL
       OR jsonb_typeof(v_line->'quantity_unit') IS DISTINCT FROM 'string'
       OR (v_line ? 'is_required' AND jsonb_typeof(v_line->'is_required') NOT IN ('boolean','null'))
       OR (v_line ? 'base_unit' AND jsonb_typeof(v_line->'base_unit') NOT IN ('string','null'))
       OR (v_line ? 'conversion_to_base' AND jsonb_typeof(v_line->'conversion_to_base') NOT IN ('number','string','null'))
       OR (v_line ? 'notes' AND jsonb_typeof(v_line->'notes') NOT IN ('string','null')) THEN
      RAISE EXCEPTION 'Recipe line is missing a valid type, item, quantity or unit'
        USING ERRCODE = '22023';
    END IF;
    BEGIN
      v_child_product_id := (v_line->>'child_product_id')::uuid;
      v_quantity := (v_line->>'quantity')::numeric;
      v_conversion := nullif(v_line->>'conversion_to_base', '')::numeric;
    EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
      RAISE EXCEPTION 'Recipe line contains an invalid identifier or quantity'
        USING ERRCODE = '22023';
    END;
    v_line_type := v_line->>'line_type';
    v_quantity_unit := lower(btrim(v_line->>'quantity_unit'));
    v_base_unit := nullif(lower(btrim(coalesce(v_line->>'base_unit',''))), '');
    v_is_required := coalesce((v_line->>'is_required')::boolean, true);
    v_notes := nullif(btrim(coalesce(v_line->>'notes','')), '');
    IF v_quantity <= 0 OR v_quantity <> round(v_quantity, 6)
       OR v_quantity > 999999999999.999999
       OR v_conversion IS NOT NULL AND (
         v_conversion <= 0 OR v_conversion <> round(v_conversion, 9)
         OR v_conversion > 999999999.999999999
       )
       OR length(v_quantity_unit) NOT BETWEEN 1 AND 24
       OR v_quantity_unit !~ '^[a-z0-9][a-z0-9._/-]*$'
       OR length(v_base_unit) > 24 OR ((v_base_unit IS NULL) <> (v_conversion IS NULL))
       OR (v_base_unit IS NOT NULL AND v_base_unit !~ '^[a-z0-9][a-z0-9._/-]*$')
       OR (v_notes IS NOT NULL AND length(v_notes) > 500) THEN
      RAISE EXCEPTION 'Recipe line quantity, units or notes are invalid' USING ERRCODE = '22023';
    END IF;
    IF v_child_product_id = p_parent_product_id AND v_line_type = 'BUILD' THEN
      RAISE EXCEPTION 'A product cannot be built from itself' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.business_products p
      WHERE p.business_id = p_business_id AND p.id = v_child_product_id AND p.is_active = true
    ) THEN
      RAISE EXCEPTION 'Active child product not found' USING ERRCODE = 'P0002';
    END IF;
    INSERT INTO public.business_product_recipe_lines(
      business_id, recipe_version_id, line_number, line_type, child_product_id,
      quantity, quantity_unit, base_unit, conversion_to_base, is_required, notes
    ) VALUES (
      p_business_id, v_recipe_id, (SELECT coalesce(max(line_number), 0) + 1
        FROM public.business_product_recipe_lines WHERE recipe_version_id = v_recipe_id),
      v_line_type, v_child_product_id, v_quantity, v_quantity_unit, v_base_unit,
      v_conversion, v_is_required, v_notes
    );
  END LOOP;

  IF EXISTS (
    SELECT 1 FROM public.business_product_recipe_lines
    WHERE recipe_version_id = v_recipe_id
    GROUP BY line_type, child_product_id, quantity_unit
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Duplicate item lines must be combined using the same unit'
      USING ERRCODE = '22023';
  END IF;

  WITH RECURSIVE latest_versions AS (
    SELECT DISTINCT ON (parent_product_id) id, parent_product_id
    FROM public.business_product_recipe_versions
    WHERE business_id = p_business_id
    ORDER BY parent_product_id, revision DESC
  ), graph AS (
    SELECT v.parent_product_id AS parent_id, l.child_product_id AS child_id
    FROM latest_versions v
    JOIN public.business_product_recipe_lines l
      ON l.business_id = p_business_id AND l.recipe_version_id = v.id
    WHERE l.line_type = 'BUILD'
  ), reachable(node_id) AS (
    SELECT g.child_id FROM graph g WHERE g.parent_id = p_parent_product_id
    UNION
    SELECT g.child_id FROM graph g JOIN reachable r ON g.parent_id = r.node_id
  )
  SELECT EXISTS (SELECT 1 FROM reachable WHERE node_id = p_parent_product_id) INTO v_has_cycle;
  IF v_has_cycle THEN
    RAISE EXCEPTION 'Build recipe contains a circular reference' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    p_business_id, v_actor, 'product_recipe', v_recipe_id, 'product_recipe_version_created',
    jsonb_build_object('parent_product_id', p_parent_product_id,
      'revision', v_revision, 'line_count', v_line_count)
  );

  RETURN jsonb_build_object('recipe_version_id', v_recipe_id,
    'revision', v_revision, 'line_count', v_line_count, 'replayed', false);
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_reject_product_recipe_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_create_product_recipe_version(uuid,uuid,text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_product_recipe_version(uuid,uuid,text,jsonb) TO authenticated;

ALTER TABLE public.business_product_recipe_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_product_recipe_lines ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_product_recipe_versions, public.business_product_recipe_lines
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_product_recipe_versions, public.business_product_recipe_lines TO authenticated;
CREATE POLICY business_product_recipe_versions_read
ON public.business_product_recipe_versions FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));
CREATE POLICY business_product_recipe_lines_read
ON public.business_product_recipe_lines FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));

COMMENT ON TABLE public.business_product_recipe_versions IS
  'Immutable, tenant-scoped recipe revisions. Draft catalog data only; no stock or accounting effects.';
COMMENT ON TABLE public.business_product_recipe_lines IS
  'Recipe component requirements with explicit units. Unit conversions are stored as supplied and are not used to post stock.';
COMMENT ON FUNCTION public.aamaz_create_product_recipe_version(uuid,uuid,text,jsonb) IS
  'Creates an immutable draft recipe revision with permission checks, idempotency, cycle detection and transactional audit.';

COMMIT;
