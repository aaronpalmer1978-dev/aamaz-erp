import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const db = new PGlite();

const businessA = '10000000-0000-0000-0000-000000000001';
const businessB = '10000000-0000-0000-0000-000000000002';
const ownerA = '20000000-0000-0000-0000-000000000001';
const ownerB = '20000000-0000-0000-0000-000000000002';

async function asUser(userId, sql, params = []) {
  await db.exec('RESET ROLE');
  await db.exec('SET ROLE authenticated');
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [userId]);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec('RESET ROLE');
    await db.query("SELECT set_config('request.jwt.claim.sub', '', false)");
  }
}

async function collectPages(userId, businessId, table, nameColumn) {
  const collected = [];
  let offset = 0;
  for (;;) {
    const result = await asUser(userId,
      `SELECT id, ${nameColumn} AS display_name FROM public.${table}
       WHERE business_id=$1 ORDER BY ${nameColumn} ASC, id ASC LIMIT $2 OFFSET $3`,
      [businessId, 3, offset]);
    collected.push(...result.rows.slice(0, 2));
    if (result.rows.length <= 2) break;
    offset += 2;
  }
  return collected;
}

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

  const migrationFiles = (await readdir(path.join(repo, 'supabase', 'migrations')))
    .filter(name => name.endsWith('.sql')).sort();
  const declaredBase = migrationFiles.filter(name => name <= '202611090032_product_templates.sql');
  assert.equal(declaredBase.at(-1), '202611090032_product_templates.sql');
  assert.equal(declaredBase.some(name => name.includes('037')), false);
  for (const migration of declaredBase) {
    await db.exec(await readFile(path.join(repo, 'supabase', 'migrations', migration), 'utf8'));
  }
  console.log('PASS committed migration base through 032 applies without migration 037');

  const inventoryItemColumn = await db.query(`
    SELECT count(*)::int AS n FROM information_schema.columns
    WHERE table_schema='public' AND table_name='business_products' AND column_name='inventory_item_id'
  `);
  assert.equal(inventoryItemColumn.rows[0].n, 0);
  console.log('PASS declared base product schema has no inventory_item_id dependency');

  await db.exec(`
    INSERT INTO auth.users(id,email,email_confirmed_at) VALUES
      ('${ownerA}','owner-a@test.invalid',now()),
      ('${ownerB}','owner-b@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic Pagination A',true),
      ('${businessB}','Synthetic Pagination B',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessB}','${ownerB}','owner',true);
  `);

  for (let index = 1; index <= 4; index += 1) {
    const name = index === 4 ? 'Zulu' : 'Twin';
    await asUser(ownerA,
      `INSERT INTO public.business_customers(business_id,customer_type,customer_name,source_customer_id)
       VALUES ($1,'Individual',$2,$3)`,
      [businessA, name, `C-PAGE-${index}`]);
    await asUser(ownerA,
      `INSERT INTO public.business_suppliers(business_id,supplier_name,source_supplier_id)
       VALUES ($1,$2,$3)`,
      [businessA, name, `S-PAGE-${index}`]);
  }
  await asUser(ownerB,
    `INSERT INTO public.business_customers(business_id,customer_type,customer_name)
     VALUES ($1,'Individual','Twin')`, [businessB]);
  await asUser(ownerB,
    `INSERT INTO public.business_suppliers(business_id,supplier_name)
     VALUES ($1,'Twin')`, [businessB]);

  for (const [table, nameColumn] of [
    ['business_customers', 'customer_name'],
    ['business_suppliers', 'supplier_name'],
  ]) {
    const pages = await collectPages(ownerA, businessA, table, nameColumn);
    const full = await asUser(ownerA,
      `SELECT id, ${nameColumn} AS display_name FROM public.${table}
       WHERE business_id=$1 ORDER BY ${nameColumn} ASC, id ASC`, [businessA]);
    const ids = pages.map(row => row.id);
    assert.deepEqual(ids, full.rows.map(row => row.id));
    assert.equal(new Set(ids).size, 4, `${table} pages must not repeat records`);
    assert.deepEqual(pages.map(row => row.display_name), ['Twin', 'Twin', 'Twin', 'Zulu']);

    const foreignRows = await asUser(ownerA,
      `SELECT id FROM public.${table} WHERE business_id=$1 ORDER BY ${nameColumn} ASC, id ASC`,
      [businessB]);
    const ownRows = await asUser(ownerB,
      `SELECT id FROM public.${table} WHERE business_id=$1 ORDER BY ${nameColumn} ASC, id ASC`,
      [businessB]);
    assert.equal(foreignRows.rows.length, 0, `${table} must remain tenant isolated`);
    assert.equal(ownRows.rows.length, 1, `${table} owner must only see its own row`);
    console.log(`PASS ${table} duplicate-name pages are stable, complete and tenant scoped`);
  }

  console.log('SUMMARY 13 master-data pagination/schema assertions passed; synthetic PGlite only.');
} finally {
  await db.close();
}
