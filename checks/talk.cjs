/* A PO told what to change (Dec 31): what's said goes to the AI with the lines, what it answers is done on them, said in one line, undone;
   the price box: tap it and type; metals on it with no pay */
const { start, open, seedQb, openWin, st, is, done, shot } = require('./lib.cjs')
const V = (s) => `${s}:visible`
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) {
    const phone = size === 'phone', T = (x) => `${size}: ${x}`
    const p = await open(b, size); await seedQb(p, { metals: true })
    const cash = (n) => '$' + n.toLocaleString('en-US')
    const sum = () => p.evaluate(() => document.querySelector('[data-ipo-total]')?.childNodes[0].textContent)
    const rates = () => st(p, (s) => s.rules.crewRates.philip)
    const pay = (k) => p.locator(`[data-po-line=${k}] [data-po-pay]`)
    /* ---- metals: on it, with no pay, and nothing waits for a price */
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(300)
    is(T('metals are on it'), await p.locator('[data-po-line=q-edge]').count(), 6)
    is(T('with no pay'), await pay('q-edge').evaluateAll((l) => l.map((x) => [x.value, x.placeholder, x.dataset.poPay])), Array(6).fill(['', 'No pay', 'free']))
    is(T('no price is asked for them'), await p.locator('[data-po-missing-item]').evaluateAll((l) => l.map((x) => x.dataset.poMissingItem)), ['q-niche'])
    is(T('saddles aren’t on it, the way it was'), [await p.locator('[data-po-line=q-saddle]').count(), await p.locator('[data-book-off]').innerText()], (x) => x[0] === 0 && /Saddle Install/.test(x[1]) && !/Metal/.test(x[1]))
    await shot(p, `talk-${size}-1`)
    /* niches: no pay either, one tap */
    const t0 = await sum()
    await p.click(V('[data-po-missing-free]')); await p.waitForTimeout(250)
    is(T('No pay: said once, from now on'), [await p.locator('[data-po-missing]').count(), await p.textContent('[data-rate-kept] span'), await st(p, (s) => s.rules.noPay['q-niche']), await sum()], [0, 'Saved. No pay for Niche Install from now on.', 'free', t0])
    is(T('and it can be sent'), await p.locator('[data-book-send]').isDisabled(), false)
    await p.click('[data-rate-undo]'); await p.waitForTimeout(250)
    is(T('undone: it asks again'), [await p.locator('[data-po-missing-item]').count(), await st(p, (s) => s.rules.noPay['q-niche'] ?? null)], [1, null])
    /* ---- the price box: tap it, type, and that's the price */
    await p.locator('[data-po-missing-rate]').click(); await p.keyboard.type('90'); await p.keyboard.press('Enter'); await p.waitForTimeout(250)
    is(T('typed: his price'), (await rates())['q-niche'], 90); await p.click('[data-rate-close]')
    const r1 = p.locator('[data-po-line=q-floor] [data-po-rate]').first(), a1 = p.locator('[data-po-line=q-floor] [data-po-pay]').first()
    const t1 = await sum()
    await r1.scrollIntoViewIfNeeded(); await r1.click(); await p.waitForTimeout(80)
    is(T('tapped: all of it is picked, and it still says the same'), await r1.evaluate((x) => [x.value, x.selectionStart, x.selectionEnd]), ['$6', 0, 2])
    await p.keyboard.type('7.'); is(T('half typed: it stays as typed, and nothing else moves'), [await r1.inputValue(), await a1.inputValue(), await sum()], ['7.', '$162', t1])
    await p.keyboard.type('25'); is(T('the rest'), await r1.inputValue(), '7.25')
    if (!phone) { await p.keyboard.press('Tab'); await p.waitForTimeout(150); is(T('Tab: on to his pay, all of it picked'), await a1.evaluate((x) => [document.activeElement === x, x.value, x.selectionStart, x.selectionEnd]), [true, '$195.75', 0, 7]) } else { await p.keyboard.press('Enter'); await p.waitForTimeout(150) }
    is(T('it’s written out once he’s out of it'), [await r1.inputValue(), await a1.inputValue()], ['$7.25', '$195.75'])
    await r1.click(); await p.keyboard.type('9'); await p.keyboard.press('Escape'); await p.waitForTimeout(150)
    is(T('Escape puts it back, and the window stays'), [await r1.inputValue(), await p.locator('[data-po-table]').count()], ['$7.25', 1])
    await r1.click(); await p.keyboard.type('x6'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); is(T('a letter isn’t put in'), [await r1.inputValue(), await sum()], ['$6', t1])
    /* 0: no pay for this one */
    await a1.click(); await p.keyboard.type('0'); await p.keyboard.press('Enter'); await p.waitForTimeout(200)
    is(T('0 is no pay, here: it asks about every PO'), [await a1.evaluate((x) => [x.value, x.dataset.poPay]), await p.textContent('[data-rate-ask]'), await sum()], [['', 'free'], 'No pay for Floor Tile Install on every PO?', cash(Number(t1.replace(/\D/g, '')) - 162)])
    await p.click('[data-rate-once]'); is(T('only this PO'), await st(p, (s) => s.rules.noPay?.['q-floor'] ?? null), null)
    await a1.click(); await p.keyboard.type('162'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); is(T('a price typed: paid again'), [await a1.inputValue(), await r1.inputValue(), await sum()], ['$162', '$6', t1])
    /* a price on a metal: this PO, or from now on */
    const m1 = pay('q-edge').first(); await m1.scrollIntoViewIfNeeded(); await m1.click(); await p.keyboard.type('64'); await p.keyboard.press('Enter'); await p.waitForTimeout(200)
    is(T('a price on a metal: asked, not taken'), [await p.textContent('[data-rate-ask]'), await st(p, (s) => s.rules.noPay?.['q-edge'] ?? null)], ['Is $2 for Metal Edge Install Philip’s new price? It was no pay.', null])
    await p.click('[data-rate-once]'); await m1.click(); await p.keyboard.type('0'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); is(T('and back to no pay: nothing to ask'), [await p.locator('[data-rate-kept]').count(), await sum()], [0, t1])
    await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250)

    /* ---- told what to change */
    await p.evaluate(() => { window.__said = []; window.__REAL.ai = async (prompt, _p, _s, o) => { window.__said.push([prompt, o]); await new Promise((r) => setTimeout(r, 120)); const a = window.__answers.shift(); if (a instanceof Error || a?.bad) throw new Error(a.bad); return typeof a === 'string' ? a : JSON.stringify(a) } })
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(300)
    const tell = async (words, answer) => { await p.evaluate((a) => { window.__answers = [a] }, answer); await p.fill('[data-talk-text]', words); await p.locator('[data-talk-text]').press('Enter'); await p.waitForTimeout(420) }
    const did = () => p.locator('[data-rate-kept] span').first().textContent().catch(() => '')
    is(T('the line to talk to, and Bulk edit is under ···'), [await p.locator('[data-po-talk]').count(), await p.locator('[data-po-bulk-open]').count()], [1, 0])
    await shot(p, `talk-${size}-2`)
    const n0 = Number((await sum()).replace(/\D/g, ''))
    await tell('all the floors at four dollars', { do: [{ op: 'rate', of: 'floors', to: 4 }] })
    const floors = [27, 126, 43, 40, 48, 42, 80, 63, 396, 48, 120, 35], less = floors.reduce((n, f) => n + f * 2, 0)
    is(T('done, on every floor'), [await sum(), await did(), await p.locator('[data-po-line=q-floor] [data-po-rate]').evaluateAll((l) => l.map((x) => x.value).filter((x) => x !== '$4').length)], [cash(n0 - less), `All floors at $4. ${cash(less)} less.`, 0])
    is(T('all his floors: it’s his price now, and it says so'), [await p.textContent('[data-rate-saved]'), (await rates())['q-floor']], ['Saved. Philip gets $4 for Floor Tile Install from now on.Only this PO', 4])
    is(T('the box is empty again'), await p.inputValue('[data-talk-text]'), '')
    await shot(p, `talk-${size}-3`)
    const said1 = await p.evaluate(() => window.__said[0])
    is(T('it was given the lines, in codes, and never thinks for long'), [/A1 Powder bathroom #1/.test(said1[0]), /\[floor\]: 27 SF x \$6 = \$162/.test(said1[0]), /Metal Edge Install: 32 LF, no pay/.test(said1[0]), /X1\. Saddle Install/.test(said1[0]), /"""all the floors at four dollars"""/.test(said1[0]), said1[1]], [true, true, true, true, true, { walk: true }])
    await p.click('[data-rate-undo]'); await p.waitForTimeout(200); is(T('Undo: as it was, his price too'), [await sum(), (await rates())['q-floor']], [cash(n0), 6])
    /* two things, then "undo" said */
    await tell('take off the laundry room and make the walls seven fifty', { do: [{ op: 'off', in: ['A7'] }, { op: 'rate', of: 'walls', to: 7.5 }], ask: '', say: '' })
    is(T('two things at once'), [await did(), await p.locator('[data-po-area]').count()], (x) => /^Laundry room is off, all walls at \$7\.50\. \$\d+ less\.$/.test(x[0]) && x[1] === 13)
    is(T('it’s under Not on this PO'), await p.locator('[data-book-off]').innerText(), (x) => /Floor Tile Install, LAUNDRY ROOM/i.test(x))
    await tell('undo that', { do: [{ op: 'undo' }] }); is(T('undone by saying it'), [await sum(), await p.locator('[data-po-area]').count(), await p.locator('[data-rate-kept]').count()], [cash(n0), 14, 0])
    /* put back by saying it */
    await tell('no niches', { do: [{ op: 'off', of: 'K3' }] }); const n1 = await sum(); is(T('niches off'), [await p.locator('[data-po-line=q-niche]').count(), await did()], (x) => x[0] === 0 && /^Niche Install is off/.test(x[1]))
    const gone = await p.evaluate(() => 0); void gone
    await tell('put the niches back', { do: [{ op: 'back', of: 'K9' }], ask: '' }); is(T('one it doesn’t know: said'), await p.textContent('[data-talk-says] span'), 'I don’t see that on this PO. Say it another way?')
    const xs = await p.evaluate(async () => { const t = window.__said[window.__said.length - 1][0]; return [...t.matchAll(/ {2}(X\d+)\. Niche Install/g)].map((m) => m[1]) })
    await tell('the niches', { do: [{ op: 'back', lines: xs }] }); is(T('back on it'), [await p.locator('[data-po-line=q-niche]').count(), await sum()], [6, cash(n0)]); void n1
    /* an answer, a question back, something it can't do */
    await tell('how much is the master bath', { do: [], say: 'Philip gets $4,118 for the master bathroom.' }); is(T('it answers'), await p.textContent('[data-talk-says] span'), 'Philip gets $4,118 for the master bathroom.')
    await tell('make the niche a hundred', { do: [], ask: 'Which bathroom?' }); is(T('it asks one thing back'), [await p.textContent('[data-talk-says] span'), await p.getAttribute('[data-talk-text]', 'placeholder')], ['Which bathroom?', 'Your answer'])
    await shot(p, `talk-${size}-4`)
    await tell('the master', { do: [{ op: 'rate', of: 'K3', in: ['A2'], to: 100 }] }); const said2 = await p.evaluate(() => window.__said[window.__said.length - 1][0])
    is(T('the answer goes with what was said before'), [/The office: make the niche a hundred\nYou: Which bathroom\?/.test(said2), /^Niche Install, Master bathroom at \$100/.test(await did())], [true, true])
    await p.click('[data-rate-once]'); await p.waitForTimeout(100)
    /* never pay for something, on every PO */
    await tell('we never pay for the pans', { do: [{ op: 'free', of: 'K6', always: true }] }); is(T('no pay from now on'), [await did(), await st(p, (s) => s.rules.noPay['q-pan'])], (x) => /^No pay for Shower Pan Install from now on/.test(x[0]) && x[1] === 'free')
    await p.click('[data-rate-undo]'); await p.waitForTimeout(200); is(T('and undone'), await st(p, (s) => s.rules.noPay?.['q-pan'] ?? null), null)
    /* the whole PO to a number */
    await tell('make it fifteen thousand', { do: [{ op: 'sum', of: 'all', to: 15000 }] }); is(T('to the dollar'), [await sum(), await did()], (x) => x[0] === '$15,000' && /^The PO comes to \$15,000\./.test(x[1]))
    await tell('undo', { do: [{ op: 'undo' }] })
    /* the AI can't be reached: the words stay, Bulk edit is right there */
    await tell('floors at 5', { bad: 'The AI is busy right now' }); is(T('it says why, and keeps the words'), [await p.textContent('[data-talk-says=err] span'), await p.inputValue('[data-talk-text]')], (x) => /The AI is busy right now\./.test(x[0]) && x[1] === 'floors at 5')
    await shot(p, `talk-${size}-5`)
    await p.click('[data-talk-bulk]'); await p.waitForTimeout(200); is(T('Bulk edit, one tap'), [await p.locator('[data-po-bulk]').count(), await p.locator('[data-po-talk]').count()], [1, 0]); await p.click('[data-bulk-close]'); await p.waitForTimeout(150)
    await p.click('[data-po-more]'); await p.waitForTimeout(150); await p.click('[data-po-bulk-open]'); await p.waitForTimeout(200); is(T('and it’s under ···'), await p.locator('[data-po-bulk]').count(), 1); await p.click('[data-bulk-close]'); await p.waitForTimeout(150)
    /* nonsense back */
    await tell('blah', 'I am not JSON'); is(T('nonsense: said plainly, nothing changed'), [await p.textContent('[data-talk-says] span'), await sum()], ['I didn’t get that. Say it another way?', cash(n0 + 20)])
    /* its send window, by saying it */
    await tell('send it', { do: [{ op: 'show', what: 'send' }] }); is(T('the send window opens. Nothing went out'), [await p.locator('[data-sendpo-go]').count(), await st(p, (s) => s.ipos.filter((x) => x.jobId === 'harbor' && x.status === 'Sent').length)], [1, 0])
    if (phone) await p.waitForTimeout(100)
    is(T('nothing went wrong on the way'), p.errs, [])
    await p.context().close()
  }
  /* ---- by voice: the mic, his words as they come, and it goes by itself when he stops */
  {
    const p = await open(b, 'desk'); await seedQb(p, { metals: true })
    await p.evaluate(() => {
      const ac = new AudioContext(), dest = ac.createMediaStreamDestination(), osc = ac.createOscillator(), g = ac.createGain(); g.gain.value = 0; osc.connect(g); g.connect(dest); osc.start(); window.__gain = g
      navigator.mediaDevices.getUserMedia = async () => dest.stream
      window.SpeechRecognition = window.webkitSpeechRecognition = class { start() { window.__rec = this; setTimeout(() => this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'all the floors' }], { isFinal: false })] }), 150); setTimeout(() => this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'all the floors at four' }], { isFinal: true })] }), 400) } stop() { setTimeout(() => this.onend?.(), 30) } abort() {} }
      window.__said = []; window.__REAL.ai = async (prompt) => { window.__said.push(prompt); return '{"do":[{"op":"rate","of":"floors","to":4}]}' }
    })
    await openWin(p, { t: 'book', jobId: 'harbor' }); await p.click(V('[data-book-quote=philip]')); await p.waitForTimeout(300)
    await p.click('[data-talk-mic]'); await p.waitForTimeout(260); is('voice: his words show as he talks', [await p.getAttribute('[data-po-talk]', 'data-po-talk'), await p.inputValue('[data-talk-text]')], ['listening', 'all the floors'])
    await shot(p, 'talk-desk-voice')
    await p.waitForTimeout(300); await p.click('[data-talk-done]'); await p.waitForTimeout(1100)
    is('voice: ✓ sends it, and it’s done', [await p.evaluate(() => /"""all the floors at four"""/i.test(window.__said[0] || '')), await p.locator('[data-rate-kept] span').first().textContent()], (x) => x[0] && /^All floors at \$4/.test(x[1]))
    /* never mind */
    await p.click('[data-talk-mic]'); await p.waitForTimeout(600); await p.click('[data-talk-drop]'); await p.waitForTimeout(900); is('voice: ✕ throws it away', [await p.evaluate(() => window.__said.length), await p.inputValue('[data-talk-text]')], [1, ''])
    is('voice: no errors', p.errs, [])
    await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
