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
  await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [userId]);
  try { return await db.query(sql, params); }
  finally {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claim.sub','',false)");
  }
}

async function expectError(name, role, userId, sql, params, code) {
  let actual;
  try { await asUser(role, userId, sql, params); }
  catch (error) { actual = error.code; }
  check(name, actual === code);
}

const businessA = '13000000-0000-0000-0000-000000000001';
const businessB = '13000000-0000-0000-0000-000000000002';
const ownerA = '23000000-0000-0000-0000-000000000001';
const ownerB = '23000000-0000-0000-0000-000000000002';
const staffA = '23000000-0000-0000-0000-000000000003';
const createTpl = `SELECT public.aamaz_create_business_product_template(
  $1::uuid,$2::text,$3::text,$4::text,$5::text,$6::numeric,$7::jsonb,$8::text) AS result`;
const createTplArgs = (business, name, key) => [business,name,null,'Figurines',null,'12.50',JSON.stringify({
  unit_cost:'5.000000',tax_class:'taxable',pricing_method:'target_margin',pricing_percentage:'50',
  rate_snapshot:{'material.pla':{rate_value:'35.000000',rate_unit:'AUD/kg',effective_on:'2026-11-09'}},
} ),key];
const promote = `SELECT public.aamaz_promote_business_product_template(
  $1::uuid,$2::uuid,$3::text,$4::text,$5::text,$6::numeric,$7::jsonb,$8::boolean,
  $9::numeric,$10::date,$11::text,$12::text,$13::text) AS result`;
const slots = JSON.stringify([
  {slot_number:1,rate_key:'material.pla',grams_per_unit:'2.500000'},
  {slot_number:2,rate_key:'material.petg',grams_per_unit:'1.250000'},
]);
const promoteArgs = (business, template, name = 'Synthetic spider', key = 'sku-promo-1', useExpected = true, price = null, manualSku = null) => [
  business,template,name,'Approved sellable description','Figurines','22.500000',slots,
  useExpected,price,new Date().toISOString().slice(0,10),'Initial launch price from viability review',key,manualSku,
];
const saveIdentifierConfig = `SELECT public.aamaz_save_tenant_identifier_config(
  $1::uuid,$2::text,$3::text,$4::text,$5::text,$6::smallint,$7::bigint,$8::text,
  $9::boolean,$10::boolean,$11::boolean,$12::text) AS result`;
const saveSuffixSettings = `SELECT public.aamaz_save_tenant_identifier_suffix_settings(
  $1::uuid,$2::text,$3::text,$4::text,$5::text,$6::text,$7::text) AS result`;
