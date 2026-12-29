/* (Dec 29, 10:37, Jacob: "no, not there") "Send to David" is on a PO whoever was put in as the one who approves it before */
const { start, open, seedQb, openWin, st, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) for (const [name, had] of [['nobody set', undefined], ['himself, by key', { name: 'Yaakov', key: 'ys', email: 'me@example.com' }], ['himself, typed', { name: 'Jacob', email: 'me@example.com' }], ['David, with his email', { name: 'David', email: 'david@example.com' }]]) {
    const p = await open(b, size); await seedQb(p)
    await p.evaluate((had) => { const s = window.__store.getState(); s.commit((x) => { if (had) x.rules.poCheck = had; else delete x.rules.poCheck; x.rules.crewRates.philip['q-niche'] = 100 }, undefined, { undo: false }) }, had)
    await openWin(p, { t: 'book', jobId: 'harbor', crew: 'philip', ests: ['e1'] })
    is(`${size}, ${name}: the button is there`, await p.locator('[data-book-check]:visible').allTextContents(), ['Send to David'])
    if (await p.locator('[data-book-check]:visible').count()) {
      await p.click('[data-book-check]:visible'); await p.waitForTimeout(500)
      is(`${size}, ${name}: it goes to David`, await p.textContent('[data-sendpo-go]'), 'Send to David')
      is(`${size}, ${name}: with his email, never the one from the try`, await p.evaluate(() => document.querySelector('[data-sendpo-way=mail]').textContent.includes('me@example.com')), false)
      if (had && had.name === 'David') is(`${size}: David’s own email is kept`, await p.evaluate(() => document.querySelector('[data-sendpo-way=mail]').textContent.includes('david@example.com')), true)
    }
    /* his number typed there is his, and it goes to him with it */
    if (await p.locator('[data-sendpo-go]').count()) {
      const edit = p.locator('[data-sendpo-way=wa]:visible [data-sendpo-edit]'); if (await edit.count()) await edit.click()
      await p.fill('[data-sendpo-way=wa]:visible input', '7325550188'); await p.waitForTimeout(120); await p.click('[data-sendpo-go]'); await p.waitForTimeout(500)
      const m = await p.evaluate(async (APP) => { const k = await import(`/@fs${APP}/src/tileos/features/pocheck.ts`); const s = window.__store.getState(); return k.checkerOf(s) }, process.env.APP)
      is(`${size}, ${name}: with David, at the number typed`, [await st(p, (s) => s.ipos.find((y) => y.jobId === 'harbor')?.check?.who), m.name, m.phone, m.email || ''], ['David', 'David', '(732) 555-0188', had && had.name === 'David' ? 'david@example.com' : ''])
    }
    is(`${size}, ${name}: no errors`, p.errs, [])
    await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
