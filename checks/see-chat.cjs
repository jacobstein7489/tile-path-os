/* pictures of the job's chat, the person's chat, the Inbox and the WhatsApp settings */
const { start, open, seedQb, openWin, shot, st } = require('./lib.cjs')
const data = require('./chatdata.cjs')
;(async () => {
  const b = await start(), want = (process.env.PICS || 'job,win,media,menu,inbox,person,set').split(',')
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: size === 'desk' ? 1 : 1.5 }); await seedQb(p); await data(p, { forms: process.env.FORMS })
    if (want.includes('job')) { await openWin(p, { t: 'chat', jobId: 'harbor' }); await p.waitForTimeout(500); await shot(p, `ch-${size}-job`)
      await p.click('[data-chat-to-tab]:visible'); await p.waitForTimeout(150); await p.fill('[data-chat-text]:visible', 'Sam, it’s the west wall in the powder room, the one across from the door.'); await p.waitForTimeout(150); await shot(p, `ch-${size}-job-type`)
      await p.click('[data-chat-send]:visible'); await p.waitForTimeout(500); await shot(p, `ch-${size}-job-sent`); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250) }
    if (want.includes('win')) { await openWin(p, { t: 'job', id: 'harbor' }); await p.waitForTimeout(500); await p.click('[data-project-messages]:visible'); await p.waitForTimeout(700); await shot(p, `ch-${size}-win`); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250) }
    if (want.includes('inbox')) { await st(p, (s) => s.go({ page: 'inbox' })); await p.waitForTimeout(700); await shot(p, `ch-${size}-inbox`) }
    if (want.includes('person')) { await st(p, (s) => s.go({ page: 'inbox' })); await p.waitForTimeout(400); await p.click('[data-wa-chat]:visible'); await p.waitForTimeout(700); await shot(p, `ch-${size}-person`); if (size === 'phone') { await p.goBack().catch(() => 0); await p.waitForTimeout(300) } }
    if (want.includes('media')) { await st(p, (s) => { s.closeAll() }); await openWin(p, { t: 'chat', jobId: 'harbor' }); await p.click('[data-msg-media]:visible'); await p.waitForTimeout(700); await shot(p, `ch-${size}-media`); await st(p, (s) => s.closeAll()); await p.waitForTimeout(250) }
    if (want.includes('menu')) { await openWin(p, { t: 'chat', jobId: 'harbor' }); const c = p.locator('[data-chat-line=cm1] [data-chat-bubble]'); if (size === 'desk') { await c.hover(); await p.click('[data-chat-line=cm1] [data-chat-menu]') } else await c.dispatchEvent('contextmenu'); await p.waitForTimeout(300); await shot(p, `ch-${size}-menu`); await p.keyboard.press('Escape'); await st(p, (s) => s.closeAll()); await p.waitForTimeout(250) }
    if (want.includes('set')) { await p.evaluate(() => { const R = window.__REAL; R.qb = undefined; R.cloud = true; R.admin = true; R.waSetup = async () => ({ ok: true, url: 'https://example.com/x', key: true, signed: true }) }); await st(p, (s) => { s.closeAll(); s.go({ page: 'settings' }) }); await p.waitForTimeout(700); await p.locator('button:has-text("Connections"):visible').first().click(); await p.waitForTimeout(900); const c = p.locator('[data-wa-card]'); if (await c.count()) { await p.evaluate(() => { const e = document.querySelector('[data-wa-card]'); let x = e.parentElement; while (x && x.scrollHeight <= x.clientHeight + 4) x = x.parentElement; if (x) x.scrollTop += e.getBoundingClientRect().top - (innerWidth < 700 ? 150 : 110) }); await p.waitForTimeout(250) } await shot(p, `ch-${size}-set`) }
    console.log(size, p.errs.slice(0, 5)); await p.context().close() }
  await b.close() })()
