-- Stage 2: posted stocktakes are corrected by a new recount and linked,
-- compensating stock movement. Original count and posting records stay immutable.
BEGIN;

CREATE TABLE public.business_stocktake_corrections (
  business_id uuid NOT NULL,
  correction_stocktake_id uuid NOT NULL,
  original_stocktake_id uuid NOT NULL,
  reason text NOT NULL CHECK (reason=btrim(reason) AND length(reason) BETWEEN 3 AND 500),
  idempotency_key text NOT NULL CHECK (idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 80),
  requested_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id,correction_stocktake_id),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,correction_stocktake_id) REFERENCES public.business_stocktakes(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,original_stocktake_id) REFERENCES public.business_stocktakes(business_id,id) ON DELETE RESTRICT
);
CREATE INDEX business_stocktake_corrections_original
  ON public.business_stocktake_corrections(business_id,original_stocktake_id,created_at DESC);

CREATE TABLE public.business_stocktake_correction_lines (
  business_id uuid NOT NULL,
  correction_stocktake_id uuid NOT NULL,
  correction_line_id uuid NOT NULL,
  original_stocktake_id uuid NOT NULL,
  original_stocktake_line_id uuid NOT NULL,
  original_movement_id uuid NOT NULL REFERENCES public.business_stock_movements(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (reason=btrim(reason) AND length(reason) BETWEEN 3 AND 500),
  linked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id,correction_stocktake_id,correction_line_id),
  UNIQUE (business_id,correction_stocktake_id,original_movement_id),
  FOREIGN KEY (business_id,correction_stocktake_id) REFERENCES public.business_stocktake_corrections(business_id,correction_stocktake_id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,correction_stocktake_id,correction_line_id)
    REFERENCES public.business_stocktake_lines(business_id,stocktake_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,original_stocktake_id) REFERENCES public.business_stocktakes(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,original_stocktake_id,original_stocktake_line_id)
    REFERENCES public.business_stocktake_lines(business_id,stocktake_id,id) ON DELETE RESTRICT
);
CREATE INDEX business_stocktake_correction_lines_original_movement
  ON public.business_stocktake_correction_lines(business_id,original_movement_id);

CREATE TABLE public.business_stocktake_correction_postings (
  business_id uuid NOT NULL,
  correction_stocktake_id uuid NOT NULL,
  correction_line_id uuid NOT NULL,
  original_movement_id uuid NOT NULL REFERENCES public.business_stock_movements(id) ON DELETE RESTRICT,
  correction_movement_id uuid NOT NULL REFERENCES public.business_stock_movements(id) ON DELETE RESTRICT,
  quantity_before numeric(18,3) NOT NULL CHECK (quantity_before>=0),
  quantity_after numeric(18,3) NOT NULL CHECK (quantity_after>=0),
  reason text NOT NULL CHECK (reason=btrim(reason) AND length(reason) BETWEEN 3 AND 500),
  posted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  posted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id,correction_stocktake_id,correction_line_id),
  UNIQUE (business_id,original_movement_id),
  UNIQUE (business_id,correction_movement_id),
  FOREIGN KEY (business_id,correction_stocktake_id,correction_line_id)
    REFERENCES public.business_stocktake_correction_lines(business_id,correction_stocktake_id,correction_line_id) ON DELETE RESTRICT
);

CREATE FUNCTION public.aamaz_reject_stocktake_correction_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN RAISE EXCEPTION 'Stocktake correction evidence is immutable' USING ERRCODE='42501'; END;
$$;
CREATE TRIGGER business_stocktake_corrections_immutable
BEFORE UPDATE OR DELETE ON public.business_stocktake_corrections
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_stocktake_correction_mutation();
CREATE TRIGGER business_stocktake_correction_lines_immutable
BEFORE UPDATE OR DELETE ON public.business_stocktake_correction_lines
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_stocktake_correction_mutation();
CREATE TRIGGER business_stocktake_correction_postings_immutable
BEFORE UPDATE OR DELETE ON public.business_stocktake_correction_postings
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_stocktake_correction_mutation();

