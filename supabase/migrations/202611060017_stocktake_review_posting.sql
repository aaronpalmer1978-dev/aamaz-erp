-- AAMAZ ERP P2b: selected-line stocktakes with Admin review and guarded posting.
-- Counts are saved as non-posting records. Stock remains default-off; each
-- count captures the current balance revision so intervening movements block
-- review/posting until the affected line is recounted.
BEGIN;

ALTER TABLE public.business_stock_control
  ADD COLUMN stock_revision bigint NOT NULL DEFAULT 0 CHECK (stock_revision >= 0);

CREATE FUNCTION public.aamaz_bump_stock_revision()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.quantity_on_hand IS DISTINCT FROM OLD.quantity_on_hand THEN
    NEW.stock_revision := OLD.stock_revision + 1;
  ELSE
    NEW.stock_revision := OLD.stock_revision;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_stock_revision
BEFORE UPDATE OF quantity_on_hand ON public.business_stock_control
FOR EACH ROW EXECUTE FUNCTION public.aamaz_bump_stock_revision();

ALTER TABLE public.business_stock_movements
  ADD COLUMN stock_revision_after bigint,
  ADD COLUMN source_stocktake_id uuid,
  ADD COLUMN source_stocktake_line_id uuid;

ALTER TABLE public.business_stock_movements
  DROP CONSTRAINT business_stock_movements_movement_type_check,
  DROP CONSTRAINT business_stock_movements_delta_type_check,
  DROP CONSTRAINT business_stock_movements_order_source_check,
  ADD CONSTRAINT business_stock_movements_movement_type_check
    CHECK (movement_type IN (
      'adjustment_increase','adjustment_decrease','order_fulfilment',
      'stocktake_increase','stocktake_decrease'
    )),
  ADD CONSTRAINT business_stock_movements_delta_type_check
    CHECK (
      (movement_type='adjustment_increase' AND quantity_delta > 0)
      OR (movement_type='adjustment_decrease' AND quantity_delta < 0)
      OR (movement_type='order_fulfilment' AND quantity_delta < 0)
      OR (movement_type='stocktake_increase' AND quantity_delta > 0)
      OR (movement_type='stocktake_decrease' AND quantity_delta < 0)
    ),
  ADD CONSTRAINT business_stock_movements_order_source_check
    CHECK (
      (movement_type='order_fulfilment'
        AND source_type='sales_order'
        AND source_order_id IS NOT NULL
        AND source_order_line_id IS NOT NULL
        AND source_stocktake_id IS NULL
        AND source_stocktake_line_id IS NULL)
      OR (movement_type IN ('stocktake_increase','stocktake_decrease')
        AND source_type='stocktake'
        AND source_order_id IS NULL
        AND source_order_line_id IS NULL
        AND source_stocktake_id IS NOT NULL
        AND source_stocktake_line_id IS NOT NULL)
      OR (movement_type IN ('adjustment_increase','adjustment_decrease')
        AND source_type IS NULL
        AND source_order_id IS NULL
        AND source_order_line_id IS NULL
        AND source_stocktake_id IS NULL
        AND source_stocktake_line_id IS NULL)
    ),
  ADD CONSTRAINT business_stock_movements_revision_check
    CHECK (stock_revision_after IS NULL OR stock_revision_after >= 0);

CREATE TABLE public.business_stocktakes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','reviewed','posted','closed','cancelled')),
  idempotency_key text NOT NULL CHECK (
    idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 100
  ),
  request_payload jsonb NOT NULL CHECK (jsonb_typeof(request_payload)='object'),
  created_by uuid,
  reviewed_by uuid,
  reviewed_at timestamptz,
  posted_by uuid,
  posted_at timestamptz,
  closed_by uuid,
  closed_at timestamptz,
  cancelled_by uuid,
  cancelled_at timestamptz,
  cancellation_reason text CHECK (
    cancellation_reason IS NULL OR (cancellation_reason=btrim(cancellation_reason)
      AND length(cancellation_reason) BETWEEN 1 AND 500)
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,id),
  UNIQUE (business_id,idempotency_key)
);
CREATE UNIQUE INDEX idx_business_stocktakes_one_open
  ON public.business_stocktakes(business_id)
  WHERE status IN ('draft','reviewed','posted');
