/* a made-up contractor with two jobs, what he wrote on WhatsApp, what we wrote him, and what we wrote each other */
module.exports = async (p, o = {}) => {
  await p.evaluate((o) => {
    const S = window.__store, s = S.getState(), R = window.__REAL
    R.admin = true
    window.__sent = []; window.__chat = []
    R.waHow = async () => ({})
    R.waSend = async (phone, text) => { window.__sent.push({ phone, text }); return { ok: true, id: 'sid-' + window.__sent.length + '-000000', from: '+17325550100' } }
    R.waSendForm = async (phone, key, params, wait, page) => { window.__sent.push({ phone, key, params, page }); return { ok: true, id: 'sid-f' + window.__sent.length + '-000000', from: '+17325550100' } }
    R.waForms = async () => ({ ok: true, forms: ['reply', 'po', 'check', 'ask', 'update', 'night', 'photos', 'remind', 'happened'].map((key) => ({ key, name: 'x', status: o.forms || 'pending' })) })
    R.chatSend = async (d) => {
      window.__chat.push(d)
      if (o.chat === 'own') return { ok: true, link: 'https://cobblestone.lovable.app/v/m.x.y.z', got: Object.fromEntries(d.to.map((t) => [t.p, { ok: false, own: true, why: 'WhatsApp doesn’t let the office’s number write to them first' }])) }
      if (o.chat === 'bad') return { ok: true, link: '', got: Object.fromEntries(d.to.map((t) => [t.p, { ok: false, why: 'WhatsApp didn’t take it' }])) }
      if (o.chat === 'off') return null
      const at = new Date().toISOString()
      setTimeout(() => S.getState().commit((x) => { for (const t of d.to) x.notices.unshift({ id: `wa.c.${d.id}.${t.p}`, jobId: d.jobId, text: `${d.from}: ${d.words}`, when: 'Just now', kind: 'field', unread: false, wa: { from: '+1' + t.p, to: '', body: d.words, type: 'text', at, echo: true, done: true, by: d.by, msg: d.id, sid: 'sid-c-' + d.id, state: 'delivered', stateAt: at } }) }, undefined, { undo: false }), 60)
      return { ok: true, link: 'https://cobblestone.lovable.app/v/m.x.y.z', got: Object.fromEntries(d.to.map((t) => [t.p, { ok: true }])) }
    }
    R.chatLink = async () => 'https://cobblestone.lovable.app/v/m.x.y.z'
    const at = (min) => new Date(Date.now() - min * 60000).toISOString()
    const pic = (a, b, w) => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const x = c.getContext('2d'); const g = x.createLinearGradient(0, 0, 640, 480); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 640, 480); x.strokeStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 640; i += 80) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 480); x.stroke() } for (let i = 0; i < 480; i += 80) { x.beginPath(); x.moveTo(0, i); x.lineTo(640, i); x.stroke() } x.fillStyle = '#fff'; x.font = '600 34px sans-serif'; x.fillText(w, 28, 440); return c.toDataURL('image/jpeg', 0.8) }
    const line = (n, min, jobId, wa) => ({ id: 'wa.t' + n, ...(jobId ? { jobId } : {}), text: (wa.echo ? 'Yanky: ' : '') + (wa.body || ''), when: 'Just now', kind: 'field', unread: !!wa.fresh, wa: { from: '+17325550177', to: wa.echo ? '' : '+17325550100', us: '+17325550100', name: wa.echo ? undefined : 'Sam Ortiz', type: 'text', at: at(min), done: true, ...wa } })
    s.commit((x) => {
      /* (Dec 30) by hand is the way it is (hand.cjs): this is another number, connected on purpose */
      if (!o.hand) { x.rules.waSoft = true; x.rules.waForms = true }
      const sam = { id: 'k1', name: 'Sam Ortiz', role: 'Project manager', phone: '(732) 555-0177', email: 'sam@example.com' }
      for (const id of ['harbor', 'cedar']) { x.jobs[id].contacts = [sam]; x.jobs[id].client = 'Maple Ridge Homes'; x.jobs[id].site = 'yakov' }
      x.jobs.harbor.crew = 'philip'; x.jobs.harbor.pm = 'ys'; x.jobs.harbor.clientId = x.jobs.harbor.clientId || Object.keys(x.clients)[0]
      x.notices = x.notices.filter((n) => !n.wa)
      x.messages = {}
      x.files.unshift({ id: 'fpic1', jobId: 'harbor', name: 'powder.jpg', type: 'image/jpeg', size: 210000, by: 'yakov', at: at(70), folder: 'photo', url: pic('#8aa79a', '#3d5a4c', 'Powder room, west wall') , thumb: pic('#8aa79a', '#3d5a4c', 'Powder room, west wall') })
      x.chat = [
        { id: 'cm1', jobId: 'harbor', who: 'yakov', text: 'They prepped the wrong wall in the powder room. It’s the west wall, not the one by the door.', date: 'Dec 28', time: '10:10 AM', at: at(72), media: [{ id: 'fpic1', kind: 'photo' }] },
        { id: 'cm2', jobId: 'harbor', who: 'office', text: 'Tell Sam before they close it up.', date: 'Dec 28', time: '10:14 AM', at: at(66) },
      ]
      x.notices.unshift(
        line(1, 1500, 'harbor', { body: 'Hi, when are you starting at 48 Harbor?' }),
        line(2, 1480, 'harbor', { echo: true, body: 'Yanky: Monday morning. Is the plumbing closed?', sid: 'sid-00000001', state: 'read', stateAt: at(1470) }),
        line(3, 58, 'harbor', { body: 'Which wall? The plumber is here till 2.', fresh: true }),
        line(4, 44, 'cedar', { body: 'Also at 12 Cedar the niche came in the wrong size', fresh: true }),
        line(5, 40, '', { body: 'Can someone come look at it tomorrow?', fresh: true, topic: 'job', whose: 'ys' }))
    }, undefined, { undo: false })
  }, o)
  await p.waitForTimeout(200)
}
