\set ON_ERROR_STOP on
\pset pager off

-- This file is run only on marketnexa_package_a_upgrade in the dedicated
-- local synthetic PostgreSQL container. The caller enables posting for these
-- synthetic test tenants only; no live business records are used.

INSERT INTO public.business_member_permissions(
  business_id,membership_id,module_key,can_view,can_create,can_edit,can_delete,can_approve
) VALUES
 ('90000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000002','inventory_products',true,true,false,false,false),
 ('90000000-0000-4000-8000-000000000001','92000000-0000-4000-8000-000000000004','inventory_products',true,true,true,false,true)
ON CONFLICT(membership_id,module_key) DO UPDATE SET
 can_view=EXCLUDED.can_view,can_create=EXCLUDED.can_create,can_edit=EXCLUDED.can_edit,
 can_delete=EXCLUDED.can_delete,can_approve=EXCLUDED.can_approve;

DO $$ BEGIN
  UPDATE public.business_inventory_settings SET posting_enabled=true
    WHERE business_id='90000000-0000-4000-8000-000000000001';
  IF NOT FOUND THEN RAISE EXCEPTION 'synthetic inventory settings missing'; END IF;
END $$;

-- Confirm authenticated Owner A cannot see Tenant B's locations or stocktakes.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',false);
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.business_stock_locations WHERE business_id='90000000-0000-4000-8000-000000000002')
    OR EXISTS (SELECT 1 FROM public.business_stocktakes WHERE business_id='90000000-0000-4000-8000-000000000002') THEN
    RAISE EXCEPTION 'tenant isolation failed for Owner A';
  END IF;
END $$;
RESET ROLE;
\echo PASS tenant RLS hides Business B rows from Business A Owner

-- Staff cannot create via direct SQL/RPC, even when holding count/submit grant.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000002',false);
DO $$ BEGIN
  BEGIN
    PERFORM public.aamaz_create_stocktake_v2(
      '90000000-0000-4000-8000-000000000001','full',NULL,
      ARRAY['93000000-0000-4000-8000-000000000001']::uuid[],NULL,'pkg-a-staff-create-denied'
    );
    RAISE EXCEPTION 'expected Staff create denial';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
END $$;
RESET ROLE;
\echo PASS Staff direct RPC create denied

-- Owner A cannot start a stocktake at Business B's location.
SELECT set_config('marketnexa_test.location_b', (
 SELECT id::text FROM public.business_stock_locations
 WHERE business_id='90000000-0000-4000-8000-000000000002' AND is_default
), false);
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',false);
DO $$ DECLARE v_location uuid:=current_setting('marketnexa_test.location_b')::uuid; BEGIN
  BEGIN
    PERFORM public.aamaz_create_stocktake_v2(
      '90000000-0000-4000-8000-000000000001','full',NULL,
      ARRAY['93000000-0000-4000-8000-000000000001']::uuid[],ARRAY[v_location],'pkg-a-cross-location-denied'
    );
    RAISE EXCEPTION 'expected cross-tenant location rejection';
  EXCEPTION WHEN SQLSTATE '23503' THEN NULL;
  END;
END $$;
RESET ROLE;
\echo PASS cross-tenant location rejected by database

-- Admin creates; same request/key replays without creating another header.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000004',false);
SELECT id AS location_a FROM public.business_stock_locations
 WHERE business_id='90000000-0000-4000-8000-000000000001' AND is_default \gset
SELECT (public.aamaz_create_stocktake_v2(
  '90000000-0000-4000-8000-000000000001','full',NULL,
  ARRAY['93000000-0000-4000-8000-000000000001']::uuid[],ARRAY[:'location_a']::uuid[],'pkg-a-stocktake-create-001'
)->>'stocktake_id') AS take_id \gset
SELECT (public.aamaz_create_stocktake_v2(
  '90000000-0000-4000-8000-000000000001','full',NULL,
  ARRAY['93000000-0000-4000-8000-000000000001']::uuid[],ARRAY[:'location_a']::uuid[],'pkg-a-stocktake-create-001'
)->>'replayed') AS create_replayed \gset
SELECT id AS line_id FROM public.business_stocktake_lines
 WHERE business_id='90000000-0000-4000-8000-000000000001' AND stocktake_id=:'take_id' \gset
SELECT set_config('marketnexa_test.take_id', :'take_id', false);
SELECT set_config('marketnexa_test.line_id', :'line_id', false);
SELECT set_config('marketnexa_test.create_replayed', :'create_replayed', false);
DO $$ BEGIN
  IF current_setting('marketnexa_test.create_replayed')::boolean IS DISTINCT FROM true THEN RAISE EXCEPTION 'create retry was not replayed'; END IF;
