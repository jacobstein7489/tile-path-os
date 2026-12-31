/* (Dec 29, 13:07, Jacob: "David said he didn't get a PO, so fix it up, please") a number connected to Tile OS (waSoft: not the way it is, that's
 * hand.cjs) that can't write to him first: it goes from Jacob's own WhatsApp, his chat opens with it written. And the PO says whether David has it */
const { start, open, seedQb, openWin, st, shot, is, done, APP } = require('./lib.cjs')
const { seedDay } = require('./sendday.cjs')
const LINK = 'https://cobblestone.lovable.app/p/'
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: size === 'phone' ? 2 : 1 }); await seedQb(p)
    const gone = []; await p.context().route(/whatsapp\.com|wa\.me/, (r) => { gone.push(r.request().url()); return r.fulfill({ contentType: 'text/html', body: 'his chat' }) })
    /* opens his chat in a tab of its own; he comes back */
    const tap = async (sel) => { const [pg] = await Promise.all([p.context().waitForEvent('page'), p.locator(sel).click()]); await pg.waitForLoadState().catch(() => {}); await pg.close(); await p.waitForTimeout(150); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(350) }
    const said = () => { const u = new URL(gone[gone.length - 1]); return { host: u.host, to: u.searchParams.get('phone') || u.pathname.slice(1), text: u.searchParams.get('text') } }
    await p.evaluate(({ LINK }) => {
      const R = window.__REAL, k = '.abcdefghijklmnopqrstuvwx'
      Object.assign(R, { cloud: true, pagesLive: async () => true, poPage: async (id) => `${LINK}c.${id}${k}`, poLink: async (id) => `${LINK}${id}${k}`, askLink: async (id, crew) => `${LINK}q.${id}.${crew}${k}`, dayLink: async (d) => `https://cobblestone.lovable.app/v/d.${d}${k}`, waSend: async () => { throw new Error('never: he never wrote') }, waSendForm: async (_to, key) => { (window.__forms ||= []).push(key); return { ok: false, why: 'not approved' } }, waForms: async () => ({ ok: true, forms: ['reply', 'check', 'po', 'ask', 'update'].map((key) => ({ key, name: 'x', status: key === 'reply' ? 'approved' : 'none' })) }) })
      window.__store.getState().commit((x) => { x.rules.waSoft = true; x.rules.poCheck = { name: 'David', phone: '(732) 555-0199', picked: true, noMail: true }; x.rules.poWay = { noMail: true }; x.team = [...x.team.filter((m) => m.key !== 'philip'), { key: 'philip', first: 'Philip', role: 'crew', status: 'active', phone: '(732) 555-0142' }]; Object.assign(x.rules.crewRates.philip, { 'q-niche': 100, 'q-saddle': 25 }) }, undefined, { undo: false })
    }, { LINK })
    /* 1. a new PO, to David */
    await openWin(p, { t: 'book', jobId: 'harbor', crew: 'philip', ests: ['e1'] }); await p.click('[data-book-check]:visible'); await p.waitForTimeout(700)
    await p.locator('button:visible:text-is("WhatsApp")').last().click(); await p.waitForTimeout(400)
    is(T('before it goes: from his own WhatsApp, said so'), [await p.locator('[data-wa-mine]:visible').count(), await p.locator('[data-wa-from]:visible').count()], [1, 0]); await shot(p, `own-${size}-1`)
    await p.click('[data-sendpo-go]'); await p.waitForSelector('[data-own-open]', { timeout: 8000 }); await p.waitForTimeout(500); await shot(p, `own-${size}-2`)
    const id = await st(p, (s) => s.ipos.find((y) => y.jobId === 'harbor').id)
    is(T('nothing says it’s sent before it is'), await p.locator('[data-center-pop]').count(), 0)
    is(T('never "please reply" in its place'), await p.evaluate(() => (window.__forms || []).includes('reply')), false)
    is(T('his chat, the message in it, one button'), [await p.locator('[data-own-message] p').first().innerText().then((t) => [/David/.test(t), t.includes(`${LINK}c.${id}`), /Philip/.test(t), /48 Harbor Lane/.test(t)]), await p.locator('[data-own-open]').innerText()], [[true, true, true, true], 'Open WhatsApp'])
    await tap('[data-own-open]')
    const w = said(); is(T('WhatsApp opens on David, with it written'), [w.host, w.to, w.text.includes(`${LINK}c.${id}`)], [size === 'phone' ? 'wa.me' : 'web.whatsapp.com', '17325550199', true])
    is(T('he’s back: the window is gone'), await st(p, (s) => s.modals.map((m) => m.t)), [])
    const own = await st(p, (s, id) => { const y = s.ipos.find((z) => z.id === id); return [y.check.who, !!y.check.mine, y.check.own, y.check.missed, y.check.by, y.log[y.log.length - 1].text] }, id)
    is(T('the PO knows it went from him'), own, ['David', true, null, null, ['WhatsApp'], 'Sent to David on WhatsApp'])
    await openWin(p, { t: 'ipo', id }); is(T('and says so, with nothing to fix'), [/Sent on WhatsApp \d/.test(await p.locator('[data-ipo-win]').evaluate((e) => e.closest('[role=dialog]').innerText)), await p.locator('[data-not-there]').count()], [true, 0]); await shot(p, `own-${size}-3`)
    if (size === 'phone') is(T('the footer’s buttons: one shape'), await p.evaluate(() => new Set([...document.querySelectorAll('[data-modal-footer] button[data-variant]')].map((x) => parseFloat(getComputedStyle(x).borderTopLeftRadius) >= x.offsetHeight / 2)).size), 1)
    /* he opened it */
    await st(p, (s, id) => s.commit((x) => { x.ipos.find((y) => y.id === id).check.seen = new Date().toISOString() }, undefined, { undo: false }), id); await p.waitForTimeout(200)
    is(T('David opened it: the PO says when'), /Opened \d{1,2}:\d\d [AP]M/.test(await p.locator('[data-ipo-win]').evaluate((e) => e.closest('[role=dialog]').innerText)))
    /* 2. one from before today: "please reply" went to him, the PO waits behind it. This is David's */
    await st(p, (s, id) => { s.closeAll(); s.commit((x) => { const y = x.ipos.find((z) => z.id === id), at = new Date(Date.now() - 3 * 3600_000).toISOString(); y.check = { ...y.check, at, by: ['WhatsApp'] }; delete y.check.mine; delete y.check.seen; x.notices.unshift({ id: 'wa.q.old', text: 'x', when: 'Just now', kind: 'field', unread: false, wa: { from: '+17325550199', to: '', type: 'text', at, echo: true, done: true, by: 'ys', waiting: true, body: `Hi David, please approve Philip’s PO: https://cobblestone.lovable.app/p/c.${id}.abcdefghijklmnopqrstuvwx` } }) }, undefined, { undo: false }) }, id)
    await p.evaluate(async (APP) => (await import(`/@fs${APP}/src/tileos/features/waline.tsx`)).takeStates(), APP); await p.waitForTimeout(500)
    is(T('Today: that’s the first thing, with the button'), (await p.locator('[data-next-card]').innerText()).replace(/\s+/g, ' '), 'Next · Problem David doesn’t have Philip’s PO 48 Harbor Lane, $18,320 Send it'); await shot(p, `own-${size}-0`)
    await st(p, (s) => s.go({ page: 'pos' })); await p.waitForTimeout(500); is(T('the list says so too'), await p.locator('[data-po-row]').evaluateAll((l, id) => l.filter((x) => x.innerText.includes('48 Harbor')).map((x) => /Not sent yet/.test(x.innerText)), id), (x) => x.length > 0 && x.every(Boolean)); await shot(p, `own-${size}-0b`); await st(p, (s) => s.go({ page: 'today' })); await p.waitForTimeout(400)
    await p.click('[data-next-po]'); await p.waitForSelector('[data-own-open]'); is(T('its button opens his chat'), (await p.locator('[data-own-message] p').first().innerText()).includes(`${LINK}c.${id}`), true); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(200)
    await openWin(p, { t: 'ipo', id }); is(T('one that waits: it says David doesn’t have it'), (await p.locator('[data-not-there]').innerText()).replace(/\s+/g, ' '), 'David doesn’t have it on WhatsApp yet. Send from my WhatsApp'); await shot(p, `own-${size}-4`)
    await p.click('[data-not-there-go]'); await p.waitForSelector('[data-own-open]'); await p.waitForTimeout(400); await tap('[data-own-open]')
    is(T('sent from there: nothing to fix any more'), [await st(p, (s) => s.modals.map((m) => m.t)), await p.locator('[data-not-there]').count(), said().to], [['ipo'], 0, '17325550199'])
    is(T('More has it too, any time'), await (async () => { await p.click('[data-ipo-more]'); await p.waitForTimeout(250); const n = await p.locator('[data-ipo-mine]').count(); await p.keyboard.press('Escape'); await p.waitForTimeout(200); return n })(), 1)
    /* 3. it failed on the way (WhatsApp said so later) */
    await st(p, (s, id) => { s.closeAll(); s.commit((x) => { const y = x.ipos.find((z) => z.id === id), at = new Date(Date.now() - 60_000).toISOString(); y.check = { ...y.check, at, by: ['WhatsApp'] }; delete y.check.mine; x.notices = x.notices.filter((n) => n.id !== 'wa.q.old'); x.notices.unshift({ id: 'wa.out.bad', text: 'x', when: 'Just now', kind: 'field', unread: false, wa: { from: '+17325550199', to: '', type: 'text', at, echo: true, done: true, by: 'ys', sid: 'sid-bad-1', state: 'failed', failed: 'WhatsApp couldn’t deliver it.', body: `Hi David: https://cobblestone.lovable.app/p/c.${id}.abcdefghijklmnopqrstuvwx` } }) }, undefined, { undo: false }) }, id)
    await p.evaluate(async (APP) => (await import(`/@fs${APP}/src/tileos/features/waline.tsx`)).takeStates(), APP); await p.waitForTimeout(500)
    is(T('it failed: he’s told, with what to do'), await p.locator('[data-pop-title]').innerText(), 'It didn’t get there on WhatsApp'); await openWin(p, { t: 'ipo', id })
    is(T('and the PO has the button'), (await p.locator('[data-not-there]').innerText()).replace(/\s+/g, ' '), 'David doesn’t have it on WhatsApp yet. WhatsApp couldn’t deliver it. Send from my WhatsApp')
    /* sent the usual way a while ago, and not a word that he has it */
    await st(p, (s, id) => { s.closeAll(); s.commit((x) => { const y = x.ipos.find((z) => z.id === id); y.check = { ...y.check, at: new Date(Date.now() - 20 * 60_000).toISOString(), by: ['WhatsApp'] }; delete y.check.own; delete y.check.missed; x.notices = x.notices.filter((n) => n.id !== 'wa.out.bad') }, undefined, { undo: false }) }, id)
    await openWin(p, { t: 'ipo', id }); is(T('no word from him yet: said, with the same button'), (await p.locator('[data-not-there]').innerText()).replace(/\s+/g, ' '), 'David hasn’t opened it yet. Send from my WhatsApp')
    /* 4. sent on to the installer: the same way */
    await p.click('[data-ipo-nowait]'); await p.waitForSelector('[data-own-open]', { timeout: 8000 }); await p.waitForTimeout(400); await shot(p, `own-${size}-5`); is(T('to Philip: his chat, his page'), await p.locator('[data-own-message] p').first().innerText().then((t) => [t.includes(`${LINK}${id}.`), /Philip/.test(t)]), [true, true]); await tap('[data-own-open]')
    is(T('Philip has it from him'), [said().to, await st(p, (s, id) => { const y = s.ipos.find((z) => z.id === id); return [y.status, !!y.mine, y.by] }, id)], ['17325550142', ['Sent', true, ['WhatsApp']]])
    /* 5. a few to send: one list, each his own chat */
    await st(p, (s) => s.closeAll())
    await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/ownwa.tsx`); m.askOwn([['Philip', '7325550142'], ['Leo', '7325550143'], ['Alex', '7325550144']].map(([name, phone]) => ({ name, phone, text: `Hi ${name}, can you do this job?` }))) }, APP); await p.waitForTimeout(450)
    await tap('[data-own-open="0"]'); is(T('three to send: the first is marked'), await p.locator('[data-own-open]').allInnerTexts(), ['Opened', 'Open WhatsApp', 'Open WhatsApp']); await shot(p, `own-${size}-6`)
    await tap('[data-own-open="1"]'); await tap('[data-own-open="2"]'); is(T('all three: it closes'), await st(p, (s) => s.modals.length), 0)
    /* 6. the end of the day, the same way */
    await seedDay(p); await p.evaluate(() => window.__store.getState().commit((x) => { x.rules.poCheck = { name: 'David', phone: '(732) 555-0199', picked: true, noMail: true } }, undefined, { undo: false })); await openWin(p, { t: 'sendday' }); await p.waitForTimeout(700)
    await p.locator('[data-day-send]:visible').click(); await p.waitForSelector('[data-own-open]', { timeout: 8000 }); await p.waitForTimeout(400); await shot(p, `own-${size}-7`)
    is(T('not said to be sent before it is'), await st(p, (s) => !!s.rules.daySent), false); await tap('[data-own-open]')
    is(T('the day: David’s chat, one link to all the jobs'), [said().to, /\/v\/d\.2026-12-28\./.test(said().text)], ['17325550199', true])
    is(T('sent: each job says so'), await p.evaluate(() => { const s = window.__store.getState(); return [s.rules.daySent?.day, window.__ids.map((i) => (s.diary[i][0].shared?.to || []).join())] }), ['2026-12-28', ['David', 'David', 'David']])
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 900)); process.exit(2) })
