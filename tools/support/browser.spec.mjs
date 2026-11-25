import { test, expect } from '@playwright/test'
import { createHmac } from 'node:crypto'

const A='10000000-0000-4000-8000-000000000001', B='10000000-0000-4000-8000-000000000002'
const owner='20000000-0000-4000-8000-000000000001', staff='20000000-0000-4000-8000-000000000002', other='20000000-0000-4000-8000-000000000004'
const lead='30000000-0000-4000-8000-000000000001', agent='30000000-0000-4000-8000-000000000002', agent2='30000000-0000-4000-8000-000000000003'
function token(kind,sub) {
 const part=x=>Buffer.from(JSON.stringify(x)).toString('base64url')
 const now=Math.floor(Date.now()/1000)
 const content=part({alg:'HS256',typ:'JWT'})+'.'+part({sub,iss:'marketnexa-synthetic-local',aud:`support-${kind}`,iat:now,exp:now+3600})
 return content+'.'+createHmac('sha256',`synthetic-browser-${kind}-key-not-real-${kind==='tenant'?'0001':'0002'}`).update(content).digest('base64url')
}
async function connect(page,kind,actor,business=A) {
 await page.goto(kind==='tenant'?'/support-local.html':'/support-operator.html')
 if(kind==='tenant') await page.getByLabel('Synthetic business').selectOption(business)
 await page.getByLabel(`Local ${kind} token`).fill(token(kind,actor))
 await page.getByRole('button',{name:'Connect',exact:true}).click()
}
async function idle(page) { await expect(page.getByRole('button',{name:'Refresh',exact:true})).toBeEnabled({timeout:45000}) }

test('announces initial loading and recovers clearly from a synthetic load failure',async({page})=>{
 page.setDefaultTimeout(5000)
 const ticketsPath=/\/api\/business\/[^/]+\/support\/tickets$/
 let releaseList
 const listGate=new Promise(resolve=>{releaseList=resolve})
 await page.route(ticketsPath,async route=>{await listGate; await route.continue()})
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Loading support…')
 await expect(page.getByText('No visible tickets.',{exact:true})).toHaveCount(0)
 releaseList()
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await expect(page.getByText('No visible tickets.',{exact:true})).toBeVisible()

 await page.getByRole('button',{name:'End local session'}).click()
 await page.unroute(ticketsPath)
 let failLoad=true
 await page.route(ticketsPath,async route=>{
  if(failLoad){await route.abort()}
  else await route.continue()
 })
 await connect(page,'tenant',staff)
 await expect(page.getByRole('alert')).toHaveText('Unable to load support. Check local identity and API.')
 await expect(page.getByRole('status')).toHaveText('Support could not be loaded. Use Refresh to try again.')
 await expect(page.getByText('No visible tickets.',{exact:true})).toHaveCount(0)
 await expect(page.getByRole('heading',{name:'Getting started with support'})).toBeVisible()
 failLoad=false
 await page.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(page.getByRole('status')).toHaveText('Support updated.')
 await expect(page.getByText('No visible tickets.',{exact:true})).toBeVisible()
 await expect(page.getByRole('heading',{name:'Getting started with support'})).toBeVisible()
 await page.unroute(ticketsPath)
 await page.getByRole('button',{name:'End local session'}).click()
})

test('hides the empty-ticket state after a failed refresh and restores it after recovery',async({page})=>{
 page.setDefaultTimeout(5000)
 const ticketsPath=new RegExp(`/api/business/${A}/support/tickets$`)
 let failNextList=false
 await page.route(ticketsPath,async route=>{
  if(route.request().method()==='GET'&&failNextList){failNextList=false;return route.abort()}
  await route.continue()
 })
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await expect(page.getByText('No visible tickets.',{exact:true})).toBeVisible()

 failNextList=true
 await page.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(page.getByRole('alert')).toHaveText(/fetch/i)
 await expect(page.getByRole('status')).toHaveText('Update failed. Review the alert above.')
 await expect(page.getByText('No visible tickets.',{exact:true})).toHaveCount(0)

 await page.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(page.getByRole('status')).toHaveText('Support updated.')
 await expect(page.getByText('No visible tickets.',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'End local session'}).click()
 await page.unroute(ticketsPath)
})

test('searches published knowledge-base content accessibly and clears back to all articles',async({page})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 const articles=page.locator('section[aria-labelledby="support-articles-heading"] article.support-content-item')
 const search=page.getByRole('searchbox',{name:'Search help articles'})
 await expect(articles).toHaveCount(2)
 await expect(page.locator('#support-article-search-status')).toHaveText('2 help articles available.')

 await search.fill('INVENTORY')
 await expect(articles).toHaveCount(1)
 await expect(articles.getByRole('heading',{name:'Refreshing inventory views'})).toBeVisible()
 await expect(page.locator('#support-article-search-status')).toHaveText('1 of 2 help articles match.')

 await search.fill('expected and actual')
 await expect(articles).toHaveCount(1)
 const gettingStarted=articles.filter({hasText:'Getting started with support'})
 await expect(gettingStarted.getByRole('heading',{name:'Getting started with support'})).toBeVisible()
 const articlePreview=gettingStarted.locator('details')
 await expect(articlePreview.locator('p')).toBeHidden()
 await articlePreview.getByText('Read full article',{exact:true}).click()
 await expect(articlePreview.getByText(/Describe the expected and actual result\./)).toBeVisible()
 await search.fill('unmatched synthetic keyword')
 await expect(articles).toHaveCount(0)
 await expect(page.locator('#support-article-search-status')).toHaveText('0 of 2 help articles match.')
 await expect(page.getByText('No help articles match this search. Try another term or clear the search.')).toBeVisible()

 await page.getByRole('button',{name:'Clear search'}).click()
 await expect(search).toHaveValue('')
 await expect(search).toBeFocused()
 await expect(articles).toHaveCount(2)
 await expect(page.locator('#support-article-search-status')).toHaveText('2 help articles available.')
 await page.getByRole('button',{name:'End local session'}).click()
})

