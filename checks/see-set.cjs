const { start, open, st, shot } = require('./lib.cjs')
;(async () => { const b = await start()
  for (const size of ['desk', 'phone']) { const p = await open(b, size, { scale: 1 })
    await p.evaluate(() => { const R = window.__REAL; R.admin = true; R.cloud = true; R.waForms = async () => ({ ok: true, forms: ['reply', 'po', 'check', 'ask', 'update', 'night', 'photos', 'remind', 'happened'].map((key) => ({ key, name: 'x', status: key === 'reply' ? 'approved' : 'none' })) }); R.wa = R.wa || {} })
    await st(p, (s) => s.go({ page: 'settings' })); await p.waitForTimeout(500); await p.locator('button:text-is("Connections")').first().click(); await p.waitForTimeout(900); await shot(p, `set-${size}-1`); const c = p.locator('[data-wa-forms-send]'); console.log('send button', await c.count()); if (await c.count()) { await c.scrollIntoViewIfNeeded(); await p.waitForTimeout(200); await shot(p, `set-${size}-2`) }
    console.log(size, await p.evaluate(() => [...document.querySelectorAll('main button, main a, [data-page] button')].map((x) => x.innerText.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 60).join(' | ')))
    await p.context().close() }
  await b.close() })()
