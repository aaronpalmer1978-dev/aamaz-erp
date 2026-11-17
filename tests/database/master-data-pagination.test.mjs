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
const staffA = '20000000-0000-0000-0000-000000000003';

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

async function expectError(userId, sql, params, code, message) {
  try {
    await asUser(userId, sql, params);
  } catch (error) {
    assert.equal(error.code, code, message);
    console.log(`PASS ${message} — expected ${code}`);
    return;
  }
  assert.fail(`${message} — expected ${code}, but the statement succeeded`);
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
      ('${ownerB}','owner-b@test.invalid',now()),
      ('${staffA}','staff-a@test.invalid',now());
    INSERT INTO public.businesses(id,legal_name,is_active) VALUES
      ('${businessA}','Synthetic Pagination A',true),
      ('${businessB}','Synthetic Pagination B',true);
    INSERT INTO public.business_settings(business_id) VALUES ('${businessA}'),('${businessB}');
    INSERT INTO public.business_memberships(business_id,user_id,role,is_active) VALUES
      ('${businessA}','${ownerA}','owner',true),
      ('${businessA}','${staffA}','staff',true),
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

  const acl = await db.query(`
    SELECT
      has_table_privilege('anon','public.business_customers','SELECT') AS anon_customer_read,
      has_table_privilege('anon','public.business_suppliers','SELECT') AS anon_supplier_read,
      has_table_privilege('authenticated','public.business_customers','DELETE') AS customer_delete,
      has_table_privilege('authenticated','public.business_suppliers','DELETE') AS supplier_delete,
      has_column_privilege('authenticated','public.business_customers','business_id','UPDATE') AS customer_tenant_update,
      has_column_privilege('authenticated','public.business_suppliers','business_id','UPDATE') AS supplier_tenant_update,
      has_column_privilege('authenticated','public.business_customers','id','UPDATE') AS customer_id_update,
      has_column_privilege('authenticated','public.business_suppliers','id','UPDATE') AS supplier_id_update
  `);
  assert.deepEqual(acl.rows[0], {
    anon_customer_read: false,
    anon_supplier_read: false,
    customer_delete: false,
    supplier_delete: false,
    customer_tenant_update: false,
    supplier_tenant_update: false,
    customer_id_update: false,
    supplier_id_update: false,
  });
  console.log('PASS master-data ACLs deny anonymous reads, hard deletes, and client identity rewrites');

  const staffCustomerRows = await asUser(staffA,
    `SELECT id FROM public.business_customers WHERE business_id=$1`, [businessA]);
  const staffSupplierRows = await asUser(staffA,
    `SELECT id FROM public.business_suppliers WHERE business_id=$1`, [businessA]);
  assert.equal(staffCustomerRows.rows.length, 0);
  assert.equal(staffSupplierRows.rows.length, 0);
  console.log('PASS staff membership cannot read owner-only customer or supplier contact data');

  const createdCustomer = await asUser(ownerA, `
    INSERT INTO public.business_customers(
      business_id,customer_type,customer_name,email,phone,address_line_1,source_customer_id
    ) VALUES ($1,'Individual','Synthetic Contact','customer-private@test.invalid','+61 400 000 001',
             '1 Synthetic Road','C-CRUD-SHARED')
    RETURNING id
  `, [businessA]);
  const customerId = createdCustomer.rows[0].id;
  const createdSupplier = await asUser(ownerA, `
    INSERT INTO public.business_suppliers(
      business_id,supplier_name,email,phone,contact_name,source_supplier_id
    ) VALUES ($1,'Synthetic Vendor','supplier-private@test.invalid','+61 400 000 002',
             'Synthetic Contact','S-CRUD-SHARED')
    RETURNING id
  `, [businessA]);
  const supplierId = createdSupplier.rows[0].id;
  console.log('PASS tenant owner creates customer and supplier through the database contract');

  const foreignCustomer = await asUser(ownerB,
    `SELECT id FROM public.business_customers WHERE id=$1`, [customerId]);
  const foreignSupplier = await asUser(ownerB,
    `SELECT id FROM public.business_suppliers WHERE id=$1`, [supplierId]);
  assert.equal(foreignCustomer.rows.length, 0);
  assert.equal(foreignSupplier.rows.length, 0);
  const guessedCustomerUpdate = await asUser(ownerB, `
    UPDATE public.business_customers SET customer_name='Unauthorized'
    WHERE id=$1 RETURNING id
  `, [customerId]);
  const guessedSupplierUpdate = await asUser(ownerB, `
    UPDATE public.business_suppliers SET supplier_name='Unauthorized'
    WHERE id=$1 RETURNING id
  `, [supplierId]);
  assert.equal(guessedCustomerUpdate.rows.length, 0);
  assert.equal(guessedSupplierUpdate.rows.length, 0);
  console.log('PASS foreign tenant cannot read or mutate guessed customer and supplier IDs');

  await expectError(ownerA, `
    INSERT INTO public.business_customers(business_id,customer_type,customer_name)
    VALUES ($1,'Individual','Foreign Tenant Attempt')
  `, [businessB], '42501', 'customer create rejects a foreign tenant business ID');
  await expectError(ownerA, `
    INSERT INTO public.business_suppliers(business_id,supplier_name)
    VALUES ($1,'Foreign Tenant Attempt')
  `, [businessB], '42501', 'supplier create rejects a foreign tenant business ID');
  await expectError(ownerA, `
    INSERT INTO public.business_customers(business_id,customer_type,customer_name,source_customer_id)
    VALUES ($1,'Individual','Duplicate Source ID','C-CRUD-SHARED')
  `, [businessA], '23505', 'customer source identifiers are unique within a tenant');
  await expectError(ownerA, `
    INSERT INTO public.business_suppliers(business_id,supplier_name,source_supplier_id)
    VALUES ($1,'Duplicate Source ID','S-CRUD-SHARED')
  `, [businessA], '23505', 'supplier source identifiers are unique within a tenant');
  await asUser(ownerB, `
    INSERT INTO public.business_customers(business_id,customer_type,customer_name,source_customer_id)
    VALUES ($1,'Individual','Other Tenant Same Source ID','C-CRUD-SHARED')
  `, [businessB]);
  await asUser(ownerB, `
    INSERT INTO public.business_suppliers(business_id,supplier_name,source_supplier_id)
    VALUES ($1,'Other Tenant Same Source ID','S-CRUD-SHARED')
  `, [businessB]);
  console.log('PASS customer and supplier source identifiers are independently scoped per tenant');
  await expectError(ownerA,
    `UPDATE public.business_customers SET business_id=$1 WHERE id=$2`,
    [businessB, customerId], '42501', 'customer tenant ownership cannot be rewritten');
  await expectError(ownerA,
    `UPDATE public.business_suppliers SET business_id=$1 WHERE id=$2`,
    [businessB, supplierId], '42501', 'supplier tenant ownership cannot be rewritten');

  await asUser(ownerA, `
    UPDATE public.business_customers
    SET customer_name='Synthetic Contact Updated',email='customer-updated@test.invalid'
    WHERE id=$1
  `, [customerId]);
  await asUser(ownerA, `
    UPDATE public.business_suppliers
    SET supplier_name='Synthetic Vendor Updated',email='supplier-updated@test.invalid'
    WHERE id=$1
  `, [supplierId]);
  await asUser(ownerA,
    `UPDATE public.business_customers SET is_active=false WHERE id=$1`, [customerId]);
  await asUser(ownerA,
    `UPDATE public.business_suppliers SET is_active=false WHERE id=$1`, [supplierId]);

  const retainedCustomer = await asUser(ownerA,
    `SELECT is_active,email FROM public.business_customers WHERE id=$1`, [customerId]);
  const retainedSupplier = await asUser(ownerA,
    `SELECT is_active,email FROM public.business_suppliers WHERE id=$1`, [supplierId]);
  assert.deepEqual(retainedCustomer.rows, [{ is_active: false, email: 'customer-updated@test.invalid' }]);
  assert.deepEqual(retainedSupplier.rows, [{ is_active: false, email: 'supplier-updated@test.invalid' }]);
  console.log('PASS customer and supplier archival is soft and preserves the edited record');

  for (const [entityType, entityId, contactValues, expectedActions] of [
    ['customer', customerId, [
      'customer-private@test.invalid', 'customer-updated@test.invalid', '+61 400 000 001', '1 Synthetic Road',
    ], ['customer_created', 'customer_updated', 'customer_deactivated']],
    ['supplier', supplierId, [
      'supplier-private@test.invalid', 'supplier-updated@test.invalid', '+61 400 000 002', 'Synthetic Contact',
    ], ['supplier_created', 'supplier_updated', 'supplier_deactivated']],
  ]) {
    const events = await asUser(ownerA, `
      SELECT actor_user_id,entity_type,entity_id,action,details
      FROM public.business_audit_events
      WHERE business_id=$1 AND entity_type=$2 AND entity_id=$3
      ORDER BY id
    `, [businessA, entityType, entityId]);
    assert.deepEqual(events.rows.map(event => event.action), expectedActions);
    assert.ok(events.rows.every(event => event.actor_user_id === ownerA));
    const auditText = JSON.stringify(events.rows.map(event => event.details));
    assert.ok(contactValues.every(value => !auditText.includes(value)));
  }
  console.log('PASS customer and supplier create/edit/archive audits identify actors without contact values');

  await expectError(ownerA, `
    DELETE FROM public.business_customers WHERE id=$1
  `, [customerId], '42501', 'customer history cannot be hard deleted by authenticated owners');
  await expectError(ownerA, `
    DELETE FROM public.business_suppliers WHERE id=$1
  `, [supplierId], '42501', 'supplier history cannot be hard deleted by authenticated owners');

  await db.exec(`
    CREATE FUNCTION public.reject_master_data_audit()
    RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.entity_type IN ('customer','supplier') THEN
        RAISE EXCEPTION 'synthetic master-data audit failure' USING ERRCODE='23514';
      END IF;
      RETURN NEW;
    END; $$;
    CREATE TRIGGER reject_master_data_audit
    BEFORE INSERT ON public.business_audit_events
    FOR EACH ROW EXECUTE FUNCTION public.reject_master_data_audit();
  `);
  await expectError(ownerA, `
    INSERT INTO public.business_customers(business_id,customer_type,customer_name,source_customer_id)
    VALUES ($1,'Individual','Audit Rollback Customer','C-CRUD-AUDIT-FAIL')
  `, [businessA], '23514', 'customer audit failure rolls back its create');
  await expectError(ownerA, `
    INSERT INTO public.business_suppliers(business_id,supplier_name,source_supplier_id)
    VALUES ($1,'Audit Rollback Supplier','S-CRUD-AUDIT-FAIL')
  `, [businessA], '23514', 'supplier audit failure rolls back its create');
  await db.exec('DROP TRIGGER reject_master_data_audit ON public.business_audit_events; DROP FUNCTION public.reject_master_data_audit();');
  const rolledBackCustomer = await asUser(ownerA, `
    SELECT id FROM public.business_customers WHERE business_id=$1 AND source_customer_id='C-CRUD-AUDIT-FAIL'
  `, [businessA]);
  const rolledBackSupplier = await asUser(ownerA, `
    SELECT id FROM public.business_suppliers WHERE business_id=$1 AND source_supplier_id='S-CRUD-AUDIT-FAIL'
  `, [businessA]);
  assert.equal(rolledBackCustomer.rows.length, 0);
  assert.equal(rolledBackSupplier.rows.length, 0);
  console.log('PASS rejected customer/supplier audit leaves no partial master-data row');

  console.log('SUMMARY master-data schema, pagination, CRUD security and audit checks passed; synthetic PGlite only.');
} finally {
  await db.close();
}
