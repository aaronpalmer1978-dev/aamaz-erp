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

const businessA = '12000000-0000-0000-0000-000000000001';
const businessB = '12000000-0000-0000-0000-000000000002';
const ownerA = '22000000-0000-0000-0000-000000000001';
const adminA = '22000000-0000-0000-0000-000000000002';
const staffA = '22000000-0000-0000-0000-000000000003';
const ownerB = '22000000-0000-0000-0000-000000000004';
const memberA = '32000000-0000-0000-0000-000000000001';
const adminMembership = '32000000-0000-0000-0000-000000000002';
const templateFunction = 'aamaz_create_business_product_template($1::uuid,$2::text,$3::text,$4::text,$5::text,$6::numeric,$7::jsonb,$8::text)';
const createSql = `SELECT public.${templateFunction} AS result`;
const createManualSql = `SELECT public.aamaz_create_business_product_template(
  $1::uuid,$2::text,$3::text,$4::text,$5::text,$6::numeric,$7::jsonb,$8::text,$9::text) AS result`;
const saveIdentifierConfig = `SELECT public.aamaz_save_tenant_identifier_config(
  $1::uuid,$2::text,$3::text,$4::text,$5::text,$6::smallint,$7::bigint,$8::text,
  $9::boolean,$10::boolean,$11::boolean,$12::text) AS result`;
const snapshot = JSON.stringify({unit_cost:'4.103800',units_per_batch:4,rate_snapshot:{'material.pla':{rate_value:'40.000000'}}});
const args = (business, name, key, notes = 'Synthetic viability notes') =>
  [business,name,'Synthetic description','Figurines',notes,'12.50',snapshot,key];
const updateSql = `SELECT public.aamaz_update_business_product_template(
  $1::uuid,$2::uuid,$3::text,$4::text,$5::text,$6::text,$7::numeric,$8::jsonb,$9::text) AS result`;
