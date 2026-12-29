const { start, open, st, shot, openWin } = require('./lib.cjs')
;(async () => { const b = await start(); const p = await open(b, 'desk', { scale: 2 }); await openWin(p, { t: 'job', id: '119', tab: 'progress' }); await p.waitForTimeout(400); await shot(p, 'him-project'); await p.context().close()
  const q = await open(b, 'phone', { scale: 2 }); await shot(q, 'him-p1'); await openWin(q, { t: 'job', id: '119', tab: 'progress' }); await shot(q, 'him-p2'); await b.close() })()
