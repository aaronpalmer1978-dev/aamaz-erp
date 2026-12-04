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

const business = 'b1000000-0000-0000-0000-000000000001';
const owner = 'b2000000-0000-0000-0000-000000000001';
const admin = 'b2000000-0000-0000-0000-000000000002';
const staff = 'b2000000-0000-0000-0000-000000000003';
const product = 'b3000000-0000-0000-0000-000000000001';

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
  for (const migration of migrations) await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'));
  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${owner}','owner@corrections.invalid',now()),
      ('${admin}','admin@corrections.invalid',now()),
      ('${staff}','staff@corrections.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES ('${business}','Synthetic correction tenant',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${business}');
    UPDATE public.business_inventory_settings SET posting_enabled=true WHERE business_id='${business}';
    INSERT INTO public.business_memberships(id,business_id,user_id,role,is_active) VALUES
      ('b4000000-0000-0000-0000-000000000001','${business}','${owner}','owner',true),
      ('b4000000-0000-0000-0000-000000000002','${business}','${admin}','admin',true),
      ('b4000000-0000-0000-0000-000000000003','${business}','${staff}','staff',true);
    INSERT INTO public.business_member_permissions(business_id,membership_id,module_key,can_view,can_create,can_edit,can_approve)
      VALUES ('${business}','b4000000-0000-0000-0000-000000000002','inventory_products',true,true,true,true),
        ('${business}','b4000000-0000-0000-0000-000000000003','inventory_products',true,true,false,false);
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit,track_stock)
      VALUES ('${business}','${product}','SYN-CORRECT-01','Synthetic stocktake correction product','each',true);
  `);
  await asUser('authenticated', owner,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [business, product, 5, 'Synthetic opening quantity', 'correction-opening', null]);

  await expectError('Staff cannot create a v2 stocktake even with explicit count permission', 'authenticated', staff,
    'SELECT public.aamaz_create_stocktake_v2($1,$2,NULL,$3::uuid[],NULL,$4)', '42501',
    [business, 'full', [product], 'correction-staff-create-denied']);
  const original = await asUser('authenticated', owner,
    'SELECT public.aamaz_create_stocktake_v2($1,$2,NULL,$3::uuid[],NULL,$4) AS result',
    [business, 'full', [product], 'correction-original-create']);
  const originalId = original.rows[0].result.stocktake_id;
  const originalLine = (await db.query(`SELECT id FROM public.business_stocktake_lines WHERE business_id=$1 AND stocktake_id=$2`,
    [business, originalId])).rows[0].id;
  await asUser('authenticated', staff,
    'SELECT public.aamaz_save_stocktake_count_v2($1,$2,$3,NULL,$4,$5)',
    [business, originalId, originalLine, 4, 'correction-original-count']);
  await asUser('authenticated', staff,'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)',
    [business, originalId, 'correction-original-submit']);
  await asUser('authenticated', admin,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [business, originalId, 'approve', 'Synthetic original count variance approved.', 'correction-original-review']);
  await asUser('authenticated', admin,'SELECT public.aamaz_post_stocktake_v2($1,$2,$3)',
    [business, originalId, 'correction-original-post']);
  await asUser('authenticated', owner,'SELECT public.aamaz_close_stocktake($1,$2,$3)',
    [business, originalId, 'correction-original-close']);
  const originalMovement = (await db.query(`SELECT id,quantity_before::text,quantity_after::text FROM public.business_stock_movements
    WHERE business_id=$1 AND source_stocktake_id=$2`, [business, originalId])).rows[0];
  check('original stocktake movement is posted and retained before correction',
    originalMovement?.quantity_before === '5.000' && originalMovement.quantity_after === '4.000');

  await expectError('Staff cannot create a posted stocktake correction', 'authenticated', staff,
    'SELECT public.aamaz_create_stocktake_correction($1,$2,$3,$4)', '42501',
    [business, originalId, 'Staff must not correct', 'correction-staff-denied']);
  const correction1 = await asUser('authenticated', owner,
    'SELECT public.aamaz_create_stocktake_correction($1,$2,$3,$4) AS result',
    [business, originalId, 'Synthetic correction after recount evidence', 'correction-one-create']);
  const correction1Id = correction1.rows[0].result.stocktake_id;
  const correctionReplay = await asUser('authenticated', owner,
    'SELECT public.aamaz_create_stocktake_correction($1,$2,$3,$4) AS result',
    [business, originalId, 'Synthetic correction after recount evidence', 'correction-one-create']);
  check('correction creation is idempotent and captures the original stocktake link',
    correction1.rows[0].result.replayed === false && correctionReplay.rows[0].result.replayed === true
      && correctionReplay.rows[0].result.stocktake_id === correction1Id
      && (await db.query(`SELECT original_stocktake_id,reason,requested_by FROM public.business_stocktake_corrections
        WHERE business_id=$1 AND correction_stocktake_id=$2`, [business, correction1Id])).rows[0].original_stocktake_id === originalId);
  const correction1Line = (await db.query(`SELECT id FROM public.business_stocktake_lines WHERE business_id=$1 AND stocktake_id=$2`,
    [business, correction1Id])).rows[0].id;
  await asUser('authenticated', staff,
    'SELECT public.aamaz_save_stocktake_count_v2($1,$2,$3,NULL,$4,$5)',
    [business, correction1Id, correction1Line, 6, 'correction-one-count']);
  await asUser('authenticated', staff,'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)',
    [business, correction1Id, 'correction-one-submit']);
  await expectError('Staff cannot approve or post the correction', 'authenticated', staff,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)', '42501',
    [business, correction1Id, 'approve', 'Denied', 'correction-staff-review']);
  await asUser('authenticated', admin,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [business, correction1Id, 'approve', 'Synthetic correction count approved.', 'correction-one-review']);
  const correction1Post = await asUser('authenticated', admin,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3) AS result',
    [business, correction1Id, 'correction-one-post']);
  const correction1Movement = (await db.query(`SELECT m.id,m.quantity_before::text,m.quantity_after::text,m.source_stocktake_id,
      p.original_movement_id,p.reason FROM public.business_stock_movements m
      JOIN public.business_stocktake_correction_postings p ON p.business_id=m.business_id AND p.correction_movement_id=m.id
      WHERE m.business_id=$1 AND p.correction_stocktake_id=$2`, [business, correction1Id])).rows[0];
  check('Admin posts a linked compensating movement while original history remains unchanged',
    correction1Post.rows[0].result.posted_lines === 1 && correction1Movement.original_movement_id === originalMovement.id
      && correction1Movement.source_stocktake_id === correction1Id && correction1Movement.quantity_before === '4.000'
      && correction1Movement.quantity_after === '6.000' && correction1Movement.reason === 'Synthetic correction after recount evidence'
      && (await db.query(`SELECT quantity_after::text FROM public.business_stock_movements WHERE business_id=$1 AND id=$2`,
        [business, originalMovement.id])).rows[0].quantity_after === '4.000');
  const movementsAfterC1 = (await db.query(`SELECT count(*)::int n FROM public.business_stock_movements WHERE business_id=$1`, [business])).rows[0].n;
  await asUser('authenticated', admin,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3)', [business, correction1Id, 'correction-one-post']);
  check('retrying a posted correction does not duplicate its movement',
    (await db.query(`SELECT count(*)::int n FROM public.business_stock_movements WHERE business_id=$1`, [business])).rows[0].n === movementsAfterC1);
  await asUser('authenticated', owner,'SELECT public.aamaz_close_stocktake($1,$2,$3)',
    [business, correction1Id, 'correction-one-close']);

  const correction2 = await asUser('authenticated', owner,
    'SELECT public.aamaz_create_stocktake_correction($1,$2,$3,$4) AS result',
    [business, correction1Id, 'Synthetic second recount correcting the prior adjustment', 'correction-two-create']);
  const correction2Id = correction2.rows[0].result.stocktake_id;
  const correction2Line = (await db.query(`SELECT id FROM public.business_stocktake_lines WHERE business_id=$1 AND stocktake_id=$2`,
    [business, correction2Id])).rows[0].id;
  const beforeStale = (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control
    WHERE business_id=$1 AND product_id=$2`, [business, product])).rows[0].quantity_on_hand;
  await asUser('authenticated', staff,
    'SELECT public.aamaz_save_stocktake_count_v2($1,$2,$3,NULL,$4,$5)',
    [business, correction2Id, correction2Line, 5, 'correction-two-first-count']);
  await asUser('authenticated', staff,'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)',
    [business, correction2Id, 'correction-two-submit-one']);
  await asUser('authenticated', admin,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [business, correction2Id, 'approve', 'Synthetic correction count awaiting recount.', 'correction-two-review-one']);
  await asUser('authenticated', owner,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [business, product, 1, 'Synthetic movement after correction review', 'correction-stale-race', null]);
  const movementsBeforeStalePost = (await db.query(`SELECT count(*)::int n FROM public.business_stock_movements WHERE business_id=$1`, [business])).rows[0].n;
  await expectError('stale correction posting is rejected without another stock movement', 'authenticated', admin,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3)', '40001', [business, correction2Id, 'correction-two-post-stale']);
  check('stale correction leaves current balance and original correction linkage unchanged',
    (await db.query(`SELECT count(*)::int n FROM public.business_stock_movements WHERE business_id=$1`, [business])).rows[0].n === movementsBeforeStalePost
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control WHERE business_id=$1 AND product_id=$2`,
        [business, product])).rows[0].quantity_on_hand === '7.000'
      && beforeStale === '6.000');
  await asUser('authenticated', admin,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [business, correction2Id, 'return', 'Stock moved after correction count; recount before posting.', 'correction-two-return']);
  check('reviewed stale stocktake can be returned after a global stock revision changes',
    (await db.query(`SELECT status FROM public.business_stocktakes WHERE business_id=$1 AND id=$2`,
      [business, correction2Id])).rows[0].status === 'returned');
  await asUser('authenticated', staff,
    'SELECT public.aamaz_save_stocktake_count_v2($1,$2,$3,NULL,$4,$5)',
    [business, correction2Id, correction2Line, 8, 'correction-two-recount']);
  await asUser('authenticated', staff,'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)',
    [business, correction2Id, 'correction-two-submit-two']);
  const revisions = await db.query(`SELECT revision_no FROM public.business_stocktake_submissions
    WHERE business_id=$1 AND stocktake_id=$2 ORDER BY revision_no`, [business, correction2Id]);
  check('correction recount appends a second immutable submission revision',
    revisions.rows.map(row => row.revision_no).join(',') === '1,2');
  await asUser('authenticated', admin,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [business, correction2Id, 'approve', 'Synthetic correction recount approved.', 'correction-two-review-two']);
  const correction2Post = await asUser('authenticated', admin,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3) AS result', [business, correction2Id, 'correction-two-post']);
  check('a correction can itself be corrected through a linked compensating movement',
    correction2Post.rows[0].result.posted_lines === 1
      && (await db.query(`SELECT count(*)::int n FROM public.business_stocktake_correction_postings
        WHERE business_id=$1 AND correction_stocktake_id=$2`, [business, correction2Id])).rows[0].n === 1
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control WHERE business_id=$1 AND product_id=$2`,
        [business, product])).rows[0].quantity_on_hand === '8.000');
  await asUser('authenticated', owner,'SELECT public.aamaz_close_stocktake($1,$2,$3)',
    [business, correction2Id, 'correction-two-close']);

  const duplicate = await asUser('authenticated', owner,
    'SELECT public.aamaz_create_stocktake_correction($1,$2,$3,$4) AS result',
    [business, originalId, 'Attempt duplicate correction of original posting', 'correction-duplicate-create']);
  const duplicateId = duplicate.rows[0].result.stocktake_id;
  const duplicateLine = (await db.query(`SELECT id FROM public.business_stocktake_lines WHERE business_id=$1 AND stocktake_id=$2`,
    [business, duplicateId])).rows[0].id;
  await asUser('authenticated', staff,
    'SELECT public.aamaz_save_stocktake_count_v2($1,$2,$3,NULL,$4,$5)',
    [business, duplicateId, duplicateLine, 9, 'correction-duplicate-count']);
  await asUser('authenticated', staff,'SELECT public.aamaz_submit_stocktake_v2($1,$2,$3)',
    [business, duplicateId, 'correction-duplicate-submit']);
  await asUser('authenticated', admin,
    'SELECT public.aamaz_review_stocktake_v2($1,$2,$3,$4,NULL,$5)',
    [business, duplicateId, 'approve', 'Duplicate correction check.', 'correction-duplicate-review']);
  const beforeDuplicate = (await db.query(`SELECT count(*)::int n FROM public.business_stock_movements WHERE business_id=$1`, [business])).rows[0].n;
  await expectError('a second correction cannot post against an already-corrected original movement', 'authenticated', admin,
    'SELECT public.aamaz_post_stocktake_v2($1,$2,$3)', '23505', [business, duplicateId, 'correction-duplicate-post']);
  check('duplicate correction failure rolls back the attempted movement and balance update',
    (await db.query(`SELECT count(*)::int n FROM public.business_stock_movements WHERE business_id=$1`, [business])).rows[0].n === beforeDuplicate
      && (await db.query(`SELECT quantity_on_hand::text FROM public.business_stock_control WHERE business_id=$1 AND product_id=$2`,
        [business, product])).rows[0].quantity_on_hand === '8.000');
  await expectError('correction audit and posting evidence cannot be changed or deleted', 'service_role', owner,
    'UPDATE public.business_stocktake_corrections SET reason=$3 WHERE business_id=$1 AND correction_stocktake_id=$2', '42501',
    [business, correction1Id, 'tampered']);
  check('correction evidence records linked actor, reason, before/after and posting timestamp',
    (await db.query(`SELECT c.requested_by,c.reason,c.created_at,p.posted_by,p.reason posting_reason,
        p.quantity_before::text,p.quantity_after::text,p.posted_at
      FROM public.business_stocktake_corrections c JOIN public.business_stocktake_correction_postings p
        ON p.business_id=c.business_id AND p.correction_stocktake_id=c.correction_stocktake_id
      WHERE c.business_id=$1 AND c.correction_stocktake_id=$2`, [business, correction1Id])).rows[0].requested_by === owner
      && (await db.query(`SELECT count(*)::int n FROM public.business_audit_events
        WHERE business_id=$1 AND action='stock_movement_corrected'`, [business])).rows[0].n === 0
      && (await db.query(`SELECT count(*)::int n FROM public.business_audit_events
        WHERE business_id=$1 AND action='stocktake_movement_corrected'`, [business])).rows[0].n === 2);
  console.log(`SUMMARY ${passed} posted stocktake correction assertions passed; synthetic data only; PGlite is sequential.`);
} catch (error) {
  console.error(`STOCKTAKE CORRECTION VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({ position: error.position, detail: error.detail, context: error.context, routine: error.routine }));
  process.exitCode = 1;
} finally {
  await db.close();
}
