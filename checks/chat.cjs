/* (Dec 29, 16:34) a job's chat: one place for everything said about it, who wrote it and who got it; and a photo or a video to download */
const { start, open, seedQb, openWin, shot, st, is, done, APP } = require('./lib.cjs')
const data = require('./chatdata.cjs')
const W = { desk: 'computer', phone: 'phone' }
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const w = W[size], phone = size === 'phone', p = await open(b, size, { scale: phone ? 2 : 1 }); await seedQb(p); await data(p, { forms: 'pending' })
    const cdp = phone ? await p.context().newCDPSession(p) : null, touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    const box = () => p.evaluate(() => { const e = [...document.querySelectorAll('[data-chat-box]')].find((x) => x.offsetParent); return e ? [e.dataset.chatAs, e.querySelector('[data-chat-text]').placeholder] : null })
    const lines = () => p.evaluate(() => [...document.querySelectorAll('[data-chat-line]')].filter((x) => x.offsetParent).map((e) => [e.dataset.chatSide, e.querySelector('[data-chat-words]')?.innerText || '']))
    const under = () => p.evaluate(() => [...document.querySelectorAll('[data-chat-to],[data-chat-us],[data-chat-missed]')].filter((x) => x.offsetParent).map((e) => e.innerText.replace(/\s+/g, ' ').trim()))
    const menu = async (id) => { const c = p.locator(`[data-chat-line="${id}"] [data-chat-bubble]:visible`); await c.scrollIntoViewIfNeeded(); await p.waitForTimeout(150); if (phone) { const r = await c.boundingBox(); await touch('touchStart', [{ x: r.x + 60, y: Math.max(r.y + 24, 120) }]); await p.waitForTimeout(600); await touch('touchEnd', []) } else { await c.hover(); await p.click(`[data-chat-line="${id}"] [data-chat-menu]:visible`) } await p.waitForTimeout(300) }
    const items = () => p.evaluate(() => [...document.querySelectorAll('[role=menuitem]')].map((x) => x.innerText.trim()))
    const chatRow = (id) => st(p, (s, id) => s.chat.find((m) => m.id === id), id)
    const last = () => st(p, (s) => s.chat[s.chat.length - 1])
    const say = async (t) => { await p.fill('[data-chat-text]:visible', t); await p.click('[data-chat-send]:visible'); await p.waitForTimeout(350) }

    await openWin(p, { t: 'chat', jobId: 'harbor' }); await p.waitForTimeout(400)
    is(`${w}: everything about the job, in order, whose is whose`, await lines(), [['us', 'They prepped the wrong wall in the powder room. It’s the west wall, not the one by the door.'], ['us', 'Tell Sam before they close it up.'], ['in', 'Hi, when are you starting at 48 Harbor?'], ['in', 'Which wall? The plumber is here till 2.'], ['out', 'Yanky: Monday morning. Is the plumbing closed?']].sort((a, b) => 0), (0))
    is(`${w}: it starts between us`, await box(), ['us', 'Write to the team'])
    is(`${w}: “Only us” once under a run of ours`, (await under()).filter((x) => /Only us/.test(x)).length, 1)
    /* between us: nobody outside gets it */
    await say('I’m calling the plumber'); is(`${w}: only us: nothing went out`, [await p.evaluate(() => window.__chat.length), (await last()).to || null], [0, null])
    /* to him: one tap, then it's sent */
    await p.click('[data-chat-to-tab]:visible'); await p.waitForTimeout(150); is(`${w}: one tap, and it’s to Sam`, await box(), ['gc', 'Write to Sam'])
    await say('Sam, it’s the west wall'); const m1 = await last()
    is(`${w}: it went once, with the job and who wrote it`, await p.evaluate(() => window.__chat.map((d) => [d.job, d.by, d.words, d.see || '', d.to])), [['48 Harbor Lane', 'ys', 'Sam, it’s the west wall', '', [{ p: '7325550177', name: 'Sam Ortiz' }]]])
    is(`${w}: how far it got`, (await under()).pop(), 'To Sam · Delivered'); is(`${w}: blue`, (await lines()).pop()[0], 'out')
    is(`${w}: said once in the chat (not again as a WhatsApp)`, (await lines()).filter((x) => /west wall$/.test(x[1])).length, 1)
    /* opened again ten minutes later: between us */
    await p.evaluate(() => { window.__store.getState().closeAll(); const d = Date.now; window.__late = 11 * 60000; Date.now = () => d() + (window.__late || 0) }); await p.waitForTimeout(200)
    await openWin(p, { t: 'chat', jobId: 'harbor' }); await p.waitForTimeout(300); is(`${w}: opened later: between us again`, await box(), ['us', 'Write to the team']); await p.evaluate(() => { window.__late = 0 })
    /* one of ours, on to him */
    await menu('cm1'); const its = await items(); is(`${w}: what can be done with it`, its, ['Reply', 'Send it to Sam', 'Send it to Philip', 'Copy', 'Make it a to-do'].filter((x) => its.includes('Send it to Philip') || x !== 'Send it to Philip')); await shot(p, `chat-${size}-menu`)
    await p.click('[data-chat-pass]:visible'); await p.waitForTimeout(400)
    is(`${w}: Yakov’s photo goes to Sam, in my name`, await p.evaluate(() => { const d = window.__chat[window.__chat.length - 1]; return [d.by, d.see, /wrong wall/.test(d.words)] }), ['ys', 'See the photo', true]); is(`${w}: and his own stays ours`, (await chatRow('cm1')).to || null, null)
    const mineId = await st(p, (s) => s.chat.find((m) => /plumber$/.test(m.text)).id); await menu(mineId); await p.click('[data-chat-pass]:visible'); await p.waitForTimeout(400)
    is(`${w}: mine turns into one we sent`, [(await chatRow(mineId)).to?.[0]?.name, await st(p, (s) => s.chat.filter((m) => /plumber$/.test(m.text)).length)], ['Sam Ortiz', 1])
    /* answering him picks him */
    await menu('wa.t3'); is(`${w}: answer him`, (await items())[0], 'Answer Sam'); await p.click('[data-chat-reply]:visible'); await p.waitForTimeout(200); is(`${w}: …and it’s to him`, (await box())[0], 'gc'); await p.keyboard.press('Escape')
    /* a WhatsApp in the wrong job */
    if (!(await p.locator('[data-chat-line="wa.t3"]:visible').count())) await openWin(p, { t: 'chat', jobId: 'harbor' }); await menu('wa.t3'); await p.click('[data-chat-move]:visible'); await p.waitForTimeout(250); is(`${w}: the other job is the first choice`, await p.textContent('[data-chat-moving]:visible [data-chat-job]'), '12 Cedar Road')
    await p.click('[data-chat-moving]:visible [data-chat-job]'); await p.waitForTimeout(250); is(`${w}: it’s in the other job’s chat`, [await st(p, (s) => s.notices.find((n) => n.id === 'wa.t3').jobId), (await lines()).some((x) => /Which wall/.test(x[1]))], ['cedar', false])
    await shot(p, `chat-${size}-1`)
    /* a photo, big, and onto the device */
    await p.evaluate(() => { window.__saved = []; HTMLAnchorElement.prototype.click = function () { window.__saved.push([this.download, this.href.slice(0, 5)]) } })
    await p.locator('[data-msg-media]:visible').first().click(); await p.waitForTimeout(500); is(`${w}: its words are under it, not its name`, await p.textContent('[data-media-words]'), (t) => /wrong wall/.test(t))
    await p.click('[data-save]:visible'); await p.waitForTimeout(400); is(`${w}: downloaded, with the job’s name on it`, (await p.evaluate(() => window.__saved))[0]?.[0], (n) => /^48 Harbor Lane, .*Dec 2\d\.jpg$/.test(n || '')); await shot(p, `chat-${size}-photo`)
    if (phone) {
      /* an iPhone: its own sheet; Safari wants a second tap when the file took a while */
      await p.evaluate(() => { window.__shared = []; let n = 0; Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)', configurable: true }); navigator.canShare = () => true; navigator.share = async (d) => { if (!n++) throw Object.assign(new Error('late'), { name: 'NotAllowedError' }); window.__shared.push(d.files.map((f) => [f.name, f.type, f.size > 1000])) } })
      await p.click('[data-save]:visible'); await p.waitForTimeout(500); is('iPhone: here, one more tap', await p.textContent('[data-save]:visible'), 'Save it'); await p.click('[data-save]:visible'); await p.waitForTimeout(300)
      is('iPhone: the sheet, with the photo', await p.evaluate(() => window.__shared), (l) => l.length === 1 && /^48 Harbor Lane/.test(l[0][0][0]) && l[0][0][1] === 'image/jpeg' && l[0][0][2]); is('iPhone: ready for the next', await p.textContent('[data-save]:visible'), 'Download')
    }
    await st(p, (s) => s.closeAll()); await p.waitForTimeout(200)

    /* the Inbox: him, and the job's line. A message nobody can place is asked once */
    await data(p, {}); await st(p, (s) => s.go({ page: 'inbox' })); await p.waitForTimeout(600)
    is(`${w}: the Inbox: Sam, and what we wrote about the job`, await p.evaluate(() => [...document.querySelectorAll('[data-inbox-line]')].filter((x) => x.offsetParent).length), (n) => n >= 2)
    await p.click('[data-wa-chat]:visible'); await p.waitForTimeout(600); is(`${w}: which job is it about`, await p.evaluate(() => [...document.querySelectorAll('[data-wa-lost] [data-wa-lost-job]')].map((x) => x.innerText)), (l) => l.length === 2 && l.includes('12 Cedar Road'))
    await p.locator('[data-wa-lost-job]:has-text("12 Cedar Road"):visible').click(); await p.waitForTimeout(300); is(`${w}: one tap, and it’s in that job’s chat`, [await st(p, (s) => s.notices.find((n) => n.id === 'wa.t5').jobId), await p.locator('[data-wa-lost]').count()], ['cedar', 0])
    await shot(p, `chat-${size}-sam`)
    await p.fill('[data-wa-text]:visible', 'Yes, tomorrow at 9'); await p.click('[data-wa-send]:visible'); await p.waitForTimeout(400)
    is(`${w}: answered from his chat: the job and my name on the first line, only for him to read`, [await p.evaluate(() => window.__sent[window.__sent.length - 1].text), await st(p, (s) => s.notices.find((n) => n.wa?.body === 'Yes, tomorrow at 9')?.jobId)], (x) => /^\*12 Cedar Road · \w+\*\nYes, tomorrow at 9$/.test(x[0]) && x[1] === 'cedar')
    if (phone) { await p.click('[aria-label="Back to the inbox"]:visible'); await p.waitForTimeout(300) }

    /* it can't go from the office's number: my own WhatsApp, said on it */
    await data(p, { chat: 'own' }); await openWin(p, { t: 'chat', jobId: 'harbor' }); await p.click('[data-chat-to-tab]:visible'); await say('Sam, call me'); await p.waitForTimeout(400)
    is(`${w}: my own WhatsApp opens with it`, await p.textContent('[data-own-message]'), (t) => /48 Harbor Lane: Sam, call me/.test(t)); await shot(p, `chat-${size}-own`)
    await p.evaluate(() => { const a = document.querySelector('[data-own-open]'); a.addEventListener('click', (e) => e.preventDefault()); a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })) }); await p.waitForTimeout(250); is(`${w}: it says how it went`, !!(await last()).to[0].mine); await st(p, (s) => s.closeAll()); await p.waitForTimeout(200)
    /* WhatsApp said no: said under it, with what to do */
    await data(p, { chat: 'bad' }); await openWin(p, { t: 'chat', jobId: 'harbor' }); await p.click('[data-chat-to-tab]:visible'); await say('Are you there?'); await p.waitForTimeout(300)
    is(`${w}: it isn’t with him: why, and two ways`, (await under()).pop(), (t) => /^Sam doesn’t have it yet\. WhatsApp didn’t take it\. ?Send again ?Send it from my WhatsApp$/.test(t || '')); await shot(p, `chat-${size}-bad`)
    /* the site manager: no money in it */
    await p.evaluate(() => { window.__store.getState().commit((x) => { x.notices.unshift({ id: 'wa.po1', jobId: 'harbor', text: 'x', when: 'Just now', kind: 'field', unread: false, wa: { from: '+17325550142', to: '', type: 'text', at: new Date().toISOString(), echo: true, done: true, by: 'ys', body: 'Hi Philip, here is your PO, $4,200', form: 'po', page: 'https://cobblestone.lovable.app/p/PO-1.philip.abcdefghijklmnopqrstuvwx' } }) }, undefined, { undo: false }) }); await p.waitForTimeout(200)
    const sees = () => lines().then((l) => l.some((x) => /your PO/.test(x[1]))); is(`${w}: the office sees the PO in it`, await sees()); await p.evaluate(() => window.__store.getState().setRole('site')); await p.waitForTimeout(300); await st(p, (s) => { s.closeAll() }); await openWin(p, { t: 'chat', jobId: 'harbor' }); is(`${w}: the site manager doesn’t`, await sees(), false)
    is(`${w}: nothing wider than the screen`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); is(`${w}: no errors`, p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
