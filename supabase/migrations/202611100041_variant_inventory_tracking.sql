-- Stage 2: tenant-selected physical inventory granularity for product variants.
-- Existing products retain aggregate tracking. Variant identities are created
-- with zero stock only; this migration never moves or creates physical stock.
BEGIN;

ALTER TABLE public.business_products
  ADD COLUMN inventory_tracking_mode text NOT NULL DEFAULT 'aggregate'
    CHECK (inventory_tracking_mode IN ('aggregate','variants'));

ALTER TABLE public.business_product_variants
  ADD COLUMN inventory_item_id uuid,
  ADD CONSTRAINT business_product_variants_inventory_item_fk
    FOREIGN KEY (business_id,inventory_item_id)
    REFERENCES public.business_inventory_items(business_id,id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX business_product_variants_inventory_item_unique
  ON public.business_product_variants(business_id,inventory_item_id)
  WHERE inventory_item_id IS NOT NULL;

CREATE TABLE public.business_variant_inventory_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  product_id uuid NOT NULL,
  variant_id uuid,
  inventory_item_id uuid,
  event_type text NOT NULL CHECK (event_type IN ('tracking_mode_changed','variant_item_linked','variant_item_unlinked')),
  idempotency_key text NOT NULL CHECK (idempotency_key=btrim(idempotency_key) AND length(idempotency_key) BETWEEN 1 AND 120),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details)='object'),
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id,idempotency_key),
  FOREIGN KEY (business_id,product_id) REFERENCES public.business_products(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,variant_id) REFERENCES public.business_product_variants(business_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (business_id,inventory_item_id) REFERENCES public.business_inventory_items(business_id,id) ON DELETE RESTRICT
);

CREATE FUNCTION public.aamaz_reject_variant_inventory_event_mutation()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'Variant inventory events are immutable' USING ERRCODE='42501';
END;
$$;
CREATE TRIGGER trg_business_variant_inventory_events_immutable
BEFORE UPDATE OR DELETE ON public.business_variant_inventory_events
FOR EACH ROW EXECUTE FUNCTION public.aamaz_reject_variant_inventory_event_mutation();

-- A variant mapping is stable after it has ever held stock or been referenced
-- by a movement. All mapping changes must use the guarded security-definer RPC.
CREATE OR REPLACE FUNCTION public.aamaz_audit_business_product_variant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_action text;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.product_id IS DISTINCT FROM OLD.product_id OR NEW.variant_number IS DISTINCT FROM OLD.variant_number
       OR NEW.variant_code IS DISTINCT FROM OLD.variant_code OR NEW.option_values IS DISTINCT FROM OLD.option_values
       OR NEW.normalized_options IS DISTINCT FROM OLD.normalized_options
       OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
       OR NEW.request_fingerprint IS DISTINCT FROM OLD.request_fingerprint
       OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR (NEW.inventory_item_id IS DISTINCT FROM OLD.inventory_item_id
           AND current_setting('app.variant_inventory_link',true) IS DISTINCT FROM 'on')
       OR (NEW.lifecycle_status IS DISTINCT FROM OLD.lifecycle_status
           AND (OLD.lifecycle_status<>'active' OR NEW.lifecycle_status<>'archived')) THEN
      RAISE EXCEPTION 'Variant identity and options are immutable; use the controlled inventory workflow or archive only'
        USING ERRCODE='42501';
    END IF;
    NEW.updated_at:=statement_timestamp();
    v_action:=CASE WHEN NEW.inventory_item_id IS DISTINCT FROM OLD.inventory_item_id
      THEN 'product_variant_inventory_linked' ELSE 'product_variant_archived' END;
  ELSE
    v_action:='product_variant_created';
  END IF;
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(NEW.business_id,(SELECT auth.uid()),'product_variant',NEW.id,v_action,
    jsonb_build_object('product_id',NEW.product_id,'variant_number',NEW.variant_number,
      'variant_code',NEW.variant_code,'option_values',NEW.option_values,
      'inventory_item_id',NEW.inventory_item_id,'lifecycle_status',NEW.lifecycle_status,
      'reason',NEW.last_change_reason));
  RETURN NEW;
END;
$$;

-- Movements and stocktake lines can carry a variant item only when the variant
-- belongs to the same parent product and tenant. Legacy product-based sale
-- lines fail closed for per-variant products until they provide variant IDs.
ALTER TABLE public.business_stock_movements ADD COLUMN variant_id uuid;
ALTER TABLE public.business_stock_movements
  ADD CONSTRAINT business_stock_movements_variant_fk
    FOREIGN KEY (business_id,variant_id) REFERENCES public.business_product_variants(business_id,id) ON DELETE RESTRICT;

ALTER TABLE public.business_stocktake_lines ADD COLUMN variant_id uuid;
ALTER TABLE public.business_stocktake_lines
  ADD CONSTRAINT business_stocktake_lines_variant_fk
    FOREIGN KEY (business_id,variant_id) REFERENCES public.business_product_variants(business_id,id) ON DELETE RESTRICT;

CREATE OR REPLACE FUNCTION public.aamaz_fill_inventory_item_snapshot()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_product public.business_products%ROWTYPE;
  v_item uuid;
  v_mode text;
  v_variant_product uuid;
  v_variant_id uuid;