test('previews announcements and keeps publish and retract behind the support-lead capability',async({page,browser})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',owner)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 const agentPage=await browser.newPage()
 await connect(agentPage,'operator',agent)
 await expect(agentPage.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await expect(agentPage.getByLabel('Announcement title')).toHaveCount(0)
 await expect(agentPage.getByRole('button',{name:'Publish announcement'})).toHaveCount(0)
 await expect(agentPage.getByRole('button',{name:'Retract announcement'})).toHaveCount(0)

 const leadPage=await browser.newPage()
 await connect(leadPage,'operator',lead)
 await expect(leadPage.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await leadPage.getByLabel('Announcement title').fill('Synthetic preview-only notice')
 await leadPage.getByLabel('Announcement message').fill('This synthetic notice appears to tenants only after lead publication.')
 await leadPage.getByRole('button',{name:'Preview announcement'}).click()
 const preview=leadPage.getByRole('region',{name:'Announcement preview'})
 await expect(preview.getByRole('heading',{name:'Synthetic preview-only notice'})).toBeVisible()
 await expect(preview).toContainText('This synthetic notice appears to tenants only after lead publication.')
 await expect(page.getByText('Synthetic preview-only notice',{exact:true})).toHaveCount(0)

 await leadPage.getByRole('button',{name:'Save announcement draft'}).click()
 const draft=leadPage.locator('article.support-content-item').filter({hasText:'Synthetic preview-only notice'})
 await expect(draft).toContainText('(draft)')
 await expect(draft.getByRole('button',{name:'Publish announcement'})).toBeVisible()
 await draft.getByRole('button',{name:'Publish announcement'}).click()
 await expect(draft).toContainText('(published)')
 await page.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(page.getByText('Synthetic preview-only notice',{exact:true})).toBeVisible()

 await draft.getByRole('button',{name:'Retract announcement'}).click()
 await expect(draft).toContainText('(retracted)')
 await page.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(page.getByText('Synthetic preview-only notice',{exact:true})).toHaveCount(0)
 await page.getByRole('button',{name:'End local session'}).click()
 await agentPage.close(); await leadPage.close()
})

test('shows Help and announcement empty states only after their own content requests succeed',async({page})=>{
 page.setDefaultTimeout(5000)
 const articlesPath=/\/api\/business\/[^/]+\/support\/articles$/
 const noticesPath=/\/api\/business\/[^/]+\/support\/notices$/
 const operatorNoticesPath=/\/api\/operator\/support\/announcements$/
 let articleMode='pending', noticesMode='empty', operatorMode='pending'
 let releaseArticle, releaseNotices, releaseOperator
 let articleGate=new Promise(resolve=>{releaseArticle=resolve})
 let noticesGate=new Promise(resolve=>{releaseNotices=resolve})
 let operatorGate=new Promise(resolve=>{releaseOperator=resolve})
 const emptyResponse={status:200,contentType:'application/json'}
 await page.route(articlesPath,async route=>{
  if(articleMode==='pending') await articleGate
  if(articleMode==='failed') return route.fulfill({...emptyResponse,status:503,body:'{}'})
  await route.fulfill({...emptyResponse,body:JSON.stringify({articles:[]})})
 })
 await page.route(noticesPath,async route=>{
  if(noticesMode==='pending') await noticesGate
  if(noticesMode==='failed') return route.fulfill({...emptyResponse,status:503,body:'{}'})
  await route.fulfill({...emptyResponse,body:JSON.stringify({announcements:[]})})
 })
 await page.route(operatorNoticesPath,async route=>{
  if(operatorMode==='pending') await operatorGate
  if(operatorMode==='failed') return route.fulfill({...emptyResponse,status:503,body:'{}'})
  await route.fulfill({...emptyResponse,body:JSON.stringify({announcements:[],can_manage:true})})
 })

 await connect(page,'tenant',staff)
 await expect(page.getByText('Loading help articles…')).toBeVisible()
 await expect(page.getByText('No help articles are currently available.')).toHaveCount(0)
 await expect(page.getByText('No current announcements.')).toBeVisible()
 releaseArticle()
 await expect(page.getByText('No help articles are currently available.')).toBeVisible()

 await page.getByRole('button',{name:'End local session'}).click()
 articleMode='empty'; noticesMode='pending'; noticesGate=new Promise(resolve=>{releaseNotices=resolve})
 await connect(page,'tenant',staff)
 await expect(page.getByText('No help articles are currently available.')).toBeVisible()
 await expect(page.getByText('Loading announcements…')).toBeVisible()
 await expect(page.getByText('No current announcements.')).toHaveCount(0)
 releaseNotices()
 await expect(page.getByText('No current announcements.')).toBeVisible()

 await page.getByRole('button',{name:'End local session'}).click()
 articleMode='failed'; noticesMode='empty'
 await connect(page,'tenant',staff)
 await expect(page.getByText('Help articles could not be loaded. Use Refresh to try again.')).toBeVisible()
 await expect(page.getByText('No help articles are currently available.')).toHaveCount(0)
 await expect(page.getByText('No current announcements.')).toBeVisible()

 await page.getByRole('button',{name:'End local session'}).click()
 articleMode='empty'; noticesMode='failed'
 await connect(page,'tenant',staff)
 await expect(page.getByText('No help articles are currently available.')).toBeVisible()
 await expect(page.getByText('Announcements could not be loaded. Use Refresh to try again.')).toBeVisible()
 await expect(page.getByText('No current announcements.')).toHaveCount(0)

 await page.getByRole('button',{name:'End local session'}).click()
 operatorMode='pending'; operatorGate=new Promise(resolve=>{releaseOperator=resolve})
 await connect(page,'operator',lead)
 await expect(page.getByText('Loading announcements…')).toBeVisible()
 await expect(page.getByText('No published announcements.')).toHaveCount(0)
 releaseOperator()
 await expect(page.getByText('No published announcements.')).toBeVisible()

 await page.getByRole('button',{name:'End local session'}).click()
 operatorMode='failed'
 await connect(page,'operator',lead)
 await expect(page.getByText('Announcements could not be loaded. Use Refresh to try again.')).toBeVisible()
 await expect(page.getByText('No published announcements.')).toHaveCount(0)
 await page.unroute(articlesPath); await page.unroute(noticesPath); await page.unroute(operatorNoticesPath)
 await page.getByRole('button',{name:'End local session'}).click()
})

test('preserves ticket draft and idempotency key across a transient create failure',async({page})=>{
 page.setDefaultTimeout(5000)
 const ticketsPath=/\/api\/business\/[^/]+\/support\/tickets$/
 const idempotencyKeys=[]
 await page.route(ticketsPath,async route=>{
  const request=route.request()
  if(request.method()!=='POST') return route.continue()
  idempotencyKeys.push(request.headers()['idempotency-key'])
  if(idempotencyKeys.length===1) return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({detail:'synthetic temporary failure'})})
  await route.continue()
 })

 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic retry ticket')
 await page.getByRole('combobox',{name:'Category'}).selectOption('bug')
 await page.getByLabel('Description',{exact:true}).fill('Retry without losing this synthetic draft.')
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 await expect(page.getByRole('alert')).toHaveText('Support request rejected (503).')
 await expect(page.getByLabel('Subject',{exact:true})).toHaveValue('Synthetic retry ticket')
 await expect(page.getByRole('textbox',{name:'Description',exact:true})).toHaveValue('Retry without losing this synthetic draft.')

 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Synthetic retry ticket',exact:true})).toBeVisible({timeout:45000})
 await expect(page.getByLabel('Subject',{exact:true})).toHaveValue('')
 await expect(page.getByRole('textbox',{name:'Description',exact:true})).toHaveValue('')
 expect(idempotencyKeys).toHaveLength(2)
 expect(idempotencyKeys[0]).toBeTruthy()
 expect(idempotencyKeys[1]).toBe(idempotencyKeys[0])
 await page.unroute(ticketsPath)
 await page.getByRole('button',{name:'End local session'}).click()
})

