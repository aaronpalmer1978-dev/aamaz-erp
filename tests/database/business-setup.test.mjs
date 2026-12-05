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
  assert.ok(condition, `${name}${detail ? ` — ${detail}` : ''}`);
  passed += 1;
  console.log(`PASS ${name}`);
}

async function asRole(role, userId, sql, params = []) {
  await db.exec('RESET ROLE');
  await db.exec(`SET ROLE ${role}`);
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [userId ?? '']);
  try { return await db.query(sql, params); }
  finally {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claim.sub','',false)");
  }
}

async function expectError(name, role, userId, sql, code, params = []) {
  let actual;
  try { await asRole(role, userId, sql, params); }
  catch (error) { actual = error.code; }
  check(name, actual === code);
}

function syntheticAbn() {
  const weights = [10,1,3,5,7,9,11,13,15,17,19];
  for (let prefixNumber = 1234567890; prefixNumber < 1234568890; prefixNumber += 1) {
    const prefix = String(prefixNumber);
    for (let digit = 0; digit <= 9; digit += 1) {
      const value = prefix + digit;
      const sum = [...value].reduce((total, char, index) =>
        total + (Number(char) - (index === 0 ? 1 : 0)) * weights[index], 0);
      if (sum % 89 === 0) return value;
    }
  }
  throw new Error('Unable to produce synthetic ABN checksum fixture');
}

const tenantExisting = '61000000-0000-0000-0000-000000000001';
const ownerExisting = '62000000-0000-0000-0000-000000000001';
const adminA = '62000000-0000-0000-0000-000000000002';
const staffA = '62000000-0000-0000-0000-000000000003';
const actorA = '62000000-0000-0000-0000-000000000004';
const actorB = '62000000-0000-0000-0000-000000000005';
const ownerOtherTenant = '62000000-0000-0000-0000-000000000006';
const actorC = '62000000-0000-0000-0000-000000000007';

const createSql = `SELECT public.aamaz_create_first_business(
  $1::uuid,$2::uuid,$3::jsonb,$4::jsonb,$5::jsonb
) AS result`;
const profileA = {
  legal_name: 'Synthetic Tenant Alpha', trading_name: 'Alpha Market', country_code: 'AU',
  currency_code: 'AUD', timezone: 'Australia/Perth',
};
const settingsA = {
  abn: syntheticAbn(), contact_email: 'owner@alpha.invalid', contact_phone: null,
  website: null, address_line_1: null, address_line_2: null, suburb: 'Synthetic Suburb',
  state_region: 'WA', postcode: '6000',
};
const gstA = { registration_status: 'not_registered', registration_effective_from: null };

