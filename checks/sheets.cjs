/* (Dec 30) an Excel quantity sheet, read the way a PDF is: its rows drawn as pages. Made-up sheets */
const { start, open, is, done, shot, APP } = require('./lib.cjs'), fs = require('fs'), path = require('path')
;(async () => {
  const b = await start(), p = await open(b, 'desk')
  const file = (n) => ({ name: n, b64: fs.readFileSync(path.join(__dirname, '../fix', n)).toString('base64') })
  const run = (f, type) => p.evaluate(async ({ APP, f, type }) => {
    const m = await import(`/@fs${APP}/src/tileos/lib/sheetpages.ts`), r = await import(`/@fs${APP}/src/tileos/features/reader.ts`), file = new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type }), t0 = performance.now()
    const grids = await m.gridsOf(file).catch((e) => String(e.message || e)), pages = await r.pagesOf([file], 12), sizes = []
    for (const x of pages) { const i = await createImageBitmap(x); sizes.push([i.width, i.height]) }
    const url = pages[0] ? await new Promise((k) => { const q = new FileReader(); q.onload = () => k(q.result); q.readAsDataURL(pages[0]) }) : ''
    return { grids, sizes, url, paper: r.isPaper(file), ms: Math.round(performance.now() - t0) }
  }, { APP, f, type })
  const save = (n, url) => { if (url) fs.writeFileSync(path.join(__dirname, '../pics', n), Buffer.from(url.split(',')[1], 'base64')) }
  const x = await run(file('quantities.xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); save('sheet-xlsx.jpg', x.url)
  is('an Excel sheet: its words, numbers, dates and percents', x.grids, [{ name: 'Quantities', rows: [['Tile quantities', '', '', '', '', '', ''], ['Tag', 'Tile', 'Where it goes', 'SF', 'Boxes', 'Date', 'Extra'], ['T-01', 'Ivory Matte 12 x 24', 'Master bath, shower walls, stacked, all the way up to the ceiling including the niche and the bench front', '312.33', '20', '12/28/2026', '10%'], ['T-02', 'Slate Hex 2 inch', 'Master bath, shower floor', '28', '3', '12/28/2026', '15%']] }])
  is('…never what’s hidden in it', JSON.stringify(x.grids).match(/HIDDEN|SECRET/), null); is('…one page, a size the AI takes', [x.sizes.length, x.sizes.every(([w, h]) => w <= 1568 && h <= 1568 && w >= 500)], [1, true]); is('…it’s paperwork', x.paper, true)
  const c = await run(file('long.csv'), 'text/csv'); save('sheet-csv.jpg', c.url)
  is('a long list: every row, on as many pages as it takes', [c.grids[0].rows.length, c.grids[0].rows[5], c.sizes.length > 1, c.sizes.every(([w, h]) => w <= 1568 && h <= 1568)], [121, ['T-05', 'Made-up tile, no. 5', 'Room 5', '35'], true, true])
  const z = await run(file('broken.xlsx'), ''); is('one that can’t be opened: no pages, and nothing breaks', [z.grids, z.sizes.length], ['not a zip', 0])
  /* opened from a job's files: seen right there */
  for (const size of ['desk', 'phone']) {
    const q = await open(b, size), f = file('quantities.xlsx'); await q.evaluate((f) => { const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))])); window.__REAL.files = { ...(window.__REAL.files || {}), url: async () => url }; const S = window.__store.getState(), j = Object.keys(S.jobs)[0]; S.commit((s) => { s.files.push({ id: 'xl', jobId: j, name: f.name, type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', size: 9000, kind: 'paperwork', at: 'Dec 28', by: 'ys', path: 'x/quantities.xlsx' }) }, undefined, { undo: false }); S.open({ t: 'file', id: 'xl' }) }, f); await q.waitForTimeout(1200)
    is(`${size}: an Excel sheet opened: its pages, in the app`, await q.evaluate(() => [document.querySelector('[data-sheet-pages]')?.dataset.sheetPages, document.documentElement.scrollWidth <= innerWidth]), ['1', true]); await shot(q, `sheet-open-${size}`); is(`${size}: no errors`, q.errs, []); await q.context().close()
  }
  is('no errors', p.errs, []); console.log('ms', x.ms, c.ms); await b.close(); process.exit(done() ? 1 : 0)
})()
