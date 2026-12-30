/* pictures of the emails: the Inbox, a conversation, a job's chat, Settings. env: SIZE, WHAT (inbox,talk,which,long,bill,chat,answer,set,none) */
const { start, open, st, shot, is, done } = require('./lib.cjs'), { seedMail } = require('./mailfix.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZE || 'desk').split(',')) for (const what of (process.env.WHAT || 'inbox').split(',')) {
    const p = await open(b, size), { A, B } = await seedMail(p); await p.waitForTimeout(300)
    if (['set', 'none'].includes(what)) {
      await p.evaluate((none) => { const R = window.__REAL; R.cloud = true; R.admin = true; R.mail = { status: async () => ({ configured: true, domains: [{ name: 'cobble.example', status: 'verified' }] }) }; R.mailBoxes = async () => ({ ok: true, boxes: none ? [] : [{ key: 'GOOGLE_MAIL_API_KEY', kind: 'gmail', word: 'Gmail', email: 'office@cobble.example', ok: true, kept: 34, behind: true }, { key: 'GOOGLE_MAIL_API_KEY_1', kind: 'gmail', word: 'Gmail', email: 'books@cobble.example', ok: true, kept: 0 }, { key: 'MICROSOFT_OUTLOOK_API_KEY', kind: 'outlook', word: 'Outlook', email: 'estimates@cobble.example', ok: false, why: 'Its sign-in ran out. Connect it again in Lovable', kept: 6 }] }); window.__store.getState().commit((s) => { s.rules.mailIn = { on: { 'office@cobble.example': new Date().toISOString(), 'estimates@cobble.example': new Date().toISOString() }, whose: { 'office@cobble.example': 'ys' } } }, undefined, { undo: false }) }, what === 'none')
      await st(p, (s) => s.go({ page: 'settings' })); await p.waitForTimeout(500); await p.locator('button:has-text("Email"):visible').first().click(); await p.waitForTimeout(700)
    } else if (['chat', 'answer', 'menu'].includes(what)) {
      await st(p, (s, A) => s.open({ t: 'chat', jobId: A }), A); await p.waitForTimeout(700)
      if (what === 'answer') { await p.locator('[data-chat-answer]').last().click(); await p.waitForTimeout(400); await p.fill('[data-chat-text]', 'Thursday works. We will be there at 8.') }
      if (what === 'menu') { const l = p.locator('[data-chat-line="mail.a3"]'); if (size === 'phone') { await l.scrollIntoViewIfNeeded(); await l.locator('[data-chat-bubble]').dispatchEvent('contextmenu') } else { await l.hover(); await l.locator('[data-chat-menu]').click() } await p.waitForTimeout(300) }
    } else {
      await st(p, (s) => s.go({ page: 'inbox' })); await p.waitForTimeout(600)
      const key = { talk: 'th-a', which: 'th-b', long: 'th-c', bill: 'th-m', failed: 'th-f' }[what]
      if (key) { await p.locator(`[data-mail-chat="${key}"] [data-inbox-line]`).click(); await p.waitForTimeout(600) }
    }
    await shot(p, `mail-${size}-${what}`); is(`${size} ${what}: no errors`, p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
