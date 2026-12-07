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

const tenantA = '81000000-0000-0000-0000-000000000001';
const tenantB = '81000000-0000-0000-0000-000000000002';
const ownerA = '82000000-0000-0000-0000-000000000001';
const adminA = '82000000-0000-0000-0000-000000000002';
const staffA = '82000000-0000-0000-0000-000000000003';
const ownerB = '82000000-0000-0000-0000-000000000004';
const layerId = '83000000-0000-0000-0000-000000000001';
const locationA = '84000000-0000-0000-0000-000000000001';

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
  check('all available ordered migrations apply through calendar Core migration 058', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@calendar.invalid',now()),
      ('${adminA}','admin-a@calendar.invalid',now()),
      ('${staffA}','staff-a@calendar.invalid',now()),
      ('${ownerB}','owner-b@calendar.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${tenantA}','Synthetic Calendar A',true),
      ('${tenantB}','Synthetic Calendar B',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${tenantA}'),('${tenantB}');
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${tenantA}','${ownerA}','owner',true),
      ('${tenantA}','${adminA}','admin',true),
      ('${tenantA}','${staffA}','staff',true),
      ('${tenantB}','${ownerB}','owner',true);
  `);

  const acl = (await db.query(`
    SELECT has_table_privilege('anon','public.business_calendar_layers','SELECT') AS anon_layers,
      has_table_privilege('authenticated','public.business_calendar_layers','SELECT') AS member_layers,
      has_table_privilege('authenticated','public.business_calendar_layers','DELETE') AS layer_delete,
      has_table_privilege('authenticated','public.business_calendar_saved_views','DELETE') AS view_delete
  `)).rows[0];
  check('calendar layers deny anonymous access and do not grant delete',
    !acl.anon_layers && acl.member_layers && !acl.layer_delete && acl.view_delete);

  const createdLayer = await asUser('authenticated', ownerA, `
    INSERT INTO public.business_calendar_layers(business_id,layer_key,source_module,display_label)
    VALUES ($1,'market.deadlines','sales_markets','Market deadlines')
    RETURNING id,is_enabled
  `, [tenantA]);
  check('Owner creates a tenant layer disabled by default',
    createdLayer.rows[0].id && createdLayer.rows[0].is_enabled === false);
  const actualLayerId = createdLayer.rows[0].id;

  const staffLayers = await asUser('authenticated', staffA,
    `SELECT id FROM public.business_calendar_layers WHERE business_id=$1`, [tenantA]);
  const crossLayers = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_calendar_layers WHERE business_id=$1`, [tenantB]);
  check('active Staff with business-configuration view sees own tenant layer', staffLayers.rows.length === 1);
  check('calendar layer RLS hides another tenant', crossLayers.rows.length === 0);
  await expectError('Staff cannot create or change tenant layer configuration', 'authenticated', staffA,
    `INSERT INTO public.business_calendar_layers(business_id,layer_key,source_module,display_label)
     VALUES ('${tenantA}','stock.transfers','inventory_products','Transfers')`, '42501');
  await expectError('tenant A owner cannot create a layer in tenant B', 'authenticated', ownerA,
    `INSERT INTO public.business_calendar_layers(business_id,layer_key,source_module,display_label)
     VALUES ('${tenantB}','market.secret','sales_markets','Secret')`, '42501');

  const adminUpdate = await asUser('authenticated', adminA,
    `UPDATE public.business_calendar_layers SET is_enabled=true WHERE id=$1 RETURNING is_enabled`, [actualLayerId]);
  check('Admin can edit an authorized existing business-configuration layer',
    adminUpdate.rows.length === 1 && adminUpdate.rows[0].is_enabled === true);
  await expectError('layer identity remains immutable after creation', 'authenticated', ownerA,
    `UPDATE public.business_calendar_layers SET layer_key='market.other' WHERE id=$1`, '42501', [actualLayerId]);

  const saved = await asUser('authenticated', staffA, `
    INSERT INTO public.business_calendar_saved_views(business_id,view_name,filters)
    VALUES ($1,'Staff overview',$2::jsonb)
    RETURNING id,user_id,filters
  `, [tenantA, JSON.stringify({selected_layer_keys:['market.deadlines'],location_ids:[locationA]})]);
  const viewId = saved.rows[0].id;
  check('Staff can save a private view using existing view permission',
    saved.rows[0].user_id === staffA && saved.rows[0].filters.location_ids[0] === locationA);
  const staffOwnViews = await asUser('authenticated', staffA,
    `SELECT id FROM public.business_calendar_saved_views WHERE business_id=$1`, [tenantA]);
  const ownerOtherViews = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_calendar_saved_views WHERE business_id=$1`, [tenantA]);
  const tenantBOwnViews = await asUser('authenticated', ownerB,
    `SELECT id FROM public.business_calendar_saved_views WHERE business_id=$1`, [tenantB]);
  check('saved view is readable by its creating member', staffOwnViews.rows.length === 1);
  check('saved view is private even from another member with wider role', ownerOtherViews.rows.length === 0);
  check('saved views remain tenant isolated', tenantBOwnViews.rows.length === 0);
  const updatedView = await asUser('authenticated', staffA,
    `UPDATE public.business_calendar_saved_views SET view_name='Updated overview' WHERE id=$1 RETURNING view_name`, [viewId]);
  check('saved view owner can update own view', updatedView.rows[0].view_name === 'Updated overview');
  const deleteAttempt = await asUser('authenticated', ownerA,
    `DELETE FROM public.business_calendar_saved_views WHERE id=$1 RETURNING id`, [viewId]);
  check('another tenant member cannot delete a private saved view', deleteAttempt.rows.length === 0);
  const deleted = await asUser('authenticated', staffA,
    `DELETE FROM public.business_calendar_saved_views WHERE id=$1 RETURNING id`, [viewId]);
  check('saved view owner can remove own preference', deleted.rows.length === 1);

  await expectError('database rejects unknown saved-view filter fields', 'authenticated', staffA,
    `INSERT INTO public.business_calendar_saved_views(business_id,view_name,filters)
     VALUES ('${tenantA}','Invalid filters','{"grant_access":true}')`, '23514');
  await expectError('database rejects malformed location identifiers in filters', 'authenticated', staffA,
    `INSERT INTO public.business_calendar_saved_views(business_id,view_name,filters)
     VALUES ('${tenantA}','Invalid location','{"location_ids":["not-a-uuid"]}')`, '23514');
  await expectError('database rejects duplicate selected layers', 'authenticated', staffA,
    `INSERT INTO public.business_calendar_saved_views(business_id,view_name,filters)
     VALUES ('${tenantA}','Duplicate layer','{"selected_layer_keys":["market.deadlines","market.deadlines"]}')`, '23514');
  await expectError('database rejects oversized saved-view layer filters', 'authenticated', staffA,
    `INSERT INTO public.business_calendar_saved_views(business_id,view_name,filters)
     SELECT '${tenantA}','Too many layers',jsonb_build_object('selected_layer_keys',
       (SELECT jsonb_agg('market.layer_'||n) FROM generate_series(1,101) AS series(n)))`, '23514');
  await expectError('database rejects unsupported module keys for layers', 'authenticated', ownerA,
    `INSERT INTO public.business_calendar_layers(business_id,layer_key,source_module,display_label)
     VALUES ('${tenantA}','unknown.events','unknown_module','Unknown')`, '23514');

  const audit = await asUser('authenticated', ownerA, `
    SELECT actor_user_id,action,details->>'source_module' AS source_module
    FROM public.business_audit_events WHERE business_id=$1 AND entity_type='calendar_layer' AND entity_id=$2
  `, [tenantA, actualLayerId]);
  check('layer create and edit are audited with actor and source namespace',
    audit.rows.length === 2 && audit.rows.every(row => row.actor_user_id === ownerA
      || row.actor_user_id === adminA) && audit.rows.some(row => row.action === 'calendar_layer_enabled'
      && row.source_module === 'sales_markets'));

  console.log(`Calendar Core PGlite: ${passed} assertions passed`);
} finally {
  await db.close();
}
