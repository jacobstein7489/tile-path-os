/* (Dec 31, Jacob: "if I want to delete a lead, I don't have an option. Let's say I created by mistake a lead") Delete, with the warning first; Undo and
 * Deleted lately bring it back; its follow-up goes with it, an estimate made from it stays. And Edit: a wrong phone is fixed */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: size === 'phone' ? 2 : 1 })
    await st(p, (s) => s.go({ page: 'leads' })); await p.waitForTimeout(500)
    const has = (id) => st(p, (s, id) => [s.leads.some((l) => l.id === id), s.tasks.filter((t) => t.lead === id && t.state !== 'done').length], id)
    /* (a phone fills in names by itself: the app hides these words from it, so they're found by their place) */
    const box = (k) => p.locator('[role=dialog]').last().locator('input').nth(k)
    /* added by mistake */
    await openWin(p, { t: 'leadnew' }); await box(0).fill('Sam Mistake'); await box(2).fill('732 555 0177'); await box(4).fill('9 Test Lane'); await p.click('[data-lead-save]'); await p.waitForTimeout(400)
    const id = await st(p, (s) => s.leads.find((l) => l.name === 'Sam Mistake')?.id); is(T('it’s on Leads'), !!id, true)
    await st(p, (s, id) => s.open({ t: 'lead', id }), id); await p.waitForTimeout(500)
    /* a follow-up, so there's a to-do */
    await p.click('[data-lead-touch-call]'); await p.waitForTimeout(400); is(T('called: a follow-up is on Today'), await has(id), [true, 1])
    is(T('at the bottom: Delete and Edit'), (await p.locator('[data-modal-footer]:visible').innerText()).replace(/\s+/g, ' ').trim(), 'Delete Edit'); await shot(p, `lead-${size}-1`)
    /* a wrong phone, a wrong name */
    await p.click('[data-lead-edit]'); await p.waitForTimeout(400); is(T('Edit is the same window, with who it is'), [await box(0).inputValue(), await box(2).inputValue(), await p.locator('[role=dialog]').last().locator('input').count()], ['Sam Mistake', '732 555 0177', 4]); await shot(p, `lead-${size}-2`)
    await box(0).fill('Sam Right'); await box(2).fill('732 555 0178'); await p.click('[data-lead-save]:visible'); await p.waitForTimeout(450)
    is(T('saved, and its to-do says the new name'), await st(p, (s, id) => [s.leads.find((l) => l.id === id).name, s.leads.find((l) => l.id === id).phone, s.tasks.find((t) => t.lead === id && t.state !== 'done').title], id), ['Sam Right', '732 555 0178', 'Follow up with Sam Right'])
    is(T('back on the lead'), await p.locator('[data-lead-window]:visible').count(), 1)
    /* Delete asks first */
    await p.click('[data-lead-delete]'); await p.waitForTimeout(350); is(T('the warning'), (await p.locator('[data-sure]').innerText()).replace(/\s+/g, ' ').trim(), 'Delete Sam Right? Its follow-up and its project go too. You can put it back for 30 days. Cancel Delete'); await shot(p, `lead-${size}-3`)
    await p.click('[data-sure-no]'); await p.waitForTimeout(300); is(T('Cancel: nothing happens'), await has(id), [true, 1])
    await p.click('[data-lead-delete]'); await p.waitForTimeout(300); await p.click('[data-sure-yes]'); await p.waitForTimeout(500)
    is(T('gone, with its follow-up; the window is closed'), [await has(id), await st(p, (s) => s.modals.length), await p.locator('[data-lead]', { hasText: 'Sam Right' }).count()], [[false, 0], 0, 0]); await shot(p, `lead-${size}-4`)
    await p.locator('[data-center-pop] button', { hasText: 'Undo' }).click(); await p.waitForTimeout(450); is(T('Undo brings back both'), await has(id), [true, 1])
    /* and later, from Deleted lately */
    await st(p, (s, id) => s.open({ t: 'lead', id }), id); await p.waitForTimeout(400); await p.click('[data-lead-delete]'); await p.waitForTimeout(300); await p.click('[data-sure-yes]'); await p.waitForTimeout(500); is(T('deleted again'), await has(id), [false, 0])
    await st(p, (s) => s.go({ page: 'today', tab: 'done' })); await p.waitForTimeout(700)
    const bin = p.locator('[data-deleted-lately]'); if ((await bin.getAttribute('data-deleted-open')) === '0') { await bin.locator('button').first().click(); await p.waitForTimeout(350) }
    const row = p.locator(`[data-deleted-row="lead:${id}"]`); is(T('Done, Deleted lately: it’s there'), (await row.innerText()).replace(/\s+/g, ' ').trim(), (x) => /^Sam Right Lead · Deleted by you · \w+ \d+ Put back$/.test(x))
    await row.locator('[data-put-back]').click(); await p.waitForTimeout(450); is(T('Put back: the lead and its follow-up'), await has(id), [true, 1])
    /* one with an estimate: the estimate stays */
    const job = await st(p, (s, id) => { const j = Object.values(s.jobs)[0].id; s.commit((x) => { x.leads.find((l) => l.id === id).jobId = j }, undefined, { undo: false }); return j }, id)
    await st(p, (s, id) => s.open({ t: 'lead', id }), id); await p.waitForTimeout(400); await p.click('[data-lead-delete]'); await p.waitForTimeout(300); is(T('its estimate stays, and it says so'), (await p.locator('[data-sure]').innerText()).includes('Its estimate stays.'), true)
    await p.click('[data-sure-yes]'); await p.waitForTimeout(400); is(T('the project is still there'), await st(p, (s, j) => !!s.jobs[j], job), true)
    await p.close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