test('uses a new idempotency key when editing a ticket draft after a transient failure',async({page})=>{
 page.setDefaultTimeout(5000)
 const ticketsPath=/\/api\/business\/[^/]+\/support\/tickets$/
 const attempts=[]
 await page.route(ticketsPath,async route=>{
  const request=route.request()
  if(request.method()!=='POST') return route.continue()
  attempts.push({key:request.headers()['idempotency-key'],payload:request.postDataJSON()})
  if(attempts.length===1) return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({detail:'synthetic temporary failure'})})
  await route.continue()
 })

 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic edited retry ticket')
 await page.getByRole('combobox',{name:'Category'}).selectOption('bug')
 const description=page.getByRole('textbox',{name:'Description',exact:true})
 await description.fill('Initial synthetic issue details.')
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 await expect(page.getByRole('alert')).toHaveText('Support request rejected (503).')

 await description.fill('Updated synthetic issue details after checking.')
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Synthetic edited retry ticket',exact:true})).toBeVisible({timeout:45000})
 await expect(page.getByText('Updated synthetic issue details after checking.',{exact:true})).toBeVisible()
 expect(attempts).toHaveLength(2)
 expect(attempts[0].key).toBeTruthy()
 expect(attempts[1].key).toBeTruthy()
 expect(attempts[1].key).not.toBe(attempts[0].key)
 expect(attempts.map(attempt=>attempt.payload.body)).toEqual(['Initial synthetic issue details.','Updated synthetic issue details after checking.'])
 await page.unroute(ticketsPath)
 await page.getByRole('button',{name:'End local session'}).click()
})

test('preserves and safely retries a customer reply after a transient failure',async({page})=>{
 page.setDefaultTimeout(5000)
 const messagePath=/\/api\/business\/[^/]+\/support\/tickets\/[^/]+\/messages$/
 const idempotencyKeys=[]
 await page.route(messagePath,async route=>{
  const request=route.request()
  if(request.method()!=='POST') return route.continue()
  idempotencyKeys.push(request.headers()['idempotency-key'])
  if(idempotencyKeys.length===1) return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({detail:'synthetic temporary failure'})})
  await route.continue()
 })

 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic reply retry ticket')
 await page.getByRole('combobox',{name:'Category'}).selectOption('help')
 await page.getByRole('textbox',{name:'Description',exact:true}).fill('Synthetic ticket for reply retry coverage.')
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Synthetic reply retry ticket',exact:true})).toBeVisible({timeout:45000})

 const reply=page.getByRole('textbox',{name:'Customer-visible reply',exact:true})
 await reply.fill('Synthetic customer reply preserved across retry.')
 await page.getByRole('button',{name:'Send customer-visible reply',exact:true}).click()
 await expect(page.getByRole('alert')).toHaveText('Support request rejected (503).')
 await expect(reply).toHaveValue('Synthetic customer reply preserved across retry.')

 await page.getByRole('button',{name:'Send customer-visible reply',exact:true}).click()
 await expect(page.getByText('Synthetic customer reply preserved across retry.',{exact:true})).toHaveCount(1)
 await expect(reply).toHaveValue('')
 expect(idempotencyKeys).toHaveLength(2)
 expect(idempotencyKeys[0]).toBeTruthy()
 expect(idempotencyKeys[1]).toBe(idempotencyKeys[0])
 await page.unroute(messagePath)
 await page.getByRole('button',{name:'End local session'}).click()
})

test('prevents duplicate ticket creation while the first submission is pending',async({page})=>{
 page.setDefaultTimeout(5000)
 const ticketsPath=/\/api\/business\/[^/]+\/support\/tickets$/
 let createRequests=0
 let releaseCreate
 const createGate=new Promise(resolve=>{releaseCreate=resolve})
 await page.route(ticketsPath,async route=>{
  if(route.request().method()==='POST') {
   createRequests++
   await createGate
  }
  await route.continue()
 })

 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic duplicate submission guard')
 await page.getByRole('combobox',{name:'Category'}).selectOption('help')
 await page.getByRole('textbox',{name:'Description',exact:true}).fill('Synthetic duplicate request coverage.')
 const submit=page.getByRole('button',{name:'Submit ticket',exact:true})
 const firstCreate=page.waitForRequest(request=>request.url().match(ticketsPath) && request.method()==='POST')
 await submit.click()
 await firstCreate
 await expect(submit).toBeDisabled()
 await submit.evaluate(button=>{button.click();button.click()})
 expect(createRequests).toBe(1)
 releaseCreate()
 await expect(page.getByRole('heading',{name:'Synthetic duplicate submission guard',exact:true})).toBeVisible({timeout:45000})
 expect(createRequests).toBe(1)
 await page.unroute(ticketsPath)
 await page.getByRole('button',{name:'End local session'}).click()
})

