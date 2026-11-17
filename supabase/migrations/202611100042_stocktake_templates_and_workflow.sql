-- Stage 2: versioned stocktake templates and a location/variant-aware workflow.
-- Sessions and counts are operational evidence; no posting is enabled here.
BEGIN;

ALTER TABLE public.business_stocktakes
  ADD COLUMN workflow_type text NOT NULL DEFAULT 'legacy'
    CHECK (workflow_type IN ('legacy','full','quick','custom','correction')),
  ADD COLUMN template_revision_id uuid,
  ADD COLUMN scope_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(scope_snapshot)='object'),
  ADD COLUMN location_scope_snapshot uuid[] NOT NULL DEFAULT ARRAY[]::uuid[],
  ADD COLUMN submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN submitted_at timestamptz,
  ADD COLUMN submission_revision integer NOT NULL DEFAULT 0 CHECK (submission_revision>=0),
  ADD COLUMN review_comment text,
  ADD COLUMN correction_of_stocktake_id uuid;

ALTER TABLE public.business_stocktakes
  DROP CONSTRAINT business_stocktakes_status_check,
  ADD CONSTRAINT business_stocktakes_status_check CHECK (status IN (
    'draft','counting','submitted','under_review','reviewed','returned','rejected','approved',
    'posted','closed','cancelled')),
  ADD CONSTRAINT business_stocktakes_submission_snapshot_check CHECK (
    (workflow_type='legacy' AND status IN ('draft','reviewed','posted','closed','cancelled'))
    OR (workflow_type<>'legacy' AND status IN ('submitted','under_review','reviewed','returned','rejected','approved','posted','closed')
      AND submitted_at IS NOT NULL AND submitted_by IS NOT NULL AND submission_revision>0)
    OR (workflow_type<>'legacy' AND status IN ('draft','counting','cancelled'))),
  ADD CONSTRAINT business_stocktakes_correction_fk FOREIGN KEY (business_id,correction_of_stocktake_id)
    REFERENCES public.business_stocktakes(business_id,id) ON DELETE RESTRICT;
DROP INDEX public.idx_business_stocktakes_one_open;
CREATE UNIQUE INDEX idx_business_stocktakes_one_open
  ON public.business_stocktakes(business_id)
  WHERE status IN ('draft','counting','submitted','under_review','reviewed','returned','approved','posted');

DO $$
DECLARE v_constraint record;
BEGIN
  -- Constraint names are PostgreSQL-truncated; identify the two legacy
  -- single-location uniqueness rules by their column definitions.
  FOR v_constraint IN
    SELECT conname FROM pg_constraint
    WHERE conrelid='public.business_stocktake_lines'::regclass AND contype='u'
      AND pg_get_constraintdef(oid) IN (
        'UNIQUE (business_id, stocktake_id, product_id)',
        'UNIQUE (business_id, stocktake_id, inventory_item_id)'
      )
  LOOP
    EXECUTE format('ALTER TABLE public.business_stocktake_lines DROP CONSTRAINT %I',v_constraint.conname);
  END LOOP;
END $$;

ALTER TABLE public.business_stocktake_lines
  ADD COLUMN baseline_location_revision bigint CHECK (baseline_location_revision IS NULL OR baseline_location_revision>=0),
  ADD COLUMN baseline_reserved_quantity numeric(18,3) CHECK (baseline_reserved_quantity IS NULL OR baseline_reserved_quantity>=0),
  ADD COLUMN counted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN variance_classification text CHECK (variance_classification IS NULL OR variance_classification IN ('inventory_adjustment','service_consumption')),
  ADD CONSTRAINT business_stocktake_lines_snapshot_check CHECK (
    (counted_quantity IS NULL AND baseline_quantity IS NULL AND baseline_revision IS NULL
      AND baseline_location_revision IS NULL AND baseline_reserved_quantity IS NULL AND count_recorded_at IS NULL)
    OR (counted_quantity IS NOT NULL AND baseline_quantity IS NOT NULL AND baseline_revision IS NOT NULL
      AND count_recorded_at IS NOT NULL
      AND ((baseline_location_revision IS NOT NULL AND baseline_reserved_quantity IS NOT NULL)
        OR (baseline_location_revision IS NULL AND baseline_reserved_quantity IS NULL)))
  );