BEGIN
  SELECT p.* INTO v_product FROM public.business_products p
  WHERE p.business_id=NEW.business_id AND p.id=NEW.product_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Product is not part of this business' USING ERRCODE='23503'; END IF;
  v_mode:=coalesce(v_product.inventory_tracking_mode,'aggregate');
  -- This trigger is attached to legacy product-keyed tables as well as the new
  -- variant-aware tables, so obtain optional fields from the record JSON.
  v_variant_id:=nullif(to_jsonb(NEW)->>'variant_id','')::uuid;

  IF TG_TABLE_NAME IN ('business_stock_movements','business_stocktake_lines') AND v_variant_id IS NOT NULL THEN
    SELECT v.inventory_item_id,v.product_id INTO v_item,v_variant_product
    FROM public.business_product_variants v
    WHERE v.business_id=NEW.business_id AND v.id=v_variant_id AND v.lifecycle_status='active';
    IF NOT FOUND OR v_variant_product IS DISTINCT FROM NEW.product_id OR v_item IS NULL
       OR v_item IS DISTINCT FROM NEW.inventory_item_id OR v_mode<>'variants' THEN
      RAISE EXCEPTION 'Variant physical item must match the active variant and tracking mode'
        USING ERRCODE='23514';
    END IF;
  ELSE
    IF v_mode='variants' AND TG_TABLE_NAME IN (
      'business_sales_order_lines','business_stock_reservation_events',
      'business_market_event_allocations','business_market_sale_lines'
    ) THEN
      RAISE EXCEPTION 'Select a tracked variant before reserving or selling this product'
        USING ERRCODE='23514';
    END IF;
    v_item:=v_product.inventory_item_id;
    IF v_mode='variants' AND TG_TABLE_NAME IN ('business_stock_movements','business_stocktake_lines') THEN
      RAISE EXCEPTION 'Parent-level physical stock is disabled while variants are separately tracked'
        USING ERRCODE='23514';
    END IF;
    IF v_mode='aggregate' AND v_variant_id IS NOT NULL THEN
      RAISE EXCEPTION 'Aggregate-tracked products cannot post variant-level physical stock'
        USING ERRCODE='23514';
    END IF;
  END IF;

  IF NEW.inventory_item_id IS NULL THEN NEW.inventory_item_id:=v_item;
  ELSIF NEW.inventory_item_id IS DISTINCT FROM v_item THEN
    RAISE EXCEPTION 'Transaction physical item must match its tenant-owned product or variant identity'
      USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' AND (OLD.inventory_item_id IS DISTINCT FROM NEW.inventory_item_id
      OR nullif(to_jsonb(OLD)->>'variant_id','') IS DISTINCT FROM nullif(to_jsonb(NEW)->>'variant_id','')) THEN
    RAISE EXCEPTION 'Transaction physical identity snapshots are immutable' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_set_stock_location_for_movement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_product public.business_products%ROWTYPE;
  v_item uuid;
  v_location_id uuid;
  v_after numeric(18,3);
  v_unit text;
BEGIN
  SELECT p.* INTO v_product FROM public.business_products p
  WHERE p.business_id=NEW.business_id AND p.id=NEW.product_id AND p.track_stock FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock movement requires an active tracked parent product' USING ERRCODE='23514'; END IF;
  IF NEW.variant_id IS NOT NULL THEN
    SELECT inventory_item_id INTO v_item FROM public.business_product_variants
    WHERE business_id=NEW.business_id AND id=NEW.variant_id AND product_id=NEW.product_id
      AND lifecycle_status='active';
    IF NOT FOUND OR v_item IS NULL OR v_product.inventory_tracking_mode<>'variants' THEN
      RAISE EXCEPTION 'Movement variant is not currently tracked' USING ERRCODE='23514';
    END IF;
  ELSE
    v_item:=v_product.inventory_item_id;
    IF v_product.inventory_tracking_mode='variants' THEN
      RAISE EXCEPTION 'Parent stock cannot move while variants are separately tracked' USING ERRCODE='23514';
    END IF;
  END IF;
  IF NEW.inventory_item_id IS NULL THEN NEW.inventory_item_id:=v_item; END IF;
  IF NEW.inventory_item_id IS DISTINCT FROM v_item THEN
    RAISE EXCEPTION 'Movement physical identity does not match its product or variant' USING ERRCODE='23514';
  END IF;
  IF NEW.location_id IS NULL THEN
    SELECT id INTO v_location_id FROM public.business_stock_locations
    WHERE business_id=NEW.business_id AND is_default AND is_active;
    NEW.location_id:=v_location_id;
  ELSE v_location_id:=NEW.location_id; END IF;
  IF v_location_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.business_stock_locations
      WHERE business_id=NEW.business_id AND id=v_location_id AND is_active) THEN
    RAISE EXCEPTION 'Movement location must be active in this business' USING ERRCODE='23514';
  END IF;
  SELECT base_unit INTO v_unit FROM public.business_inventory_items
  WHERE business_id=NEW.business_id AND id=v_item AND is_active;
  IF NOT FOUND OR v_unit IS DISTINCT FROM v_product.base_unit THEN
    RAISE EXCEPTION 'Movement unit must match its canonical physical item' USING ERRCODE='23514';
  END IF;
  IF NEW.stock_unit IS NOT NULL AND NEW.stock_unit IS DISTINCT FROM v_unit THEN
    RAISE EXCEPTION 'Movement unit must match its canonical physical item' USING ERRCODE='23514';
  END IF;
  NEW.stock_unit:=v_unit;
  SELECT quantity_on_hand INTO v_after FROM public.business_stock_location_balances
  WHERE business_id=NEW.business_id AND location_id=v_location_id AND inventory_item_id=v_item FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Location balance is missing for this physical item' USING ERRCODE='23503'; END IF;
  IF v_after-NEW.quantity_delta<0 OR v_after<0 THEN
    RAISE EXCEPTION 'Movement would create negative location stock' USING ERRCODE='23514';
  END IF;
  NEW.quantity_before:=v_after-NEW.quantity_delta;
  NEW.quantity_after:=v_after;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_set_stock_movement_unit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_product public.business_products%ROWTYPE; v_item uuid; v_stock_unit text;
