/* pictures: Reports, and Outstanding by job from the top, on screen and on paper */
const { start, open, shot } = require('./lib.cjs'), { seed } = require('./seed114.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const p = await open(b, size, { scale: 1.5 }); await seed(p, 'punch')
    await p.evaluate(() => window.__store.getState().go({ page: 'profit', id: 'all' })); await p.waitForTimeout(900); await shot(p, `rp-${size}-home`)
    await p.evaluate(() => window.__store.getState().go({ page: 'profit', id: 'open' })); await p.waitForTimeout(900); await shot(p, `rp-${size}-open`)
    await p.evaluate(() => { const s = [...document.querySelectorAll('*')].find((e) => e.scrollHeight > e.clientHeight + 200 && getComputedStyle(e).overflowY !== 'visible'); document.querySelector('[data-open-job=elm]')?.scrollIntoView({ block: 'center' }) }); await p.waitForTimeout(300); await shot(p, `rp-${size}-open2`)
    if (size === 'desk') { await p.evaluate(() => { window.print = () => {} }); await p.click('[data-open-print]'); await p.waitForTimeout(300); await p.emulateMedia({ media: 'print' }); await p.pdf({ path: __dirname + '/../pics/rp-print.pdf', format: 'Letter' }).catch((e) => console.log('pdf', e.message)) }
    console.log(size, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
