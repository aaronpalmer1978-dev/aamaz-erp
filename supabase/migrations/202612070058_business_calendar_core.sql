-- CAL-CORE-01: tenant calendar layer configuration and user-owned saved views.
-- Source event records remain owned by their modules. No event, holiday,
-- reminder, availability, stock, production, or financial ledger is created.
BEGIN;

CREATE OR REPLACE FUNCTION public.aamaz_calendar_saved_filters_valid(p_filters jsonb)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
BEGIN
  IF p_filters IS NULL OR jsonb_typeof(p_filters) <> 'object'
     OR octet_length(p_filters::text) > 12000
     OR p_filters - ARRAY['selected_layer_keys', 'location_ids']::text[] <> '{}'::jsonb THEN
    RETURN false;
  END IF;

  IF p_filters ? 'selected_layer_keys' THEN
    IF jsonb_typeof(p_filters->'selected_layer_keys') <> 'array'
       OR jsonb_array_length(p_filters->'selected_layer_keys') > 100
       OR EXISTS (
         SELECT 1 FROM jsonb_array_elements(p_filters->'selected_layer_keys') AS item(value)
         WHERE jsonb_typeof(item.value) <> 'string'
            OR (item.value #>> '{}') !~ '^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_.-]{0,78}$'
       )
       OR EXISTS (
         SELECT 1 FROM jsonb_array_elements_text(p_filters->'selected_layer_keys') AS item(value)
         GROUP BY item.value HAVING count(*) > 1
       ) THEN
      RETURN false;
    END IF;
  END IF;

  IF p_filters ? 'location_ids' THEN
    IF jsonb_typeof(p_filters->'location_ids') <> 'array'
       OR jsonb_array_length(p_filters->'location_ids') > 100
       OR EXISTS (
         SELECT 1 FROM jsonb_array_elements(p_filters->'location_ids') AS item(value)
         WHERE jsonb_typeof(item.value) <> 'string'
            OR (item.value #>> '{}') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       )
       OR EXISTS (
         SELECT 1 FROM jsonb_array_elements_text(p_filters->'location_ids') AS item(value)
         GROUP BY item.value HAVING count(*) > 1
       ) THEN
      RETURN false;
    END IF;
  END IF;

  RETURN true;
EXCEPTION WHEN OTHERS THEN
  RETURN false;
END;
$$;

CREATE TABLE public.business_calendar_layers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  layer_key text NOT NULL CHECK (
    layer_key = lower(btrim(layer_key))
    AND layer_key ~ '^[a-z][a-z0-9_-]*\.[a-z][a-z0-9_.-]{0,78}$'
  ),
  source_module text NOT NULL CHECK (source_module IN (
    'sales_markets', 'production', 'inventory_products', 'finance_accounting',
    'business_intelligence', 'roster', 'business_configuration', 'purchasing'
  )),
  display_label text NOT NULL CHECK (
    display_label = btrim(display_label) AND length(display_label) BETWEEN 1 AND 100
  ),
  is_enabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, layer_key),
  UNIQUE (business_id, id)
);

CREATE TABLE public.business_calendar_saved_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  view_name text NOT NULL CHECK (
    view_name = btrim(view_name) AND length(view_name) BETWEEN 1 AND 80
  ),
  filters jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (public.aamaz_calendar_saved_filters_valid(filters)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, id)
);

CREATE UNIQUE INDEX business_calendar_saved_views_name_idx
  ON public.business_calendar_saved_views (business_id, user_id, lower(view_name));
CREATE INDEX business_calendar_layers_source_idx
  ON public.business_calendar_layers (business_id, source_module, is_enabled);
CREATE INDEX business_calendar_saved_views_owner_idx
  ON public.business_calendar_saved_views (business_id, user_id, updated_at DESC);