test('preserves and safely retries operator assignment after a transient failure',async({page,browser})=>{
 page.setDefaultTimeout(5000)
 const assignmentPath=/\/api\/operator\/support\/business\/[^/]+\/tickets\/[^/]+\/assignments$/
 const attempts=[]

 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic assignment retry ticket')
 await page.getByRole('combobox',{name:'Category'}).selectOption('access')
 await page.getByRole('textbox',{name:'Description',exact:true}).fill('Synthetic operator assignment retry coverage.')
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Synthetic assignment retry ticket',exact:true})).toBeVisible({timeout:45000})

 await page.getByRole('button',{name:'End local session'}).click()
 const op=await browser.newPage()
 await op.route(assignmentPath,async route=>{
  const request=route.request()
  if(request.method()!=='POST') return route.continue()
  attempts.push({key:request.headers()['idempotency-key'],payload:request.postDataJSON()})
  if(attempts.length===1) return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({detail:'synthetic temporary failure'})})
  await route.continue()
 })
 await connect(op,'operator',lead)
 const ticketRow=op.getByRole('button',{name:/Synthetic assignment retry ticket/})
 await expect(ticketRow).toBeVisible({timeout:45000})
 await ticketRow.click()
 const assignee=op.getByLabel('Assign operator UUID (lead only)',{exact:true})
 await assignee.fill(agent)
 await op.getByRole('button',{name:'Assign ticket',exact:true}).click()
 await expect(op.getByRole('alert')).toHaveText('Support request rejected (503).')
 await expect(assignee).toHaveValue(agent)

 await op.getByRole('button',{name:'Assign ticket',exact:true}).click()
 await expect(assignee).toHaveValue(agent)
 expect(attempts).toHaveLength(2)
 expect(attempts[0].key).toBeTruthy()
 expect(attempts[1].key).toBe(attempts[0].key)
 expect(attempts.map(attempt=>attempt.payload.operator_id)).toEqual([agent,agent])
 await op.unroute(assignmentPath)
 await op.getByRole('button',{name:'End local session'}).click()
})

test('preserves and safely retries a private operator note after a transient failure',async({page,browser})=>{
 page.setDefaultTimeout(5000)
 const notePath=/\/api\/operator\/support\/business\/[^/]+\/tickets\/[^/]+\/notes$/
 const attempts=[]

 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic private note retry ticket')
 await page.getByRole('combobox',{name:'Category'}).selectOption('bug')
 await page.getByRole('textbox',{name:'Description',exact:true}).fill('Synthetic private note retry coverage.')
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Synthetic private note retry ticket',exact:true})).toBeVisible({timeout:45000})

 const op=await browser.newPage()
 await op.route(notePath,async route=>{
  const request=route.request()
  if(request.method()!=='POST') return route.continue()
  attempts.push({key:request.headers()['idempotency-key'],payload:request.postDataJSON()})
  if(attempts.length===1) return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({detail:'synthetic temporary failure'})})
  await route.continue()
 })
 await connect(op,'operator',lead)
 const ticketRow=op.getByRole('button',{name:/Synthetic private note retry ticket/})
 await expect(ticketRow).toBeVisible({timeout:45000})
 await ticketRow.click()
 const note=op.getByRole('textbox',{name:'Private operator note',exact:true})
 await note.fill('PRIVATE SYNTHETIC NOTE RETAINED ON RETRY')
 await op.getByRole('button',{name:'Save private note',exact:true}).click()
 await expect(op.getByRole('alert')).toHaveText('Support request rejected (503).')
 await expect(note).toHaveValue('PRIVATE SYNTHETIC NOTE RETAINED ON RETRY')

 await op.getByRole('button',{name:'Save private note',exact:true}).click()
 await expect(op.getByText('PRIVATE SYNTHETIC NOTE RETAINED ON RETRY',{exact:true})).toHaveCount(1)
 await expect(note).toHaveValue('')
 expect(attempts).toHaveLength(2)
 expect(attempts[0].key).toBeTruthy()
 expect(attempts[1].key).toBe(attempts[0].key)
 expect(attempts.map(attempt=>attempt.payload.body)).toEqual(['PRIVATE SYNTHETIC NOTE RETAINED ON RETRY','PRIVATE SYNTHETIC NOTE RETAINED ON RETRY'])

 const operatorAudit=op.locator('details').filter({has:op.getByText('Support audit history',{exact:true})})
 await operatorAudit.locator('summary').click()
 await expect(operatorAudit).toContainText('noted · internal')
 await expect(operatorAudit).not.toContainText('PRIVATE SYNTHETIC NOTE RETAINED ON RETRY')

 await page.getByRole('button',{name:'Refresh ticket',exact:true}).click()
 await idle(page)
 await expect(page.getByText('PRIVATE SYNTHETIC NOTE RETAINED ON RETRY',{exact:true})).toHaveCount(0)
 const requesterAudit=page.locator('details').filter({has:page.getByText('Support audit history',{exact:true})})
 await requesterAudit.locator('summary').click()
 await expect(requesterAudit).not.toContainText('noted')
 await expect(requesterAudit).not.toContainText('PRIVATE SYNTHETIC NOTE RETAINED ON RETRY')
 await op.unroute(notePath)
 await op.getByRole('button',{name:'End local session'}).click()
 await page.getByRole('button',{name:'End local session'}).click()
})

test('blocks incomplete ticket submission and keeps the form draft',async({page})=>{
 page.setDefaultTimeout(5000)
 const ticketsPath=/\/api\/business\/[^/]+\/support\/tickets$/
 let createRequests=0
 await page.route(ticketsPath,async route=>{
  if(route.request().method()==='POST') createRequests++
  await route.continue()
 })

 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic incomplete ticket')
 await page.getByRole('combobox',{name:'Category'}).selectOption('bug')
 const description=page.getByRole('textbox',{name:'Description',exact:true})
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()

 await expect(page.getByLabel('Subject',{exact:true})).toHaveValue('Synthetic incomplete ticket')
 await expect(description).toHaveValue('')
 expect(await description.evaluate(element=>element.validity.valueMissing)).toBeTruthy()
 expect(await description.evaluate(element=>document.activeElement===element)).toBeTruthy()
 expect(createRequests).toBe(0)
 await expect(page.getByRole('alert')).toHaveCount(0)
 await page.unroute(ticketsPath)
 await page.getByRole('button',{name:'End local session'}).click()
})

