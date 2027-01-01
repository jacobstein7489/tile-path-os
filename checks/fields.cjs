/* (Dec 29, 10:16, Jacob: "I like everything is 1 row, nice, clean. It's missing designer… If there isn't, then keep it empty, but display the fields") the project's fields, and one line on top of each part */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
const NAMES = ['Customer', 'Designer', 'Tile store', 'Estimate', 'Installer', 'PO', 'Dates']
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: size === 'phone' ? 2 : 1 }), facts = '[data-project-facts]:visible'
    const at = async (id, tab) => { await st(p, (s) => s.closeAll()); await openWin(p, { t: 'job', id, tab }); if (size === 'phone') { is(T(`${id}: the fields wait under Details`), await p.locator(facts).count(), 0); await p.click('[data-project-details]'); await p.waitForTimeout(250) } }
    const read = () => p.locator(facts).evaluate((d) => ({ names: [...d.querySelectorAll('dt')].map((x) => x.innerText), vals: [...d.querySelectorAll('dd')].map((x) => x.innerText.trim()), x: new Set([...d.querySelectorAll('dd')].map((x) => Math.round(x.getBoundingClientRect().left))).size, h: Math.max(...[...d.querySelectorAll('dd')].map((x) => x.getBoundingClientRect().height)), end: d.getBoundingClientRect().bottom }))
    for (const id of ['118', '114']) {
      await at(id); const r = await read()
      is(T(`${id}: every field, always`), r.names, NAMES); is(T(`${id}: one row each, one straight column`), [r.x, r.h <= (size === 'phone' ? 40 : 27)], [1, true])
      if (size === 'desk') is(T(`${id}: all of them on his screen, nothing to scroll`), r.end <= await p.evaluate(() => document.querySelector('[data-project-side]').getBoundingClientRect().bottom), true)
      else is(T(`${id}: nothing wider than the phone`), await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
      if (id === '114') is(T('the empty ones say Add'), [r.vals[1], r.vals[4], r.vals[5]], ['Add', 'Add', 'Add'])
      await shot(p, `fields-${size}-${id}`)
    }
    /* filled in right there */
    await p.click(`${facts} [data-project-designer]`); await p.waitForTimeout(300); await p.locator('[role=option]').filter({ hasNotText: 'No designer' }).first().click(); await p.waitForTimeout(350)
    const d = await st(p, (s) => s.jobs['114'].designerId || s.jobs['114'].designer || ''); is(T('Designer: picked right there'), [!!d, (await read()).vals[1] !== 'Add'], [true, true])
    await p.click(`${facts} [data-project-installer]`); await p.waitForTimeout(400); is(T('Installer: opens to pick him'), await st(p, (s) => s.modals.at(-1).t), 'installerwin'); await st(p, (s) => s.close()); await p.waitForTimeout(200)
    await p.click(`${facts} [data-project-po]`); await p.waitForTimeout(500); is(T('PO: none yet, it’s made there'), await st(p, (s) => [s.modals.at(-1).t, s.modals.at(-1).jobId]), ['book', '114']); await st(p, (s) => s.close()); await p.waitForTimeout(200)
    await at('118'); await p.click(`${facts} [data-project-po]`); await p.waitForTimeout(400); is(T('PO: there is one, it opens'), await st(p, (s) => s.modals.at(-1).t), 'ipo'); await st(p, (s) => s.close()); await p.waitForTimeout(200)
    await p.click(`${facts} [data-project-client]`); await p.waitForTimeout(400); is(T('Customer: how to reach him, his page, another one'), await p.evaluate(() => [document.querySelectorAll('[data-who-card=customer]').length, !!document.querySelector('[data-who-change=customer]')]), [1, true]); await p.click('[data-who-open]'); await p.waitForTimeout(400); is(T('Customer: opens'), await st(p, (s) => s.modals.at(-1).t), 'customer'); await st(p, (s) => s.close())
    /* one line on top of each part */
    for (const [tab, name] of [['stands', 'To do'], ['progress', 'Progress'], ['photos', 'Photos'], ['scope', 'Scope of work'], ['tiles', 'Tile and materials'], ['files', 'Documents'], ['billing', 'Billing'], ['people', 'People']]) {
      await st(p, (s) => s.closeAll()); await openWin(p, { t: 'job', id: '118', tab: tab === 'stands' ? undefined : tab }); await p.waitForTimeout(200)
      if (size === 'desk') {
        const one = await p.evaluate(() => { const c = (e) => { const r = e.getBoundingClientRect(); return Math.round(r.top + r.height / 2) }, h = document.querySelector('[data-stands-head]'), t = h.querySelector('[data-part-title]'), x = h.querySelector('[data-close]'), btn = [...h.querySelectorAll('button')].map(c); return [t.innerText, Math.abs(c(t) - c(x)) <= 2, btn.every((y) => Math.abs(y - c(x)) <= 2), [...document.querySelectorAll('[data-board-tab] [data-tab-bar-buttons]')].length] })
        is(T(`${name}: its name, its buttons and the ✕ on one line, once`), one, [name, true, true, 0])
      } else is(T(`${name}: nothing wider than the phone`), await p.evaluate(() => { const e = document.querySelector('[data-board-tab]'); return e.scrollWidth <= e.clientWidth }), true)
      is(T(`${name}: “Waiting on the GC” isn’t said on top of it`), await p.locator('[data-gc-line]').count(), 0)
    }
    /* Progress: how far it is once; an update a row */
    await st(p, (s) => s.closeAll()); await openWin(p, { t: 'job', id: '118', tab: 'progress' })
    is(T('51% is said once'), await p.evaluate(() => (document.querySelector('[role=dialog]').innerText.match(/\b51%/g) || []).length), 1)
    is(T('an update is one row'), await p.locator('[data-update-line-words]').evaluateAll((l) => l.map((x) => x.getBoundingClientRect().height <= 26)), [true, true])
    /* the site manager: no money */
    await p.evaluate(() => { const s = window.__store.getState(); s.closeAll(); (s.setRole || ((r) => window.__store.setState({ role: r })))('site') }); await p.waitForTimeout(300); await openWin(p, { t: 'job', id: '118' }); if (size === 'phone') { await p.click('[data-project-details]'); await p.waitForTimeout(250) }
    is(T('the site manager: his installer’s PO, and no estimate'), (await read()).names, NAMES.filter((n) => !['Estimate'].includes(n)))
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1200)); process.exit(2) })
