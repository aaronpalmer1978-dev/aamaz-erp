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

async function expectError(name, role, userId, sql, code, params = []) {
  let actual;
  try {
    await asUser(role, userId, sql, params);
  } catch (error) {
    actual = error.code;
  }
  check(name, actual === code);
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

const businessA = '10000000-0000-0000-0000-000000000001';
const businessB = '10000000-0000-0000-0000-000000000002';
const ownerA = '20000000-0000-0000-0000-000000000001';
const ownerB = '20000000-0000-0000-0000-000000000002';
const parentA = '30000000-0000-0000-0000-000000000001';
const childB = '30000000-0000-0000-0000-000000000002';
const childC = '30000000-0000-0000-0000-000000000003';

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
  check('all migrations, including recipe catalog, apply to disposable PostgreSQL', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','recipe-owner-a@test.invalid',now()),
      ('${ownerB}','recipe-owner-b@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic Recipe A',true),
      ('${businessB}','Synthetic Recipe B',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessB}','${ownerB}','owner',true);
    INSERT INTO public.business_products(business_id,id,sku,product_name,base_unit) VALUES
      ('${businessA}','${parentA}','SYN-REC-001','Synthetic Parent','each'),
      ('${businessA}','${childB}','SYN-CMP-001','Synthetic Component','kg'),
      ('${businessA}','${childC}','SYN-TPL-001','Synthetic Build','each'),
      ('${businessB}','30000000-0000-0000-0000-000000000004','OTHER-001','Other Tenant Product',NULL);
  `);

  const acl = (await db.query(`
    SELECT has_function_privilege('anon','public.aamaz_create_product_recipe_version(uuid,uuid,text,jsonb)','EXECUTE') AS anon_exec,
      has_function_privilege('authenticated','public.aamaz_create_product_recipe_version(uuid,uuid,text,jsonb)','EXECUTE') AS auth_exec
  `)).rows[0];
  check('recipe write RPC is unavailable to anonymous users', !acl.anon_exec && acl.auth_exec);

  const lines = [
    { line_type: 'PRINT', child_product_id: childB, quantity: '125.500000', quantity_unit: 'g',
      base_unit: 'kg', conversion_to_base: '0.001000000', is_required: true, notes: 'synthetic filament' },
    { line_type: 'BUILD', child_product_id: childC, quantity: '1.000000', quantity_unit: 'each', is_required: false },
    { line_type: 'PACKAGING', child_product_id: childC, quantity: '1.000000', quantity_unit: 'each', is_required: false },
  ];
  const created = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb) AS result',
    [businessA, parentA, 'recipe-save-001', JSON.stringify(lines)]);
  const first = created.rows[0].result;
  check('owner creates a versioned recipe with explicit units and requiredness',
    first.revision === 1 && first.line_count === 3 && first.replayed === false);

  await expectError('recipe line rejects a unit that differs from the product base unit','authenticated',ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb)', '23514',
    [businessA, parentA, 'recipe-base-unit-mismatch-001', JSON.stringify([
      {line_type:'PRINT',child_product_id:childB,quantity:'1',quantity_unit:'g'},
    ])]);
  await expectError('referenced product base unit cannot be changed in place','authenticated',ownerA,
    `UPDATE public.business_products SET base_unit='piece' WHERE business_id='${businessA}' AND id='${childB}'`, '23514');

  const replay = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb) AS result',
    [businessA, parentA, 'recipe-save-001', JSON.stringify(lines)]);
  check('recipe save is idempotent and replay creates no second revision',
    replay.rows[0].result.recipe_version_id === first.recipe_version_id
    && replay.rows[0].result.replayed === true);
  await expectError('recipe idempotency key cannot be reused for changed content','authenticated',ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb)', '22023',
    [businessA, parentA, 'recipe-save-001', JSON.stringify([lines[0]])]);
  await expectError('recipe rejects zero quantity at the database boundary','authenticated',ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb)', '22023',
    [businessA, parentA, 'recipe-zero-001', JSON.stringify([
      {line_type:'PRINT',child_product_id:childB,quantity:'0',quantity_unit:'g'},
    ])]);
  await expectError('recipe rejects incomplete conversion metadata at the database boundary','authenticated',ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb)', '22023',
    [businessA, parentA, 'recipe-conversion-001', JSON.stringify([
      {line_type:'PRINT',child_product_id:childB,quantity:'1',quantity_unit:'g',base_unit:'kg'},
    ])]);
  await expectError('recipe rejects quantity precision beyond the stored scale','authenticated',ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb)', '22023',
    [businessA, parentA, 'recipe-precision-001', JSON.stringify([
      {line_type:'PRINT',child_product_id:childB,quantity:'1.0000001',quantity_unit:'g'},
    ])]);
  await expectError('recipe rejects malformed unit codes at the database boundary','authenticated',ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb)', '22023',
    [businessA, parentA, 'recipe-unit-001', JSON.stringify([
      {line_type:'PRINT',child_product_id:childB,quantity:'1',quantity_unit:'g each'},
    ])]);
  await expectError('recipe rejects duplicate item/type/unit rows rather than silently losing quantity','authenticated',ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb)', '22023',
    [businessA, parentA, 'recipe-duplicate-001', JSON.stringify([
      {line_type:'PACKAGING',child_product_id:childC,quantity:'1',quantity_unit:'each'},
      {line_type:'PACKAGING',child_product_id:childC,quantity:'2',quantity_unit:'each'},
    ])]);

  const cycleSeed = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb) AS result',
    [businessA, childB, 'recipe-cycle-seed-001', JSON.stringify([
      {line_type:'BUILD',child_product_id:childC,quantity:'1',quantity_unit:'each'},
    ])]);
  check('nested BUILD recipes can be versioned without stock effects',
    cycleSeed.rows[0].result.revision === 1);
  await expectError('build recipe graph rejects cycles transactionally','authenticated',ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb)', '22023',
    [businessA, childC, 'recipe-cycle-close-001', JSON.stringify([
      {line_type:'BUILD',child_product_id:childB,quantity:'1',quantity_unit:'g',base_unit:'kg',conversion_to_base:'0.001'},
    ])]);
  const failedCycle = await db.query(`SELECT count(*)::int AS n FROM public.business_product_recipe_versions
    WHERE business_id=$1 AND idempotency_key='recipe-cycle-close-001'`, [businessA]);
  check('rejected cycle leaves no recipe version', failedCycle.rows[0].n === 0);

  const crossTenant = await asUser('authenticated', ownerA,
    `SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb) AS result`,
    [businessB, '30000000-0000-0000-0000-000000000004', 'recipe-cross-tenant-001', JSON.stringify([
      {line_type:'PRINT',child_product_id:childB,quantity:'1',quantity_unit:'each'},
    ])]).then(() => null, error => error.code);
  check('recipe RPC rejects a different business owner context', crossTenant === '42501');

  const visibleA = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_product_recipe_versions WHERE business_id='${businessA}'`);
  const hiddenB = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_product_recipe_versions WHERE business_id='${businessB}'`);
  check('recipe RLS returns only the active business rows', visibleA.rows.length === 2 && hiddenB.rows.length === 0);
  await expectError('authenticated client cannot insert recipe rows directly','authenticated',ownerA,
    `INSERT INTO public.business_product_recipe_versions(business_id,parent_product_id,revision,idempotency_key,request_fingerprint,line_count)
      VALUES ('${businessA}','${parentA}',99,'direct-write','00000000000000000000000000000000',1)`, '42501');
  await expectError('recipe versions are immutable','authenticated',ownerA,
    `UPDATE public.business_product_recipe_versions SET revision=77 WHERE id='${first.recipe_version_id}'`, '42501');

  const movementCount = (await db.query('SELECT count(*)::int AS n FROM public.business_stock_movements')).rows[0].n;
  check('recipe catalog creates no stock movement', movementCount === 0);
  const auditCountBefore = (await db.query(`SELECT count(*)::int AS n FROM public.business_audit_events
    WHERE entity_type='product_recipe'`)).rows[0].n;
  check('each successful recipe version writes a transactional business audit event', auditCountBefore === 2);

  await db.exec(`CREATE FUNCTION public.reject_recipe_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.entity_type='product_recipe' THEN
        RAISE EXCEPTION 'synthetic recipe audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_recipe_audit BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_recipe_audit();`);
  await expectError('audit failure rolls back the complete recipe version','authenticated',ownerA,
    'SELECT public.aamaz_create_product_recipe_version($1,$2,$3,$4::jsonb)', '23514',
    [businessA, parentA, 'recipe-audit-rollback-001', JSON.stringify([
      {line_type:'PRINT',child_product_id:childB,quantity:'1',quantity_unit:'each'},
    ])]);
  await db.exec('DROP TRIGGER reject_recipe_audit ON public.business_audit_events; DROP FUNCTION public.reject_recipe_audit();');
  const rollbackCount = (await db.query(`SELECT count(*)::int AS n FROM public.business_product_recipe_versions
    WHERE business_id=$1 AND idempotency_key='recipe-audit-rollback-001'`, [businessA])).rows[0].n;
  check('audit failure leaves no recipe version behind', rollbackCount === 0);

  console.log(`SUMMARY ${passed} product recipe database assertions passed; PostgreSQL WASM, synthetic data only.`);
} catch (error) {
  console.error(`PRODUCT RECIPE VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({position:error.position,detail:error.detail,context:error.context,routine:error.routine}));
  process.exitCode = 1;
} finally {
  await db.close();
}