CREATE INDEX idx_business_stocktakes_recent
  ON public.business_stocktakes(business_id,created_at DESC);

CREATE TABLE public.business_stocktake_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  stocktake_id uuid NOT NULL,
  product_id uuid NOT NULL,
  opening_quantity numeric(18,3) NOT NULL CHECK (opening_quantity >= 0),
  counted_quantity numeric(18,3) CHECK (counted_quantity IS NULL OR counted_quantity >= 0),
  baseline_quantity numeric(18,3) CHECK (baseline_quantity IS NULL OR baseline_quantity >= 0),
  baseline_revision bigint CHECK (baseline_revision IS NULL OR baseline_revision >= 0),
  count_recorded_at timestamptz,
  is_selected boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,stocktake_id,id),
  UNIQUE (business_id,stocktake_id,product_id),
  CHECK ((counted_quantity IS NULL AND baseline_quantity IS NULL
          AND baseline_revision IS NULL AND count_recorded_at IS NULL)
      OR (counted_quantity IS NOT NULL AND baseline_quantity IS NOT NULL
          AND baseline_revision IS NOT NULL AND count_recorded_at IS NOT NULL)),
  FOREIGN KEY (business_id,stocktake_id)
    REFERENCES public.business_stocktakes(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,product_id)
    REFERENCES public.business_products(business_id,id) ON DELETE RESTRICT
);
CREATE INDEX idx_business_stocktake_lines_session
  ON public.business_stocktake_lines(business_id,stocktake_id,product_id);

CREATE TABLE public.business_stocktake_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  stocktake_id uuid NOT NULL,
  line_id uuid,
  event_type text NOT NULL CHECK (event_type IN (
    'created','count_saved','reviewed','posted','closed','cancelled'
  )),
  idempotency_key text NOT NULL CHECK (
    idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120
  ),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details)='object'),
  actor_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,stocktake_id)
    REFERENCES public.business_stocktakes(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,stocktake_id,line_id)
    REFERENCES public.business_stocktake_lines(business_id,stocktake_id,id) ON DELETE RESTRICT
);
CREATE INDEX idx_business_stocktake_events_recent
  ON public.business_stocktake_events(business_id,stocktake_id,created_at DESC);

