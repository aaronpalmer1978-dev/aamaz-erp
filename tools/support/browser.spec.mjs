import { test, expect } from '@playwright/test'
import { createHmac } from 'node:crypto'

const A='10000000-0000-4000-8000-000000000001', B='10000000-0000-4000-8000-000000000002'
const owner='20000000-0000-4000-8000-000000000001', staff='20000000-0000-4000-8000-000000000002', other='20000000-0000-4000-8000-000000000004'
const lead='30000000-0000-4000-8000-000000000001', agent='30000000-0000-4000-8000-000000000002'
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
 await expect(page.getByRole('status')).toHaveText('Support loaded.')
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
 failLoad=false
 await page.getByRole('button',{name:'Refresh',exact:true}).click()
 await expect(page.getByRole('status')).toHaveText('Support updated.')
 await expect(page.getByText('No visible tickets.',{exact:true})).toBeVisible()
 await page.unroute(ticketsPath)
 await page.getByRole('button',{name:'End local session'}).click()
})

test('synthetic tenant/operator workflow and private tenant isolation',async({page,browser},info)=>{
 test.setTimeout(60000)
 page.setDefaultTimeout(5000)
 const errors=[]; page.on('pageerror',e=>errors.push(e.message))
 await connect(page,'tenant',staff)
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
