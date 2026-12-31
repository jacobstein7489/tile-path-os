const { start, open, seedQb, openWin } = require('./lib.cjs')
;(async () => {
  const b = await start(), V = (x) => `${x}:visible`
  for (const size of ['desk', 'wide', 'ipad', 'phone']) {
    const p = await open(b, size, { scale: 1 }); await seedQb(p); await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(400)
    console.log(size, JSON.stringify(await p.evaluate(() => {
      const mid = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left * 10) / 10, Math.round((r.top + r.height / 2) * 10) / 10, Math.round(r.right * 10) / 10, Math.round(r.height * 10) / 10] }
      const vis = (s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length)
      const x = vis('[role=dialog] [aria-label=Close]')[0]
      const tools = vis('[data-po-tools] button').map(mid)
      const row = vis('[data-po-line]')[0], cells = [...row.querySelectorAll('input, textarea, [data-po-sold]')].filter((e) => e.getClientRects().length).map((e) => [e.getAttribute('aria-label') || 'sold', ...mid(e)])
      return { close: x && mid(x), who: vis('[data-po-who]').map(mid), tools, cells, rowH: mid(row)[3], sum: vis('[data-ipo-total]').map(mid), band: vis('[data-po-room]').map(mid)[0], areaSum: vis('[data-po-area-sum]').map(mid)[0], sold: vis('[data-po-area-sold]').map(mid)[0], soldTotal: vis('[data-po-sold-total]').map(mid)[0] }
    })))
    await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
