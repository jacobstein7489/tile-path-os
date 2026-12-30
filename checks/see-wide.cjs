/* the big screen: every page as he has it (2048 wide), and a laptop: is there a hole in the middle of the lines */
const { start, st, is, done, APP, PORT, SIZES } = require('./lib.cjs')
;(async () => {
  const b = await start(), W = Number(process.env.W || 2048), H = Number(process.env.TALL || 1100), want = (process.env.PAGES || 'today').split(',')
  SIZES.big = { width: W, height: H }
  const { open } = require('./lib.cjs')
  const p = await open(b, 'big')
  if (process.env.ROLE) { await p.evaluate((r) => window.__store.getState().commit((s) => { s.role = r }, undefined, { undo: false }), process.env.ROLE); await p.waitForTimeout(400) }
  for (const pg of want) {
    const [page, tab] = pg.split(':')
    await p.evaluate(({ page, tab }) => window.__store.getState().go({ page, ...(tab ? { tab } : {}) }), { page, tab }).catch((e) => console.log('go', page, e.message.slice(0, 120)))
    await p.waitForTimeout(700)
    await p.screenshot({ path: `${__dirname}/../pics/wide-${pg.replace(':', '-')}${process.env.TAG || ''}.png` })
  }
  is('no errors', p.errs, [])
  await b.close(); process.exit(done() ? 1 : 0)
})()
