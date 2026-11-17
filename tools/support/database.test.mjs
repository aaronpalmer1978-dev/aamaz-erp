import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PGlite } from '@electric-sql/pglite'
import { execute, initialize } from './store.mjs'

export const A='10000000-0000-4000-8000-000000000001', B='10000000-0000-4000-8000-000000000002'
export const owner='20000000-0000-4000-8000-000000000001', staff='20000000-0000-4000-8000-000000000002', admin='20000000-0000-4000-8000-000000000003', other='20000000-0000-4000-8000-000000000004'
export const lead='30000000-0000-4000-8000-000000000001', agent='30000000-0000-4000-8000-000000000002', unassigned='30000000-0000-4000-8000-000000000003', disabled='30000000-0000-4000-8000-000000000004'

test('synthetic database authorization, lifecycle, audit and retry contracts', async t => {
 const db=new PGlite(); await initialize(db)
 t.after(()=>db.close())
 let seq=0
 const call=(kind,actor,action,extra={})=>execute(db,{kind,actor,action,...extra})
 const cmd=(kind,actor,operation,ticket,payload,key=`key-${++seq}`,business=A)=>call(kind,actor,'command',{operation,business,ticket,payload,key})
 const payload={subject:'Synthetic bug',category:'bug',body:'Only synthetic records'}
 const ticket=await cmd('tenant',staff,'create',null,payload,'create-1')
 await t.test('requester/Owner history, foreign and colleague denial',async()=>{
  assert.equal((await call('tenant',owner,'detail',{business:A,ticket:ticket.id})).id,ticket.id)
  assert.equal((await call('tenant',admin,'list',{business:A})).tickets.length,0)
  await assert.rejects(call('tenant',other,'detail',{business:A,ticket:ticket.id}))
  await assert.rejects(call('tenant',staff,'detail',{business:B,ticket:ticket.id}))
  await assert.rejects(cmd('tenant',staff,'create',null,payload,'foreign',B))
 })
 await t.test('retries are scoped, payload-bound and audited once',async()=>{
  assert.equal((await cmd('tenant',staff,'create',null,payload,'create-1')).id,ticket.id)
  await assert.rejects(cmd('tenant',staff,'create',null,{...payload,body:'changed'},'create-1'))
  assert.equal((await db.query('SELECT count(*)::int n FROM support_local.events')).rows[0].n,1)
 })
 let current=ticket
 await t.test('lead assignment and assigned-only operator queue',async()=>{
  assert.equal((await call('operator',agent,'list')).tickets.length,0)
  current=await cmd('operator',lead,'assign',ticket.id,{operator_id:agent,version:current.version})
  assert.equal((await call('operator',agent,'list')).tickets.length,1)
  assert.equal((await call('operator',unassigned,'list')).tickets.length,0)
  await assert.rejects(cmd('operator',agent,'assign',ticket.id,{operator_id:unassigned,version:current.version}))
  await assert.rejects(call('operator',disabled,'list'))
 })
 await t.test('private notes absent from tenant rows, history and response metadata',async()=>{
  const before=await call('tenant',staff,'detail',{business:A,ticket:ticket.id})
  current=await cmd('operator',agent,'note',ticket.id,{body:'PRIVATE OPERATOR NOTE',version:current.version})
  const after=await call('tenant',owner,'detail',{business:A,ticket:ticket.id})
  assert.equal(JSON.stringify(after).includes('PRIVATE'),false)
  assert.equal(after.version,before.version)
  assert.equal(after.updated_at,before.updated_at)
  assert.equal(after.events.some(e=>e.action==='noted'),false)
  assert.equal(current.messages.some(m=>m.visibility==='internal'),true)
  await assert.rejects(cmd('tenant',staff,'note',ticket.id,{body:'forged',version:current.version}))
 })
 await t.test('triage, replies, waiting, resolution, closure and reopen',async()=>{
  const move=async(status,kind='operator',actor=agent)=>{current=await cmd(kind,actor,'transition',ticket.id,{status,reason:'Synthetic lifecycle reason',version:current.version})}
  await move('triaged'); await move('in_progress'); await move('waiting_customer')
  current=await cmd('tenant',staff,'message',ticket.id,{body:'Customer update',version:current.version})
  assert.equal(current.status,'in_progress')
  await move('resolved'); await move('closed','tenant',owner)
  await assert.rejects(cmd('tenant',staff,'message',ticket.id,{body:'must reopen',version:current.version}))
  await move('triaged','tenant',staff)
  await assert.rejects(cmd('tenant',staff,'transition',ticket.id,{status:'resolved',reason:'not allowed',version:current.version}))
  await assert.rejects(cmd('operator',agent,'message',ticket.id,{body:'stale',version:1}))
 })
 await t.test('direct RLS, write grants, private registries and invalid references',async()=>{
  await db.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE support_tenant')
   await tx.query("SELECT set_config('support.actor',$1,true)",[other])
   assert.equal((await tx.query('SELECT * FROM support_local.messages')).rows.length,0)
  })
  for(const sql of ["INSERT INTO support_local.tickets(business_id,requester_id,subject,category) VALUES('"+A+"','"+staff+"','forged','bug')", 'SELECT * FROM support_local.operators','SELECT * FROM support_local.retries']) {
   await assert.rejects(db.transaction(async tx=>{await tx.exec('SET LOCAL ROLE support_tenant');await tx.exec(sql)}))
  }
  await assert.rejects(db.query('INSERT INTO support_local.messages(business_id,ticket_id,author_id,author_kind,visibility,body) VALUES($1,$2,$3,\'tenant\',\'customer\',\'invalid\')',[B,ticket.id,other]))
  await db.query('UPDATE support_local.memberships SET active=false WHERE user_id=$1',[staff])
  await assert.rejects(call('tenant',staff,'detail',{business:A,ticket:ticket.id}))
 })
 await t.test('audit failure rolls back message and retry entry',async()=>{
  const n=(await db.query('SELECT count(*)::int n FROM support_local.messages')).rows[0].n
  await db.exec("CREATE FUNCTION support_local.fail_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit unavailable'; END $$; CREATE TRIGGER fail_audit BEFORE INSERT ON support_local.events FOR EACH ROW EXECUTE FUNCTION support_local.fail_audit()")
  await assert.rejects(cmd('operator',agent,'message',ticket.id,{body:'roll back',version:current.version},'audit-failure'))
  assert.equal((await db.query('SELECT count(*)::int n FROM support_local.messages')).rows[0].n,n)
  assert.equal((await db.query("SELECT count(*)::int n FROM support_local.retries WHERE request_key='audit-failure'")).rows[0].n,0)
 })
 await t.test('published help articles and lead-managed announcements remain scoped and audited',async()=>{
  const articles=await call('tenant',owner,'content',{business:A,content_type:'articles'})
  assert.equal(articles.articles.length,2)
  assert.equal(articles.articles.some(x=>x.slug==='draft-example'),false)
  await assert.rejects(call('tenant',owner,'content',{business:B,content_type:'articles'}))
  const tenantNotices=await call('tenant',owner,'content',{business:A,content_type:'announcements'})
  assert.equal(tenantNotices.announcements.length,1)
  assert.equal(JSON.stringify(tenantNotices).includes('draft notice'),false)
  const agentView=await call('operator',agent,'content',{content_type:'announcements'})
  assert.equal(agentView.can_manage,false)
  assert.equal(agentView.announcements.length,1)
  await assert.rejects(call('operator',agent,'announcement_command',{operation:'create',announcement:null,key:'agent-create',payload:{title:'Nope',body:'Not permitted'}}))
  const create={kind:'operator',actor:lead,action:'announcement_command',operation:'create',announcement:null,key:'notice-create',payload:{title:'Synthetic launch note',body:'Visible after publication.'}}
  const draft=(await execute(db,create))
  assert.equal(draft.status,'draft')
  assert.equal((await call('operator',lead,'content',{content_type:'announcements'})).announcements.some(x=>x.id===draft.id),true)
  assert.equal((await call('tenant',owner,'content',{business:A,content_type:'announcements'})).announcements.some(x=>x.id===draft.id),false)
  const publish={kind:'operator',actor:lead,action:'announcement_command',operation:'publish',announcement:draft.id,key:'notice-publish',payload:{}}
  assert.equal((await execute(db,publish)).status,'published')
  assert.equal((await execute(db,publish)).status,'published')
  assert.equal((await call('tenant',owner,'content',{business:A,content_type:'announcements'})).announcements.some(x=>x.id===draft.id),true)
  const eventCount=(await db.query('SELECT count(*)::int n FROM support_local.announcement_events WHERE announcement_id=$1',[draft.id])).rows[0].n
  await db.exec("CREATE FUNCTION support_local.fail_announcement_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'announcement audit unavailable'; END $$; CREATE TRIGGER fail_announcement_audit BEFORE INSERT ON support_local.announcement_events FOR EACH ROW EXECUTE FUNCTION support_local.fail_announcement_audit()")
  await assert.rejects(execute(db,{kind:'operator',actor:lead,action:'announcement_command',operation:'retract',announcement:draft.id,key:'notice-retract-fail',payload:{}}))
  await db.exec('DROP TRIGGER fail_announcement_audit ON support_local.announcement_events; DROP FUNCTION support_local.fail_announcement_audit()')
  assert.equal((await db.query('SELECT status FROM support_local.announcements WHERE id=$1',[draft.id])).rows[0].status,'published')
  assert.equal((await db.query('SELECT count(*)::int n FROM support_local.announcement_events WHERE announcement_id=$1',[draft.id])).rows[0].n,eventCount)
  const retract={kind:'operator',actor:lead,action:'announcement_command',operation:'retract',announcement:draft.id,key:'notice-retract',payload:{}}
  assert.equal((await execute(db,retract)).status,'retracted')
  assert.equal((await call('tenant',owner,'content',{business:A,content_type:'announcements'})).announcements.some(x=>x.id===draft.id),false)
  await db.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE support_tenant')
   await tx.query("SELECT set_config('support.actor',$1,true)",[staff])
   assert.equal((await tx.query("SELECT slug FROM support_local.articles WHERE slug='draft-example'")).rows.length,0)
   assert.equal((await tx.query("SELECT id FROM support_local.announcements WHERE status='draft'")).rows.length,0)
  })
  await assert.rejects(db.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE support_tenant')
   await tx.query("SELECT set_config('support.actor',$1,true)",[owner])
   await tx.exec("INSERT INTO support_local.announcements(title,body,created_by) VALUES('direct','write','30000000-0000-4000-8000-000000000001')")
  }))
  await assert.rejects(db.transaction(async tx=>{
   await tx.exec('SET LOCAL ROLE support_tenant')
   await tx.query("SELECT set_config('support.actor',$1,true)",[owner])
   await tx.query('SELECT * FROM support_local.announcement_events')
  }))
 })
})
