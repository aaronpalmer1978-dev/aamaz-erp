// Local, synthetic PostgreSQL fixture adapter. One JSON request per process.
// Never accepts a database URL or remote connection.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { relative, resolve, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'

export async function initialize(db) {
  await db.exec(readFileSync(new URL('../../tests/fixtures/support/schema.sql', import.meta.url), 'utf8'))
  await db.exec(readFileSync(new URL('../../tests/fixtures/support/seed.sql', import.meta.url), 'utf8'))
}

export async function execute(db, request) {
  // This adapter accepts only the API's typed DTO. Never accept SQL, table names,
  // actor override fields or an arbitrary function to execute from the process pipe.
  const fields = request.action === 'list' ? ['kind','actor','action','business']
    : request.action === 'detail' ? ['kind','actor','action','business','ticket']
    : request.action === 'command' ? ['kind','actor','action','business','ticket','operation','key','payload']
    : request.action === 'content' ? ['kind','actor','action','business','content_type']
    : request.action === 'announcement_command' ? ['kind','actor','action','announcement','operation','key','payload'] : []
  if (!fields.length || Object.keys(request).some(key => !fields.includes(key)) ||
      !['tenant', 'operator'].includes(request.kind) ||
      !/^[0-9a-f-]{36}$/i.test(request.actor) ||
      (request.business !== undefined && !/^[0-9a-f-]{36}$/i.test(request.business)) ||
      (request.ticket !== undefined && request.ticket !== null && !/^[0-9a-f-]{36}$/i.test(request.ticket)) ||
      (request.announcement !== undefined && request.announcement !== null && !/^[0-9a-f-]{36}$/i.test(request.announcement))) {
    throw Object.assign(new Error('Invalid local request'), { code: '22023' })
  }
  if (request.action === 'command' && (typeof request.key !== 'string' || request.key.length > 128 ||
      !['create','message','note','assign','transition'].includes(request.operation) ||
      !request.payload || typeof request.payload !== 'object' || Array.isArray(request.payload))) {
    throw Object.assign(new Error('Invalid command'), { code: '22023' })
  }
  if (request.action === 'announcement_command' && (request.kind !== 'operator' || typeof request.key !== 'string' || request.key.length > 128 ||
      !['create','publish','retract'].includes(request.operation) || !request.payload || typeof request.payload !== 'object' || Array.isArray(request.payload))) {
    throw Object.assign(new Error('Invalid announcement command'), { code: '22023' })
  }
  if (request.action === 'content' && (!['articles','announcements'].includes(request.content_type) || (request.kind === 'tenant' && !request.business))) {
    throw Object.assign(new Error('Invalid content request'), { code: '22023' })
  }
  return db.transaction(async tx => {
    await tx.exec(`SET LOCAL ROLE support_${request.kind}`)
    await tx.query("SELECT set_config('support.actor',$1,true)", [request.actor])
    if (request.kind === 'operator') {
      const operator = await tx.query('SELECT support_local.operator_kind() AS kind')
      if (!operator.rows[0].kind) throw Object.assign(new Error('Operator denied'), { code: '42501' })
    }
    if (request.action === 'content') {
      if (request.kind === 'tenant') {
        const role = await tx.query('SELECT support_local.tenant_role($1) AS role', [request.business])
        if (!role.rows[0].role) throw Object.assign(new Error('Business denied'), { code: '42501' })
      }
      if (request.content_type === 'articles') {
        const result = await tx.query(`SELECT slug,title,summary,body,category,updated_at FROM support_local.articles
          WHERE published ORDER BY category,title,slug`)
        return { articles: result.rows }
      }
      const result = await tx.query(`SELECT id,title,body,status,version,published_at,updated_at FROM support_local.announcements
        WHERE status='published' OR support_local.operator_kind()='lead' ORDER BY created_at DESC,id DESC`)
      return { can_manage: request.kind === 'operator' && (await tx.query('SELECT support_local.operator_kind() AS kind')).rows[0].kind === 'lead', announcements: result.rows }
    }
    if (request.action === 'announcement_command') {
      const result = await tx.query('SELECT support_local.announcement_command($1,$2,$3,$4::jsonb) AS id',
        [request.operation, request.announcement ?? null, request.key, JSON.stringify(request.payload)])
      const created = await tx.query(`SELECT id,title,body,status,version,published_at,updated_at FROM support_local.announcements WHERE id=$1`, [result.rows[0].id])
      return created.rows[0]
    }
    if (request.action === 'list') {
      // Tenant references are always bound; RLS also limits each returned row.
      if (request.kind === 'tenant') {
        const role = await tx.query('SELECT support_local.tenant_role($1) AS role', [request.business])
        if (!role.rows[0].role) throw Object.assign(new Error('Business denied'), { code: '42501' })
      }
      const items = await tx.query(`SELECT id,business_id,subject,category,status,priority,version,updated_at
        FROM support_local.tickets WHERE ($1::uuid IS NULL OR business_id=$1)
        ORDER BY updated_at DESC,id LIMIT 100`, [request.business ?? null])
      return { tickets: items.rows }
    }
    let id = request.ticket
    if (request.action === 'command') {
      const result = await tx.query('SELECT support_local.command($1,$2,$3,$4,$5::jsonb) AS id',
        [request.operation, request.business, id ?? null, request.key, JSON.stringify(request.payload)])
      id = result.rows[0].id
    }
    if (!['detail', 'command'].includes(request.action)) throw new Error('Unsupported operation')
    // Require business match even where the actor owns tickets in several tenants.
    const match = await tx.query('SELECT id FROM support_local.tickets WHERE id=$1 AND business_id=$2', [id, request.business])
    if (!match.rows.length) throw Object.assign(new Error('Ticket unavailable'), { code: 'P0002' })
    const result = await tx.query('SELECT support_local.detail($1) AS ticket', [id])
    return result.rows[0].ticket
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let db
  try {
    const path = process.argv[2]
    const root = resolve(tmpdir())
    const resolved = resolve(path || '.')
    const fromTemp = relative(root, resolved)
    const segments = fromTemp.split(sep)
    if (!path || path.includes('://') || fromTemp.startsWith('..') || resolve(root, fromTemp) !== resolved ||
        !segments.some(part => part.startsWith('marketnexa-support-'))) {
      throw new Error('Ephemeral local fixture directory required')
    }
    db = new PGlite(path)
    const exists = await db.query("SELECT to_regnamespace('support_local') AS schema")
    if (!exists.rows[0].schema) await initialize(db)
    const request = JSON.parse(readFileSync(0, 'utf8'))
    const value = await execute(db, request)
    process.stdout.write(JSON.stringify({ value }))
  } catch (error) {
    // SQL text, details and payloads never leave the local adapter.
    process.stdout.write(JSON.stringify({ error: error.code ?? 'unavailable' }))
    process.exitCode = 1
  } finally {
    await db?.close()
  }
}