ALTER TABLE public.business_stock_movements
  ADD CONSTRAINT business_stock_movements_stocktake_line_fk
    FOREIGN KEY (business_id,source_stocktake_id,source_stocktake_line_id)
    REFERENCES public.business_stocktake_lines(business_id,stocktake_id,id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX idx_business_stock_movements_one_stocktake_post
  ON public.business_stock_movements(business_id,source_stocktake_line_id)
  WHERE source_stocktake_line_id IS NOT NULL;

CREATE FUNCTION public.aamaz_tag_stock_movement_revision()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  SELECT s.stock_revision INTO NEW.stock_revision_after
  FROM public.business_stock_control s
  WHERE s.business_id=NEW.business_id AND s.product_id=NEW.product_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'A stock movement requires an authoritative Stock Control row'
      USING ERRCODE='23503';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_stock_movement_revision
BEFORE INSERT ON public.business_stock_movements
FOR EACH ROW EXECUTE FUNCTION public.aamaz_tag_stock_movement_revision();

CREATE FUNCTION public.aamaz_reject_stocktake_event_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Stocktake events are immutable'
    USING ERRCODE='42501';
END;
$$;
CREATE TRIGGER trg_business_stocktake_events_immutable
BEFORE UPDATE OR DELETE ON public.business_stocktake_events
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_stocktake_event_mutation();

CREATE FUNCTION public.aamaz_require_stocktake_actor(
  p_business_id uuid,
  p_action text,
  p_admin_only boolean
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_role text;
BEGIN
  IF v_actor IS NULL OR p_action NOT IN ('create','approve') THEN
    RAISE EXCEPTION 'Active authorized membership required' USING ERRCODE='42501';
  END IF;
  SELECT m.role INTO v_role
  FROM public.business_memberships m
  JOIN public.businesses b ON b.id=m.business_id
  WHERE m.business_id=p_business_id AND m.user_id=v_actor
    AND m.is_active=true AND b.is_active=true
  FOR SHARE OF m,b;
  IF NOT FOUND OR (p_admin_only AND v_role <> 'admin')
     OR (NOT p_admin_only AND v_role NOT IN ('owner','admin')) THEN
    RAISE EXCEPTION 'Authorized stocktake membership required' USING ERRCODE='42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products',p_action) THEN
    RAISE EXCEPTION 'Stocktake module permission required' USING ERRCODE='42501';
  END IF;
  RETURN v_actor;
END;
$$;

CREATE FUNCTION public.aamaz_create_stocktake(
  p_business_id uuid,
  p_product_ids uuid[],
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := public.aamaz_require_stocktake_actor(p_business_id,'create',false);
  v_product_ids uuid[];
  v_payload jsonb;
  v_stocktake public.business_stocktakes%ROWTYPE;
  v_existing public.business_stocktakes%ROWTYPE;
  v_count integer;
BEGIN
  IF length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 100
     OR p_product_ids IS NULL OR cardinality(p_product_ids) NOT BETWEEN 1 AND 500 THEN
    RAISE EXCEPTION 'Stocktake requires an idempotency key and 1 to 500 selected products'
      USING ERRCODE='22023';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(p_product_ids) AS x(id) WHERE id IS NULL)
     OR cardinality(p_product_ids) <> (SELECT count(DISTINCT id) FROM unnest(p_product_ids) AS x(id)) THEN
    RAISE EXCEPTION 'Stocktake product selection contains a blank or duplicate product'
      USING ERRCODE='22023';
  END IF;
  SELECT array_agg(id ORDER BY id) INTO v_product_ids
  FROM unnest(p_product_ids) AS x(id);
  v_payload := jsonb_build_object('product_ids',to_jsonb(v_product_ids));

  SELECT * INTO v_existing FROM public.business_stocktakes
  WHERE business_id=p_business_id AND idempotency_key=btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_existing.request_payload IS DISTINCT FROM v_payload THEN
      RAISE EXCEPTION 'Stocktake idempotency key was used for another product selection'
        USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',v_existing.id,'status',v_existing.status,
      'line_count',(SELECT count(*) FROM public.business_stocktake_lines l
        WHERE l.business_id=p_business_id AND l.stocktake_id=v_existing.id),'replayed',true);
  END IF;

  IF EXISTS (SELECT 1 FROM public.business_stocktakes s
    WHERE s.business_id=p_business_id AND s.status IN ('draft','reviewed','posted')) THEN
    RAISE EXCEPTION 'Close or cancel the active stocktake before starting another'
      USING ERRCODE='55000';
  END IF;
  IF (SELECT count(*) FROM public.business_products p
      WHERE p.business_id=p_business_id AND p.id=ANY(v_product_ids) AND p.is_active=true)
      <> cardinality(v_product_ids) THEN
    RAISE EXCEPTION 'Every selected product must be active in this business'
      USING ERRCODE='P0002';
  END IF;

  INSERT INTO public.business_stocktakes(
    business_id,idempotency_key,request_payload,created_by
  ) VALUES (p_business_id,btrim(p_idempotency_key),v_payload,v_actor)
  RETURNING * INTO v_stocktake;
  INSERT INTO public.business_stocktake_lines(business_id,stocktake_id,product_id,opening_quantity)
  SELECT p_business_id,v_stocktake.id,p.id,coalesce(s.quantity_on_hand,0)
  FROM unnest(v_product_ids) AS x(id)
  JOIN public.business_products p ON p.business_id=p_business_id AND p.id=x.id
  LEFT JOIN public.business_stock_control s
    ON s.business_id=p.business_id AND s.product_id=p.id
  ORDER BY p.sku,p.id;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  INSERT INTO public.business_stocktake_events(
    business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id
  ) VALUES (
    p_business_id,v_stocktake.id,'created','create:'||btrim(p_idempotency_key),
    jsonb_build_object('product_ids',to_jsonb(v_product_ids),'line_count',v_count),v_actor
  );
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    p_business_id,v_actor,'stocktake',v_stocktake.id,'stocktake_created',
    jsonb_build_object('line_count',v_count,'product_ids',to_jsonb(v_product_ids))
  );
  RETURN jsonb_build_object('stocktake_id',v_stocktake.id,'status',v_stocktake.status,
    'line_count',v_count,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_save_stocktake_count(
  p_business_id uuid,
  p_stocktake_id uuid,
  p_line_id uuid,
  p_counted_quantity numeric,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := public.aamaz_require_stocktake_actor(p_business_id,'create',false);
  v_stocktake public.business_stocktakes%ROWTYPE;
  v_line public.business_stocktake_lines%ROWTYPE;
  v_existing_event public.business_stocktake_events%ROWTYPE;
  v_stock public.business_stock_control%ROWTYPE;
  v_request jsonb;
  v_key text := 'count:'||btrim(coalesce(p_idempotency_key,''));
  v_recorded_at timestamptz;
BEGIN
  IF p_stocktake_id IS NULL OR p_line_id IS NULL
     OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 110
     OR (p_counted_quantity IS NOT NULL AND
        (p_counted_quantity::text IN ('NaN','Infinity','-Infinity')
          OR p_counted_quantity < 0 OR p_counted_quantity <> round(p_counted_quantity,3))) THEN
    RAISE EXCEPTION 'Invalid stocktake count request' USING ERRCODE='22023';
  END IF;
  v_request := jsonb_build_object('counted_quantity',p_counted_quantity);
  SELECT * INTO v_existing_event FROM public.business_stocktake_events
  WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing_event.event_type <> 'count_saved'
       OR v_existing_event.stocktake_id <> p_stocktake_id
       OR v_existing_event.line_id <> p_line_id
       OR v_existing_event.details->'request' IS DISTINCT FROM v_request THEN
      RAISE EXCEPTION 'Stocktake count idempotency key was used for another request'
        USING ERRCODE='22023';
    END IF;
    SELECT * INTO v_line FROM public.business_stocktake_lines
    WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_line_id;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'line_id',p_line_id,
      'counted_quantity',v_line.counted_quantity,'replayed',true);
  END IF;

  SELECT * INTO v_stocktake FROM public.business_stocktakes
  WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_stocktake.status NOT IN ('draft','reviewed') THEN
    RAISE EXCEPTION 'Stocktake is not open for count entry' USING ERRCODE='55000';
  END IF;
  SELECT * INTO v_line FROM public.business_stocktake_lines
  WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_line_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Stocktake line not found' USING ERRCODE='P0002';
  END IF;

  IF p_counted_quantity IS NULL THEN
    UPDATE public.business_stocktake_lines
    SET counted_quantity=NULL,baseline_quantity=NULL,baseline_revision=NULL,
        count_recorded_at=NULL,is_selected=false,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_line_id;
  ELSE
    INSERT INTO public.business_stock_control(business_id,product_id,quantity_on_hand)
    VALUES (p_business_id,v_line.product_id,0)
    ON CONFLICT (business_id,product_id) DO NOTHING;
    SELECT * INTO v_stock FROM public.business_stock_control
    WHERE business_id=p_business_id AND product_id=v_line.product_id FOR UPDATE;
    v_recorded_at := clock_timestamp();
    UPDATE public.business_stocktake_lines
    SET counted_quantity=p_counted_quantity,baseline_quantity=v_stock.quantity_on_hand,
        baseline_revision=v_stock.stock_revision,count_recorded_at=v_recorded_at,
        is_selected=false,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id=p_line_id;
  END IF;
  UPDATE public.business_stocktake_lines SET is_selected=false,updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND id<>p_line_id AND is_selected=true;
  UPDATE public.business_stocktakes
  SET status='draft',reviewed_by=NULL,reviewed_at=NULL,updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(
    business_id,stocktake_id,line_id,event_type,idempotency_key,details,actor_user_id
  ) VALUES (
    p_business_id,p_stocktake_id,p_line_id,'count_saved',v_key,
    jsonb_build_object('request',v_request,'counted_quantity',p_counted_quantity,
      'baseline_quantity',CASE WHEN p_counted_quantity IS NULL THEN NULL ELSE v_stock.quantity_on_hand END,
      'baseline_revision',CASE WHEN p_counted_quantity IS NULL THEN NULL ELSE v_stock.stock_revision END,
      'count_recorded_at',v_recorded_at),v_actor
  );
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_count_saved',
    jsonb_build_object('line_id',p_line_id,'product_id',v_line.product_id,
      'counted_quantity',p_counted_quantity,
      'baseline_quantity',CASE WHEN p_counted_quantity IS NULL THEN NULL ELSE v_stock.quantity_on_hand END,
      'count_recorded_at',v_recorded_at)
  );
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'line_id',p_line_id,
    'counted_quantity',p_counted_quantity,'baseline_quantity',
      CASE WHEN p_counted_quantity IS NULL THEN NULL ELSE v_stock.quantity_on_hand END,
    'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_review_stocktake(
  p_business_id uuid,
  p_stocktake_id uuid,
  p_selected_line_ids uuid[],
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := public.aamaz_require_stocktake_actor(p_business_id,'approve',true);
  v_stocktake public.business_stocktakes%ROWTYPE;
  v_existing_event public.business_stocktake_events%ROWTYPE;
  v_line public.business_stocktake_lines%ROWTYPE;
  v_stock public.business_stock_control%ROWTYPE;
  v_line_ids uuid[];
  v_request jsonb;
  v_key text := 'review:'||btrim(coalesce(p_idempotency_key,''));
  v_selected jsonb := '[]'::jsonb;