test('synthetic tenant/operator workflow and private tenant isolation',async({page,browser},info)=>{
 test.setTimeout(120000)
 page.setDefaultTimeout(5000)
 const errors=[]; page.on('pageerror',e=>errors.push(e.message))
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await expect(page.getByRole('heading',{name:'Knowledge base'})).toBeVisible()
 await expect(page.getByRole('heading',{name:'Getting started with support'})).toBeVisible()
 await expect(page.getByRole('heading',{name:'Support announcements'})).toBeVisible()
 await expect(page.getByText('Synthetic draft notice',{exact:true})).toHaveCount(0)
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic browser ticket')
 await page.getByRole('combobox',{name:'Category'}).selectOption('bug')
 await page.getByLabel('Description',{exact:true}).fill('Synthetic browser reproduction')
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Synthetic browser ticket',exact:true})).toBeVisible({timeout:45000})
 await idle(page)
 const op=await browser.newPage()
 await connect(op,'operator',lead)
 await expect(op.getByLabel('Announcement title')).toBeVisible()
 await op.getByLabel('Announcement title').fill('Synthetic browser announcement')
 await op.getByLabel('Announcement message').fill('Visible after lead publication only.')
 await op.getByRole('button',{name:'Save announcement draft'}).click(); await idle(op)
 const announcement=op.locator('article.support-content-item').filter({hasText:'Synthetic browser announcement'})
 await expect(announcement).toBeVisible()
 await announcement.getByRole('button',{name:'Publish announcement'}).click(); await idle(op)
 await expect(announcement).toContainText('(published)')
 await expect(op.getByRole('button',{name:/Synthetic browser ticket/})).toBeVisible({timeout:45000})
 await op.getByRole('button',{name:/Synthetic browser ticket/}).click(); await idle(op)
 await op.getByLabel('Assign operator UUID (lead only)').fill(agent)
 await op.getByRole('button',{name:'Assign ticket',exact:true}).click(); await idle(op)
 await op.getByLabel('Private operator note',{exact:true}).fill('PRIVATE BROWSER NOTE')
 await op.getByRole('button',{name:'Save private note',exact:true}).click(); await idle(op)
 await expect(op.getByText('PRIVATE BROWSER NOTE',{exact:true})).toBeVisible()
 for(const status of ['triaged','in_progress','waiting_customer']) {
  await op.getByLabel('Next status').selectOption(status)
  await op.getByLabel('Customer-visible reason',{exact:true}).fill(`Synthetic ${status} reason`)
  await op.getByRole('button',{name:'Update status',exact:true}).click(); await idle(op)
 }
 await page.getByRole('button',{name:'Refresh ticket',exact:true}).click(); await idle(page)
 await expect(page.getByText('PRIVATE BROWSER NOTE',{exact:true})).toHaveCount(0)
 await page.getByLabel('Customer-visible reply',{exact:true}).fill('Synthetic customer reply')
 await page.getByRole('button',{name:'Send customer-visible reply',exact:true}).click(); await idle(page)
 await expect(page.getByText('Synthetic customer reply',{exact:true})).toBeVisible()
 await op.getByRole('button',{name:'Refresh ticket',exact:true}).click(); await idle(op)
 await op.getByLabel('Next status').selectOption('resolved')
 await op.getByLabel('Customer-visible reason',{exact:true}).fill('Synthetic fix verified')
 await op.getByRole('button',{name:'Update status',exact:true}).click(); await idle(op)
 await page.getByRole('button',{name:'End local session'}).click()
 await expect(page.getByText('Synthetic customer reply',{exact:true})).toHaveCount(0)
 await connect(page,'tenant',owner)
 await expect(page.getByText('Synthetic browser announcement',{exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:/Synthetic browser ticket/})).toBeVisible({timeout:45000})
 await page.getByRole('button',{name:/Synthetic browser ticket/}).click(); await idle(page)
 await expect(page.getByText('PRIVATE BROWSER NOTE',{exact:true})).toHaveCount(0)
 await page.getByLabel('Next status').selectOption('closed')
 await page.getByLabel('Customer-visible reason',{exact:true}).fill('Synthetic Owner acceptance')
 await page.getByRole('button',{name:'Update status',exact:true}).click(); await idle(page)
 await page.screenshot({path:info.outputPath('tenant-desktop.png'),fullPage:true})
 await page.setViewportSize({width:390,height:844})
 await page.screenshot({path:info.outputPath('tenant-mobile.png'),fullPage:true})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy()
 await page.getByRole('button',{name:'End local session'}).click()
 await connect(page,'tenant',other,B)
 await expect(page.getByText('No visible tickets.',{exact:true})).toBeVisible({timeout:45000})
 await expect(page.getByRole('button',{name:/Synthetic browser ticket/})).toHaveCount(0)
 expect(errors).toEqual([])
 await op.close()
})

test('requester and tenant Owner share ticket history while another tenant is denied',async({page})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic shared tenant history')
 await page.getByRole('combobox',{name:'Category'}).selectOption('access')
 await page.getByLabel('Description',{exact:true}).fill('Synthetic requester-owned ticket history.')
 const createdResponse=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().includes(`/api/business/${A}/support/tickets`))
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 const created=await (await createdResponse).json()
 await expect(page.getByRole('heading',{name:'Synthetic shared tenant history',exact:true})).toBeVisible({timeout:45000})
 await expect(page.getByText('Synthetic requester-owned ticket history.',{exact:true})).toBeVisible()

 await page.getByRole('button',{name:'End local session'}).click()
 await connect(page,'tenant',owner,A)
 await expect(page.getByRole('button',{name:/Synthetic shared tenant history/})).toBeVisible({timeout:45000})
 await page.getByRole('button',{name:/Synthetic shared tenant history/}).click()
 await idle(page)
 await expect(page.getByText('Synthetic requester-owned ticket history.',{exact:true})).toBeVisible()

 const crossTenant=await page.request.get(`http://127.0.0.1:8013/api/business/${B}/support/tickets/${created.id}`,{
  headers:{Authorization:`Bearer ${token('tenant',other)}`},
 })
 expect(crossTenant.status()).toBe(404)
 await page.getByRole('button',{name:'End local session'}).click()
 await connect(page,'tenant',other,B)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await expect(page.getByText('No visible tickets.',{exact:true})).toBeVisible()
 await expect(page.getByRole('button',{name:/Synthetic shared tenant history/})).toHaveCount(0)
 await page.getByRole('button',{name:'End local session'}).click()
})

test('keeps the selected ticket visible after a failed detail refresh and recovers on retry',async({page})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic detail refresh recovery')
 await page.getByRole('combobox',{name:'Category'}).selectOption('help')
 await page.getByLabel('Description',{exact:true}).fill('Last successfully loaded ticket detail stays visible.')
 const createdResponse=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().includes(`/api/business/${A}/support/tickets`))
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 const created=await (await createdResponse).json()
 await expect(page.getByText('Last successfully loaded ticket detail stays visible.',{exact:true})).toBeVisible({timeout:45000})

 let failNextDetail=true
 await page.route(`**/api/business/${A}/support/tickets/${created.id}`,async route=>{
  if(route.request().method()==='GET'&&failNextDetail){failNextDetail=false;return route.abort()}
  await route.continue()
 })
 await page.getByRole('button',{name:'Refresh ticket',exact:true}).click()
 await expect(page.getByRole('alert')).toHaveText(/fetch/i)
 await expect(page.getByRole('status')).toHaveText('Update failed. Review the alert above.')
 await expect(page.getByRole('heading',{name:'Synthetic detail refresh recovery',exact:true})).toBeVisible()
 await expect(page.getByText('Last successfully loaded ticket detail stays visible.',{exact:true})).toBeVisible()

 await page.getByRole('button',{name:'Refresh ticket',exact:true}).click()
 await expect(page.getByRole('status')).toHaveText('Support updated.')
 await expect(page.getByText('Last successfully loaded ticket detail stays visible.',{exact:true})).toBeVisible()
 await page.getByRole('button',{name:'End local session'}).click()
})

