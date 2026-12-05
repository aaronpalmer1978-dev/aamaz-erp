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
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [userId])
  try { return await db.query(sql, params) }
  finally {
    await db.exec('RESET ROLE')
    await db.query("SELECT set_config('request.jwt.claim.sub','',false)")
  }
}

async function expectError(name, role, userId, sql, params, code) {
  let actual
  try { await asUser(role, userId, sql, params) }
  catch (error) { actual = error.code }
  check(name, actual === code)
}

async function withManifestOverride({ missing = false, digest, bytes }, callback) {
  const original = (await db.query(`
    SELECT manifest_version,canonical_sha256,canonical_bytes
    FROM public.core_currency_manifest_versions WHERE manifest_version='1.0.0'
  `)).rows[0]
  assert.ok(original, 'pinned Core manifest row exists before synthetic mutation')
  await db.exec('ALTER TABLE public.core_currency_manifest_versions DISABLE TRIGGER core_currency_manifest_versions_immutable')
  if (missing) {
    await db.query("DELETE FROM public.core_currency_manifest_versions WHERE manifest_version='1.0.0'")
  } else {
    await db.query(`
      UPDATE public.core_currency_manifest_versions
      SET canonical_sha256=$1,canonical_bytes=$2 WHERE manifest_version='1.0.0'
    `, [digest ?? original.canonical_sha256, bytes ?? original.canonical_bytes])
  }
  await db.exec('ALTER TABLE public.core_currency_manifest_versions ENABLE TRIGGER core_currency_manifest_versions_immutable')
  try {
    await callback()
  } finally {
    await db.exec('ALTER TABLE public.core_currency_manifest_versions DISABLE TRIGGER core_currency_manifest_versions_immutable')
    await db.query("DELETE FROM public.core_currency_manifest_versions WHERE manifest_version='1.0.0'")
    await db.query(`
      INSERT INTO public.core_currency_manifest_versions(manifest_version,canonical_sha256,canonical_bytes)
      VALUES ($1,$2,$3)
    `, [original.manifest_version, original.canonical_sha256, original.canonical_bytes])
    await db.exec('ALTER TABLE public.core_currency_manifest_versions ENABLE TRIGGER core_currency_manifest_versions_immutable')
  }
}

const businessA = '10000000-0000-4000-8000-000000000001'
const businessB = '10000000-0000-4000-8000-000000000002'
const ownerA = '20000000-0000-4000-8000-000000000001'
const ownerB = '20000000-0000-4000-8000-000000000002'
const staffA = '20000000-0000-4000-8000-000000000003'
let serviceA
let serviceQuote
let serviceInternal
let serviceArchived
let serviceB
const saveSql = `SELECT public.aamaz_save_business_service_price(
  $1::uuid,$2::uuid,$3::date,$4::text,$5::text,$6::text
) AS result`

