/* (Dec 29, 10:51) a message of ours in the chat: no address in it, a button that opens what he sees, and how far it got */
const { start, open, seedQb, openWin, shot, st, is, done, APP } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const p = await open(b, size, { scale: 2 }); await seedQb(p)
    await p.evaluate(() => {
      const S = window.__store, s = S.getState(), R = window.__REAL
      R.admin = true
      window.__asked = []
      R.waHow = async (ids) => { window.__asked.push(ids); return { 'sid-new-000001': { state: 'delivered', at: new Date().toISOString() } } }
      R.waSend = async () => ({ ok: true, id: 'sid-again-0001', from: '+17325550100' })
      R.waSendForm = async () => ({ ok: true, id: 'sid-form-0001', from: '+17325550100' })
      R.waForms = async () => ({ ok: true, forms: [{ key: 'reply', name: 'x', status: 'approved' }, { key: 'check', name: 'x', status: 'none' }, { key: 'po', name: 'x', status: 'none' }] })
      s.commit((x) => {
      x.rules.waSoft = true; x.rules.waForms = true
        x.rules.poCheck = { name: 'David', phone: '(732) 555-0199', email: 'david@example.com', picked: true }
        x.rules.crewRates.philip['q-niche'] = 100; x.rules.crewRates.philip['q-saddle'] = 25
      }, undefined, { undo: false })
    })
    /* a PO that's with David */
    const id = await p.evaluate(async (APP) => {
      const S = window.__store
      const F = await import(`/@fs${APP}/src/tileos/features/flows2.ts`), E = await import(`/@fs${APP}/src/tileos/features/poest.ts`), C = await import(`/@fs${APP}/src/tileos/features/pocheck.ts`)
      const s = S.getState(), rates = s.rules.crewRates.philip
      const from = E.poFromEstimates(s, 'harbor', (id) => rates[id] || 0, undefined, ['e1'])
      const lines = (from?.lines || from || [])
      const id = F.bookInstaller('harbor', 'philip', { send: false, quiet: true, lines, ests: ['e1'] })
      C.sendToCheck(id); S.getState().closeAll()
      return id
    }, APP)
    is(size + ': a PO with David', /^PO-/.test(id || ''))
    await p.evaluate((id) => {
      const S = window.__store, at = (min) => new Date(Date.now() - min * 60000).toISOString(), L = 'https://cobblestone.lovable.app'
      const line = (n, min, wa) => ({ id: 'wa.t' + n, text: (wa.echo ? 'Yanky: ' : '') + (wa.body || ''), when: 'Just now', kind: 'field', unread: false, wa: { from: '+17325550199', to: '', type: 'text', at: at(min), done: true, ...wa } })
      S.getState().commit((x) => {
        x.notices = x.notices.filter((n) => !n.wa)
        x.notices.unshift(
          line(1, 1600, { body: 'Send me the PO for Harbor', to: '+17325550100', name: 'David Gross' }),
          line(2, 1500, { echo: true, by: 'ys', body: 'Hi David, the PO for 48 Harbor Lane is ready for you to check. Open it to change it, send it on, or send it back.', form: 'check', page: `${L}/p/c.${id}.abcdefghijklmnopqrstuvwx`, sid: 'sid-form-000000', us: '+17325550100', state: 'read', stateAt: at(1490) }),
          line(3, 40, { body: 'Got it', to: '+17325550100', name: 'David Gross' }),
          line(4, 30, { echo: true, by: 'ys', body: `Hi David, please approve Philip’s PO for 48 Harbor Lane, $18,320. Open it to approve it or change it: ${L}/p/c.${id}.abcdefghijklmnopqrstuvwx`, sid: 'sid-old-000000', us: '+17325550100', state: 'delivered', stateAt: at(29) }),
          line(5, 20, { echo: true, by: 'ys', body: 'Are you there?', sid: 'sid-bad-000000', us: '+17325550100', state: 'failed', failed: 'WhatsApp couldn’t deliver it. The number may not be on WhatsApp, or their WhatsApp is out of date.', told: true }),
          line(6, 1, { echo: true, by: 'ys', body: 'I’ll call you in ten minutes', sid: 'sid-new-000001', us: '+17325550100' }))
      }, undefined, { undo: false })
      S.getState().closeAll(); S.getState().go({ page: 'inbox' })
    }, id)
    await p.waitForTimeout(600)
    const list = await p.evaluate(() => document.querySelector('[data-wa-chat]')?.innerText || '')
    is(size + ': no address in the list', /https?:/.test(list), false)
    await p.click('[data-wa-chat]:visible'); await p.waitForTimeout(900)
    const chat = await p.evaluate(() => ({ text: document.querySelector('[data-wa-thread]')?.innerText || '', states: [...document.querySelectorAll('[data-wa-thread] [data-wa-time]')].map((e) => e.innerText), pages: [...document.querySelectorAll('[data-wa-page]')].map((e) => e.innerText.trim()), hint: document.querySelector('[data-wa-text]')?.placeholder }))
    is(size + ': no address in the chat', /https?:|lovable/.test(chat.text), false)
    is(size + ': the button, twice', chat.pages, ['Check the PO', 'Check the PO'])
    is(size + ': how far each got', chat.states.map((x) => x.split(' · ')[1] || ''), ['', 'Read', '', 'Delivered', '', 'Delivered'])
    is(size + ': it asked for the ones not read', await p.evaluate(() => window.__asked[0]), ['sid-old-000000', 'sid-new-000001'])
    is(size + ': what number it goes from', chat.hint, 'From (732) 555-0100')
    is(size + ': the one that didn’t go says why', /It didn’t go\. WhatsApp couldn’t deliver it/.test(chat.text))
    await shot(p, `wal-${size}-chat`)
    /* what he sees */
    await p.click('[data-wa-page]:visible >> nth=1'); await p.waitForTimeout(1200)
    const his = await p.evaluate(() => { const f = document.querySelector('[data-sendpo-page]'); return { h: [...document.querySelectorAll('h1,h2')].map((x) => x.innerText).join('|'), page: f?.contentDocument?.body?.innerText?.slice(0, 200) || '', wide: f ? f.contentDocument.documentElement.scrollWidth <= f.contentDocument.documentElement.clientWidth + 1 : null } })
    is(size + ': what David sees', /What David sees/.test(his.h)); is(size + ': his page', /48 Harbor Lane[\s\S]*\$18,320/.test(his.page)); is(size + ': fits', his.wide)
    await shot(p, `wal-${size}-page`)
    await p.click('[data-tab=wa]:visible'); await p.waitForTimeout(250)
    is(size + ': the message he got', await p.evaluate(() => [document.querySelector('[data-wa-button]')?.innerText.trim(), document.querySelector('[data-wa-got]')?.innerText, document.querySelector('[data-wa-from]')?.innerText]), ['Check the PO', 'Delivered', '(732) 555-0100'])
    await shot(p, `wal-${size}-wa`)
    await p.keyboard.press('Escape'); await p.waitForTimeout(400)
    is(size + ': back in the chat', await p.evaluate(() => !!document.querySelector('[data-wa-thread]') && window.__store.getState().modals.length), 0)
    /* the PO itself says how far it got */
    await openWin(p, { t: 'ipo', id }); await p.waitForTimeout(400)
    is(size + ': on the PO', await p.evaluate(() => [...document.querySelectorAll('[data-po-line],[data-ipo-line],p,div,span')].map((e) => e.innerText || '').some((t) => /^PO-\d+ · Sent \w+ \d+ · Delivered \d+:\d\d [AP]M/.test(t.trim()))))
    await shot(p, `wal-${size}-po`)
    /* one that didn't go after all: the PO says so */
    await p.evaluate(() => { const S = window.__store; S.getState().commit((x) => { const n = x.notices.find((y) => y.id === 'wa.t4'); n.wa.state = 'failed'; n.wa.failed = 'It’s been more than a day since they wrote to the office.' }, undefined, { undo: false }) })
    await p.evaluate(async (APP) => { const m = await import(`/@fs${APP}/src/tileos/features/waline.tsx`); m.takeStates() }, APP); await p.waitForTimeout(400)
    is(size + ': didn’t reach him, on the PO', await p.evaluate(() => /David doesn’t have it on WhatsApp yet\.\s*It’s been more than a day/.test(document.body.innerText)))
    await shot(p, `wal-${size}-missed`)
    is(size + ': no errors', p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
