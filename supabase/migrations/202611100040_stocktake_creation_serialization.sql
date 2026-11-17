-- Serialize stocktake creation per tenant so the one-open-session conflict is
-- returned through the documented state guard instead of leaking a unique
-- index violation. Also apply action grants to counting staff while retaining
-- the Owner/Admin approval boundary.
BEGIN;

CREATE OR REPLACE FUNCTION public.aamaz_require_stocktake_actor(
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
  IF NOT FOUND OR (p_admin_only AND v_role NOT IN ('owner','admin')) THEN
    RAISE EXCEPTION 'Authorized stocktake membership required' USING ERRCODE='42501';
  END IF;
  IF NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products',p_action) THEN
    RAISE EXCEPTION 'Stocktake module permission required' USING ERRCODE='42501';
  END IF;
  RETURN v_actor;
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_create_stocktake(
  p_business_id uuid,
  p_product_ids uuid[],
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid;
  v_product_ids uuid[];
  v_payload jsonb;
  v_stocktake public.business_stocktakes%ROWTYPE;
  v_existing public.business_stocktakes%ROWTYPE;
  v_count integer;
BEGIN
  -- Acquire the tenant serialization lock before membership checks. The helper
  -- below takes a compatible read lock on this same row. Locking after that
  -- helper would create a lock-upgrade deadlock between two new sessions.
  PERFORM 1 FROM public.businesses b WHERE b.id=p_business_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business was not found' USING ERRCODE='P0002';
  END IF;
  v_actor:=public.aamaz_require_stocktake_actor(p_business_id,'create',false);

  IF length(btrim(coalesce(p_idempotency_key,''))) NOT BETWEEN 1 AND 100
     OR p_product_ids IS NULL OR cardinality(p_product_ids) NOT BETWEEN 1 AND 500
     OR EXISTS(SELECT 1 FROM unnest(p_product_ids) x(id) WHERE id IS NULL)
     OR cardinality(p_product_ids)<>(SELECT count(DISTINCT id) FROM unnest(p_product_ids) x(id)) THEN
    RAISE EXCEPTION 'Stocktake requires a unique selection of 1 to 500 products and an idempotency key'
      USING ERRCODE='22023';
  END IF;
  SELECT array_agg(id ORDER BY id) INTO v_product_ids FROM unnest(p_product_ids) x(id);
  v_payload:=jsonb_build_object('product_ids',to_jsonb(v_product_ids));

  SELECT * INTO v_existing FROM public.business_stocktakes
  WHERE business_id=p_business_id AND idempotency_key=btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_existing.request_payload IS DISTINCT FROM v_payload THEN
      RAISE EXCEPTION 'Stocktake idempotency key was used for another selection' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('stocktake_id',v_existing.id,'status',v_existing.status,
      'line_count',(SELECT count(*) FROM public.business_stocktake_lines l
        WHERE l.business_id=p_business_id AND l.stocktake_id=v_existing.id),'replayed',true);
  END IF;
  IF EXISTS (SELECT 1 FROM public.business_stocktakes s
    WHERE s.business_id=p_business_id AND s.status IN ('draft','reviewed','posted')) THEN
    RAISE EXCEPTION 'Close or cancel the active stocktake before starting another' USING ERRCODE='55000';
  END IF;
  IF (SELECT count(*) FROM public.business_products p WHERE p.business_id=p_business_id
      AND p.id=ANY(v_product_ids) AND p.is_active AND p.track_stock AND p.inventory_item_id IS NOT NULL)
      <>cardinality(v_product_ids) THEN
    RAISE EXCEPTION 'Every selected product must be active and stock-tracked in this business' USING ERRCODE='P0002';
  END IF;
  IF (SELECT count(DISTINCT p.inventory_item_id) FROM public.business_products p
      WHERE p.business_id=p_business_id AND p.id=ANY(v_product_ids))<>cardinality(v_product_ids) THEN
    RAISE EXCEPTION 'Select one commercial product per physical item in a stocktake' USING ERRCODE='22023';
  END IF;

  INSERT INTO public.business_stocktakes(business_id,idempotency_key,request_payload,created_by)
  VALUES(p_business_id,btrim(p_idempotency_key),v_payload,v_actor) RETURNING * INTO v_stocktake;
  INSERT INTO public.business_stocktake_lines(business_id,stocktake_id,product_id,inventory_item_id,opening_quantity)
  SELECT p_business_id,v_stocktake.id,p.id,p.inventory_item_id,coalesce(s.quantity_on_hand,0)
  FROM unnest(v_product_ids) x(id)
  JOIN public.business_products p ON p.business_id=p_business_id AND p.id=x.id
  LEFT JOIN public.business_stock_control s
    ON s.business_id=p.business_id AND s.inventory_item_id=p.inventory_item_id
  ORDER BY p.sku,p.id;
  GET DIAGNOSTICS v_count=ROW_COUNT;
  INSERT INTO public.business_stocktake_events(business_id,stocktake_id,event_type,idempotency_key,details,actor_user_id)
  VALUES(p_business_id,v_stocktake.id,'created','create:'||btrim(p_idempotency_key),
    jsonb_build_object('product_ids',to_jsonb(v_product_ids),'line_count',v_count),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(p_business_id,v_actor,'stocktake',v_stocktake.id,'stocktake_created',
    jsonb_build_object('line_count',v_count,'product_ids',to_jsonb(v_product_ids)));
  RETURN jsonb_build_object('stocktake_id',v_stocktake.id,'status',v_stocktake.status,
    'line_count',v_count,'replayed',false);
END;
$$;

COMMIT;
