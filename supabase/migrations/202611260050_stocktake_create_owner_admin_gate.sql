-- Restrict direct v2 stocktake creation to Owner/Admin while retaining the
-- existing per-member inventory_products.create permission check.
BEGIN;

ALTER FUNCTION public.aamaz_create_stocktake_v2(uuid,text,uuid,uuid[],uuid[],text)
  RENAME TO aamaz_create_stocktake_v2_unrestricted;

-- The original implementation is now an internal SECURITY DEFINER dependency
-- of the guarded entry point below. It must not remain callable by API roles.
REVOKE ALL ON FUNCTION public.aamaz_create_stocktake_v2_unrestricted(uuid,text,uuid,uuid[],uuid[],text)
  FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.aamaz_create_stocktake_v2(
  p_business_id uuid,
  p_stocktake_type text,
  p_template_revision_id uuid,
  p_product_ids uuid[],
  p_location_ids uuid[],
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  -- approval=true enforces active Owner/Admin membership and the create action.
  PERFORM public.aamaz_stocktake_actor(p_business_id,'create',true);
  RETURN public.aamaz_create_stocktake_v2_unrestricted(
    p_business_id,
    p_stocktake_type,
    p_template_revision_id,
    p_product_ids,
    p_location_ids,
    p_idempotency_key
  );
END;
$$;

REVOKE ALL ON FUNCTION public.aamaz_create_stocktake_v2(uuid,text,uuid,uuid[],uuid[],text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aamaz_create_stocktake_v2(uuid,text,uuid,uuid[],uuid[],text)
  TO authenticated;

COMMENT ON FUNCTION public.aamaz_create_stocktake_v2(uuid,text,uuid,uuid[],uuid[],text) IS
  'Owner/Admin-only stocktake creation wrapper; delegates to the retained implementation after membership, role, and module-action checks.';

COMMIT;
