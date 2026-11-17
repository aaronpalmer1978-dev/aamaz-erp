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
  try { return await db.query(sql, params); }
  finally {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claim.sub', '', false)");
  }
}

async function expectError(name, role, userId, sql, params, code) {
  let actual;
  try { await asUser(role, userId, sql, params); }
  catch (error) { actual = error.code; }
  check(name, actual === code);
}

const businessA = '10000000-0000-0000-0000-000000000001';
const businessB = '10000000-0000-0000-0000-000000000002';
const ownerA = '20000000-0000-0000-0000-000000000001';
const ownerB = '20000000-0000-0000-0000-000000000002';
const staffA = '20000000-0000-0000-0000-000000000003';
const productA = '30000000-0000-0000-0000-000000000001';
const productB = '30000000-0000-0000-0000-000000000002';

const saveSql = `SELECT public.aamaz_save_business_product_price(
  $1::uuid,$2::uuid,CURRENT_DATE,$3::numeric,$4::text,$5::text,$6::numeric,
  $7::numeric,$8::jsonb,$9::text,$10::text
) AS result`;
const saveArgs = (business, product, amount, taxClass, method, percent, key, reason = 'Synthetic price approval', snapshot = { 'material.pla': { rate_value: '40.000000' } }) => [
  business, product, amount, taxClass, method, percent, '4.103800', JSON.stringify(snapshot), reason, key,
];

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
  check('product price schema applies after all ERP migrations', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),
      ('${ownerB}','owner-b@test.invalid',now()),
      ('${staffA}','staff-a@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic Price Business A',true),
      ('${businessB}','Synthetic Price Business B',true);
    INSERT INTO public.business_settings(business_id,gst_registered) VALUES
      ('${businessA}',false),('${businessB}',false);
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessA}','${staffA}','staff',true),
      ('${businessB}','${ownerB}','owner',true);
    INSERT INTO public.business_products(business_id,id,sku,product_name) VALUES
      ('${businessA}','${productA}','SYN-PRICE-A','Synthetic price product A'),
      ('${businessB}','${productB}','SYN-PRICE-B','Synthetic price product B');
  `);
  for (const [businessId, ownerId] of [[businessA, ownerA], [businessB, ownerB]]) {
    await asUser('authenticated', ownerId, `
      INSERT INTO public.business_tax_registration_profiles(
        business_id,jurisdiction_code,tax_type,registration_status,entity_classification,
        registration_reference,registration_effective_from,registration_details_verified,
        verification_reference,tax_collection_enabled,activation_reason,group_scope_status,
        registration_triggers
      ) VALUES ($1,'AU','GST','registered','standard','SYNTHETIC-REG',CURRENT_DATE,
        true,'Synthetic authority verification',true,'Synthetic tax-price test setup',
        'standalone_confirmed','{"taxi_or_ride_sourcing":"no","fuel_tax_credit_claim":"no"}'::jsonb)
    `, [businessId]);
  }

  const acl = (await db.query(`
    SELECT has_table_privilege('anon','public.business_product_price_versions','SELECT') AS anon_read,
      has_table_privilege('authenticated','public.business_product_price_versions','SELECT') AS auth_read,
      has_table_privilege('authenticated','public.business_product_price_versions','INSERT') AS auth_insert,
      has_table_privilege('authenticated','public.business_product_price_versions','UPDATE') AS auth_update,
      has_table_privilege('authenticated','public.business_product_price_versions','DELETE') AS auth_delete,
      has_function_privilege('anon','public.aamaz_save_business_product_price(uuid,uuid,date,numeric,text,text,numeric,numeric,jsonb,text,text)','EXECUTE') AS anon_save,
      has_function_privilege('authenticated','public.aamaz_save_business_product_price(uuid,uuid,date,numeric,text,text,numeric,numeric,jsonb,text,text)','EXECUTE') AS auth_save,
      has_function_privilege('anon','public.aamaz_list_business_product_price_history(uuid,uuid,integer)','EXECUTE') AS anon_history,
      has_function_privilege('authenticated','public.aamaz_list_business_product_price_history(uuid,uuid,integer)','EXECUTE') AS auth_history
  `)).rows[0];
  check('price history is authenticated read-only and saved only through authenticated RPC',
    !acl.anon_read && acl.auth_read && !acl.auth_insert && !acl.auth_update && !acl.auth_delete
      && !acl.anon_save && acl.auth_save && !acl.anon_history && acl.auth_history);

  const created = await asUser('authenticated', ownerA, saveSql,
    saveArgs(businessA, productA, '9.03', 'taxable', 'target_margin', '50', 'price-001'));
  const price = created.rows[0].result.price;
  check('owner creates current-SKU price with effective taxable GST snapshot',
    price.price_inclusive === '9.03' && price.tax_class === 'taxable'
      && price.gst_registered === true && price.gst_rate === '0.100000');
  check('created price records actor and selected costing basis',
    price.pricing_method === 'target_margin' && price.pricing_percentage === '50.0000'
      && price.unit_cost_estimate === '4.103800' && price.rate_snapshot['material.pla'].rate_value === '40.000000');

  const replay = await asUser('authenticated', ownerA, saveSql,
    saveArgs(businessA, productA, '9.03', 'taxable', 'target_margin', '50', 'price-001'));
  check('same idempotency key and content replays the existing price version',
    replay.rows[0].result.replayed === true && replay.rows[0].result.price.id === price.id);
  await expectError('idempotency key cannot be reused for different price content','authenticated',ownerA,
    saveSql,saveArgs(businessA,productA,'9.04','taxable','target_margin','50','price-001'),'23505');

  const corrected = await asUser('authenticated', ownerA, saveSql,
    saveArgs(businessA, productA, '9.50', 'taxable', 'manual', null, 'price-002', 'Corrected market price', {}));
  check('same-day price change appends a linked correction and preserves prior version',
    corrected.rows[0].result.price.supersedes_price_id === price.id
      && corrected.rows[0].result.price.id !== price.id);
  const effective = await asUser('authenticated', ownerA,
    `SELECT public.aamaz_get_effective_business_product_price($1::uuid,$2::uuid,CURRENT_DATE) AS result`,
    [businessA, productA]);
  check('effective-price lookup returns the unsuperseded same-day price',
    effective.rows[0].result.id === corrected.rows[0].result.price.id
      && effective.rows[0].result.price_inclusive === '9.50');

  const exempt = await asUser('authenticated', ownerA, saveSql,
    saveArgs(businessA, productA, '7.00', 'gst_free', 'manual', null, 'price-003', 'Synthetic GST-free price', {}));
  check('non-taxable classification stores no GST rate while retaining inclusive shelf price',
    exempt.rows[0].result.price.gst_rate === '0.000000'
      && exempt.rows[0].result.price.tax_class === 'gst_free');
  const history = await asUser('authenticated', ownerA,
    `SELECT public.aamaz_list_business_product_price_history($1::uuid,$2::uuid,20) AS result`,
    [businessA,productA]);
  check('price history API returns immutable price/tax versions as exact decimal strings',
    history.rows[0].result.prices.length === 3
      && history.rows[0].result.prices.some(row => row.price_inclusive === '9.50' && row.reason === 'Corrected market price')
      && history.rows[0].result.prices.every(row => typeof row.price_inclusive === 'string' && typeof row.gst_rate === 'string'));
  const staffHistory = await asUser('authenticated', staffA,
    `SELECT public.aamaz_list_business_product_price_history($1::uuid,$2::uuid,20) AS result`,
    [businessA,productA]);
  check('inventory viewers can read only their own price history',staffHistory.rows[0].result.prices.length===3);
  await expectError('staff cannot save prices without product edit permission','authenticated',staffA,
    saveSql,saveArgs(businessA,productA,'9.00','taxable','manual',null,'staff-price'),'42501');
  await expectError('business A cannot save a price against another tenant product','authenticated',ownerA,
    saveSql,saveArgs(businessA,productB,'9.00','taxable','manual',null,'cross-product-price'),'P0002');
  await expectError('out-of-business effective-price lookup is denied','authenticated',ownerA,
    `SELECT public.aamaz_get_effective_business_product_price($1::uuid,$2::uuid,CURRENT_DATE)`,
    [businessB,productB],'42501');
  await expectError('out-of-business price history is denied','authenticated',ownerA,
    `SELECT public.aamaz_list_business_product_price_history($1::uuid,$2::uuid,20)`,
    [businessB,productB],'42501');

  await expectError('price RPC rejects more than two monetary decimal places','authenticated',ownerA,
    saveSql,saveArgs(businessA,productA,'8.001','taxable','manual',null,'bad-precision'),'22023');
  await expectError('price RPC rejects backdated price changes','authenticated',ownerA,
    `SELECT public.aamaz_save_business_product_price($1::uuid,$2::uuid,CURRENT_DATE-1,9.00,'taxable','manual',NULL,NULL,'{}'::jsonb,'Old price','backdated-price')`,
    [businessA,productA],'22023');
  await expectError('price rows cannot be inserted directly by authenticated clients','authenticated',ownerA,
    `INSERT INTO public.business_product_price_versions(business_id,product_id,effective_on,price_inclusive,tax_class,gst_registered,gst_rate,pricing_method,reason,idempotency_key,request_fingerprint)
     VALUES ($1,$2,CURRENT_DATE,8,'taxable',true,.1,'manual','Direct insert','direct-price',md5('x'))`,
    [businessA,productA],'42501');
  await expectError('price history cannot be updated in place','authenticated',ownerA,
    `UPDATE public.business_product_price_versions SET price_inclusive=1 WHERE id=$1`,[price.id],'42501');
  await expectError('price history cannot be deleted','authenticated',ownerA,
    `DELETE FROM public.business_product_price_versions WHERE id=$1`,[price.id],'42501');

  const audit = await asUser('authenticated', ownerA,
    `SELECT actor_user_id,action,details->>'price_inclusive' AS amount,details->>'reason' AS reason
     FROM public.business_audit_events WHERE business_id=$1 AND entity_type='product_price' AND entity_id=$2`,
    [businessA,corrected.rows[0].result.price.id]);
  check('correction is atomically audited with actor, amount and reason',
    audit.rows.length === 1 && audit.rows[0].actor_user_id === ownerA
      && audit.rows[0].action === 'product_price_revised'
      && audit.rows[0].amount === '9.50' && audit.rows[0].reason === 'Corrected market price');

  await db.exec(`
    CREATE FUNCTION public.aamaz_test_reject_product_price_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.entity_type='product_price' THEN RAISE EXCEPTION 'synthetic audit failure' USING ERRCODE='23514'; END IF;
      RETURN NEW;
    END;
    $$;
    CREATE TRIGGER trg_test_reject_product_price_audit BEFORE INSERT ON public.business_audit_events
    FOR EACH ROW EXECUTE FUNCTION public.aamaz_test_reject_product_price_audit();
  `);
  await expectError('audit failure rolls back product price insertion','authenticated',ownerA,
    saveSql,saveArgs(businessA,productA,'10.00','taxable','manual',null,'audit-price','Audit rollback',{}),'23514');
  const rollback = await db.query(`SELECT count(*)::integer AS count FROM public.business_product_price_versions
    WHERE business_id=$1 AND idempotency_key='audit-price'`,[businessA]);
  check('failed audit leaves no saved price or consumed idempotency key',rollback.rows[0].count===0);

  const postings = await db.query(`
    SELECT (SELECT count(*) FROM public.business_stock_movements WHERE business_id=$1)::integer AS movements,
      (SELECT count(*) FROM public.business_journal_drafts WHERE business_id=$1)::integer AS journals
  `,[businessA]);
  check('saving prices changes no stock movements or accounting drafts',
    postings.rows[0].movements===0 && postings.rows[0].journals===0);

  const ownerCrossRead = await asUser('authenticated', ownerA,
    `SELECT count(*)::integer AS count FROM public.business_product_price_versions WHERE business_id=$1`,[businessB]);
  check('price history reads remain tenant-scoped by RLS',ownerCrossRead.rows[0].count===0);

  console.log(`Completed ${passed} product-price database assertions.`);
} finally { await db.close(); }
