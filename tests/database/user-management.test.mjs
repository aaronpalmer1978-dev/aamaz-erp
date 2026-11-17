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

async function asRole(role, userId, sql, params = []) {
  await db.exec('RESET ROLE');
  await db.exec(`SET ROLE ${role}`);
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [userId]);
  try { return await db.query(sql, params); }
  finally {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claim.sub', '', false)");
  }
}

async function asService(sql, params = []) {
  await db.exec('RESET ROLE; SET ROLE service_role');
  try { return await db.query(sql, params); }
  finally { await db.exec('RESET ROLE'); }
}

async function expectSqlState(name, code, query) {
  let actual;
  try { await query(); } catch (error) { actual = error.code; }
  check(`${name} (SQLSTATE ${actual ?? 'none'})`, actual === code);
}

const businessA = '10000000-0000-0000-0000-000000000001';
const businessB = '10000000-0000-0000-0000-000000000002';
const ownerA = '20000000-0000-0000-0000-000000000001';
const ownerB = '20000000-0000-0000-0000-000000000002';
const adminA = '20000000-0000-0000-0000-000000000003';
const staffA = '20000000-0000-0000-0000-000000000004';
const inviteeA = '20000000-0000-0000-0000-000000000005';
const unconfirmed = '20000000-0000-0000-0000-000000000006';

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
  check('complete migration chain applies to a fresh disposable database', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@willowwire.invalid',now()),
      ('${ownerB}','owner-b@harborlight.invalid',now()),
      ('${adminA}','admin-a@willowwire.invalid',now()),
      ('${staffA}','staff-a@willowwire.invalid',now()),
      ('${inviteeA}','new-staff@willowwire.invalid',now()),
      ('${unconfirmed}','pending@willowwire.invalid',NULL);
    INSERT INTO public.businesses(id,legal_name,country_code,currency_code,timezone,is_active) VALUES
      ('${businessA}','Willow Wire Workshop','AU','AUD','Australia/Perth',true),
      ('${businessB}','Harborlight Prints','NZ','NZD','Pacific/Auckland',true);
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessA}','${adminA}','admin',true),
      ('${businessA}','${staffA}','staff',true),
      ('${businessB}','${ownerB}','owner',true);
  `);
  check('two synthetic tenants and six .invalid identities are isolated test fixtures', true);

  const firstInvite = await asService(
    `SELECT public.aamaz_manage_access($1::uuid,$2::uuid,'invitation_create',$3::jsonb) AS result`,
    [businessA, ownerA, JSON.stringify({ email: 'new-staff@willowwire.invalid', role: 'staff' })],
  );
  const invitationId = firstInvite.rows[0].result.invitation_id;
  check('Owner creates a pending tenant-scoped invitation without a membership',
    firstInvite.rows[0].result.status === 'pending'
      && (await db.query('SELECT count(*)::int AS n FROM public.business_memberships WHERE user_id=$1', [inviteeA])).rows[0].n === 0);

  const auditCreated = await asRole('authenticated', ownerA,
    `SELECT action,actor_user_id,business_id FROM public.business_access_audit WHERE action='invitation_create'`);
  check('invitation creation records the business and actor in the audit ledger',
    auditCreated.rows.length === 1 && auditCreated.rows[0].business_id === businessA
      && auditCreated.rows[0].actor_user_id === ownerA);

  await expectSqlState('Admin cannot create a user invitation through the database RPC', '42501', () => asService(
    `SELECT public.aamaz_manage_access($1::uuid,$2::uuid,'invitation_create',$3::jsonb)`,
    [businessA, adminA, JSON.stringify({ email: 'other@willowwire.invalid', role: 'staff' })],
  ));
  await expectSqlState('Staff cannot create a user invitation through the database RPC', '42501', () => asService(
    `SELECT public.aamaz_manage_access($1::uuid,$2::uuid,'invitation_create',$3::jsonb)`,
    [businessA, staffA, JSON.stringify({ email: 'other@willowwire.invalid', role: 'staff' })],
  ));

  await expectSqlState('unconfirmed invited email cannot accept', '42501', () => asService(
    `SELECT public.aamaz_accept_invitation($1::uuid,$2::uuid)`, [invitationId, unconfirmed],
  ));
  await expectSqlState('a different verified email cannot accept the invitation', '42501', () => asService(
    `SELECT public.aamaz_accept_invitation($1::uuid,$2::uuid)`, [invitationId, staffA],
  ));

  const accepted = await asService(
    `SELECT public.aamaz_accept_invitation($1::uuid,$2::uuid) AS result`, [invitationId, inviteeA],
  );
  check('confirmed matching invitee accepts once with the assigned role and tenant',
    accepted.rows[0].result.status === 'accepted'
      && accepted.rows[0].result.business_id === businessA
      && accepted.rows[0].result.role === 'staff'
      && (await db.query('SELECT count(*)::int AS n FROM public.business_memberships WHERE business_id=$1 AND user_id=$2 AND role=$3 AND is_active',
        [businessA, inviteeA, 'staff'])).rows[0].n === 1);
  await expectSqlState('invitation cannot be accepted a second time', '42501', () => asService(
    `SELECT public.aamaz_accept_invitation($1::uuid,$2::uuid)`, [invitationId, inviteeA],
  ));
  const acceptedAudit = await asRole('authenticated', ownerA,
    `SELECT count(*)::int AS n FROM public.business_access_audit WHERE action='invitation_accept' AND target_user_id=$1`, [inviteeA]);
  check('acceptance is audited once and no duplicate membership is created',
    acceptedAudit.rows[0].n === 1
      && (await db.query('SELECT count(*)::int AS n FROM public.business_memberships WHERE user_id=$1', [inviteeA])).rows[0].n === 1);

  const inviteeMembership = (await db.query(
    'SELECT id FROM public.business_memberships WHERE business_id=$1 AND user_id=$2', [businessA, inviteeA],
  )).rows[0].id;
  const promoted = await asService(
    `SELECT public.aamaz_manage_access($1::uuid,$2::uuid,'member_role',$3::jsonb) AS result`,
    [businessA, ownerA, JSON.stringify({ membership_id: inviteeMembership, role: 'admin' })],
  );
  check('Owner can assign an allowed role to another member and audit the change',
    promoted.rows[0].result.role === 'admin'
      && (await db.query('SELECT role FROM public.business_memberships WHERE id=$1', [inviteeMembership])).rows[0].role === 'admin'
      && (await db.query("SELECT count(*)::int AS n FROM public.business_access_audit WHERE action='member_role' AND target_user_id=$1", [inviteeA])).rows[0].n === 1);

  await expectSqlState('Owner cannot assign Owner role through the database RPC', '22023', () => asService(
    `SELECT public.aamaz_manage_access($1::uuid,$2::uuid,'member_role',$3::jsonb)`,
    [businessA, ownerA, JSON.stringify({ membership_id: inviteeMembership, role: 'owner' })],
  ));
  const ownerMembershipA = (await db.query(
    'SELECT id FROM public.business_memberships WHERE business_id=$1 AND user_id=$2', [businessA, ownerA],
  )).rows[0].id;
  const ownerMembershipB = (await db.query(
    'SELECT id FROM public.business_memberships WHERE business_id=$1 AND user_id=$2', [businessB, ownerB],
  )).rows[0].id;
  await expectSqlState('Owner cannot change their own membership role', '42501', () => asService(
    `SELECT public.aamaz_manage_access($1::uuid,$2::uuid,'member_role',$3::jsonb)`,
    [businessA, ownerA, JSON.stringify({ membership_id: ownerMembershipA, role: 'admin' })],
  ));
  await expectSqlState('Owner cannot manage a membership belonging to another tenant', 'P0002', () => asService(
    `SELECT public.aamaz_manage_access($1::uuid,$2::uuid,'member_active',$3::jsonb)`,
    [businessA, ownerA, JSON.stringify({ membership_id: ownerMembershipB, is_active: false })],
  ));

  const disabled = await asService(
    `SELECT public.aamaz_manage_access($1::uuid,$2::uuid,'member_active',$3::jsonb) AS result`,
    [businessA, ownerA, JSON.stringify({ membership_id: inviteeMembership, is_active: false })],
  );
  const inactiveVisible = await asRole('authenticated', inviteeA,
    `SELECT id FROM public.business_memberships WHERE business_id=$1 AND user_id=$2 AND is_active`, [businessA, inviteeA]);
  check('Owner deactivates a member atomically and inactive user loses RLS-visible active membership',
    disabled.rows[0].result.is_active === false && inactiveVisible.rows.length === 0);
  const reactivated = await asService(
    `SELECT public.aamaz_manage_access($1::uuid,$2::uuid,'member_active',$3::jsonb) AS result`,
    [businessA, ownerA, JSON.stringify({ membership_id: inviteeMembership, is_active: true })],
  );
  check('Owner can reactivate an existing membership without creating a second one',
    reactivated.rows[0].result.is_active === true
      && (await db.query('SELECT count(*)::int AS n FROM public.business_memberships WHERE user_id=$1', [inviteeA])).rows[0].n === 1);

  const secondInvite = await asService(
    `SELECT public.aamaz_manage_access($1::uuid,$2::uuid,'invitation_create',$3::jsonb) AS result`,
    [businessA, ownerA, JSON.stringify({ email: 'pending@willowwire.invalid', role: 'read_only' })],
  );
  const secondInviteId = secondInvite.rows[0].result.invitation_id;
  await expectSqlState('expired invitation cannot be accepted', '42501', async () => {
    await db.query('UPDATE public.business_invitations SET expires_at=now()-interval \'1 second\' WHERE id=$1', [secondInviteId]);
    return asService(`SELECT public.aamaz_accept_invitation($1::uuid,$2::uuid)`, [secondInviteId, unconfirmed]);
  });
  check('expired invitation has no accepted membership and remains explicitly non-accepted',
    (await db.query('SELECT status FROM public.business_invitations WHERE id=$1', [secondInviteId])).rows[0].status === 'pending'
      && (await db.query('SELECT count(*)::int AS n FROM public.business_memberships WHERE user_id=$1', [unconfirmed])).rows[0].n === 0);

  const tenantInvitesA = await asRole('authenticated', adminA,
    'SELECT business_id FROM public.business_invitations');
  const tenantInvitesB = await asRole('authenticated', ownerB,
    'SELECT business_id FROM public.business_invitations');
  check('Admin RLS can read only tenant A invitations and tenant B sees none',
    tenantInvitesA.rows.length === 2 && tenantInvitesA.rows.every(row => row.business_id === businessA)
      && tenantInvitesB.rows.length === 0);
  await expectSqlState('authenticated clients cannot insert invitation records directly', '42501', () => asRole(
    'authenticated', ownerA,
    `INSERT INTO public.business_invitations(business_id,email,proposed_role,invited_by) VALUES ($1,$2,'staff',$3)`,
    [businessA, 'direct@willowwire.invalid', ownerA],
  ));
  const auditCount = await db.query('SELECT count(*)::int AS n FROM public.business_access_audit WHERE business_id=$1', [businessA]);
  check('audited invite, acceptance, role and activation changes remain tenant-scoped', auditCount.rows[0].n === 6);

  console.log(`SUMMARY ${passed} user-management database assertions passed; PostgreSQL WASM, synthetic fixtures only.`);
} catch (error) {
  console.error(`USER MANAGEMENT DATABASE VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  process.exitCode = 1;
} finally {
  await db.close();
}
