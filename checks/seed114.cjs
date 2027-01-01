/* 114 as he has it: touch-ups from a checklist, to-dos that came from a WhatsApp video (made up) */
const seed = (p, stage) => p.evaluate(async ({ stage }) => {
  /* a made-up video, one second long, drawn here */
  const film = async (color, words) => { const c = document.createElement('canvas'); c.width = 320; c.height = 240; const g = c.getContext('2d'), paint = (k) => { g.fillStyle = color; g.fillRect(0, 0, 320, 240); g.fillStyle = '#fff'; g.font = 'bold 34px sans-serif'; g.fillText(words, 30, 130); g.fillRect(20 + k, 180, 40, 12) }
    paint(0); const st = c.captureStream(12), r = new MediaRecorder(st, { mimeType: 'video/webm' }), bits = []; r.ondataavailable = (e) => bits.push(e.data); const over = new Promise((res) => { r.onstop = res }); r.start(); for (let i = 0; i < 14; i++) { paint(i * 8); await new Promise((x) => setTimeout(x, 70)) } r.stop(); await over; return URL.createObjectURL(new Blob(bits, { type: 'video/webm' })) }
  const R = window.__REAL; const v1 = await film('#7c6f5a', 'NICHE'), v2 = await film('#4d6b78', 'GAP'); R.files = { ...(R.files || {}), url: async (path) => ({ 'wa/v1': v1, 'wa/v2': v2 })[path] || '', put: async () => 'x', remove: async () => undefined }
  const now = Date.now(), at = (m) => new Date(now - m * 60000).toISOString()
  window.__store.getState().commit((s) => {
    const J = (id, name, st) => { s.jobs[id] = { ...JSON.parse(JSON.stringify(Object.values(s.jobs)[0])), id, name, address: `${name}, Lakewood, NJ`, client: 'Sample Client', stage: st, crew: 'philip', site: 'yakov', issues: [], hold: undefined, qb: undefined } }
    J('elm', '114 Elm Place', stage); s.tasks = s.tasks.filter((t) => t.jobId !== 'elm'); s.punch = s.punch.filter((x) => x.jobId !== 'elm'); s.notices = s.notices.filter((n) => !n.wa)
    const T = (id, title, x = {}) => s.tasks.unshift({ id, jobId: 'elm', title, type: 'Field', owner: 'yakov', for: ['site'], state: 'now', due: 'Tomorrow', log: [{ date: 'Dec 28', time: '5:09 PM', who: 'system', text: 'Created' }], ...x })
    T('tu', 'Touch-ups', { action: { label: 'Open the list', kind: 'tab:touchups' }, due: 'Dec 26' }); T('wp', 'Check and fix the waterproofing', { tone: 'bad', media: ['wa1.0'], detail: '(732) 555-0142 on WhatsApp: “This niche needs to be fixed. Also, the waterproofing is not so good, okay?”' }); T('trim', 'Figure out tile trim', { due: 'Today', owner: 'ys' }); T('old', 'Send the grout color', { state: 'done', doneAt: 'Dec 27', doneOn: '2026-12-27' })
    const P = (id, text, x = {}) => s.punch.push({ id, jobId: 'elm', taskId: 'tu', text, where: '', owner: 'philip', status: 'open', ...x })
    P('p1', 'Install bench, guest bathroom'); P('p2', 'Fix the niche', { media: ['wa1.0'], taskId: undefined, note: '(732) 555-0142 on WhatsApp: “This niche needs to be fixed. Also, the waterproofing is not so good, okay?”' })
    s.files.push({ id: 'wa1.0', jobId: 'elm', name: 'Video.webm', size: 9, type: 'video/webm', kind: 'photo', path: 'wa/v1', at: 'Dec 28', by: '' })
    s.notices.unshift({ id: 'wa1', jobId: 'elm', text: '(732) 555-0142: video', when: 'Just now', kind: 'field', unread: true, wa: { from: '+17325550142', to: '', type: 'video', body: '', heard: 'This niche needs to be fixed. Also, the waterproofing is not so good, okay?', at: at(6), done: true, made: ['p2', 'wp'], filed: true, media: [{ type: 'video/webm' }], files: [{ i: 0, type: 'video/webm', path: 'wa/v1', name: '' }] } })
    s.notices.push({ id: 'wa0', jobId: 'elm', text: 'x', when: "12 days ago", kind: "field", unread: false, wa: { from: '+17325550142', to: '', type: 'text', body: 'There is a leak in the attic', at: at(12 * 24 * 60), done: true, made: ["leak"] } })
    for (let i = 0; i < 9; i++) s.notices.push({ id: 'wb' + i, jobId: 'elm', text: 'x', when: 'x', kind: 'field', unread: false, wa: { from: '+17325550142', to: '', type: 'text', body: `An older message, number ${i}. It has a few words in it so it takes some room on the screen.`, at: at(60 * 24 * 2 + i), done: true } })
    s.tasks.unshift({ id: 'leak', jobId: 'elm', title: 'Check the leak in the attic', type: 'Field', owner: 'yakov', for: ['site'], state: 'now', due: 'Today', log: [] })
  }, undefined, { undo: false })
}, { stage })

module.exports = { seed }