BEGIN
  SELECT * INTO v_product FROM public.business_products WHERE business_id=NEW.business_id
    AND id=NEW.product_id AND track_stock FOR SHARE;
  IF NOT FOUND OR v_product.base_unit IS NULL THEN
    RAISE EXCEPTION 'Configure a tracked product unit before recording a movement' USING ERRCODE='23514';
  END IF;
  IF NEW.variant_id IS NOT NULL THEN
    SELECT inventory_item_id INTO v_item FROM public.business_product_variants
      WHERE business_id=NEW.business_id AND id=NEW.variant_id AND product_id=NEW.product_id
        AND lifecycle_status='active';
    IF NOT FOUND OR v_item IS NULL OR v_product.inventory_tracking_mode<>'variants' THEN
      RAISE EXCEPTION 'Movement variant is not currently tracked' USING ERRCODE='23514';
    END IF;
  ELSE
    v_item:=v_product.inventory_item_id;
    IF v_product.inventory_tracking_mode='variants' THEN
      RAISE EXCEPTION 'Parent stock cannot move while variants are separately tracked' USING ERRCODE='23514';
    END IF;
  END IF;
  IF NEW.inventory_item_id IS NULL THEN NEW.inventory_item_id:=v_item; END IF;
  IF NEW.inventory_item_id IS DISTINCT FROM v_item THEN
    RAISE EXCEPTION 'Movement item does not match its canonical product or variant identity' USING ERRCODE='23514';
  END IF;
  SELECT stock_unit INTO v_stock_unit FROM public.business_stock_control
    WHERE business_id=NEW.business_id AND inventory_item_id=v_item;
  IF NOT FOUND OR v_stock_unit IS DISTINCT FROM v_product.base_unit THEN
    RAISE EXCEPTION 'Movement requires a matching physical-item balance unit' USING ERRCODE='23514';
  END IF;
  IF NEW.stock_unit IS NOT NULL AND NEW.stock_unit IS DISTINCT FROM v_product.base_unit THEN
    RAISE EXCEPTION 'Movement unit must match the canonical physical-item unit' USING ERRCODE='23514';
  END IF;
  NEW.stock_unit:=v_product.base_unit;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_sync_legacy_stock_total_to_default_location()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_location_id uuid; v_delta numeric(18,3); v_location_quantity numeric(18,3);
BEGIN
  -- Location-aware workflows update the selected location explicitly and then
  -- update the tenant/item projection. Do not mirror that projection a second
  -- time into the default location.
  IF current_setting('app.location_balance_write',true)='on' THEN RETURN NEW; END IF;
  SELECT id INTO v_location_id FROM public.business_stock_locations
    WHERE business_id=NEW.business_id AND is_default AND is_active FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Business default stock location is missing or inactive' USING ERRCODE='23503'; END IF;
  v_delta:=CASE WHEN TG_OP='INSERT' THEN NEW.quantity_on_hand ELSE NEW.quantity_on_hand-OLD.quantity_on_hand END;
  SELECT quantity_on_hand INTO v_location_quantity FROM public.business_stock_location_balances
    WHERE business_id=NEW.business_id AND location_id=v_location_id AND inventory_item_id=NEW.inventory_item_id FOR UPDATE;
  IF NOT FOUND THEN
    IF v_delta<0 THEN RAISE EXCEPTION 'Default location balance is missing for a stock decrease' USING ERRCODE='23503'; END IF;
    INSERT INTO public.business_stock_location_balances(business_id,location_id,inventory_item_id,quantity_on_hand,stock_revision,updated_at)
    VALUES(NEW.business_id,v_location_id,NEW.inventory_item_id,v_delta,0,statement_timestamp());
  ELSIF v_delta<>0 THEN
    UPDATE public.business_stock_location_balances SET quantity_on_hand=quantity_on_hand+v_delta,
      stock_revision=stock_revision+1,updated_at=statement_timestamp()
    WHERE business_id=NEW.business_id AND location_id=v_location_id AND inventory_item_id=NEW.inventory_item_id;
  END IF;
  RETURN NEW;
END;
$$;