CREATE UNIQUE INDEX business_stocktake_lines_one_physical_item_per_location
  ON public.business_stocktake_lines(business_id,stocktake_id,inventory_item_id,location_id);
CREATE INDEX business_stocktake_lines_variant ON public.business_stocktake_lines(business_id,variant_id)
  WHERE variant_id IS NOT NULL;

ALTER TABLE public.business_stocktake_events
  DROP CONSTRAINT business_stocktake_events_event_type_check,
  ADD CONSTRAINT business_stocktake_events_event_type_check CHECK (event_type IN (
    'created','count_saved','reviewed','posted','closed','cancelled','submitted','returned','rejected',
    'reconciliation_resolved','correction_created'));

CREATE TABLE public.business_stocktake_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (name=btrim(name) AND length(name) BETWEEN 1 AND 120),
  description text NOT NULL DEFAULT '' CHECK (description=btrim(description) AND length(description)<=1000),
  current_revision integer NOT NULL DEFAULT 0 CHECK (current_revision>=0),
  is_archived boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id)
);
CREATE UNIQUE INDEX business_stocktake_templates_active_name
  ON public.business_stocktake_templates(business_id,lower(name)) WHERE NOT is_archived;
CREATE INDEX business_stocktake_templates_active
  ON public.business_stocktake_templates(business_id,is_archived,lower(name));

CREATE TABLE public.business_stocktake_template_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  template_id uuid NOT NULL,
  revision_no integer NOT NULL CHECK (revision_no>0),
  scope jsonb NOT NULL CHECK (jsonb_typeof(scope)='object' AND pg_column_size(scope)<=12000),
  reason text NOT NULL CHECK (reason=btrim(reason) AND length(reason) BETWEEN 3 AND 500),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,template_id,revision_no),
  FOREIGN KEY (business_id,template_id) REFERENCES public.business_stocktake_templates(business_id,id) ON DELETE RESTRICT
);
ALTER TABLE public.business_stocktakes
  ADD CONSTRAINT business_stocktakes_template_revision_fk FOREIGN KEY (business_id,template_revision_id)
    REFERENCES public.business_stocktake_template_revisions(business_id,id) ON DELETE RESTRICT;

CREATE TABLE public.business_stocktake_template_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  template_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('created','revision_created','archived')),
  idempotency_key text NOT NULL CHECK (idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details)='object'),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,template_id) REFERENCES public.business_stocktake_templates(business_id,id) ON DELETE RESTRICT
);

CREATE TABLE public.business_stocktake_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  stocktake_id uuid NOT NULL,
  revision_no integer NOT NULL CHECK (revision_no>0),
  submitted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot)='object' AND pg_column_size(snapshot)<=1000000),
  idempotency_key text NOT NULL CHECK (idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120),
  UNIQUE (business_id,id),
  UNIQUE (business_id,stocktake_id,revision_no),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,stocktake_id) REFERENCES public.business_stocktakes(business_id,id) ON DELETE RESTRICT
);

CREATE TABLE public.business_stocktake_review_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  stocktake_id uuid NOT NULL,
  submission_revision integer NOT NULL CHECK (submission_revision>0),
  line_id uuid NOT NULL,
  is_selected boolean NOT NULL,
  variance_classification text CHECK (variance_classification IS NULL OR variance_classification IN ('inventory_adjustment','service_consumption')),
  review_comment text,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,stocktake_id,submission_revision,line_id),
  CHECK ((is_selected AND variance_classification IS NOT NULL AND review_comment IS NOT NULL AND length(btrim(review_comment)) BETWEEN 3 AND 500)
      OR (NOT is_selected AND variance_classification IS NULL AND review_comment IS NULL)),
  FOREIGN KEY (business_id,stocktake_id) REFERENCES public.business_stocktakes(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,stocktake_id,submission_revision)
    REFERENCES public.business_stocktake_submissions(business_id,stocktake_id,revision_no) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,stocktake_id,line_id) REFERENCES public.business_stocktake_lines(business_id,stocktake_id,id) ON DELETE RESTRICT
);
CREATE INDEX business_stocktake_review_lines_active
  ON public.business_stocktake_review_lines(business_id,stocktake_id,submission_revision,is_selected);

