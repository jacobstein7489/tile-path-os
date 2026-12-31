/* Leads with a list in it, to look at: the page, a lead's window, adding one. Made-up people */
const { start, open, openWin, st, shot } = require('./lib.cjs')
const TAG = process.env.TAG || 'leads'
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: size === 'phone' ? 2 : 1 })
    await p.evaluate(() => {
      const S = window.__store
      S.getState().commit((s) => {
        const day = (n) => { const d = new Date(Date.UTC(2026, 11, 28 + n)); return d.toISOString().slice(0, 10) }
        const P = (id, address, name, step = 'new') => ({ id, address, name, step, by: 'ys', made: day(-6) })
        const L = (id, name, company, step, next, o = {}) => ({ id, name, company, phone: '(732) 555-01' + String(10 + s.leads.length), email: name.toLowerCase().split(' ')[0] + '@example.com', kind: 'new', step, owner: 'ys', next, source: 'The list we had', made: day(-9), log: [{ date: day(-9), who: 'ys', what: 'Added' }], ...o })
        s.leads = []
        const put = (...a) => s.leads.push(L(...a))
        put('l1', 'Sam Ortiz', 'Ortiz Builders', 'reach', day(0), { projects: [P('p1', '14 Sample Ave, Lakewood', 'Two houses'), P('p2', '9 Test Lane, Jackson')] })
        put('l2', 'Ben Carter', 'Carter Homes', 'reach', undefined)
        put('l3', 'Dana Wells', 'Wells Construction', 'reached', day(-2), { log: [{ date: day(-9), who: 'ys', what: 'Added' }, { date: day(-5), who: 'ys', what: 'Called · No answer', kind: 'call', first: true }, { date: day(-3), who: 'ys', what: 'Likes the big slabs. Call after 4' }] })
        put('l4', 'Max Romano', 'Romano and Sons', 'talking', day(1), { projects: [P('p3', '88 Ocean Ave, Long Branch', 'The hotel lobby', 'talking')], log: [{ date: day(-9), who: 'ys', what: 'Added' }, { date: day(-4), who: 'ys', what: 'Visited', kind: 'visit' }, { date: day(-1), who: 'ys', what: 'Interested', kind: 'call' }], note: 'Building 4 houses this year. Uses someone from Brooklyn now.' })
        put('l5', 'Rachel Stone', '', 'talking', day(3), { projects: [P('p4', '3 Birch Court, Howell')] })
        put('l6', 'Oak & Pine', 'Oak & Pine', 'price', day(0), { kind: 'client' })
        put('l7', 'Harbor Group', 'Harbor Group', 'sent', day(4), { kind: 'client' })
        put('l8', 'Leo Marsh', 'Marsh Development', 'won', undefined)
        put('l9', 'Nina Park', 'Park Design', 'no', undefined)
        put('l10', 'Willow Homes', 'Willow Homes', 'reach', undefined)
        put('l11', 'Tom Baker', 'Baker Contracting', 'reach', undefined)
        put('l12', 'Eli Frost', 'Frost Builders', 'reached', day(2))
      }, undefined, { undo: false })
      S.getState().go({ page: 'leads' })
    })
    const only = process.env.ONLY ? process.env.ONLY.split(',') : null, pic = async (n) => { if (!only || only.includes(String(n))) await shot(p, `${TAG}-${size}-${n}`) }
    await p.evaluate(() => {
      const R = window.__REAL
      R.places = { suggest: async (q) => ({ ok: true, list: [['412 Sample Avenue', 'Lakewood, NJ'], ['412 Sample Avenue', 'Long Branch, NJ'], ['412 Sample Avenue North', 'Howell, NJ']].map(([main, sub], i) => ({ id: 'g' + i, main, sub, text: `${main}, ${sub}, USA` })) }), locate: async (q) => ({ ok: true, address: q, pt: { lat: 40.09, lng: -74.21 } }) }
      R.ai = async (prompt) => { window.__asked = (window.__asked || []).concat(prompt); await new Promise((r) => setTimeout(r, window.__slow || 60)); return window.__say || '{}' }
    })
    await p.waitForTimeout(900); await pic(1)
    await openWin(p, { t: 'lead', id: 'l4' }); await p.waitForTimeout(300); await pic(2)
    /* a comment, and it's read by itself */
    await p.evaluate(() => { window.__say = JSON.stringify({ how: 'call', answer: 'price', day: '2027-01-04' }) })
    await p.locator('[data-note-box] input:visible').last().fill('Spoke to him. He wants a price for the lobby, call him Monday'); await p.keyboard.press('Enter'); await p.waitForTimeout(1100); await pic(3)
    await p.locator('[data-note-more]:visible').last().click(); await p.waitForTimeout(300); await pic(4)
    await p.locator('[data-note-edit]').click(); await p.waitForTimeout(300); await pic(5)
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(300)
    /* a project, its address off the real maps */
    await openWin(p, { t: 'lead', id: 'l2' }); await p.click('[data-lead-project-new]'); await p.waitForTimeout(250); await p.locator('[data-lead-project-address]').pressSequentially('412 Sam', { delay: 25 }); await p.waitForTimeout(700); await pic(6)
    await p.locator('[data-address-hit]').first().click(); await p.waitForTimeout(500); await p.click('[data-lead-project-add]'); await p.waitForTimeout(400); await pic(7)
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(300)
    /* adding one: say it */
    await openWin(p, { t: 'leadnew' }); await p.waitForTimeout(250); await pic(8)
    await p.evaluate(() => { window.__say = JSON.stringify({ leads: [{ name: 'Joe Sample', company: 'Sample Homes', phone: '7325550199', email: 'joe@example.com', address: '9 Test Lane, Jackson', note: 'Three houses going up. Call after 3' }] }) })
    await p.locator('[data-lead-fill-text]').fill('Joe from Sample Homes, 732 555 0199, three houses at 9 Test Lane in Jackson, call after 3'); await p.keyboard.press('Enter'); await p.waitForTimeout(600); await pic(9)
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(300)
    /* bringing them in */
    await openWin(p, { t: 'leadimport' }); await p.waitForTimeout(250); await pic(10)
    await p.locator('[data-leads-paste]').fill('Name,Company,Phone,Address\nAda Hill,Hill Homes,732-555-0161,"12 Pine St, Howell"\nBo Reed,Reed Builders,732-555-0162,\nSam Ortiz,Ortiz Builders,732-555-0110,\nCy Dunn,Dunn and Co,732-555-0163,"4 Elm Ct, Toms River"'); await p.click('[data-leads-read]'); await p.waitForTimeout(500); await pic(11)
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(300)
    await openWin(p, { t: 'leadimport', clients: true }); await p.waitForTimeout(250); await pic(12)
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(300)
    await p.locator('button:has-text("Map"):visible').first().click(); await p.waitForTimeout(1500); await p.locator('[data-leads-q]').pressSequentially('412 Sam', { delay: 25 }); await p.waitForTimeout(700); await pic(13)
    console.log(size, p.errs); await p.context().close()
  }
  await b.close(); process.exit(0)
})().catch((e) => { console.error(e); process.exit(1) })