BEGIN
  IF p_stocktake_id IS NULL OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 110
     OR p_selected_line_ids IS NULL OR cardinality(p_selected_line_ids) NOT BETWEEN 1 AND 500
     OR EXISTS (SELECT 1 FROM unnest(p_selected_line_ids) AS x(id) WHERE id IS NULL)
     OR cardinality(p_selected_line_ids) <>
        (SELECT count(DISTINCT id) FROM unnest(p_selected_line_ids) AS x(id)) THEN
    RAISE EXCEPTION 'Select one or more unique counted variance lines to review'
      USING ERRCODE='22023';
  END IF;
  SELECT array_agg(id ORDER BY id) INTO v_line_ids
  FROM unnest(p_selected_line_ids) AS x(id);
  v_request := jsonb_build_object('selected_line_ids',to_jsonb(v_line_ids));
  SELECT * INTO v_existing_event FROM public.business_stocktake_events
  WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing_event.event_type <> 'reviewed'
       OR v_existing_event.stocktake_id <> p_stocktake_id
       OR v_existing_event.details->'request' IS DISTINCT FROM v_request THEN
      RAISE EXCEPTION 'Stocktake review idempotency key was used for another request'
        USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','reviewed',
      'selected_count',cardinality(v_line_ids),'replayed',true);
  END IF;

  SELECT * INTO v_stocktake FROM public.business_stocktakes
  WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_stocktake.status NOT IN ('draft','reviewed') THEN
    RAISE EXCEPTION 'Stocktake is not open for review' USING ERRCODE='55000';
  END IF;
  FOR v_line IN
    SELECT * FROM public.business_stocktake_lines
    WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id
      AND id=ANY(v_line_ids) ORDER BY product_id FOR UPDATE
  LOOP
    IF v_line.counted_quantity IS NULL OR v_line.baseline_quantity IS NULL
       OR v_line.baseline_revision IS NULL
       OR v_line.counted_quantity=v_line.baseline_quantity THEN
      RAISE EXCEPTION 'Selected stocktake lines must be counted and have a nonzero variance'
        USING ERRCODE='22023';
    END IF;
    SELECT * INTO v_stock FROM public.business_stock_control
    WHERE business_id=p_business_id AND product_id=v_line.product_id FOR UPDATE;
    IF NOT FOUND OR v_stock.stock_revision<>v_line.baseline_revision THEN
      RAISE EXCEPTION 'Stock moved after count; recount the affected line before review'
        USING ERRCODE='40001';
    END IF;
    v_selected := v_selected || jsonb_build_array(jsonb_build_object(
      'line_id',v_line.id,'product_id',v_line.product_id,
      'counted_quantity',v_line.counted_quantity,'baseline_quantity',v_line.baseline_quantity,
      'variance',v_line.counted_quantity-v_line.baseline_quantity,
      'baseline_revision',v_line.baseline_revision));
  END LOOP;
  IF jsonb_array_length(v_selected)<>cardinality(v_line_ids) THEN
    RAISE EXCEPTION 'Selected stocktake line was not found in this business session'
      USING ERRCODE='P0002';
  END IF;
  UPDATE public.business_stocktake_lines
  SET is_selected=(id=ANY(v_line_ids)),updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id;
  UPDATE public.business_stocktakes SET status='reviewed',reviewed_by=v_actor,
    reviewed_at=statement_timestamp(),updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(
    business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id
  ) VALUES (
    p_business_id,p_stocktake_id,'reviewed',v_key,
    jsonb_build_object('request',v_request,'selected_lines',v_selected),v_actor
  );
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_reviewed',
    jsonb_build_object('selected_lines',v_selected)
  );
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','reviewed',
    'selected_count',cardinality(v_line_ids),'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_post_stocktake(
  p_business_id uuid,
  p_stocktake_id uuid,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := public.aamaz_require_stocktake_actor(p_business_id,'approve',true);
  v_stocktake public.business_stocktakes%ROWTYPE;
  v_existing_event public.business_stocktake_events%ROWTYPE;
  v_line public.business_stocktake_lines%ROWTYPE;
  v_stock public.business_stock_control%ROWTYPE;
  v_delta numeric(18,3);
  v_after numeric(18,3);
  v_movement_id uuid;
  v_movement_ids uuid[] := ARRAY[]::uuid[];
  v_count integer := 0;
  v_key text := 'post:'||btrim(coalesce(p_idempotency_key,''));
