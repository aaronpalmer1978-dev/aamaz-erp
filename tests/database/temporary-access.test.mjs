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
  assert.ok(condition, `${name}${detail ? `: ${detail}` : ''}`);
  passed += 1;
  console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`);
}

async function expectError(name, sql, code) {
  let actual;
  try {
    await db.query(sql);
  } catch (error) {
    actual = error.code;
  }
  check(name, actual === code, `expected ${code}, received ${actual ?? 'no error'}`);
}

async function expectUserError(name, role, userId, sql, code, params = []) {
  let actual;
  try {
    await asUser(role, userId, sql, params);
  } catch (error) {
    actual = error.code;
  }
  check(name, actual === code, `expected ${code}, received ${actual ?? 'no error'}`);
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

async function asService(sql, params = []) {
  await db.exec('RESET ROLE');
  await db.exec('SET ROLE service_role');
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('RESET ROLE');
  }
}

const businessA = '10000000-0000-0000-0000-000000000001';
const businessB = '10000000-0000-0000-0000-000000000002';
const businessC = '10000000-0000-0000-0000-000000000003';
const ownerA = '20000000-0000-0000-0000-000000000001';
const ownerB = '20000000-0000-0000-0000-000000000002';
const adminA = '20000000-0000-0000-0000-000000000003';
const viewerA = '20000000-0000-0000-0000-000000000004';
const inactiveBusinessViewer = '20000000-0000-0000-0000-000000000005';
const inactiveMember = '20000000-0000-0000-0000-000000000006';
const staffA = '20000000-0000-0000-0000-000000000007';
const accountantA = '20000000-0000-0000-0000-000000000008';
const ownerC = '20000000-0000-0000-0000-000000000009';
const ownerMembershipA = '30000000-0000-0000-0000-000000000001';
const ownerMembershipB = '30000000-0000-0000-0000-000000000002';
const adminMembershipA = '30000000-0000-0000-0000-000000000003';
const viewerMembershipA = '30000000-0000-0000-0000-000000000004';
const inactiveBusinessMembership = '30000000-0000-0000-0000-000000000005';
const inactiveMemberMembership = '30000000-0000-0000-0000-000000000006';
const staffMembershipA = '30000000-0000-0000-0000-000000000007';
const accountantMembershipA = '30000000-0000-0000-0000-000000000008';
const ownerMembershipC = '30000000-0000-0000-0000-000000000009';

function grantPayload(membershipId, overrides = {}) {
  return {
    membership_id: membershipId,
    grant_kind: 'permission',
    temporary_role: null,
    module_key: 'business_configuration',
    starts_at: new Date(Date.now() - 30_000).toISOString(),
    expires_at: new Date(Date.now() + 3_600_000).toISOString(),
    reason: 'Synthetic access test',
    ...overrides,
  };
}

try {
  await db.exec(`
    CREATE ROLE anon NOLOGIN;
    CREATE ROLE authenticated NOLOGIN;
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users (
      id uuid PRIMARY KEY,
      email text,
      email_confirmed_at timestamptz
    );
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
    check(`migration ${migration} applies`, true);
  }

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),
      ('${ownerB}','owner-b@test.invalid',now()),
      ('${adminA}','admin-a@test.invalid',now()),
      ('${viewerA}','viewer-a@test.invalid',now()),
      ('${inactiveBusinessViewer}','inactive-business@test.invalid',now()),
      ('${inactiveMember}','inactive-member@test.invalid',now()),
      ('${staffA}','staff-a@test.invalid',now()),
      ('${accountantA}','accountant-a@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic Active Business',true),
      ('${businessB}','Synthetic Inactive Business',false);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_memberships(id,business_id,user_id,role,is_active) VALUES
      ('${ownerMembershipA}','${businessA}','${ownerA}','owner',true),
      ('${ownerMembershipB}','${businessA}','${ownerB}','owner',true),
      ('${adminMembershipA}','${businessA}','${adminA}','admin',true),
      ('${viewerMembershipA}','${businessA}','${viewerA}','read_only',true),
      ('${inactiveBusinessMembership}','${businessB}','${inactiveBusinessViewer}','read_only',true),
      ('${inactiveMemberMembership}','${businessA}','${inactiveMember}','staff',false),
      ('${staffMembershipA}','${businessA}','${staffA}','staff',true),
      ('${accountantMembershipA}','${businessA}','${accountantA}','accountant',true);
  `);
  check('synthetic PostgreSQL fixtures loaded', true, '8 users, 2 businesses, no business records');

  const temporaryFeatureAcl = (await db.query(`
    SELECT has_table_privilege('anon','public.platform_feature_flags','SELECT') AS anon_read,
           has_table_privilege('authenticated','public.platform_feature_flags','SELECT') AS authenticated_read,
           has_table_privilege('service_role','public.platform_feature_flags','SELECT') AS service_read,
           has_function_privilege('anon','public.aamaz_temporary_access_is_enabled()','EXECUTE') AS anon_exec,
           has_function_privilege('authenticated','public.aamaz_temporary_access_is_enabled()','EXECUTE') AS authenticated_exec,
           has_function_privilege('service_role','public.aamaz_temporary_access_is_enabled()','EXECUTE') AS service_exec
  `)).rows[0];
  const disabledFeature = await asUser('authenticated', ownerA,
    "SELECT public.aamaz_temporary_access_is_enabled() AS enabled");
  check('temporary access feature switch is default-off and protected from direct table access',
    disabledFeature.rows[0].enabled === false
    && !temporaryFeatureAcl.anon_read && !temporaryFeatureAcl.authenticated_read
    && !temporaryFeatureAcl.service_read && !temporaryFeatureAcl.anon_exec
    && temporaryFeatureAcl.authenticated_exec && !temporaryFeatureAcl.service_exec);

  await db.query(`INSERT INTO public.business_member_permissions
    (business_id,membership_id,module_key,can_view)
    VALUES ($1,$2,'dashboard',true)`, [businessB, inactiveBusinessMembership]);
  const inactiveBusinessMetadata = await asUser('authenticated', inactiveBusinessViewer, `
    SELECT (SELECT count(*)::int FROM public.businesses WHERE id='${businessB}') AS businesses,
           (SELECT count(*)::int FROM public.business_memberships WHERE business_id='${businessB}') AS memberships,
           (SELECT count(*)::int FROM public.business_member_permissions
              WHERE business_id='${businessB}') AS permissions
  `);
  const activeBusinessMetadata = await asUser('authenticated', ownerA, `
    SELECT (SELECT count(*)::int FROM public.businesses WHERE id='${businessA}') AS businesses,
           (SELECT count(*)::int FROM public.business_memberships WHERE business_id='${businessA}') AS memberships
  `);
  check('inactive business hides business, own membership, and own permission metadata',
    inactiveBusinessMetadata.rows[0].businesses === 0
    && inactiveBusinessMetadata.rows[0].memberships === 0
    && inactiveBusinessMetadata.rows[0].permissions === 0);
  check('active business metadata visibility is preserved',
    activeBusinessMetadata.rows[0].businesses === 1
    && activeBusinessMetadata.rows[0].memberships === 1);

  await expectUserError('authenticated users cannot read the platform feature flag',
    'authenticated', ownerA,
    'SELECT enabled FROM public.platform_feature_flags WHERE feature_key=\'temporary_access\'', '42501');
  const clientFeatureFlag = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_temporary_access_is_enabled() AS enabled');
  check('authenticated clients can read only the non-sensitive feature state',
    clientFeatureFlag.rows[0].enabled === false);

  const rpcAcl = (await db.query(`
    SELECT has_function_privilege('anon','public.aamaz_manage_temporary_access(uuid,uuid,text,jsonb)','EXECUTE') AS anon_exec,
           has_function_privilege('authenticated','public.aamaz_manage_temporary_access(uuid,uuid,text,jsonb)','EXECUTE') AS authenticated_exec,
           has_function_privilege('service_role','public.aamaz_manage_temporary_access(uuid,uuid,text,jsonb)','EXECUTE') AS service_exec
  `)).rows[0];
  check('management RPC is service-role only', !rpcAcl.anon_exec && !rpcAcl.authenticated_exec && rpcAcl.service_exec);
  const viewHelperAcl = (await db.query(`
    SELECT has_function_privilege('anon','public.aamaz_has_module_view_access(uuid,text)','EXECUTE') AS anon_exec,
           has_function_privilege('authenticated','public.aamaz_has_module_view_access(uuid,text)','EXECUTE') AS authenticated_exec
  `)).rows[0];
  check('module access helper is available only to authenticated users', !viewHelperAcl.anon_exec && viewHelperAcl.authenticated_exec);
  const actionHelperAcl = (await db.query(
    "SELECT has_function_privilege('anon','public.aamaz_has_module_action_access(uuid,text,text)','EXECUTE') AS anon_exec, has_function_privilege('authenticated','public.aamaz_has_module_action_access(uuid,text,text)','EXECUTE') AS authenticated_exec"
  )).rows[0];
  check('module action helper is available only to authenticated users', !actionHelperAcl.anon_exec && actionHelperAcl.authenticated_exec);

  const initialSettings = await asUser('authenticated', viewerA,
    `SELECT business_id FROM public.business_settings WHERE business_id='${businessA}'`);
  check('read-only member cannot read business configuration by default', initialSettings.rows.length === 0);
  const initialView = await asUser('authenticated', viewerA,
    `SELECT public.aamaz_has_module_view_access('${businessA}','business_configuration') AS allowed`);
  check('database module helper denies an ungranted module', initialView.rows[0].allowed === false);

  // Seed an otherwise valid active grant while enabled, then disable the
  // shared switch to verify API-equivalent RLS behavior without deleting it.
  await db.query("UPDATE public.platform_feature_flags SET enabled=true WHERE feature_key='temporary_access'");
  const disabledProbePayload = grantPayload(viewerMembershipA);
  await db.query(`INSERT INTO public.business_temporary_access
    (business_id,membership_id,grant_kind,temporary_role,module_key,starts_at,expires_at,reason,granted_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [businessA, viewerMembershipA,
      disabledProbePayload.grant_kind, disabledProbePayload.temporary_role,
      disabledProbePayload.module_key, disabledProbePayload.starts_at,
      disabledProbePayload.expires_at, disabledProbePayload.reason, ownerA]);
  await db.query("UPDATE public.platform_feature_flags SET enabled=false WHERE feature_key='temporary_access'");
  const disabledGrantRead = await asUser('authenticated', viewerA,
    `SELECT id FROM public.business_temporary_access WHERE membership_id='${viewerMembershipA}'`);
  const disabledGrantResource = await asUser('authenticated', viewerA,
    `SELECT business_id FROM public.business_settings WHERE business_id='${businessA}'`);
  const disabledGrantPermission = await asUser('authenticated', viewerA,
    `SELECT public.aamaz_has_module_view_access('${businessA}','business_configuration') AS allowed`);
  check('database flag disabled blocks grant metadata and protected module reads',
    disabledGrantRead.rows.length === 0 && disabledGrantResource.rows.length === 0
    && disabledGrantPermission.rows[0].allowed === false);
  await expectError('database rejects a new grant while the feature is disabled',
    `SELECT public.aamaz_manage_temporary_access(
      '${businessA}','${ownerA}','grant','${JSON.stringify(grantPayload(viewerMembershipA))}'::jsonb)`,
    '55000');
  await db.query(`DELETE FROM public.business_temporary_access
    WHERE business_id=$1 AND membership_id=$2`, [businessA, viewerMembershipA]);
  await db.query("UPDATE public.platform_feature_flags SET enabled=true WHERE feature_key='temporary_access'");
  const staffSettings = await asUser('authenticated', staffA,
    `SELECT business_id FROM public.business_settings WHERE business_id='${businessA}'`);
  const accountantSettings = await asUser('authenticated', accountantA,
    `SELECT business_id FROM public.business_settings WHERE business_id='${businessA}'`);
  const suspendedSettings = await asUser('authenticated', inactiveMember,
    `SELECT business_id FROM public.business_settings WHERE business_id='${businessA}'`);
  check('settings RLS preserves staff/accountant reads and rejects suspended memberships',
    staffSettings.rows.length === 1 && accountantSettings.rows.length === 1 && suspendedSettings.rows.length === 0);
  const adminSettingsEdit = await asUser('authenticated', adminA,
    "UPDATE public.business_settings SET invoice_prefix='ADMIN_EDIT' WHERE business_id=$1 RETURNING business_id",
    [businessA]);
  check('active admin retains the existing business-settings edit path', adminSettingsEdit.rows.length === 1);
  await db.query("UPDATE public.business_settings SET invoice_prefix='INV' WHERE business_id=$1", [businessA]);
  await db.query(
    "INSERT INTO public.business_member_permissions(business_id,membership_id,module_key,can_view,can_edit) VALUES ($1,$2,'business_configuration',true,false)",
    [businessA, adminMembershipA]);
  const adminExplicitDenyEdit = await asUser('authenticated', adminA,
    "UPDATE public.business_settings SET invoice_prefix='MUST_NOT_WRITE' WHERE business_id=$1 RETURNING business_id",
    [businessA]);
  check('explicit business-settings edit denial applies in direct database access',
    adminExplicitDenyEdit.rows.length === 0);
  await db.query("DELETE FROM public.business_member_permissions WHERE membership_id=$1", [adminMembershipA]);

  const productInsert = await asUser('authenticated', ownerA,
    "INSERT INTO public.business_products(business_id,sku,product_name,category,base_unit,track_stock) VALUES ('" +
    businessA + "','SYN-001','Synthetic Product','Test','each',true) RETURNING id,sku");
  const productId = productInsert.rows[0].id;
  const productCreateAudit = await db.query(
    "SELECT actor_user_id,action,details FROM public.business_audit_events WHERE entity_id=$1 AND action='product_created'",
    [productId]);
  check('owner creates a tenant-scoped product and receives transactional audit',
    productInsert.rows.length === 1 && productInsert.rows[0].sku === 'SYN-001'
    && productCreateAudit.rows.length === 1
    && productCreateAudit.rows[0].actor_user_id === ownerA
    && productCreateAudit.rows[0].action === 'product_created');
  const identifierAudit = await db.query(
    "SELECT actor_user_id,action,details FROM public.business_audit_events WHERE entity_id=$1 AND action='identifier_registered'",
    [productId]);
  const productAlias = await db.query(
    "SELECT identifier_value FROM public.identifier_aliases WHERE business_id=$1 AND entity_type='product' AND entity_id=$2 AND is_current=true",
    [businessA, productId]);
  check('manual product identifier receives a tenant-scoped alias and separate audit',
    productAlias.rows.length === 1 && productAlias.rows[0].identifier_value === 'SYN-001'
    && identifierAudit.rows.length === 1
    && identifierAudit.rows[0].actor_user_id === ownerA
    && identifierAudit.rows[0].action === 'identifier_registered');

  const inventorySetting = await db.query(
    'SELECT posting_enabled FROM public.business_inventory_settings WHERE business_id=$1',
    [businessA]);
  check('inventory posting defaults off for existing businesses',
    inventorySetting.rows.length === 1 && inventorySetting.rows[0].posting_enabled === false);
  await expectUserError('stock adjustment is rejected while posting is disabled', 'authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '55000',
    [businessA, productId, 1, 'Synthetic opening check', 'stock-disabled-001', null]);
  await expectUserError('authenticated users cannot enable stock posting directly', 'authenticated', ownerA,
    "UPDATE public.business_inventory_settings SET posting_enabled=true WHERE business_id='" + businessA + "'", '42501');

  await db.query(
    'UPDATE public.business_inventory_settings SET posting_enabled=true WHERE business_id=$1',
    [businessA]);
  await expectUserError('admin cannot approve stock without an explicit permission', 'authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '42501',
    [businessA, productId, 1, 'Synthetic adjustment', 'admin-denied-001', null]);
  await db.query(`INSERT INTO public.business_member_permissions
    (business_id,membership_id,module_key,can_view,can_approve)
    VALUES ($1,$2,'inventory_products',true,true)`, [businessA, adminMembershipA]);
  const adminAdjustment = await asUser('authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6) AS result',
    [businessA, productId, 10, 'Synthetic count correction', 'stock-adjust-001', null]);
  const firstMovement = adminAdjustment.rows[0].result.movement;
  check('admin with explicit approval permission can post a stock adjustment',
    adminAdjustment.rows[0].result.quantity_on_hand === 10
    && firstMovement.actor_user_id === adminA
    && firstMovement.movement_type === 'adjustment_increase');

  const adjustmentReplay = await asUser('authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6) AS result',
    [businessA, productId, 10, 'Synthetic count correction', 'stock-adjust-001', null]);
  const movementCountAfterReplay = await db.query(
    'SELECT count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1',
    [businessA]);
  check('same stock idempotency key returns the original movement without double counting',
    adjustmentReplay.rows[0].result.replayed === true
    && movementCountAfterReplay.rows[0].n === 1
    && adjustmentReplay.rows[0].result.quantity_on_hand === 10);
  await expectUserError('same idempotency key cannot be reused for different stock data', 'authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '22023',
    [businessA, productId, 9, 'Different adjustment', 'stock-adjust-001', null]);

  await expectUserError('stock adjustment cannot create negative on-hand quantity', 'authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '23514',
    [businessA, productId, -11, 'Synthetic negative test', 'stock-adjust-negative-001', null]);
  const reversal = await asUser('authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6) AS result',
    [businessA, productId, -10, 'Reverse incorrect synthetic count', 'stock-adjust-reversal-001', firstMovement.id]);
  const reversalMovementId = reversal.rows[0].result.movement.id;
  const reversalReplay = await asUser('authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6) AS result',
    [businessA, productId, -10, 'Reverse incorrect synthetic count', 'stock-adjust-reversal-001', firstMovement.id]);
  check('adjustment reversal is linked, balanced and idempotent',
    reversal.rows[0].result.quantity_on_hand === 0
    && reversal.rows[0].result.movement.reverses_movement_id === firstMovement.id
    && reversalReplay.rows[0].result.replayed === true);
  await expectUserError('an adjustment can only be reversed once', 'authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '22023',
    [businessA, productId, -10, 'Duplicate reversal', 'stock-adjust-reversal-002', firstMovement.id]);

  await asUser('authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [businessA, productId, 5, 'Synthetic increase', 'stock-adjust-002', null]);
  await asUser('authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [businessA, productId, -2, 'Synthetic decrease', 'stock-adjust-003', null]);
  const balance = await db.query(
    'SELECT quantity_on_hand FROM public.business_stock_control WHERE business_id=$1 AND product_id=$2',
    [businessA, productId]);
  const movementTotals = await db.query(`SELECT sum(quantity_delta)::numeric(18,3) AS total,
    count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1 AND product_id=$2`,
    [businessA, productId]);
  const stockAudit = await db.query(`SELECT count(*)::int AS n FROM public.business_audit_events
    WHERE business_id=$1 AND entity_type='stock_movement' AND action='stock_adjusted'`, [businessA]);
  check('authoritative Stock Control reconciles to the movement ledger and audit history',
    balance.rows[0].quantity_on_hand === '3.000'
    && movementTotals.rows[0].total === '3.000'
    && movementTotals.rows[0].n === 4
    && stockAudit.rows[0].n === 4,
    JSON.stringify({balance: balance.rows[0], movements: movementTotals.rows[0], audit: stockAudit.rows[0]}));

  await expectUserError('staff cannot post stock even when they can view inventory', 'authenticated', staffA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '42501',
    [businessA, productId, 1, 'Unauthorized synthetic attempt', 'stock-staff-001', null]);
  await expectUserError('authenticated users cannot directly rewrite stock control', 'authenticated', adminA,
    "UPDATE public.business_stock_control SET quantity_on_hand=99 WHERE business_id='" + businessA + "'", '42501');
  await expectUserError('authenticated users cannot directly insert movement history', 'authenticated', adminA,
    "INSERT INTO public.business_stock_movements(business_id,product_id,movement_type,quantity_delta,quantity_before,quantity_after,reason,idempotency_key) VALUES ('" +
    businessA + "','" + productId + "','adjustment_increase',1,3,4,'forged','forged-001')", '42501');

  await db.exec(`CREATE FUNCTION public.reject_stock_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.action = 'stock_adjusted' THEN
        RAISE EXCEPTION 'synthetic stock audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_stock_audit BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_stock_audit();`);
  await expectUserError('audit failure aborts an inventory adjustment transaction', 'authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '23514',
    [businessA, productId, 1, 'Synthetic audit rollback', 'stock-audit-rollback-001', null]);
  await db.exec('DROP TRIGGER reject_stock_audit ON public.business_audit_events; DROP FUNCTION public.reject_stock_audit();');
  const stockAfterAuditFailure = await db.query(
    'SELECT quantity_on_hand FROM public.business_stock_control WHERE business_id=$1 AND product_id=$2',
    [businessA, productId]);
  const movementAfterAuditFailure = await db.query(
    'SELECT count(*)::int AS n FROM public.business_stock_movements WHERE business_id=$1 AND product_id=$2',
    [businessA, productId]);
  check('failed stock audit leaves balance and movement ledger unchanged',
    stockAfterAuditFailure.rows[0].quantity_on_hand === '3.000'
    && movementAfterAuditFailure.rows[0].n === 4);

  await expectUserError('product identity and creation timestamp cannot be supplied by clients', 'authenticated', ownerA,
    "INSERT INTO public.business_products(business_id,id,sku,product_name,created_at) VALUES ('" +
    businessA + "','40000000-0000-0000-0000-000000000001','SYN-099','Forged Product',now() - interval '1 year')", '42501');
  const staffProducts = await asUser('authenticated', staffA,
    "SELECT id FROM public.business_products WHERE business_id='" + businessA + "'");
  const readonlyProducts = await asUser('authenticated', viewerA,
    "SELECT id FROM public.business_products WHERE business_id='" + businessA + "'");
  const inactiveBusinessProducts = await asUser('authenticated', inactiveBusinessViewer,
    "SELECT id FROM public.business_products WHERE business_id='" + businessB + "'");
  check('inventory viewers read only their active business products',
    staffProducts.rows.length === 1 && readonlyProducts.rows.length === 0
    && inactiveBusinessProducts.rows.length === 0);
  const ownerAuditRead = await asUser('authenticated', ownerA,
    "SELECT id FROM public.business_audit_events WHERE entity_id='" + productId + "' AND action='product_created'");
  const staffAuditRead = await asUser('authenticated', staffA,
    "SELECT id FROM public.business_audit_events WHERE entity_id='" + productId + "' AND action='product_created'");
  const ownerIdentifierAuditRead = await asUser('authenticated', ownerA,
    "SELECT id FROM public.business_audit_events WHERE entity_id='" + productId + "' AND action='identifier_registered'");
  const staffIdentifierAuditRead = await asUser('authenticated', staffA,
    "SELECT id FROM public.business_audit_events WHERE entity_id='" + productId + "' AND action='identifier_registered'");
  check('product audit is readable by administration viewers only',
    ownerAuditRead.rows.length === 1 && staffAuditRead.rows.length === 0);
  check('identifier registration audit remains visible only to administration viewers',
    ownerIdentifierAuditRead.rows.length === 1 && staffIdentifierAuditRead.rows.length === 0);
  await db.query(
    "INSERT INTO public.business_member_permissions(business_id,membership_id,module_key,can_view) VALUES ($1,$2,'inventory_products',false)",
    [businessA, staffMembershipA]);
  const deniedProductRead = await asUser('authenticated', staffA,
    "SELECT id FROM public.business_products WHERE business_id='" + businessA + "'");
  check('explicit inventory view denial applies at the product table RLS boundary',
    deniedProductRead.rows.length === 0);
  await db.query("DELETE FROM public.business_member_permissions WHERE membership_id=$1", [staffMembershipA]);
  await expectUserError('non-owner cannot create products through direct Supabase access', 'authenticated', staffA,
    "INSERT INTO public.business_products(business_id,sku,product_name) VALUES ('" +
    businessA + "','SYN-002','Denied Product')", '42501');
  await expectUserError('duplicate business SKU is rejected', 'authenticated', ownerA,
    "INSERT INTO public.business_products(business_id,sku,product_name) VALUES ('" +
    businessA + "','SYN-001','Duplicate Product')", '23505');
  await expectUserError('product tenant identity cannot be changed', 'authenticated', ownerA,
    "UPDATE public.business_products SET business_id='" + businessB + "' WHERE id='" +
    productId + "'", '42501');
  await expectUserError('product creation timestamp cannot be rewritten', 'authenticated', ownerA,
    "UPDATE public.business_products SET created_at=now() WHERE id='" + productId + "'", '42501');
  await asUser('authenticated', ownerA,
    "UPDATE public.business_products SET product_name='Synthetic Product Updated' WHERE id='" +
    productId + "'");
  await asUser('authenticated', ownerA,
    "UPDATE public.business_products SET is_active=false WHERE id='" + productId + "'");
  const productHistory = await db.query(
    "SELECT action FROM public.business_audit_events WHERE entity_id=$1 AND action IN ('product_created','product_updated','product_archived') ORDER BY id",
    [productId]);
  check('product update and archive create before/after history in the same transaction',
    productHistory.rows.map(row => row.action).join(',') === 'product_created,product_updated,product_archived');
  await expectUserError('authenticated users cannot hard-delete products', 'authenticated', ownerA,
    "DELETE FROM public.business_products WHERE id='" + productId + "'", '42501');

  const supplierCreate = await asUser('authenticated', ownerA,
    "INSERT INTO public.business_suppliers(business_id,source_supplier_id,legacy_supplier_id,supplier_name,website,contact_name,email,phone) VALUES ('" +
    businessA + "','SUP-TEST-001','LEG-TEST-001','Synthetic Supplier','https://supplier.example.invalid','Synthetic Contact','contact@example.invalid','000-555-0100') RETURNING id,supplier_name");
  const supplierId = supplierCreate.rows[0].id;
  const supplierAudit = await db.query(
    "SELECT actor_user_id,action,details::text AS details FROM public.business_audit_events WHERE entity_id=$1",
    [supplierId]);
  check('active owner creates a tenant-scoped supplier with transactional audit',
    supplierCreate.rows.length === 1 && supplierCreate.rows[0].supplier_name === 'Synthetic Supplier'
    && supplierAudit.rows.length === 1
    && supplierAudit.rows[0].actor_user_id === ownerA
    && supplierAudit.rows[0].action === 'supplier_created');
  check('supplier audit records contact field names without contact values',
    supplierAudit.rows[0].details.includes('contact_name')
    && !supplierAudit.rows[0].details.includes('Synthetic Contact')
    && !supplierAudit.rows[0].details.includes('contact@example.invalid')
    && !supplierAudit.rows[0].details.includes('000-555-0100'));
  const ownerSuppliers = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_suppliers WHERE business_id='${businessA}'`);
  const staffSuppliers = await asUser('authenticated', staffA,
    `SELECT id FROM public.business_suppliers WHERE business_id='${businessA}'`);
  const adminSuppliers = await asUser('authenticated', adminA,
    `SELECT id FROM public.business_suppliers WHERE business_id='${businessA}'`);
  const otherBusinessSuppliers = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_suppliers WHERE business_id='${businessB}'`);
  check('supplier contact rows are visible only to an active owner in that business',
    ownerSuppliers.rows.length === 1 && staffSuppliers.rows.length === 0
    && adminSuppliers.rows.length === 0 && otherBusinessSuppliers.rows.length === 0);
  await expectUserError('non-owner cannot create a supplier through direct database access', 'authenticated', staffA,
    "INSERT INTO public.business_suppliers(business_id,supplier_name) VALUES ('" +
    businessA + "','Denied Synthetic Supplier')", '42501');
  await expectError('duplicate source supplier ID is rejected within a business',
    "INSERT INTO public.business_suppliers(business_id,source_supplier_id,supplier_name) VALUES ('" +
    businessA + "','sup-test-001','Duplicate Synthetic Supplier')", '23505');
  await expectError('duplicate legacy supplier ID is rejected within a business',
    "INSERT INTO public.business_suppliers(business_id,legacy_supplier_id,supplier_name) VALUES ('" +
    businessA + "','LEG-TEST-001','Duplicate Synthetic Supplier')", '23505');
  await expectUserError('supplier identity and tenant cannot be changed', 'authenticated', ownerA,
    "UPDATE public.business_suppliers SET id='40000000-0000-0000-0000-000000000002' WHERE id='" +
    supplierId + "'", '42501');
  await expectUserError('supplier creation timestamp cannot be rewritten', 'authenticated', ownerA,
    "UPDATE public.business_suppliers SET created_at=now() WHERE id='" + supplierId + "'", '42501');
  await asUser('authenticated', ownerA,
    "UPDATE public.business_suppliers SET supplier_name='Synthetic Supplier Updated' WHERE id='" + supplierId + "'");
  await asUser('authenticated', ownerA,
    "UPDATE public.business_suppliers SET is_active=false WHERE id='" + supplierId + "'");
  const supplierHistory = await db.query(
    "SELECT action FROM public.business_audit_events WHERE entity_id=$1 AND action IN ('supplier_created','supplier_updated','supplier_deactivated') ORDER BY id",
    [supplierId]);
  check('supplier updates and deactivation create transactional audit events',
    supplierHistory.rows.map(row => row.action).join(',') === 'supplier_created,supplier_updated,supplier_deactivated');
  await expectUserError('authenticated owner cannot hard-delete suppliers', 'authenticated', ownerA,
    "DELETE FROM public.business_suppliers WHERE id='" + supplierId + "'", '42501');
  const accountNumberColumn = await db.query(`
    SELECT count(*)::int AS n FROM pg_attribute
    WHERE attrelid='public.business_suppliers'::regclass AND attname='account_number' AND NOT attisdropped
  `);
  check('supplier table does not store supplier account numbers', accountNumberColumn.rows[0].n === 0);
  await db.exec(`CREATE FUNCTION public.reject_supplier_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.entity_type = 'supplier' THEN
        RAISE EXCEPTION 'synthetic supplier audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_supplier_audit BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_supplier_audit();`);
  await expectError('supplier audit failure aborts the supplier transaction',
    "INSERT INTO public.business_suppliers(business_id,supplier_name) VALUES ('" +
    businessA + "','Synthetic Rollback Supplier')", '23514');
  await db.exec('DROP TRIGGER reject_supplier_audit ON public.business_audit_events; DROP FUNCTION public.reject_supplier_audit();');
  const supplierRollback = await db.query(
    "SELECT count(*)::int AS n FROM public.business_suppliers WHERE supplier_name='Synthetic Rollback Supplier'");
  check('failed supplier audit leaves no supplier row', supplierRollback.rows[0].n === 0);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES ('${ownerC}','owner-c@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES ('${businessC}','Synthetic Other Active Business',true);
    INSERT INTO public.business_memberships(id,business_id,user_id,role,is_active)
      VALUES ('${ownerMembershipC}','${businessC}','${ownerC}','owner',true);
  `);
  const newBusinessInventorySetting = await db.query(
    'SELECT posting_enabled FROM public.business_inventory_settings WHERE business_id=$1',
    [businessC]);
  check('new businesses receive a disabled inventory posting setting',
    newBusinessInventorySetting.rows.length === 1
    && newBusinessInventorySetting.rows[0].posting_enabled === false);
  const businessCProduct = await asUser('authenticated', ownerC,
    "INSERT INTO public.business_products(business_id,sku,product_name,base_unit,track_stock) VALUES ('" +
    businessC + "','SYN-C-001','Synthetic Other Business Product','each',true) RETURNING id");
  const businessCProductId = businessCProduct.rows[0].id;
  await db.query(
    'UPDATE public.business_inventory_settings SET posting_enabled=true WHERE business_id=$1',
    [businessC]);
  await asUser('authenticated', ownerC,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [businessC, businessCProductId, 4, 'Synthetic isolated balance', 'stock-business-c-001', null]);
  const crossTenantStock = await asUser('authenticated', ownerA,
    `SELECT product_id FROM public.business_stock_control WHERE business_id='${businessC}'`);
  check('Stock Control RLS prevents cross-business reads', crossTenantStock.rows.length === 0);
  await expectUserError('inventory RPC rejects an actor from another business', 'authenticated', ownerA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '42501',
    [businessC, businessCProductId, 1, 'Cross-business attempt', 'stock-cross-tenant-001', null]);
  const crossBusinessAudit = await asUser('authenticated', ownerC,
    `SELECT id FROM public.business_audit_events WHERE entity_id='${productId}'`);
  check('business audit RLS hides another tenant event from a different owner',
    crossBusinessAudit.rows.length === 0);
  const customerCreate = await asUser('authenticated', ownerA,
    "INSERT INTO public.business_customers(business_id,source_customer_id,legacy_customer_id,customer_type,customer_name,business_name,email,phone,address_line_1,address_line_2,suburb,state,postcode,country) VALUES ('" +
    businessA + "','CUS-TEST-001','LEG-CUS-001','Business','Synthetic Customer Name','Synthetic Test Company','customer@example.invalid','000-555-0134','1 Synthetic Road','Unit 2','Testville','WA','6000','Australia') RETURNING id,customer_type");
  const customerId = customerCreate.rows[0].id;
  const customerAudit = await db.query(
    "SELECT actor_user_id,action,details::text AS details FROM public.business_audit_events WHERE entity_id=$1",
    [customerId]);
  check('active owner creates a tenant-scoped customer with transactional audit',
    customerCreate.rows.length === 1 && customerCreate.rows[0].customer_type === 'Business'
    && customerAudit.rows.length === 1
    && customerAudit.rows[0].actor_user_id === ownerA
    && customerAudit.rows[0].action === 'customer_created');
  check('customer audit records changed fields but redacts every contact and address value',
    customerAudit.rows[0].details.includes('customer_name')
    && !customerAudit.rows[0].details.includes('Synthetic Customer Name')
    && !customerAudit.rows[0].details.includes('Synthetic Test Company')
    && !customerAudit.rows[0].details.includes('customer@example.invalid')
    && !customerAudit.rows[0].details.includes('000-555-0134')
    && !customerAudit.rows[0].details.includes('1 Synthetic Road')
    && !customerAudit.rows[0].details.includes('Testville'));
  const ownerCustomers = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_customers WHERE business_id='${businessA}'`);
  const staffCustomers = await asUser('authenticated', staffA,
    `SELECT id FROM public.business_customers WHERE business_id='${businessA}'`);
  const adminCustomers = await asUser('authenticated', adminA,
    `SELECT id FROM public.business_customers WHERE business_id='${businessA}'`);
  const otherBusinessCustomers = await asUser('authenticated', inactiveBusinessViewer,
    `SELECT id FROM public.business_customers WHERE business_id='${businessA}'`);
  check('customer contact rows are visible only to an active owner in that business',
    ownerCustomers.rows.length === 1 && staffCustomers.rows.length === 0
    && adminCustomers.rows.length === 0 && otherBusinessCustomers.rows.length === 0);
  const sameSourceOtherBusiness = await asUser('authenticated', ownerC,
    "INSERT INTO public.business_customers(business_id,source_customer_id,customer_type,customer_name) VALUES ('" +
    businessC + "','CUS-TEST-001','Business','Other Synthetic Customer') RETURNING id");
  const ownerACannotSeeOtherBusiness = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_customers WHERE business_id='${businessC}'`);
  const ownerCSeesOwnBusiness = await asUser('authenticated', ownerC,
    `SELECT id FROM public.business_customers WHERE business_id='${businessC}'`);
  check('duplicate source IDs remain legal across businesses while tenant RLS isolates rows',
    sameSourceOtherBusiness.rows.length === 1 && ownerACannotSeeOtherBusiness.rows.length === 0
    && ownerCSeesOwnBusiness.rows.length === 1);
  await expectUserError('non-owner cannot create a customer through direct database access', 'authenticated', staffA,
    "INSERT INTO public.business_customers(business_id,customer_type,customer_name) VALUES ('" +
    businessA + "','Individual','Denied Synthetic Customer')", '42501');
  await expectError('duplicate source customer ID is rejected within a business',
    "INSERT INTO public.business_customers(business_id,source_customer_id,customer_type,customer_name) VALUES ('" +
    businessA + "','cus-test-001','Business','Duplicate Synthetic Customer')", '23505');
  await expectError('duplicate legacy customer ID is rejected within a business',
    "INSERT INTO public.business_customers(business_id,legacy_customer_id,customer_type,customer_name) VALUES ('" +
    businessA + "','LEG-CUS-001','Business','Duplicate Synthetic Customer')", '23505');
  await expectError('customer type is restricted to the observed source values',
    "INSERT INTO public.business_customers(business_id,customer_type,customer_name) VALUES ('" +
    businessA + "','Consumer','Invalid Synthetic Customer')", '23514');
  await expectUserError('customer identity and tenant cannot be changed', 'authenticated', ownerA,
    "UPDATE public.business_customers SET business_id='" + businessB + "' WHERE id='" + customerId + "'", '42501');
  await expectUserError('customer creation timestamp cannot be rewritten', 'authenticated', ownerA,
    "UPDATE public.business_customers SET created_at=now() WHERE id='" + customerId + "'", '42501');
  await asUser('authenticated', ownerA,
    "UPDATE public.business_customers SET customer_name='Updated Synthetic Customer' WHERE id='" + customerId + "'");
  await asUser('authenticated', ownerA,
    "UPDATE public.business_customers SET is_active=false WHERE id='" + customerId + "'");
  await asUser('authenticated', ownerA,
    "UPDATE public.business_customers SET is_active=true WHERE id='" + customerId + "'");
  const customerHistory = await db.query(
    "SELECT action FROM public.business_audit_events WHERE entity_id=$1 AND action IN ('customer_created','customer_updated','customer_deactivated','customer_reactivated') ORDER BY id",
    [customerId]);
  check('customer edits, deactivation and reactivation create ordered audit events',
    customerHistory.rows.map(row => row.action).join(',') === 'customer_created,customer_updated,customer_deactivated,customer_reactivated');
  await expectUserError('authenticated owner cannot hard-delete customers', 'authenticated', ownerA,
    "DELETE FROM public.business_customers WHERE id='" + customerId + "'", '42501');
  const excludedCustomerColumns = await db.query(`
    SELECT count(*)::int AS n FROM pg_attribute
    WHERE attrelid='public.business_customers'::regclass
      AND attname IN ('trusted_customer','notes','credit_limit','gst_rate') AND NOT attisdropped
  `);
  check('customer table omits unapproved trust, notes and financial fields', excludedCustomerColumns.rows[0].n === 0);
  await db.exec(`CREATE FUNCTION public.reject_customer_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.entity_type = 'customer' THEN
        RAISE EXCEPTION 'synthetic customer audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_customer_audit BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_customer_audit();`);
  await expectError('customer audit failure aborts the customer transaction',
    "INSERT INTO public.business_customers(business_id,customer_type,customer_name) VALUES ('" +
    businessA + "','Individual','Synthetic Rollback Customer')", '23514');
  await db.exec('DROP TRIGGER reject_customer_audit ON public.business_audit_events; DROP FUNCTION public.reject_customer_audit();');
  const customerRollback = await db.query(
    "SELECT count(*)::int AS n FROM public.business_customers WHERE customer_name='Synthetic Rollback Customer'");
  check('failed customer audit leaves no customer row', customerRollback.rows[0].n === 0);

  await asUser('authenticated', ownerA,
    "UPDATE public.business_products SET is_active=true WHERE id='"+productId+"'");

  const orderLinesTwo = JSON.stringify([{product_id:productId,quantity:'2.000'}]);
  const capturedOrder = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5) AS result',
    [businessA,customerId,'manual',orderLinesTwo,'sales-order-create-001']);
  const salesOrderId = capturedOrder.rows[0].result.order_id;
  const captureReplay = await asUser('authenticated', ownerA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5) AS result',
    [businessA,customerId,'manual',orderLinesTwo,'sales-order-create-001']);
  check('quantity-only order capture is tenant-scoped and idempotent',
    capturedOrder.rows[0].result.status==='captured' && captureReplay.rows[0].result.replayed===true
    && captureReplay.rows[0].result.order_id===salesOrderId);
  await expectUserError('staff cannot create an order through the database RPC', 'authenticated', staffA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5)', '42501',
    [businessA,customerId,'manual',orderLinesTwo,'staff-order-create-001']);
  await expectUserError('order idempotency keys cannot be reused for changed data', 'authenticated', ownerA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5)', '22023',
    [businessA,customerId,'manual',JSON.stringify([{product_id:productId,quantity:'1.000'}]),'sales-order-create-001']);
  await expectUserError('orders cannot reference another business customer', 'authenticated', ownerA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5)', 'P0002',
    [businessA,sameSourceOtherBusiness.rows[0].id,'manual',orderLinesTwo,'cross-customer-order-001']);
  await expectUserError('orders cannot contain duplicate product lines', 'authenticated', ownerA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5)', '22023',
    [businessA,customerId,'manual',JSON.stringify([
      {product_id:productId,quantity:'1.000'},{product_id:productId,quantity:'1.000'}
    ]),'duplicate-product-order-001']);

  await db.query('UPDATE public.business_inventory_settings SET posting_enabled=false WHERE business_id=$1',[businessA]);
  await expectUserError('captured order cannot reserve stock while inventory posting is disabled', 'authenticated', ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6)', '55000',
    [businessA,salesOrderId,'reserve','[]',null,'sales-order-reserve-disabled-001']);
  await db.query('UPDATE public.business_inventory_settings SET posting_enabled=true WHERE business_id=$1',[businessA]);
  await db.exec(`CREATE FUNCTION public.reject_sales_order_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.entity_type = 'sales_order' THEN
        RAISE EXCEPTION 'synthetic sales order audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_sales_order_audit BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_sales_order_audit();`);
  await expectUserError('reservation and audit commit atomically', 'authenticated', ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6)', '23514',
    [businessA,salesOrderId,'reserve','[]',null,'sales-order-reserve-audit-001']);
  await db.exec('DROP TRIGGER reject_sales_order_audit ON public.business_audit_events; DROP FUNCTION public.reject_sales_order_audit();');
  const afterReserveAuditFailure = await db.query(`SELECT o.status,
    (SELECT count(*)::int FROM public.business_stock_reservation_events e WHERE e.order_id=o.id) AS reservations,
    (SELECT count(*)::int FROM public.business_sales_order_events e WHERE e.order_id=o.id) AS events
    FROM public.business_sales_orders o WHERE o.id=$1`,[salesOrderId]);
  check('failed reservation audit leaves order and reservation ledgers unchanged',
    afterReserveAuditFailure.rows[0].status==='captured'
    && afterReserveAuditFailure.rows[0].reservations===0
    && afterReserveAuditFailure.rows[0].events===1);

  await expectUserError('admin database RPC requires explicit sales creation permission', 'authenticated', adminA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5)', '42501',
    [businessA,customerId,'manual',orderLinesTwo,'admin-order-create-denied-002']);
  await db.query(`INSERT INTO public.business_member_permissions
    (business_id,membership_id,module_key,can_view,can_create,can_approve)
    VALUES ($1,$2,'sales_markets',true,true,true)`,[businessA,adminMembershipA]);
  await db.query(`UPDATE public.business_member_permissions SET can_view=false
    WHERE membership_id=$1 AND module_key='inventory_products'`,[adminMembershipA]);
  await expectUserError('sales create grant cannot bypass an explicit inventory view denial', 'authenticated', adminA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5)', '42501',
    [businessA,customerId,'manual',orderLinesTwo,'admin-no-inventory-view-001']);
  await db.query(`UPDATE public.business_member_permissions SET can_view=true
    WHERE membership_id=$1 AND module_key='inventory_products'`,[adminMembershipA]);
  await db.query(`DELETE FROM public.business_member_permissions
    WHERE membership_id=$1 AND module_key='sales_markets'`,[adminMembershipA]);

  const beforeReservation = await db.query(
    'SELECT quantity_on_hand FROM public.business_stock_control WHERE business_id=$1 AND product_id=$2',
    [businessA,productId]);
  const reserved = await asUser('authenticated',ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [businessA,salesOrderId,'reserve','[]',null,'sales-order-reserve-001']);
  const afterReservation = await db.query(`SELECT s.quantity_on_hand,
    sum(l.reserved_quantity-l.fulfilled_quantity-l.released_quantity)::numeric(18,3) AS active_reserved
    FROM public.business_stock_control s JOIN public.business_sales_order_lines l
      ON l.business_id=s.business_id AND l.product_id=s.product_id
    WHERE s.business_id=$1 AND s.product_id=$2 GROUP BY s.quantity_on_hand`,[businessA,productId]);
  check('reservation reduces available stock without changing physical on-hand',
    reserved.rows[0].result.status==='reserved'
    && beforeReservation.rows[0].quantity_on_hand===afterReservation.rows[0].quantity_on_hand
    && afterReservation.rows[0].active_reserved==='2.000');
  await expectUserError('adjustments cannot consume stock already reserved for orders', 'authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '23514',
    [businessA,productId,-2,'Synthetic reserved stock guard','reserved-floor-001',null]);
  await expectUserError('admin cannot reserve or fulfil orders without explicit sales approval', 'authenticated', adminA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6)', '42501',
    [businessA,salesOrderId,'reserve','[]',null,'admin-order-approve-denied-001']);

  const orderLineId = (await db.query(
    'SELECT id FROM public.business_sales_order_lines WHERE order_id=$1',[salesOrderId])).rows[0].id;
  const partialFulfil = JSON.stringify([{line_id:orderLineId,quantity:'1.000'}]);
  const fulfilledPart = await asUser('authenticated',ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [businessA,salesOrderId,'fulfil',partialFulfil,null,'sales-order-fulfil-001']);
  const fulfilReplay = await asUser('authenticated',ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [businessA,salesOrderId,'fulfil',JSON.stringify([{line_id:orderLineId,quantity:'1'}]),null,'sales-order-fulfil-001']);
  const afterPartialFulfil = await db.query(`SELECT s.quantity_on_hand,
    l.reserved_quantity,l.fulfilled_quantity,l.released_quantity,o.status
    FROM public.business_stock_control s
    JOIN public.business_sales_order_lines l ON l.business_id=s.business_id AND l.product_id=s.product_id
    JOIN public.business_sales_orders o ON o.id=l.order_id
    WHERE o.id=$1`,[salesOrderId]);
  check('partial fulfilment deducts stock once and idempotent replay does not deduct twice',
    fulfilledPart.rows[0].result.status==='partially_fulfilled'
    && fulfilReplay.rows[0].result.replayed===true
    && afterPartialFulfil.rows[0].quantity_on_hand==='2.000'
    && afterPartialFulfil.rows[0].fulfilled_quantity==='1.000'
    && afterPartialFulfil.rows[0].status==='partially_fulfilled');
  await expectUserError('fulfilment cannot exceed the unfulfilled reservation', 'authenticated', ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6)', '22023',
    [businessA,salesOrderId,'fulfil',JSON.stringify([{line_id:orderLineId,quantity:'2.000'}]),null,'sales-order-fulfil-too-much-001']);
  const cancelled = await asUser('authenticated',ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [businessA,salesOrderId,'cancel','[]','Customer cancelled remaining quantity','sales-order-cancel-001']);
  const cancelReplay = await asUser('authenticated',ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [businessA,salesOrderId,'cancel','[]','Customer cancelled remaining quantity','sales-order-cancel-001']);
  const cancelledLine = await db.query(`SELECT o.status,l.reserved_quantity,l.fulfilled_quantity,
    l.released_quantity,s.quantity_on_hand FROM public.business_sales_orders o
    JOIN public.business_sales_order_lines l ON l.business_id=o.business_id AND l.order_id=o.id
    JOIN public.business_stock_control s ON s.business_id=l.business_id AND s.product_id=l.product_id
    WHERE o.id=$1`,[salesOrderId]);
  check('cancellation releases only the remaining reservation and preserves fulfilled stock deduction',
    cancelled.rows[0].result.status==='cancelled' && cancelReplay.rows[0].result.replayed===true
    && cancelledLine.rows[0].reserved_quantity==='2.000'
    && cancelledLine.rows[0].fulfilled_quantity==='1.000'
    && cancelledLine.rows[0].released_quantity==='1.000'
    && cancelledLine.rows[0].quantity_on_hand==='2.000');

  const orderLinesOne = JSON.stringify([{product_id:productId,quantity:'2.000'}]);
  const secondOrder = await asUser('authenticated',ownerA,
    'SELECT public.aamaz_create_sales_order($1,$2,$3,$4::jsonb,$5) AS result',
    [businessA,customerId,'online',orderLinesOne,'sales-order-create-002']);
  const secondOrderId = secondOrder.rows[0].result.order_id;
  await asUser('authenticated',ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6)',
    [businessA,secondOrderId,'reserve','[]',null,'sales-order-reserve-002']);
  const secondLineId = (await db.query(
    'SELECT id FROM public.business_sales_order_lines WHERE order_id=$1',[secondOrderId])).rows[0].id;
  const fullFulfil = await asUser('authenticated',ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [businessA,secondOrderId,'fulfil',JSON.stringify([{line_id:secondLineId,quantity:'2.000'}]),null,'sales-order-fulfil-002']);
  const fullFulfilReplay = await asUser('authenticated',ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6) AS result',
    [businessA,secondOrderId,'fulfil',JSON.stringify([{line_id:secondLineId,quantity:'2'}]),null,'sales-order-fulfil-002']);
  check('fully fulfilled order reaches a terminal state and supports safe replay',
    fullFulfil.rows[0].result.status==='fulfilled' && fullFulfilReplay.rows[0].result.replayed===true);
  await expectUserError('fully fulfilled orders cannot be cancelled or restocked by cancellation', 'authenticated', ownerA,
    'SELECT public.aamaz_transition_sales_order($1,$2,$3,$4::jsonb,$5,$6)', '22023',
    [businessA,secondOrderId,'cancel','[]','Refund requested','sales-order-cancel-fulfilled-001']);
  await expectUserError('adjustment reversal cannot silently restock an order fulfilment', 'authenticated', adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)', '22023',
    [businessA,productId,2,'Synthetic attempted sale reversal','reversal-order-stock-001',
      (await db.query("SELECT id FROM public.business_stock_movements WHERE movement_type='order_fulfilment' AND source_order_id=$1 LIMIT 1",[secondOrderId])).rows[0].id]);

  const stockReconcile = await db.query(`SELECT s.quantity_on_hand,
    sum(m.quantity_delta)::numeric(18,3) AS movement_total,
    count(*) FILTER (WHERE m.movement_type='order_fulfilment')::int AS order_deductions
    FROM public.business_stock_control s JOIN public.business_stock_movements m
      ON m.business_id=s.business_id AND m.product_id=s.product_id
    WHERE s.business_id=$1 AND s.product_id=$2 GROUP BY s.quantity_on_hand`,[businessA,productId]);
  const orderMovementSource = await db.query(`SELECT source_type,source_order_id,source_order_line_id,actor_user_id
    FROM public.business_stock_movements WHERE movement_type='order_fulfilment'
    ORDER BY created_at LIMIT 1`);
  check('fulfilment movement ledger reconciles to Stock Control and retains order provenance',
    stockReconcile.rows[0].quantity_on_hand==='0.000'
    && stockReconcile.rows[0].movement_total==='0.000'
    && stockReconcile.rows[0].order_deductions===2
    && orderMovementSource.rows[0].source_type==='sales_order'
    && orderMovementSource.rows[0].actor_user_id===ownerA);
  await expectUserError('authenticated clients cannot directly edit sales order lines', 'authenticated', ownerA,
    "UPDATE public.business_sales_order_lines SET quantity=99 WHERE order_id='"+salesOrderId+"'",'42501');
  await expectUserError('authenticated clients cannot directly insert reservation events', 'authenticated', ownerA,
    "INSERT INTO public.business_stock_reservation_events(business_id,order_id,order_line_id,event_id,product_id,event_type,quantity) VALUES ('"+
      businessA+"','"+salesOrderId+"','"+orderLineId+"','"+capturedOrder.rows[0].result.order_id+"','"+productId+"','released',1)",'42501');
  const salesAudit = await db.query(`SELECT count(*)::int AS n FROM public.business_audit_events
    WHERE business_id=$1 AND entity_type='sales_order'`,[businessA]);
  check('order capture, reservation, fulfilment and cancellation each leave audit events',salesAudit.rows[0].n===7);

  const stocktakeProductRows = await db.query(`INSERT INTO public.business_products(business_id,sku,product_name,base_unit,track_stock)
    VALUES ($1,'SYN-TAKE-002','Synthetic Count Item 2','each',true),
      ($1,'SYN-TAKE-003','Synthetic Count Item 3','each',true),
      ($1,'SYN-TAKE-004','Synthetic Count Item 4','each',true)
    RETURNING id,sku`,[businessA]);
  const stocktakeProducts = Object.fromEntries(stocktakeProductRows.rows.map(row=>[row.sku,row.id]));
  const countedProductId = stocktakeProducts['SYN-TAKE-002'];
  const unselectedProductId = stocktakeProducts['SYN-TAKE-003'];
  const blankProductId = stocktakeProducts['SYN-TAKE-004'];
  await asUser('authenticated',adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [businessA,countedProductId,4,'Synthetic stocktake starting balance','take-seed-002',null]);
  await asUser('authenticated',adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [businessA,unselectedProductId,2,'Synthetic stocktake starting balance','take-seed-003',null]);
  await db.query('UPDATE public.business_inventory_settings SET posting_enabled=false WHERE business_id=$1',[businessA]);
  const selectedProductArray='{'+[productId,countedProductId,unselectedProductId,blankProductId].join(',')+'}';
  const createdStocktake = await asUser('authenticated',ownerA,
    'SELECT public.aamaz_create_stocktake($1,$2::uuid[],$3) AS result',
    [businessA,selectedProductArray,'stocktake-create-001']);
  const stocktakeId=createdStocktake.rows[0].result.stocktake_id;
  const createReplay = await asUser('authenticated',ownerA,
    'SELECT public.aamaz_create_stocktake($1,$2::uuid[],$3) AS result',
    [businessA,'{'+[blankProductId,unselectedProductId,countedProductId,productId].join(',')+'}','stocktake-create-001']);
  check('stocktake creation snapshots only selected products and replays one session',
    createdStocktake.rows[0].result.line_count===4
    && createReplay.rows[0].result.replayed===true
    && createReplay.rows[0].result.stocktake_id===stocktakeId);
  await expectUserError('stocktake rejects duplicate product selections','authenticated',ownerA,
    'SELECT public.aamaz_create_stocktake($1,$2::uuid[],$3)','22023',
    [businessA,'{'+productId+','+productId+'}','stocktake-duplicate-product']);
  await expectUserError('business cannot start a second open stocktake','authenticated',ownerA,
    'SELECT public.aamaz_create_stocktake($1,$2::uuid[],$3)','55000',
    [businessA,'{'+productId+'}','stocktake-second-open']);
  const stocktakeLineRows=await db.query(
    'SELECT id,product_id,opening_quantity FROM public.business_stocktake_lines WHERE stocktake_id=$1',[stocktakeId]);
  const stocktakeLineIds=Object.fromEntries(stocktakeLineRows.rows.map(row=>[row.product_id,row.id]));
  const zeroCount=await asUser('authenticated',ownerA,
    'SELECT public.aamaz_save_stocktake_count($1,$2,$3,$4,$5) AS result',
    [businessA,stocktakeId,stocktakeLineIds[productId],0,'stocktake-count-zero-001']);
  const zeroCountReplay=await asUser('authenticated',ownerA,
    'SELECT public.aamaz_save_stocktake_count($1,$2,$3,$4,$5) AS result',
    [businessA,stocktakeId,stocktakeLineIds[productId],0,'stocktake-count-zero-001']);
  await asUser('authenticated',ownerA,
    'SELECT public.aamaz_save_stocktake_count($1,$2,$3,$4,$5)',
    [businessA,stocktakeId,stocktakeLineIds[countedProductId],6,'stocktake-count-item2-001']);
  await asUser('authenticated',ownerA,
    'SELECT public.aamaz_save_stocktake_count($1,$2,$3,$4,$5)',
    [businessA,stocktakeId,stocktakeLineIds[unselectedProductId],5,'stocktake-count-item3-001']);
  const blankAndZero=await db.query(`SELECT product_id,counted_quantity,baseline_quantity
    FROM public.business_stocktake_lines WHERE stocktake_id=$1 ORDER BY product_id`,[stocktakeId]);
  const zeroLine=blankAndZero.rows.find(row=>row.product_id===productId);
  const blankLine=blankAndZero.rows.find(row=>row.product_id===blankProductId);
  check('stocktake records zero as a count, preserves blank as uncounted, and count replay is safe',
    Number(zeroCount.rows[0].result.counted_quantity)===0
    && zeroCountReplay.rows[0].result.replayed===true
    && zeroLine.counted_quantity==='0.000' && blankLine.counted_quantity===null
    && blankLine.baseline_quantity===null);
  const ownerReview = await asUser('authenticated',ownerA,
    'SELECT public.aamaz_review_stocktake($1,$2,$3::uuid[],$4) AS result',
    [businessA,stocktakeId,'{'+stocktakeLineIds[countedProductId]+'}','stocktake-owner-review-001']);
  check('Owner may review stocktake variances under the approved Owner/Admin boundary',
    ownerReview.rows[0].result.status==='reviewed');
  await db.query(`UPDATE public.business_member_permissions SET can_approve=false
    WHERE membership_id=$1 AND module_key='inventory_products'`,[adminMembershipA]);
  await expectUserError('Admin requires explicit inventory approval for stocktake review','authenticated',adminA,
    'SELECT public.aamaz_review_stocktake($1,$2,$3::uuid[],$4)','42501',
    [businessA,stocktakeId,'{'+stocktakeLineIds[countedProductId]+'}','stocktake-admin-review-denied']);
  await db.query(`UPDATE public.business_member_permissions SET can_approve=true
    WHERE membership_id=$1 AND module_key='inventory_products'`,[adminMembershipA]);

  await db.query('UPDATE public.business_inventory_settings SET posting_enabled=true WHERE business_id=$1',[businessA]);
  await asUser('authenticated',adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [businessA,countedProductId,1,'Synthetic movement after count','take-move-before-review',null]);
  await expectUserError('stocktake review rejects movement after count until recount','authenticated',adminA,
    'SELECT public.aamaz_review_stocktake($1,$2,$3::uuid[],$4)','40001',
    [businessA,stocktakeId,'{'+stocktakeLineIds[countedProductId]+'}','stocktake-stale-review-001']);
  await asUser('authenticated',ownerA,
    'SELECT public.aamaz_save_stocktake_count($1,$2,$3,$4,$5)',
    [businessA,stocktakeId,stocktakeLineIds[countedProductId],7,'stocktake-recount-review-001']);
  await db.query('UPDATE public.business_inventory_settings SET posting_enabled=false WHERE business_id=$1',[businessA]);
  const reviewDisabled = await asUser('authenticated',adminA,
    'SELECT public.aamaz_review_stocktake($1,$2,$3::uuid[],$4) AS result',
    [businessA,stocktakeId,'{'+stocktakeLineIds[countedProductId]+'}','stocktake-review-disabled-001']);
  check('Admin can review only an explicit current nonzero variance while stock posting is disabled',
    reviewDisabled.rows[0].result.status==='reviewed'
    && reviewDisabled.rows[0].result.selected_count===1);
  await expectUserError('stocktake posting remains blocked while inventory posting is disabled','authenticated',adminA,
    'SELECT public.aamaz_post_stocktake($1,$2,$3)','55000',
    [businessA,stocktakeId,'stocktake-post-disabled-001']);

  await db.query('UPDATE public.business_inventory_settings SET posting_enabled=true WHERE business_id=$1',[businessA]);
  await asUser('authenticated',adminA,
    'SELECT public.aamaz_record_inventory_adjustment($1,$2,$3,$4,$5,$6)',
    [businessA,countedProductId,1,'Synthetic movement after Admin review','take-move-after-review',null]);
  await expectUserError('stocktake posting rejects movement after review until recount and reapproval','authenticated',adminA,
    'SELECT public.aamaz_post_stocktake($1,$2,$3)','40001',
    [businessA,stocktakeId,'stocktake-post-stale-001']);
  const staleState=await db.query(`SELECT s.status,c.quantity_on_hand,
    (SELECT count(*)::int FROM public.business_stock_movements m
      WHERE m.source_stocktake_id=s.id) AS posted_movements
    FROM public.business_stocktakes s JOIN public.business_stock_control c
      ON c.business_id=s.business_id AND c.product_id=$2
    WHERE s.id=$1`,[stocktakeId,countedProductId]);
  check('stale post leaves reviewed session and stock unchanged with no partial movement',
    staleState.rows[0].status==='reviewed'
    && staleState.rows[0].quantity_on_hand==='6.000'
    && staleState.rows[0].posted_movements===0);

  await asUser('authenticated',ownerA,
    'SELECT public.aamaz_save_stocktake_count($1,$2,$3,$4,$5)',
    [businessA,stocktakeId,stocktakeLineIds[countedProductId],8,'stocktake-recount-post-001']);
  await asUser('authenticated',adminA,
    'SELECT public.aamaz_review_stocktake($1,$2,$3::uuid[],$4)',
    [businessA,stocktakeId,'{'+stocktakeLineIds[countedProductId]+'}','stocktake-review-post-001']);
  await db.exec(`CREATE FUNCTION public.reject_stocktake_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.action='stocktake_adjusted' THEN
        RAISE EXCEPTION 'synthetic stocktake audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_stocktake_audit BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_stocktake_audit();`);
  await expectUserError('stocktake audit failure rolls back every stock movement and balance update','authenticated',adminA,
    'SELECT public.aamaz_post_stocktake($1,$2,$3)','23514',
    [businessA,stocktakeId,'stocktake-audit-rollback-001']);
  await db.exec('DROP TRIGGER reject_stocktake_audit ON public.business_audit_events; DROP FUNCTION public.reject_stocktake_audit();');
  const afterStocktakeAuditFailure=await db.query(`SELECT s.status,c.quantity_on_hand,
    (SELECT count(*)::int FROM public.business_stock_movements m WHERE m.source_stocktake_id=s.id) AS movements
    FROM public.business_stocktakes s JOIN public.business_stock_control c
      ON c.business_id=s.business_id AND c.product_id=$2 WHERE s.id=$1`,[stocktakeId,countedProductId]);
  check('failed stocktake audit leaves the reviewed count and all balances intact',
    afterStocktakeAuditFailure.rows[0].status==='reviewed'
    && afterStocktakeAuditFailure.rows[0].quantity_on_hand==='6.000'
    && afterStocktakeAuditFailure.rows[0].movements===0);

  const postedStocktake=await asUser('authenticated',adminA,
    'SELECT public.aamaz_post_stocktake($1,$2,$3) AS result',
    [businessA,stocktakeId,'stocktake-post-final-001']);
  const postedReplay=await asUser('authenticated',adminA,
    'SELECT public.aamaz_post_stocktake($1,$2,$3) AS result',
    [businessA,stocktakeId,'stocktake-post-final-001']);
  const postRows=await db.query(`SELECT l.product_id,l.is_selected,s.quantity_on_hand
    FROM public.business_stocktake_lines l
    LEFT JOIN public.business_stock_control s ON s.business_id=l.business_id AND s.product_id=l.product_id
    WHERE l.stocktake_id=$1 ORDER BY l.product_id`,[stocktakeId]);
  const stocktakeMovement=await db.query(`SELECT movement_type,quantity_delta,quantity_before,quantity_after,
    source_type,source_stocktake_id,source_stocktake_line_id,stock_revision_after,actor_user_id
    FROM public.business_stock_movements WHERE source_stocktake_id=$1`,[stocktakeId]);
  const stocktakeReconcile=await db.query(`SELECT s.quantity_on_hand,
    sum(m.quantity_delta)::numeric(18,3) AS movement_total
    FROM public.business_stock_control s JOIN public.business_stock_movements m
      ON m.business_id=s.business_id AND m.product_id=s.product_id
    WHERE s.business_id=$1 AND s.product_id=$2 GROUP BY s.quantity_on_hand`,
    [businessA,countedProductId]);
  check('selected stocktake variance posts once with source, revision, Admin audit and exact ledger reconciliation',
    postedStocktake.rows[0].result.status==='posted'
    && postedStocktake.rows[0].result.posted_lines===1
    && postedReplay.rows[0].result.replayed===true
    && stocktakeMovement.rows.length===1
    && stocktakeMovement.rows[0].movement_type==='stocktake_increase'
    && stocktakeMovement.rows[0].quantity_delta==='2.000'
    && stocktakeMovement.rows[0].source_type==='stocktake'
    && stocktakeMovement.rows[0].source_stocktake_line_id===stocktakeLineIds[countedProductId]
    && stocktakeMovement.rows[0].actor_user_id===adminA
    && stocktakeMovement.rows[0].stock_revision_after===4
    && stocktakeReconcile.rows[0].quantity_on_hand==='8.000'
    && stocktakeReconcile.rows[0].movement_total==='8.000'
    && postRows.rows.find(row=>row.product_id===unselectedProductId).quantity_on_hand==='2.000'
    && postRows.rows.find(row=>row.product_id===blankProductId).quantity_on_hand===null);
  await expectUserError('authenticated users cannot directly rewrite stocktake lines','authenticated',adminA,
    "UPDATE public.business_stocktake_lines SET counted_quantity=99 WHERE stocktake_id='"+stocktakeId+"'",'42501');
  await expectUserError('authenticated users cannot directly insert stocktake events','authenticated',adminA,
    "INSERT INTO public.business_stocktake_events(business_id,stocktake_id,event_type,idempotency_key) VALUES ('"+
      businessA+"','"+stocktakeId+"','reviewed','forged-stocktake-event')",'42501');
  const closedTake=await asUser('authenticated',adminA,
    'SELECT public.aamaz_close_stocktake($1,$2,$3) AS result',
    [businessA,stocktakeId,'stocktake-close-001']);
  check('Admin closes posted stocktake with an append-only lifecycle event',
    closedTake.rows[0].result.status==='closed');
  const cancelledTake=await asUser('authenticated',ownerA,
    'SELECT public.aamaz_create_stocktake($1,$2::uuid[],$3) AS result',
    [businessA,'{'+productId+'}','stocktake-cancel-create-001']);
  const cancelledTakeId=cancelledTake.rows[0].result.stocktake_id;
  const cancelledResult=await asUser('authenticated',adminA,
    'SELECT public.aamaz_cancel_stocktake($1,$2,$3,$4) AS result',
    [businessA,cancelledTakeId,'Synthetic test cancellation','stocktake-cancel-001']);
  const cancelledReplay=await asUser('authenticated',adminA,
    'SELECT public.aamaz_cancel_stocktake($1,$2,$3,$4) AS result',
    [businessA,cancelledTakeId,'Synthetic test cancellation','stocktake-cancel-001']);
  check('Admin cancellation is audited and idempotent without any stock posting',
    cancelledResult.rows[0].result.status==='cancelled'
    && cancelledReplay.rows[0].result.replayed===true);

  const businessCStocktake=await asUser('authenticated',ownerC,
    'SELECT public.aamaz_create_stocktake($1,$2::uuid[],$3) AS result',
    [businessC,'{'+businessCProductId+'}','stocktake-business-c-001']);
  const otherTenantTakes=await asUser('authenticated',ownerA,
    'SELECT id FROM public.business_stocktakes WHERE business_id=$1',[businessC]);
  await expectUserError('stocktake RPC rejects another business owner','authenticated',ownerA,
    'SELECT public.aamaz_create_stocktake($1,$2::uuid[],$3)','42501',
    [businessC,'{'+businessCProductId+'}','stocktake-cross-business-001']);
  check('stocktake session rows remain isolated by business RLS',
    Boolean(businessCStocktake.rows[0].result.stocktake_id) && otherTenantTakes.rows.length===0);

  const initialGrant = grantPayload(viewerMembershipA);
  const granted = await asService(`SELECT public.aamaz_manage_temporary_access(
    $1::uuid,$2::uuid,'grant',$3::jsonb
  ) AS result`, [businessA, ownerA, JSON.stringify(initialGrant)]);
  const grantId = granted.rows[0].result.id;
  check('active owner creates a database grant', Boolean(grantId));
  const grantAudit = await db.query(`SELECT action,actor_user_id,target_user_id
    FROM public.business_access_audit WHERE action='temporary_access_grant'`);
  check('grant writes actor, target and audit record atomically', grantAudit.rows.length === 1
    && grantAudit.rows[0].actor_user_id === ownerA && grantAudit.rows[0].target_user_id === viewerA);

  const targetRows = await asUser('authenticated', viewerA,
    `SELECT id,reason FROM public.business_temporary_access WHERE membership_id='${viewerMembershipA}'`);
  check('active member can read only their own grant metadata', targetRows.rows.length === 1);
  const adminRows = await asUser('authenticated', adminA,
    `SELECT id FROM public.business_temporary_access WHERE business_id='${businessA}'`);
  check('admin cannot read owner-managed temporary grants', adminRows.rows.length === 0);
  const ownerRows = await asUser('authenticated', ownerA,
    `SELECT id FROM public.business_temporary_access WHERE business_id='${businessA}'`);
  check('owner can list all grants for their active business', ownerRows.rows.length === 1);

  const grantedSettings = await asUser('authenticated', viewerA,
    `SELECT business_id FROM public.business_settings WHERE business_id='${businessA}'`);
  const grantedView = await asUser('authenticated', viewerA,
    `SELECT public.aamaz_has_module_view_access('${businessA}','business_configuration') AS allowed`);
  check('temporary module grant opens the existing read resource through RLS',
    grantedSettings.rows.length === 1 && grantedView.rows[0].allowed === true);

  await db.exec(`INSERT INTO public.business_member_permissions
    (business_id,membership_id,module_key,can_view)
    VALUES ('${businessA}','${viewerMembershipA}','business_configuration',false)`);
  const explicitDenySettings = await asUser('authenticated', viewerA,
    `SELECT business_id FROM public.business_settings WHERE business_id='${businessA}'`);
  const explicitDenyView = await asUser('authenticated', viewerA,
    `SELECT public.aamaz_has_module_view_access('${businessA}','business_configuration') AS allowed`);
  check('explicit view denial overrides a temporary grant',
    explicitDenySettings.rows.length === 0 && explicitDenyView.rows[0].allowed === false);
  await db.query(`DELETE FROM public.business_member_permissions WHERE membership_id=$1`, [viewerMembershipA]);

  await db.query(`UPDATE public.business_temporary_access SET starts_at=statement_timestamp()+interval '1 hour',
    expires_at=statement_timestamp()+interval '2 hours'
    WHERE id=$1`, [grantId]);
  const futureView = await asUser('authenticated', viewerA,
    `SELECT public.aamaz_has_module_view_access('${businessA}','business_configuration') AS allowed`);
  check('future-start grant does not open database access', futureView.rows[0].allowed === false);
  await db.query(`UPDATE public.business_temporary_access SET starts_at=statement_timestamp()-interval '1 minute',
    expires_at=statement_timestamp()-interval '1 second' WHERE id=$1`, [grantId]);
  const expiredView = await asUser('authenticated', viewerA,
    `SELECT public.aamaz_has_module_view_access('${businessA}','business_configuration') AS allowed`);
  check('expired grant stops database access without a scheduler', expiredView.rows[0].allowed === false);
  await db.query(`UPDATE public.business_temporary_access SET starts_at=statement_timestamp()-interval '1 minute',
    expires_at=statement_timestamp()+interval '1 hour' WHERE id=$1`, [grantId]);

  const ownerTargetPayload = grantPayload(ownerMembershipA);
  await expectError('owner target cannot receive a grant', `SELECT public.aamaz_manage_temporary_access(
    '${businessA}','${ownerA}','grant','${JSON.stringify(ownerTargetPayload)}'::jsonb)`, '42501');
  const inactiveTargetPayload = grantPayload(inactiveMemberMembership);
  await expectError('suspended target cannot receive a grant', `SELECT public.aamaz_manage_temporary_access(
    '${businessA}','${ownerA}','grant','${JSON.stringify(inactiveTargetPayload)}'::jsonb)`, '42501');
  const crossBusinessPayload = grantPayload(inactiveBusinessMembership);
  await expectError('cross-business target is rejected', `SELECT public.aamaz_manage_temporary_access(
    '${businessA}','${ownerA}','grant','${JSON.stringify(crossBusinessPayload)}'::jsonb)`, 'P0002');
  const selfPayload = grantPayload(ownerMembershipA);
  await expectError('granting access to the acting owner is rejected', `SELECT public.aamaz_manage_temporary_access(
    '${businessA}','${ownerA}','grant','${JSON.stringify(selfPayload)}'::jsonb)`, '42501');
  await expectError('admin cannot grant temporary access', `SELECT public.aamaz_manage_temporary_access(
    '${businessA}','${adminA}','grant','${JSON.stringify(grantPayload(viewerMembershipA))}'::jsonb)`, '42501');
  await expectError('invalid module is rejected', `SELECT public.aamaz_manage_temporary_access(
    '${businessA}','${ownerA}','grant','${JSON.stringify(grantPayload(viewerMembershipA,{module_key:'unknown'}))}'::jsonb)`, '22023');
  await expectError('naive timestamps are rejected at the database boundary', `SELECT public.aamaz_manage_temporary_access(
    '${businessA}','${ownerA}','grant','${JSON.stringify(grantPayload(viewerMembershipA,{starts_at:'2026-11-07T00:00:00'}))}'::jsonb)`, '22023');
  await expectError('owner cannot grant access in an inactive business', `SELECT public.aamaz_manage_temporary_access(
    '${businessB}','${inactiveBusinessViewer}','grant','${JSON.stringify(grantPayload(inactiveBusinessMembership))}'::jsonb)`, '42501');

  const rolePayload = grantPayload(viewerMembershipA, {
    grant_kind:'role', temporary_role:'admin', module_key:null,
  });
  const roleGrant = await asService(`SELECT public.aamaz_manage_temporary_access(
    $1::uuid,$2::uuid,'grant',$3::jsonb
  ) AS result`, [businessA, ownerA, JSON.stringify(rolePayload)]);
  const roleGrantId = roleGrant.rows[0].result.id;
  const temporaryAdminView = await asUser('authenticated', viewerA,
    `SELECT public.aamaz_has_module_view_access('${businessA}','administration') AS allowed`);
  const temporaryAdminWrite = await asUser('authenticated', viewerA,
    `UPDATE public.business_settings SET invoice_prefix='MUST_NOT_WRITE' WHERE business_id='${businessA}' RETURNING business_id`);
  const unchangedSettings = await db.query(`SELECT invoice_prefix FROM public.business_settings WHERE business_id='${businessA}'`);
  check('temporary admin role adds view only and cannot update settings',
    temporaryAdminView.rows[0].allowed === true && temporaryAdminWrite.rows.length === 0
    && unchangedSettings.rows[0].invoice_prefix === 'INV');

  const revoked = await asService(`SELECT public.aamaz_manage_temporary_access(
    $1::uuid,$2::uuid,'revoke',jsonb_build_object('grant_id',$3::text)
  ) AS result`, [businessA, ownerB, roleGrantId]);
  check('another active owner revokes an active grant', revoked.rows[0].result.revoked === true);
  await expectError('revocation replay is rejected', `SELECT public.aamaz_manage_temporary_access(
    '${businessA}','${ownerA}','revoke',jsonb_build_object('grant_id','${roleGrantId}'))`, '22023');
  const afterRevoke = await asUser('authenticated', viewerA,
    `SELECT public.aamaz_has_module_view_access('${businessA}','administration') AS allowed`);
  check('revocation immediately removes module view', afterRevoke.rows[0].allowed === false);
  await db.query(`DELETE FROM auth.users WHERE id=$1`, [ownerB]);
  const retainedRevoker = await db.query(`SELECT revoked_by FROM public.business_temporary_access WHERE id=$1`, [roleGrantId]);
  check('Auth deletion remains possible and revoked actor UUID is retained for audit',
    retainedRevoker.rows[0].revoked_by === ownerB);

  await db.exec(`INSERT INTO public.business_temporary_access
    (business_id,membership_id,grant_kind,module_key,starts_at,expires_at,reason,granted_by)
    VALUES ('${businessB}','${inactiveBusinessMembership}','permission','dashboard',
      now()-interval '1 minute',now()+interval '1 hour','synthetic inactive business row','${ownerA}')`);
  const inactiveRows = await asUser('authenticated', inactiveBusinessViewer,
    `SELECT id FROM public.business_temporary_access WHERE business_id='${businessB}'`);
  const inactiveBusinessRead = await asUser('authenticated', inactiveBusinessViewer,
    `SELECT business_id FROM public.business_settings WHERE business_id='${businessB}'`);
  check('inactive business blocks both own grant metadata and settings',
    inactiveRows.rows.length === 0 && inactiveBusinessRead.rows.length === 0);

  await db.exec(`CREATE FUNCTION public.reject_temporary_access_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.action LIKE 'temporary_access_%' THEN
        RAISE EXCEPTION 'synthetic audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_temporary_access_audit BEFORE INSERT ON public.business_access_audit
      FOR EACH ROW EXECUTE FUNCTION public.reject_temporary_access_audit();`);
  await expectError('audit failure aborts the grant transaction', `SELECT public.aamaz_manage_temporary_access(
    '${businessA}','${ownerA}','grant','${JSON.stringify(grantPayload(viewerMembershipA))}'::jsonb)`, '23514');
  await db.exec('DROP TRIGGER reject_temporary_access_audit ON public.business_access_audit; DROP FUNCTION public.reject_temporary_access_audit();');
  const postRollback = await db.query(`SELECT count(*)::int AS n FROM public.business_temporary_access
    WHERE business_id=$1`, [businessA]);
  check('failed audited grant leaves no unauthorized grant row', postRollback.rows[0].n === 2);

  await expectUserError('authenticated client cannot insert grants directly', 'authenticated', viewerA,
    `INSERT INTO public.business_temporary_access
      (business_id,membership_id,grant_kind,module_key,starts_at,expires_at,reason,granted_by)
      VALUES ('${businessA}','${viewerMembershipA}','permission','roster',now(),now()+interval '1 hour','direct insert','${ownerA}')`,
    '42501');
  const auditCount = (await db.query(`SELECT count(*)::int AS n FROM public.business_access_audit
    WHERE action LIKE 'temporary_access_%'`)).rows[0].n;
  check('only successful grant/revoke operations write audit entries', auditCount === 3, `rows=${auditCount}`);

  const purchasingGrant = async (membershipId, canCreate, canApprove, canReceive, reason) => asService(
    `SELECT public.aamaz_manage_purchasing_permissions(
      $1::uuid,$2::uuid,$3::uuid,$4::boolean,$5::boolean,$6::boolean,$7::text
    ) AS result`,
    [businessA, ownerA, membershipId, canCreate, canApprove, canReceive, reason],
  );
  const purchasingAccess = async (userId, action) => asUser('authenticated', userId,
    'SELECT public.aamaz_has_module_action_access($1::uuid,\'purchasing\',$2::text) AS allowed',
    [businessA, action]);
  const purchasingView = async (userId) => asUser('authenticated', userId,
    "SELECT public.aamaz_has_module_view_access($1::uuid,'purchasing') AS allowed", [businessA]);

  const purchasingDefaults = [
    await purchasingView(ownerA), await purchasingView(adminA), await purchasingView(staffA),
    await purchasingAccess(ownerA, 'create'), await purchasingAccess(adminA, 'approve'),
    await purchasingAccess(staffA, 'create'), await purchasingAccess(ownerA, 'receive'),
    await purchasingAccess(adminA, 'receive'), await purchasingAccess(staffA, 'receive'),
  ];
  check('database role defaults remain intact before individual grants',
    purchasingDefaults[0].rows[0].allowed === true
    && purchasingDefaults[1].rows[0].allowed === true
    && purchasingDefaults[2].rows[0].allowed === false
    && purchasingDefaults[3].rows[0].allowed === true
    && purchasingDefaults[4].rows[0].allowed === false
    && purchasingDefaults[5].rows[0].allowed === false
    && purchasingDefaults[6].rows[0].allowed === true
    && purchasingDefaults[7].rows[0].allowed === false
    && purchasingDefaults[8].rows[0].allowed === false);

  const staffCreateGrant = await purchasingGrant(
    staffMembershipA, true, false, false, 'Synthetic delegated purchasing coverage');
  const staffCreateAccess = await purchasingAccess(staffA, 'create');
  const staffApproveAccess = await purchasingAccess(staffA, 'approve');
  const staffReceiveAccess = await purchasingAccess(staffA, 'receive');
  const staffPurchasingView = await purchasingView(staffA);
  const staffGrantRow = await db.query(`SELECT role FROM public.business_memberships WHERE id=$1`, [staffMembershipA]);
  const staffGrantAudit = await db.query(`SELECT actor_user_id,target_user_id,details
    FROM public.business_access_audit WHERE action='purchasing_permissions_updated'
      AND target_user_id=$1 ORDER BY id DESC LIMIT 1`, [staffA]);
  check('owner adds create access to Staff without changing group, enables view, denies approval, and audits reason',
    staffCreateGrant.rows[0].result.changed === true
    && staffGrantRow.rows[0].role === 'staff'
    && staffPurchasingView.rows[0].allowed === true
    && staffCreateAccess.rows[0].allowed === true
    && staffApproveAccess.rows[0].allowed === false
    && staffReceiveAccess.rows[0].allowed === false
    && staffGrantAudit.rows[0].actor_user_id === ownerA
    && staffGrantAudit.rows[0].target_user_id === staffA
    && staffGrantAudit.rows[0].details.reason === 'Synthetic delegated purchasing coverage');

  const viewerReceiveGrant = await purchasingGrant(
    viewerMembershipA, false, false, true, 'Synthetic delegated receiver coverage');
  const viewerReceiveAccess = await purchasingAccess(viewerA, 'receive');
  const viewerCreateAccess = await purchasingAccess(viewerA, 'create');
  const viewerPurchasingView = await purchasingView(viewerA);
  const viewerGrantRow = await db.query(`SELECT role FROM public.business_memberships WHERE id=$1`, [viewerMembershipA]);
  const viewerGrantAudit = await db.query(`SELECT actor_user_id,target_user_id,details
    FROM public.business_access_audit WHERE action='purchasing_permissions_updated'
      AND target_user_id=$1 ORDER BY id DESC LIMIT 1`, [viewerA]);
  check('Owner can give a read-only member receive-only access without changing role or granting create',
    viewerReceiveGrant.rows[0].result.can_receive === true
    && viewerGrantRow.rows[0].role === 'read_only'
    && viewerPurchasingView.rows[0].allowed === true
    && viewerReceiveAccess.rows[0].allowed === true
    && viewerCreateAccess.rows[0].allowed === false
    && viewerGrantAudit.rows[0].actor_user_id === ownerA
    && viewerGrantAudit.rows[0].target_user_id === viewerA
    && viewerGrantAudit.rows[0].details.after.can_receive === true);
  await expectUserError('member cannot directly add a receive grant to their permission row',
    'authenticated', viewerA,
    `UPDATE public.business_member_permissions SET can_receive=false
      WHERE business_id='${businessA}' AND membership_id='${viewerMembershipA}' AND module_key='purchasing'`,
    '42501');
  const receiveOutsidePurchasing = await asUser('authenticated', ownerA,
    "SELECT public.aamaz_has_module_action_access($1::uuid,'sales_markets','receive') AS allowed",
    [businessA]);
  check('receive action is restricted to the purchasing module',
    receiveOutsidePurchasing.rows[0].allowed === false);

  await expectError('non-Admin member cannot receive purchase approval grant',
    `SELECT public.aamaz_manage_purchasing_permissions(
      '${businessA}','${ownerA}','${staffMembershipA}',false,true,false,'Invalid role test')`, '42501');
  await expectError('Admin cannot grant purchasing permissions',
    `SELECT public.aamaz_manage_purchasing_permissions(
      '${businessA}','${adminA}','${staffMembershipA}',true,false,false,'Synthetic denied test')`, '42501');
  await expectError('owner cannot grant purchasing permissions to self',
    `SELECT public.aamaz_manage_purchasing_permissions(
      '${businessA}','${ownerA}','${ownerMembershipA}',true,false,false,'Synthetic self test')`, '42501');
  await expectError('purchasing permission target must belong to this business',
    `SELECT public.aamaz_manage_purchasing_permissions(
      '${businessA}','${ownerA}','${inactiveBusinessMembership}',true,false,false,'Synthetic tenant test')`, 'P0002');
  await expectError('purchasing permission reason is required',
    `SELECT public.aamaz_manage_purchasing_permissions(
      '${businessA}','${ownerA}','${staffMembershipA}',true,false,false,'  ')`, '22023');

  const adminApproveGrant = await purchasingGrant(
    adminMembershipA, false, true, false, 'Synthetic explicitly assigned approval');
  const adminApproveAccess = await purchasingAccess(adminA, 'approve');
  const adminCreateAccess = await purchasingAccess(adminA, 'create');
  check('Admin can approve only after explicit grant and receives no implicit create permission',
    adminApproveGrant.rows[0].result.changed === true
    && adminApproveAccess.rows[0].allowed === true
    && adminCreateAccess.rows[0].allowed === false);

  await db.query(`UPDATE public.business_member_permissions SET can_approve=true
    WHERE membership_id=$1 AND module_key='purchasing'`, [staffMembershipA]);
  const malformedStaffApproval = await purchasingAccess(staffA, 'approve');
  await db.query(`UPDATE public.business_member_permissions SET can_approve=false
    WHERE membership_id=$1 AND module_key='purchasing'`, [staffMembershipA]);
  check('database action helper still rejects approval if a non-Admin row is malformed',
    malformedStaffApproval.rows[0].allowed === false);

  const secondOwnerRpc = await asService(
    `SELECT public.aamaz_manage_purchasing_permissions(
      $1::uuid,$2::uuid,$3::uuid,false,false,false,'Synthetic revocation') AS result`,
    [businessA, ownerA, staffMembershipA],
  );
  const afterPurchasingRevoke = await purchasingAccess(staffA, 'create');
  const afterReceiveRevoke = await purchasingAccess(staffA, 'receive');
  const deletedStaffGrant = await db.query(`SELECT count(*)::int AS n FROM public.business_member_permissions
    WHERE membership_id=$1 AND module_key='purchasing'`, [staffMembershipA]);
  check('owner revokes the individual grant by resetting flags; no stale permission row remains',
    secondOwnerRpc.rows[0].result.changed === true
    && afterPurchasingRevoke.rows[0].allowed === false
    && afterReceiveRevoke.rows[0].allowed === false
    && deletedStaffGrant.rows[0].n === 0);

  await db.exec(`CREATE FUNCTION public.reject_purchasing_access_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
      IF NEW.action='purchasing_permissions_updated' THEN
        RAISE EXCEPTION 'synthetic purchasing audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_purchasing_access_audit BEFORE INSERT ON public.business_access_audit
      FOR EACH ROW EXECUTE FUNCTION public.reject_purchasing_access_audit();`);
  await expectError('purchasing audit failure rolls back the added permission',
    `SELECT public.aamaz_manage_purchasing_permissions(
      '${businessA}','${ownerA}','${staffMembershipA}',true,false,true,'Synthetic rollback')`, '23514');
  await db.exec('DROP TRIGGER reject_purchasing_access_audit ON public.business_access_audit; DROP FUNCTION public.reject_purchasing_access_audit();');
  const afterPurchasingAuditFailure = await db.query(`SELECT count(*)::int AS n FROM public.business_member_permissions
    WHERE membership_id=$1 AND module_key='purchasing'`, [staffMembershipA]);
  check('failed purchasing permission audit leaves no grant behind', afterPurchasingAuditFailure.rows[0].n === 0);

  await asService(`SELECT public.aamaz_manage_access(
    $1::uuid,$2::uuid,'member_role',$3::jsonb) AS result`,
    [businessA, ownerA, JSON.stringify({membership_id:adminMembershipA,role:'manager'})]);
  const downgradedApproval = await purchasingAccess(adminA, 'approve');
  const downgradedRole = await db.query(`SELECT role FROM public.business_memberships WHERE id=$1`, [adminMembershipA]);
  const removedApproval = await db.query(`SELECT count(*)::int AS n FROM public.business_member_permissions
    WHERE membership_id=$1 AND module_key='purchasing'`, [adminMembershipA]);
  check('role change clears individual grants so Admin approval cannot resurface later',
    downgradedRole.rows[0].role === 'manager'
    && downgradedApproval.rows[0].allowed === false
    && removedApproval.rows[0].n === 0);

  await asService(`SELECT public.aamaz_manage_access(
    $1::uuid,$2::uuid,'member_role',$3::jsonb) AS result`,
    [businessA, ownerA, JSON.stringify({membership_id:viewerMembershipA,role:'manager'})]);
  const downgradedReceive = await purchasingAccess(viewerA, 'receive');
  const removedReceiverGrant = await db.query(`SELECT count(*)::int AS n FROM public.business_member_permissions
    WHERE membership_id=$1 AND module_key='purchasing'`, [viewerMembershipA]);
  check('role change clears an individual goods-receive grant',
    downgradedReceive.rows[0].allowed === false && removedReceiverGrant.rows[0].n === 0);

  const disabledRevokeGrant = await asService(`SELECT public.aamaz_manage_temporary_access(
    $1::uuid,$2::uuid,'grant',$3::jsonb) AS result`,
    [businessA, ownerA, JSON.stringify(grantPayload(staffMembershipA))]);
  const disabledRevokeGrantId = disabledRevokeGrant.rows[0].result.id;
  await db.query("UPDATE public.platform_feature_flags SET enabled=false WHERE feature_key='temporary_access'");
  const safeRevoke = await asService(`SELECT public.aamaz_manage_temporary_access(
    $1::uuid,$2::uuid,'revoke',jsonb_build_object('grant_id',$3::text)) AS result`,
    [businessA, ownerA, disabledRevokeGrantId]);
  const revokedWhileDisabled = await db.query(
    'SELECT revoked_at,revoked_by FROM public.business_temporary_access WHERE id=$1',
    [disabledRevokeGrantId]);
  check('database permits only the audited revoke correction while temporary access is disabled',
    safeRevoke.rows[0].result.revoked === true
    && revokedWhileDisabled.rows[0].revoked_at !== null
    && revokedWhileDisabled.rows[0].revoked_by === ownerA);
  await expectError('disabled feature guard blocks edits to an existing grant even when revoking',
    `UPDATE public.business_temporary_access SET reason='changed during revoke'
      WHERE id='${disabledRevokeGrantId}'`, '55000');

  console.log(`SUMMARY ${passed} database assertions passed; PostgreSQL WASM, synthetic data only.`);
} catch (error) {
  console.error(`DATABASE VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({position:error.position,detail:error.detail,context:error.context,routine:error.routine}));
  process.exitCode = 1;
} finally {
  await db.close();
}
