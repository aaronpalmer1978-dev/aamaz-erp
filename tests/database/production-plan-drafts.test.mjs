import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const db = new PGlite();
let passed = 0;

function check(name, condition) {
  assert.ok(condition, name);
  passed += 1;
  console.log(`PASS ${name}`);
}

async function asUser(role, userId, sql, params = []) {
  await db.exec('RESET ROLE');
  await db.exec(`SET ROLE ${role}`);
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [userId]);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claim.sub', '', false)");
  }
}

async function expectError(name, role, userId, sql, code, params = []) {
  let actual;
  try {
    await asUser(role, userId, sql, params);
  } catch (error) {
    actual = error.code;
  }
  check(name, actual === code);
}

const businessA = '10000000-0000-0000-0000-000000000001';
const businessB = '10000000-0000-0000-0000-000000000002';
const ownerA = '20000000-0000-0000-0000-000000000001';
const ownerB = '20000000-0000-0000-0000-000000000002';
const staffA = '20000000-0000-0000-0000-000000000003';
const parentA = '30000000-0000-0000-0000-000000000001';
const componentA = '30000000-0000-0000-0000-000000000002';
const otherProduct = '30000000-0000-0000-0000-000000000004';
const hardwareA = '30000000-0000-0000-0000-000000000005';
const unitlessA = '30000000-0000-0000-0000-000000000006';
const unitlessRoot = '30000000-0000-0000-0000-000000000007';

