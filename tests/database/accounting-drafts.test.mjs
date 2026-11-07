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
  try { await asUser(role, userId, sql, params); } catch (error) { actual = error.code; }
  check(name, actual === code);
}

async function expectAdminError(name, sql, code, params = []) {
  let actual;
  try { await db.query(sql, params); } catch (error) { actual = error.code; }
  check(name, actual === code);
}

const businessA = '11000000-0000-0000-0000-000000000001';
const businessB = '11000000-0000-0000-0000-000000000002';
const ownerA = '21000000-0000-0000-0000-000000000001';
const accountantA = '21000000-0000-0000-0000-000000000002';
const ownerB = '21000000-0000-0000-0000-000000000003';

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
  check('all migrations including accounting draft schema apply to disposable PostgreSQL', true);

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','accounting-owner@test.invalid',now()),
      ('${accountantA}','accounting-user@test.invalid',now()),
      ('${ownerB}','accounting-other@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active,currency_code) VALUES
      ('${businessA}','Synthetic Accounting A',true,'AUD'),
      ('${businessB}','Synthetic Accounting B',true,'AUD');
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessA}','${accountantA}','accountant',true),
      ('${businessB}','${ownerB}','owner',true);
  `);

  const noSeeds = (await db.query('SELECT count(*)::int AS n FROM public.business_accounting_accounts')).rows[0].n;
  check('migration seeds no unapproved chart-of-accounts codes', noSeeds === 0);
  const acl = (await db.query(`SELECT
    has_function_privilege('anon','public.aamaz_create_accounting_account(uuid,text,text,text,text)','EXECUTE') AS anon_create,
    has_function_privilege('authenticated','public.aamaz_create_accounting_account(uuid,text,text,text,text)','EXECUTE') AS auth_create,
    has_function_privilege('authenticated','public.aamaz_save_journal_draft(uuid,uuid,text,date,text,text,jsonb)','EXECUTE') AS auth_save
  `)).rows[0];
  check('draft RPCs are unavailable to anonymous users and available to authenticated callers',
    !acl.anon_create && acl.auth_create && acl.auth_save);

  const createAccountSql = 'SELECT public.aamaz_create_accounting_account($1,$2,$3,$4,$5) AS result';
  await expectError('database rejects a missing account type at the RPC boundary', 'authenticated', ownerA,
    createAccountSql, '22023', [businessA,'ACC-X','Invalid type',null,'account-null-type']);
  const asset = (await asUser('authenticated', ownerA, createAccountSql,
    [businessA,'1000','Synthetic Cash','asset','account-a-001'])).rows[0].result.account;
  check('owner creates an account with caller-configured code and broad type',
    asset.account_code === '1000' && asset.account_type === 'asset');
  const assetReplay = (await asUser('authenticated', ownerA, createAccountSql,
    [businessA,'1000','Synthetic Cash','asset','account-a-001'])).rows[0].result;
  check('account creation retry returns the same account', assetReplay.replayed === true && assetReplay.account.id === asset.id);
  await expectError('account idempotency key cannot be reused for changed chart details','authenticated',ownerA,
    createAccountSql,'22023',[businessA,'1000','Changed Cash','asset','account-a-001']);
  const revenue = (await asUser('authenticated', ownerA, createAccountSql,
    [businessA,'4000','Synthetic Revenue','revenue','account-a-002'])).rows[0].result.account;
  const otherAccount = (await asUser('authenticated', ownerB, createAccountSql,
    [businessB,'1000','Other Tenant Cash','asset','account-b-001'])).rows[0].result.account;
  check('separate businesses can configure the same account code independently', otherAccount.account_code === asset.account_code);

  const list = (await asUser('authenticated', accountantA,
    'SELECT public.aamaz_list_accounting_drafts($1,50) AS result',[businessA])).rows[0].result;
  check('accountant can view configured accounts without account values being hard-coded',
    list.accounts.length === 2 && list.accounts.some(account => account.id === asset.id));
  await expectError('accountant default is view-only and cannot create accounts','authenticated',accountantA,
    createAccountSql,'42501',[businessA,'5000','Forbidden','expense','account-a-003']);

  const firstLines = [
    {account_id:asset.id,description:'Synthetic debit',debit_amount:'1234.56',credit_amount:'0.00'},
    {account_id:revenue.id,description:'Synthetic credit',debit_amount:'0.00',credit_amount:'1234.56'},
  ];
  const saveSql = 'SELECT public.aamaz_save_journal_draft($1,$2::uuid,$3,$4::date,$5,$6,$7::jsonb) AS result';
  const first = (await asUser('authenticated', ownerA, saveSql,
    [businessA,null,'journal-a-001','2026-11-07','Synthetic balanced draft','SRC-SYN-001',JSON.stringify(firstLines)])).rows[0].result;
  check('owner saves a balanced journal draft without posting',
    first.revision === 1 && first.total_debits === '1234.56' && first.total_credits === '1234.56');
  const replay = (await asUser('authenticated', ownerA, saveSql,
    [businessA,null,'journal-a-001','2026-11-07','Synthetic balanced draft','SRC-SYN-001',JSON.stringify(firstLines)])).rows[0].result;
  check('journal create retry returns the same draft revision', replay.replayed === true && replay.version_id === first.version_id);
  await expectError('journal idempotency key cannot be reused for changed lines','authenticated',ownerA,
    saveSql,'22023',[businessA,null,'journal-a-001','2026-11-07','Synthetic balanced draft','SRC-SYN-001',JSON.stringify([
      {...firstLines[0],debit_amount:'1234.55'},firstLines[1],
    ])]);
  await expectError('accountant default is view-only and cannot create journal drafts','authenticated',accountantA,
    saveSql,'42501',[businessA,null,'journal-denied-001','2026-11-07','Denied','',JSON.stringify(firstLines)]);
  await expectError('journal draft rejects unbalanced debit and credit totals','authenticated',ownerA,
    saveSql,'23514',[businessA,null,'journal-unbalanced-001','2026-11-07','Unbalanced','',JSON.stringify([
      {...firstLines[0],debit_amount:'10.00'}, {...firstLines[1],credit_amount:'9.99'},
    ])]);
  await expectError('journal draft rejects amounts finer than cents','authenticated',ownerA,
    saveSql,'22023',[businessA,null,'journal-fraction-001','2026-11-07','Fractional cent','',JSON.stringify([
      {...firstLines[0],debit_amount:'10.001'}, {...firstLines[1],credit_amount:'10.001'},
    ])]);
  await expectError('journal draft rejects a foreign-business account','authenticated',ownerA,
    saveSql,'42501',[businessA,null,'journal-cross-tenant-001','2026-11-07','Cross tenant','',JSON.stringify([
      {...firstLines[0],account_id:otherAccount.id}, {...firstLines[1],credit_amount:'1234.56'},
    ])]);

  const secondLines = [
    {account_id:asset.id,description:'Revised synthetic debit',debit_amount:'250.00',credit_amount:'0.00'},
    {account_id:revenue.id,description:'Revised synthetic credit',debit_amount:'0.00',credit_amount:'250.00'},
  ];
  const revised = (await asUser('authenticated', ownerA, saveSql,
    [businessA,first.journal_draft_id,'journal-a-revision-002','2026-11-08','Revised draft',null,JSON.stringify(secondLines)])).rows[0].result;
  check('draft correction creates an immutable next revision', revised.revision === 2 && revised.total_debits === '250.00');
  const state = (await asUser('authenticated', accountantA,
    'SELECT public.aamaz_list_accounting_drafts($1,50) AS result',[businessA])).rows[0].result;
  check('draft list exposes only the latest revision with exact decimal strings',
    state.drafts.length === 1 && state.drafts[0].revision === 2
      && state.drafts[0].total_debits === '250.00' && state.drafts[0].currency_code === 'AUD');
  const detail = (await asUser('authenticated', accountantA,
    'SELECT public.aamaz_get_accounting_draft($1,$2) AS result',[businessA,first.journal_draft_id])).rows[0].result;
  check('draft detail retains revision history and per-line exact decimal strings',
    detail.versions.length === 2 && detail.versions[1].lines[0].debit_amount === '1234.56');

  await expectError('authenticated callers cannot directly insert account records','authenticated',ownerA,
    `INSERT INTO public.business_accounting_accounts(business_id,account_code,account_name,account_type,idempotency_key,request_fingerprint)
     VALUES ($1,'9000','Bypass','asset','direct-write','00000000000000000000000000000000')`,'42501',[businessA]);
  await expectError('authenticated callers cannot directly edit immutable journal lines','authenticated',ownerA,
    'UPDATE public.business_journal_draft_lines SET debit_amount=1 WHERE journal_draft_version_id=$1','42501',[first.version_id]);
  await expectError('authenticated callers cannot directly delete journal draft history','authenticated',ownerA,
    'DELETE FROM public.business_journal_drafts WHERE id=$1','42501',[first.journal_draft_id]);
  const otherTenantRows = (await asUser('authenticated', ownerA,
    'SELECT count(*)::int AS n FROM public.business_accounting_accounts WHERE business_id=$1',[businessB])).rows[0].n;
  check('RLS hides another business accounting rows', otherTenantRows === 0);
  const accountantRows = (await asUser('authenticated', accountantA,
    'SELECT count(*)::int AS n FROM public.business_journal_draft_versions WHERE business_id=$1',[businessA])).rows[0].n;
  check('accountant view role can read only its own business draft history', accountantRows === 2);

  const voidSql = 'SELECT public.aamaz_void_journal_draft($1,$2,$3,$4) AS result';
  const voided = (await asUser('authenticated', ownerA, voidSql,
    [businessA,first.journal_draft_id,'Synthetic correction','journal-void-001'])).rows[0].result;
  check('owner can void a draft with a reason without creating a posting', voided.status === 'voided');
  const voidReplay = (await asUser('authenticated', ownerA, voidSql,
    [businessA,first.journal_draft_id,'Synthetic correction','journal-void-001'])).rows[0].result;
  check('void retry is idempotent', voidReplay.replayed === true);
  await expectError('voided draft cannot be revised','authenticated',ownerA,saveSql,'55000',
    [businessA,first.journal_draft_id,'journal-a-revision-003','2026-11-09','No revise',null,JSON.stringify(secondLines)]);
  await expectAdminError('database schema has no posted journal status',
    `INSERT INTO public.business_journal_drafts(business_id,status) VALUES ($1,'posted')`,'23514',[businessA]);
  const postingFunctions = (await db.query(`SELECT count(*)::int AS n FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.proname LIKE 'aamaz_post%account%'`)).rows[0].n;
  check('migration defines no accounting posting RPC', postingFunctions === 0);

  const movementCount = (await db.query('SELECT count(*)::int AS n FROM public.business_stock_movements')).rows[0].n;
  check('account and journal draft workflow does not change inventory', movementCount === 0);
  const journalAudits = (await db.query(`SELECT count(*)::int AS n FROM public.business_audit_events
    WHERE business_id=$1 AND entity_type='journal_draft'`,[businessA])).rows[0].n;
  check('create, revise and void each append a business audit event', journalAudits === 3);

  await db.exec(`CREATE FUNCTION public.reject_draft_audit() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.entity_type='journal_draft' THEN RAISE EXCEPTION 'synthetic audit failure' USING ERRCODE='23514'; END IF; RETURN NEW; END; $$;
    CREATE TRIGGER reject_draft_audit BEFORE INSERT ON public.business_audit_events
      FOR EACH ROW EXECUTE FUNCTION public.reject_draft_audit();`);
  await expectError('audit failure rolls back journal draft and lines atomically','authenticated',ownerA,
    saveSql,'23514',[businessA,null,'journal-audit-rollback-001','2026-11-10','Audit rollback',null,JSON.stringify(firstLines)]);
  await db.exec('DROP TRIGGER reject_draft_audit ON public.business_audit_events; DROP FUNCTION public.reject_draft_audit();');
  const rollbackCount = (await db.query(`SELECT count(*)::int AS n FROM public.business_journal_draft_versions
    WHERE business_id=$1 AND idempotency_key='journal-audit-rollback-001'`,[businessA])).rows[0].n;
  check('audit failure leaves no journal version behind', rollbackCount === 0);

  console.log(`SUMMARY ${passed} accounting draft assertions passed; PostgreSQL WASM, synthetic data only.`);
} catch (error) {
  console.error(`ACCOUNTING DRAFT VALIDATION FAILED: ${error.message}\n${error.stack ?? ''}`);
  console.error(JSON.stringify({position:error.position,detail:error.detail,context:error.context,routine:error.routine}));
  process.exitCode = 1;
} finally {
  await db.close();
}
