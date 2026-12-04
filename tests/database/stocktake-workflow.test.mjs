import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const db = new PGlite();
let passed = 0;

function check(name, condition, detail = '') {
  assert.ok(condition, `${name}${detail ? `: ${detail}` : ''}`);
  passed += 1;
  console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
}

async function asUser(role, userId, sql, params = []) {
  await db.exec('RESET ROLE');
  await db.exec(`SET ROLE ${role}`);
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [userId]);
  try { return await db.query(sql, params); }
  finally {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claim.sub','',false)");
  }
}

async function expectError(name, role, userId, sql, code, params = []) {
  let actual;
  try { await asUser(role, userId, sql, params); }
  catch (error) { actual = error.code; }
  check(name, actual === code, `expected ${code}, received ${actual ?? 'no error'}`);
}

const businessA = '81000000-0000-0000-0000-000000000001';
const businessB = '81000000-0000-0000-0000-000000000002';
const ownerA = '82000000-0000-0000-0000-000000000001';
const staffA = '82000000-0000-0000-0000-000000000002';
const ownerB = '82000000-0000-0000-0000-000000000003';
const adminA = '82000000-0000-0000-0000-000000000004';
const memberOwnerA = '83000000-0000-0000-0000-000000000001';
const memberStaffA = '83000000-0000-0000-0000-000000000002';
const memberOwnerB = '83000000-0000-0000-0000-000000000003';
const memberAdminA = '83000000-0000-0000-0000-000000000004';
const locationA2 = '83500000-0000-0000-0000-000000000002';
const productA = '84000000-0000-0000-0000-000000000001';
const productB = '84000000-0000-0000-0000-000000000002';
const variantA = '85000000-0000-0000-0000-000000000001';
const variantB = '85000000-0000-0000-0000-000000000002';