try {
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, email_confirmed_at timestamptz);
    GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;
  `);
  const migrations = (await readdir(path.join(repo, 'supabase', 'migrations')))
    .filter(name => name.endsWith('.sql')).sort();
  for (const migration of migrations) {
    await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'));
  }
  check('production planning migration applies after all ERP migrations', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','production-owner-a@test.invalid',now()),
      ('${ownerB}','production-owner-b@test.invalid',now()),
      ('${staffA}','production-staff-a@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic Production A',true),
      ('${businessB}','Synthetic Production B',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessA}','${staffA}','staff',true),
      ('${businessB}','${ownerB}','owner',true);
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit) VALUES
      ('${businessA}','${parentA}','SYN-AAZ-PLN-001','Synthetic Planned Product','each'),
      ('${businessA}','${componentA}','SYN-CMP-PLN-001','Synthetic Planned Component','kg'),
      ('${businessA}','30000000-0000-0000-0000-000000000003','SYN-PKG-PLN-001','Synthetic Package','each'),
      ('${businessA}','${hardwareA}','SYN-HDW-PLN-001','Synthetic Hardware','each'),
      ('${businessA}','${unitlessA}','SYN-UNT-PLN-001','Synthetic Unitless Item',NULL),
      ('${businessA}','${unitlessRoot}','SYN-UNT-ROOT-001','Synthetic Unitless Root',NULL),
      ('${businessB}','${otherProduct}','OTHER-PLAN-001','Other Tenant Product',NULL);
  `);

  const acl = (await db.query(`
    SELECT has_function_privilege('anon','public.aamaz_create_production_plan_draft(uuid,uuid,uuid,numeric,date,text)','EXECUTE') AS anon_exec,
      has_function_privilege('authenticated','public.aamaz_create_production_plan_draft(uuid,uuid,uuid,numeric,date,text)','EXECUTE') AS auth_exec
  `)).rows[0];
  check('production plan RPC is available to authenticated members only', !acl.anon_exec && acl.auth_exec);

  const recipe = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb) AS result', [
      businessA, parentA, 'production-plan-recipe-001', JSON.stringify([
        {line_type:'PRINT',child_product_id:componentA,quantity:'3.125000',quantity_unit:'g',base_unit:'kg',conversion_to_base:'0.001000000',is_required:true},
        {line_type:'HARDWARE',child_product_id:hardwareA,quantity:'2.000000',quantity_unit:'each',is_required:false},
        {line_type:'PACKAGING',child_product_id:'30000000-0000-0000-0000-000000000003',quantity:'1.000000',quantity_unit:'each',is_required:false},
      ]),
    ]);
  const recipeId = recipe.rows[0].result.recipe_version_id;
  check('synthetic recipe baseline is prepared for production planning', Boolean(recipeId));

  const unitlessItemRecipe = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb) AS result', [
      businessA, parentA, 'production-plan-unitless-item-recipe', JSON.stringify([
        {line_type:'PRINT',child_product_id:unitlessA,quantity:'1.000000',quantity_unit:'each'},
      ]),
    ]);
  await expectError('plan RPC rejects recipe items without a configured base unit','authenticated',ownerA,
    'SELECT public.aamaz_create_production_plan_draft($1,$2,$3,$4::numeric,$5::date,$6)', '23514',
    [businessA,parentA,unitlessItemRecipe.rows[0].result.recipe_version_id,'1','2026-12-06','production-plan-unitless-item']);

  const unitlessRootRecipe = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb) AS result', [
      businessA, unitlessRoot, 'production-plan-unitless-root-recipe', JSON.stringify([
        {line_type:'PRINT',child_product_id:componentA,quantity:'1.000000',quantity_unit:'kg'},
      ]),
    ]);
  await expectError('plan RPC rejects a product without a configured root base unit','authenticated',ownerA,
    'SELECT public.aamaz_create_production_plan_draft($1,$2,$3,$4::numeric,$5::date,$6)', '23514',
    [businessA,unitlessRoot,unitlessRootRecipe.rows[0].result.recipe_version_id,'1','2026-12-06','production-plan-unitless-root']);

  const created = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_production_plan_draft($1,$2,$3,$4::numeric,$5::date,$6) AS result',
    [businessA,parentA,recipeId,'12.000000','2026-12-05','production-plan-001']);
  const first = created.rows[0].result;
  check('owner creates an immutable product, recipe and due-date plan draft',
    first.replayed === false && Boolean(first.plan_draft_id));

  const replay = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_production_plan_draft($1,$2,$3,$4::numeric,$5::date,$6) AS result',
    [businessA,parentA,recipeId,'12.000000','2026-12-05','production-plan-001']);
  check('identical production-plan retry returns the original draft',
    replay.rows[0].result.plan_draft_id === first.plan_draft_id && replay.rows[0].result.replayed === true);
  await expectError('idempotency key cannot be reused for different plan content','authenticated',ownerA,
    'SELECT public.aamaz_create_production_plan_draft($1,$2,$3,$4::numeric,$5::date,$6)', '22023',
    [businessA,parentA,recipeId,'13','2026-12-05','production-plan-001']);
  await expectError('zero planned quantity is rejected in the database','authenticated',ownerA,
    'SELECT public.aamaz_create_production_plan_draft($1,$2,$3,$4::numeric,$5::date,$6)', '22023',
    [businessA,parentA,recipeId,'0','2026-12-06','production-plan-zero']);
  await expectError('excess quantity scale is rejected in the database','authenticated',ownerA,
    'SELECT public.aamaz_create_production_plan_draft($1,$2,$3,$4::numeric,$5::date,$6)', '22023',
    [businessA,parentA,recipeId,'1.0000001','2026-12-06','production-plan-scale']);
  await expectError('recipe version must belong to the specified planned product','authenticated',ownerA,
    'SELECT public.aamaz_create_production_plan_draft($1,$2,$3,$4::numeric,$5::date,$6)', 'P0002',
    [businessA,componentA,recipeId,'1','2026-12-06','production-plan-wrong-parent']);
  await expectError('inactive or cross-tenant product cannot be planned','authenticated',ownerA,
    'SELECT public.aamaz_create_production_plan_draft($1,$2,$3,$4::numeric,$5::date,$6)', '42501',
    [businessB,otherProduct,recipeId,'1','2026-12-06','production-plan-other-tenant']);

  await expectError('staff without existing production create permission cannot create drafts','authenticated',staffA,
    'SELECT public.aamaz_create_production_plan_draft($1,$2,$3,$4::numeric,$5::date,$6)', '42501',
    [businessA,parentA,recipeId,'1','2026-12-06','production-plan-staff-deny']);

  const visible = await asUser('authenticated', ownerA,
    `SELECT id,product_id,recipe_version_id,planned_quantity::text,due_on::text,created_by
      FROM public.business_production_plan_drafts WHERE business_id='${businessA}'`);
  const hidden = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_production_plan_drafts WHERE business_id='${businessB}'`);
  check('production plan RLS is tenant scoped and preserves exact quantity and actor',
    visible.rows.length === 1 && visible.rows[0].product_id === parentA
    && visible.rows[0].recipe_version_id === recipeId && visible.rows[0].planned_quantity === '12.000000'
    && visible.rows[0].created_by === ownerA && hidden.rows.length === 0);

  await expectError('authenticated client cannot insert plan rows directly','authenticated',ownerA,
    `INSERT INTO public.business_production_plan_drafts(business_id,product_id,recipe_version_id,planned_quantity,due_on,idempotency_key)
      VALUES ('${businessA}','${parentA}','${recipeId}',1,CURRENT_DATE,'direct-production-plan')`, '42501');
  await expectError('production plan drafts cannot be edited','authenticated',ownerA,
    `UPDATE public.business_production_plan_drafts SET planned_quantity=99 WHERE id='${first.plan_draft_id}'`, '42501');
  await expectError('production plan drafts cannot be deleted','authenticated',ownerA,
    `DELETE FROM public.business_production_plan_drafts WHERE id='${first.plan_draft_id}'`, '42501');

  const audit = await asUser('authenticated', ownerA,
    `SELECT actor_user_id,action,details->>'planned_quantity' AS quantity,details->>'posting_effect' AS effect,
      details->'changed_fields' AS changed_fields
      FROM public.business_audit_events WHERE entity_type='production_plan' AND entity_id='${first.plan_draft_id}'`);
  check('plan creation writes an audit event with actor and no-posting marker',
    audit.rows.length === 1 && audit.rows[0].actor_user_id === ownerA
    && audit.rows[0].action === 'production_plan_draft_created'
    && audit.rows[0].quantity === '12.000000' && audit.rows[0].effect === 'none'
    && audit.rows[0].changed_fields.join(',') === 'product_id,recipe_version_id,planned_quantity,due_on');

  const noPosting = await db.query(`
    SELECT (SELECT count(*) FROM public.business_stock_movements WHERE business_id=$1)::int AS stock_count,
      (SELECT count(*) FROM public.business_journal_drafts WHERE business_id=$1)::int AS journal_count
  `,[businessA]);
  check('production planning creates no stock movements or journal drafts',
    noPosting.rows[0].stock_count === 0 && noPosting.rows[0].journal_count === 0);

  await db.exec(`CREATE FUNCTION public.reject_production_plan_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.entity_type='production_plan' THEN
        RAISE EXCEPTION 'synthetic production audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_production_plan_audit BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_production_plan_audit();`);
  await expectError('audit failure rolls back the complete plan draft','authenticated',ownerA,
    'SELECT public.aamaz_create_production_plan_draft($1,$2,$3,$4::numeric,$5::date,$6)', '23514',
    [businessA,parentA,recipeId,'2','2026-12-07','production-plan-audit-fail']);
  await db.exec('DROP TRIGGER reject_production_plan_audit ON public.business_audit_events; DROP FUNCTION public.reject_production_plan_audit();');
  const rollback = await db.query(`SELECT count(*)::int AS n FROM public.business_production_plan_drafts
    WHERE business_id=$1 AND idempotency_key='production-plan-audit-fail'`,[businessA]);
  check('failed plan audit leaves no production draft behind', rollback.rows[0].n === 0);

  console.log(`SUMMARY ${passed} production plan database assertions passed; PostgreSQL WASM, synthetic data only.`);
} catch (error) {
  console.error(`PRODUCTION PLAN VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({position:error.position,detail:error.detail,context:error.context,routine:error.routine}));
  process.exitCode = 1;
} finally {
  await db.close();
}