BEGIN
  IF p_stocktake_id IS NULL OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 110 THEN
    RAISE EXCEPTION 'Invalid stocktake posting request' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_existing_event FROM public.business_stocktake_events
  WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing_event.event_type<>'posted' OR v_existing_event.stocktake_id<>p_stocktake_id THEN
      RAISE EXCEPTION 'Stocktake posting idempotency key was used for another request'
        USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','posted',
      'posted_lines',coalesce(jsonb_array_length(v_existing_event.details->'movement_ids'),0),
      'replayed',true);
  END IF;

  SELECT * INTO v_stocktake FROM public.business_stocktakes
  WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_stocktake.status<>'reviewed' THEN
    RAISE EXCEPTION 'Only a reviewed stocktake can be posted' USING ERRCODE='55000';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.business_inventory_settings s
    WHERE s.business_id=p_business_id AND s.posting_enabled=true) THEN
    RAISE EXCEPTION 'Inventory posting is disabled' USING ERRCODE='55000';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.business_stocktake_lines l
      WHERE l.business_id=p_business_id AND l.stocktake_id=p_stocktake_id AND l.is_selected=true) THEN
    RAISE EXCEPTION 'Stocktake has no selected variance lines' USING ERRCODE='22023';
  END IF;

  FOR v_line IN
    SELECT * FROM public.business_stocktake_lines
    WHERE business_id=p_business_id AND stocktake_id=p_stocktake_id AND is_selected=true
    ORDER BY product_id FOR UPDATE
  LOOP
    INSERT INTO public.business_stock_control(business_id,product_id,quantity_on_hand)
    VALUES (p_business_id,v_line.product_id,0)
    ON CONFLICT (business_id,product_id) DO NOTHING;
    SELECT * INTO v_stock FROM public.business_stock_control
    WHERE business_id=p_business_id AND product_id=v_line.product_id FOR UPDATE;
    IF v_stock.stock_revision<>v_line.baseline_revision THEN
      RAISE EXCEPTION 'Stock moved after review; recount and obtain Admin approval again'
        USING ERRCODE='40001';
    END IF;
    v_delta := v_line.counted_quantity-v_line.baseline_quantity;
    IF v_delta=0 THEN
      RAISE EXCEPTION 'Selected stocktake line has no variance; review it again'
        USING ERRCODE='22023';
    END IF;
    v_after := v_stock.quantity_on_hand+v_delta;
    IF v_after<0 THEN
      RAISE EXCEPTION 'Stocktake variance would create negative on-hand stock'
        USING ERRCODE='23514';
    END IF;
    UPDATE public.business_stock_control
    SET quantity_on_hand=v_after,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND product_id=v_line.product_id;
    INSERT INTO public.business_stock_movements(
      business_id,product_id,movement_type,quantity_delta,quantity_before,quantity_after,
      reason,idempotency_key,actor_user_id,source_type,source_stocktake_id,source_stocktake_line_id
    ) VALUES (
      p_business_id,v_line.product_id,
      CASE WHEN v_delta>0 THEN 'stocktake_increase' ELSE 'stocktake_decrease' END,
      v_delta,v_stock.quantity_on_hand,v_after,
      'Approved stocktake '||left(p_stocktake_id::text,8),
      'stocktake:'||p_stocktake_id::text||':'||v_line.id::text,
      v_actor,'stocktake',p_stocktake_id,v_line.id
    ) RETURNING id INTO v_movement_id;
    v_movement_ids := array_append(v_movement_ids,v_movement_id);
    v_count := v_count+1;
    INSERT INTO public.business_audit_events(
      business_id,actor_user_id,entity_type,entity_id,action,details
    ) VALUES (
      p_business_id,v_actor,'stock_movement',v_movement_id,'stocktake_adjusted',
      jsonb_build_object('stocktake_id',p_stocktake_id,'line_id',v_line.id,
        'product_id',v_line.product_id,'quantity_delta',v_delta,
        'quantity_before',v_stock.quantity_on_hand,'quantity_after',v_after,
        'baseline_revision',v_line.baseline_revision)
    );
  END LOOP;

  UPDATE public.business_stocktakes SET status='posted',posted_by=v_actor,
    posted_at=statement_timestamp(),updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(
    business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id
  ) VALUES (
    p_business_id,p_stocktake_id,'posted',v_key,
    jsonb_build_object('movement_ids',to_jsonb(v_movement_ids),'posted_lines',v_count),v_actor
  );
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (
    p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_posted',
    jsonb_build_object('posted_lines',v_count,'movement_ids',to_jsonb(v_movement_ids))
  );
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','posted',
    'posted_lines',v_count,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_close_stocktake(
  p_business_id uuid,
  p_stocktake_id uuid,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := public.aamaz_require_stocktake_actor(p_business_id,'approve',true);
  v_stocktake public.business_stocktakes%ROWTYPE;
  v_existing_event public.business_stocktake_events%ROWTYPE;
  v_key text := 'close:'||btrim(coalesce(p_idempotency_key,''));
BEGIN
  IF p_stocktake_id IS NULL OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 110 THEN
    RAISE EXCEPTION 'Invalid stocktake close request' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_existing_event FROM public.business_stocktake_events
  WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing_event.event_type<>'closed' OR v_existing_event.stocktake_id<>p_stocktake_id THEN
      RAISE EXCEPTION 'Stocktake close idempotency key was used for another request'
        USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','closed','replayed',true);
  END IF;
  SELECT * INTO v_stocktake FROM public.business_stocktakes
  WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_stocktake.status<>'posted' THEN
    RAISE EXCEPTION 'Only a posted stocktake can be closed' USING ERRCODE='55000';
  END IF;
  UPDATE public.business_stocktakes SET status='closed',closed_by=v_actor,
    closed_at=statement_timestamp(),updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(
    business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id
  ) VALUES (p_business_id,p_stocktake_id,'closed',v_key,'{}'::jsonb,v_actor);
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_closed','{}'::jsonb);
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','closed','replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_cancel_stocktake(
  p_business_id uuid,
  p_stocktake_id uuid,
  p_reason text,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := public.aamaz_require_stocktake_actor(p_business_id,'approve',true);
  v_stocktake public.business_stocktakes%ROWTYPE;
  v_existing_event public.business_stocktake_events%ROWTYPE;
  v_request jsonb;
  v_key text := 'cancel:'||btrim(coalesce(p_idempotency_key,''));
BEGIN
  IF p_stocktake_id IS NULL OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 1 AND 500
     OR length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 110 THEN
    RAISE EXCEPTION 'Stocktake cancellation requires a reason and idempotency key'
      USING ERRCODE='22023';
  END IF;
  v_request := jsonb_build_object('reason',btrim(p_reason));
  SELECT * INTO v_existing_event FROM public.business_stocktake_events
  WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing_event.event_type<>'cancelled' OR v_existing_event.stocktake_id<>p_stocktake_id
       OR v_existing_event.details->'request' IS DISTINCT FROM v_request THEN
      RAISE EXCEPTION 'Stocktake cancellation key was used for another request'
        USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','cancelled','replayed',true);
  END IF;
  SELECT * INTO v_stocktake FROM public.business_stocktakes
  WHERE business_id=p_business_id AND id=p_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_stocktake.status NOT IN ('draft','reviewed') THEN
    RAISE EXCEPTION 'Only a draft or reviewed stocktake can be cancelled' USING ERRCODE='55000';
  END IF;
  UPDATE public.business_stocktakes SET status='cancelled',cancelled_by=v_actor,
    cancelled_at=statement_timestamp(),cancellation_reason=btrim(p_reason),updated_at=statement_timestamp()
  WHERE business_id=p_business_id AND id=p_stocktake_id;
  INSERT INTO public.business_stocktake_events(
    business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id
  ) VALUES (p_business_id,p_stocktake_id,'cancelled',v_key,
    jsonb_build_object('request',v_request),v_actor);
  INSERT INTO public.business_audit_events(
    business_id,actor_user_id,entity_type,entity_id,action,details
  ) VALUES (p_business_id,v_actor,'stocktake',p_stocktake_id,'stocktake_cancelled',v_request);
  RETURN jsonb_build_object('stocktake_id',p_stocktake_id,'status','cancelled','replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_tag_stocktake_line_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP='UPDATE' THEN
    NEW.updated_at := statement_timestamp();
    IF (NEW.business_id,NEW.stocktake_id,NEW.product_id,NEW.opening_quantity,NEW.created_at)
       IS DISTINCT FROM
       (OLD.business_id,OLD.stocktake_id,OLD.product_id,OLD.opening_quantity,OLD.created_at) THEN
      RAISE EXCEPTION 'Stocktake line identity and opening balance are immutable'
        USING ERRCODE='42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_stocktake_lines_track
BEFORE UPDATE ON public.business_stocktake_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_tag_stocktake_line_mutation();

REVOKE ALL ON FUNCTION public.aamaz_bump_stock_revision() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_tag_stock_movement_revision() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_stocktake_event_mutation() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_require_stocktake_actor(uuid,text,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_tag_stocktake_line_mutation() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_create_stocktake(uuid,uuid[],text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_save_stocktake_count(uuid,uuid,uuid,numeric,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_review_stocktake(uuid,uuid,uuid[],text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_post_stocktake(uuid,uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_close_stocktake(uuid,uuid,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_cancel_stocktake(uuid,uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_stocktake(uuid,uuid[],text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_save_stocktake_count(uuid,uuid,uuid,numeric,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_review_stocktake(uuid,uuid,uuid[],text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_post_stocktake(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_close_stocktake(uuid,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_cancel_stocktake(uuid,uuid,text,text) TO authenticated;

ALTER TABLE public.business_stocktakes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stocktake_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stocktake_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_stocktakes,public.business_stocktake_lines,
  public.business_stocktake_events FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_stocktakes,public.business_stocktake_lines,
  public.business_stocktake_events TO authenticated;
CREATE POLICY business_stocktakes_read ON public.business_stocktakes FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));
CREATE POLICY business_stocktake_lines_read ON public.business_stocktake_lines FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));
CREATE POLICY business_stocktake_events_read ON public.business_stocktake_events FOR SELECT TO authenticated
  USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));

COMMENT ON TABLE public.business_stocktakes IS
  'Audited stocktake session. Count drafts do not post; only a role=admin with inventory approval permission can review, post or close.';
COMMENT ON TABLE public.business_stocktake_lines IS
  'Selected product counts with an immutable opening balance and count-time stock revision. Blank count is uncounted; zero is a real count.';
COMMENT ON TABLE public.business_stocktake_events IS
  'Append-only idempotent stocktake lifecycle and count history, committed with corresponding audit records.';
COMMENT ON COLUMN public.business_stock_control.stock_revision IS
  'Monotonic per-product count incremented for every on-hand change; prevents a stocktake from posting against stale counts.';
COMMENT ON COLUMN public.business_stock_movements.stock_revision_after IS
  'Stock Control revision after this movement; NULL on historical movements written before revision tracking.';

COMMIT;
