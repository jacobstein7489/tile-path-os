const { start, open, shot, st, seedQb } = require('./lib.cjs')
;(async () => { const b = await start(); for (const size of ['desk', 'phone']) { const p = await open(b, size); await p.evaluate(() => window.__store.getState().go({ page: 'reports' })); await p.waitForTimeout(900); await shot(p, `reps-${size}`); console.log(size, p.errs.slice(0, 3)); await p.context().close() } await b.close() })()
