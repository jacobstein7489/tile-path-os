/* (Jan 1, 11:41) what the site manager can do since then: his pages, adding people and jobs, a job's details and status, POs with no
   customer's price anywhere; and his phone has them. Phone and computer */
const { start, open, openWin, st, seedQb, is, done, APP } = require('./lib.cjs')
const V = (q) => `${q}:visible`
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size), T = (x) => `${size}: ${x}`; await seedQb(p); await p.evaluate((a) => { window.__APP = a }, APP)
    /* his list of pages was kept before: what he got since is added to it, and an unticked one stays off */
    await p.evaluate(() => window.__store.getState().commit((s) => { s.access = { ...s.access, site: ['today', 'projects', 'upcoming', 'tile', 'subs', 'profit'] }; s.role = 'site' }, undefined, { undo: false })); await p.waitForTimeout(300)
    const menu = async () => { if (size === 'desk') return p.locator('[data-menu-item]').evaluateAll((l) => l.map((x) => x.dataset.menuItem)); await p.click('button:has-text("More"):visible >> nth=-1'); await p.waitForTimeout(250); const t = await p.locator('[role=menuitem]').allInnerTexts(); await p.keyboard.press('Escape'); await p.waitForTimeout(200); return t.map((x) => x.split('\n')[0]) }
    is(T('his menu: contacts and purchase orders too'), await menu(), (l) => size === 'desk' ? ['contacts', 'pos', 'projects', 'tile'].every((k) => l.includes(k)) && !l.includes('money') && !l.includes('estimates') : l.includes('Contacts') && !l.includes('Billing'))
    await p.evaluate(() => { const S = window.__store; S.getState().commit((s) => { s.role = 'owner' }, undefined, { undo: false }) })
    await p.evaluate(async () => { const m = await import('/@fs' + window.__APP + '/src/tileos/features/team.ts'); m.setAccess('site', 'designers', false) })
    is(T('unticked in Settings: off for him, the rest stays'), await p.evaluate(async () => { const m = await import('/@fs' + window.__APP + '/src/tileos/data/model.ts'); return m.ACCESS.site }), (l) => !l.includes('designers') && l.includes('clients') && l.includes('pos'))
    await p.evaluate(async () => { const m = await import('/@fs' + window.__APP + '/src/tileos/features/team.ts'); m.setAccess('site', 'designers', true) }); await st(p, (s) => s.commit((x) => { x.role = 'site' }, undefined, { undo: false })); await p.waitForTimeout(250)

    /* an installer: added, and changed */
    await p.evaluate(() => window.__store.getState().go({ page: 'subs' })); await p.waitForTimeout(400); await p.click(V('button:has-text("New installer")')); await p.waitForTimeout(350)
    await p.fill('[role=dialog] input >> nth=0', 'Marco'); await p.locator('[role=dialog] button:has-text("Add the installer")').click(); await p.waitForTimeout(500)
    const marco = await p.evaluate(() => { const s = window.__store.getState(); return s.team.find((m) => m.first === 'Marco')?.key || (s.crews || []).find?.((c) => /Marco/.test(c.name || ''))?.crew || '' }); is(T('an installer: added'), !!marco, true)
    await st(p, (s) => s.closeAll()); await openWin(p, { t: 'sub', id: 'philip' }); is(T('and his details can be changed'), await p.locator('[role=dialog] button[aria-label^="Edit"], [role=dialog] button[aria-label^="Change"]').count(), (n) => n > 0); await st(p, (s) => s.closeAll()); await p.waitForTimeout(200)

    /* a customer: the people and their jobs; what they pay isn't there */
    await p.evaluate(() => window.__store.getState().go({ page: 'clients' })); await p.waitForTimeout(400)
    is(T('customers: nobody’s balance'), await p.locator('main').innerText(), (t) => !/Owe us|collect|\$/.test(t) && /With open work/.test(t))
    await openWin(p, { t: 'customer', id: await st(p, (s) => s.jobs['119'].clientId) }); is(T('a customer’s window: no money on it'), await p.locator('[role=dialog]').last().innerText(), (t) => !/\$|Billing|Estimates|Invoiced|Under contract/i.test(t) && /People/.test(t)); await st(p, (s) => s.closeAll()); await p.waitForTimeout(200)

    /* a job: edit, no contract amount; off hold in one tap */
    await st(p, (s) => s.commit((x) => { x.jobs['118'].hold = { reason: 'Waiting for material', since: 'Dec 24', by: 'ys' } }, undefined, { undo: false }))
    await openWin(p, { t: 'job', id: '118' }); await p.click(V('[data-off-hold]')); await p.waitForTimeout(350)
    is(T('off hold: one tap, back to where it was'), await st(p, (s) => [!!s.jobs['118'].hold, s.jobs['118'].stage]), [false, 'installation']); is(T('the button is gone with it'), await p.locator(V('[data-off-hold]')).count(), 0)
    await st(p, (s) => s.closeAll()); await openWin(p, { t: 'editproject', id: '118' }); is(T('edit: where it stands, its people; not the contract'), await p.locator('[role=dialog]').last().innerText(), (t) => /Where it stands/.test(t) && /Designer/.test(t) && !/Contract/.test(t)); await st(p, (s) => s.closeAll()); await p.waitForTimeout(200)

    /* POs: what the installer's paid, never what the customer pays */
    await p.evaluate(() => { const L = (n, rate) => ({ room: 'Hall', item: 'Floor Tile Install', itemId: 'q-floor', n, qty: `${n} SF`, rate, amount: n * rate }); window.__store.getState().commit((s) => { s.ipos = [{ id: 'PO-9301', jobId: 'harbor', crew: 'philip', status: 'Rejected', reason: 'Too far', date: 'Dec 28', lines: [L(100, 4), L(50, 6)], changes: [], log: [], ests: ['e1'] }, ...s.ipos] }, undefined, { undo: false }) })
    await openWin(p, { t: 'ipo', id: 'PO-9301' }); const dollars = (t) => (t.match(/\$[\d,.]+/g) || []), win = () => p.locator('[role=dialog]').last().innerText()
    is(T('a PO he opens: his pay, and no estimate price'), await win(), (t) => dollars(t).includes('$700') && !/52,020|% of/.test(t)); is(T('what’s next on it: him again, or someone else'), [await p.locator(V('[data-ipo-redo]')).innerText(), await p.locator(V('[data-ipo-next]')).innerText()], ['Send to Philip again', 'Pick another installer'])
    await p.click(V('[data-ipo-next]')); await p.waitForTimeout(600); is(T('someone else: each one’s pay, no percent of the estimate, no discount'), [await win(), await p.locator('[data-cut-open], [data-cut]').count()], ([t, n]) => !/52,020|%/.test(t) && n === 0)
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(200)

    /* New: what he adds */
    await openWin(p, { t: 'new' }); const more = p.locator(V('[role=dialog] button:has-text("Everything else")')); if (await more.count()) { await more.click(); await p.waitForTimeout(300) }
    is(T('New: a project, a repair, a customer, an installer'), await win(), (t) => ['New project', 'New repair', 'New client', 'New installer'].every((x) => t.includes(x)) && !/Payment|Change order/.test(t)); await st(p, (s) => s.closeAll())
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); done()
})().catch((e) => { console.error(e); process.exit(1) })
