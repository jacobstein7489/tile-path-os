/* (Dec 29, 16:57, Jacob: "need me to do something here? and can you clean this page a bit") Settings, WhatsApp: where it stands, what's his to
 * decide, and nothing that goes out by itself until it's turned on.
 * (Dec 31, 8:03: "everything goes to one number… the system should do things on their own"; 8:08: "working fine till you told me to send for
 * approval") The way it is: the number is read, he presses send. And nothing about an approval, anywhere */
const { start, open, shot, st, is, done, APP } = require('./lib.cjs'), W = { desk: 'computer', phone: 'phone' }
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const w = W[size], p = await open(b, size, { scale: 1 })
    const go = async (o) => {
      await p.evaluate((o) => {
        const R = window.__REAL, S = window.__store.getState(); R.cloud = true; R.admin = true; R.qb = undefined; window.__asked = []
        R.waSetup = async () => ({ ok: true, url: 'https://example.com/x', key: o.key !== false, signed: true, ...(o.number ? { number: o.number } : {}) })
        R.waConnect = async () => ({ ok: true, numbers: [{ phone: '+17325550100', state: 'active', linked: true }], profile: 'x' })
        R.waForms = async (sub) => { window.__asked.push(!!sub); if (sub) window.__sentForms = true; const s = window.__sentForms ? 'pending' : o.forms; return { ok: true, forms: ['reply', 'po', 'check', 'ask', 'update', 'night', 'photos', 'remind', 'happened'].map((key) => ({ key, name: 'x', status: Array.isArray(s) ? (s.includes(key) ? 'rejected' : 'approved') : s, ...(Array.isArray(s) && s.includes(key) ? { why: 'Too many variables' } : {}) })) } }
        S.commit((x) => { if (o.hand) delete x.rules.waSoft; else x.rules.waSoft = true; x.notices = x.notices.filter((n) => !n.wa); if (o.used !== false) x.notices.unshift({ id: 'wa.1', text: 'x', when: 'Just now', kind: 'field', unread: false, wa: { from: '+17325550177', to: '+17325550100', us: '+17325550100', body: 'Hi', at: new Date(Date.now() - (o.days || 0) * 864e5).toISOString(), done: true } }) }, undefined, { undo: false })
      }, o); await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/waforms-ui.tsx`); await m.loadForms({ force: true }) }, APP)
      await st(p, (s) => s.go({ page: 'today' })); await p.waitForTimeout(200); await st(p, (s) => s.go({ page: 'settings' })); await p.waitForTimeout(500); await p.locator('button:has-text("Connections"):visible').first().click(); await p.waitForTimeout(700)
      await p.evaluate(() => document.querySelector('[data-wa-card]').scrollIntoView({ block: 'center' })); await p.waitForTimeout(150)
    }
    const card = () => p.evaluate(() => { const c = document.querySelector('[data-wa-card]'); return { on: c.dataset.waCard, says: c.querySelector('[data-wa-connected]')?.innerText.trim(), good: c.querySelector('[data-wa-connected]')?.dataset.waConnected, meta: c.querySelector('[data-wa-meta]')?.dataset.waMeta, buttons: [...c.querySelectorAll('button')].filter((x) => x.dataset.variant).map((x) => x.innerText.trim()), whose: [...c.querySelectorAll('[data-wa-who-row]')].length, auto: [...c.querySelectorAll('[data-wa-auto-row]')].map((r) => [r.dataset.waAutoRow, r.querySelector('[role=switch],button')?.getAttribute('aria-checked') === 'true']), steps: !!c.querySelector('[data-wa-steps]'), wide: c.scrollWidth <= c.clientWidth + 1 } })
    const more = async (sel) => { await p.click('[data-wa-more]'); await p.waitForTimeout(200); if (sel) { await p.click(sel); await p.waitForTimeout(400) } }, noAsk = async (when) => is(`${w}: ${when}: nothing about an approval, and nobody was asked`, [await p.locator('[data-wa-card]').innerText().then((t) => /approv|meta/i.test(t)), await p.locator('[data-wa-forms-send], [data-wa-meta], [data-wa-approve]').count(), await p.evaluate(() => window.__asked.length)], [false, 0, 0])
    /* ---- the way it is: read, and sent by hand */
    await go({ forms: 'none', hand: true }); let c = await card()
    is(`${w}: read: it says so, and with which number`, [c.on, c.says, await p.locator('[data-wa-card]').innerText().then((t) => /\(732\) 555-0100/.test(t))], ['hand', 'Reading', true]); is(`${w}: in a few words, and when the last one came`, (await p.innerText('[data-wa-hand-words]')).replace(/\s+/g, ' '), (t) => /^Tile OS reads what comes in and makes the to-dos\. The last one came (today, \d+:\d\d [AP]M|\w{3} \d+)\. What you send goes from your own WhatsApp, with one press\.$/.test(t))
    is(`${w}: whose phone rings, and nothing that goes by itself`, [c.whose, c.auto, c.buttons, c.wide], [3, [], [], true]); await noAsk('read'); await shot(p, `waset-${size}-1`)
    await more('[data-wa-see-try]'); await p.fill('[data-wa-try-text]', 'Need 4 bags of grout'); await p.click('[data-wa-try-send]'); await p.waitForTimeout(400); is(`${w}: a message to try it, and nothing went out`, await st(p, (s) => s.notices.filter((n) => /^wa\.try/.test(n.id)).length), 1)
    await more('[data-wa-see-steps]'); await p.click('[data-wa-connect]'); await p.waitForTimeout(300); is(`${w}: how it’s connected, and again. It’s still by hand`, [/\(732\) 555-0100 is connected/.test(await p.textContent('[data-wa-number]')), await st(p, (s) => s.rules.waSoft ?? null)], [true, null]); await shot(p, `waset-${size}-2-steps`); await p.keyboard.press('Escape'); await p.waitForTimeout(300)
    /* nothing for days: it says since when */
    await go({ forms: 'none', hand: true, days: 12 }); c = await card(); is(`${w}: nothing came for days: since when`, [c.says, c.good], [c.says, '0']); is(`${w}: …in words`, c.says, (t) => /^Nothing since \w+ \d+$/.test(t.replace(/\s+/g, ' ')))
    /* never connected */
    await go({ forms: 'none', hand: true, used: false }); c = await card(); is(`${w}: not read: he presses send, and nothing to set up`, [c.says ?? null, c.whose, /You press send\. Nothing to set up\./.test(await p.locator('[data-wa-card]').innerText())], [null, 0, true]); await more(); is(`${w}: connecting it is under ···`, (await p.locator('[role=menuitem]').allInnerTexts()).map((x) => x.trim()), ['Connect the number']); await p.keyboard.press('Escape'); await p.waitForTimeout(250); await shot(p, `waset-${size}-3`)
    /* ---- answering from Tile OS: asked first */
    await go({ forms: 'none', hand: true }); const sw = '[data-wa-soft] [role=switch]'; is(`${w}: answering from Tile OS: off, right on the card`, [await p.locator(sw).getAttribute('aria-checked'), (await p.innerText('[data-wa-soft]')).replace(/\s+/g, ' ')], ['false', 'Answer from Tile OS Whoever wrote in the last day. Anyone else gets it from your own WhatsApp, with one press.']); await p.click(sw); await p.waitForTimeout(350); is(`${w}: answering from Tile OS: it asks`, (await p.innerText('[data-sure]')).replace(/\s+/g, ' '), 'Answer from Tile OS? Meta has to verify the company first. If WhatsApp doesn’t let one out, it says so, and you send it with one press. Cancel Turn it on'); await shot(p, `waset-${size}-4`)
    await p.click('[data-sure-no]'); await p.waitForTimeout(250); is(`${w}: Cancel: by hand`, await st(p, (s) => s.rules.waSoft ?? null), null); await p.click(sw); await p.waitForTimeout(300); await p.click('[data-sure-yes]'); await p.waitForTimeout(500); c = await card()
    is(`${w}: on: connected`, [await st(p, (s) => s.rules.waSoft), c.on, c.says, c.whose], [true, 'on', 'Connected', 3]); is(`${w}: only what needs no approval can go by itself, and it’s off`, c.auto, [['which', false]]); await noAsk('connected'); await shot(p, `waset-${size}-5`)
    await more(); is(`${w}: ···`, (await p.locator('[role=menuitem]').allInnerTexts()).map((x) => x.trim()), ['Try a message', 'How it’s connected']); await p.keyboard.press('Escape'); await p.waitForTimeout(250); is(`${w}: the same switch, on`, await p.locator(sw).getAttribute('aria-checked'), 'true'); await p.click(sw); await p.waitForTimeout(400); is(`${w}: by hand again`, [await st(p, (s) => s.rules.waSoft ?? null), (await card()).on], [null, 'hand'])
    /* ---- connected, and WhatsApp stopped it; no key */
    await go({ forms: 'none', number: { phone: '+17325550100', ok: false, word: 'In review at WhatsApp' } }); c = await card(); is(`${w}: WhatsApp is looking at the number: it says so`, [c.says, c.good], ['In review at WhatsApp', '0']); await shot(p, `waset-${size}-6`)
    await p.evaluate(() => { window.__REAL.waSetup = async () => ({ ok: true, url: 'x', key: false, signed: false }) }); await go({ forms: 'none', used: false, key: false }); c = await card(); is(`${w}: not connected yet: the steps, and nothing else`, [c.on, c.steps, c.whose, c.auto.length], ['off', true, 0, 0])
    is(`${w}: no errors`, p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
