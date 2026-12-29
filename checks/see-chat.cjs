/* pictures of the job's chat, the person's chat, the Inbox and the WhatsApp settings */
const { start, open, seedQb, openWin, shot, st } = require('./lib.cjs')
const data = require('./chatdata.cjs')
;(async () => {
  const b = await start(), want = (process.env.PICS || 'job,win,inbox,person,set').split(',')
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: size === 'desk' ? 1 : 1.5 }); await seedQb(p); await data(p, { forms: process.env.FORMS })
    if (want.includes('job')) { await openWin(p, { t: 'chat', jobId: 'harbor' }); await p.waitForTimeout(500); await shot(p, `ch-${size}-job`)
      await p.fill('[data-chat-text]:visible', 'Sam, it’s the west wall in the powder room, the one across from the door.'); await p.waitForTimeout(150); await shot(p, `ch-${size}-job-type`)
      await p.click('[data-chat-send]:visible'); await p.waitForTimeout(500); await shot(p, `ch-${size}-job-sent`); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250) }
    if (want.includes('win')) { await openWin(p, { t: 'project', id: 'harbor', tab: 'chat' }).catch(() => 0); await p.waitForTimeout(600); await shot(p, `ch-${size}-win`); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250) }
    if (want.includes('inbox')) { await st(p, (s) => s.go({ page: 'inbox' })); await p.waitForTimeout(700); await shot(p, `ch-${size}-inbox`) }
    if (want.includes('person')) { await st(p, (s) => s.go({ page: 'inbox' })); await p.waitForTimeout(400); await p.click('[data-wa-chat]:visible'); await p.waitForTimeout(700); await shot(p, `ch-${size}-person`); if (size === 'phone') { await p.goBack().catch(() => 0); await p.waitForTimeout(300) } }
    if (want.includes('set')) { await p.evaluate(() => { const R = window.__REAL; R.cloud = true; R.admin = true; R.waSetup = async () => ({ ok: true, url: 'https://example.com/x', key: true, signed: true }) }); await st(p, (s) => s.go({ page: 'settings' })); await p.waitForTimeout(500); await p.locator('button:text-is("Connections")').first().click(); await p.waitForTimeout(900); const c = p.locator('[data-wa-card]'); if (await c.count()) { await c.scrollIntoViewIfNeeded(); await p.evaluate(() => document.querySelector('[data-wa-card]').scrollIntoView({ block: 'start' })); await p.waitForTimeout(250) } await shot(p, `ch-${size}-set`) }
    console.log(size, p.errs.slice(0, 5)); await p.context().close() }
  await b.close() })()