-- Guard parent and variant balances so only one tracking granularity can hold
-- quantity for a given product at a time.
CREATE FUNCTION public.aamaz_guard_variant_inventory_balance()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_product_id uuid; v_mode text; v_variant_item boolean;
BEGIN
  IF TG_TABLE_NAME='business_stock_control' THEN
    v_product_id:=NEW.product_id;
    SELECT inventory_tracking_mode INTO v_mode FROM public.business_products
      WHERE business_id=NEW.business_id AND id=NEW.product_id;
    SELECT EXISTS(SELECT 1 FROM public.business_product_variants
      WHERE business_id=NEW.business_id AND product_id=NEW.product_id
        AND inventory_item_id=NEW.inventory_item_id) INTO v_variant_item;
    IF v_mode='variants' AND NEW.inventory_item_id=(SELECT inventory_item_id FROM public.business_products
        WHERE business_id=NEW.business_id AND id=NEW.product_id) AND NEW.quantity_on_hand<>0 THEN
      RAISE EXCEPTION 'Parent inventory must remain zero while variant tracking is enabled' USING ERRCODE='23514';
    END IF;
    IF v_mode='aggregate' AND v_variant_item AND NEW.quantity_on_hand<>0 THEN
      RAISE EXCEPTION 'Variant inventory must remain zero while aggregate tracking is enabled' USING ERRCODE='23514';
    END IF;
    IF v_mode='variants' AND NEW.inventory_item_id<>(SELECT inventory_item_id FROM public.business_products
        WHERE business_id=NEW.business_id AND id=NEW.product_id) AND NOT v_variant_item THEN
      RAISE EXCEPTION 'Inventory item is not mapped to an active variant of this product' USING ERRCODE='23514';
    END IF;
  ELSE
    SELECT p.id,p.inventory_tracking_mode INTO v_product_id,v_mode
    FROM public.business_products p WHERE p.business_id=NEW.business_id
      AND p.inventory_item_id=NEW.inventory_item_id;
    SELECT EXISTS(SELECT 1 FROM public.business_product_variants v
      WHERE v.business_id=NEW.business_id AND v.inventory_item_id=NEW.inventory_item_id) INTO v_variant_item;
    IF v_product_id IS NOT NULL AND v_mode='variants' AND NEW.quantity_on_hand<>0 THEN
      RAISE EXCEPTION 'Parent location balance must remain zero while variant tracking is enabled' USING ERRCODE='23514';
    END IF;
    IF v_variant_item AND EXISTS(SELECT 1 FROM public.business_product_variants v
        JOIN public.business_products p ON p.business_id=v.business_id AND p.id=v.product_id
        WHERE v.business_id=NEW.business_id AND v.inventory_item_id=NEW.inventory_item_id
          AND p.inventory_tracking_mode<>'variants') AND NEW.quantity_on_hand<>0 THEN
      RAISE EXCEPTION 'Variant location balance must remain zero while aggregate tracking is enabled' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_stock_control_variant_mode
BEFORE INSERT OR UPDATE OF quantity_on_hand,inventory_item_id,product_id ON public.business_stock_control
FOR EACH ROW EXECUTE FUNCTION public.aamaz_guard_variant_inventory_balance();
CREATE TRIGGER trg_business_stock_location_variant_mode
BEFORE INSERT OR UPDATE OF quantity_on_hand,inventory_item_id ON public.business_stock_location_balances
FOR EACH ROW EXECUTE FUNCTION public.aamaz_guard_variant_inventory_balance();

