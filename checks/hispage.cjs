/* (Dec 31, 16:57) the page an installer opens: all of the work open, how much × his price, two clear answers; and its PDF. Phone and computer, with pictures */
const { start, is, done, APP } = require('./lib.cjs')
const fs = require('fs'), cp = require('child_process'), dir = __dirname + '/../pics/'
const L = (item, n, unit, rate, x = {}) => ({ item, qty: n ? `${n.toLocaleString('en-US')}${unit ? ' ' + unit : ''}` : (x.q || ''), ...(n ? { n } : {}), ...(rate ? { rate } : {}), amount: x.amount ?? Math.floor((Math.round(n * 100) * Math.round(rate * 100) + 50) / 100) / 100, ...x })
const small = [L('Floor tile install', 186, 'SF', 3.75, { room: 'KITCHEN (18x12)' }), L('Backsplash', 36, 'SF', 6.5, { room: 'KITCHEN (18x12)', note: 'Herringbone, up to the hood' }), L('Floor tile install', 100, 'SF', 3.75, { room: 'POWDER ROOM #1 (4.25x5.75) half tiled' }), L('Niche', 1, '', 50, { room: 'POWDER ROOM #1 (4.25x5.75) half tiled' }), L('Metal edges', 0, '', 0, { q: 'All rooms', amount: 0, free: true, room: 'POWDER ROOM #1 (4.25x5.75) half tiled' })]
const house = []
for (const [f, rooms] of [['First floor', ['Kitchen', 'Mudroom', 'Powder room']], ['Second floor', ['Primary bathroom (12x14) 9’ ceiling, fully tiled', 'Hall bathroom', 'Laundry room']], ['Basement', ['Bathroom #4', 'Gym']]]) for (const r of rooms) { const room = r, floor = f; house.push(L('Floor tile install', 118.5, 'SF', 3.75, { room, floor }), L('Wall tile install', 342, 'SF', 3.25, { room, floor, note: 'Large format, 24x48' }), L('Shower floor mosaic', 14, 'SF', 12, { room, floor }), L('Niche', 1, '', 50, { room, floor }), L('Bench', 1, '', 150, { room, floor }), L('Saddle', 2, '', 25, { room, floor })) }
house.push(L('Waterproofing', 640, 'SF', 1.25, { floor: 'Whole job', room: 'Whole job' }), L('Demo and carting', 0, '', 0, { q: '', amount: 850, floor: 'Whole job', room: 'Whole job' }))
const bare = [L('Floor tile install', 186, 'SF', 3.75), L('Niche', 1, '', 50)]
const floors = [L('Floor tile install', 1200, 'SF', 3.75, { room: 'First floor', floor: 'First floor' }), L('Base', 300, 'LF', 2, { room: 'First floor', floor: 'First floor' }), L('Floor tile install', 800, 'SF', 3.75, { room: 'Second floor', floor: 'Second floor' })]
const at = { name: 'Philip', full: 'Philip Sample', sent: 'Dec 31', job: '12 Sample Lane', address: '12 Sample Lane, Lakewood, NJ 08701', start: 'Jan 5', rooms: [] }
;(async () => {
  const { load } = await import('./loadts.mjs'), P = await load('lib/popage.ts'), D = await load('lib/popdf.ts'), S = await load('lib/poline.ts')
  const po = (id, lines, x = {}) => ({ ...at, id, rev: 1, lines: P.hisLines(lines), total: S.sumOf(lines), ...x })
  const pages = { small: po('PO-1055', small), house: po('PO-1056', house, { rev: 2, job: '1250 Sample Drive' }), bare: po('PO-1057', bare, { address: undefined, start: undefined }), floors: po('PO-1058', floors), yes: po('PO-1055', small, { answer: { ok: true, day: 'Dec 31' } }), no: po('PO-1055', small, { answer: { ok: false, day: 'Dec 31', reason: 'Too far' } }) }
  const b = await start()
  for (const size of ['phone', 'desk']) {
    const c = await b.newContext({ viewport: size === 'phone' ? { width: 390, height: 844 } : { width: 1280, height: 860 }, deviceScaleFactor: 2, isMobile: size === 'phone' }), p = await c.newPage(), T = (x) => `${size}: ${x}`
    for (const [k, x] of Object.entries(pages)) {
      await p.setContent(P.renderPO(x)); await p.waitForTimeout(80)
      const m = await p.evaluate(() => ({ closed: [...document.querySelectorAll('main details')].filter((d) => !d.open).length, rows: document.querySelectorAll('.pw .r').length, wide: document.documentElement.scrollWidth - innerWidth, hid: [...document.querySelectorAll('.pw .r')].filter((r) => !r.getBoundingClientRect().height).length }))
      is(T(`${k}: every line is there and open, nothing wider than the screen`), [m.closed, m.rows, m.wide, m.hid], [0, x.lines.length, 0, 0])
      await p.screenshot({ path: `${dir}his-${size}-${k}.png`, fullPage: k === 'small' || k === 'bare' || k === 'floors' })
      if (k === 'small') {
        is(T('a line reads: what, how much × his price, his pay'), await p.locator('.pw .r').first().innerText().then((t) => t.replace(/\s+/g, ' ').trim()), size === 'phone' ? 'Floor tile install 186 SF × $3.75 $697.50' : 'Floor tile install 186 SF $3.75 $697.50')
        is(T('metals: included'), await p.locator('.pw .r').last().innerText().then((t) => t.replace(/\s+/g, ' ').trim()), 'Metal edges All rooms Included')
        const b2 = await p.evaluate(() => { const r = (q) => { const e = document.querySelector(q); const x = e.getBoundingClientRect(); return [Math.round(x.left), Math.round(x.top), Math.round(x.right), Math.round(x.bottom)] }; return { no: r('.nope > summary'), yes: r('.two .y .btn'), h: innerHeight } })
        is(T('both answers in sight, side by side, the same height'), [b2.no[1] === b2.yes[1], b2.no[3] === b2.yes[3], b2.no[2] < b2.yes[0], b2.yes[3] <= b2.h], [true, true, true, true])
        await p.click('.nope > summary'); await p.waitForTimeout(80)
        is(T('can’t take it: asks why, yes is put away'), [await p.locator('.nope label.r').count(), await p.locator('.two .y').isVisible(), (await p.locator('.nope > summary').innerText()).replace(/\s+/g, ' ')], [4, false, 'Why not? Back'])
        await p.screenshot({ path: `${dir}his-${size}-why.png` }); await p.click('.nope > summary')
        is(T('and back'), await p.locator('.two .y').isVisible(), true)
      }
      if (k === 'floors') is(T('a floor with only its own work: no “The work” under its name'), [await p.locator('.pw .f').count(), await p.locator('.pw .ar').allInnerTexts()], (v) => v[1].every((t) => !/The work/.test(t)))
      if (k === 'house') is(T('waterproofing: under Whole job, in no bathroom, and no “The work” band'), await p.evaluate(() => { const f = [...document.querySelectorAll('.pw .f')].at(-1); return [f.firstElementChild.textContent, f.nextElementSibling.className, f.nextElementSibling.querySelector('.i').textContent] }), ['Whole job', 'r', 'Waterproofing'])
      if (k === 'yes') is(T('accepted: it says so, and nothing more to press'), [await p.locator('.said.ok').count(), await p.locator('.bar').count()], [1, 0])
    }
    await p.setContent(P.renderAsk({ name: 'Philip', job: at.job, address: at.address, start: at.start, lines: small, rooms: [] })); await p.waitForTimeout(80); await p.screenshot({ path: `${dir}his-${size}-ask.png`, fullPage: true })
    is(T('can you do this job: yes and no at the foot, his price under the work'), [await p.locator('.two .y .btn').innerText(), await p.locator('.nope .b1').innerText(), await p.locator('main .x1 > summary').innerText()].map((t) => t.trim()), ['Yes, I can do it', 'I can’t do it', 'My price is different'])
    await c.close()
  }
  await b.close()
  /* on paper */
  const sh = (...a) => cp.execFileSync(a[0], a.slice(1), { encoding: 'utf8' })
  for (const [k, x] of Object.entries(pages)) {
    const f = `/tmp/his-${k}.pdf`; fs.writeFileSync(f, D.poPdf(x))
    is(`PDF ${k}: a sound file`, sh('qpdf', '--check', f), (t) => /No syntax or stream encoding errors/.test(t))
    const t = sh('pdftotext', '-layout', f, '-'), n = Number(/Pages:\s+(\d+)/.exec(sh('pdfinfo', f))[1])
    is(`PDF ${k}: every line and the total`, x.lines.every((l) => t.includes(l.item)) && (t.includes(S.cash(x.total)) || t.includes(S.cash(x.total) + '.00')), true)
    if (k === 'house') is('PDF: a whole house, more pages, each says which', [n > 1, new RegExp(`Page ${n} of ${n}`).test(t)], [true, true])
    sh('pdftoppm', '-r', '80', '-png', f, `${dir}his-pdf-${k}`)
  }
  is('its name', D.pdfName(pages.house), 'PO-1056 revision 2 1250 Sample Drive.pdf')
  process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
