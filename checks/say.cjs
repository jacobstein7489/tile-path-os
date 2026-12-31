/* (Dec 31, 12:10, Jacob: "we should have an AI that you can talk to, like do this, do that") the schedule and a job's status, said to Tile OS: checked first, done on a yes. The AI is a pretend one */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs'), { seedSched } = require('./see-sched.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const T = (n) => `${size}: ${n}`, p = await open(b, size, { scale: 1 }); await seedSched(p)
    await p.evaluate(() => { const R = window.__REAL; window.__ans = {}; window.__asked = []; R.talk = undefined; R.ai = async (prompt) => { window.__asked.push(prompt); return JSON.stringify(window.__ans) } })
    const say = async (words, ans) => { await p.evaluate((a) => { window.__ans = a }, ans); await p.fill('[data-capture-text]:visible', words); await p.click('[data-capture-send]:visible'); await p.waitForTimeout(500) }
    const acts = () => p.$$eval('[data-capture-offer] [data-capture-act]', (e) => e.map((x) => x.innerText.replace(/\s+/g, ' ').trim())), yes = async () => { await p.locator('[data-capture-add]:visible').last().click(); await p.waitForTimeout(500) }
    await openWin(p, { t: 'capture' })
    await say('Philip starts 402 Maple Ridge on the 11th for two weeks and Harbor Lane is on hold, waiting for material', { reply: 'I’ll put Philip on 402 Maple Ridge from Jan 11 to Jan 22, and 48 Harbor Lane on hold. OK?', items: [], actions: [{ do: 'plan', project: 'c2', who: 'philip', start: 'Jan 11', end: 'Jan 22' }, { do: 'status', project: 'g1', to: 'hold', why: 'waiting for material' }] })
    is(T('it offers both, in plain words'), await acts(), ['Schedule 402 Maple Ridge · Philip, Jan 11 – 22', 'On hold 48 Harbor Lane · Waiting for material']); await shot(p, `say-${size}-1`)
    is(T('nothing happens before the yes'), await st(p, (s) => [s.jobs.c2.dates?.finish || '', !!s.jobs.g1.hold]), ['', false])
    await yes(); is(T('yes: both done'), await st(p, (s) => [s.prep.c2.targetISO, s.prep.c2.installer, s.jobs.c2.dates.finish, s.jobs.g1.hold?.reason]), ['2027-01-11', 'philip', 'Jan 22, 2027', 'Waiting for material']); await shot(p, `say-${size}-2`)
    const q = await p.evaluate(() => window.__asked[0]); is(T('it’s told who’s on each job and till when, in the page’s words'), [/48 Harbor Lane.*schedule: installer Philip[^,]*, Ends Jan 6/.test(q), /29 Beaver Hollow.*on hold: Waiting for material/.test(q), /3 Aspen Place.*no installer yet, No date/.test(q)], [true, true, true]); is(T('and how to change it'), [/"do":"plan"/.test(q), /"do":"status"/.test(q)], [true, true])
    /* what can't be: left out, never guessed */
    await say('x', { reply: 'Hm.', items: [], actions: [{ do: 'plan', project: 'nope', who: 'leo' }, { do: 'plan', project: 'c1', who: 'somebody', start: 'soon' }, { do: 'plan', project: 'c3' }, { do: 'status', project: 'g2', to: 'exploded' }, { do: 'status', project: 'g3', to: 'progress' }, { do: 'plan', project: 'c5', start: '2039-01-01' }] }); is(T('a job, a person, a day or a status that isn’t real: left out'), await acts(), [])
    await say('ends before it starts', { reply: 'OK?', items: [], actions: [{ do: 'plan', project: 'c5', start: 'Jan 18', end: 'Jan 4' }] }); is(T('an end before the start: only the start'), await acts(), ['Schedule 130 River Avenue · Starts Jan 18']); await p.locator('[data-capture-no]:visible').last().click(); await p.waitForTimeout(300); is(T('no: nothing changed'), await st(p, (s) => s.prep.c5.targetISO), '2027-02-11')
    await say('Willow is finished', { reply: 'OK?', items: [], actions: [{ do: 'status', project: 'g2', to: 'done' }] }); await yes(); is(T('finished, said'), await st(p, (s) => s.jobs.g2.stage), 'complete')
    is(T('nothing off the side'), await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), 0)
    /* who may */
    await p.evaluate(() => { window.__store.getState().closeAll(); window.__store.getState().setRole('accounting') }); await openWin(p, { t: 'capture' }); await say('x', { reply: 'OK?', items: [], actions: [{ do: 'plan', project: 'c3', who: 'leo' }, { do: 'status', project: 'g3', to: 'done' }] }); is(T('only who runs the jobs'), await acts(), [])
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
