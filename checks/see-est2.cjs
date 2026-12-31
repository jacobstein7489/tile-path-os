/* Pictures: an estimate opened (pending, approved, by floor), and one being written */
const { start, open, seedQb, openWin, st, shot, APP } = require('./lib.cjs')
;(async () => {
  const b = await start(), tag = process.env.TAG || 'new'
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size); await seedQb(p)
    await openWin(p, { t: 'qbest', id: 'e1' }); await p.waitForTimeout(500); await shot(p, `est2-${tag}-${size}-1`)
    await st(p, (s) => s.closeAll()); await openWin(p, { t: 'qbest', id: 'e4' }); await p.waitForTimeout(500); await shot(p, `est2-${tag}-${size}-2`)
    /* by floor */
    await st(p, (s) => s.closeAll())
    await p.evaluate(async (APP) => { const R = window.__REAL, was = R.qb.estimates; R.qb.estimates = async () => { const r = await was(); return { ...r, estimates: r.estimates.map((e) => { if (e.id !== 'e1') return e; const at = (n) => ({ item: '-', desc: n, amount: 0, qty: 1 }), ls = [...e.lines], k = ls.findIndex((l) => /BASEMENT/.test(l.desc)), g = ls.findIndex((l) => /GIRLS/.test(l.desc)); return { ...e, lines: [at('1ST FLOOR'), ...ls.slice(0, g), at('2ND FLOOR'), ...ls.slice(g, k), at('BASEMENT'), ...ls.slice(k)] } }) } }; const m = await import(`/@fs${APP}/src/tileos/features/qbscope.ts`); await m.qbEstimatesAll(true); window.dispatchEvent(new Event('tileos:qb-marked')) }, APP)
    await openWin(p, { t: 'qbest', id: 'e1' }); await p.waitForTimeout(500); await shot(p, `est2-${tag}-${size}-3`)
    await p.close()
  }
  await b.close()
})().catch((e) => { console.log(String(e).slice(0, 600)); process.exit(1) })
