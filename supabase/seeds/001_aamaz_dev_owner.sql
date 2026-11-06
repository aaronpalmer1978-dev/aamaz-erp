
-- AAMAZ ERP - Development Business Onboarding
-- Run once in the aamaz-erp-dev project.
-- Do not use for other customer businesses.

BEGIN;

DO $$
DECLARE
    v_user_id UUID;
    v_business_id UUID;
BEGIN
    -- Identify the ERP owner by their Auth email.
    SELECT id INTO STRICT v_user_id
    FROM auth.users
    WHERE lower(email) = 'aamaz.creations@gmail.com';

    -- Prevent duplicate AAMAZ development businesses.
    IF EXISTS (
        SELECT 1
        FROM public.businesses
        WHERE legal_name = 'AAMAZ Creations'
    ) THEN
        RAISE EXCEPTION
            'AAMAZ Creations already exists. Review before rerunning.';
    END IF;

    -- Create the business.
    INSERT INTO public.businesses (
        legal_name,
        trading_name,
        currency_code,
        country_code,
        timezone
    )
    VALUES (
        'AAMAZ Creations',
        'AAMAZ Creations',
        'AUD',
        'AU',
        'Australia/Perth'
    )
    RETURNING id INTO v_business_id;

    -- Assign the first business owner.
    INSERT INTO public.business_memberships (
        business_id,
        user_id,
        role,
        is_active
    )
    VALUES (
        v_business_id,
        v_user_id,
        'owner',
        TRUE
    );
END;
$$;

COMMIT;