const createVariant = `SELECT public.aamaz_create_business_product_variant(
  $1::uuid,$2::uuid,$3::jsonb,$4::text,$5::text) AS result`;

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
  const migrations = (await readdir(path.join(repo,'supabase','migrations')))
    .filter(name => name.endsWith('.sql')).sort();
  for (const migration of migrations) {
    await db.exec(await readFile(path.join(repo,'supabase','migrations',migration),'utf8'));
  }
  check('TPL-to-SKU promotion migration applies after the complete ERP chain',true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),('${ownerB}','owner-b@test.invalid',now()),
      ('${staffA}','staff-a@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic SKU Business A',true),
      ('${businessB}','Synthetic SKU Business B',true);
    INSERT INTO public.business_settings(business_id,gst_registered) VALUES
      ('${businessA}',false),('${businessB}',false);
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessA}','${staffA}','staff',true),
      ('${businessB}','${ownerB}','owner',true);
  `);

  const configArgs = (business, type, prefix, reason) => [business,type,prefix,'-','',5,1,
    '{prefix}{separator}{number}{suffix}',true,true,true,reason];
  await asUser('authenticated',ownerA,saveIdentifierConfig,
    configArgs(businessA,'sellable_product','AAZ','Synthetic AAMAZ sellable sequence'));
  await asUser('authenticated',ownerA,saveIdentifierConfig,
    configArgs(businessA,'manufacturing_family','TPL','Synthetic AAMAZ TPL sequence'));
  await asUser('authenticated',ownerA,saveIdentifierConfig,
    configArgs(businessA,'product_variant','VAR','Synthetic AAMAZ variant sequence'));
  await asUser('authenticated',ownerB,saveIdentifierConfig,
    configArgs(businessB,'sellable_product','BIZ','Synthetic second-tenant sequence'));
  await asUser('authenticated',ownerB,saveIdentifierConfig,
    configArgs(businessB,'manufacturing_family','FAM','Synthetic second-tenant manufacturing sequence'));
  await asUser('authenticated',ownerB,saveIdentifierConfig,
    configArgs(businessB,'product_variant','PART','Synthetic second-tenant variant sequence'));
  const suffixArgs = business => [business,'product_variant','manufacturing_family','template_number','abcdefghijklmnopqrstuvwxyz','-','Synthetic tenant suffix settings'];
  await asUser('authenticated',ownerA,saveSuffixSettings,suffixArgs(businessA));
  await asUser('authenticated',ownerB,saveSuffixSettings,suffixArgs(businessB));
  const configs = await db.query(`SELECT business_id,identifier_type,prefix FROM public.tenant_identifier_configs
    WHERE identifier_type='sellable_product' ORDER BY business_id`);
  check('identifier formats are independently configured by each synthetic tenant',
    configs.rows.find(row => row.business_id === businessA).prefix === 'AAZ'
      && configs.rows.find(row => row.business_id === businessB).prefix === 'BIZ');
  await asUser('authenticated',ownerA,`INSERT INTO public.business_products(business_id,sku,product_name)
    VALUES ($1,'SHARED-01','Shared visible code A')`,[businessA]);
  await asUser('authenticated',ownerB,`INSERT INTO public.business_products(business_id,sku,product_name)
    VALUES ($1,'SHARED-01','Shared visible code B')`,[businessB]);
  const sharedVisible = await db.query(`SELECT count(*)::integer AS n FROM public.business_products
    WHERE sku='SHARED-01' AND business_id IN ($1,$2)`,[businessA,businessB]);
  check('two businesses can use the same visible identifier without cross-tenant conflict',
    sharedVisible.rows[0].n === 2);
  const sharedAliases = await db.query(`SELECT count(*)::integer AS n FROM public.identifier_aliases
    WHERE identifier_type='sellable_product' AND identifier_value='SHARED-01' AND is_current`,[]);
  check('product creation registers each manual identifier in its tenant alias namespace',
    sharedAliases.rows[0].n === 2);
  await expectError('product SKU cannot change without the alias-preserving workflow','authenticated',ownerA,
    `UPDATE public.business_products SET sku='UNTRACKED-CHANGE' WHERE business_id=$1 AND sku='SHARED-01'`,
    [businessA],'42501');

  const tplResult = await asUser('authenticated',ownerA,createTpl,
    createTplArgs(businessA,'Synthetic spider TPL','tpl-for-sku-1'));
  const template = tplResult.rows[0].result.template;
  const acl = (await db.query(`SELECT
    has_table_privilege('authenticated','public.business_product_manufacturing_specs','SELECT') AS can_read,
    has_table_privilege('authenticated','public.business_product_manufacturing_specs','INSERT') AS can_insert,
    has_function_privilege('anon','public.aamaz_promote_business_product_template(uuid,uuid,text,text,text,numeric,jsonb,boolean,numeric,date,text,text,text)','EXECUTE') AS anon_promote,
    has_function_privilege('authenticated','public.aamaz_promote_business_product_template(uuid,uuid,text,text,text,numeric,jsonb,boolean,numeric,date,text,text,text)','EXECUTE') AS auth_promote
  `)).rows[0];
  check('manufacturing specs are read-only to authenticated clients and promotion is authenticated-only',
    acl.can_read && !acl.can_insert && !acl.anon_promote && acl.auth_promote);

  await expectError('staff cannot promote a TPL without product create permission','authenticated',staffA,
    promote,[...promoteArgs(businessA,template.id)],'42501');
  await expectError('other business cannot promote a guessed TPL','authenticated',ownerB,
    promote,[...promoteArgs(businessB,template.id)],'P0002');

  const promoted = await asUser('authenticated',ownerA,promote,promoteArgs(businessA,template.id));
  const result = promoted.rows[0].result;
  check('promotion creates a separately sequenced sellable identifier and retains its TPL identifier',
    result.product.sku === 'AAZ-00001' && result.template.template_code === 'TPL-00001'
      && result.template.lifecycle_status === 'promoted'
      && result.template.promoted_product_id === result.product.id);
  check('parent SKU is stock-tracked by each with no variant or initial quantity',
    result.product.track_stock === true && result.product.base_unit === 'each'
      && result.manufacturing_spec.colour_count === 2
      && result.manufacturing_spec.print_minutes_per_unit === '22.500000');
  check('per-colour filament amounts are stored as exact decimals without actual colours',
    result.manufacturing_spec.filament_slots[0].grams_per_unit === '2.500000'
      && result.manufacturing_spec.filament_slots[1].grams_per_unit === '1.250000'
      && !('colour_name' in result.manufacturing_spec.filament_slots[0]));

  const variantIds = [];
  const variantCodes = [];
  for (let index = 1; index <= 40; index += 1) {
    const variantResult = await asUser('authenticated',ownerA,createVariant,[businessA,result.product.id,
      JSON.stringify({colour:`colour-${index}`}),`variant-${index}`,`Synthetic colour variant ${index}`]);
    variantIds.push(variantResult.rows[0].result.variant.id);
    variantCodes.push(variantResult.rows[0].result.variant.variant_code);
  }
  check('AAMAZ variant codes follow the configured alpha suffix sequence through 40',
    variantCodes[0] === 'VAR-00001-a' && variantCodes[25] === 'VAR-00001-z'
      && variantCodes[26] === 'VAR-00001-aa' && variantCodes[34] === 'VAR-00001-ai'
      && variantCodes[39] === 'VAR-00001-an');
  const replayVariant = await asUser('authenticated',ownerA,createVariant,[businessA,result.product.id,
    JSON.stringify({colour:'colour-1'}),'variant-1','Synthetic colour variant 1']);
  check('variant create retry is idempotent and returns the same immutable UUID',
    replayVariant.rows[0].result.replayed === true && replayVariant.rows[0].result.variant.id === variantIds[0]);
  const variantAcl = (await db.query(`SELECT
    has_table_privilege('authenticated','public.business_product_variants','SELECT') AS can_read,
    has_table_privilege('authenticated','public.business_product_variants','INSERT') AS can_insert,
    has_table_privilege('authenticated','public.business_product_variants','UPDATE') AS can_update,
    has_table_privilege('anon','public.business_product_variants','SELECT') AS anon_read`)).rows[0];
  check('variant catalog reads are tenant-scoped while direct writes are RPC-only',
    variantAcl.can_read && !variantAcl.can_insert && !variantAcl.can_update && !variantAcl.anon_read);
  await expectError('authenticated clients cannot bypass the variant create RPC with direct inserts','authenticated',ownerA,
    `INSERT INTO public.business_product_variants(business_id,product_id,variant_number,variant_code,option_values,
      normalized_options,idempotency_key,request_fingerprint,last_change_reason)
      VALUES ($1,$2,999,'FORGED-CODE','{"colour":"white"}'::jsonb,'{"colour":"white"}'::jsonb,'forged','00000000000000000000000000000000','Direct write denied')`,
    [businessA,result.product.id],'42501');
  await expectError('variant options are normalized to prevent duplicate combinations','authenticated',ownerA,
    createVariant,[businessA,result.product.id,JSON.stringify({COLOUR:' COLOUR-1 '}),'variant-duplicate','Different spelling'], '23505');
  await expectError('staff cannot create product variants without create permission','authenticated',staffA,
    createVariant,[businessA,result.product.id,JSON.stringify({colour:'staff-colour'}),'variant-staff-denied','Denied'], '42501');
  await expectError('another tenant cannot create a variant against a guessed parent UUID','authenticated',ownerB,
    createVariant,[businessB,result.product.id,JSON.stringify({colour:'cross-tenant'}),'variant-cross-tenant','Denied'], 'P0002');
  await expectError('variant options reject non-text and blank values','authenticated',ownerA,
    createVariant,[businessA,result.product.id,JSON.stringify({colour:''}),'variant-empty','Invalid option'], '22023');
  await asUser('authenticated',ownerA,`SELECT public.aamaz_archive_business_product_variant($1::uuid,$2::uuid,$3::text)`,
    [businessA,variantIds[39],'Retired synthetic option']);
  const afterArchive = await asUser('authenticated',ownerA,createVariant,[businessA,result.product.id,
    JSON.stringify({colour:'colour-40'}),'variant-after-archive','Reintroduced option uses a new identifier']);
  check('archived variant identifiers are not reused',
    afterArchive.rows[0].result.variant.variant_number === 41
      && afterArchive.rows[0].result.variant.variant_code === 'VAR-00001-ao');

  const businessBTpl = await asUser('authenticated',ownerB,createTpl,
    createTplArgs(businessB,'Second tenant TPL','second-tenant-tpl'));
  const businessBPromotion = await asUser('authenticated',ownerB,promote,
    promoteArgs(businessB,businessBTpl.rows[0].result.template.id,'Second tenant product','second-tenant-sku'));
  const businessBVariant = await asUser('authenticated',ownerB,createVariant,[businessB,
    businessBPromotion.rows[0].result.product.id,JSON.stringify({colour:'blue'}),'second-tenant-variant','Tenant-specific format']);
  check('variant numbering format is tenant-configurable and visible codes may overlap safely',
    businessBVariant.rows[0].result.variant.variant_code === 'PART-00001-a'
      && variantCodes[0] === 'VAR-00001-a');
  await asUser('authenticated',ownerB,saveSuffixSettings,[businessB,'product_variant','sellable_product',
    'parent_identifier','abcdefghijklmnopqrstuvwxyz','-','This synthetic tenant has no TPL prerequisite']);
  const directParent = await asUser('authenticated',ownerB,`INSERT INTO public.business_products(
    business_id,sku,product_name,base_unit,track_stock) VALUES ($1,'DIRECT-ROOT','Direct catalog item','each',true) RETURNING id`,[businessB]);
  const directVariant = await asUser('authenticated',ownerB,createVariant,[businessB,directParent.rows[0].id,
    JSON.stringify({material:'PETG'}),'direct-parent-variant','Non-TPL tenant variant']);
  check('tenant configuration can use parent identifiers when manufacturing families are disabled',
    directVariant.rows[0].result.variant.variant_code === 'PART-DIRECT-ROOT-a');
  check('TPL expected RRP can be selected as initial price with price history linked to the SKU',
    result.price.price_inclusive === '12.50' && result.price.pricing_method === 'target_margin'
      && result.price.unit_cost_estimate === '5.000000'
      && result.price.tax_class === 'taxable' && result.price.gst_registered === false
      && result.price.gst_rate === '0.000000');

  const replay = await asUser('authenticated',ownerA,promote,promoteArgs(businessA,template.id));
  check('promotion retry returns the same SKU/spec/price without duplicate rows',
    replay.rows[0].result.replayed === true && replay.rows[0].result.product.id === result.product.id
      && replay.rows[0].result.price.id === result.price.id);
  await expectError('a promoted TPL cannot be reused with a different request','authenticated',ownerA,
    promote,[...promoteArgs(businessA,template.id,'Changed synthetic item')],'23505');
  await expectError('a promoted TPL cannot be archived','authenticated',ownerA,
    `SELECT public.aamaz_archive_business_product_template($1::uuid,$2::uuid,$3::text)`,
    [businessA,template.id,'Do not archive promoted SKU'],'P0002');

  const manualTpl = await asUser('authenticated',ownerA,createTpl,
    createTplArgs(businessA,'Synthetic planter TPL','tpl-for-sku-2'));
  const manual = await asUser('authenticated',ownerA,promote,
    promoteArgs(businessA,manualTpl.rows[0].result.template.id,'Synthetic planter','sku-promo-2',false,'18.75','CUSTOM-PLANTER'));
  check('promotion accepts a manual sellable identifier and manual GST-inclusive price',
    manual.rows[0].result.product.sku === 'CUSTOM-PLANTER'
      && manual.rows[0].result.price.price_inclusive === '18.75'
      && manual.rows[0].result.price.pricing_method === 'manual'
      && manual.rows[0].result.price.pricing_percentage === null);

  await asUser('authenticated',ownerA,saveIdentifierConfig,
    configArgs(businessA,'sellable_product','ALT','Synthetic prefix revision'));
  const preservedSku = await db.query(`SELECT sku FROM public.business_products WHERE id=$1`,[result.product.id]);
  check('changing a tenant prefix preserves identifiers already issued',preservedSku.rows[0].sku === 'AAZ-00001');
  const afterPrefixTpl = await asUser('authenticated',ownerA,createTpl,
    createTplArgs(businessA,'After prefix change','tpl-after-prefix'));
  const afterPrefixPromotion = await asUser('authenticated',ownerA,promote,
    promoteArgs(businessA,afterPrefixTpl.rows[0].result.template.id,'After prefix change','sku-after-prefix'));
  check('subsequent identifiers use the revised tenant prefix and retained sequence',
    afterPrefixPromotion.rows[0].result.product.sku === 'ALT-00002');

  await expectError('invalid filament slot values are rejected before creating a SKU','authenticated',ownerA,
    promote,[...promoteArgs(businessA,manualTpl.rows[0].result.template.id,'Invalid SKU','invalid-slot',true,null).map((value,index) => index === 6 ? JSON.stringify([{slot_number:2,rate_key:'material.pla',grams_per_unit:'0'}]) : value)],'22023');
  const collisionTpl = await asUser('authenticated',ownerA,createTpl,
    createTplArgs(businessA,'Collision TPL','tpl-collision'));
  await asUser('authenticated',ownerA,`INSERT INTO public.business_products(business_id,sku,product_name)
    VALUES ($1,'MANUAL-COLLISION','Synthetic conflicting SKU')`,[businessA]);
  await expectError('generated SKU collision blocks promotion without changing TPL status','authenticated',ownerA,
    promote,[...promoteArgs(businessA,collisionTpl.rows[0].result.template.id,'Collision item','sku-collision',true,null,'MANUAL-COLLISION')],'23505');
  const remainsDraft = await db.query(`SELECT lifecycle_status FROM public.business_product_templates
    WHERE business_id=$1 AND id=$2`,[businessA,collisionTpl.rows[0].result.template.id]);
  check('SKU collision leaves its TPL available for correction',remainsDraft.rows[0].lifecycle_status === 'draft');

  const totals = await db.query(`SELECT
    (SELECT count(*)::integer FROM public.business_products WHERE business_id=$1) AS products,
    (SELECT count(*)::integer FROM public.business_product_price_versions WHERE business_id=$1) AS prices,
    (SELECT count(*)::integer FROM public.business_product_manufacturing_specs WHERE business_id=$1) AS specs,
    (SELECT count(*)::integer FROM public.business_stock_movements WHERE business_id=$1) AS movements,
    (SELECT count(*)::integer FROM public.business_stock_control WHERE business_id=$1) AS balances,
    (SELECT count(*)::integer FROM public.business_product_variants WHERE business_id=$1) AS variants,
    (SELECT count(*)::integer FROM public.business_journal_drafts WHERE business_id=$1) AS journals`,[businessA]);
  check('SKU creation creates no stock movement, opening quantity, or accounting journal',
    totals.rows[0].products === 5 && totals.rows[0].prices === 3 && totals.rows[0].specs === 3
      && totals.rows[0].movements === 0 && totals.rows[0].balances === 0 && totals.rows[0].journals === 0
      && totals.rows[0].variants === 41);
  const variantAliasCount = await db.query(`SELECT count(*)::integer AS n FROM public.identifier_aliases
    WHERE business_id=$1 AND identifier_type='product_variant' AND entity_type='product_variant'`,[businessA]);
  check('variant creation adds one tenant-scoped immutable alias per issued identifier',
    variantAliasCount.rows[0].n === 41);

  const audit = await db.query(`SELECT action FROM public.business_audit_events
    WHERE business_id=$1 AND (entity_id IN ($2,$3) OR details->>'product_id'=$3::text) ORDER BY id`,
  [businessA,template.id,result.product.id]);
  check('promotion audits the TPL transition, product, manufacturing spec, and initial price',
    audit.rows.some(row => row.action === 'product_template_promoted')
      && audit.rows.some(row => row.action === 'product_created')
      && audit.rows.some(row => row.action === 'product_manufacturing_spec_created')
      && audit.rows.some(row => row.action === 'product_price_created'));

  await db.exec(`
    CREATE FUNCTION public.aamaz_test_reject_promotion_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.action='product_manufacturing_spec_created' THEN
        RAISE EXCEPTION 'synthetic spec audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END;
    $$;
    CREATE TRIGGER trg_test_reject_promotion_audit BEFORE INSERT ON public.business_audit_events
    FOR EACH ROW EXECUTE FUNCTION public.aamaz_test_reject_promotion_audit();
  `);
  const rollbackTpl = await asUser('authenticated',ownerA,createTpl,
    createTplArgs(businessA,'Audit rollback TPL','tpl-audit-rollback'));
  await expectError('audit failure rolls back SKU, price, spec and TPL promotion atomically','authenticated',ownerA,
    promote,[...promoteArgs(businessA,rollbackTpl.rows[0].result.template.id,'Audit rollback item','sku-audit-rollback')],'23514');
  const rollbackState = await db.query(`SELECT
    t.lifecycle_status,
    (SELECT count(*)::integer FROM public.business_products p WHERE p.source_template_id=t.id) AS products,
    (SELECT count(*)::integer FROM public.business_product_price_versions p WHERE p.idempotency_key='sku-audit-rollback:price') AS prices,
    (SELECT count(*)::integer FROM public.business_product_manufacturing_specs s WHERE s.source_template_id=t.id) AS specs
    FROM public.business_product_templates t WHERE t.business_id=$1 AND t.id=$2`,
  [businessA,rollbackTpl.rows[0].result.template.id]);
  check('failed promotion leaves the original TPL draft and no partial SKU artifacts',
    rollbackState.rows[0].lifecycle_status === 'draft' && rollbackState.rows[0].products === 0
      && rollbackState.rows[0].prices === 0 && rollbackState.rows[0].specs === 0);

  console.log(`SUMMARY ${passed} TPL-to-SKU database assertions passed; PostgreSQL WASM, synthetic data only.`);
} finally {
  await db.close();
}