END $$;
RESET ROLE;
\echo PASS Admin create and duplicate create idempotency

-- Staff counts/submits, while replayed and changed-payload idempotency are checked.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000002',false);
SELECT public.aamaz_save_stocktake_count_v2(
 '90000000-0000-4000-8000-000000000001',:'take_id',:'line_id',NULL,4,'pkg-a-count-001'
);
SELECT (public.aamaz_save_stocktake_count_v2(
 '90000000-0000-4000-8000-000000000001',:'take_id',:'line_id',NULL,4,'pkg-a-count-001'
)->>'replayed') AS count_replayed \gset
SELECT set_config('marketnexa_test.count_replayed', :'count_replayed', false);
DO $$ BEGIN
  IF current_setting('marketnexa_test.count_replayed')::boolean IS DISTINCT FROM true THEN RAISE EXCEPTION 'count retry was not replayed'; END IF;
  BEGIN
    PERFORM public.aamaz_save_stocktake_count_v2(
      '90000000-0000-4000-8000-000000000001',current_setting('marketnexa_test.take_id')::uuid,
      current_setting('marketnexa_test.line_id')::uuid,NULL,3,'pkg-a-count-001'
    );
    RAISE EXCEPTION 'expected changed count payload rejection';
  EXCEPTION WHEN SQLSTATE '22023' THEN NULL;
  END;
END $$;
SELECT public.aamaz_submit_stocktake_v2('90000000-0000-4000-8000-000000000001',:'take_id','pkg-a-submit-001');
DO $$ BEGIN
  BEGIN
    PERFORM public.aamaz_review_stocktake_v2(
      '90000000-0000-4000-8000-000000000001',current_setting('marketnexa_test.take_id')::uuid,
      'approve','Unauthorized Staff review',NULL,'pkg-a-staff-review-denied'
    );
    RAISE EXCEPTION 'expected Staff review denial';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
  BEGIN
    PERFORM public.aamaz_post_stocktake_v2(
      '90000000-0000-4000-8000-000000000001',current_setting('marketnexa_test.take_id')::uuid,'pkg-a-staff-post-denied'
    );
    RAISE EXCEPTION 'expected Staff post denial';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL;
  END;
END $$;
RESET ROLE;
\echo PASS authorized Staff count/submit; Staff review/post denied; idempotency conflict rejected

-- An operational adjustment after submission makes the count stale. Approval
-- must fail atomically; Owner returns it for recount, then Admin reviews.
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',false);
SELECT public.aamaz_record_inventory_adjustment(
 '90000000-0000-4000-8000-000000000001','93000000-0000-4000-8000-000000000001',1,
 'Synthetic stale-count test adjustment','pkg-a-adjustment-before-review'
);
DO $$ BEGIN
  BEGIN
    PERFORM public.aamaz_review_stocktake_v2(
      '90000000-0000-4000-8000-000000000001',current_setting('marketnexa_test.take_id')::uuid,
      'approve','Synthetic initial review',NULL,'pkg-a-stale-review-denied'
    );
    RAISE EXCEPTION 'expected stale-review conflict';
  EXCEPTION WHEN SQLSTATE '40001' THEN NULL;
  END;
  IF (SELECT status FROM public.business_stocktakes WHERE id=current_setting('marketnexa_test.take_id')::uuid) <> 'submitted' THEN
    RAISE EXCEPTION 'stale review changed stocktake status';
  END IF;
END $$;
SELECT public.aamaz_review_stocktake_v2(
 '90000000-0000-4000-8000-000000000001',:'take_id','return','Synthetic recount after stale conflict',NULL,'pkg-a-return-recount-001'
);
RESET ROLE;
\echo PASS stale conflict is rejected without transitioning the stocktake

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000002',false);
SELECT public.aamaz_save_stocktake_count_v2(
 '90000000-0000-4000-8000-000000000001',:'take_id',:'line_id',NULL,5,'pkg-a-count-002'
);
SELECT public.aamaz_submit_stocktake_v2('90000000-0000-4000-8000-000000000001',:'take_id','pkg-a-submit-002');
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',false);
SELECT public.aamaz_review_stocktake_v2(
 '90000000-0000-4000-8000-000000000001',:'take_id','approve','Synthetic recount reviewed',NULL,'pkg-a-approve-001'
);
RESET ROLE;
\echo PASS Owner reviewed the recounted submission

-- Leave stocktake approved for the separate real multi-session post/retry test.
SELECT :'take_id' AS approved_stocktake_id;