const archiveSql = `SELECT public.aamaz_archive_business_product_template($1::uuid,$2::uuid,$3::text) AS result`;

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
  check('TPL migration applies after the complete ERP migration chain', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),('${adminA}','admin-a@test.invalid',now()),
      ('${staffA}','staff-a@test.invalid',now()),('${ownerB}','owner-b@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic TPL Business A',true),
      ('${businessB}','Synthetic TPL Business B',true);
    INSERT INTO public.business_memberships(id,business_id,user_id,role,is_active) VALUES
      ('${memberA}','${businessA}','${ownerA}','owner',true),
      ('${adminMembership}','${businessA}','${adminA}','admin',true),
      ('32000000-0000-0000-0000-000000000003','${businessA}','${staffA}','staff',true),
      ('32000000-0000-0000-0000-000000000004','${businessB}','${ownerB}','owner',true);
  `);
  const tplConfig = (business) => [business,'manufacturing_family','TPL','-','',5,1,
    '{prefix}{separator}{number}{suffix}',true,true,true,'Synthetic TPL namespace'];
  await asUser('authenticated',ownerA,saveIdentifierConfig,tplConfig(businessA));
  await asUser('authenticated',ownerB,saveIdentifierConfig,tplConfig(businessB));

  const acl = (await db.query(`
    SELECT has_table_privilege('anon','public.business_product_templates','SELECT') AS anon_read,
      has_table_privilege('authenticated','public.business_product_templates','SELECT') AS auth_read,
      has_table_privilege('authenticated','public.business_product_templates','INSERT') AS auth_insert,
      has_table_privilege('authenticated','public.business_product_templates','UPDATE') AS auth_update,
      has_table_privilege('authenticated','public.business_product_templates','DELETE') AS auth_delete,
      has_table_privilege('authenticated','public.business_product_template_counters','SELECT') AS auth_counter_read,
      has_function_privilege('anon','public.aamaz_create_business_product_template(uuid,text,text,text,text,numeric,jsonb,text)','EXECUTE') AS anon_create,
      has_function_privilege('authenticated','public.aamaz_create_business_product_template(uuid,text,text,text,text,numeric,jsonb,text)','EXECUTE') AS auth_create
  `)).rows[0];
  check('authenticated clients can read but mutate TPLs only through protected RPCs',
    !acl.anon_read && acl.auth_read && !acl.auth_insert && !acl.auth_update && !acl.auth_delete
      && !acl.auth_counter_read && !acl.anon_create && acl.auth_create);

  const created = await asUser('authenticated',ownerA,createSql,args(businessA,'Synthetic spider','tpl-create-1'));
  const tpl = created.rows[0].result.template;
  check('owner creates an auto-numbered non-sellable TPL',
    tpl.template_code === 'TPL-00001' && tpl.lifecycle_status === 'draft' && tpl.expected_rrp === '12.50');
  const replay = await asUser('authenticated',ownerA,createSql,args(businessA,'Synthetic spider','tpl-create-1'));
  check('idempotent retry returns the same TPL number without consuming another',
    replay.rows[0].result.replayed === true && replay.rows[0].result.template.id === tpl.id);
  await expectError('idempotency key cannot be reused for changed TPL content','authenticated',ownerA,
    createSql,args(businessA,'Changed synthetic spider','tpl-create-1'),'23505');
  const second = await asUser('authenticated',ownerA,createSql,args(businessA,'Synthetic planter','tpl-create-2'));
  check('new viability estimates increment the business TPL sequence',
    second.rows[0].result.template.template_code === 'TPL-00002');
  const otherBusiness = await asUser('authenticated',ownerB,createSql,args(businessB,'Other tenant item','tpl-other-1'));
  check('TPL sequences are isolated per business',otherBusiness.rows[0].result.template.template_code === 'TPL-00001');

  await expectError('staff cannot create TPL without product create permission','authenticated',staffA,
    createSql,args(businessA,'Denied item','tpl-staff'),'42501');
  await expectError('other tenant cannot update a TPL','authenticated',ownerB,
    updateSql,[businessB,tpl.id,'Cross-tenant edit',null,'Figurines',null,'13.00',snapshot,'Wrong tenant'],'P0002');

  const updated = await asUser('authenticated',ownerA,updateSql,[
    businessA,tpl.id,'Synthetic spider',null,'Figurines','Updated viability note','13.50',snapshot,
    'Revised print settings',
  ]);
  check('draft TPL edits retain the same TPL identity and update the estimate',
    updated.rows[0].result.template.template_code === 'TPL-00001'
      && updated.rows[0].result.template.expected_rrp === '13.50'
      && updated.rows[0].result.template.viability_notes === 'Updated viability note');

  await db.exec(`INSERT INTO public.business_member_permissions(
    business_id,membership_id,module_key,can_view,can_create,can_edit,can_delete,can_approve
  ) VALUES ('${businessA}','${adminMembership}','inventory_products',true,true,true,false,false)`);
  const adminCreated = await asUser('authenticated',adminA,createSql,args(businessA,'Delegated admin template','tpl-admin'));
  check('Admin with explicit product create grant can create TPL',
    adminCreated.rows[0].result.template.template_code === 'TPL-00003');
  const manualTpl = await asUser('authenticated',ownerA,createManualSql,
    [...args(businessA,'Manual identifier template','tpl-manual'), 'TPL-MANUAL-9']);
  const manualAlias = await db.query(`SELECT identifier_value FROM public.identifier_aliases
    WHERE business_id=$1 AND entity_type='product_template' AND entity_id=$2 AND is_current`,
  [businessA,manualTpl.rows[0].result.template.id]);
  check('owner can assign a controlled manual TPL identifier with an alias record',
    manualTpl.rows[0].result.template.template_code === 'TPL-MANUAL-9'
      && manualAlias.rows[0].identifier_value === 'TPL-MANUAL-9');

  const archived = await asUser('authenticated',ownerA,archiveSql,[businessA,tpl.id,'Not proceeding after review']);
  check('archive is soft, audited, and retains the template identity',
    archived.rows[0].result.template.lifecycle_status === 'archived'
      && archived.rows[0].result.template.template_code === 'TPL-00001');
  await expectError('archived TPL cannot be edited','authenticated',ownerA,
    updateSql,[businessA,tpl.id,'Edited archived item',null,'Figurines',null,'14.00',snapshot,'Bad edit'],'P0002');

  const directWrite = await (async () => {
    try {
      await asUser('authenticated',ownerA,
        `INSERT INTO public.business_product_templates(business_id,template_number,template_name,expected_rrp,costing_snapshot,last_change_reason,idempotency_key,request_fingerprint)
         VALUES ($1,99,'Direct write',1,'{"test":true}'::jsonb,'Direct write rejected','direct-write',md5('x'))`,[businessA]);
      return false;
    } catch (error) { return error.code === '42501'; }
  })();
  check('authenticated users cannot bypass the TPL creation RPC',directWrite);

  const ownRead = await asUser('authenticated',staffA,
    `SELECT count(*)::integer AS n FROM public.business_product_templates WHERE business_id=$1`,[businessA]);
  const otherRead = await asUser('authenticated',staffA,
    `SELECT count(*)::integer AS n FROM public.business_product_templates WHERE business_id=$1`,[businessB]);
  check('TPL reads obey view permission and row-level business isolation',
    ownRead.rows[0].n === 4 && otherRead.rows[0].n === 0);

  const audit = await db.query(`SELECT action,actor_user_id FROM public.business_audit_events
    WHERE business_id=$1 AND entity_type='product_template' AND entity_id=$2 ORDER BY id`,[businessA,tpl.id]);
  check('create, edit, and archive write actor-linked audit records',
    audit.rows.map(row => row.action).join(',') ===
      'product_template_created,product_template_updated,product_template_archived'
      && audit.rows.every(row => row.actor_user_id === ownerA));
  const effects = await db.query(`SELECT
    (SELECT count(*)::integer FROM public.business_stock_movements WHERE business_id=$1) AS movements,
    (SELECT count(*)::integer FROM public.business_journal_drafts WHERE business_id=$1) AS journals,
    (SELECT count(*)::integer FROM public.business_products WHERE business_id=$1) AS products,
    (SELECT count(*)::integer FROM public.business_product_price_versions WHERE business_id=$1) AS prices`,[businessA]);
  check('TPL create/edit/archive create no SKU, price, stock or accounting effect',
    effects.rows[0].movements === 0 && effects.rows[0].journals === 0
      && effects.rows[0].products === 0 && effects.rows[0].prices === 0);

  await db.exec(`
    CREATE FUNCTION public.aamaz_test_reject_tpl_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.entity_type='product_template' AND NEW.action='product_template_updated' THEN
        RAISE EXCEPTION 'synthetic TPL audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END;
    $$;
    CREATE TRIGGER trg_test_reject_tpl_audit BEFORE INSERT ON public.business_audit_events
    FOR EACH ROW EXECUTE FUNCTION public.aamaz_test_reject_tpl_audit();
  `);
  await expectError('audit failure rolls back the corresponding TPL edit','authenticated',ownerA,
    updateSql,[businessA,second.rows[0].result.template.id,'Partial update',null,'Figurines',null,'15.00',snapshot,'Audit rollback'],'23514');
  const afterRollback = await db.query(`SELECT template_name,expected_rrp::text AS expected_rrp
    FROM public.business_product_templates WHERE business_id=$1 AND id=$2`,
  [businessA,second.rows[0].result.template.id]);
  check('failed audit leaves the previous TPL estimate unchanged',
    afterRollback.rows[0].template_name === 'Synthetic planter' && afterRollback.rows[0].expected_rrp === '12.50');

  console.log(`SUMMARY ${passed} TPL database assertions passed; PostgreSQL WASM, synthetic data only.`);
} finally {
  await db.close();
}