try {
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz);
    GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
    GRANT USAGE ON SCHEMA auth TO anon,authenticated,service_role;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon,authenticated,service_role;
  `);

  const migrations = (await readdir(path.join(repo, 'supabase', 'migrations')))
    .filter(name => name.endsWith('.sql')).sort();
  for (const migration of migrations) await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'));
  check('migration 056 applies after the pinned through-050 source without 049', migrations.some(x => x.includes('056_owner_first_business_setup')) && !migrations.some(x => x.includes('049_')));

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerExisting}','existing@tenant.invalid',now()),
      ('${adminA}','admin@tenant.invalid',now()),
      ('${staffA}','staff@tenant.invalid',now()),
      ('${actorA}','owner-a@alpha.invalid',now()),
      ('${actorB}','owner-b@beta.invalid',now()),
      ('${ownerOtherTenant}','owner@other.invalid',now()),
      ('${actorC}','owner-c@charlie.invalid',now());
    INSERT INTO public.businesses(id,legal_name,country_code,currency_code,is_active)
      VALUES ('${tenantExisting}','Existing Synthetic Tenant','AU','AUD',true);
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${tenantExisting}','${ownerExisting}','owner',true),
      ('${tenantExisting}','${adminA}','admin',true),
      ('${tenantExisting}','${staffA}','staff',true),
      ('${tenantExisting}','${ownerOtherTenant}','owner',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${tenantExisting}');
  `);

  const keyA = '63000000-0000-0000-0000-000000000001';
  const resultA = await asRole('service_role', null, createSql,
    [actorA,keyA,JSON.stringify(profileA),JSON.stringify(settingsA),JSON.stringify(gstA)]);
  const businessA = resultA.rows[0].result.business_id;
  check('first setup creates a distinct tenant with the requesting account as Owner',
    resultA.rows[0].result.status === 'created'
      && resultA.rows[0].result.role === 'owner'
      && typeof businessA === 'string'
      && businessA !== tenantExisting);

  const ownerMembership = await db.query(`SELECT role,is_active FROM public.business_memberships WHERE business_id=$1 AND user_id=$2`, [businessA,actorA]);
  check('created Owner membership is active and only created for the authenticated actor',
    ownerMembership.rows.length === 1 && ownerMembership.rows[0].role === 'owner' && ownerMembership.rows[0].is_active);

  const savedSettings = await db.query(`SELECT abn,contact_email,gst_registered FROM public.business_settings WHERE business_id=$1`, [businessA]);
  check('profile values persist while legacy GST collection remains disabled',
    savedSettings.rows[0].abn === settingsA.abn
      && savedSettings.rows[0].contact_email === settingsA.contact_email
      && savedSettings.rows[0].gst_registered === false);
  const savedTax = await db.query(`SELECT registration_status,registration_details_verified,tax_collection_enabled FROM public.business_tax_registration_profiles WHERE business_id=$1 AND jurisdiction_code='AU' AND tax_type='GST'`, [businessA]);
  check('GST status is recorded but unverified and tax collection stays off',
    savedTax.rows.length === 1 && savedTax.rows[0].registration_status === 'not_registered'
      && !savedTax.rows[0].registration_details_verified && !savedTax.rows[0].tax_collection_enabled);

  const replayA = await asRole('service_role', null, createSql,
    [actorA,keyA,JSON.stringify(profileA),JSON.stringify(settingsA),JSON.stringify(gstA)]);
  check('same setup idempotency key replays the existing tenant',
    replayA.rows[0].result.status === 'replayed' && replayA.rows[0].result.business_id === businessA);
  check('idempotent replay leaves one tenant and one creation audit event',
    (await db.query('SELECT count(*)::int AS n FROM public.businesses WHERE id=$1',[businessA])).rows[0].n === 1
      && (await db.query(`SELECT count(*)::int AS n FROM public.business_audit_events WHERE business_id=$1 AND action='business_created'`,[businessA])).rows[0].n === 1);

  const auditJson = JSON.stringify((await db.query(`SELECT details FROM public.business_audit_events WHERE business_id=$1 AND action='business_created'`,[businessA])).rows[0].details);
  check('business creation audit records field names only and excludes ABN/contact values',
    !auditJson.includes(settingsA.abn) && !auditJson.includes(settingsA.contact_email)
      && auditJson.includes('legal_name') && auditJson.includes('business_address'));

  const profileB = {...profileA, legal_name:'Synthetic Tenant Beta', trading_name:'Beta Market'};
  const settingsB = {...settingsA, abn:null, contact_email:'owner@beta.invalid',state_region:'NSW'};
  const gstB = {registration_status:'registered',registration_effective_from:'2025-07-01'};
  const keyB = '63000000-0000-0000-0000-000000000002';
  const resultB = await asRole('service_role', null, createSql,
    [actorB,keyB,JSON.stringify(profileB),JSON.stringify(settingsB),JSON.stringify(gstB)]);
  const businessB = resultB.rows[0].result.business_id;
  const savedTaxB = (await db.query(`SELECT registration_status,registration_effective_from,registration_details_verified,tax_collection_enabled FROM public.business_tax_registration_profiles WHERE business_id=$1 AND jurisdiction_code='AU' AND tax_type='GST'`,[businessB])).rows[0];
  check('second tenant can record registered status/date without verification or tax activation',
    savedTaxB.registration_status === 'registered'
      && new Date(savedTaxB.registration_effective_from).toISOString().startsWith('2025-07-01')
      && !savedTaxB.registration_details_verified && !savedTaxB.tax_collection_enabled,
    JSON.stringify(savedTaxB));
  check('new businesses retain stock posting disabled by existing defaults',
    (await db.query(`SELECT posting_enabled FROM public.business_inventory_settings WHERE business_id=$1`,[businessB])).rows[0].posting_enabled === false);

  const updateSql = `SELECT public.aamaz_update_business_profile($1::uuid,$2::uuid,$3::jsonb,$4::jsonb) AS result`;
  const adminUpdate = await asRole('service_role', null, updateSql,
    [adminA,tenantExisting,JSON.stringify({trading_name:'Synthetic Admin Update'}),JSON.stringify({contact_email:'new@tenant.invalid'})]);
  check('authorized Admin can update the existing tenant profile through the protected RPC',
    adminUpdate.rows[0].result.status === 'updated'
      && (await db.query(`SELECT trading_name FROM public.businesses WHERE id=$1`,[tenantExisting])).rows[0].trading_name === 'Synthetic Admin Update');
  const updateAudit = (await db.query(`SELECT details FROM public.business_audit_events WHERE business_id=$1 AND action='business_profile_updated' ORDER BY created_at DESC LIMIT 1`,[tenantExisting])).rows[0].details;
  check('profile update audit contains changed field names but not the submitted contact value',
    JSON.stringify(updateAudit).includes('trading_name') && JSON.stringify(updateAudit).includes('contact_email')
      && !JSON.stringify(updateAudit).includes('new@tenant.invalid'));

  await expectError('existing membership cannot create a second first business','service_role',null,createSql,'42501',
    [ownerExisting,'63000000-0000-0000-0000-000000000003',JSON.stringify(profileA),JSON.stringify(settingsA),JSON.stringify(gstA)]);
  await expectError('invalid ABN is rejected in the database function','service_role',null,createSql,'22023',
    [actorC,'63000000-0000-0000-0000-000000000004',JSON.stringify(profileA),JSON.stringify({...settingsA,abn:'12345678901'}),JSON.stringify(gstA)]);
  await expectError('invalid Australian region is rejected in the database function','service_role',null,createSql,'22023',
    [actorC,'63000000-0000-0000-0000-000000000005',JSON.stringify(profileA),JSON.stringify({...settingsA,abn:null,state_region:'Australia'}),JSON.stringify(gstA)]);
  await expectError('unauthorized Staff cannot update business profile','service_role',null,updateSql,'42501',
    [staffA,tenantExisting,JSON.stringify({legal_name:'Unauthorized'}),JSON.stringify({})]);
  await expectError('cross-tenant Owner cannot update another tenant profile','service_role',null,updateSql,'42501',
    [actorA,tenantExisting,JSON.stringify({legal_name:'Unauthorized'}),JSON.stringify({})]);
  await expectError('authenticated clients cannot directly call service-only creation RPC','authenticated',actorA,createSql,'42501',
    [actorA,'63000000-0000-0000-0000-000000000006',JSON.stringify(profileA),JSON.stringify(settingsA),JSON.stringify(gstA)]);

  const visibleA = await asRole('authenticated',actorA,'SELECT id FROM public.businesses ORDER BY id');
  const memberA = await asRole('authenticated',actorA,'SELECT business_id,role FROM public.business_memberships ORDER BY business_id');
  const settingsVisibleA = await asRole('authenticated',actorA,'SELECT business_id FROM public.business_settings');
  check('tenant RLS exposes only the newly created tenant, membership and settings to its Owner',
    visibleA.rows.length === 1 && visibleA.rows[0].id === businessA
      && memberA.rows.length === 1 && memberA.rows[0].business_id === businessA
      && settingsVisibleA.rows.length === 1 && settingsVisibleA.rows[0].business_id === businessA);
  const crossTenantRead = await asRole('authenticated',actorA,
    'SELECT id FROM public.businesses WHERE id=$1',[businessB]);
  check('cross-tenant business metadata is not visible', crossTenantRead.rows.length === 0);

  await db.exec(`SET ROLE authenticated`);
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[actorA]);
  await db.query(`UPDATE public.business_settings SET contact_email='updated@alpha.invalid' WHERE business_id=$1`,[businessA]);
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('request.jwt.claim.sub','',false)");
  const directAudit = (await db.query(`SELECT details FROM public.business_audit_events WHERE business_id=$1 AND action='business_settings_updated' ORDER BY id DESC LIMIT 1`,[businessA])).rows[0].details;
  check('direct authenticated settings updates retain RLS and write redacted field-name audit',
    JSON.stringify(directAudit).includes('contact_email') && !JSON.stringify(directAudit).includes('updated@alpha.invalid'));

  await expectError('invalid update fields such as direct GST activation are rejected','service_role',null,updateSql,'22023',
    [adminA,tenantExisting,JSON.stringify({gst_registered:true}),JSON.stringify({})]);
  console.log(`\n${passed} business setup database assertions passed.`);
} finally {
  await db.close();
}
