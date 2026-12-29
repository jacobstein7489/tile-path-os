/* the way he does it: a PO from an estimate, and a job filmed on the phone — each screen's own words */
const { start, open, seedQb, openWin, st, shot } = require('./lib.cjs')
const words = (p) => p.evaluate(() => { const d = [...document.querySelectorAll('[role="dialog"]')].at(-1) || document.querySelector('main') || document.body; return [...d.querySelectorAll('button, [role="menuitem"], a')].filter((x) => x.offsetParent && x.innerText.trim()).map((x) => x.innerText.replace(/\s+/g, ' ').trim()).slice(0, 40) })
;(async () => { const b = await start()
  for (const size of ['desk', 'phone']) { const p = await open(b, size); await seedQb(p)
    await p.evaluate(() => window.__store.getState().go({ page: 'estimates' })); await p.waitForTimeout(700); await shot(p, `go-${size}-1`)
    const row = p.getByText('48 Harbor Lane').first(); await row.click(); await p.waitForTimeout(700); await shot(p, `go-${size}-2`); console.log(size, 'estimate:', JSON.stringify(await words(p)))
    const po = p.getByRole('button', { name: /PO/ }).last(); if (await po.count()) { await po.click(); await p.waitForTimeout(700); await shot(p, `go-${size}-3`); console.log(size, 'after PO:', JSON.stringify(await words(p))) }
    console.log(p.errs.slice(0, 2)); await p.context().close() }
  const p = await open(b, 'phone'); await shot(p, 'go-phone-today'); console.log('today:', JSON.stringify(await words(p)))
  const job = await st(p, (s) => Object.values(s.jobs).find((j) => j.stage === 'installation' && !j.hold)?.id)
  await openWin(p, { t: 'visit', jobId: job }); await shot(p, 'go-phone-visit'); console.log('visit:', JSON.stringify(await words(p)))
  await p.evaluate(() => window.__store.getState().closeAll()); await openWin(p, { t: 'daily', jobId: job }); await shot(p, 'go-phone-daily'); console.log('daily:', JSON.stringify(await words(p)))
  await b.close() })()