CREATE TABLE public.business_stocktake_aggregate_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  stocktake_id uuid NOT NULL,
  product_id uuid NOT NULL,
  location_id uuid NOT NULL,
  unit text NOT NULL CHECK (unit=lower(btrim(unit)) AND length(unit) BETWEEN 1 AND 24),
  expected_quantity numeric(18,3) NOT NULL CHECK (expected_quantity>=0),
  counted_quantity numeric(18,3) CHECK (counted_quantity IS NULL OR counted_quantity>=0),
  baseline_revision_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(baseline_revision_snapshot)='object' AND pg_column_size(baseline_revision_snapshot)<=100000),
  baseline_location_revision bigint CHECK (baseline_location_revision IS NULL OR baseline_location_revision>=0),
  baseline_reserved_quantity numeric(18,3) CHECK (baseline_reserved_quantity IS NULL OR baseline_reserved_quantity>=0),
  counted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  count_recorded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,stocktake_id,id),
  UNIQUE (business_id,stocktake_id,product_id,location_id),
  CHECK ((counted_quantity IS NULL AND baseline_location_revision IS NULL
      AND baseline_reserved_quantity IS NULL AND count_recorded_at IS NULL)
    OR (counted_quantity IS NOT NULL AND baseline_location_revision IS NOT NULL
      AND baseline_reserved_quantity IS NOT NULL AND count_recorded_at IS NOT NULL)),
  FOREIGN KEY (business_id,stocktake_id) REFERENCES public.business_stocktakes(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,product_id) REFERENCES public.business_products(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,location_id) REFERENCES public.business_stock_locations(business_id,id) ON DELETE RESTRICT
);

CREATE TABLE public.business_stocktake_reconciliation_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  stocktake_id uuid NOT NULL,
  observation_id uuid NOT NULL,
  case_status text NOT NULL DEFAULT 'open' CHECK (case_status IN ('open','resolved')),
  observed_quantity numeric(18,3) NOT NULL CHECK (observed_quantity>=0),
  evidence jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(evidence)='object'),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  UNIQUE (business_id,id),
  UNIQUE (business_id,stocktake_id,observation_id),
  CHECK ((case_status='resolved')=(resolved_at IS NOT NULL AND resolved_by IS NOT NULL)),
  FOREIGN KEY (business_id,stocktake_id) REFERENCES public.business_stocktakes(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,stocktake_id,observation_id)
    REFERENCES public.business_stocktake_aggregate_observations(business_id,stocktake_id,id) ON DELETE RESTRICT
);

CREATE OR REPLACE FUNCTION public.aamaz_reject_stocktake_template_history_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN RAISE EXCEPTION 'Stocktake template revisions, submissions and events are immutable' USING ERRCODE='42501'; END;
$$;
CREATE TRIGGER trg_stocktake_template_revisions_immutable
BEFORE UPDATE OR DELETE ON public.business_stocktake_template_revisions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_stocktake_template_history_mutation();
CREATE TRIGGER trg_stocktake_template_events_immutable
BEFORE UPDATE OR DELETE ON public.business_stocktake_template_events
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_stocktake_template_history_mutation();
CREATE TRIGGER trg_stocktake_submissions_immutable
BEFORE UPDATE OR DELETE ON public.business_stocktake_submissions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_stocktake_template_history_mutation();
CREATE TRIGGER trg_stocktake_review_lines_immutable
BEFORE UPDATE OR DELETE ON public.business_stocktake_review_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_stocktake_template_history_mutation();

