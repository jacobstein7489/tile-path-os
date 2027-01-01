/* (Jan 1, 12:33) every installer's own page sent to him from one window: who has it, who opened it, one press each, the next one up. Phone and computer */
const { start, open, openWin, st, seedQb, shot, is, done, APP } = require('./lib.cjs')
const V = (q) => `${q}:visible`
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const p = await open(b, size), T = (x) => `${size}: ${x}`; await seedQb(p)
    /* the published site answers; each has his own link; WhatsApp isn't really opened */
    await p.evaluate(() => { const R = window.__REAL; R.cloud = R.cloud; R.listLink = async (who, list) => { (window.__asked ||= []).push([who, !!list]); return `https://cobblestone.lovable.app/l/${who}.code` }; R.pagesLive = async () => true; window.__went = []; document.addEventListener('click', (e) => { const a = e.target.closest?.('a[data-send-wa]'); if (a) { e.preventDefault(); window.__went.push(decodeURIComponent(a.href)) } }, true) })
    await st(p, (s) => s.commit((x) => { const set = (k, o) => { const m = x.team.find((y) => y.key === k); if (m) Object.assign(m, o); else x.team.push({ key: k, first: k[0].toUpperCase() + k.slice(1), role: 'crew', status: 'active', ...o }) }; set('philip', { phone: '(732) 555-0142', email: 'philip@example.com' }); set('leo', { phone: '(732) 555-0143' }); set('walter', { email: 'walter@example.com', phone: '' }); set('alex', { phone: '', email: '' }); delete x.rules.pageSent }, undefined, { undo: false }))
    await p.evaluate(() => window.__store.getState().go({ page: 'subs' })); await p.waitForTimeout(450); await shot(p, `hp-${size}-list`); await p.click(V('[data-their-pages]')); await p.waitForTimeout(900)
    const who = () => p.evaluate(() => [...document.querySelectorAll('[role=radiogroup] [data-bill-who]')].filter((e) => e.getClientRects().length).map((e) => [e.dataset.billWho, e.innerText.split('\n').pop()]))
    const up = () => p.locator(V('[data-his-pages]')).getAttribute('data-his-pages')
    const list = await who(); is(T('everyone’s there, and nobody has it yet'), list, (l) => l.length >= 4 && ['philip', 'leo', 'walter', 'alex'].every((k) => l.some((x) => x[0] === k)) && l.filter((x) => x[0] !== 'alex' && ['philip', 'leo', 'walter'].includes(x[0])).every((x) => x[1] === 'Not sent yet'))
    is(T('no number and no email: it says so'), list.find((x) => x[0] === 'alex')?.[1], 'No number yet'); await shot(p, `hp-${size}-1`)
    await p.locator(V('[data-bill-who=philip]')).click(); await p.waitForTimeout(500)
    const frame = () => p.evaluate(() => { const d = [...document.querySelectorAll('iframe')].map((f) => f.contentDocument).find((d) => d?.querySelector('.hd')); return d ? { hi: d.querySelector('h1')?.innerText, tabs: [...d.querySelectorAll('.tb a')].map((a) => a.childNodes[0].textContent), shut: [...d.querySelectorAll('main details:not([open]) > summary')].map((x) => x.innerText.trim()) } : null })
    const f = await frame(); is(T('his page, as he sees it: his work and his bill'), [f?.hi, f?.tabs], ['Hi Philip', ['Your work', 'Your bill']]); is(T('nothing on it is folded but what’s done'), f?.shut.filter((x) => !/done$/.test(x)), [])
    await p.locator('button:visible:text-is("WhatsApp")').last().click(); await p.waitForTimeout(350)
    const go = p.locator(V('[data-his-send]')), href = decodeURIComponent(await go.getAttribute('href')); is(T('the message: what it is, no password, his link'), href, (h) => /555|7325550142/.test(h) && /This is your own page with Cobblestone: your jobs, what’s left to fix, your POs and your bills\./.test(h) && /l\/philip\.code/.test(h)); await shot(p, `hp-${size}-2`)
    is(T('his old list isn’t written over to make the link'), await p.evaluate(() => window.__asked.every((x) => !x[1])))
    await go.click(); await p.waitForTimeout(150); is(T('one press: his chat, with his own link'), await p.evaluate(() => window.__went.length === 1 && /philip\.code/.test(window.__went[0])))
    await p.waitForTimeout(1300); is(T('he has it, and the next one is up'), [(await who()).find((x) => x[0] === 'philip')[1], await up()], ([a, n]) => /^Sent .+, not opened yet$/.test(a) && n !== 'philip'); await shot(p, `hp-${size}-3`)
    await st(p, (s) => s.commit((x) => { x.team.find((m) => m.key === 'philip').opened = new Date().toISOString() }, undefined, { undo: false })); await p.waitForTimeout(150); is(T('he opened it: it says so'), (await who()).find((x) => x[0] === 'philip')[1], (t) => /^Opened /.test(t))
    await p.locator(V('[data-bill-who=walter]')).click(); await p.waitForTimeout(400); is(T('only an email: it goes by email'), [await p.locator(V('[data-his-mail]')).innerText(), await p.locator(V('[data-his-number]')).count()], ['Email it to Walter', 1])
    await p.locator(V('[data-bill-who=alex]')).click(); await p.waitForTimeout(400); await p.click(V('[data-his-number]')); await p.waitForTimeout(400); is(T('no number: his details, to put it in'), await st(p, (s) => s.modals.map((m) => m.t)), ['hispages', 'installerform'])
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(250)
    await openWin(p, { t: 'sub', id: 'leo' }); await p.click(V('[data-sub-page]')); await p.waitForTimeout(500); is(T('from his own window: the same, on him'), await up(), 'leo'); await st(p, (s) => s.closeAll())
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  await b.close(); done()
})().catch((e) => { console.error(e); process.exit(1) })
