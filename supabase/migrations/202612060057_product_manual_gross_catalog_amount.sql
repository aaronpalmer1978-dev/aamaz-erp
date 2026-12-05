-- C2 Product Catalog trial: a manual AUD gross amount sourced from Sheets.
-- This deliberately does not feed tax-aware price history, POS, checkout,
-- inventory, sales, or accounting.
BEGIN;

CREATE TABLE public.business_product_manual_gross_prices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL,
  product_id uuid NOT NULL,
  gross_amount_aud numeric(14,2) NOT NULL
    CHECK (gross_amount_aud > 0 AND gross_amount_aud::text <> 'NaN'),
  currency_code text NOT NULL DEFAULT 'AUD' CHECK (currency_code = 'AUD'),
  created_by uuid NOT NULL DEFAULT auth.uid(),
  updated_by uuid NOT NULL DEFAULT auth.uid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, product_id),
  UNIQUE (business_id, id),
  FOREIGN KEY (business_id, product_id)
    REFERENCES public.business_products(business_id, id) ON DELETE RESTRICT
);

CREATE FUNCTION public.aamaz_prepare_product_manual_gross_price()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_currency text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.business_id IS DISTINCT FROM OLD.business_id
       OR NEW.product_id IS DISTINCT FROM OLD.product_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at
       OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
      RAISE EXCEPTION 'Manual catalog amount identity is immutable' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT b.currency_code INTO v_currency
  FROM public.businesses b
  WHERE b.id = NEW.business_id AND b.is_active;
  IF NOT FOUND OR v_currency IS DISTINCT FROM 'AUD' THEN
    RAISE EXCEPTION 'Manual AUD catalog amount is unavailable for this business currency'
      USING ERRCODE = '23514';
  END IF;

  NEW.currency_code := v_currency;
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := (SELECT auth.uid());
  ELSE
    NEW.created_by := OLD.created_by;
  END IF;
  NEW.updated_by := (SELECT auth.uid());
  NEW.updated_at := statement_timestamp();
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_product_manual_gross_price_prepare
BEFORE INSERT OR UPDATE ON public.business_product_manual_gross_prices
FOR EACH ROW EXECUTE FUNCTION public.aamaz_prepare_product_manual_gross_price();

CREATE FUNCTION public.aamaz_audit_product_manual_gross_price()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD.gross_amount_aud IS NOT DISTINCT FROM NEW.gross_amount_aud THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.business_audit_events(
    business_id, actor_user_id, entity_type, entity_id, action, details
  ) VALUES (
    NEW.business_id, NEW.updated_by, 'product', NEW.product_id,
    'product_manual_gross_amount_saved',
    jsonb_build_object(
      'before', CASE WHEN TG_OP = 'UPDATE'
        THEN jsonb_build_object('gross_amount_aud', OLD.gross_amount_aud::text, 'currency_code', OLD.currency_code)
        ELSE NULL END,
      'after', jsonb_build_object('gross_amount_aud', NEW.gross_amount_aud::text, 'currency_code', NEW.currency_code),
      'source', 'manual_from_sheets'
    )
  );
  RETURN NEW;
END;
$$;
CREATE TRIGGER trg_product_manual_gross_price_audit
AFTER INSERT OR UPDATE ON public.business_product_manual_gross_prices
FOR EACH ROW EXECUTE FUNCTION public.aamaz_audit_product_manual_gross_price();

REVOKE ALL ON FUNCTION public.aamaz_prepare_product_manual_gross_price() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.aamaz_audit_product_manual_gross_price() FROM PUBLIC, anon, authenticated;

ALTER TABLE public.business_product_manual_gross_prices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.business_product_manual_gross_prices FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.business_product_manual_gross_prices TO authenticated;
GRANT INSERT (business_id, product_id, gross_amount_aud, currency_code)
  ON public.business_product_manual_gross_prices TO authenticated;
GRANT UPDATE (business_id, product_id, gross_amount_aud, currency_code)
  ON public.business_product_manual_gross_prices TO authenticated;

CREATE POLICY product_manual_gross_price_owner_read
ON public.business_product_manual_gross_prices FOR SELECT TO authenticated
USING (
  public.aamaz_has_module_view_access(business_id, 'inventory_products')
  AND EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = business_product_manual_gross_prices.business_id
      AND m.user_id = (SELECT auth.uid()) AND m.role = 'owner'
      AND m.is_active AND b.is_active AND b.currency_code = 'AUD'
  )
);

CREATE POLICY product_manual_gross_price_owner_insert
ON public.business_product_manual_gross_prices FOR INSERT TO authenticated
WITH CHECK (
  public.aamaz_has_module_action_access(business_id, 'inventory_products', 'edit')
  AND EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = business_product_manual_gross_prices.business_id
      AND m.user_id = (SELECT auth.uid()) AND m.role = 'owner'
      AND m.is_active AND b.is_active AND b.currency_code = 'AUD'
  )
);

CREATE POLICY product_manual_gross_price_owner_update
ON public.business_product_manual_gross_prices FOR UPDATE TO authenticated
USING (
  public.aamaz_has_module_action_access(business_id, 'inventory_products', 'edit')
  AND EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = business_product_manual_gross_prices.business_id
      AND m.user_id = (SELECT auth.uid()) AND m.role = 'owner'
      AND m.is_active AND b.is_active AND b.currency_code = 'AUD'
  )
)
WITH CHECK (
  public.aamaz_has_module_action_access(business_id, 'inventory_products', 'edit')
  AND EXISTS (
    SELECT 1 FROM public.business_memberships m
    JOIN public.businesses b ON b.id = m.business_id
    WHERE m.business_id = business_product_manual_gross_prices.business_id
      AND m.user_id = (SELECT auth.uid()) AND m.role = 'owner'
      AND m.is_active AND b.is_active AND b.currency_code = 'AUD'
  )
);

COMMENT ON TABLE public.business_product_manual_gross_prices IS
  'Owner-entered AUD gross catalog amount copied from Sheets for the local trial. Separate from tax-aware price history and unavailable to POS/checkout.';

COMMIT;
