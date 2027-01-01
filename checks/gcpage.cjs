/* (Dec 31, 16:57) A builder's own page, drawn by itself: a phone, a computer, every state. Nothing runs off, the sums line up, the answers open and close */
const { chromium } = require('playwright'), path = require('path'), PIC = path.join(__dirname, '..', 'pics')
let ok = 0, bad = 0
const is = (w, g, x = true) => { const good = typeof x === 'function' ? x(g) : JSON.stringify(g) === JSON.stringify(x); if (good) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g)?.slice(0, 700), '\n   want', typeof x === 'function' ? '(a rule)' : JSON.stringify(x)) } }
;(async () => {
  const { load } = await import('./loadts.mjs'), C = await load('lib/clientpage.ts'), b = await chromium.launch({ args: ['--no-sandbox'] })
  const rooms = [['Main floor, Powder room', 'done'], ['Main floor, Kitchen', 'done'], ['Master bath', 'grout'], ['Boys bath', 'install'], ['Girls bath', 'prep'], ['Laundry', 'none'], ['A room with a very long name on the second floor by the back stairs', 'none']].map(([name, stage]) => ({ name, stage }))
  const up = (day, words, see) => ({ day, words, link: '#', see })
  const full = {
    name: 'Acme Builders', office: '7325550100', done: ['7 Done Court', '9 Done Court'],
    asks: [{ k: 'co', id: 'c1', no: 'CO-004', job: '48 Harbor Lane', what: 'Boys bath walls', from: '3 ft', to: 'Full height', amount: 6850 }, { k: 'est', id: '50', no: '1850', what: '12 Sample Road', amount: 42300.5, day: 'Dec 22', see: '#', said: 'Waiting for the owner.' }],
    jobs: [
      { id: 'j1', name: '48 Harbor Lane', address: '48 Harbor Lane, Toms River, NJ 08753', place: 'Toms River, NJ 08753', stand: 'on', rooms, updates: [up('Tuesday, December 29', 'Grouted the powder room floor. Half of the boys bath floor.', 'Watch the video'), up('Monday, December 28', 'Tiled the master bath walls.', 'See the photos'), up('Thursday, December 24', 'Prep done on the girls bath floor.', 'See the photos')] },
      { id: 'j5', name: '5 Stop Street', address: '5 Stop Street, Lakewood, NJ', stand: 'hold', rooms: rooms.slice(0, 2), updates: [] }, { id: 'j6', name: '30 Touch Way', stand: 'touch', rooms: rooms.slice(0, 2), updates: [] }, { id: 'j2', name: '12 Sample Road Lot 1.04', address: '12 Sample Road, Howell, NJ', stand: 'soon', when: 'Starts Jan 6', rooms: [], updates: [] },
    ],
    bills: [{ no: '1012', job: '48 Harbor Lane', total: 15000, left: 5000, due: 'Dec 28', late: true, pay: '#' }, { no: '1013', job: '12 Sample Road Lot 1.04', total: 8460.5, left: 8460.5, due: 'Jan 12' }], paid: [{ no: '1009', job: '48 Harbor Lane', total: 20000, left: 0, day: 'Nov 20' }],
  }
  const one = { name: '5 Oak Court', one: true, asks: [], jobs: [{ ...full.jobs[0], id: 'h1', name: '5 Oak Court', address: '5 Oak Court, Lakewood, NJ' }], done: [], bills: [], paid: [], office: '7325550100' }
  const none = { name: 'Acme Builders', asks: [], jobs: [], done: ['7 Done Court'], bills: [], paid: [], later: true }
  for (const size of ['phone', 'desk']) {
    const T = (w) => `${size}: ${w}`, c = await b.newContext({ viewport: size === 'phone' ? { width: 390, height: 844 } : { width: 1280, height: 860 }, deviceScaleFactor: size === 'phone' ? 2 : 1.2 }), p = await c.newPage(), errs = []
    p.on('pageerror', (e) => errs.push(String(e)))
    const put = async (v, q) => { await p.setContent(C.renderClient(v, q)); await p.waitForTimeout(80) }, shot = (n, fullPage = true) => p.screenshot({ path: `${PIC}/gcpage-${size}-${n}.png`, fullPage })
    const tidy = async (w) => is(T(`${w}: nothing past the edge, no dashes or dots`), await p.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length, /…|—|→|undefined|NaN/.test(document.body.innerText)]), [true, 0, false])
    await put(full); await shot('all'); await tidy('everything on it')
    is(T('one big thing first: what needs his OK, then his projects, then his invoices'), await p.locator('h2.sec').allInnerTexts().then((l) => l.map((x) => x.split('\n')[0].trim())), ['Needs your OK', 'Your projects', 'Invoices'])
    is(T('each project on the green, with where it is'), await p.locator('.toc li').allInnerTexts().then((l) => l.map((x) => x.replace(/\s+/g, ' ').trim())), ['48 Harbor Lane Installing', '5 Stop Street On hold', '30 Touch Way Touch-ups', '12 Sample Road Lot 1.04 Starts Jan 6'])
    is(T('the sums end on one line'), await p.locator('.iv > b').evaluateAll((l) => { const r = l.filter((e) => e.offsetParent).map((e) => Math.round(e.getBoundingClientRect().right)); return Math.max(...r) - Math.min(...r) <= 1 }), true)
    is(T('a finger fits every button'), await p.locator('a.btn, .btn, .see, .toc a, .rm > summary').evaluateAll((l) => l.filter((e) => e.offsetParent && getComputedStyle(e).display !== 'none').map((e) => e.getBoundingClientRect().height).filter((h) => h && h < 40)), [])
    /* approve: who, then the price on the button. Cancel: back */
    const a = p.locator('.ask').first(); await a.locator('summary.yes').click(); await p.waitForTimeout(80); await shot('approve', false)
    is(T('Approve asks who, and says the price; Not yet is out of the way'), [await a.locator('input.nm').isVisible(), await a.locator('form button:visible').innerText(), await a.locator('summary.no').isVisible()], [true, 'Approve $6,850', false]); await tidy('approving')
    await a.locator('details[open] summary u').click(); await p.waitForTimeout(80); is(T('Cancel: both are back'), [await a.locator('summary.yes').isVisible(), await a.locator('summary.no').isVisible()], [true, true])
    await a.locator('summary.no').click(); await p.waitForTimeout(80); await shot('notyet', false); is(T('Not yet asks what to change'), [await a.locator('textarea').isVisible(), await a.locator('form button:visible').innerText()], [true, 'Send it']); await a.locator('details[open] summary u').click()
    is(T('what goes back: which, and the price he saw'), await a.locator('form').first().evaluate((f) => Object.fromEntries(new FormData(f))), { do: 'no', k: 'co', id: 'c1', v: 'co-c1-685000', why: '' })
    await p.locator('.j .rm > summary').nth(1).click(); await p.locator('.j .rm > summary').first().click(); await p.waitForTimeout(80); await shot('open'); await tidy('a project opened'); is(T('room by room'), await p.locator('.j').first().locator('.rr').count(), 7)
    await put(full, { said: 'yes' }); is(T('after his yes'), await p.locator('.said').innerText(), 'Approved. Thank you, we have it.'); await put(full, { changed: true }); await tidy('changed'); await put(full, { failed: true })
    await put(one); await shot('one'); await tidy('one project'); is(T('one project: its name once, its address under it'), [(await p.locator('body').innerText()).split('5 Oak Court').length - 1, await p.locator('.toc').count()], [2, 0])
    await put(none); await shot('none'); await tidy('nothing going on'); is(T('nothing going on, and QuickBooks didn’t answer'), await p.locator('main').innerText(), (t) => /Nothing is going on right now/.test(t) && /can’t be shown right now/.test(t))
    is(T('no errors'), errs, []); await c.close()
  }
  await b.close(); console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
