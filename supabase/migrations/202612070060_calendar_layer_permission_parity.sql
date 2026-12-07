-- Align direct authenticated writes to the API's required view + edit checks.
-- 058 remains immutable; this forward-only correction closes its edit-only RLS gap.
BEGIN;

ALTER POLICY business_calendar_layers_create
ON public.business_calendar_layers
WITH CHECK (
  public.aamaz_has_module_view_access(business_id, 'business_configuration')
  AND public.aamaz_has_module_action_access(business_id, 'business_configuration', 'edit')
);

ALTER POLICY business_calendar_layers_edit
ON public.business_calendar_layers
USING (
  public.aamaz_has_module_view_access(business_id, 'business_configuration')
  AND public.aamaz_has_module_action_access(business_id, 'business_configuration', 'edit')
)
WITH CHECK (
  public.aamaz_has_module_view_access(business_id, 'business_configuration')
  AND public.aamaz_has_module_action_access(business_id, 'business_configuration', 'edit')
);

COMMIT;
