/* (Dec 29, 16:57, Jacob: "need me to do something here? and can you clean this page a bit") Settings, WhatsApp: where it stands, what's his to
 * decide, and nothing that goes out by itself until it's turned on */
const { start, open, shot, st, is, done, APP } = require('./lib.cjs'), W = { desk: 'computer', phone: 'phone' }
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const w = W[size], p = await open(b, size, { scale: 1 })
    const go = async (o) => {
      await p.evaluate((o) => {
        const R = window.__REAL, S = window.__store.getState(); R.cloud = true; R.admin = true; R.qb = undefined; window.__asked = []
        R.waSetup = async () => ({ ok: true, url: 'https://example.com/x', key: true, signed: true, ...(o.number ? { number: o.number } : {}) })
        R.waConnect = async () => ({ ok: true, numbers: [{ phone: '+17325550100', state: 'active', linked: true }], profile: 'x' })
        R.waForms = async (sub) => { window.__asked.push(!!sub); if (sub) window.__sentForms = true; const s = window.__sentForms ? 'pending' : o.forms; return { ok: true, forms: ['reply', 'po', 'check', 'ask', 'update', 'night', 'photos', 'remind', 'happened'].map((key) => ({ key, name: 'x', status: Array.isArray(s) ? (s.includes(key) ? 'rejected' : 'approved') : s, ...(Array.isArray(s) && s.includes(key) ? { why: 'Too many variables' } : {}) })) } }
        S.commit((x) => { x.rules.waSoft = true; x.notices = x.notices.filter((n) => !n.wa); if (o.used !== false) x.notices.unshift({ id: 'wa.1', text: 'x', when: 'Just now', kind: 'field', unread: false, wa: { from: '+17325550177', to: '+17325550100', us: '+17325550100', body: 'Hi', at: new Date().toISOString(), done: true } }) }, undefined, { undo: false })
      }, o); await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/waforms-ui.tsx`); await m.loadForms({ force: true }) }, APP)
      await st(p, (s) => s.go({ page: 'today' })); await p.waitForTimeout(200); await st(p, (s) => s.go({ page: 'settings' })); await p.waitForTimeout(500); await p.locator('button:has-text("Connections"):visible').first().click(); await p.waitForTimeout(700)
      await p.evaluate(() => document.querySelector('[data-wa-card]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(150)
    }
    const card = () => p.evaluate(() => { const c = document.querySelector('[data-wa-card]'); return { on: c.dataset.waCard, says: c.querySelector('[data-wa-connected]')?.innerText.trim(), good: c.querySelector('[data-wa-connected]')?.dataset.waConnected, meta: c.querySelector('[data-wa-meta]')?.dataset.waMeta, buttons: [...c.querySelectorAll('button')].filter((x) => x.dataset.variant).map((x) => x.innerText.trim()), whose: [...c.querySelectorAll('[data-wa-who-row]')].length, auto: [...c.querySelectorAll('[data-wa-auto-row]')].map((r) => [r.dataset.waAutoRow, r.querySelector('[role=switch],button')?.getAttribute('aria-checked') === 'true']), steps: !!c.querySelector('[data-wa-steps]'), wide: c.scrollWidth <= c.clientWidth + 1 } })
    await go({ forms: 'none' }); let c = await card()
    is(`${w}: one line where it stands, one button to press`, [c.on, c.says, c.meta, c.buttons], ['on', 'Connected', 'send', ['Send to Meta for approval']]); is(`${w}: who, and what goes by itself: all off`, [c.whose, c.auto], [3, [['which', false], ['night', false], ['photos', false], ['remind', false], ['happened', false]]]); is(`${w}: the steps aren’t in the way`, [c.steps, c.wide], [false, true]); await shot(p, `waset-${size}-1`)
    await p.click('[data-wa-forms-send]'); await p.waitForTimeout(500); c = await card(); is(`${w}: pressed: waiting, nothing left to press`, [c.meta, c.buttons], ['wait', []]); await shot(p, `waset-${size}-2`)
    await p.click('[data-wa-auto-row=which] button'); await p.waitForTimeout(200); is(`${w}: turned on by him`, await st(p, (s) => s.rules.wa?.which), true); await p.click('[data-wa-auto-row=night] button', { force: true }).catch(() => 0); await p.waitForTimeout(150); is(`${w}: one Meta didn’t approve can’t be`, !!(await st(p, (s) => s.rules.wa?.night)), false); await p.click('[data-wa-auto-row=which] button'); await p.waitForTimeout(150)
    await p.click('[data-wa-more]'); await p.waitForTimeout(200); await p.click('[data-wa-see-words]'); await p.waitForTimeout(400); is(`${w}: every message Meta looks at, in words`, await p.locator('[data-wa-form]').count(), 9); await shot(p, `waset-${size}-3-words`); await st(p, (s) => s.closeAll()); await p.keyboard.press('Escape'); await p.waitForTimeout(300)
    await p.click('[data-wa-more]'); await p.waitForTimeout(200); await p.click('[data-wa-see-steps]'); await p.waitForTimeout(400); await p.click('[data-wa-connect]'); await p.waitForTimeout(300); is(`${w}: how it’s connected, and again`, await p.textContent('[data-wa-number]'), (t) => /\(732\) 555-0100 is connected/.test(t)); await shot(p, `waset-${size}-4-steps`); await p.keyboard.press('Escape'); await p.waitForTimeout(300)
    await p.click('[data-wa-more]'); await p.waitForTimeout(200); await p.click('[data-wa-see-try]'); await p.waitForTimeout(400); await p.fill('[data-wa-try-text]', 'Need 4 bags of grout'); await p.click('[data-wa-try-send]'); await p.waitForTimeout(400); is(`${w}: a message to try it, and nothing went out`, await st(p, (s) => s.notices.filter((n) => /^wa\.try/.test(n.id)).length), 1)
    await p.evaluate(() => { window.__sentForms = false }); await go({ forms: ['po'], number: { phone: '+17325550100', ok: false, word: 'In review at WhatsApp' } }); c = await card()
    is(`${w}: WhatsApp is looking at the number: it says so`, [c.says, c.good], ['In review at WhatsApp', '0']); is(`${w}: Meta said no to one`, [c.meta, c.buttons], ['no', ['See which']]); await shot(p, `waset-${size}-5`)
    await p.evaluate(() => { window.__REAL.waSetup = async () => ({ ok: true, url: 'x', key: false, signed: false }) }); await go({ forms: 'none', used: false }); c = await card(); is(`${w}: not connected yet: the steps, and nothing else`, [c.on, c.steps, c.whose, c.auto.length], ['off', true, 0, 0]); await shot(p, `waset-${size}-6`)
    is(`${w}: no errors`, p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