CREATE OR REPLACE FUNCTION public.aamaz_track_calendar_layer()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.id IS DISTINCT FROM OLD.id
    OR NEW.business_id IS DISTINCT FROM OLD.business_id
    OR NEW.layer_key IS DISTINCT FROM OLD.layer_key
    OR NEW.source_module IS DISTINCT FROM OLD.source_module
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Calendar layer identity is immutable' USING ERRCODE = '42501';
  END IF;
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_audit_calendar_layer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_action text;
  v_before jsonb;
  v_after jsonb;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_action := 'calendar_layer_created';
    v_before := NULL;
  ELSE
    v_action := CASE
      WHEN OLD.is_enabled AND NOT NEW.is_enabled THEN 'calendar_layer_disabled'
      WHEN NOT OLD.is_enabled AND NEW.is_enabled THEN 'calendar_layer_enabled'
      ELSE 'calendar_layer_updated'
    END;
    v_before := jsonb_build_object('display_label', OLD.display_label, 'is_enabled', OLD.is_enabled);
  END IF;
  v_after := jsonb_build_object('display_label', NEW.display_label, 'is_enabled', NEW.is_enabled);
  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    NEW.business_id, (SELECT auth.uid()), 'calendar_layer', NEW.id, v_action,
    jsonb_build_object('layer_key', NEW.layer_key, 'source_module', NEW.source_module,
      'before', v_before, 'after', v_after)
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.aamaz_track_calendar_saved_view()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (
    NEW.id IS DISTINCT FROM OLD.id
    OR NEW.business_id IS DISTINCT FROM OLD.business_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.created_at IS DISTINCT FROM OLD.created_at
  ) THEN
    RAISE EXCEPTION 'Saved calendar view ownership is immutable' USING ERRCODE = '42501';
  END IF;
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_business_calendar_layers_track
BEFORE INSERT OR UPDATE ON public.business_calendar_layers
FOR EACH ROW EXECUTE FUNCTION public.aamaz_track_calendar_layer();
CREATE TRIGGER trg_business_calendar_layers_audit
AFTER INSERT OR UPDATE ON public.business_calendar_layers
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_calendar_layer();
CREATE TRIGGER trg_business_calendar_saved_views_track
BEFORE INSERT OR UPDATE ON public.business_calendar_saved_views
FOR EACH ROW EXECUTE FUNCTION public.aamaz_track_calendar_saved_view();

ALTER TABLE public.business_calendar_layers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_calendar_saved_views ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_calendar_layers, public.business_calendar_saved_views FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.business_calendar_layers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.business_calendar_saved_views TO authenticated;

CREATE POLICY business_calendar_layers_read
ON public.business_calendar_layers FOR SELECT TO authenticated
USING (public.aamaz_has_module_view_access(business_id, 'business_configuration'));

CREATE POLICY business_calendar_layers_create
ON public.business_calendar_layers FOR INSERT TO authenticated
WITH CHECK (public.aamaz_has_module_action_access(business_id, 'business_configuration', 'edit'));

CREATE POLICY business_calendar_layers_edit
ON public.business_calendar_layers FOR UPDATE TO authenticated
USING (public.aamaz_has_module_action_access(business_id, 'business_configuration', 'edit'))
WITH CHECK (public.aamaz_has_module_action_access(business_id, 'business_configuration', 'edit'));

CREATE POLICY business_calendar_saved_views_read_own
ON public.business_calendar_saved_views FOR SELECT TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND public.aamaz_has_module_view_access(business_id, 'business_configuration')
);

CREATE POLICY business_calendar_saved_views_create_own
ON public.business_calendar_saved_views FOR INSERT TO authenticated
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND public.aamaz_has_module_view_access(business_id, 'business_configuration')
);

CREATE POLICY business_calendar_saved_views_edit_own
ON public.business_calendar_saved_views FOR UPDATE TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND public.aamaz_has_module_view_access(business_id, 'business_configuration')
)
WITH CHECK (
  user_id = (SELECT auth.uid())
  AND public.aamaz_has_module_view_access(business_id, 'business_configuration')
);

CREATE POLICY business_calendar_saved_views_delete_own
ON public.business_calendar_saved_views FOR DELETE TO authenticated
USING (
  user_id = (SELECT auth.uid())
  AND public.aamaz_has_module_view_access(business_id, 'business_configuration')
);

REVOKE ALL ON FUNCTION public.aamaz_calendar_saved_filters_valid(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_calendar_saved_filters_valid(jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.aamaz_track_calendar_layer() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_calendar_layer() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_track_calendar_saved_view() FROM PUBLIC, anon, authenticated;

COMMENT ON TABLE public.business_calendar_layers IS
  'Tenant-scoped display configuration only. A layer never grants access to its source module.';
COMMENT ON TABLE public.business_calendar_saved_views IS
  'Private per-user calendar filters; saving a view does not grant source or location access.';
COMMENT ON FUNCTION public.aamaz_calendar_saved_filters_valid(jsonb) IS
  'Allowlist validation for saved layer keys and opaque canonical location UUID filters.';

COMMIT;
