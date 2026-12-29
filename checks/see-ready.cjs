const { start, open, openWin, st, shot } = require('./lib.cjs')
;(async () => { const b = await start()
  const p = await open(b, 'desk', { scale: 2 }); await openWin(p, { t: 'job', id: '118', tab: 'progress' }); await p.waitForTimeout(500); await shot(p, 'ready-job'); await st(p, (s) => s.closeAll()); await p.waitForTimeout(400); await shot(p, 'ready-today'); await p.context().close()
  const q = await open(b, 'phone', { scale: 2 }); await openWin(q, { t: 'job', id: '118' }); await q.click('[data-project-details]'); await q.waitForTimeout(400); await shot(q, 'ready-phone'); await b.close() })()
