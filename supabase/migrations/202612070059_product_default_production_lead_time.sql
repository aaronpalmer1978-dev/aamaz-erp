-- PROD-LEAD-01: optional product default in whole elapsed minutes.
-- This is descriptive product data only; it does not schedule or move work.
BEGIN;

ALTER TABLE public.business_products
  ADD COLUMN default_production_lead_time_minutes integer,
  ADD CONSTRAINT business_products_default_production_lead_time_nonnegative CHECK (
    default_production_lead_time_minutes IS NULL
    OR default_production_lead_time_minutes >= 0
  );

GRANT INSERT (default_production_lead_time_minutes),
  UPDATE (default_production_lead_time_minutes)
  ON public.business_products TO authenticated;

CREATE OR REPLACE FUNCTION public.aamaz_audit_business_product()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_action text;
  v_before jsonb;
  v_after jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'product_created';
    v_before := NULL;
  ELSE
    v_action := CASE
      WHEN OLD.is_active AND NOT NEW.is_active THEN 'product_archived'
      WHEN NOT OLD.is_active AND NEW.is_active THEN 'product_reactivated'
      ELSE 'product_updated'
    END;
    v_before := jsonb_build_object(
      'sku', to_jsonb(OLD)->'sku', 'legacy_sku', to_jsonb(OLD)->'legacy_sku',
      'product_name', to_jsonb(OLD)->'product_name', 'description', to_jsonb(OLD)->'description',
      'category', to_jsonb(OLD)->'category', 'sub_category', to_jsonb(OLD)->'sub_category',
      'base_unit', to_jsonb(OLD)->'base_unit', 'track_stock', to_jsonb(OLD)->'track_stock',
      'inventory_item_id', to_jsonb(OLD)->'inventory_item_id', 'is_active', to_jsonb(OLD)->'is_active',
      'default_production_lead_time_minutes', to_jsonb(OLD)->'default_production_lead_time_minutes'
    );
  END IF;
  v_after := jsonb_build_object(
    'sku', to_jsonb(NEW)->'sku', 'legacy_sku', to_jsonb(NEW)->'legacy_sku',
    'product_name', to_jsonb(NEW)->'product_name', 'description', to_jsonb(NEW)->'description',
    'category', to_jsonb(NEW)->'category', 'sub_category', to_jsonb(NEW)->'sub_category',
    'base_unit', to_jsonb(NEW)->'base_unit', 'track_stock', to_jsonb(NEW)->'track_stock',
    'inventory_item_id', to_jsonb(NEW)->'inventory_item_id', 'is_active', to_jsonb(NEW)->'is_active',
    'default_production_lead_time_minutes', to_jsonb(NEW)->'default_production_lead_time_minutes'
  );
  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    NEW.business_id, (SELECT auth.uid()), 'product', NEW.id, v_action,
    jsonb_build_object('before', v_before, 'after', v_after)
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_audit_business_product() FROM PUBLIC, anon, authenticated;

COMMENT ON COLUMN public.business_products.default_production_lead_time_minutes IS
  'Optional product default in whole elapsed minutes. NULL means unset; zero means no delay. Scheduling, working-time calendars, closures, and capacity are separate.';

COMMIT;