CREATE FUNCTION public.aamaz_create_stocktake_correction(
  p_business_id uuid,p_original_stocktake_id uuid,p_reason text,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=public.aamaz_stocktake_actor(p_business_id,'approve',true);
  v_original public.business_stocktakes%ROWTYPE; v_existing public.business_stocktake_corrections%ROWTYPE;
  v_correction public.business_stocktakes%ROWTYPE; v_movement record; v_line public.business_stocktake_lines%ROWTYPE;
  v_product public.business_products%ROWTYPE; v_current numeric(18,3); v_reserved numeric(18,3);
  v_location_revision bigint; v_global numeric(18,3); v_count integer:=0; v_locations uuid[];
  v_reason text:=btrim(coalesce(p_reason,'')); v_key text:=btrim(coalesce(p_idempotency_key,''));
  v_request jsonb; v_line_id uuid;
BEGIN
  PERFORM 1 FROM public.businesses WHERE id=p_business_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Business not found' USING ERRCODE='P0002'; END IF;
  IF length(v_reason) NOT BETWEEN 3 AND 500 OR length(v_key) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'Correction reason and idempotency key are required' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_existing FROM public.business_stocktake_corrections
    WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing.original_stocktake_id<>p_original_stocktake_id OR v_existing.reason<>v_reason THEN
      RAISE EXCEPTION 'Stocktake correction key was used for another request' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',v_existing.correction_stocktake_id,'status',
      (SELECT status FROM public.business_stocktakes WHERE business_id=p_business_id AND id=v_existing.correction_stocktake_id),
      'replayed',true);
  END IF;
  SELECT * INTO v_original FROM public.business_stocktakes WHERE business_id=p_business_id
    AND id=p_original_stocktake_id FOR UPDATE;
  IF NOT FOUND OR v_original.status<>'closed' THEN
    RAISE EXCEPTION 'Only a closed, posted stocktake can be corrected; close the original first' USING ERRCODE='55000';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.business_stock_movements m WHERE m.business_id=p_business_id
      AND m.source_type='stocktake' AND m.source_stocktake_id=p_original_stocktake_id
      AND m.source_stocktake_line_id IS NOT NULL AND m.movement_type IN ('stocktake_increase','stocktake_decrease')) THEN
    RAISE EXCEPTION 'The stocktake has no posted inventory movements to correct' USING ERRCODE='55000';
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_stocktakes WHERE business_id=p_business_id
      AND status IN ('draft','counting','submitted','under_review','reviewed','returned','approved','posted')) THEN
    RAISE EXCEPTION 'Close or cancel the active stocktake before starting a correction' USING ERRCODE='55000';
  END IF;
  SELECT array_agg(DISTINCT m.location_id ORDER BY m.location_id) INTO v_locations
    FROM public.business_stock_movements m WHERE m.business_id=p_business_id
      AND m.source_type='stocktake' AND m.source_stocktake_id=p_original_stocktake_id
      AND m.source_stocktake_line_id IS NOT NULL AND m.movement_type IN ('stocktake_increase','stocktake_decrease');
  v_request:=jsonb_build_object('workflow_type','correction','original_stocktake_id',p_original_stocktake_id,
    'reason',v_reason,'idempotency_key',v_key);
  INSERT INTO public.business_stocktakes(business_id,idempotency_key,request_payload,created_by,
      workflow_type,scope_snapshot,location_scope_snapshot,correction_of_stocktake_id)
    VALUES(p_business_id,'correction-v2:'||v_key,v_request,v_actor,'correction',v_request,v_locations,p_original_stocktake_id)
    RETURNING * INTO v_correction;
  INSERT INTO public.business_stocktake_corrections(business_id,correction_stocktake_id,original_stocktake_id,
      reason,idempotency_key,requested_by)
    VALUES(p_business_id,v_correction.id,p_original_stocktake_id,v_reason,v_key,v_actor);
  FOR v_movement IN SELECT m.*,l.variant_id,l.stock_unit FROM public.business_stock_movements m
      JOIN public.business_stocktake_lines l ON l.business_id=m.business_id
        AND l.stocktake_id=m.source_stocktake_id AND l.id=m.source_stocktake_line_id
      JOIN public.business_products p ON p.business_id=m.business_id AND p.id=m.product_id
      LEFT JOIN public.business_product_variants v ON v.business_id=m.business_id AND v.id=m.variant_id
      WHERE m.business_id=p_business_id AND m.source_type='stocktake' AND m.source_stocktake_id=p_original_stocktake_id
        AND m.source_stocktake_line_id IS NOT NULL AND m.movement_type IN ('stocktake_increase','stocktake_decrease')
        AND ((p.inventory_tracking_mode='aggregate' AND p.inventory_item_id=m.inventory_item_id AND m.variant_id IS NULL)
          OR (p.inventory_tracking_mode='variants' AND v.product_id=m.product_id AND v.inventory_item_id=m.inventory_item_id))
      ORDER BY m.inventory_item_id,m.location_id FOR UPDATE OF m,l
  LOOP
    SELECT * INTO v_line FROM public.business_stocktake_lines WHERE business_id=p_business_id
      AND stocktake_id=p_original_stocktake_id AND id=v_movement.source_stocktake_line_id;
    SELECT * INTO v_product FROM public.business_products WHERE business_id=p_business_id AND id=v_movement.product_id FOR SHARE;
    SELECT quantity_on_hand,stock_revision INTO v_current,v_location_revision FROM public.business_stock_location_balances
      WHERE business_id=p_business_id AND location_id=v_movement.location_id AND inventory_item_id=v_movement.inventory_item_id FOR UPDATE;
    SELECT quantity_on_hand INTO v_global FROM public.business_stock_control
      WHERE business_id=p_business_id AND inventory_item_id=v_movement.inventory_item_id FOR UPDATE;
    IF v_current IS NULL OR v_global IS NULL THEN
      RAISE EXCEPTION 'Current physical stock balance is missing for a correction line' USING ERRCODE='23503';
    END IF;
    v_reserved:=public.aamaz_stocktake_reserved_quantity(p_business_id,v_movement.inventory_item_id,v_movement.location_id);
    IF v_current<v_reserved THEN
      RAISE EXCEPTION 'Current stock is below committed reservations; resolve the discrepancy before correction' USING ERRCODE='55000';
    END IF;
    INSERT INTO public.business_stocktake_lines(business_id,stocktake_id,product_id,variant_id,inventory_item_id,
      location_id,opening_quantity,stock_unit)
      VALUES(p_business_id,v_correction.id,v_movement.product_id,v_movement.variant_id,v_movement.inventory_item_id,
        v_movement.location_id,v_current,v_movement.stock_unit) RETURNING id INTO v_line_id;
    INSERT INTO public.business_stocktake_correction_lines(business_id,correction_stocktake_id,correction_line_id,
      original_stocktake_id,original_stocktake_line_id,original_movement_id,reason,linked_by)
      VALUES(p_business_id,v_correction.id,v_line_id,p_original_stocktake_id,v_line.id,v_movement.id,v_reason,v_actor);
    v_count:=v_count+1;
  END LOOP;
  IF v_count=0 THEN RAISE EXCEPTION 'No posted stocktake movement still matches the product tracking mode' USING ERRCODE='55000'; END IF;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id)
    VALUES(p_business_id,v_correction.id,'correction_created','correction-created:'||v_key,
      jsonb_build_object('original_stocktake_id',p_original_stocktake_id,'reason',v_reason,'line_count',v_count),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(p_business_id,v_actor,'stocktake',v_correction.id,'stocktake_correction_created',
      jsonb_build_object('original_stocktake_id',p_original_stocktake_id,'reason',v_reason,'line_count',v_count,
        'requested_at',statement_timestamp()));
  RETURN jsonb_build_object('stocktake_id',v_correction.id,'status',v_correction.status,'line_count',v_count,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_capture_stocktake_correction_posting()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_correction public.business_stocktake_corrections%ROWTYPE;
  v_link public.business_stocktake_correction_lines%ROWTYPE; v_original public.business_stock_movements%ROWTYPE;
BEGIN
  IF NEW.source_type IS DISTINCT FROM 'stocktake' OR NEW.source_stocktake_id IS NULL OR NEW.source_stocktake_line_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT * INTO v_correction FROM public.business_stocktake_corrections c
    WHERE c.business_id=NEW.business_id AND c.correction_stocktake_id=NEW.source_stocktake_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  SELECT * INTO v_link FROM public.business_stocktake_correction_lines l
    WHERE l.business_id=NEW.business_id AND l.correction_stocktake_id=NEW.source_stocktake_id
      AND l.correction_line_id=NEW.source_stocktake_line_id;
  IF NOT FOUND OR v_link.original_stocktake_id<>v_correction.original_stocktake_id THEN
    RAISE EXCEPTION 'Correction movement does not link to its original stocktake line' USING ERRCODE='23514';
  END IF;
  SELECT * INTO v_original FROM public.business_stock_movements m WHERE m.id=v_link.original_movement_id
    AND m.business_id=NEW.business_id AND m.source_stocktake_id=v_link.original_stocktake_id FOR SHARE;
  IF NOT FOUND OR v_original.product_id<>NEW.product_id OR v_original.inventory_item_id<>NEW.inventory_item_id
     OR v_original.location_id<>NEW.location_id OR v_original.variant_id IS DISTINCT FROM NEW.variant_id THEN
    RAISE EXCEPTION 'Correction movement physical identity does not match the original posting' USING ERRCODE='23514';
  END IF;
  INSERT INTO public.business_stocktake_correction_postings(business_id,correction_stocktake_id,correction_line_id,
      original_movement_id,correction_movement_id,quantity_before,quantity_after,reason,posted_by)
    VALUES(NEW.business_id,NEW.source_stocktake_id,NEW.source_stocktake_line_id,v_original.id,NEW.id,
      NEW.quantity_before,NEW.quantity_after,v_correction.reason,NEW.actor_user_id);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
    VALUES(NEW.business_id,NEW.actor_user_id,'stock_movement',NEW.id,'stocktake_movement_corrected',
      jsonb_build_object('original_stocktake_id',v_link.original_stocktake_id,
        'original_stocktake_line_id',v_link.original_stocktake_line_id,'original_movement_id',v_original.id,
        'correction_stocktake_id',v_correction.correction_stocktake_id,'quantity_before',NEW.quantity_before,
        'quantity_after',NEW.quantity_after,'delta',NEW.quantity_delta,'reason',v_correction.reason));
  RETURN NEW;
END;
$$;
CREATE TRIGGER business_stocktake_correction_posting_capture
AFTER INSERT ON public.business_stock_movements
FOR EACH ROW EXECUTE FUNCTION public.aamaz_capture_stocktake_correction_posting();

ALTER TABLE public.business_stocktake_corrections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stocktake_correction_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stocktake_correction_postings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_stocktake_corrections,public.business_stocktake_correction_lines,
  public.business_stocktake_correction_postings FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_stocktake_corrections,public.business_stocktake_correction_lines,
  public.business_stocktake_correction_postings TO authenticated;
CREATE POLICY business_stocktake_corrections_read ON public.business_stocktake_corrections
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));
CREATE POLICY business_stocktake_correction_lines_read ON public.business_stocktake_correction_lines
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));
CREATE POLICY business_stocktake_correction_postings_read ON public.business_stocktake_correction_postings
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));

REVOKE ALL ON FUNCTION public.aamaz_create_stocktake_correction(uuid,uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_stocktake_correction(uuid,uuid,text,text) TO authenticated;

COMMIT;
