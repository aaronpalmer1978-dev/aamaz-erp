
-- ============================================================
-- AAMAZ ERP
-- Milestone 1.3 - Initial Database Foundation
-- Migration: 202611060001_initial_foundation.sql
-- Development environment only
-- ============================================================

BEGIN;

-- ============================================================
-- 1. BUSINESSES
-- ============================================================

CREATE TABLE public.businesses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    legal_name TEXT NOT NULL
        CHECK (length(btrim(legal_name)) > 0),

    trading_name TEXT,

    currency_code TEXT NOT NULL DEFAULT 'AUD'
        CHECK (currency_code ~ '^[A-Z]{3}$'),

    country_code TEXT NOT NULL DEFAULT 'AU'
        CHECK (country_code ~ '^[A-Z]{2}$'),

    timezone TEXT NOT NULL DEFAULT 'Australia/Perth',

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================
-- 2. BUSINESS MEMBERSHIPS
-- ============================================================

CREATE TABLE public.business_memberships (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    business_id UUID NOT NULL
        REFERENCES public.businesses(id)
        ON DELETE RESTRICT,

    user_id UUID NOT NULL
        REFERENCES auth.users(id)
        ON DELETE CASCADE,

    role TEXT NOT NULL
        CHECK (
            role IN (
                'owner',
                'admin',
                'staff',
                'accountant'
            )
        ),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT unique_business_user
        UNIQUE (business_id, user_id)
);

CREATE INDEX idx_memberships_user_active
ON public.business_memberships (user_id, business_id)
WHERE is_active = TRUE;

-- ============================================================
-- 3. AUTOMATIC UPDATED TIMESTAMPS
-- ============================================================

CREATE FUNCTION public.aamaz_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_businesses_updated
BEFORE UPDATE ON public.businesses
FOR EACH ROW
EXECUTE FUNCTION public.aamaz_set_updated_at();

CREATE TRIGGER trg_memberships_updated
BEFORE UPDATE ON public.business_memberships
FOR EACH ROW
EXECUTE FUNCTION public.aamaz_set_updated_at();

-- ============================================================
-- 4. SECURE MEMBERSHIP LOOKUP
-- ============================================================

-- SECURITY DEFINER avoids recursive RLS evaluation.
-- The function only returns whether the current
-- authenticated user has an active membership.

CREATE FUNCTION public.aamaz_is_business_member(
    p_business_id UUID
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.business_memberships AS m
        WHERE m.business_id = p_business_id
          AND m.user_id = (SELECT auth.uid())
          AND m.is_active = TRUE
    );
$$;

REVOKE ALL ON FUNCTION
    public.aamaz_is_business_member(UUID)
FROM PUBLIC;

GRANT EXECUTE ON FUNCTION
    public.aamaz_is_business_member(UUID)
TO authenticated;

-- ============================================================
-- 5. ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE public.businesses
ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.business_memberships
ENABLE ROW LEVEL SECURITY;

-- Users can see businesses they actively belong to.

CREATE POLICY businesses_select_member
ON public.businesses
FOR SELECT
TO authenticated
USING (
    public.aamaz_is_business_member(id)
);

-- Users can see their own active memberships.

CREATE POLICY memberships_select_self
ON public.business_memberships
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
    AND is_active = TRUE
);

-- ============================================================
-- 6. TABLE PRIVILEGES
-- ============================================================

REVOKE ALL ON public.businesses FROM anon;
REVOKE ALL ON public.business_memberships FROM anon;

GRANT SELECT ON public.businesses TO authenticated;
GRANT SELECT ON public.business_memberships TO authenticated;

REVOKE INSERT, UPDATE, DELETE
ON public.businesses FROM authenticated;

REVOKE INSERT, UPDATE, DELETE
ON public.business_memberships FROM authenticated;

-- No client-side write policies are provided.
-- Business creation, invitations, and role changes
-- will require trusted backend workflows.

-- ============================================================
-- 7. DOCUMENTATION
-- ============================================================

COMMENT ON TABLE public.businesses IS
'AAMAZ ERP businesses with membership-scoped access.';

COMMENT ON TABLE public.business_memberships IS
'Authenticated user memberships and business roles.';

COMMIT;