CREATE FUNCTION public.aamaz_link_variant_inventory_item(
  p_business_id uuid,p_product_id uuid,p_variant_id uuid,p_inventory_item_id uuid,p_reason text,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=(SELECT auth.uid()); v_role text; v_product public.business_products%ROWTYPE;
  v_variant public.business_product_variants%ROWTYPE; v_item public.business_inventory_items%ROWTYPE;
  v_event public.business_variant_inventory_events%ROWTYPE; v_key text:=btrim(coalesce(p_idempotency_key,''));
  v_reason text:=btrim(coalesce(p_reason,''));
BEGIN
  SELECT m.role INTO v_role FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active AND b.is_active FOR SHARE OF m,b;
  IF v_actor IS NULL OR v_role NOT IN ('owner','admin')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','edit') THEN
    RAISE EXCEPTION 'Owner/Admin inventory edit access required' USING ERRCODE='42501';
  END IF;
  IF length(v_reason) NOT BETWEEN 3 AND 500 OR length(v_key) NOT BETWEEN 1 AND 120
     OR p_inventory_item_id IS NULL THEN RAISE EXCEPTION 'Invalid variant inventory mapping' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_product FROM public.business_products WHERE business_id=p_business_id AND id=p_product_id FOR SHARE;
  SELECT * INTO v_variant FROM public.business_product_variants WHERE business_id=p_business_id
    AND id=p_variant_id AND product_id=p_product_id AND lifecycle_status='active' FOR UPDATE;
  SELECT * INTO v_item FROM public.business_inventory_items WHERE business_id=p_business_id
    AND id=p_inventory_item_id AND is_active;
  IF NOT FOUND OR v_product.id IS NULL OR v_variant.id IS NULL THEN
    RAISE EXCEPTION 'Active parent product, variant and physical item must belong to this business' USING ERRCODE='P0002';
  END IF;
  IF v_product.inventory_tracking_mode<>'variants' OR v_item.base_unit IS DISTINCT FROM v_product.base_unit THEN
    RAISE EXCEPTION 'Enable variant tracking and use a matching stock unit before linking this item' USING ERRCODE='23514';
  END IF;
  SELECT * INTO v_event FROM public.business_variant_inventory_events WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_event.event_type<>'variant_item_linked' OR v_event.variant_id<>p_variant_id OR v_event.inventory_item_id<>p_inventory_item_id THEN
      RAISE EXCEPTION 'Idempotency key was used for another variant mapping' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('product_id',p_product_id,'variant_id',p_variant_id,'inventory_item_id',p_inventory_item_id,'replayed',true);
  END IF;
  IF v_variant.inventory_item_id IS NOT NULL AND v_variant.inventory_item_id<>p_inventory_item_id THEN
    RAISE EXCEPTION 'Variant already references a different physical identity' USING ERRCODE='23514';
  END IF;
  IF EXISTS(SELECT 1 FROM public.business_product_variants WHERE business_id=p_business_id
      AND inventory_item_id=p_inventory_item_id AND id<>p_variant_id) THEN
    RAISE EXCEPTION 'Physical item is already assigned to another variant' USING ERRCODE='23505';
  END IF;
  PERFORM set_config('app.variant_inventory_link','on',true);
  UPDATE public.business_product_variants SET inventory_item_id=p_inventory_item_id,last_change_reason=v_reason
    WHERE business_id=p_business_id AND id=p_variant_id;
  PERFORM set_config('app.variant_inventory_link','off',true);
  PERFORM set_config('app.physical_inventory_link','on',true);
  INSERT INTO public.business_stock_control(business_id,product_id,inventory_item_id,quantity_on_hand)
  VALUES(p_business_id,p_product_id,p_inventory_item_id,0) ON CONFLICT(business_id,inventory_item_id) DO NOTHING;
  INSERT INTO public.business_variant_inventory_events(business_id,product_id,variant_id,inventory_item_id,event_type,idempotency_key,details,actor_user_id)
  VALUES(p_business_id,p_product_id,p_variant_id,p_inventory_item_id,'variant_item_linked',v_key,
    jsonb_build_object('reason',v_reason,'stock_quantity_created',0),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(p_business_id,v_actor,'product_variant',p_variant_id,'variant_inventory_item_linked',
    jsonb_build_object('product_id',p_product_id,'inventory_item_id',p_inventory_item_id,'reason',v_reason,'quantity_created',0));
  RETURN jsonb_build_object('product_id',p_product_id,'variant_id',p_variant_id,'inventory_item_id',p_inventory_item_id,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_set_product_inventory_tracking_mode(
  p_business_id uuid,p_product_id uuid,p_target_mode text,p_reason text,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=(SELECT auth.uid()); v_role text; v_product public.business_products%ROWTYPE;
  v_existing public.business_variant_inventory_events%ROWTYPE; v_variant record; v_item uuid;
  v_key text:=btrim(coalesce(p_idempotency_key,'')); v_reason text:=btrim(coalesce(p_reason,'')); v_link_count integer:=0;
BEGIN
  SELECT m.role INTO v_role FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
    WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active AND b.is_active FOR SHARE OF m,b;
  IF v_actor IS NULL OR v_role NOT IN ('owner','admin')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','edit') THEN
    RAISE EXCEPTION 'Owner/Admin inventory edit access required' USING ERRCODE='42501';
  END IF;
  IF p_target_mode NOT IN ('aggregate','variants') OR length(v_reason) NOT BETWEEN 3 AND 500
     OR length(v_key) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'Invalid inventory tracking mode request' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_product FROM public.business_products WHERE business_id=p_business_id AND id=p_product_id AND track_stock FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Stock-tracked product not found' USING ERRCODE='P0002'; END IF;
  SELECT * INTO v_existing FROM public.business_variant_inventory_events WHERE business_id=p_business_id AND idempotency_key=v_key;
  IF FOUND THEN
    IF v_existing.event_type<>'tracking_mode_changed' OR v_existing.product_id<>p_product_id
       OR v_existing.details->>'target_mode' IS DISTINCT FROM p_target_mode THEN
      RAISE EXCEPTION 'Idempotency key was used for another mode change' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('product_id',p_product_id,'tracking_mode',v_product.inventory_tracking_mode,'replayed',true);
  END IF;
  IF v_product.inventory_tracking_mode=p_target_mode THEN
    RETURN jsonb_build_object('product_id',p_product_id,'tracking_mode',p_target_mode,'replayed',true);
  END IF;
  -- Until an explicit, approved conversion proposal has been reconciled, a mode
  -- switch is allowed only when all source and destination identities are empty
  -- and have no history or commitments. Migration 043 adds conversion evidence.
  IF EXISTS(SELECT 1 FROM public.business_stock_location_balances b
      JOIN public.business_product_variants v ON v.business_id=b.business_id AND v.inventory_item_id=b.inventory_item_id
      WHERE v.business_id=p_business_id AND v.product_id=p_product_id AND b.quantity_on_hand<>0)
     OR EXISTS(SELECT 1 FROM public.business_stock_control s WHERE s.business_id=p_business_id
      AND s.inventory_item_id=v_product.inventory_item_id AND s.quantity_on_hand<>0)
     OR EXISTS(SELECT 1 FROM public.business_stock_movements m WHERE m.business_id=p_business_id
      AND (m.inventory_item_id=v_product.inventory_item_id OR m.inventory_item_id IN (
        SELECT inventory_item_id FROM public.business_product_variants WHERE business_id=p_business_id AND product_id=p_product_id)))
     OR EXISTS(SELECT 1 FROM public.business_sales_order_lines l WHERE l.business_id=p_business_id
      AND (l.inventory_item_id=v_product.inventory_item_id OR l.inventory_item_id IN (
        SELECT inventory_item_id FROM public.business_product_variants WHERE business_id=p_business_id AND product_id=p_product_id))
      AND l.reserved_quantity>l.fulfilled_quantity+l.released_quantity)
     OR EXISTS(SELECT 1 FROM public.business_market_event_allocations a JOIN public.business_market_events e
      ON e.business_id=a.business_id AND e.id=a.event_id WHERE a.business_id=p_business_id
      AND (a.inventory_item_id=v_product.inventory_item_id OR a.inventory_item_id IN (
        SELECT inventory_item_id FROM public.business_product_variants WHERE business_id=p_business_id AND product_id=p_product_id))
      AND e.status='open' AND a.reserved_quantity>a.sold_quantity+a.released_quantity)
     OR EXISTS(SELECT 1 FROM public.business_stock_transfers t JOIN public.business_stock_transfer_lines l
      ON l.business_id=t.business_id AND l.transfer_id=t.id WHERE t.business_id=p_business_id
      AND (l.inventory_item_id=v_product.inventory_item_id OR l.inventory_item_id IN (
        SELECT inventory_item_id FROM public.business_product_variants WHERE business_id=p_business_id AND product_id=p_product_id))
      AND t.status IN ('draft','submitted','returned'))
     OR EXISTS(SELECT 1 FROM public.business_stocktake_lines l WHERE l.business_id=p_business_id
      AND (l.inventory_item_id=v_product.inventory_item_id OR l.inventory_item_id IN (
        SELECT inventory_item_id FROM public.business_product_variants WHERE business_id=p_business_id AND product_id=p_product_id)))
     OR EXISTS(SELECT 1 FROM public.business_sales_order_lines l WHERE l.business_id=p_business_id
      AND (l.inventory_item_id=v_product.inventory_item_id OR l.inventory_item_id IN (
        SELECT inventory_item_id FROM public.business_product_variants WHERE business_id=p_business_id AND product_id=p_product_id)))
     OR EXISTS(SELECT 1 FROM public.business_market_sale_lines l WHERE l.business_id=p_business_id
      AND (l.inventory_item_id=v_product.inventory_item_id OR l.inventory_item_id IN (
        SELECT inventory_item_id FROM public.business_product_variants WHERE business_id=p_business_id AND product_id=p_product_id)))
     OR EXISTS(SELECT 1 FROM public.business_market_event_allocations a WHERE a.business_id=p_business_id
      AND (a.inventory_item_id=v_product.inventory_item_id OR a.inventory_item_id IN (
        SELECT inventory_item_id FROM public.business_product_variants WHERE business_id=p_business_id AND product_id=p_product_id)))
     OR EXISTS(SELECT 1 FROM public.business_stock_transfers t JOIN public.business_stock_transfer_lines l
      ON l.business_id=t.business_id AND l.transfer_id=t.id WHERE t.business_id=p_business_id
      AND (l.inventory_item_id=v_product.inventory_item_id OR l.inventory_item_id IN (
        SELECT inventory_item_id FROM public.business_product_variants WHERE business_id=p_business_id AND product_id=p_product_id))
      AND t.status IN ('draft','submitted','returned'))
  THEN
    RAISE EXCEPTION 'Tracking mode conversion requires a non-posting, per-location reconciliation before changing mode'
      USING ERRCODE='55000';
  END IF;
  IF p_target_mode='variants' THEN
    IF NOT EXISTS(SELECT 1 FROM public.business_product_variants WHERE business_id=p_business_id
      AND product_id=p_product_id AND lifecycle_status='active') THEN
      RAISE EXCEPTION 'Create at least one active physical variant before enabling variant tracking' USING ERRCODE='23514';
    END IF;
    PERFORM set_config('app.physical_inventory_link','on',true);
    FOR v_variant IN SELECT id,inventory_item_id FROM public.business_product_variants
      WHERE business_id=p_business_id AND product_id=p_product_id AND lifecycle_status='active' ORDER BY id FOR UPDATE
    LOOP
      v_item:=v_variant.inventory_item_id;
      IF v_item IS NULL THEN
        INSERT INTO public.business_inventory_items(business_id,item_class,base_unit,created_by)
        VALUES(p_business_id,'product_variant',v_product.base_unit,v_actor) RETURNING id INTO v_item;
        PERFORM set_config('app.variant_inventory_link','on',true);
        UPDATE public.business_product_variants SET inventory_item_id=v_item,last_change_reason=v_reason
        WHERE business_id=p_business_id AND id=v_variant.id;
        PERFORM set_config('app.variant_inventory_link','off',true);
        INSERT INTO public.business_stock_control(business_id,product_id,inventory_item_id,quantity_on_hand)
        VALUES(p_business_id,p_product_id,v_item,0);
        INSERT INTO public.business_variant_inventory_events(business_id,product_id,variant_id,inventory_item_id,event_type,idempotency_key,details,actor_user_id)
        VALUES(p_business_id,p_product_id,v_variant.id,v_item,'variant_item_linked',v_key||':variant:'||v_variant.id::text,
          jsonb_build_object('reason',v_reason,'stock_quantity_created',0),v_actor);
        v_link_count:=v_link_count+1;
      END IF;
    END LOOP;
  END IF;
  UPDATE public.business_products SET inventory_tracking_mode=p_target_mode
  WHERE business_id=p_business_id AND id=p_product_id;
  INSERT INTO public.business_variant_inventory_events(business_id,product_id,event_type,idempotency_key,details,actor_user_id)
  VALUES(p_business_id,p_product_id,'tracking_mode_changed',v_key,
    jsonb_build_object('from_mode',v_product.inventory_tracking_mode,'target_mode',p_target_mode,
      'reason',v_reason,'new_variant_identities',v_link_count,'stock_quantity_created',0),v_actor);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(p_business_id,v_actor,'product',p_product_id,'inventory_tracking_mode_changed',
    jsonb_build_object('from_mode',v_product.inventory_tracking_mode,'target_mode',p_target_mode,
      'reason',v_reason,'new_variant_identities',v_link_count,'stock_quantity_created',0));
  RETURN jsonb_build_object('product_id',p_product_id,'tracking_mode',p_target_mode,'new_variant_identities',v_link_count,'replayed',false);
END;
$$;

CREATE FUNCTION public.aamaz_create_variant_stock_identity_after_insert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_product public.business_products%ROWTYPE; v_item uuid;
BEGIN
  SELECT * INTO v_product FROM public.business_products WHERE business_id=NEW.business_id AND id=NEW.product_id;
  IF NOT FOUND OR v_product.inventory_tracking_mode<>'variants' THEN RETURN NEW; END IF;
  INSERT INTO public.business_inventory_items(business_id,item_class,base_unit,created_by)
  VALUES(NEW.business_id,'product_variant',v_product.base_unit,NEW.created_by) RETURNING id INTO v_item;
  PERFORM set_config('app.variant_inventory_link','on',true);
  UPDATE public.business_product_variants SET inventory_item_id=v_item
  WHERE business_id=NEW.business_id AND id=NEW.id;
  PERFORM set_config('app.variant_inventory_link','off',true);
  PERFORM set_config('app.physical_inventory_link','on',true);
  INSERT INTO public.business_stock_control(business_id,product_id,inventory_item_id,quantity_on_hand)
  VALUES(NEW.business_id,NEW.product_id,v_item,0);
  INSERT INTO public.business_variant_inventory_events(business_id,product_id,variant_id,inventory_item_id,event_type,idempotency_key,details,actor_user_id)
  VALUES(NEW.business_id,NEW.product_id,NEW.id,v_item,'variant_item_linked',
    'variant-created:'||NEW.id::text,jsonb_build_object('stock_quantity_created',0,'source','variant_creation'),NEW.created_by);
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(NEW.business_id,NEW.created_by,'product_variant',NEW.id,'variant_inventory_identity_created',
    jsonb_build_object('product_id',NEW.product_id,'inventory_item_id',v_item,'quantity_created',0));
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_business_product_variant_stock_identity
AFTER INSERT ON public.business_product_variants
FOR EACH ROW EXECUTE FUNCTION public.aamaz_create_variant_stock_identity_after_insert();

CREATE FUNCTION public.aamaz_record_variant_inventory_adjustment(
  p_business_id uuid,p_product_id uuid,p_variant_id uuid,p_location_id uuid,p_quantity_delta numeric,
  p_reason text,p_idempotency_key text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_actor uuid:=(SELECT auth.uid()); v_role text; v_product public.business_products%ROWTYPE;
  v_variant public.business_product_variants%ROWTYPE; v_location uuid; v_before numeric(18,3);
  v_after numeric(18,3); v_reserved numeric(18,3); v_movement uuid; v_type text;
  v_existing public.business_stock_movements%ROWTYPE; v_key text:=btrim(coalesce(p_idempotency_key,''));
BEGIN
  SELECT m.role INTO v_role FROM public.business_memberships m JOIN public.businesses b ON b.id=m.business_id
  WHERE m.business_id=p_business_id AND m.user_id=v_actor AND m.is_active AND b.is_active FOR SHARE OF m,b;
  IF v_actor IS NULL OR v_role NOT IN ('owner','admin')
     OR NOT public.aamaz_has_module_view_access(p_business_id,'inventory_products')
     OR NOT public.aamaz_has_module_action_access(p_business_id,'inventory_products','approve') THEN
    RAISE EXCEPTION 'Owner/Admin inventory approval access required' USING ERRCODE='42501';
  END IF;
  IF p_quantity_delta IS NULL OR p_quantity_delta=0 OR p_quantity_delta::text~*'^(nan|[+-]?infinity)$'
     OR p_quantity_delta<>round(p_quantity_delta,3) OR length(btrim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500
     OR length(v_key) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid variant inventory adjustment' USING ERRCODE='22023';
  END IF;
  SELECT * INTO v_product FROM public.business_products WHERE business_id=p_business_id AND id=p_product_id AND track_stock FOR SHARE;
  SELECT * INTO v_variant FROM public.business_product_variants WHERE business_id=p_business_id AND id=p_variant_id
    AND product_id=p_product_id AND lifecycle_status='active' FOR SHARE;
  IF NOT FOUND OR v_product.inventory_tracking_mode<>'variants' OR v_variant.inventory_item_id IS NULL THEN
    RAISE EXCEPTION 'Active separately tracked variant not found' USING ERRCODE='P0002';
  END IF;
  SELECT id INTO v_location FROM public.business_stock_locations WHERE business_id=p_business_id
    AND id=coalesce(p_location_id,(SELECT id FROM public.business_stock_locations WHERE business_id=p_business_id AND is_default))
    AND is_active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Active stock location not found' USING ERRCODE='P0002'; END IF;
  SELECT * INTO v_existing FROM public.business_stock_movements
    WHERE business_id=p_business_id AND idempotency_key='variant-adjustment:'||v_key;
  IF FOUND THEN
    IF v_existing.product_id<>p_product_id OR v_existing.variant_id<>p_variant_id
       OR v_existing.location_id IS DISTINCT FROM v_location
       OR v_existing.quantity_delta<>p_quantity_delta OR v_existing.reason<>btrim(p_reason) THEN
      RAISE EXCEPTION 'Inventory idempotency key was used for another adjustment' USING ERRCODE='22023';
    END IF;
    RETURN jsonb_build_object('movement_id',v_existing.id,'inventory_item_id',v_existing.inventory_item_id,
      'location_id',v_existing.location_id,'quantity_before',v_existing.quantity_before,
      'quantity_after',v_existing.quantity_after,'replayed',true);
  END IF;
  IF NOT EXISTS(SELECT 1 FROM public.business_inventory_settings WHERE business_id=p_business_id AND posting_enabled) THEN
    RAISE EXCEPTION 'Inventory posting is disabled' USING ERRCODE='55000';
  END IF;
  PERFORM 1 FROM public.business_stock_control WHERE business_id=p_business_id AND inventory_item_id=v_variant.inventory_item_id FOR UPDATE;
  SELECT quantity_on_hand INTO v_before FROM public.business_stock_location_balances WHERE business_id=p_business_id
    AND location_id=v_location AND inventory_item_id=v_variant.inventory_item_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Variant location balance not found' USING ERRCODE='23503'; END IF;
  SELECT coalesce(sum(l.reserved_quantity-l.fulfilled_quantity-l.released_quantity),0)
  INTO v_reserved FROM public.business_sales_order_lines l WHERE l.business_id=p_business_id
    AND l.inventory_item_id=v_variant.inventory_item_id AND l.location_id=v_location;
  v_reserved:=v_reserved+coalesce((SELECT sum(a.reserved_quantity-a.sold_quantity-a.released_quantity)
    FROM public.business_market_event_allocations a JOIN public.business_market_events e
      ON e.business_id=a.business_id AND e.id=a.event_id WHERE a.business_id=p_business_id
      AND a.inventory_item_id=v_variant.inventory_item_id AND a.location_id=v_location AND e.status='open'),0);
  v_after:=v_before+p_quantity_delta;
  IF v_after<0 OR v_after<v_reserved THEN RAISE EXCEPTION 'Adjustment would create negative or reserved stock' USING ERRCODE='23514'; END IF;
  UPDATE public.business_stock_location_balances SET quantity_on_hand=v_after,stock_revision=stock_revision+1,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND location_id=v_location AND inventory_item_id=v_variant.inventory_item_id;
  PERFORM set_config('app.location_balance_write','on',true);
  UPDATE public.business_stock_control SET quantity_on_hand=quantity_on_hand+p_quantity_delta,updated_at=statement_timestamp()
    WHERE business_id=p_business_id AND inventory_item_id=v_variant.inventory_item_id;
  v_type:=CASE WHEN p_quantity_delta>0 THEN 'adjustment_increase' ELSE 'adjustment_decrease' END;
  INSERT INTO public.business_stock_movements(business_id,product_id,variant_id,inventory_item_id,location_id,
    movement_type,quantity_delta,quantity_before,quantity_after,reason,idempotency_key,actor_user_id)
  VALUES(p_business_id,p_product_id,p_variant_id,v_variant.inventory_item_id,v_location,v_type,p_quantity_delta,
    v_before,v_after,btrim(p_reason),'variant-adjustment:'||v_key,v_actor) RETURNING id INTO v_movement;
  INSERT INTO public.business_audit_events(business_id,actor_user_id,entity_type,entity_id,action,details)
  VALUES(p_business_id,v_actor,'stock_movement',v_movement,'variant_inventory_adjusted',
    jsonb_build_object('product_id',p_product_id,'variant_id',p_variant_id,'inventory_item_id',v_variant.inventory_item_id,
      'location_id',v_location,'quantity_delta',p_quantity_delta,'quantity_before',v_before,'quantity_after',v_after,'reason',btrim(p_reason)));
  RETURN jsonb_build_object('movement_id',v_movement,'inventory_item_id',v_variant.inventory_item_id,
    'location_id',v_location,'quantity_before',v_before,'quantity_after',v_after,'replayed',false);
END;
$$;

ALTER TABLE public.business_variant_inventory_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_variant_inventory_events FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.business_variant_inventory_events TO authenticated;
CREATE POLICY business_variant_inventory_events_read ON public.business_variant_inventory_events
  FOR SELECT TO authenticated USING (public.aamaz_has_module_view_access(business_id,'inventory_products'));
REVOKE ALL ON FUNCTION public.aamaz_reject_variant_inventory_event_mutation() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_guard_variant_inventory_balance() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.aamaz_link_variant_inventory_item(uuid,uuid,uuid,uuid,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_set_product_inventory_tracking_mode(uuid,uuid,text,text,text) FROM PUBLIC,anon;
REVOKE ALL ON FUNCTION public.aamaz_record_variant_inventory_adjustment(uuid,uuid,uuid,uuid,numeric,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.aamaz_link_variant_inventory_item(uuid,uuid,uuid,uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_set_product_inventory_tracking_mode(uuid,uuid,text,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.aamaz_record_variant_inventory_adjustment(uuid,uuid,uuid,uuid,numeric,text,text) TO authenticated;

COMMENT ON COLUMN public.business_products.inventory_tracking_mode IS
  'Per-parent tenant choice: aggregate holds stock at the sellable parent; variants holds stock only on separately tracked physical variant identities.';
COMMENT ON COLUMN public.business_product_variants.inventory_item_id IS
  'Canonical tenant-owned physical item for this separately tracked variant; NULL while its parent is aggregate-tracked.';
COMMENT ON TABLE public.business_variant_inventory_events IS
  'Append-only audit of per-parent inventory tracking mode and variant physical identity mappings.';

COMMIT;
