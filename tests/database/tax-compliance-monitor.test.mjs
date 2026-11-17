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
  check(`${name} (actual SQLSTATE ${actual ?? 'none'})`, actual === code);
}

const businessA = '10000000-0000-0000-0000-000000000001';
const businessB = '10000000-0000-0000-0000-000000000002';
const ownerA = '20000000-0000-0000-0000-000000000001';
const ownerB = '20000000-0000-0000-0000-000000000002';
const staffA = '20000000-0000-0000-0000-000000000003';
const productA = '30000000-0000-0000-0000-000000000001';
let profileA;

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
  check('all migrations through tax monitor apply to disposable PostgreSQL', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@tax.invalid',now()),
      ('${ownerB}','owner-b@tax.invalid',now()),
      ('${staffA}','staff-a@tax.invalid',now());
    INSERT INTO public.businesses(id,legal_name,country_code,is_active) VALUES
      ('${businessA}','Synthetic AU tenant','AU',true),
      ('${businessB}','Synthetic NZ tenant','NZ',true);
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessA}','${staffA}','staff',true),
      ('${businessB}','${ownerB}','owner',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_products(id,business_id,sku,product_name) VALUES
      ('${productA}','${businessA}','SYN-001','Synthetic test product');
  `);

  const status = await asUser('authenticated', ownerA,
    `SELECT gst_registered,gst_rate::text AS legacy_rate FROM public.business_settings WHERE business_id=$1`, [businessA]);
  check('new tenant registration is off by default and has no legacy GST rate activation',
    status.rows[0].gst_registered === false && status.rows[0].legacy_rate === '0.0000');
  const auRates = await asUser('authenticated', ownerA,
    `SELECT rate_value::text AS value FROM public.business_rate_versions
      WHERE business_id=$1 AND rate_key='gst.taxable'`, [businessA]);
  check('Australian jurisdiction rate is available as configuration while registration remains off',
    auRates.rows.length === 1 && auRates.rows[0].value === '0.100000');
  const nzRates = await asUser('authenticated', ownerB,
    `SELECT count(*)::integer AS count FROM public.business_rate_versions
      WHERE business_id=$1 AND rate_key='gst.taxable'`, [businessB]);
  check('non-Australian tenant does not receive the AU GST rate pack', nzRates.rows[0].count === 0);

  const rules = await asUser('authenticated', ownerA,
    `SELECT standard_threshold::text AS standard_threshold,
      nonprofit_threshold::text AS nonprofit_threshold,taxable_rate::text AS taxable_rate,
      required_activity_triggers
     FROM public.tax_jurisdiction_rule_versions WHERE jurisdiction_code='AU' AND tax_type='GST'`);
  check('AU GST thresholds, rate, and special activity triggers are stored in a sourced rule version',
    rules.rows.length === 1 && rules.rows[0].standard_threshold === '75000.00'
      && rules.rows[0].nonprofit_threshold === '150000.00'
      && rules.rows[0].taxable_rate === '0.100000'
      && rules.rows[0].required_activity_triggers.includes('taxi_or_ride_sourcing'));

  const createdProfile = await asUser('authenticated', ownerA, `
    INSERT INTO public.business_tax_registration_profiles(
      business_id,jurisdiction_code,tax_type,registration_status,entity_classification,
      registration_details_verified,tax_collection_enabled,group_scope_status,registration_triggers
    ) VALUES ($1,'AU','GST','not_registered','unknown',false,false,'unknown',
      '{"taxi_or_ride_sourcing":"unknown","fuel_tax_credit_claim":"unknown"}'::jsonb)
    RETURNING id
  `, [businessA]);
  profileA = createdProfile.rows[0].id;
  const seededPolicy = await asUser('authenticated', ownerA,
    `SELECT profile_id,early_warning_amount,early_warning_fraction
      FROM public.business_tax_monitoring_policies WHERE business_id=$1 AND profile_id=$2`, [businessA,profileA]);
  check('new tax profile gets a separate unset warning policy',
    seededPolicy.rows.length === 1 && seededPolicy.rows[0].early_warning_amount === null
      && seededPolicy.rows[0].early_warning_fraction === null);

  const staffChange = await asUser('authenticated', staffA,
    `UPDATE public.business_tax_registration_profiles SET entity_classification='standard' WHERE id=$1 RETURNING id`, [profileA]);
  check('staff cannot change the tenant tax registration profile', staffChange.rows.length === 0);
  const crossTenant = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_tax_registration_profiles WHERE business_id=$1`, [businessB]);
  check('owner cannot read another tenant registration profile', crossTenant.rows.length === 0);
  await expectError('unverified profile cannot enable collection','authenticated',ownerA,
    `UPDATE public.business_tax_registration_profiles SET tax_collection_enabled=true WHERE id=$1`, '23514', [profileA]);
  await expectError('legacy GST flag cannot activate collection without verified registration','authenticated',ownerA,
    `UPDATE public.business_settings SET gst_registered=true WHERE business_id=$1`, '42501', [businessA]);

  const preview = await asUser('authenticated', ownerA, `
    SELECT public.aamaz_save_business_product_price(
      $1,$2,CURRENT_DATE,12.00,'taxable','manual',NULL,4.00,'{}'::jsonb,
      'Synthetic unregistered price','synthetic-unregistered-price'
    ) AS result
  `, [businessA,productA]);
  check('product price remains non-GST while the tenant is not registered',
    preview.rows[0].result.price.gst_registered === false
      && preview.rows[0].result.price.gst_rate === '0.000000');

  await asUser('authenticated', ownerA, `
    UPDATE public.business_tax_registration_profiles SET
      registration_status='registered',entity_classification='standard',
      registration_reference='SYNTHETIC-REG',registration_effective_from=CURRENT_DATE-1,
      registration_details_verified=true,verification_reference='Synthetic authority check',
      tax_collection_enabled=true,activation_reason='Synthetic verified activation',
      group_scope_status='standalone_confirmed',
      registration_triggers='{"taxi_or_ride_sourcing":"no","fuel_tax_credit_claim":"no"}'::jsonb
    WHERE id=$1
  `, [profileA]);
  const active = await asUser('authenticated', ownerA,
    `SELECT public.aamaz_is_business_tax_collection_active($1,CURRENT_DATE) AS active,
      public.aamaz_is_business_tax_collection_active($1,CURRENT_DATE-2) AS before_effective`, [businessA]);
  check('collection status is true only for verified effective dates',
    active.rows[0].active === true && active.rows[0].before_effective === false);
  const synced = await asUser('authenticated', ownerA,
    `SELECT gst_registered FROM public.business_settings WHERE business_id=$1`, [businessA]);
  check('legacy compatibility flag is synchronized only after explicit verified activation', synced.rows[0].gst_registered === true);

  const taxable = await asUser('authenticated', ownerA, `
    SELECT public.aamaz_save_business_product_price(
      $1,$2,CURRENT_DATE,12.00,'taxable','manual',NULL,4.00,'{}'::jsonb,
      'Synthetic registered price','synthetic-registered-price'
    ) AS result
  `, [businessA,productA]);
  check('effective verified activation is captured on the immutable price snapshot',
    taxable.rows[0].result.price.gst_registered === true
      && taxable.rows[0].result.price.gst_rate === '0.100000');

  const audits = await asUser('authenticated', ownerA,
    `SELECT count(*)::integer AS count FROM public.business_audit_events
      WHERE business_id=$1 AND entity_type='business_tax_registration_profile'
        AND entity_id=$2 AND action='tax_configuration_updated'`, [businessA,profileA]);
  check('registration verification and activation are audited', audits.rows[0].count === 1);
  const noPosts = await asUser('authenticated', ownerA, `
    SELECT (SELECT count(*) FROM public.business_stock_movements WHERE business_id=$1)::integer AS stock_count,
      (SELECT count(*) FROM public.business_journal_drafts WHERE business_id=$1)::integer AS journal_count
  `, [businessA]);
  check('tax registration configuration and monitoring setup create no stock or journal rows',
    noPosts.rows[0].stock_count === 0 && noPosts.rows[0].journal_count === 0);

  await expectError('tenant users cannot insert unverified turnover facts directly','authenticated',ownerA,
    `INSERT INTO public.business_tax_turnover_evidence(
      business_id,profile_id,source_type,source_entity_id,source_line_id,supply_date,value_ex_gst,tax_classification
    ) VALUES ($1,$2,'manual',$3,$4,CURRENT_DATE,100,'taxable')`, '42501',
    [businessA,profileA,'50000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000002']);

  console.log(`Completed ${passed} tax-compliance database assertions.`);
} finally {
  await db.close();
}