test('clears the prior tenant ticket detail before another tenant connects',async({page})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',staff,A)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic tenant switch privacy')
 await page.getByRole('combobox',{name:'Category'}).selectOption('access')
 await page.getByLabel('Description',{exact:true}).fill('Tenant A detail must clear when its session ends.')
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Synthetic tenant switch privacy',exact:true})).toBeVisible({timeout:45000})
 await expect(page.getByText('Tenant A detail must clear when its session ends.',{exact:true})).toBeVisible()

 await page.getByRole('button',{name:'End local session'}).click()
 await expect(page.getByRole('heading',{name:'Synthetic tenant switch privacy',exact:true})).toHaveCount(0)
 await expect(page.getByText('Tenant A detail must clear when its session ends.',{exact:true})).toHaveCount(0)
 await connect(page,'tenant',other,B)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await expect(page.getByText('No visible tickets.',{exact:true})).toBeVisible()
 await expect(page.getByRole('heading',{name:'Synthetic tenant switch privacy',exact:true})).toHaveCount(0)
 await expect(page.getByText('Tenant A detail must clear when its session ends.',{exact:true})).toHaveCount(0)
 await page.getByRole('button',{name:'End local session'}).click()
})

test('shows operator customer-visible replies to the requester without private notes',async({page,browser})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic operator reply visibility')
 await page.getByRole('combobox',{name:'Category'}).selectOption('help')
 await page.getByLabel('Description',{exact:true}).fill('Synthetic operator response workflow ticket.')
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Synthetic operator reply visibility',exact:true})).toBeVisible({timeout:45000})

 const op=await browser.newPage()
 await connect(op,'operator',lead)
 const ticketRow=op.getByRole('button',{name:/Synthetic operator reply visibility/})
 await expect(ticketRow).toBeVisible({timeout:45000})
 await ticketRow.click()
 await op.getByLabel('Private operator note',{exact:true}).fill('PRIVATE OPERATOR CONTEXT ONLY')
 await op.getByRole('button',{name:'Save private note',exact:true}).click()
 await idle(op)
 await expect(op.getByText('PRIVATE OPERATOR CONTEXT ONLY',{exact:true})).toBeVisible()
 await op.getByLabel('Customer-visible reply',{exact:true}).fill('Synthetic public operator response')
 await op.getByRole('button',{name:'Send customer-visible reply',exact:true}).click()
 await idle(op)
 await expect(op.getByText('Synthetic public operator response',{exact:true})).toBeVisible()

 await page.getByRole('button',{name:'Refresh ticket',exact:true}).click()
 await expect(page.getByRole('status')).toHaveText('Support updated.')
 await expect(page.getByText('Synthetic public operator response',{exact:true})).toBeVisible()
 await expect(page.getByText('PRIVATE OPERATOR CONTEXT ONLY',{exact:true})).toHaveCount(0)
 await page.getByRole('button',{name:'End local session'}).click()
 await op.getByRole('button',{name:'End local session'}).click()
 await op.close()
})

test('shows operator status changes and customer-facing reasons to the requester',async({page,browser})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic operator lifecycle visibility')
 await page.getByRole('combobox',{name:'Category'}).selectOption('bug')
 await page.getByLabel('Description',{exact:true}).fill('Synthetic status visibility workflow ticket.')
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 await expect(page.getByRole('heading',{name:'Synthetic operator lifecycle visibility',exact:true})).toBeVisible({timeout:45000})

 const op=await browser.newPage()
 await connect(op,'operator',lead)
 const ticketRow=op.getByRole('button',{name:/Synthetic operator lifecycle visibility/})
 await expect(ticketRow).toBeVisible({timeout:45000})
 await ticketRow.click()
 await op.getByLabel('Private operator note',{exact:true}).fill('PRIVATE LIFECYCLE CONTEXT')
 await op.getByRole('button',{name:'Save private note',exact:true}).click()
 await idle(op)
 await op.getByLabel('Next status').selectOption('triaged')
 await op.getByLabel('Customer-visible reason',{exact:true}).fill('Synthetic triage update for requester.')
 await op.getByRole('button',{name:'Update status',exact:true}).click()
 await idle(op)
 await expect(op.getByText('Synthetic triage update for requester.',{exact:true})).toBeVisible()

 await page.getByRole('button',{name:'Refresh ticket',exact:true}).click()
 await expect(page.getByRole('status')).toHaveText('Support updated.')
 await expect(page.getByText('triaged · bug · p3',{exact:true})).toBeVisible()
 await expect(page.getByText('Synthetic triage update for requester.',{exact:true})).toBeVisible()
 await expect(page.getByText('PRIVATE LIFECYCLE CONTEXT',{exact:true})).toHaveCount(0)
 await page.getByRole('button',{name:'End local session'}).click()
 await op.getByRole('button',{name:'End local session'}).click()
 await op.close()
})

test('limits the operator queue and ticket detail to the assigned active operator',async({page,browser})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic assigned-operator access')
 await page.getByRole('combobox',{name:'Category'}).selectOption('access')
 await page.getByLabel('Description',{exact:true}).fill('Synthetic assigned-only operator visibility ticket.')
 const createdResponse=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().includes(`/api/business/${A}/support/tickets`))
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 const created=await (await createdResponse).json()
 await expect(page.getByRole('heading',{name:'Synthetic assigned-operator access',exact:true})).toBeVisible({timeout:45000})

 const op=await browser.newPage()
 await connect(op,'operator',lead)
 const leadRow=op.getByRole('button',{name:/Synthetic assigned-operator access/})
 await expect(leadRow).toBeVisible({timeout:45000})
 await leadRow.click()
 await op.getByLabel('Assign operator UUID (lead only)',{exact:true}).fill(agent)
 await op.getByRole('button',{name:'Assign ticket',exact:true}).click()
 await idle(op)
 await expect(op.getByRole('heading',{name:'Synthetic assigned-operator access',exact:true})).toBeVisible()
 await op.getByRole('button',{name:'End local session'}).click()

 await connect(op,'operator',agent)
 const assignedRow=op.getByRole('button',{name:/Synthetic assigned-operator access/})
 await expect(assignedRow).toBeVisible({timeout:45000})
 await assignedRow.click()
 await idle(op)
 await expect(op.getByRole('heading',{name:'Synthetic assigned-operator access',exact:true})).toBeVisible()
 await op.getByRole('button',{name:'End local session'}).click()

 await connect(op,'operator',agent2)
 await expect(op.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await expect(op.getByText('No visible tickets.',{exact:true})).toBeVisible()
 await expect(op.getByRole('button',{name:/Synthetic assigned-operator access/})).toHaveCount(0)
 const denied=await op.request.get(`http://127.0.0.1:8013/api/operator/support/business/${A}/tickets/${created.id}`,{
  headers:{Authorization:`Bearer ${token('operator',agent2)}`},
 })
 expect(denied.status()).toBe(404)
 await page.getByRole('button',{name:'End local session'}).click()
 await op.getByRole('button',{name:'End local session'}).click()
 await op.close()
})

