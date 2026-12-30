/* (Dec 29, 18:54) scope of work: "too much information, too many words… each thing has their column, each piece of information" */
const { start, open, openWin, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of ['desk', 'phone']) {
    const T = (x) => `${size}: ${x}`, desk = size === 'desk', p = await open(b, size, { scale: desk ? 1 : 2 })
    /* a made-up bath with a bit of everything: two tiles on a floor, a wall half way, one still to pick, a stop, a niche */
    await p.evaluate(() => window.__store.getState().commit((s) => {
      s.rooms['119'][1].surfaces.push({ name: 'Island floor', tile: s.rooms['119'][1].surfaces[0].tile, state: 'done', pct: 100, sf: 1204 })
      const R = s.rooms['119'][0], t = s.rooms['119'].flatMap((r) => r.surfaces.map((x) => x.tile)).filter((x, i, l) => x && l.indexOf(x) === i)
      R.name = 'MASTER BATH'; R.note = ''; delete R.finish; delete R.details
      R.surfaces = [
        { name: 'Floor', tile: t[0], also: [t[1]], state: 'planned', layout: 'Stacked', dir: 'horizontal', grout: undefined, sf: 126 },
        { name: 'Walls', tile: t[1], state: 'planned', layout: 'Brick', dir: 'vertical', height: 'Half tiled, to 4 ft', edge: 'Schluter JOLLY · Brushed nickel · 10 mm (3/8″)', walls: 'The wet walls', sf: 312, notes: 'Cut the border on site' },
        { name: 'Shower walls', tile: '', state: 'blocked', reason: 'The plumber', sf: 148 },
        { name: 'Shower floor', tile: t[0], state: 'planned', layout: 'Diagonal', sf: 28, prep: 'Mud pan', later: true },
      ]
    }))
    await openWin(p, { t: 'job', id: '119', tab: 'scope' }); await p.waitForTimeout(500)
    is(T('closed: a line a room, no progress in it'), await p.evaluate(() => [document.querySelectorAll('[data-room]').length > 3, document.querySelectorAll('[data-room-progress], [data-room-body]').length]), [true, 0])
    await shot(p, `scope-${size}-closed`)
    await p.locator('[data-room="MASTER BATH"] [data-room-head]').click(); await p.waitForTimeout(150); await p.locator('[data-room]:not([data-room="MASTER BATH"]) [data-room-head]').nth(0).click(); await p.waitForTimeout(300)
    await p.mouse.move(5, 5); await p.evaluate(() => document.querySelector('[data-room="MASTER BATH"]').scrollIntoView({ block: 'start' })); await p.waitForTimeout(200); await shot(p, `scope-${size}-open`)
    const rows = await p.evaluate(() => {
      const box = (e) => { const g = document.createRange(); g.selectNodeContents(e); const r = [...g.getClientRects()].filter((x) => x.width > 0.5); return r.length ? [Math.round(Math.min(...r.map((x) => x.left))), Math.round(Math.max(...r.map((x) => x.right))), Math.round(Math.min(...r.map((x) => x.top)))] : null }
      return [...document.querySelectorAll('[data-surface-line]')].map((l) => { const o = { name: l.dataset.surfaceLine, room: l.closest('[data-room]').dataset.room, at: {}, words: {} }; for (const [k, q] of [['area', '[data-surface-name]'], ['tile', '[data-surface-tile] span span'], ['size', '[data-surface-cell=size]'], ['grout', '[data-surface-cell=grout]'], ['laid', '[data-surface-cell=laid]'], ['high', '[data-surface-cell=high]'], ['edge', '[data-surface-cell=edge]'], ['sf', '[data-surface-sf]']]) { const e = l.querySelector(q); o.at[k] = e && box(e); o.words[k] = e ? e.innerText.replace(/\n/g, ' | ') : '' } o.todo = [...l.querySelectorAll('[data-surface-todo]')].filter((e) => e.getClientRects().length).map((e) => e.dataset.surfaceTodo); o.left = [...l.querySelectorAll('[data-surface-left]')].filter((e) => e.getClientRects().length).map((e) => e.innerText); o.under = l.querySelector('[data-surface-under]')?.innerText || ''; o.status = l.querySelector('[data-surface-status]')?.innerText || ''; o.where = l.querySelector('[data-surface-where]')?.innerText || ''; o.sizes = [...l.querySelectorAll('[data-surface-cell=size]')].map((e) => e.innerText); o.tags = [...l.querySelectorAll('[data-surface-tag]')].map((e) => e.innerText); o.cut = l.scrollWidth - l.clientWidth; return o })
    })
    const by = (n) => rows.find((r) => r.name === n && r.room === 'MASTER BATH'), F = by('Floor'), W = by('Walls'), S = by('Shower walls'), D = by('Shower floor')
    is(T('two tiles on one floor: each with its number and its size'), [F.tags.length, F.sizes.filter(Boolean).length], [2, 2])
    is(T('how it’s laid, and which way under it'), [F.words.laid, W.words.laid, D.words.laid].map((x) => x.replace(/^Layout \| /, '')), ['Straight | Horizontal', 'Brick | Vertical', 'Diamond'])
    is(T('how high: the height, what it is under it'), W.words.high.replace(/^Height \| /, ''), '4 ft | Half tiled')
    is(T('its edge: the metal, its color under it'), W.words.edge.replace(/^Edge \| /, ''), 'JOLLY | Brushed nickel')
    is(T('which walls, under its name'), W.where, 'Wet walls'); is(T('its note, on its own line'), W.under, 'Cut the border on site'); is(T('what goes under the tile'), D.under, 'Under the tile: Mud pan')
    is(T('stopped, and for later'), [S.status, D.status], ['Stopped', 'For later'])
    if (desk) {
      is(T('the names of the columns'), await p.evaluate(() => [...document.querySelectorAll('[data-scope-cols]')].map((e) => [...e.children].map((x) => x.innerText).join()).filter((x, i, l) => l.indexOf(x) === i)), ['Area,Tile,Size,Grout,Layout,Height,Edge,SF'])
      const lefts = (k, i = 0) => [...new Set(rows.filter((r) => r.at[k]).map((r) => r.at[k][i]))], heads = await p.evaluate(() => [...document.querySelector('[data-scope-cols]').children].map((e) => { const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)] }))
      is(T('every column straight under its name, in every room'), ['area', 'size', 'laid', 'high', 'edge'].map((k) => [lefts(k).length, lefts(k)[0]]), [0, 2, 4, 5, 6].map((i) => [1, heads[i][0]]))
      is(T('the square feet: straight under the room’s'), [lefts('sf', 1), await p.evaluate(() => [...new Set([...document.querySelectorAll('[data-room-head] > span:last-child')].map((e) => { const g = document.createRange(); g.selectNodeContents(e); return Math.round(g.getBoundingClientRect().right) }))])], [[heads[7][1]], [heads[7][1]]])
      is(T('what’s to decide: a dot in the column it’s missing from'), [S.todo, S.words.laid + S.words.high + S.words.edge], [['how it’s laid', 'how high', 'which edge'], ''])
    } else {
      is(T('what’s to decide: one line, the last'), S.left, ['To decide: how it’s laid, how high, which edge'])
      is(T('each with its small name over it'), [W.words.grout.split(' | ')[0], W.words.laid.split(' | ')[0], W.words.high.split(' | ')[0], W.words.edge.split(' | ')[0]], ['Grout', 'Layout', 'Height', 'Edge'])
      is(T('its square feet and its size end at the same place'), [...new Set(rows.flatMap((r) => [r.at.sf?.[1], r.at.size?.[1]]).filter(Boolean))].length, (n) => n <= 2)
    }
    is(T('nothing cut, nothing past the edge'), [rows.map((r) => r.cut).filter((x) => x > 1), await p.evaluate(() => { const s = document.querySelector('[data-paper]'); return s.scrollWidth - s.clientWidth })], [[], 0])
    is(T('how it finishes: each under its name'), await p.evaluate(() => [...document.querySelectorAll('[data-room-finish="MASTER BATH"] [data-finish-cell]')].map((e) => e.dataset.finishCell)), ['height', 'door', 'jambs', 'curb'])
    await p.locator('[data-room-finish="MASTER BATH"]').scrollIntoViewIfNeeded(); await shot(p, `scope-${size}-finish`)
    await p.locator('[data-room="MASTER BATH"] [data-surface-line="Walls"]').click(); await p.waitForTimeout(400); is(T('tap an area: its window'), await st(p, (s) => { const m = s.modals.at(-1); return [m.t, m.surface] }), ['surface', 'Walls']); await p.keyboard.press('Escape'); await p.waitForTimeout(400)
    await p.locator('[data-room-finish="MASTER BATH"]').click(); await p.waitForTimeout(400); is(T('tap how it finishes: its window'), await st(p, (s) => s.modals.at(-1).t), 'roomfinish'); await p.keyboard.press('Escape'); await p.waitForTimeout(400)
    /* a note: under the areas, in the same columns */
    await p.locator('[data-room-menu="MASTER BATH"]').click(); await p.waitForTimeout(250); await p.locator('[data-room-detail-menu]').click(); await p.waitForTimeout(250); await p.locator('[data-room-detail-input]').fill('1 niche'); await p.keyboard.press('Enter'); await p.waitForTimeout(300)
    is(T('a detail added'), await p.evaluate(() => [...document.querySelectorAll('[data-room-details="MASTER BATH"] [data-room-detail]')].map((e) => e.innerText)), ['1 niche']); await p.locator('[data-room-details="MASTER BATH"]').scrollIntoViewIfNeeded(); await shot(p, `scope-${size}-detail`)
    await p.locator('[data-scope-search]').fill('Shower'); await p.waitForTimeout(400); is(T('a search shows only what it found'), await p.evaluate(() => [...new Set([...document.querySelectorAll('[data-surface-line]')].map((e) => /shower/i.test(e.dataset.surfaceLine + e.closest('[data-room]').dataset.room)))]), [true]); await shot(p, `scope-${size}-search`)
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(String(e.stack || e).slice(0, 1800)); process.exit(2) })