CREATE FUNCTION public.aamaz_validate_stocktake_template_scope()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_product_id uuid; v_variant_id uuid; v_location_id uuid;
BEGIN
  IF jsonb_typeof(NEW.scope) IS DISTINCT FROM 'object'
     OR EXISTS(SELECT 1 FROM jsonb_object_keys(NEW.scope) k
       WHERE k NOT IN ('product_ids','variant_ids','categories','item_classes','location_ids','granularity'))
     OR coalesce(NEW.scope->>'granularity','physical') NOT IN ('physical','aggregate') THEN
    RAISE EXCEPTION 'Invalid stocktake template scope' USING ERRCODE='22023';
  END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each(NEW.scope) e WHERE e.key<>'granularity' AND jsonb_typeof(e.value)<>'array') THEN
    RAISE EXCEPTION 'Stocktake scope filters must be arrays' USING ERRCODE='22023';
  END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(NEW.scope->'product_ids','[]'::jsonb)) x(v)
      LEFT JOIN public.business_products p ON p.business_id=NEW.business_id AND p.id=x.v::uuid WHERE p.id IS NULL)
     OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(NEW.scope->'variant_ids','[]'::jsonb)) x(v)
      LEFT JOIN public.business_product_variants v ON v.business_id=NEW.business_id AND v.id=x.v::uuid WHERE v.id IS NULL)
     OR EXISTS(SELECT 1 FROM jsonb_array_elements_text(coalesce(NEW.scope->'location_ids','[]'::jsonb)) x(v)
      LEFT JOIN public.business_stock_locations l ON l.business_id=NEW.business_id AND l.id=x.v::uuid WHERE l.id IS NULL) THEN
    RAISE EXCEPTION 'Stocktake template references an item outside this business' USING ERRCODE='23503';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_stocktake_template_scope_tenant
BEFORE INSERT ON public.business_stocktake_template_revisions
FOR EACH ROW EXECUTE FUNCTION public.aamaz_validate_stocktake_template_scope();

-- Readers may view their own tenant's configuration and immutable evidence.
DO $$
DECLARE v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'business_stocktake_templates','business_stocktake_template_revisions','business_stocktake_template_events',
    'business_stocktake_submissions','business_stocktake_review_lines','business_stocktake_aggregate_observations','business_stocktake_reconciliation_cases'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',v_table);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',v_table);
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated',v_table);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,''inventory_products''))',v_table||'_read',v_table);
  END LOOP;
END $$;

-- A variant-aware count line is immutable after submission; only controlled
  -- workflow RPCs may save counts in draft/counting/returned sessions.
CREATE OR REPLACE FUNCTION public.aamaz_tag_stocktake_line_mutation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_status text;
  v_workflow text;
BEGIN
  IF TG_OP='UPDATE' THEN
    SELECT status,workflow_type INTO v_status,v_workflow FROM public.business_stocktakes
      WHERE business_id=OLD.business_id AND id=OLD.stocktake_id FOR UPDATE;
    IF (v_workflow='legacy' AND v_status NOT IN ('draft','reviewed'))
       OR (v_workflow<>'legacy' AND v_status NOT IN ('draft','counting','returned')) THEN
      RAISE EXCEPTION 'Submitted stocktake evidence is immutable' USING ERRCODE='42501';
    END IF;
    IF (NEW.business_id,NEW.stocktake_id,NEW.product_id,NEW.inventory_item_id,NEW.variant_id,
        NEW.location_id,NEW.opening_quantity,NEW.stock_unit,NEW.created_at)
       IS DISTINCT FROM
       (OLD.business_id,OLD.stocktake_id,OLD.product_id,OLD.inventory_item_id,OLD.variant_id,
        OLD.location_id,OLD.opening_quantity,OLD.stock_unit,OLD.created_at) THEN
      RAISE EXCEPTION 'Stocktake line physical identity, location and opening snapshot are immutable'
        USING ERRCODE='42501';
    END IF;
    NEW.updated_at:=statement_timestamp();
  ELSIF TG_OP='DELETE' THEN
    RAISE EXCEPTION 'Stocktake lines cannot be deleted' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