test('denies reassignment by an assigned regular operator and preserves the assignee',async({page,browser})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic reassignment denial')
 await page.getByRole('combobox',{name:'Category'}).selectOption('access')
 await page.getByLabel('Description',{exact:true}).fill('An assigned regular operator cannot reassign this ticket.')
 const createdResponse=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().includes(`/api/business/${A}/support/tickets`))
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 const created=await (await createdResponse).json()
 await expect(page.getByRole('heading',{name:'Synthetic reassignment denial',exact:true})).toBeVisible({timeout:45000})

 const op=await browser.newPage()
 await connect(op,'operator',lead)
 const leadRow=op.getByRole('button',{name:/Synthetic reassignment denial/})
 await expect(leadRow).toBeVisible({timeout:45000})
 await leadRow.click()
 await op.getByLabel('Assign operator UUID (lead only)',{exact:true}).fill(agent)
 await op.getByRole('button',{name:'Assign ticket',exact:true}).click()
 await idle(op)
 await expect(op.getByRole('heading',{name:'Synthetic reassignment denial',exact:true})).toBeVisible()
 await op.getByRole('button',{name:'End local session'}).click()

 await connect(op,'operator',agent)
 await expect(op.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 const detailUrl=`http://127.0.0.1:8013/api/operator/support/business/${A}/tickets/${created.id}`
 const authorization=`Bearer ${token('operator',agent)}`
 const currentResponse=await op.request.get(detailUrl,{headers:{Authorization:authorization}})
 expect(currentResponse.status()).toBe(200)
 const current=await currentResponse.json()
 expect(current.assigned_id).toBe(agent)

 const denied=await op.request.post(`${detailUrl}/assignments`,{
  data:{operator_id:agent2,version:current.version},
  headers:{Authorization:authorization,'Idempotency-Key':'synthetic-agent-reassignment-denial'},
 })
 expect(denied.status()).toBe(403)

 const afterResponse=await op.request.get(detailUrl,{headers:{Authorization:authorization}})
 expect(afterResponse.status()).toBe(200)
 const after=await afterResponse.json()
 expect(after.assigned_id).toBe(agent)
 expect(after.version).toBe(current.version)
 await page.getByRole('button',{name:'End local session'}).click()
 await op.getByRole('button',{name:'End local session'}).click()
 await op.close()
})

test('denies an unassigned operator reassignment access without changing the assignee',async({page,browser})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic unassigned reassignment denial')
 await page.getByRole('combobox',{name:'Category'}).selectOption('access')
 await page.getByLabel('Description',{exact:true}).fill('An unassigned operator cannot change this ticket assignment.')
 const createdResponse=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().includes(`/api/business/${A}/support/tickets`))
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 const created=await (await createdResponse).json()
 await expect(page.getByRole('heading',{name:'Synthetic unassigned reassignment denial',exact:true})).toBeVisible({timeout:45000})

 const op=await browser.newPage()
 await connect(op,'operator',lead)
 const leadRow=op.getByRole('button',{name:/Synthetic unassigned reassignment denial/})
 await expect(leadRow).toBeVisible({timeout:45000})
 await leadRow.click()
 await op.getByLabel('Assign operator UUID (lead only)',{exact:true}).fill(agent)
 await op.getByRole('button',{name:'Assign ticket',exact:true}).click()
 await idle(op)
 const detailUrl=`http://127.0.0.1:8013/api/operator/support/business/${A}/tickets/${created.id}`
 const leadAuth=`Bearer ${token('operator',lead)}`
 const beforeResponse=await op.request.get(detailUrl,{headers:{Authorization:leadAuth}})
 expect(beforeResponse.status()).toBe(200)
 const before=await beforeResponse.json()
 expect(before.assigned_id).toBe(agent)
 await op.getByRole('button',{name:'End local session'}).click()

 await connect(op,'operator',agent2)
 await expect(op.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 const denied=await op.request.post(`${detailUrl}/assignments`,{
  data:{operator_id:agent2,version:before.version},
  headers:{Authorization:`Bearer ${token('operator',agent2)}`,'Idempotency-Key':'synthetic-unassigned-agent-assignment-denial'},
 })
 expect(denied.status()).toBe(404)
 await op.getByRole('button',{name:'End local session'}).click()

 await connect(op,'operator',lead)
 await expect(op.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 const afterResponse=await op.request.get(detailUrl,{headers:{Authorization:leadAuth}})
 expect(afterResponse.status()).toBe(200)
 const after=await afterResponse.json()
 expect(after.assigned_id).toBe(agent)
 expect(after.version).toBe(before.version)
 await page.getByRole('button',{name:'End local session'}).click()
 await op.getByRole('button',{name:'End local session'}).click()
 await op.close()
})

