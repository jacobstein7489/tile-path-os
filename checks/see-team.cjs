/* a picture of the chat with one of ours in the Inbox, with what went to his WhatsApp in it. env: SIZE */
const { start, open, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZE || 'desk').split(',')) {
    const p = await open(b, size), at = (m) => new Date(Date.parse('2026-12-28T15:00:00-05:00') - m * 60000).toISOString()
    await p.evaluate((T) => window.__store.getState().commit((s) => {
      s.team.forEach((m) => { if (m.key === 'yakov') m.phone = '(732) 555-0111' }); s.notices = s.notices.filter((n) => !n.wa)
      const r = (msg, body, m, wa = {}) => s.notices.unshift({ id: `wa.t.${msg}.7325550111`, jobId: '119', text: 'x', when: 'Just now', kind: 'field', unread: false, wa: { from: '+17325550111', to: '', body, type: 'text', at: T[m], echo: true, done: true, by: 'ys', team: 'yakov', msg, sid: 's' + msg, us: '+17325550100', ...wa } })
      r('k1', 'The tile is in. Can you start tomorrow?', 30, { state: 'read' }); r('k2', 'Look at the west wall\n\nSee the video: https://cobblestone.lovable.app/v/m.119.k2.abcdefghijklmnopqrstuvwx', 29, { state: 'delivered' })
      s.notices.unshift({ id: 'wa.y1', jobId: '119', text: 'x', when: 'Just now', kind: 'field', unread: true, wa: { from: '+17325550111', to: '+17325550100', body: 'Yes, tomorrow at 8', type: 'text', at: T[10], done: true, how: 'reply' } }); r('k3', 'And bring the saddles', 5, { waiting: true, sid: undefined })
    }, undefined, { undo: false }), Object.fromEntries([30, 29, 10, 5].map((m) => [m, at(m)])))
    await st(p, (s) => s.go({ page: 'inbox' })); await p.waitForTimeout(500); await p.locator('[data-wa-chat="7325550111"] [data-inbox-line]').click(); await p.waitForTimeout(600); await shot(p, `team-${size}`); is(size + ': no errors', p.errs, []); await p.context().close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})()
