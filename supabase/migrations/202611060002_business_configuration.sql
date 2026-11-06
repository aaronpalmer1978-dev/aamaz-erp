-- AAMAZ ERP Milestone 1.7: business configuration
-- Apply after 202611060001_initial_foundation.sql
BEGIN;

CREATE TABLE IF NOT EXISTS public.business_settings (
    business_id uuid PRIMARY KEY REFERENCES public.businesses(id) ON DELETE RESTRICT,
    abn text CHECK (abn IS NULL OR abn ~ '^[0-9]{11}$'),
    contact_email text,
    contact_phone text,
    website text,
    address_line_1 text,
    address_line_2 text,
    suburb text,
    state_region text,
    postcode text,
    gst_registered boolean NOT NULL DEFAULT true,
    gst_rate numeric(5,4) NOT NULL DEFAULT 0.1000 CHECK (gst_rate >= 0 AND gst_rate <= 1),
    invoice_prefix text NOT NULL DEFAULT 'INV',
    invoice_due_days integer NOT NULL DEFAULT 14 CHECK (invoice_due_days BETWEEN 0 AND 365),
    invoice_notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

DROP TRIGGER IF EXISTS trg_business_settings_updated ON public.business_settings;
CREATE TRIGGER trg_business_settings_updated
BEFORE UPDATE ON public.business_settings
FOR EACH ROW EXECUTE FUNCTION public.aamaz_set_updated_at();

CREATE OR REPLACE FUNCTION public.aamaz_can_manage_business_settings(p_business_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 SELECT EXISTS (
   SELECT 1 FROM public.business_memberships AS m
   JOIN public.businesses AS b ON b.id = m.business_id
   WHERE m.business_id = p_business_id
     AND m.user_id = (SELECT auth.uid())
     AND m.is_active = true
     AND b.is_active = true
     AND m.role IN ('owner','admin')
 );
$$;
REVOKE ALL ON FUNCTION public.aamaz_can_manage_business_settings(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aamaz_can_manage_business_settings(uuid) TO authenticated;

ALTER TABLE public.business_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY business_settings_read_member
ON public.business_settings FOR SELECT TO authenticated
USING (
  EXISTS (SELECT 1 FROM public.businesses AS b
          WHERE b.id = business_id AND b.is_active = true)
  AND public.aamaz_is_business_member(business_id)
);

CREATE POLICY business_settings_update_manager
ON public.business_settings FOR UPDATE TO authenticated
USING (public.aamaz_can_manage_business_settings(business_id))
WITH CHECK (public.aamaz_can_manage_business_settings(business_id));

REVOKE ALL ON public.business_settings FROM anon;
REVOKE ALL ON public.business_settings FROM authenticated;
GRANT SELECT, UPDATE ON public.business_settings TO authenticated;

-- Existing businesses get exactly one settings record. Future business creation
-- must provision its settings row via a trusted server/database workflow.
INSERT INTO public.business_settings (business_id)
SELECT b.id FROM public.businesses AS b
ON CONFLICT (business_id) DO NOTHING;

COMMENT ON TABLE public.business_settings IS
'Business-scoped accounting and contact defaults. Owner/admin may update; active members may read.';
COMMIT;