test('shows assignment audit metadata to operators but hides it from tenant history',async({page,browser})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic assignment audit privacy')
 await page.getByRole('combobox',{name:'Category'}).selectOption('access')
 await page.getByLabel('Description',{exact:true}).fill('Assignment audit metadata stays operator-only.')
 const createdResponse=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().includes(`/api/business/${A}/support/tickets`))
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 const created=await (await createdResponse).json()
 await expect(page.getByRole('heading',{name:'Synthetic assignment audit privacy',exact:true})).toBeVisible({timeout:45000})

 const op=await browser.newPage()
 await connect(op,'operator',lead)
 const ticketRow=op.getByRole('button',{name:/Synthetic assignment audit privacy/})
 await expect(ticketRow).toBeVisible({timeout:45000})
 await ticketRow.click()
 await op.getByLabel('Assign operator UUID (lead only)',{exact:true}).fill(agent)
 await op.getByRole('button',{name:'Assign ticket',exact:true}).click()
 await idle(op)

 const detailUrl=`http://127.0.0.1:8013/api/operator/support/business/${A}/tickets/${created.id}`
 const operatorDetail=await (await op.request.get(detailUrl,{headers:{Authorization:`Bearer ${token('operator',lead)}`}})).json()
 const assignmentEvents=operatorDetail.events.filter(event=>event.action==='assigned')
 expect(assignmentEvents).toHaveLength(1)
 expect(assignmentEvents[0]).toMatchObject({actor_id:lead,actor_kind:'operator',visibility:'internal',details:{assigned_id:agent}})

 const tenantResponse=await page.request.get(`http://127.0.0.1:8013/api/business/${A}/support/tickets/${created.id}`,{
  headers:{Authorization:`Bearer ${token('tenant',staff)}`},
 })
 expect(tenantResponse.status()).toBe(200)
 const tenantDetail=await tenantResponse.json()
 expect(tenantDetail).not.toHaveProperty('assigned_id')
 expect(tenantDetail.events.some(event=>event.action==='assigned')).toBe(false)
 expect(JSON.stringify(tenantDetail)).not.toContain(agent)

 await page.getByRole('button',{name:'Refresh ticket',exact:true}).click()
 await expect(page.getByRole('status')).toHaveText('Support updated.')
 await expect(page.getByRole('heading',{name:'Synthetic assignment audit privacy',exact:true})).toBeVisible()
 await expect(page.getByText(agent,{exact:true})).toHaveCount(0)
 await expect(page.getByText('assigned · internal',{exact:true})).toHaveCount(0)
 await page.getByRole('button',{name:'End local session'}).click()
 await op.getByRole('button',{name:'End local session'}).click()
 await op.close()
})

test('retries lead assignment idempotently without duplicating audit events',async({page})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic idempotent assignment audit')
 await page.getByRole('combobox',{name:'Category'}).selectOption('access')
 await page.getByLabel('Description',{exact:true}).fill('A retried assignment creates one audit event.')
 const createdResponse=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().includes(`/api/business/${A}/support/tickets`))
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 const created=await (await createdResponse).json()
 await expect(page.getByRole('heading',{name:'Synthetic idempotent assignment audit',exact:true})).toBeVisible({timeout:45000})

 const endpoint=`http://127.0.0.1:8013/api/operator/support/business/${A}/tickets/${created.id}`
 const authorization=`Bearer ${token('operator',lead)}`
 const beforeResponse=await page.request.get(endpoint,{headers:{Authorization:authorization}})
 expect(beforeResponse.status()).toBe(200)
 const before=await beforeResponse.json()
 const payload={operator_id:agent,version:before.version}
 const request={data:payload,headers:{Authorization:authorization,'Idempotency-Key':'synthetic-idempotent-lead-assignment'}}

 const first=await page.request.post(`${endpoint}/assignments`,request)
 expect(first.status()).toBe(200)
 const firstTicket=await first.json()
 expect(firstTicket.assigned_id).toBe(agent)
 expect(firstTicket.events.filter(event=>event.action==='assigned')).toHaveLength(1)

 const retry=await page.request.post(`${endpoint}/assignments`,request)
 expect(retry.status()).toBe(200)
 const retriedTicket=await retry.json()
 expect(retriedTicket.assigned_id).toBe(agent)
 expect(retriedTicket.version).toBe(firstTicket.version)
 expect(retriedTicket.events.filter(event=>event.action==='assigned')).toHaveLength(1)

 const payloadConflict=await page.request.post(`${endpoint}/assignments`,{
  data:{operator_id:agent2,version:before.version},
  headers:{Authorization:authorization,'Idempotency-Key':'synthetic-idempotent-lead-assignment'},
 })
 expect(payloadConflict.status()).toBe(409)
 const finalResponse=await page.request.get(endpoint,{headers:{Authorization:authorization}})
 expect(finalResponse.status()).toBe(200)
 const finalTicket=await finalResponse.json()
 expect(finalTicket.assigned_id).toBe(agent)
 expect(finalTicket.version).toBe(firstTicket.version)
 expect(finalTicket.events.filter(event=>event.action==='assigned')).toHaveLength(1)
 await page.getByRole('button',{name:'End local session'}).click()
})

test('rejects tenant-audience credentials on operator assignment mutations',async({page})=>{
 page.setDefaultTimeout(5000)
 await connect(page,'tenant',staff)
 await expect(page.getByRole('status')).toHaveText('Support loaded.',{timeout:45000})
 await page.getByLabel('Subject',{exact:true}).fill('Synthetic tenant-audience assignment denial')
 await page.getByRole('combobox',{name:'Category'}).selectOption('access')
 await page.getByLabel('Description',{exact:true}).fill('A tenant identity cannot use operator assignment endpoints.')
 const createdResponse=page.waitForResponse(response=>response.request().method()==='POST'&&response.url().includes(`/api/business/${A}/support/tickets`))
 await page.getByRole('button',{name:'Submit ticket',exact:true}).click()
 const created=await (await createdResponse).json()
 await expect(page.getByRole('heading',{name:'Synthetic tenant-audience assignment denial',exact:true})).toBeVisible({timeout:45000})

 const endpoint=`http://127.0.0.1:8013/api/operator/support/business/${A}/tickets/${created.id}`
 const operatorAuth=`Bearer ${token('operator',lead)}`
 const beforeResponse=await page.request.get(endpoint,{headers:{Authorization:operatorAuth}})
 expect(beforeResponse.status()).toBe(200)
 const before=await beforeResponse.json()
 const assignment=await page.request.post(`${endpoint}/assignments`,{
  data:{operator_id:agent,version:before.version},
  headers:{Authorization:operatorAuth,'Idempotency-Key':'synthetic-lead-assignment-before-audience-denial'},
 })
 expect(assignment.status()).toBe(200)
 const assigned=await assignment.json()
 expect(assigned.assigned_id).toBe(agent)

 const denied=await page.request.post(`${endpoint}/assignments`,{
  data:{operator_id:agent2,version:assigned.version},
  headers:{Authorization:`Bearer ${token('tenant',staff)}`,'Idempotency-Key':'synthetic-tenant-audience-assignment-denial'},
 })
 expect(denied.status()).toBe(401)

 const afterResponse=await page.request.get(endpoint,{headers:{Authorization:operatorAuth}})
 expect(afterResponse.status()).toBe(200)
 const after=await afterResponse.json()
 expect(after.assigned_id).toBe(agent)
 expect(after.version).toBe(assigned.version)
 expect(after.events.filter(event=>event.action==='assigned')).toHaveLength(1)
 await page.getByRole('button',{name:'End local session'}).click()
})
