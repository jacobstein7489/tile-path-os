/* (Dec 30, 8:11, Jacob: "people are used to communicate from WhatsApp, including Yakov and David") The switch in Settings, and what a job's
 * chat and the Inbox say about it. Nothing goes out */
const { start, open, st, shot, is, done, APP } = require('./lib.cjs')
const W = { desk: 'computer', phone: 'phone' }
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const w = W[size], p = await open(b, size), at = (m) => new Date(Date.parse('2026-12-28T15:00:00-05:00') - m * 60000).toISOString()
    /* ---- Settings ---- */
    await p.evaluate(() => { const R = window.__REAL, S = window.__store.getState(); R.cloud = true; R.admin = true; R.qb = undefined; R.waSetup = async () => ({ ok: true, url: 'x', key: true, signed: true }); R.waForms = async () => ({ ok: true, forms: ['reply', 'po', 'check', 'ask', 'update', 'night', 'photos', 'remind', 'happened'].map((key) => ({ key, name: 'x', status: 'approved' })) })
      S.commit((x) => { x.rules.waSoft = true; x.team.forEach((m) => { if (m.key === 'yakov') m.phone = '(732) 555-0111'; if (m.key === 'ys') m.phone = '(732) 555-0133'; if (m.key === 'accounting') m.phone = undefined }); x.notices = x.notices.filter((n) => !n.wa); x.notices.unshift({ id: 'wa.1', text: 'x', when: 'Just now', kind: 'field', unread: false, wa: { from: '+17325550177', to: '+17325550100', us: '+17325550100', body: 'Hi', at: new Date().toISOString(), done: true } }) }, undefined, { undo: false }) })
    await st(p, (s) => s.go({ page: 'settings' })); await p.waitForTimeout(500); await p.locator('button:has-text("Connections"):visible').first().click(); await p.waitForTimeout(700)
    const team = () => p.evaluate(() => [...document.querySelectorAll('[data-wa-team-row]')].map((r) => [r.dataset.waTeamRow, r.querySelector('[role=switch]').getAttribute('aria-checked'), r.querySelector('[role=switch]').disabled]))
    const t0 = await team(); is(`${w}: whoever has a phone number is there, all off`, t0, [['ys', 'false', false], ['yakov', 'false', false]]); is(`${w}: someone without a number: said once`, await p.innerText('[data-wa-team-missing]'), 'Someone isn’t here? He has no phone number yet. Add it under Team.')
    /* his phone is the office's own number: nothing can go from a number to itself, so he isn't in the list (and nothing says he has no number) */
    await st(p, (s) => s.commit((x) => { x.team.find((m) => m.key === 'ys').phone = '1 732 555 0100'; x.team.forEach((m) => { if (m.key !== 'ys' && m.role !== 'crew' && m.role !== 'client' && !m.phone) m.phone = '(732) 555-0144' }) }, undefined, { undo: false })); await p.waitForTimeout(250)
    is(`${w}: the one with the office's own number isn't in it`, [(await team()).some((x) => x[0] === 'ys'), (await team()).some((x) => x[0] === 'yakov'), await p.locator('[data-wa-team-missing]').count()], [false, true, 0])
    await st(p, (s) => s.commit((x) => { x.team.find((m) => m.key === 'ys').phone = '(732) 555-0133'; x.team.find((m) => m.key === 'accounting').phone = undefined }, undefined, { undo: false })); await p.waitForTimeout(250)
    await p.locator('[data-wa-team-row=yakov] [role=switch]').scrollIntoViewIfNeeded(); await p.locator('[data-wa-team-row=yakov] [role=switch]').click(); await p.waitForTimeout(300); is(`${w}: Yakov, on`, [await st(p, (s) => s.rules.waTeam), (await team()).find((x) => x[0] === 'yakov')[1]], [{ yakov: true }, 'true']); await p.evaluate(() => document.querySelector('[data-wa-team]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(200); await shot(p, `wateam-${size}-set`)
    /* ---- the job's chat: who has it ---- */
    await p.evaluate((T) => window.__store.getState().commit((s) => {
      const c = (id, who, text, m) => s.chat.push({ id, jobId: '119', who, text, date: 'Today', time: '', at: T[m] }), r = (msg, team, m, wa = {}) => s.notices.unshift({ id: `wa.t.${msg}.7325550111`, jobId: '119', text: 'x', when: 'Just now', kind: 'field', unread: false, wa: { from: '+17325550111', to: '', body: 'x', type: 'text', at: T[m], echo: true, done: true, by: 'ys', team, msg, sid: 's' + msg, ...wa } })
      c('k1', 'ys', 'The tile is in. Can you start tomorrow?', 30); r('k1', 'yakov', 30, { state: 'read' }); c('k2', 'ys', 'At 8, they open early', 29); r('k2', 'yakov', 29, { state: 'delivered' })
      s.notices.unshift({ id: 'wa.y1', jobId: '119', text: 'x', when: 'Just now', kind: 'field', unread: true, wa: { from: '+17325550111', to: '+17325550100', body: 'Yes, tomorrow at 8', type: 'text', at: T[10], done: true, how: 'reply' } })
      c('k3', 'ys', 'And bring the saddles', 5); r('k3', 'yakov', 5, { waiting: true, sid: undefined })
      s.notices.unshift({ id: 'wa.e1', jobId: '119', text: 'x', when: 'Just now', kind: 'field', unread: false, wa: { from: '+17325550111', to: '+17325550100', body: 'Call me', type: 'text', at: T[3], echo: true, done: true } })
      s.notices.unshift({ id: `wa.t.k1.7325550133`, jobId: '119', text: 'x', when: 'Just now', kind: 'field', unread: false, wa: { from: '+17325550133', to: '', body: 'x', at: T[30], echo: true, done: true, team: 'ys', msg: 'zz' } })
    }, undefined, { undo: false }), Object.fromEntries([30, 29, 10, 5, 3].map((m) => [m, at(m)])))
    await st(p, (s) => { s.closeAll(); s.open({ t: 'chat', jobId: '119' }) }); await p.waitForTimeout(800)
    const lines = await p.evaluate(() => [...document.querySelectorAll('[data-chat-line]')].filter((l) => /^(k\d|wa\.)/.test(l.dataset.chatLine)).map((l) => [l.dataset.chatLine, l.dataset.chatSide, l.querySelector('[data-chat-us]')?.innerText.trim() || '', l.querySelector('[data-chat-who]')?.innerText.replace(/\s+/g, ' ').trim() || '']))
    is(`${w}: each message once, and who has it on his WhatsApp`, lines.filter((l) => /^k/.test(l[0])).map((l) => [l[0], l[1], l[2]]), [['k1', 'us', ''], ['k2', 'us', 'Only us · Sent to Yakov on WhatsApp'], ['k3', 'us', 'Only us · Yakov gets it when he answers on WhatsApp']])
    is(`${w}: his answer is on the job, between us; so is one from the office’s phone to him`, lines.filter((l) => /^wa/.test(l[0])).map((l) => [l[0], l[1], l[3]]), [['wa.y1', 'us', 'Yakov on WhatsApp'], ['wa.e1', 'us', 'Our WhatsApp to Yakov, on WhatsApp']]); await shot(p, `wateam-${size}-chat`)
    await st(p, (s) => s.commit((x) => { x.notices.find((n) => n.id === 'wa.t.k2.7325550111').wa.state = 'read' }, undefined, { undo: false })); await p.waitForTimeout(250); is(`${w}: he read it on WhatsApp: seen`, await p.evaluate(() => document.querySelector('[data-chat-line=k2] [data-chat-us]').innerText.trim()), 'Only us · Seen by Yakov')
    /* ---- the Inbox: his answer is what's new in his chat, not what went to him; nobody who never answered is in it ---- */
    await st(p, (s) => { s.closeAll(); s.go({ page: 'inbox' }) }); await p.waitForTimeout(500)
    is(`${w}: the Inbox: his chat, on what he said. No chat for one who never wrote`, await p.evaluate(() => [...document.querySelectorAll('[data-wa-chat]')].map((r) => [r.dataset.waChat, /tomorrow at 8|Call me/.test(r.innerText)])).then((l) => [l.some((x) => x[0] === '7325550111' && x[1]), l.some((x) => x[0] === '7325550133')]), [true, false])
    is(`${w}: no errors`, p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
