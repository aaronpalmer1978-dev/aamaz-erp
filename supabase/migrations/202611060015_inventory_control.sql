-- AAMAZ ERP P2a: authoritative stock control and audited manual adjustments.
-- Posting remains disabled until an explicitly controlled local/production
-- configuration change; no authenticated application path can enable it.
BEGIN;

CREATE UNIQUE INDEX idx_business_products_business_id_id
  ON public.business_products(business_id, id);

CREATE TABLE public.business_inventory_settings (
  business_id uuid PRIMARY KEY REFERENCES public.businesses(id) ON DELETE RESTRICT,
  posting_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.business_inventory_settings(business_id)
SELECT id FROM public.businesses
ON CONFLICT (business_id) DO NOTHING;

CREATE FUNCTION public.aamaz_create_business_inventory_settings()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.business_inventory_settings(business_id)
  VALUES (NEW.id)
  ON CONFLICT (business_id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_inventory_settings
AFTER INSERT ON public.businesses
FOR EACH ROW EXECUTE FUNCTION public.aamaz_create_business_inventory_settings();

CREATE TABLE public.business_stock_control (
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL,
  quantity_on_hand numeric(18,3) NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, product_id),
  FOREIGN KEY (business_id, product_id)
    REFERENCES public.business_products(business_id, id) ON DELETE RESTRICT
);

CREATE TABLE public.business_stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL,
  movement_type text NOT NULL CHECK (movement_type IN ('adjustment_increase','adjustment_decrease')),
  quantity_delta numeric(18,3) NOT NULL CHECK (quantity_delta <> 0),
  quantity_before numeric(18,3) NOT NULL CHECK (quantity_before >= 0),
  quantity_after numeric(18,3) NOT NULL CHECK (quantity_after >= 0),
  reason text NOT NULL CHECK (reason = btrim(reason) AND length(reason) BETWEEN 1 AND 500),
  idempotency_key text NOT NULL CHECK (idempotency_key = btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120),
  reverses_movement_id uuid REFERENCES public.business_stock_movements(id) ON DELETE RESTRICT,
  actor_user_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (quantity_after = quantity_before + quantity_delta),
  CHECK (
    (movement_type = 'adjustment_increase' AND quantity_delta > 0)
    OR (movement_type = 'adjustment_decrease' AND quantity_delta < 0)
  ),
  FOREIGN KEY (business_id, product_id)
    REFERENCES public.business_products(business_id, id) ON DELETE RESTRICT,
  UNIQUE (business_id, idempotency_key)
);
CREATE INDEX idx_business_stock_movements_product_created
  ON public.business_stock_movements(business_id, product_id, created_at DESC);
CREATE UNIQUE INDEX idx_business_stock_movements_one_reversal
  ON public.business_stock_movements(reverses_movement_id)
  WHERE reverses_movement_id IS NOT NULL;

CREATE FUNCTION public.aamaz_reject_stock_movement_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Stock movements are immutable; record a linked correction'
    USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER trg_business_stock_movements_immutable
BEFORE UPDATE OR DELETE ON public.business_stock_movements
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_stock_movement_mutation();