try {
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (id uuid PRIMARY KEY,email text,email_confirmed_at timestamptz);
    GRANT USAGE ON SCHEMA public TO anon,authenticated,service_role;
    GRANT USAGE ON SCHEMA auth TO anon,authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid
    $$;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon,authenticated;
  `)
  const migrations = (await readdir(path.join(repo, 'supabase', 'migrations')))
    .filter(name => name.endsWith('.sql')).sort()
  for (const migration of migrations) {
    await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'))
  }
  await db.exec('GRANT INSERT ON public.business_service_price_versions TO service_role')
  check('full committed migration chain through reserved Services 055 applies (049 excluded)', true)

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@synthetic.invalid',now()),
      ('${ownerB}','owner-b@synthetic.invalid',now()),
      ('${staffA}','staff-a@synthetic.invalid',now());
    INSERT INTO public.businesses(id,legal_name,currency_code,is_active) VALUES
      ('${businessA}','Synthetic Services A','AUD',true),
      ('${businessB}','Synthetic Services B','SGD',true);
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessA}','${staffA}','staff',true),
      ('${businessB}','${ownerB}','owner',true);
  `)
  const today = (await db.query('SELECT CURRENT_DATE::text AS today')).rows[0].today
  const yesterdayDate = new Date(`${today}T00:00:00Z`)
  yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1)
  const yesterday = yesterdayDate.toISOString().slice(0, 10)

  const createServiceSql = `INSERT INTO public.business_services(
    business_id,service_code,service_name,description,category,visibility,is_active
  ) VALUES ($1::uuid,$2::text,$3::text,$4::text,$5::text,$6::text,$7::boolean) RETURNING id`
  serviceA = (await asUser('authenticated', ownerA, createServiceSql, [businessA,'SYN-SVC-01','Synthetic repair','Zero cost service','Repairs','point_of_sale',true])).rows[0].id
  serviceQuote = (await asUser('authenticated', ownerA, createServiceSql, [businessA,'SYN-SVC-02','Quote assessment',null,'Repairs','point_of_sale',true])).rows[0].id
  serviceInternal = (await asUser('authenticated', ownerA, createServiceSql, [businessA,'SYN-SVC-03','Internal fitting',null,null,'internal',true])).rows[0].id
  serviceArchived = (await asUser('authenticated', ownerA, createServiceSql, [businessA,'SYN-SVC-04','Archived service',null,null,'point_of_sale',false])).rows[0].id
  serviceB = (await asUser('authenticated', ownerB, createServiceSql, [businessB,'SYN-SVC-01','Tenant B repair',null,'3D printing','point_of_sale',true])).rows[0].id
  check('same service code is unique only within each tenant', true)

  const visibleA = await asUser('authenticated', ownerA,
    `SELECT id,service_name FROM public.business_services WHERE business_id=$1::uuid ORDER BY service_name,id`, [businessA])
  const visibleB = await asUser('authenticated', ownerB,
    `SELECT id,service_name FROM public.business_services WHERE business_id=$1::uuid`, [businessB])
  check('tenant A cannot see tenant B services through direct PostgREST-style SELECT',
    visibleA.rows.length === 4 && !visibleA.rows.some(row => row.id === serviceB))
  check('tenant B only sees its own Services rows', visibleB.rows.length === 1 && visibleB.rows[0].id === serviceB)
  const staffRows = await asUser('authenticated', staffA,
    `SELECT id FROM public.business_services WHERE business_id=$1::uuid`, [businessA])
  check('staff gets only the existing inventory_products view grant', staffRows.rows.length === 4)

  await expectError('staff cannot create service without existing create grant','authenticated',staffA,
    createServiceSql,[ businessA,'SYN-SVC-06','Denied service',null,null,'internal',true ],'42501')
  // RLS returns an empty result for a foreign ID; it must not disclose existence.
  const foreignRows = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_services WHERE business_id=$1::uuid AND id=$2::uuid`,[businessA,serviceB])
  check('foreign service lookup returns no row to the other tenant',foreignRows.rows.length===0)
  await expectError('case-insensitive duplicate code conflicts within tenant','authenticated',ownerA,
    createServiceSql,[businessA,'syn-svc-01','Duplicate code',null,null,'internal',true],'23505')

  await asUser('authenticated',ownerA,
    `UPDATE public.business_services SET service_name='Updated synthetic repair' WHERE business_id=$1::uuid AND id=$2::uuid`,[businessA,serviceA])
  await expectError('service tenant identity cannot be reassigned','authenticated',ownerA,
    `UPDATE public.business_services SET business_id=$1::uuid WHERE business_id=$2::uuid AND id=$3::uuid`,[businessB,businessA,serviceA],'42501')
  const auditServices = await asUser('authenticated',ownerA,
    `SELECT action FROM public.business_audit_events WHERE business_id=$1::uuid AND entity_type='service' ORDER BY id`,[businessA])
  check('service create and update audit rows are atomic and tenant scoped',auditServices.rows.length===5)

  const first = await asUser('authenticated',ownerA,saveSql,[businessA,serviceA,today,'0.00','Initial synthetic free price','synthetic-free-001'])
  const firstPrice = first.rows[0].result.price
  check('fixed free price records AUD scale 2 as an immutable snapshot',
    firstPrice.amount==='0.00' && firstPrice.currency_code==='AUD' && firstPrice.currency_scale===2 && first.rows[0].result.replayed===false)
  const replay = await asUser('authenticated',ownerA,saveSql,[businessA,serviceA,today,'0.00','Initial synthetic free price','synthetic-free-001'])
  check('same idempotency key and request replays the original price',
    replay.rows[0].result.replayed===true && replay.rows[0].result.price.id===firstPrice.id)
  const revision = await asUser('authenticated',ownerA,saveSql,[businessA,serviceA,today,'0.00','Approved synthetic revision','synthetic-free-002'])
  check('same-date price correction appends an immutable linked revision',
    revision.rows[0].result.replayed===false
      && revision.rows[0].result.price.supersedes_price_id===firstPrice.id
      && revision.rows[0].result.price.id!==firstPrice.id)
  await expectError('same idempotency key with changed content conflicts','authenticated',ownerA,
    saveSql,[businessA,serviceA,today,'1.00','Changed synthetic price','synthetic-free-001'],'23505')
  await expectError('extra decimal precision is denied','authenticated',ownerA,
    saveSql,[businessA,serviceA,today,'1.001','Invalid precision','synthetic-precision-001'],'22023')
  await expectError('exponent amount representation is denied at the RPC boundary','authenticated',ownerA,
    saveSql,[businessA,serviceA,today,'1e2','Invalid exponent','synthetic-exponent-001'],'22023')
  await expectError('negative service price is denied','authenticated',ownerA,
    saveSql,[businessA,serviceA,today,'-1.00','Invalid negative','synthetic-negative-001'],'22023')
  await expectError('backdated service price is denied','authenticated',ownerA,
    saveSql,[businessA,serviceA,yesterday,'1.00','Backdated synthetic','synthetic-backdated-001'],'22023')
  await expectError('staff cannot write service price without existing edit grant','authenticated',staffA,
    saveSql,[businessA,serviceA,today,'1.00','Unauthorized synthetic','synthetic-staff-001'],'42501')
  await expectError('unsupported tenant currency fails closed at direct price-write RPC','authenticated',ownerB,
    saveSql,[businessB,serviceB,today,'1.00','Unsupported tenant currency','synthetic-sgd-001'],'22023')
  await expectError('inactive service cannot receive new price','authenticated',ownerA,
    saveSql,[businessA,serviceArchived,today,'1.00','Archived service','synthetic-archived-001'],'P0002')

  const directInsert = `INSERT INTO public.business_service_price_versions(
    business_id,service_id,effective_on,amount,currency_code,currency_scale,reason,idempotency_key,request_fingerprint
  ) VALUES ($1::uuid,$2::uuid,CURRENT_DATE,1.00,'AUD',2,'Direct write','direct-001',repeat('a',32))`
  await expectError('clients cannot bypass the guarded price-write RPC','authenticated',ownerA,
    directInsert,[businessA,serviceA],'42501')
  await expectError('price history cannot be updated in place','authenticated',ownerA,
    `UPDATE public.business_service_price_versions SET amount=1 WHERE business_id=$1::uuid AND id=$2::uuid`,[businessA,firstPrice.id],'42501')
  await expectError('cross-tenant service references fail composite FK', 'service_role', ownerA,
    `INSERT INTO public.business_service_price_versions(business_id,service_id,effective_on,amount,currency_code,currency_scale,reason,idempotency_key,request_fingerprint)
     VALUES ($1::uuid,$2::uuid,CURRENT_DATE,1.00,'AUD',2,'Invalid tenant ref','cross-tenant-001',repeat('b',32))`,[businessA,serviceB],'23503')

  const current = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_get_effective_business_service_price($1::uuid,$2::uuid,CURRENT_DATE) AS result`,[businessA,serviceA])
  check('current fixed-price read returns explicit free amount, not quote-required',
    current.rows[0].result.pricing_status==='fixed_price' && current.rows[0].result.price.amount==='0.00')
  const noPrice = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_get_effective_business_service_price($1::uuid,$2::uuid,CURRENT_DATE) AS result`,[businessA,serviceQuote])
  check('no eligible price returns quote-required with null price',
    noPrice.rows[0].result.pricing_status==='quote_required' && noPrice.rows[0].result.price===null)
  const oldCurrency = await db.query(`UPDATE public.businesses SET currency_code='NZD' WHERE id=$1::uuid`,[businessA])
  assert.equal(oldCurrency.rowCount,1)
  const suppressed = await asUser('authenticated',ownerA,
    `SELECT public.aamaz_get_effective_business_service_price($1::uuid,$2::uuid,CURRENT_DATE) AS result`,[businessA,serviceA])
  check('currency change suppresses old-currency price without rewriting its history',
    suppressed.rows[0].result.pricing_status==='quote_required' && suppressed.rows[0].result.price===null)
  const history = await asUser('authenticated',ownerA,
    `SELECT amount::text,currency_code,currency_scale FROM public.business_service_price_versions WHERE business_id=$1::uuid AND service_id=$2::uuid`,[businessA,serviceA])
  check('suppressed old-currency price remains AUD/scale-2 history',
    history.rows.length===2 && history.rows.every(row=>row.currency_code==='AUD' && row.currency_scale===2 && row.amount==='0.000000'))

  await db.query(`UPDATE public.businesses SET currency_code='AUD' WHERE id=$1::uuid`,[businessA])
  const pos = await asUser('authenticated',staffA,
    `SELECT public.aamaz_list_business_services_for_pos($1::uuid,CURRENT_DATE,50,0) AS result`,[businessA])
  const posServices = pos.rows[0].result.services
  check('POS grant receives only active point-of-sale Services',
    posServices.length===2 && posServices.every(service=>service.is_active && service.visibility==='point_of_sale')
      && !posServices.some(service=>service.id===serviceInternal || service.id===serviceArchived || service.id===serviceB))
  const posFree = posServices.find(service=>service.id===serviceA)
  check('POS projection distinguishes explicit free fixed price from quote-required',
    posFree.pricing_status==='fixed_price' && posFree.price.amount==='0.00'
      && posServices.find(service=>service.id===serviceQuote).pricing_status==='quote_required'
      && posServices.find(service=>service.id===serviceQuote).price===null)
  const auditPrices = await asUser('authenticated',ownerA,
    `SELECT action FROM public.business_audit_events WHERE business_id=$1::uuid AND entity_type='service_price'`,[businessA])
  check('price creation and correction audit once each; retry creates no duplicate audit',
    auditPrices.rows.length===2 && auditPrices.rows.filter(row=>row.action==='service_price_created').length===1
      && auditPrices.rows.filter(row=>row.action==='service_price_revised').length===1)

  await db.exec(`
    CREATE FUNCTION public.test_fail_service_price_audit() RETURNS trigger
      LANGUAGE plpgsql SET search_path='' AS $$
      BEGIN
        IF NEW.entity_type='service_price' THEN
          RAISE EXCEPTION 'Synthetic audit failure' USING ERRCODE='23514';
        END IF;
        RETURN NEW;
      END $$;
    CREATE TRIGGER test_fail_service_price_audit
      BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.test_fail_service_price_audit();
  `)
  await expectError('audit failure aborts the price revision transaction','authenticated',ownerA,
    saveSql,[businessA,serviceQuote,today,'1.00','Synthetic audit fail','synthetic-audit-fail-001'],'23514')
  await db.exec('DROP TRIGGER test_fail_service_price_audit ON public.business_audit_events; DROP FUNCTION public.test_fail_service_price_audit()')
  const rolledBack = await db.query(
    `SELECT count(*)::int AS prices FROM public.business_service_price_versions WHERE business_id=$1::uuid AND idempotency_key='synthetic-audit-fail-001'`,[businessA])
  const auditAfterFailure = await asUser('authenticated',ownerA,
    `SELECT count(*)::int AS events FROM public.business_audit_events WHERE business_id=$1::uuid AND entity_type='service_price'`,[businessA])
  check('failed audited write leaves neither price row nor audit event',
    rolledBack.rows[0].prices===0 && auditAfterFailure.rows[0].events===2)

  const manifestFailureSql = {
    price: saveSql,
    pos: `SELECT public.aamaz_list_business_services_for_pos($1::uuid,CURRENT_DATE,50,0) AS result`,
    current: `SELECT public.aamaz_get_effective_business_service_price($1::uuid,$2::uuid,CURRENT_DATE) AS result`,
  }
  const countPrices = async () => (await db.query(
    'SELECT count(*)::int AS count FROM public.business_service_price_versions'
  )).rows[0].count
  const pricesBeforeManifestFailures = await countPrices()

  for (const scenario of [
    { name: 'missing registry pin', override: { missing: true } },
    { name: 'mismatched registry digest', override: { digest: '0'.repeat(64) } },
    { name: 'corrupted registry bytes', override: { bytes: Buffer.concat([Buffer.from((await db.query("SELECT canonical_bytes FROM public.core_currency_manifest_versions WHERE manifest_version='1.0.0'")).rows[0].canonical_bytes), Buffer.from([0])]) } },
  ]) {
    await withManifestOverride(scenario.override, async () => {
      await expectError(`${scenario.name} blocks authenticated price-write RPC`, 'authenticated', ownerA,
        manifestFailureSql.price,
        [businessA,serviceQuote,today,'5.00',`Synthetic ${scenario.name}`,`manifest-${scenario.name}-write`], '55000')
      await expectError(`${scenario.name} blocks authenticated POS-list RPC`, 'authenticated', staffA,
        manifestFailureSql.pos,[businessA], '55000')
      await expectError(`${scenario.name} blocks authenticated current-price RPC`, 'authenticated', ownerA,
        manifestFailureSql.current,[businessA,serviceA], '55000')
      check(`${scenario.name} creates no price or audit side effect`,
        await countPrices() === pricesBeforeManifestFailures
          && (await db.query("SELECT count(*)::int AS count FROM public.business_audit_events WHERE entity_type='service_price'")).rows[0].count === 2)
    })
  }

  // An unsupported tenant currency cannot receive a price. Existing AUD history remains, but POS/current reads fail closed to quote-required.
  await db.query("UPDATE public.businesses SET currency_code='AUD' WHERE id=$1::uuid", [businessB])
  const tenantBPrice = await asUser('authenticated', ownerB, saveSql,
    [businessB,serviceB,today,'4.25','Synthetic supported-currency revision','synthetic-tenant-b-aud-001'])
  check('direct authenticated price-write RPC accepts the verified pinned manifest',
    tenantBPrice.rows[0].result.price.currency_code === 'AUD' && tenantBPrice.rows[0].result.price.currency_scale === 2)
  await db.query("UPDATE public.businesses SET currency_code='SGD' WHERE id=$1::uuid", [businessB])
  await expectError('unsupported tenant currency prevents direct authenticated price write', 'authenticated', ownerB,
    saveSql,[businessB,serviceB,today,'5.00','Unsupported tenant currency','synthetic-tenant-b-sgd-001'],'22023')
  const unsupportedCurrent = await asUser('authenticated', ownerB, manifestFailureSql.current,[businessB,serviceB])
  check('unsupported tenant currency yields no current-price eligibility',
    unsupportedCurrent.rows[0].result.pricing_status === 'quote_required' && unsupportedCurrent.rows[0].result.price === null)
  const unsupportedPos = await asUser('authenticated', ownerB, manifestFailureSql.pos,[businessB])
  check('unsupported tenant currency yields quote-required in direct POS projection',
    unsupportedPos.rows[0].result.services.length === 1
      && unsupportedPos.rows[0].result.services[0].pricing_status === 'quote_required'
      && unsupportedPos.rows[0].result.services[0].price === null)
  check('unsupported tenant currency creates no new price revision', await countPrices() === pricesBeforeManifestFailures + 1)

  console.log(`PASS services catalog PGlite suite: ${passed} assertions`)
} finally {
  await db.close()
}
