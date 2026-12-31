/* (Dec 29, 18:54) the customer, the designer, the tile store, the installer, pressed on the project: WhatsApp, Call, Email; Change under them */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const T = (x) => `${size}: ${x}`, desk = size === 'desk', p = await open(b, size, { scale: desk ? 1 : 2 })
    await p.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null } })
    await p.evaluate(() => window.__store.getState().commit((s) => {
      const j = s.jobs['119'], c = s.clients[j.clientId]
      Object.assign(c, { phone: '(732) 555-0110', email: 'office@example.com', contacts: [{ name: 'Moe Sample', role: 'Super', phone: '(732) 555-0111', email: '' }] })
      s.designers[0].phone = '(732) 555-0120'; s.designers[0].email = 'studio@example.com'; s.designers[0].contact = 'Lead designer'; j.designerId = s.designers[0].id
      const sup = s.suppliers.find((x) => x.name === 'Best Tile') || s.suppliers[0]; j.tileStore = sup.name; sup.phone = '(732) 555-0130'; sup.email = 'orders@example.com'; sup.contact = 'Dina'
    }))
    await openWin(p, { t: 'job', id: '119' }); await p.waitForTimeout(500)
    const facts = async () => { if (!desk && !(await p.locator('[data-project-client]:visible').count())) { await p.locator('button:visible', { hasText: 'Details' }).first().click(); await p.waitForTimeout(300) } }
    const card = async (m) => { await facts(); await p.locator(`[data-project-${m}]:visible`).click(); await p.waitForTimeout(350) }
    const read = () => p.evaluate(() => { const c = document.querySelector('[data-who-card]'); return c && { kind: c.dataset.whoCard, name: c.querySelector('[data-who-name]').innerText, people: [...c.querySelectorAll('[data-who-person]')].map((e) => [e.dataset.whoPerson, e.querySelector('[data-who-number]')?.innerText, [...e.querySelectorAll('button, a')].map((x) => x.innerText.trim()).join()]), open: c.querySelector('[data-who-open]')?.innerText.trim(), change: c.querySelector('[data-who-change]')?.innerText.trim(), cut: c.scrollWidth - c.clientWidth, tall: [...c.querySelectorAll('[data-who-person] button, [data-who-person] a')].map((x) => Math.round(x.getBoundingClientRect().height)).filter((h, i, l) => l.indexOf(h) === i) } })
    await card('client'); await shot(p, `who-${size}-customer`)
    is(T('the customer: a person at a time, how to reach each'), await read(), (x) => x.kind === 'customer' && JSON.stringify(x.people) === JSON.stringify([['Moe Sample', '(732) 555-0111', 'WhatsApp,Call'], ['Office', '(732) 555-0110', 'WhatsApp,Call,Email']]) && x.change === 'Change the customer' && /^Open /.test(x.open) && x.cut <= 0 && x.tall.length === 1 && (desk || x.tall[0] >= 44))
    is(T('Call: his number'), await p.locator('[data-who-call]').first().getAttribute('href'), 'tel:7325550111')
    await p.locator('[data-who-wa]').first().click(); await p.waitForTimeout(500)
    is(T('WhatsApp: the job’s chat when he’s on it, else his own'), await p.evaluate(() => { const m = window.__store.getState().modals.at(-1); return m.t === 'chat' ? 'chat' : window.__opened.at(-1) || 'nothing' }), (x) => x === 'chat' || (size === 'phone' ? /^https:\/\/wa\.me\/1732555011[01]/ : /^https:\/\/web\.whatsapp\.com\/send\?phone=1732555011[01]/).test(x)); await shot(p, `who-${size}-wa`)
    await p.evaluate(() => { const s = window.__store.getState(); while (s.modals && window.__store.getState().modals.length > 1) window.__store.getState().close() }); await p.waitForTimeout(400)
    await card('designer'); await shot(p, `who-${size}-designer`); is(T('the designer'), await read(), (x) => x.kind === 'designer' && x.people.length === 1 && x.people[0][2] === 'WhatsApp,Call,Email' && x.change === 'Change the designer')
    await p.locator('[data-who-wa]').click(); await p.waitForTimeout(300); is(T('WhatsApp the designer: his own chat, on this phone'), await p.evaluate(() => window.__opened.at(-1)), (x) => (size === 'phone' ? /^https:\/\/wa\.me\/17325550120/ : /^https:\/\/web\.whatsapp\.com\/send\?phone=17325550120/).test(x || ''))
    /* change: the list, right there */
    await card('designer'); await p.locator('[data-who-change]').click(); await p.waitForTimeout(350); await shot(p, `who-${size}-change`); is(T('Change: the list of designers'), await p.locator('[role=option]').count(), (n) => n >= 3)
    await p.locator('[role=option]').filter({ hasText: await st(p, (s) => s.designers[1].name) }).click(); await p.waitForTimeout(400); is(T('picked: he’s the designer'), await st(p, (s) => s.jobs['119'].designerId === s.designers[1].id), true)
    await p.keyboard.press('Escape'); await p.waitForTimeout(300)
    if (!(await p.locator('[data-project-window], [data-project-facts]').count())) await openWin(p, { t: 'job', id: '119' })
    await card('store'); await shot(p, `who-${size}-store`); is(T('the tile store: who to ask for'), await read(), (x) => x.kind === 'store' && x.people[0][0] === 'Dina' && x.people[0][1] === '(732) 555-0130' && x.change === 'Change the tile store'); await p.keyboard.press('Escape'); await p.waitForTimeout(300)
    await card('installer'); await shot(p, `who-${size}-installer`); is(T('the installer'), await read(), (x) => x.kind === 'crew' && x.change === 'Change the installer'); await p.keyboard.press('Escape'); await p.waitForTimeout(300)
    /* another customer */
    await card('client'); await p.locator('[data-who-change]').click(); await p.waitForTimeout(350); const other = await st(p, (s) => Object.values(s.clients).find((c) => c.id !== s.jobs['119'].clientId).name); await p.locator('input:visible').last().fill(other); await p.waitForTimeout(250); await p.locator('[role=option]').first().click(); await p.waitForTimeout(400)
    is(T('another customer: on the job, and written down'), await st(p, (s) => [s.jobs['119'].client, s.hist['119'][0].title]), [other, `Customer: ${other}`]); await shot(p, `who-${size}-changed`)
    /* nobody's number yet */
    await p.evaluate(() => window.__store.getState().commit((s) => { const c = s.clients[s.jobs['119'].clientId]; c.phone = ''; c.email = ''; c.contacts = []; c.more = []; s.jobs['119'].contacts = [] })); await p.keyboard.press('Escape'); await p.waitForTimeout(300)
    await card('client'); await shot(p, `who-${size}-none`); is(T('no phone or email yet: add it'), await p.locator('[data-who-none] [data-who-add]').count(), 1); await p.locator('[data-who-add]').click(); await p.waitForTimeout(400); is(T('Add it: his form'), await st(p, (s) => s.modals.at(-1).t), 'jobcontact')
    await p.evaluate(() => window.__store.getState().closeAll()); await openWin(p, { t: 'job', id: '118', tab: 'people' }); await p.waitForTimeout(500); await shot(p, `who-${size}-people`)
    is(T('People: WhatsApp, Call, Email by each'), await p.evaluate(() => [...document.querySelectorAll('[data-contacts] a[href^="tel:"]')].filter((e) => e.getClientRects().length).every((e) => e.parentElement.querySelector('[data-reach-wa], [title="Message on this project"]'))), true)
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1800)); process.exit(2) })