CREATE FUNCTION public.aamaz_record_inventory_adjustment(
  p_business_id uuid,
  p_product_id uuid,
  p_quantity_delta numeric,
  p_reason text,
  p_idempotency_key text,
  p_reverses_movement_id uuid DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_existing public.business_stock_movements%ROWTYPE;
  v_before numeric(18,3);
  v_after numeric(18,3);
  v_movement_id uuid;
  v_type text;
  v_reversed public.business_stock_movements%ROWTYPE;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = p_business_id
      AND m.user_id = v_actor
      AND m.is_active = true
      AND b.is_active = true
      AND m.role IN ('owner','admin')
  ) THEN
    RAISE EXCEPTION 'Active owner or admin membership required' USING ERRCODE = '42501';
  END IF;

  IF NOT public.aamaz_has_module_view_access(p_business_id, 'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id, 'inventory_products', 'approve') THEN
    RAISE EXCEPTION 'Inventory approval permission required' USING ERRCODE = '42501';
  END IF;

  IF p_product_id IS NULL OR p_quantity_delta IS NULL OR p_quantity_delta = 0
     OR p_quantity_delta <> round(p_quantity_delta, 3)
     OR length(btrim(coalesce(p_reason, ''))) NOT BETWEEN 1 AND 500
     OR length(btrim(coalesce(p_idempotency_key, ''))) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid inventory adjustment' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_existing
  FROM public.business_stock_movements
  WHERE business_id = p_business_id
    AND idempotency_key = btrim(p_idempotency_key);
  IF FOUND THEN
    IF v_existing.product_id IS DISTINCT FROM p_product_id
       OR v_existing.quantity_delta IS DISTINCT FROM p_quantity_delta
       OR v_existing.reason IS DISTINCT FROM btrim(p_reason)
       OR v_existing.reverses_movement_id IS DISTINCT FROM p_reverses_movement_id THEN
      RAISE EXCEPTION 'Idempotency key was already used for another adjustment'
        USING ERRCODE = '22023';
    END IF;
    RETURN jsonb_build_object(
      'movement', to_jsonb(v_existing),
      'quantity_on_hand', v_existing.quantity_after,
      'replayed', true
    );
  END IF;

  IF p_reverses_movement_id IS NOT NULL THEN
    SELECT * INTO v_reversed
    FROM public.business_stock_movements
    WHERE id = p_reverses_movement_id AND business_id = p_business_id
    FOR UPDATE;
    IF NOT FOUND OR v_reversed.product_id IS DISTINCT FROM p_product_id
       OR v_reversed.reverses_movement_id IS NOT NULL
       OR v_reversed.quantity_delta <> -p_quantity_delta THEN
      RAISE EXCEPTION 'Reversal must exactly offset one original adjustment in this business'
        USING ERRCODE = '22023';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.business_stock_movements m
      WHERE m.reverses_movement_id = p_reverses_movement_id
    ) THEN
      RAISE EXCEPTION 'Stock adjustment has already been reversed' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.business_inventory_settings s
    WHERE s.business_id = p_business_id AND s.posting_enabled = true
  ) THEN
    RAISE EXCEPTION 'Inventory posting is disabled' USING ERRCODE = '55000';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.business_products p
    WHERE p.business_id = p_business_id AND p.id = p_product_id AND p.is_active = true
  ) THEN
    RAISE EXCEPTION 'Active business product not found' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.business_stock_control(business_id, product_id, quantity_on_hand)
  VALUES (p_business_id, p_product_id, 0)
  ON CONFLICT (business_id, product_id) DO NOTHING;

  SELECT quantity_on_hand INTO v_before
  FROM public.business_stock_control
  WHERE business_id = p_business_id AND product_id = p_product_id
  FOR UPDATE;
  v_after := v_before + p_quantity_delta;
  IF v_after < 0 THEN
    RAISE EXCEPTION 'Adjustment would create negative on-hand stock'
      USING ERRCODE = '23514';
  END IF;

  v_type := CASE WHEN p_quantity_delta > 0
    THEN 'adjustment_increase' ELSE 'adjustment_decrease' END;
  UPDATE public.business_stock_control
  SET quantity_on_hand = v_after, updated_at = statement_timestamp()
  WHERE business_id = p_business_id AND product_id = p_product_id;

  INSERT INTO public.business_stock_movements(
    business_id, product_id, movement_type, quantity_delta,
    quantity_before, quantity_after, reason, idempotency_key,
    reverses_movement_id, actor_user_id
  ) VALUES (
    p_business_id, p_product_id, v_type, p_quantity_delta,
    v_before, v_after, btrim(p_reason), btrim(p_idempotency_key),
    p_reverses_movement_id, v_actor
  ) RETURNING id INTO v_movement_id;

  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    p_business_id, v_actor, 'stock_movement', v_movement_id, 'stock_adjusted',
    jsonb_build_object(
      'product_id', p_product_id,
      'movement_type', v_type,
      'quantity_delta', p_quantity_delta,
      'quantity_before', v_before,
      'quantity_after', v_after,
      'reason', btrim(p_reason),
      'idempotency_key', btrim(p_idempotency_key),
      'reverses_movement_id', p_reverses_movement_id
    )
  );

  SELECT * INTO v_existing FROM public.business_stock_movements WHERE id = v_movement_id;
  RETURN jsonb_build_object(
    'movement', to_jsonb(v_existing),
    'quantity_on_hand', v_after,
    'replayed', false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_create_business_inventory_settings() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_reject_stock_movement_mutation() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_record_inventory_adjustment(uuid,uuid,numeric,text,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_record_inventory_adjustment(uuid,uuid,numeric,text,text,uuid) TO authenticated;

ALTER TABLE public.business_inventory_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stock_control ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_stock_movements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_inventory_settings, public.business_stock_control,
  public.business_stock_movements FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_inventory_settings, public.business_stock_control,
  public.business_stock_movements TO authenticated;

CREATE POLICY business_inventory_settings_read
ON public.business_inventory_settings FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));

CREATE POLICY business_stock_control_read
ON public.business_stock_control FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));

CREATE POLICY business_stock_movements_read
ON public.business_stock_movements FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'inventory_products'));

COMMENT ON TABLE public.business_inventory_settings IS
  'Business inventory posting gate. Posting defaults off and is not changeable through authenticated application writes in P2a.';
COMMENT ON TABLE public.business_stock_control IS
  'Authoritative current on-hand quantity by business and product; values update atomically with audited stock movements.';
COMMENT ON TABLE public.business_stock_movements IS
  'Immutable audited stock adjustment ledger. It reconciles to, but does not replace, authoritative Stock Control balances.';
COMMENT ON FUNCTION public.aamaz_record_inventory_adjustment(uuid,uuid,numeric,text,text,uuid) IS
  'Default-off, owner/admin-approved adjustment or linked reversal with tenant, permission, negative-stock and idempotency checks; updates stock and audit history atomically.';

COMMIT;