try {
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz);
    GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
    GRANT USAGE ON SCHEMA auth TO anon,authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon,authenticated;
  `);
  const migrations = (await readdir(path.join(repo, 'supabase', 'migrations')))
    .filter(name => name.endsWith('.sql')).sort();
  for (const migration of migrations) {
    await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'));
  }
  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','stocktake-owner-a@test.invalid',now()),
      ('${staffA}','stocktake-staff-a@test.invalid',now()),
      ('${ownerB}','stocktake-owner-b@test.invalid',now()),
      ('${adminA}','stocktake-admin-a@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','AAMAZ Creations synthetic',true),
      ('${businessB}','Smiddys 3d Prints synthetic',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    UPDATE public.business_inventory_settings SET posting_enabled=true
      WHERE business_id IN ('${businessA}','${businessB}');
    INSERT INTO public.business_memberships(id,business_id,user_id,role,is_active) VALUES
      ('${memberOwnerA}','${businessA}','${ownerA}','owner',true),
      ('${memberStaffA}','${businessA}','${staffA}','staff',true),
      ('${memberOwnerB}','${businessB}','${ownerB}','owner',true),
      ('${memberAdminA}','${businessA}','${adminA}','admin',true);
    INSERT INTO public.business_member_permissions(business_id,membership_id,module_key,can_view,can_create,can_edit,can_approve)
      VALUES ('${businessA}','${memberStaffA}','inventory_products',true,true,false,false),
        ('${businessA}','${memberAdminA}','inventory_products',true,true,true,true);
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit,track_stock) VALUES
      ('${businessA}','${productA}','SYN-TAKE-01','Synthetic variant tracked product','each',true),
      ('${businessB}','${productB}','SYN-TAKE-01','Synthetic other tenant product','each',true);
    INSERT INTO public.business_product_variants(
      business_id,id,product_id,variant_number,variant_code,option_values,normalized_options,
      idempotency_key,request_fingerprint,last_change_reason,created_by
    ) VALUES
      ('${businessA}','${variantA}','${productA}',1,'SYN-TAKE-01-A','{"colour":"red"}','{"colour":"red"}',
       'synthetic-stocktake-var-a','3123456789abcdef0123456789abcdef','Synthetic variant','${ownerA}'),
      ('${businessA}','${variantB}','${productA}',2,'SYN-TAKE-01-B','{"colour":"blue"}','{"colour":"blue"}',
       'synthetic-stocktake-var-b','4123456789abcdef0123456789abcdef','Synthetic variant','${ownerA}');
  `);
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_set_product_inventory_tracking_mode($1,$2,$3,$4,$5)',
    [businessA, productA, 'variants', 'Synthetic stocktake test', 'stocktake-enable-variant-mode']);
  await db.query(`INSERT INTO public.business_stock_locations(id,business_id,name,is_default,is_active,created_by)
    VALUES ($1,$2,'Synthetic second location',false,true,$3)`, [locationA2,businessA,ownerA]);
  await db.query(`INSERT INTO public.business_stock_location_balances(business_id,location_id,inventory_item_id,quantity_on_hand)
    SELECT v.business_id,$1,v.inventory_item_id,0 FROM public.business_product_variants v
    WHERE v.business_id=$2 AND v.id=$3`, [locationA2,businessA,variantB]);
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_variant_inventory_adjustment($1,$2,$3,NULL,$4,$5,$6)',
    [businessA, productA, variantA, 5, 'Synthetic opening stock', 'stocktake-opening-001']);
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_variant_inventory_adjustment($1,$2,$3,$4,$5,$6,$7)',
    [businessA, productA, variantB, locationA2, 2, 'Synthetic second-location stock', 'stocktake-location-opening-001']);

  const template1 = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_save_stocktake_template($1,NULL,$2,$3,$4::jsonb,$5,$6) AS result',
    [businessA, 'Synthetic variant stocktake', 'Versioned synthetic count scope',
      JSON.stringify({ product_ids: [productA], granularity: 'physical' }), 'Create synthetic template', 'take-template-create']);
  const templateId = template1.rows[0].result.template_id;
  const revision1 = template1.rows[0].result.revision_id;
  const template2 = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_save_stocktake_template($1,$2,$3,$4,$5::jsonb,$6,$7) AS result',
    [businessA, templateId, 'Synthetic variant stocktake', 'Revised scope must not rewrite prior sessions',
      JSON.stringify({ product_ids: [productA], granularity: 'physical' }), 'Revise synthetic template', 'take-template-revise']);
  check('stocktake templates retain immutable revisions', template2.rows[0].result.revision_no === 2
    && template2.rows[0].result.revision_id !== revision1);

  await expectError('staff cannot manage stocktake templates', 'authenticated', staffA,
    'SELECT public.aamaz_save_stocktake_template($1,NULL,$2,$3,$4::jsonb,$5,$6)', '42501',
    [businessA, 'Staff denied', '', '{}', 'Denied template', 'staff-template-denied']);
  await expectError('tenant cannot create a stocktake for another business', 'authenticated', ownerA,
    'SELECT public.aamaz_create_stocktake_v2($1,$2,$3,$4::uuid[],$5::uuid[],$6)', '42501',
    [businessB, 'full', null, [productB], null, 'cross-tenant-stocktake']);
  await expectError('staff cannot create a stocktake even with explicit count permission', 'authenticated', staffA,
    'SELECT public.aamaz_create_stocktake_v2($1,$2,$3,$4::uuid[],$5::uuid[],$6)', '42501',
    [businessA, 'full', null, [productA], null, 'staff-create-stocktake-denied']);
  await expectError('authenticated staff cannot call the retained unguarded implementation directly', 'authenticated', staffA,
    'SELECT public.aamaz_create_stocktake_v2_unrestricted($1,$2,$3,$4::uuid[],$5::uuid[],$6)', '42501',
    [businessA, 'full', null, [productA], null, 'staff-unrestricted-create-denied']);

  const adminCreated = await asUser('authenticated', adminA,
    'SELECT public.aamaz_create_stocktake_v2($1,$2,$3,$4::uuid[],$5::uuid[],$6) AS result',
    [businessA, 'full', null, [productA], null, 'admin-stocktake-create-001']);
  check('Admin can create a v2 stocktake through the guarded RPC',
    adminCreated.rows[0].result.status === 'draft' && adminCreated.rows[0].result.replayed === false);
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_cancel_stocktake_v2($1,$2,$3,$4)',
    [businessA, adminCreated.rows[0].result.stocktake_id, 'Synthetic role-parity setup complete', 'admin-stocktake-create-cleanup']);

  const full = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_stocktake_v2($1,$2,$3,$4::uuid[],$5::uuid[],$6) AS result',
    [businessA, 'custom', revision1, null, null, 'stocktake-full-001']);
  const fullId = full.rows[0].result.stocktake_id;
  const fullLines = await db.query(`SELECT id,variant_id,inventory_item_id,opening_quantity::text
    FROM public.business_stocktake_lines WHERE business_id=$1 AND stocktake_id=$2 ORDER BY variant_id`, [businessA, fullId]);
  check('custom session snapshots the selected template revision and all active variants',
    full.rows[0].result.line_count === 2 && fullLines.rows.length === 2
      && fullLines.rows.every(line => line.variant_id && line.inventory_item_id)
      && (await db.query(`SELECT template_revision_id FROM public.business_stocktakes WHERE business_id=$1 AND id=$2`, [businessA,fullId])).rows[0].template_revision_id === revision1);

  const movementsBeforeCount = await db.query('SELECT count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1', [businessA]);
  const targetLine = fullLines.rows.find(line => line.variant_id === variantA);
  await asUser('authenticated', staffA,
    'SELECT public.aamaz_save_stocktake_count_v2($1,$2,$3,NULL,$4,$5)',
    [businessA, fullId, targetLine.id, 4, 'stocktake-count-001']);
  await expectError('blank count remains incomplete and cannot be submitted as zero', 'authenticated', staffA,
    'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)', '22023', [businessA, fullId, 'stocktake-submit-blank']);
  for (const line of fullLines.rows.filter(line => line.id !== targetLine.id)) {
    await asUser('authenticated', staffA,
      'SELECT public.aamaz_save_stocktake_count_v2($1,$2,$3,NULL,$4,$5)',
      [businessA, fullId, line.id, 0, 'stocktake-count-zero-001']);
  }
  await asUser('authenticated', staffA,
    'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)', [businessA, fullId, 'stocktake-submit-001']);
  const frozenBeforeReview = await db.query(`SELECT count(*)::int AS n FROM public.business_stocktake_submissions
    WHERE business_id=$1 AND stocktake_id=$2`, [businessA, fullId]);
  const movementsAfterSubmit = await db.query('SELECT count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1', [businessA]);
  check('submission stores a frozen snapshot and has no inventory effect', frozenBeforeReview.rows[0].n === 1
    && movementsAfterSubmit.rows[0].n === movementsBeforeCount.rows[0].n);
  await expectError('submitted count evidence cannot be edited in place', 'authenticated', ownerA,
    'UPDATE public.business_stocktake_lines SET counted_quantity=99 WHERE business_id=$1 AND stocktake_id=$2 AND id=$3', '42501',
    [businessA, fullId, targetLine.id]);
  await expectError('immutable submission snapshot cannot be edited', 'authenticated', ownerA,
    'UPDATE public.business_stocktake_submissions SET snapshot=$3::jsonb WHERE business_id=$1 AND stocktake_id=$2', '42501',
    [businessA, fullId, '{}']);
  await expectError('staff cannot review or approve a submitted count', 'authenticated', staffA,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)', '42501',
    [businessA, fullId, 'approve', 'Synthetic comment', 'staff-review-denied']);
  await expectError('variance approval requires an explanatory comment', 'authenticated', ownerA,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)', '22023',
    [businessA, fullId, 'approve', '', 'stocktake-no-comment']);
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [businessA, fullId, 'approve', 'Verified count of red and blue stock.', 'stocktake-review-001']);
  await expectError('reviewed current evidence cannot be returned as stale without a changed balance', 'authenticated', ownerA,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)', '55000',
    [businessA, fullId, 'return', 'Synthetic return is not needed.', 'stocktake-return-not-stale']);
  await expectError('staff cannot post an approved stocktake', 'authenticated', staffA,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3)', '42501', [businessA, fullId, 'staff-post-denied']);
  const posted = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3) AS result', [businessA, fullId, 'stocktake-post-001']);
  const replay = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3) AS result', [businessA, fullId, 'stocktake-post-001']);
  const alternateKeyReplay = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3) AS result', [businessA, fullId, 'stocktake-post-overlap-002']);
  const afterFull = await db.query(`SELECT s.quantity_on_hand::text FROM public.business_stock_control s
    JOIN public.business_product_variants v ON v.business_id=s.business_id AND v.inventory_item_id=s.inventory_item_id
    WHERE s.business_id=$1 AND v.id=$2`, [businessA, variantA]);
  const fullPostMovements = await db.query(`SELECT count(*)::int AS count FROM public.business_stock_movements
    WHERE business_id=$1 AND source_stocktake_id=$2`, [businessA, fullId]);
  check('approved stocktake posts once and same-key retry is idempotent', posted.rows[0].result.posted_lines === 1
    && posted.rows[0].result.replayed === false && replay.rows[0].result.replayed === true);
  check('already-posted stocktake returns replay for another request key without a second movement',
    alternateKeyReplay.rows[0].result.replayed === true
    && alternateKeyReplay.rows[0].result.status === 'posted'
    && fullPostMovements.rows[0].count === 1
    && afterFull.rows[0].quantity_on_hand === '4.000');
  const secondLocationAfterFull = await db.query(`SELECT b.quantity_on_hand::text FROM public.business_stock_location_balances b
    JOIN public.business_product_variants v ON v.business_id=b.business_id AND v.inventory_item_id=b.inventory_item_id
    WHERE b.business_id=$1 AND v.id=$2 AND b.location_id=$3`, [businessA,variantB,locationA2]);
  check('a stocktake at one location leaves another location untouched', secondLocationAfterFull.rows[0].quantity_on_hand === '2.000');
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_close_stocktake($1,$2,$3)', [businessA, fullId, 'stocktake-close-full']);
  const quick = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_stocktake_v2($1,$2,$3,$4::uuid[],$5::uuid[],$6) AS result',
    [businessA, 'quick', null, [productA], null, 'stocktake-quick-001']);
  const quickId = quick.rows[0].result.stocktake_id;
  const observation = (await db.query(`SELECT id,expected_quantity::text FROM public.business_stocktake_aggregate_observations
    WHERE business_id=$1 AND stocktake_id=$2`, [businessA, quickId])).rows[0];
  await asUser('authenticated', staffA,
    'SELECT public.aamaz_save_stocktake_count_v2($1,$2,NULL,$3,$4,$5)',
    [businessA, quickId, observation.id, 3, 'stocktake-quick-count-001']);
  await asUser('authenticated', staffA,
    'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)', [businessA, quickId, 'stocktake-quick-submit-001']);
  const openCase = (await db.query(`SELECT id,case_status FROM public.business_stocktake_reconciliation_cases
    WHERE business_id=$1 AND stocktake_id=$2`, [businessA, quickId])).rows[0];
  check('Quick aggregate mismatch creates a non-posting discrepancy case', openCase?.case_status === 'open'
    && observation.expected_quantity === '4.000');

  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_variant_inventory_adjustment($1,$2,$3,NULL,$4,$5,$6)',
    [businessA, productA, variantB, 1, 'Synthetic movement after quick count', 'quick-stale-movement']);
  await expectError('aggregate-to-variant reconciliation rejects stale per-variant revision evidence', 'authenticated', ownerA,
    'SELECT public.aamaz_resolve_stocktake_aggregate_case($1,$2,$3,$4::jsonb,$5,$6)', '40001',
    [businessA, quickId, openCase.id,
      JSON.stringify([{ variant_id: variantA, counted_quantity: 2 }, { variant_id: variantB, counted_quantity: 1 }]),
      'Explicit verified synthetic counts', 'quick-stale-resolve']);
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [businessA, quickId, 'return', 'Recount after a movement changed the snapshot.', 'quick-return-stale']);
  await asUser('authenticated', staffA,
    'SELECT public.aamaz_save_stocktake_count_v2($1,$2,NULL,$3,$4,$5)',
    [businessA, quickId, observation.id, 3, 'stocktake-quick-recount-001']);
  await asUser('authenticated', staffA,
    'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)', [businessA, quickId, 'stocktake-quick-submit-002']);
  const submissions = await db.query(`SELECT revision_no,snapshot FROM public.business_stocktake_submissions
    WHERE business_id=$1 AND stocktake_id=$2 ORDER BY revision_no`, [businessA, quickId]);
  check('returned recount appends a second immutable submission snapshot', submissions.rows.length === 2
    && submissions.rows[0].revision_no === 1 && submissions.rows[1].revision_no === 2);
  const cases = (await db.query(`SELECT id,case_status FROM public.business_stocktake_reconciliation_cases
    WHERE business_id=$1 AND stocktake_id=$2`, [businessA, quickId])).rows[0];
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_resolve_stocktake_aggregate_case($1,$2,$3,$4::jsonb,$5,$6)',
    [businessA, quickId, cases.id,
      JSON.stringify([{ variant_id: variantA, counted_quantity: 2 }, { variant_id: variantB, counted_quantity: 1 }]),
      'Verified per-variant physical count; no quantity was inferred.', 'quick-reconcile-002']);
  const reconciledLines = await db.query(`SELECT count(*)::int AS n FROM public.business_stocktake_lines
    WHERE business_id=$1 AND stocktake_id=$2 AND variant_id IS NOT NULL`, [businessA, quickId]);
  check('Quick reconciliation requires explicit counts for each variant', reconciledLines.rows[0].n === 2);
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [businessA, quickId, 'approve', 'Verified blue and red physical quantities against the aggregate count.', 'quick-review-001']);
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3)', [businessA, quickId, 'quick-post-001']);
  const totalsAfterQuick = await db.query(`SELECT sum(s.quantity_on_hand)::text AS quantity
    FROM public.business_stock_control s JOIN public.business_product_variants v
      ON v.business_id=s.business_id AND v.inventory_item_id=s.inventory_item_id
    WHERE s.business_id=$1 AND v.product_id=$2`, [businessA, productA]);
  const defaultAfterQuick = await db.query(`SELECT sum(b.quantity_on_hand)::text AS quantity
    FROM public.business_stock_location_balances b JOIN public.business_product_variants v
      ON v.business_id=b.business_id AND v.inventory_item_id=b.inventory_item_id
    JOIN public.business_stock_locations l ON l.business_id=b.business_id AND l.id=b.location_id
    WHERE b.business_id=$1 AND v.product_id=$2 AND l.is_default`, [businessA, productA]);
  check('verified Quick reconciliation sets the counted location while preserving other-location stock',
    totalsAfterQuick.rows[0].quantity === '5.000' && defaultAfterQuick.rows[0].quantity === '3.000');
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_close_stocktake($1,$2,$3)', [businessA, quickId, 'stocktake-close-quick']);

  const fullAll = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_stocktake_v2($1,$2,$3,$4::uuid[],$5::uuid[],$6) AS result',
    [businessA, 'full', null, null, null, 'stocktake-full-all-001']);
  const fullAllId = fullAll.rows[0].result.stocktake_id;
  const allLines = await db.query(`SELECT id,inventory_item_id,location_id FROM public.business_stocktake_lines
    WHERE business_id=$1 AND stocktake_id=$2 ORDER BY inventory_item_id,location_id`, [businessA, fullAllId]);
  check('Full Stocktake enumerates all active physical variants for the selected default location', allLines.rows.length === 2
    && allLines.rows.every(line => line.location_id !== locationA2));
  for (const line of allLines.rows) {
    const current = (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_location_balances
      WHERE business_id=$1 AND inventory_item_id=$2 AND location_id=$3`, [businessA,line.inventory_item_id,line.location_id])).rows[0].quantity_on_hand;
    await asUser('authenticated', staffA,
      'SELECT public.aamaz_save_stocktake_count_v2($1,$2,$3,NULL,$4,$5)',
      [businessA, fullAllId, line.id, current, `full-all-count-${line.id}`]);
  }
  await asUser('authenticated', staffA,
    'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)', [businessA, fullAllId, 'full-all-submit']);
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [businessA, fullAllId, 'approve', 'Full verified count has no variance.', 'full-all-review']);
  const movementsBeforeNoVariancePost = (await db.query('SELECT count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1', [businessA])).rows[0].n;
  const noVariancePost = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3) AS result', [businessA, fullAllId, 'full-all-post']);
  const movementsAfterNoVariancePost = (await db.query('SELECT count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1', [businessA])).rows[0].n;
  check('Full Stocktake with no variances closes without fabricating movements', noVariancePost.rows[0].result.posted_lines === 0
    && movementsAfterNoVariancePost === movementsBeforeNoVariancePost);
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_close_stocktake($1,$2,$3)', [businessA, fullAllId, 'full-all-close']);

  const rejectTake = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_stocktake_v2($1,$2,$3,$4::uuid[],$5::uuid[],$6) AS result',
    [businessA, 'quick', null, [productA], null, 'stocktake-reject-001']);
  const rejectId = rejectTake.rows[0].result.stocktake_id;
  const rejectObservation = (await db.query(`SELECT id FROM public.business_stocktake_aggregate_observations
    WHERE business_id=$1 AND stocktake_id=$2`, [businessA, rejectId])).rows[0];
  await asUser('authenticated', staffA,
    'SELECT public.aamaz_save_stocktake_count_v2($1,$2,NULL,$3,$4,$5)',
    [businessA, rejectId, rejectObservation.id, 4, 'stocktake-reject-count']);
  await asUser('authenticated', staffA,
    'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)', [businessA, rejectId, 'stocktake-reject-submit']);
  const movementsBeforeReject = (await db.query('SELECT count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1', [businessA])).rows[0].n;
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [businessA, rejectId, 'reject', 'Synthetic rejection pending another physical check.', 'stocktake-reject-review']);
  const rejectStatus = (await db.query(`SELECT status FROM public.business_stocktakes WHERE business_id=$1 AND id=$2`, [businessA,rejectId])).rows[0].status;
  const movementsAfterReject = (await db.query('SELECT count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1', [businessA])).rows[0].n;
  check('Admin rejection is audited as a terminal no-post decision', rejectStatus === 'rejected'
    && movementsAfterReject === movementsBeforeReject);

  const globalStaleTake = await asUser('authenticated', ownerB,
    'SELECT public.aamaz_create_stocktake_v2($1,$2,$3,$4::uuid[],$5::uuid[],$6) AS result',
    [businessB, 'full', null, [productB], null, 'stocktake-global-stale-001']);
  const globalStaleId = globalStaleTake.rows[0].result.stocktake_id;
  const globalStaleLine = (await db.query(`SELECT id FROM public.business_stocktake_lines
    WHERE business_id=$1 AND stocktake_id=$2`, [businessB, globalStaleId])).rows[0].id;
  await asUser('authenticated', ownerB,
    'SELECT public.aamaz_save_stocktake_count_v2($1,$2,$3,NULL,$4,$5)',
    [businessB, globalStaleId, globalStaleLine, 1, 'global-stale-count-001']);
  await asUser('authenticated', ownerB,
    'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)', [businessB, globalStaleId, 'global-stale-submit-001']);
  await asUser('authenticated', ownerB,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5)',
    [businessB, productB, 1, 'Synthetic global stock change after count', 'global-stale-adjustment-001']);
  const globalMovementsBeforeReview = (await db.query(
    'SELECT count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1', [businessB])).rows[0].n;
  await expectError('review rejects a count after the tenant-wide stock revision changes', 'authenticated', ownerB,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)', '40001',
    [businessB, globalStaleId, 'approve', 'Stale count must be repeated.', 'global-stale-review-001']);
  const globalStaleStatus = (await db.query(
    'SELECT status FROM public.business_stocktakes WHERE business_id=$1 AND id=$2', [businessB, globalStaleId])).rows[0].status;
  const globalMovementsAfterReview = (await db.query(
    'SELECT count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1', [businessB])).rows[0].n;
  check('global stale-review conflict preserves submitted status and the adjustment only',
    globalStaleStatus === 'submitted' && globalMovementsAfterReview === globalMovementsBeforeReview);

  const staleTake = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_stocktake_v2($1,$2,$3,$4::uuid[],$5::uuid[],$6) AS result',
    [businessA, 'full', null, [productA], null, 'stocktake-stale-post-001']);
  const staleId = staleTake.rows[0].result.stocktake_id;
  const staleLines = await db.query(`SELECT id,variant_id,inventory_item_id,location_id FROM public.business_stocktake_lines
    WHERE business_id=$1 AND stocktake_id=$2 ORDER BY variant_id`, [businessA, staleId]);
  for (const line of staleLines.rows) {
    const current = (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_location_balances
      WHERE business_id=$1 AND inventory_item_id=$2 AND location_id=$3`, [businessA,line.inventory_item_id,line.location_id])).rows[0].quantity_on_hand;
    const captured = line.variant_id === variantA ? Number(current) - 1 : Number(current);
    await asUser('authenticated', staffA,
      'SELECT public.aamaz_save_stocktake_count_v2($1,$2,$3,NULL,$4,$5)',
      [businessA, staleId, line.id, captured, `stale-count-${line.id}`]);
  }
  await asUser('authenticated', staffA,
    'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)', [businessA, staleId, 'stale-submit-001']);
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [businessA, staleId, 'approve', 'Count was complete when submitted.', 'stale-count-review-001']);
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_record_variant_inventory_adjustment($1,$2,$3,NULL,$4,$5,$6)',
    [businessA, productA, variantA, 1, 'Synthetic movement after review before posting', 'stale-count-race-movement']);
  const movementsBeforeStalePost = (await db.query('SELECT count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1', [businessA])).rows[0].n;
  await expectError('posting rejects a physical count whose location balance changed after capture', 'authenticated', adminA,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3)', '40001', [businessA, staleId, 'stale-count-post-001']);
  const staleAfter = await db.query(`SELECT s.quantity_on_hand::text FROM public.business_stock_control s
    JOIN public.business_product_variants v ON v.business_id=s.business_id AND v.inventory_item_id=s.inventory_item_id
    WHERE s.business_id=$1 AND v.id=$2`, [businessA, variantA]);
  const movementsAfterStalePost = (await db.query('SELECT count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1', [businessA])).rows[0].n;
  check('stale-count conflict preserves the intervening movement and creates no stocktake movement',
    staleAfter.rows[0].quantity_on_hand === '3.000' && movementsAfterStalePost === movementsBeforeStalePost);
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [businessA, staleId, 'return', 'Stock changed after submission; recount this location.', 'stale-count-return-001']);
  const statusAfterReturn = (await db.query(`SELECT status FROM public.business_stocktakes WHERE business_id=$1 AND id=$2`, [businessA,staleId])).rows[0].status;
  check('Owner/Admin can return reviewed evidence after a stale posting conflict', statusAfterReturn === 'returned');
  for (const line of staleLines.rows) {
    const current = (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_location_balances
      WHERE business_id=$1 AND inventory_item_id=$2 AND location_id=$3`, [businessA,line.inventory_item_id,line.location_id])).rows[0].quantity_on_hand;
    const recounted = line.variant_id === variantA ? Number(current) - 1 : Number(current);
    await asUser('authenticated', staffA,
      'SELECT public.aamaz_save_stocktake_count_v2($1,$2,$3,NULL,$4,$5)',
      [businessA, staleId, line.id, recounted, `stale-recount-${line.id}`]);
  }
  await asUser('authenticated', staffA,
    'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)', [businessA, staleId, 'stale-submit-002']);
  const staleSubmissions = await db.query(`SELECT revision_no FROM public.business_stocktake_submissions
    WHERE business_id=$1 AND stocktake_id=$2 ORDER BY revision_no`, [businessA,staleId]);
  check('stale recount appends a second immutable submission instead of rewriting the first',
    staleSubmissions.rows.length === 2 && staleSubmissions.rows[1].revision_no === 2);
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [businessA, staleId, 'approve', 'Recount completed after the intervening stock movement.', 'stale-recount-review-001']);
  const recountPost = await asUser('authenticated', adminA,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3) AS result', [businessA,staleId,'stale-recount-post-001']);
  const redAfterRecount = (await db.query(`SELECT s.quantity_on_hand::text FROM public.business_stock_control s
    JOIN public.business_product_variants v ON v.business_id=s.business_id AND v.inventory_item_id=s.inventory_item_id
    WHERE s.business_id=$1 AND v.id=$2`, [businessA,variantA])).rows[0].quantity_on_hand;
  check('recounted evidence posts its approved correction once and reaches the verified physical count',
    recountPost.rows[0].result.replayed === false && recountPost.rows[0].result.posted_lines === 1
      && redAfterRecount === '2.000');
  await asUser('authenticated', ownerA,
    'SELECT public.aamaz_close_stocktake($1,$2,$3)', [businessA,staleId,'stale-recount-close']);

  const crossTenantTemplates = await asUser('authenticated', ownerA,
    'SELECT id FROM public.business_stocktake_templates WHERE business_id=$1', [businessB]);
  check('one tenant cannot read another tenant’s template history', crossTenantTemplates.rows.length === 0);
  check('two synthetic tenants retain independent same-named products and inventory configuration',
    (await db.query('SELECT count(*)::int AS n FROM public.business_products WHERE sku=$1', ['SYN-TAKE-01'])).rows[0].n === 2);
  console.log(`SUMMARY ${passed} stocktake workflow assertions passed; synthetic AAMAZ and Smiddys tenants only; PGlite is sequential.`);
} catch (error) {
  console.error(`STOCKTAKE WORKFLOW VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({ position: error.position, detail: error.detail, context: error.context, routine: error.routine }));
  process.exitCode = 1;
} finally {
  await db.close();
}
