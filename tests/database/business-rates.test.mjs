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
const adminA = '20000000-0000-0000-0000-000000000004';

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
  let rateMigration = '';
  let taxMonitorMigration = '';
  for (const migration of migrations) {
    const source = await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8');
    if (migration === '202611070021_effective_dated_business_rates.sql') {
      rateMigration = source;
    } else if (migration === '202611090036_tax_registration_monitor.sql') {
      taxMonitorMigration = source;
    } else {
      await db.exec(source);
    }
  }
  check('base migrations apply to disposable PostgreSQL before the effective-dated rate migration', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),
      ('${ownerB}','owner-b@test.invalid',now()),
      ('${staffA}','staff-a@test.invalid',now()),
      ('${adminA}','admin-a@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessB}','Synthetic Rates B',true);
    INSERT INTO public.business_settings(business_id,gst_rate) VALUES ('${businessB}',0.075);
  `);
  await db.exec(rateMigration);
  await db.exec(taxMonitorMigration);
  check('effective-dated rate migration applies to an existing business with history to preserve', true);

  await db.exec(`
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic Rates A',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}');
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessA}','${staffA}','staff',true),
      ('${businessA}','${adminA}','admin',true),
      ('${businessB}','${ownerB}','owner',true);
  `);

  const acl = (await db.query(`
    SELECT has_table_privilege('anon','public.business_rate_versions','SELECT') AS anon_select,
      has_table_privilege('authenticated','public.business_rate_versions','SELECT') AS auth_select,
      has_column_privilege('authenticated','public.business_rate_versions','rate_key','INSERT') AS auth_insert,
      has_table_privilege('authenticated','public.business_rate_versions','UPDATE') AS auth_update,
      has_table_privilege('authenticated','public.business_rate_versions','DELETE') AS auth_delete
  `)).rows[0];
  check('rates are unavailable anonymously and authenticated history is insert-only',
    !acl.anon_select && acl.auth_select && acl.auth_insert && !acl.auth_update && !acl.auth_delete);

  const defaults = await asUser('authenticated', ownerA,
    `SELECT rate_key,rate_value::text AS value,rate_unit FROM public.business_rate_versions
     WHERE business_id=$1 ORDER BY rate_key`, [businessA]);
  const defaultRows = Object.fromEntries(defaults.rows.map(row => [row.rate_key, row]));
  check('new business receives all eight confirmed baseline assumptions', defaults.rows.length === 8);
  check('GST baseline is exactly 10 percent for taxable supplies',
    defaultRows['gst.taxable'].value === '0.100000' && defaultRows['gst.taxable'].rate_unit === 'fraction');
  const preservedGst = await asUser('authenticated', ownerB,
    `SELECT rate_value::text AS value FROM public.business_rate_versions
     WHERE business_id=$1 AND rate_key='gst.taxable' AND supersedes_rate_id IS NULL`, [businessB]);
  check('migration preserves the existing legacy GST value as the initial version',
    preservedGst.rows.length === 1 && preservedGst.rows[0].value === '0.075000');
  check('filament estimates match the supplied PLA, PETG, TPU and ABS defaults',
    ['material.pla','material.petg','material.tpu','material.abs'].map(key => defaultRows[key].value).join(',') ===
      '35.000000,38.000000,40.000000,45.000000');
  check('electricity, printer draw and optional labour defaults have explicit units',
    defaultRows['electricity.tariff'].value === '0.190000'
      && defaultRows['electricity.tariff'].rate_unit === 'AUD/kWh'
      && defaultRows['printer.power'].value === '0.100000'
      && defaultRows['printer.power'].rate_unit === 'kW'
      && defaultRows['labour.hourly'].value === '30.000000'
      && defaultRows['labour.hourly'].rate_unit === 'AUD/hour');

  const safeDefaults = await asUser('authenticated', ownerA,
    `SELECT gst_registered,gst_rate::text AS legacy_rate FROM public.business_settings WHERE business_id=$1`, [businessA]);
  check('new business settings default to not registered and GST rate is not an activation flag',
    safeDefaults.rows[0].gst_registered === false && safeDefaults.rows[0].legacy_rate === '0.0000');
  const rules = await asUser('authenticated', ownerA,
    `SELECT standard_threshold::text AS standard_threshold,nonprofit_threshold::text AS nonprofit_threshold,
      taxable_rate::text AS taxable_rate FROM public.tax_jurisdiction_rule_versions
     WHERE jurisdiction_code='AU' AND tax_type='GST'`, []);
  check('Australian GST legal thresholds/rate are in an effective-dated jurisdiction rule pack',
    rules.rows.length === 1 && rules.rows[0].standard_threshold === '75000.00'
      && rules.rows[0].nonprofit_threshold === '150000.00' && rules.rows[0].taxable_rate === '0.100000');

  const own = await asUser('authenticated', ownerA,
    `SELECT count(*)::integer AS count FROM public.business_rate_versions WHERE business_id=$1`, [businessA]);
  const cross = await asUser('authenticated', ownerA,
    `SELECT count(*)::integer AS count FROM public.business_rate_versions WHERE business_id=$1`, [businessB]);
  check('rate history is business scoped by RLS', own.rows[0].count === 8 && cross.rows[0].count === 0);
  const staffRead = await asUser('authenticated', staffA,
    `SELECT count(*)::integer AS count FROM public.business_rate_versions WHERE business_id=$1`, [businessA]);
  check('members with business-configuration view access can review history', staffRead.rows[0].count === 8);

  await expectError('staff cannot insert rate versions without configuration edit permission','authenticated',staffA,
    `INSERT INTO public.business_rate_versions(business_id,rate_key,rate_value,effective_on,reason,idempotency_key)
     VALUES ('${businessA}','material.pla',36,CURRENT_DATE+30,'Synthetic change','staff-rate-attempt')`, '42501');
  await db.query(`INSERT INTO public.business_member_permissions(
      business_id,membership_id,module_key,can_view,can_create,can_edit,can_delete,can_approve
    ) SELECT '${businessA}',id,'business_configuration',false,false,true,false,false
      FROM public.business_memberships WHERE business_id='${businessA}' AND user_id='${adminA}'`);
  await expectError('edit permission without view permission cannot create rate history','authenticated',adminA,
    `INSERT INTO public.business_rate_versions(business_id,rate_key,rate_value,effective_on,reason,idempotency_key)
     VALUES ('${businessA}','material.pla',36,CURRENT_DATE+30,'Synthetic change','edit-only-rate-attempt')`, '42501');
  await expectError('owner cannot insert a version into another tenant','authenticated',ownerA,
    `INSERT INTO public.business_rate_versions(business_id,rate_key,rate_value,effective_on,reason,idempotency_key)
     VALUES ('${businessB}','material.pla',36,CURRENT_DATE+30,'Synthetic change','cross-tenant-rate-attempt')`, '42501');
  await expectError('database rejects an out-of-range GST rate','authenticated',ownerA,
    `INSERT INTO public.business_rate_versions(business_id,rate_key,rate_value,effective_on,reason,idempotency_key)
     VALUES ('${businessA}','gst.taxable',1.000001,CURRENT_DATE+30,'Synthetic GST change','bad-gst-rate')`, '23514');
  await expectError('rate units cannot be supplied or changed by authenticated clients','authenticated',ownerA,
    `INSERT INTO public.business_rate_versions(business_id,rate_key,rate_value,rate_unit,effective_on,reason,idempotency_key)
     VALUES ('${businessA}','material.pla',36,'AUD/hour',CURRENT_DATE+30,'Synthetic unit test','unit-change')`, '42501');

  const created = await asUser('authenticated', ownerA,
    `INSERT INTO public.business_rate_versions(
       business_id,rate_key,rate_value,effective_on,reason,idempotency_key
     ) VALUES ($1,'material.pla','35.123456',CURRENT_DATE+60,'Synthetic exact rate','rates-save-001')
     RETURNING id,rate_value::text AS value,rate_unit,created_by`, [businessA]);
  const parentId = created.rows[0].id;
  check('owner creates a six-decimal rate with exact value, derived unit and verified actor',
    created.rows[0].value === '35.123456' && created.rows[0].rate_unit === 'AUD/kg'
      && created.rows[0].created_by === ownerA);

  const replay = await asUser('authenticated', ownerA,
    `INSERT INTO public.business_rate_versions(
       business_id,rate_key,rate_value,effective_on,reason,idempotency_key
     ) VALUES ($1,'material.petg',1,CURRENT_DATE+70,'Synthetic replay','rates-save-001')
     RETURNING id`, [businessA]).catch(error => error.code);
  check('idempotency key cannot be reused for different rate content', replay === '23505');

  const correction = await asUser('authenticated', ownerA,
    `INSERT INTO public.business_rate_versions(
       business_id,rate_key,rate_value,effective_on,reason,supersedes_rate_id,idempotency_key
     ) VALUES ($1,'material.pla','36.000001',CURRENT_DATE+60,'Synthetic correction',$2,'rates-correction-001')
     RETURNING id,rate_value::text AS value,supersedes_rate_id`, [businessA,parentId]);
  const correctionId = correction.rows[0].id;
  check('correction appends a linked rate row without editing the previous version',
    correction.rows[0].value === '36.000001' && correction.rows[0].supersedes_rate_id === parentId);
  await expectError('a rate correction cannot change its effective date','authenticated',ownerA,
    `INSERT INTO public.business_rate_versions(
       business_id,rate_key,rate_value,effective_on,reason,supersedes_rate_id,idempotency_key
     ) VALUES ('${businessA}','material.pla',37,CURRENT_DATE+61,'Synthetic bad correction','${correctionId}','rates-bad-date')`, '23514');
  await expectError('one version cannot be corrected more than once','authenticated',ownerA,
    `INSERT INTO public.business_rate_versions(
       business_id,rate_key,rate_value,effective_on,reason,supersedes_rate_id,idempotency_key
     ) VALUES ('${businessA}','material.pla',37,CURRENT_DATE+60,'Synthetic branch correction','${parentId}','rates-bad-branch')`, '23505');
  await expectError('rate history cannot be updated in place','authenticated',ownerA,
    `UPDATE public.business_rate_versions SET rate_value=1 WHERE id=$1`, '42501', [parentId]);
  await expectError('rate history cannot be deleted','authenticated',ownerA,
    `DELETE FROM public.business_rate_versions WHERE id=$1`, '42501', [parentId]);

  const audit = await asUser('authenticated', ownerA,
    `SELECT actor_user_id,action,details->>'rate_value' AS value,details->>'effective_on' AS effective_on
     FROM public.business_audit_events
     WHERE business_id=$1 AND entity_type='business_rate_version' AND entity_id=$2`, [businessA,correctionId]);
  check('rate correction creates a transactional actor/value/effective-date audit record',
    audit.rows.length === 1 && audit.rows[0].actor_user_id === ownerA
      && audit.rows[0].action === 'business_rate_version_corrected'
      && audit.rows[0].value === '36.000001');

  await expectError('legacy unversioned GST setting is protected from direct changes','authenticated',ownerA,
    `UPDATE public.business_settings SET gst_rate=0.15 WHERE business_id=$1`, '42501', [businessA]);
  const noPostings = await db.query(`
    SELECT (SELECT count(*) FROM public.business_stock_movements WHERE business_id=$1)::integer AS stock_count,
      (SELECT count(*) FROM public.business_journal_drafts WHERE business_id=$1)::integer AS journal_count
  `, [businessA]);
  check('rate creation and correction create no stock movements or accounting drafts',
    noPostings.rows[0].stock_count === 0 && noPostings.rows[0].journal_count === 0);

  await db.exec(`
    CREATE FUNCTION public.aamaz_test_reject_rate_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.entity_type = 'business_rate_version' THEN
        RAISE EXCEPTION 'synthetic audit failure' USING ERRCODE = '23514';
      END IF;
      RETURN NEW;
    END;
    $$;
    CREATE TRIGGER trg_test_reject_rate_audit
    BEFORE INSERT ON public.business_audit_events
    FOR EACH ROW EXECUTE FUNCTION public.aamaz_test_reject_rate_audit();
  `);
  await expectError('audit failure rolls back the complete rate creation','authenticated',ownerA,
    `INSERT INTO public.business_rate_versions(
       business_id,rate_key,rate_value,effective_on,reason,idempotency_key
     ) VALUES ('${businessA}','material.petg',39,CURRENT_DATE+90,'Synthetic audit rollback','audit-failure-rate')`, '23514');
  const rolledBack = await db.query(`SELECT count(*)::integer AS count FROM public.business_rate_versions
    WHERE business_id=$1 AND idempotency_key='audit-failure-rate'`, [businessA]);
  check('failed rate audit leaves no configuration version behind', rolledBack.rows[0].count === 0);

  console.log(`Completed ${passed} business-rate database assertions.`);
} finally {
  await db.close();
}
