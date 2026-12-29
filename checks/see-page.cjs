/* the project page, every part, opened by its link: ONLY=desk,phone JOBS=118,114 TABS=stands,progress,photos,scope,tiles,files,billing,people */
const { start, open, shot } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: size === 'phone' ? 2 : 1 })
    for (const id of (process.env.JOBS || '118,114').split(',')) for (const t of (process.env.TABS || 'stands,progress,photos,scope,tiles,files,billing,people').split(',')) {
      await p.evaluate(({ id, t }) => { const s = window.__store.getState(); s.closeAll(); s.open({ t: 'job', id, tab: t === 'stands' ? undefined : t }) }, { id, t }); await p.waitForTimeout(650)
      if (process.env.DETAILS && size === 'phone') { await p.click('[data-project-details]'); await p.waitForTimeout(300) }
      await shot(p, `pg-${size}-${id}-${t}${process.env.DETAILS ? '-d' : ''}`)
    }
    console.log(size, p.errs.slice(0, 3)); await p.context().close()
  }
  await b.close()
})().catch((e) => { console.error(e); process.exit(2) })
