/* (Dec 30, 20:53, Jacob: "we rely on WhatsApp, they rely on WhatsApp… you got to think this through") WhatsApp goes by hand: one press, his
 * chat opens with it written, and Tile OS never sends anything to WhatsApp or Meta itself */
const { start, open, seedQb, openWin, st, shot, is, done, APP } = require('./lib.cjs')
const { seedDay } = require('./sendday.cjs')
const LINK = 'https://cobblestone.lovable.app/p/'
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const T = (w) => `${size}: ${w}`, desk = size === 'desk', p = await open(b, size, { scale: size === 'phone' ? 2 : 1 }); await seedQb(p)
    const gone = []; await p.context().route(/whatsapp\.com|wa\.me/, (r) => { gone.push(r.request().url()); return r.fulfill({ contentType: 'text/html', body: 'his chat' }) })
    /* what opens opens in a tab of its own; he comes back */
    const tap = async (sel, o = {}) => { const [pg] = await Promise.all([p.context().waitForEvent('page', { timeout: 6000 }), o.key ? p.keyboard.press(o.key) : (typeof sel === 'string' ? p.locator(sel).first() : sel).click()]); await pg.waitForLoadState().catch(() => {}); await pg.close(); await p.waitForTimeout(150); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(450) }
    const said = () => { const u = new URL(gone[gone.length - 1]); return { host: u.host, to: (u.searchParams.get('phone') || u.pathname.slice(1)).slice(-10), text: u.searchParams.get('text') || '' } }
    const host = desk ? 'web.whatsapp.com' : 'wa.me', pop = () => p.locator('[data-center-pop]:visible, [data-pop-title]:visible').allInnerTexts().then((l) => l.join(' ').replace(/\s+/g, ' '))
    await p.evaluate(({ LINK }) => {
      const R = window.__REAL, k = '.abcdefghijklmnopqrstuvwx', never = (n) => async () => { (window.__never ||= []).push(n); throw new Error('by hand: never ' + n) }
      window.__mail = []; window.__saved = []; window.__slow = 0
      const wait = () => new Promise((r) => setTimeout(r, window.__slow))
      Object.assign(R, { cloud: true, admin: true, pagesLive: async () => window.__live !== false, poPage: async (id, crew) => { await wait(); return crew ? `${LINK}a.${id}.${crew}${k}` : `${LINK}c.${id}${k}` }, poLink: async (id, crew) => { await wait(); return `${LINK}${id}.${crew}${k}` },
        dayLink: async (d, jobs, from, look) => { (window.__days ||= []).push(!!look); if (!look && window.__dayBad) return null; return `https://cobblestone.lovable.app/v/d.${d}${k}` }, chatLink: async (j, id) => `https://cobblestone.lovable.app/v/m.${j}.${id}${k}`, visitLink: async () => ({ ok: true, url: `https://cobblestone.lovable.app/v/v.x${k}` }),
        saveNow: () => { const s = window.__store.getState(); window.__saved.push({ checks: s.ipos.filter((y) => y.check?.mine).map((y) => y.id), out: s.ipos.filter((y) => y.status === 'Sent').map((y) => y.id) }) },
        mail: { status: async () => ({ ok: true, configured: true, ready: true }), send: async (m) => { window.__mail.push({ to: m.to, subject: m.subject }); return { ok: true } } } })
      for (const n of ['waSend', 'waSendForm', 'waForms', 'chatSend', 'waSetup', 'waConnect']) R[n] = never(n)
      window.__store.getState().commit((x) => {
        x.rules.poCheck = { name: 'David', phone: '(732) 555-0199', picked: true, noMail: true }; x.rules.poWay = { noMail: true }; x.rules.email = { other: 'office@example.com' }; delete x.rules.waSoft
        x.team = [...x.team.filter((m) => m.key !== 'philip'), { key: 'philip', first: 'Philip', role: 'crew', status: 'active', phone: '(732) 555-0142' }]
      }, undefined, { undo: false })
    }, { LINK })

    /* 1. a new PO, to David */
    await openWin(p, { t: 'book', jobId: 'harbor', crew: 'philip', ests: ['e1'] }); await p.click('[data-book-check]:visible'); await p.waitForTimeout(700)
    is(T('it says what happens after: he approves, you send it on'), (await p.locator('[data-send-to=check]:visible').innerText()).replace(/\s+/g, ' '), (x) => /Then you send it to Philip\./.test(x) && !/by itself/.test(x))
    const go = p.locator('[data-sendpo-go]:visible'); is(T('Send is the link to his chat'), [await go.evaluate((e) => e.tagName), await go.innerText(), new URL(await go.getAttribute('href')).host], ['A', 'Send to David', host])
    await p.locator('button:visible:text-is("WhatsApp")').last().click(); await p.waitForTimeout(400); is(T('the message, and what he does'), (await p.locator('[data-wa-mine]:visible').innerText()), 'WhatsApp opens with this written. You press send there.'); await shot(p, `hand-${size}-1`)
    await tap(go); const id = await st(p, (s) => s.ipos.find((y) => y.jobId === 'harbor')?.id), w = said()
    is(T('one press: David’s chat, his page in it'), [w.host, w.to, w.text.includes(`${LINK}c.${id}.`), /Philip’s PO for 48 Harbor Lane/.test(w.text)], [host, '7325550199', true, true])
    is(T('nothing else to press: every window is closed'), await st(p, (s) => s.modals.map((m) => m.t)), [])
    is(T('the PO is with him'), await st(p, (s, id) => { const y = s.ipos.find((z) => z.id === id); return [y.status, y.check.who, !!y.check.mine, y.check.own ?? null, y.check.missed ?? null, y.check.by, y.log.filter((l) => /^Sent/.test(l.text)).map((l) => l.text)] }, id), ['Draft', 'David', true, null, null, ['WhatsApp'], ['Sent to David to approve', 'Sent to David by WhatsApp']])
    is(T('it was saved right then, before the phone went to WhatsApp'), await p.evaluate((id) => window.__saved[0]?.checks.includes(id), id), true)
    is(T('it says so'), await pop(), (x) => /Sent to David by WhatsApp/.test(x) && /you send it to Philip/.test(x))
    await openWin(p, { t: 'ipo', id }); const txt = () => p.locator('[data-ipo-win]').evaluate((e) => e.closest('[role=dialog]').innerText.replace(/\s+/g, ' '))
    is(T('the PO says when, and nothing to fix'), [/Sent on WhatsApp \d/.test(await txt()), await p.locator('[data-not-there]').count()], [true, 0]); await shot(p, `hand-${size}-2`)
    await p.click('[data-ipo-more]'); await p.waitForTimeout(250); is(T('More: send it again, said once'), [await p.locator('[data-ipo-again]').count(), await p.locator('[data-ipo-mine]').count()], [1, 0]); await p.keyboard.press('Escape'); await p.waitForTimeout(200)

    /* 2. David approves it on his page: the server's side of it */
    await st(p, (s, id) => { s.closeAll(); s.commit((x) => { const y = x.ipos.find((z) => z.id === id); y.check = { ...y.check, ok: true, said: new Date().toISOString(), seen: new Date().toISOString() }; y.status = 'Sent'; y.own = true; y.log.push({ date: 'Dec 28', who: 'system', text: 'David approved it' }) }, undefined, { undo: false }) }, id)
    await p.evaluate(async (APP) => (await import(`/@fs${APP}/src/tileos/features/pocheck.ts`)).takeChecks(), APP); await p.waitForTimeout(300); await st(p, (s) => s.go({ page: 'today' })); await p.waitForTimeout(700)
    is(T('Today: what’s next is to send it on'), (await p.locator('[data-next-card]').innerText()).replace(/\s+/g, ' '), (x) => /^Next · David approved it Send Philip his PO 48 Harbor Lane, \$1[78],\d{3} Send it$/.test(x)); await shot(p, `hand-${size}-3`)
    is(T('the project’s history says he approved it'), await st(p, (s, id) => (s.hist.harbor || []).some((h) => h.title.startsWith(`David approved ${id}`)), id), true)
    await st(p, (s) => s.go({ page: 'pos' })); await p.waitForTimeout(500); is(T('the list: not sent yet'), await p.locator('[data-po-row]').evaluateAll((l) => l.filter((x) => x.innerText.includes('48 Harbor')).map((x) => /Not sent yet/.test(x.innerText))), (x) => x.length > 0 && x.every(Boolean))
    await openWin(p, { t: 'ipo', id }); await p.waitForTimeout(500); is(T('the PO: one line, and the one button where it always is'), [(await p.locator('[data-not-there]').innerText()).replace(/\s+/g, ' '), await p.locator('[data-modal-footer] [data-variant=primary]:visible').allInnerTexts(), await p.locator('[data-ipo-answer]').count()], ['David approved it. Now send it to Philip.', ['Send to Philip'], 0]);
    is(T('the buttons at the bottom: one shape, one height'), await p.evaluate(() => { const l = [...document.querySelectorAll('[data-modal-footer] [data-variant]')].filter((x) => x.offsetParent); return [new Set(l.map((x) => parseFloat(getComputedStyle(x).borderTopLeftRadius) >= x.offsetHeight / 2)).size, new Set(l.map((x) => x.offsetHeight)).size] }), [1, 1]); await shot(p, `hand-${size}-4`)
    await tap('[data-not-there-go]'); is(T('one press: Philip’s chat, his own page'), [said().to, said().text.includes(`${LINK}${id}.philip.`), /here is your PO for 48 Harbor Lane/.test(said().text)], ['7325550142', true, true])
    is(T('he has it: the line is gone'), [await p.locator('[data-not-there]').count(), await st(p, (s, id) => { const y = s.ipos.find((z) => z.id === id); return [!!y.mine, y.own ?? null, y.by, y.log[y.log.length - 1].text] }, id)], [0, [true, null, ['WhatsApp'], 'Sent to Philip on WhatsApp']])
    await st(p, (s) => { s.closeAll(); s.go({ page: 'today' }) }); await p.waitForTimeout(500); is(T('and off Today'), await p.locator('[data-next-po]').count(), 0)

    /* 3. right to an installer, his email too */
    await st(p, (s) => s.commit((x) => { x.rules.poWay = {}; x.team.find((m) => m.key === 'philip').email = 'philip@example.com' }, undefined, { undo: false }))
    await openWin(p, { t: 'book', jobId: 'willow', crew: 'philip', ests: ['e2'] }); await p.locator('[data-book-send]:visible').click(); await p.waitForTimeout(700); await tap('[data-sendpo-go]:visible'); await p.waitForTimeout(400)
    const id2 = await st(p, (s) => s.ipos.find((y) => y.jobId === 'willow').id); is(T('right to Philip: his chat, and the email by itself'), [said().to, said().text.includes(`${LINK}${id2}.philip.`), await p.evaluate(() => window.__mail.map((m) => m.to)), await st(p, (s, id) => { const y = s.ipos.find((z) => z.id === id); return [y.status, !!y.mine, y.by, y.own ?? null] }, id2)], ['7325550142', true, [['philip@example.com']], ['Sent', true, ['WhatsApp', 'email'], null]])
    is(T('nothing left open'), await st(p, (s) => s.modals.length), 0)
    /* (Jan 1, 12:33: "I gotta resend the PO to one of the guys") sent once more: his chat, written again. Closed without sending: he still has the first one */
    await openWin(p, { t: 'ipo', id: id2 }); await p.waitForTimeout(400); await p.click('[data-ipo-more]:visible'); await p.waitForTimeout(250); await p.click('[data-ipo-again]'); await p.waitForTimeout(900); is(T('Send it again: his chat, written, one press'), [await st(p, (s) => s.modals.at(-1).t), /here is your PO/.test(await p.locator('[role=dialog]:visible').last().innerText())], ['ownwa', true]); await shot(p, `hand-${size}-again`)
    await p.keyboard.press('Escape'); await p.waitForTimeout(350); is(T('closed without sending: nothing says he doesn’t have it'), [await p.locator('[data-not-there]').count(), await st(p, (s, id) => { const y = s.ipos.find((z) => z.id === id); return [y.status, !!y.mine, y.own ?? null, y.missed ?? null] }, id2)], [0, ['Sent', true, null, null]]); await st(p, (s) => s.closeAll()); await p.waitForTimeout(200)

    /* 3b. a change to the PO he has: how the first one went says nothing about this one */
    await p.evaluate(async ({ APP, id2 }) => { const m = await import(`/@fs${APP}/src/tileos/features/flows2.ts`), q = window.__store.getState().ipos.find((y) => y.id === id2); window.__store.getState().commit((x) => { x.rules.poWay = { noMail: true } }, undefined, { undo: false }); m.setIPOLines(id2, q.lines.map((l, i) => (i ? l : { ...l, amount: l.amount + 100 })), { revise: true }) }, { APP, id2 })
    await p.waitForSelector('[data-own-open]', { timeout: 9000 }); await p.waitForTimeout(300); is(T('a revision, from anywhere: the small window, "revision 2"'), /revision 2/.test(await p.locator('[data-own-message]').innerText()), true); await p.evaluate(() => window.__store.getState().close()); await openWin(p, { t: 'ipo', id: id2 }); await p.waitForTimeout(400)
    is(T('closed without sending: the PO says he doesn’t have it'), (await p.locator('[data-not-there]').innerText()).replace(/\s+/g, ' '), 'Philip doesn’t have it yet.'); await tap('[data-not-there-go]'); is(T('and one press sends it'), [said().to, /revision 2/.test(said().text), await p.locator('[data-not-there]').count()], ['7325550142', true, 0]); await st(p, (s) => s.closeAll())

    /* 4. the link isn't there yet when he presses: the small window, the same words */
    await p.evaluate(() => { window.__slow = 1500; window.__store.getState().commit((x) => { x.rules.poWay = { noMail: true }; x.ipos = x.ipos.filter((y) => y.jobId !== 'harbor') }, undefined, { undo: false }) })
    await openWin(p, { t: 'book', jobId: 'harbor', crew: 'philip', ests: ['e1'] }); const n0 = gone.length; await p.locator('[data-book-check]:visible').click(); await p.waitForTimeout(250); is(T('not ready yet: it’s a button'), await p.locator('[data-sendpo-go]:visible').evaluate((e) => e.tagName), 'BUTTON')
    if (await p.locator('[data-sendpo-go]:visible').isEnabled()) { await p.locator('[data-sendpo-go]:visible').click(); await p.waitForSelector('[data-own-open]', { timeout: 9000 }); await p.waitForTimeout(400); is(T('the small window has it'), [gone.length, await p.locator('[data-own-message]').innerText().then((t) => /David/.test(t) && /WhatsApp opens with this written\. Press send there\./.test(t))], [n0, true]); await shot(p, `hand-${size}-5`); await tap('[data-own-open]'); is(T('and opens his chat'), [said().to, await st(p, (s) => s.modals.length)], ['7325550199', 0]) }
    await p.evaluate(() => { window.__slow = 0 })

    /* 5. the end of the day */
    await seedDay(p); await p.evaluate(() => window.__store.getState().commit((x) => { x.rules.poCheck = { name: 'David', phone: '(732) 555-0199', picked: true, noMail: true } }, undefined, { undo: false })); await openWin(p, { t: 'sendday' }); await p.waitForTimeout(900)
    is(T('the day: looked at, not saved yet'), await p.evaluate(() => (window.__days || []).every(Boolean)), true); await p.evaluate(() => { window.__dayBad = true })
    await tap('[data-day-send]:visible'); await p.waitForTimeout(300); is(T('its page couldn’t be saved: it says so, and it isn’t said to be sent'), [/couldn’t be made/.test(await p.locator('[data-day-say]').innerText()), await st(p, (s) => !!s.rules.daySent)], [true, false])
    await p.evaluate(() => { window.__dayBad = false }); await tap('[data-day-send]:visible'); await p.waitForTimeout(400)
    is(T('the day: David’s chat, one link to all the jobs'), [said().to, /\/v\/d\.2026-12-28\./.test(said().text), await st(p, (s) => [s.rules.daySent?.day, s.rules.daySent?.by, s.modals.length])], ['7325550199', true, ['2026-12-28', ['WhatsApp'], 0]])

    /* 6. a job's chat, to the contractor */
    await st(p, (s) => { s.commit((x) => { const j = x.jobs.harbor; j.contacts = [{ id: 'k1', name: 'Sam Ortiz', role: 'Project manager', phone: '(732) 555-0177' }] }, undefined, { undo: false }); s.open({ t: 'chat', jobId: 'harbor' }) }); await p.waitForTimeout(600)
    await p.locator('[data-chat-to-tab]:visible').click(); await p.waitForTimeout(200); await p.fill('[data-chat-text]', 'Is the plumbing closed?'); await p.waitForTimeout(150); is(T('no small print about where it goes from'), await p.locator('[data-chat-late]').count(), 0); await shot(p, `hand-${size}-6`)
    await tap('[data-chat-send]'); is(T('the arrow: Sam’s chat, the job first'), [said().to, said().text], ['7325550177', '48 Harbor Lane: Is the plumbing closed?']); is(T('it’s in the job’s chat, sent'), [await p.inputValue('[data-chat-text]'), (await p.locator('[data-chat-to]').last().innerText())], ['', 'To Sam · Sent on WhatsApp'])
    if (desk) { await p.fill('[data-chat-text]', 'And the tub?'); await tap(null, { key: 'Enter' }); is(T('Enter does it too'), said().text, '48 Harbor Lane: And the tub?') }
    await p.setInputFiles('[data-chat-files]', { name: 'wall.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64') }); await p.waitForTimeout(900); await p.fill('[data-chat-text]', 'This wall'); await p.locator('[data-chat-send]').click(); await p.waitForSelector('[data-own-open]', { timeout: 9000 }); await p.waitForTimeout(300)
    is(T('with a photo: the small window, its page in it'), await p.locator('[data-own-message] p').first().innerText(), (x) => /^48 Harbor Lane: This wall/.test(x) && /See the photo: https:\/\/cobblestone\.lovable\.app\/v\/m\.harbor\./.test(x)); await p.evaluate(() => window.__store.getState().close()); await p.waitForTimeout(300)
    is(T('closed without sending: it says so, with the button'), (await p.locator('[data-chat-missed]').last().innerText()).replace(/\s+/g, ' '), 'Not sent to Sam yet. Send on WhatsApp'); await shot(p, `hand-${size}-7`)
    await p.locator('[data-chat-mine]').last().click(); await p.waitForSelector('[data-own-open]'); await p.waitForTimeout(300); await tap('[data-own-open]'); is(T('sent from there'), [await p.locator('[data-chat-missed]').count(), await p.locator('[data-chat-to]').last().innerText()], [0, 'To Sam · Sent on WhatsApp'])

    /* 7. a few installers asked */
    await st(p, (s) => { s.closeAll(); s.commit((x) => { x.team = [...x.team.filter((m) => !['leo', 'alex'].includes(m.key)), ...[['leo', 'Leo', '(732) 555-0141'], ['alex', 'Alex', '(732) 555-0143']].map(([key, first, phone]) => ({ key, first, phone, role: 'crew', status: 'active' }))] }, undefined, { undo: false }) })
    await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/poask.ts`), L = [{ item: 'Floor Tile Install', qty: '100 SF', n: 100, rate: 6, amount: 600 }]; m.askInstallers('cedar', [{ crew: 'leo', lines: L }, { crew: 'alex', lines: L }]) }, APP); await p.waitForSelector('[data-own-open="0"]', { timeout: 9000 }); await p.waitForTimeout(400); await shot(p, `hand-${size}-8`)
    is(T('two asked: one list'), await p.locator('[data-own-open]').count(), 2); await tap('[data-own-open="0"]')
    is(T('one sent, one not yet: each says so'), await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/postand.ts`); return window.__store.getState().asks[0].list.map((o) => m.oneStand(o).label) }, APP), ['No answer yet', 'Not sent yet'])
    await tap('[data-own-open="1"]')
    /* both can: it's Leo's. His PO opens with the press, and the other one hears it's taken */
    await st(p, (s) => s.commit((x) => { x.asks[0].list.forEach((o) => { o.answer = { say: 'yes', at: new Date().toISOString() } }) }, undefined, { undo: false })); const n1 = gone.length
    await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/poask.ts`), a = window.__store.getState().asks[0]; m.giveJob(a.id, 'leo', a.list[0].lines) }, APP); await p.waitForSelector('[data-own-open]', { timeout: 9000 }); await p.waitForTimeout(900)
    is(T('given to Leo: his PO, and Alex hears it’s taken'), [gone.length, await p.locator('[data-own-list] > div').evaluateAll((l) => l.map((x) => x.innerText.split('\n')[0]))], (x) => x[0] === n1 && x[1].slice().sort().join() === 'Alex,Leo'); await shot(p, `hand-${size}-9`); await st(p, (s) => s.closeAll())

    /* 8. a person's WhatsApp, from a job: right to his chat */
    await st(p, (s) => s.go({ page: 'job', id: 'harbor' })); await p.waitForTimeout(700); await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/jobchat.ts`); window.__go = () => m.goWhatsApp('harbor', '(732) 555-0177') }, APP)
    { const was = await st(p, (s) => s.modals.length),  [pg] = await Promise.all([p.context().waitForEvent('page'), p.evaluate(() => window.__go())]); await pg.waitForLoadState().catch(() => {}); await pg.close(); is(T('WhatsApp on a person: his chat, nothing in between'), [said().host, said().to, await st(p, (s) => s.modals.length)], [host, '7325550177', was]) }

    /* 9. what he wrote before, in the Inbox: the answer goes the same way */
    await st(p, (s) => { s.commit((x) => { x.notices.unshift({ id: 'wa.t1', jobId: 'harbor', text: 'x', when: 'Just now', kind: 'field', unread: true, wa: { from: '+17325550177', name: 'Sam Ortiz', to: '+17325550100', body: 'When do you start?', type: 'text', at: new Date(Date.now() - 600000).toISOString(), done: true, tell: [{ to: 'crew', name: 'Philip Cruz', phone: '(732) 555-0142', text: 'Sam asks when you start.' }] } }) }, undefined, { undo: false }); s.go({ page: 'inbox' }) }); await p.waitForTimeout(900)
    if (!(await p.locator('[data-wa-thread]:visible').count())) { await p.locator('[data-wa-chat]:visible').first().click(); await p.waitForTimeout(700) }
    is(T('no small print there either'), [await p.locator('[data-wa-reply]:visible').getAttribute('data-wa-reply'), await p.locator('[data-wa-closed]').count()], ['hand', 0]); await p.fill('[data-wa-text]:visible', 'Monday at 8.'); await p.waitForTimeout(150); await shot(p, `hand-${size}-10`)
    await tap('[data-wa-hand]:visible'); is(T('the arrow: his chat, written'), [said().to, said().text, await p.inputValue('[data-wa-text]:visible')], ['7325550177', 'Monday at 8.', '']); is(T('and it’s in the chat here'), await st(p, (s) => { const n = s.notices.find((x) => x.wa?.body === 'Monday at 8.'); return [n?.jobId, n?.wa.echo, n?.wa.by] }), ['harbor', true, 'ys'])
    await tap('[data-wa-tell-hand]:visible'); is(T('what someone else should hear: one press too'), [said().to, said().text, await p.locator('[data-wa-tell]').first().getAttribute('data-wa-tell-sent')], ['7325550142', 'Sam asks when you start.', '1'])

    /* 10. Settings: one short card. Connecting a number asks first, and it can be put back */
    await p.evaluate(() => { window.__REAL.qb = undefined; window.__store.getState().closeAll(); window.__store.getState().go({ page: 'settings' }) }); await p.waitForTimeout(700); await p.locator('button:has-text("Connections"):visible').first().click(); await p.waitForSelector('[data-wa-card]', { timeout: 6000 }).catch(async () => { await shot(p, 'hand-dbg'); console.log('errs', p.errs, (await p.locator('body').innerText()).slice(0, 600)) }); await p.waitForTimeout(300); await p.evaluate(() => document.querySelector('[data-wa-card]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(200)
    is(T('Settings: it’s read, and he presses send'), [await p.locator('[data-wa-card]').getAttribute('data-wa-card'), /Tile OS reads what comes in and makes the to-dos\./.test(await p.locator('[data-wa-card]').innerText()), /goes from your own WhatsApp, with one press/.test(await p.locator('[data-wa-card]').innerText())], ['hand', true, true]); await shot(p, `hand-${size}-11`)
    is(T('never the office’s number by itself, never Meta'), await p.evaluate(() => window.__never || []), [])
    await p.click('[data-wa-soft] [role=switch]'); await p.waitForTimeout(400); is(T('answering from Tile OS: Meta has to verify the company first, it says'), /Meta has to verify the company first\./.test(await p.locator('body').innerText()), true); await shot(p, `hand-${size}-12`)
    is(T('nothing changed yet'), await st(p, (s) => s.rules.waSoft ?? null), null); await p.locator('button:visible:text-is("Cancel")').last().click(); await p.waitForTimeout(300); is(T('Cancel: nothing changed'), await st(p, (s) => s.rules.waSoft ?? null), null)

    /* 11. nothing was ever sent by Tile OS itself */
    is(T('never the office’s number by itself, never Meta'), await p.evaluate(() => window.__never || []), [])
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1200)); process.exit(2) })
