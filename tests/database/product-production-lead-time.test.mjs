import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '../..')
const db = new PGlite()
let passed = 0

function check(name, condition) {
  assert.ok(condition, name)
  passed += 1
  console.log(`PASS ${name}`)
}

async function asUser(role, userId, sql, params = []) {
  await db.exec('RESET ROLE')
  await db.exec(`SET ROLE ${role}`)
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [userId])
  try { return await db.query(sql, params) }
  finally {
    await db.exec('RESET ROLE')
    await db.query("SELECT set_config('request.jwt.claim.sub', '', false)")
  }
}

async function expectCheckViolation(name, sql, params) {
  let code
  try { await db.query(sql, params) }
  catch (error) { code = error.code }
  check(name, code === '23514')
}

const businessA = '61000000-0000-0000-0000-000000000001'
const businessB = '61000000-0000-0000-0000-000000000002'
const ownerA = '62000000-0000-0000-0000-000000000001'
const ownerB = '62000000-0000-0000-0000-000000000002'
const adminA = '62000000-0000-0000-0000-000000000003'
const staffA = '62000000-0000-0000-0000-000000000004'
const legacyProduct = '63000000-0000-0000-0000-000000000001'
let productA
let productB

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
  `)

  const migrations = (await readdir(path.join(repo, 'supabase', 'migrations')))
    .filter(name => name.endsWith('.sql')).sort()
  const leadMigration = '202612070059_product_default_production_lead_time.sql'
  const leadIndex = migrations.indexOf(leadMigration)
  assert.ok(leadIndex > 0, 'migration 059 is present')
  assert.equal(migrations[leadIndex - 1], '202612070058_business_calendar_core.sql', 'migration 058 precedes 059')
  for (const migration of migrations.slice(0, leadIndex)) {
    await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'))
  }

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),
      ('${ownerB}','owner-b@test.invalid',now()),
      ('${adminA}','admin-a@test.invalid',now()),
      ('${staffA}','staff-a@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,country_code,currency_code,timezone,is_active) VALUES
      ('${businessA}','Synthetic Lead-time Business A','AU','AUD','Australia/Perth',true),
      ('${businessB}','Synthetic Lead-time Business B','AU','AUD','Australia/Perth',true);
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessB}','${ownerB}','owner',true),
      ('${businessA}','${adminA}','admin',true),
      ('${businessA}','${staffA}','staff',true);
    INSERT INTO public.business_products(business_id,id,sku,product_name,is_active) VALUES
      ('${businessA}','${legacyProduct}','SYN-LEAD-LEGACY','Synthetic legacy product',true);
  `)

  await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', leadMigration), 'utf8'))
  check('migration 059 adds a nullable integer without a database default', (await db.query(`
    SELECT data_type,is_nullable,column_default FROM information_schema.columns
    WHERE table_schema='public' AND table_name='business_products'
      AND column_name='default_production_lead_time_minutes'
  `)).rows[0]?.data_type === 'integer'
    && (await db.query(`SELECT is_nullable,column_default FROM information_schema.columns
      WHERE table_schema='public' AND table_name='business_products'
        AND column_name='default_production_lead_time_minutes'`)).rows[0]?.is_nullable === 'YES'
    && (await db.query(`SELECT column_default FROM information_schema.columns
      WHERE table_schema='public' AND table_name='business_products'
        AND column_name='default_production_lead_time_minutes'`)).rows[0]?.column_default === null)

  const oldRow = await asUser('authenticated', ownerA,
    `SELECT default_production_lead_time_minutes FROM public.business_products WHERE business_id=$1 AND id=$2`,
    [businessA, legacyProduct])
  check('existing product history remains present with NULL meaning unset',
    oldRow.rows.length === 1 && oldRow.rows[0].default_production_lead_time_minutes === null)

  const grants = (await db.query(`
    SELECT has_column_privilege('authenticated','public.business_products','default_production_lead_time_minutes','INSERT') AS can_insert,
      has_column_privilege('authenticated','public.business_products','default_production_lead_time_minutes','UPDATE') AS can_update,
      has_table_privilege('authenticated','public.business_products','INSERT') AS broad_insert,
      has_table_privilege('authenticated','public.business_products','UPDATE') AS broad_update
  `)).rows[0]
  check('authenticated receives only the needed lead-time column write grants',
    grants.can_insert && grants.can_update && !grants.broad_insert && !grants.broad_update)

  const createdZero = await asUser('authenticated', ownerA, `
    INSERT INTO public.business_products(business_id,sku,product_name,default_production_lead_time_minutes)
    VALUES ($1,'SYN-LEAD-ZERO','Synthetic zero-delay product',0)
    RETURNING id,sku,created_at::text AS created_at,default_production_lead_time_minutes
  `, [businessA])
  productA = createdZero.rows[0]?.id
  const originalSku = createdZero.rows[0]?.sku
  const originalCreatedAt = createdZero.rows[0]?.created_at
  check('Owner can create a product with explicit zero lead time',
    Boolean(productA) && createdZero.rows[0]?.default_production_lead_time_minutes === 0)

  await expectCheckViolation('negative lead time is rejected by the database constraint', `
    UPDATE public.business_products SET default_production_lead_time_minutes=-1
    WHERE business_id=$1 AND id=$2
  `, [businessA, productA])

  const update = await asUser('authenticated', ownerA, `
    UPDATE public.business_products SET default_production_lead_time_minutes=1440
    WHERE business_id=$1 AND id=$2 RETURNING default_production_lead_time_minutes
  `, [businessA, productA])
  check('Owner can save whole elapsed minutes and reload exact value', update.rows[0]?.default_production_lead_time_minutes === 1440)

  const archived = await asUser('authenticated', ownerA, `
    UPDATE public.business_products SET is_active=false WHERE business_id=$1 AND id=$2
    RETURNING default_production_lead_time_minutes
  `, [businessA, productA])
  const reopened = await asUser('authenticated', ownerA, `
    UPDATE public.business_products SET is_active=true WHERE business_id=$1 AND id=$2
    RETURNING default_production_lead_time_minutes
  `, [businessA, productA])
  check('archive and reopen preserve the saved product lead-time default',
    archived.rows[0]?.default_production_lead_time_minutes === 1440
      && reopened.rows[0]?.default_production_lead_time_minutes === 1440)
  const identityAfterEdit = await asUser('authenticated', ownerA, `
    SELECT sku,created_at::text AS created_at FROM public.business_products WHERE business_id=$1 AND id=$2
  `, [businessA, productA])
  check('lead-time edits leave the SKU and original creation timestamp unchanged',
    identityAfterEdit.rows[0]?.sku === originalSku && identityAfterEdit.rows[0]?.created_at === originalCreatedAt)

  const ownTenant = await asUser('authenticated', ownerA,
    `SELECT count(*)::integer AS count FROM public.business_products WHERE business_id=$1`, [businessA])
  const foreignTenant = await asUser('authenticated', ownerB,
    `SELECT count(*)::integer AS count FROM public.business_products WHERE business_id=$1`, [businessA])
  const foreignUpdate = await asUser('authenticated', ownerB, `
    UPDATE public.business_products SET default_production_lead_time_minutes=5
    WHERE business_id=$1 AND id=$2 RETURNING id
  `, [businessA, productA])
  check('tenant A sees its products while tenant B cannot read or update them',
    ownTenant.rows[0]?.count === 2 && foreignTenant.rows[0]?.count === 0 && foreignUpdate.rows.length === 0)

  const staffUpdate = await asUser('authenticated', staffA, `
    UPDATE public.business_products SET default_production_lead_time_minutes=5
    WHERE business_id=$1 AND id=$2 RETURNING id
  `, [businessA, productA])
  const adminUpdate = await asUser('authenticated', adminA, `
    UPDATE public.business_products SET default_production_lead_time_minutes=5
    WHERE business_id=$1 AND id=$2 RETURNING id
  `, [businessA, productA])
  check('staff and admin writes remain denied by existing product action permissions',
    staffUpdate.rows.length === 0 && adminUpdate.rows.length === 0)

  const cleared = await asUser('authenticated', ownerA, `
    UPDATE public.business_products SET default_production_lead_time_minutes=NULL
    WHERE business_id=$1 AND id=$2 RETURNING default_production_lead_time_minutes
  `, [businessA, productA])
  check('Owner can explicitly clear the value back to NULL', cleared.rows[0]?.default_production_lead_time_minutes === null)

  const createdB = await asUser('authenticated', ownerB, `
    INSERT INTO public.business_products(business_id,sku,product_name) VALUES
      ($1,'SYN-LEAD-B','Synthetic tenant B product') RETURNING id
  `, [businessB])
  productB = createdB.rows[0]?.id
  const ownB = await asUser('authenticated', ownerB,
    `SELECT default_production_lead_time_minutes FROM public.business_products WHERE business_id=$1 AND id=$2`,
    [businessB, productB])
  check('tenant B product defaults independently to unset',
    ownB.rows.length === 1 && ownB.rows[0].default_production_lead_time_minutes === null)

  const audit = await db.query(`
    SELECT action,details->'before'->>'default_production_lead_time_minutes' AS before_value,
      details->'after'->>'default_production_lead_time_minutes' AS after_value
    FROM public.business_audit_events WHERE business_id=$1 AND entity_type='product' AND entity_id=$2
    ORDER BY created_at,id
  `, [businessA, productA])
  check('audit snapshots preserve zero, value, archive/reopen and explicit clear',
    audit.rows.length === 5
      && audit.rows[0].action === 'product_created' && audit.rows[0].after_value === '0'
      && audit.rows[1].before_value === '0' && audit.rows[1].after_value === '1440'
      && audit.rows[2].action === 'product_archived' && audit.rows[2].before_value === '1440'
      && audit.rows[3].action === 'product_reactivated' && audit.rows[3].after_value === '1440'
      && audit.rows[4].before_value === '1440' && audit.rows[4].after_value === null)

  const sideEffects = await db.query(`
    SELECT (SELECT count(*)::integer FROM public.business_stock_movements WHERE business_id=$1) AS stock_movements,
      (SELECT count(*)::integer FROM public.business_production_plan_drafts WHERE business_id=$1) AS production_drafts
  `, [businessA])
  check('lead-time edits create no inventory movements or production drafts',
    sideEffects.rows[0].stock_movements === 0 && sideEffects.rows[0].production_drafts === 0)

  console.log(`Completed ${passed} product lead-time database assertions.`)
} finally {
  await db.close()
}
