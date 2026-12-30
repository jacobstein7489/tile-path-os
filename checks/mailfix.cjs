/* made-up emails, for the checks and the pictures: a designer on a job, a contractor who doesn't say which, a long one, a bill, one that
 * didn't go out, one only for the owners. Nobody in here is real */
exports.seedMail = (p, o = {}) => p.evaluate((o) => {
  /* (the page's own day: New York's clock) */
  const at = (days, hm) => { const [h, m] = hm.split(':').map(Number), d = new Date(`${o.today || '2026-12-28'}T00:00:00-05:00`); return new Date(d.getTime() - days * 864e5 + h * 3600e3 + m * 6e4).toISOString() }
  const pdf = (i, name, size) => ({ i, path: `mail/x/${i}.pdf`, type: 'application/pdf', size, name }), pic = (i, name) => ({ i, path: `mail/x/${i}.jpg`, type: 'image/jpeg', size: 240000, name })
  const long = Array.from({ length: 14 }, (_, i) => `${['The kitchen floor stays as it was.', 'For the powder room we are going with the smaller size.', 'The niche gets the same tile as the wall.', 'Please keep the grout joint at one eighth.'][i % 4]} Line ${i + 1}.`).join('\n')
  const S = window.__store.getState(), jobs = Object.values(S.jobs), j = (n) => jobs.find((x) => x.name === n)?.id, A = o.a || '119', B = j('828 Clyde') || jobs[1].id
  const RINA = { email: 'rina@valestudio.example', name: 'Rina Vale' }, SAM = { email: 'sam@oakline.example', name: 'Sam Oak' }, BOX = 'office@cobble.example', US = [{ email: BOX, name: 'Cobblestone' }]
  const list = [
    { id: 'mail.a1', jobId: A, unread: false, mail: { from: RINA.email, name: RINA.name, to: US, cc: [SAM], subject: 'Tile for the master bath', body: 'Hi,\n\nHere is the quantity sheet for the master bath, and two photos of the niche.\n\nThe shower wall is the 12 x 24, stacked. Let me know if the count looks right.\n\nRina', at: at(1, '10:20'), mid: '<a1@x>', th: 'th-a', box: BOX, topic: 'job', how: 'said', files: [pdf(0, 'Master bath quantities.pdf', 184000), pic(1, 'Niche left.jpg'), pic(2, 'Niche right.jpg')] } },
    { id: 'mail.a2', jobId: A, unread: false, by: 'ys', mail: { from: BOX, name: 'Yanky', to: [RINA], subject: 'Re: Tile for the master bath', body: 'Thanks Rina. The count looks right. When does the tile come?', at: at(1, '11:02'), mid: '<a2@x>', refs: ['<a1@x>'], th: 'th-a', box: BOX, echo: true, by: 'ys', topic: 'job', how: 'thread' } },
    { id: 'mail.a3', jobId: A, unread: true, mail: { from: RINA.email, name: RINA.name, to: US, subject: 'Re: Tile for the master bath', body: 'The store says next Thursday. I will send the tracking when I have it.', at: at(0, '8:05'), mid: '<a3@x>', refs: ['<a1@x>', '<a2@x>'], th: 'th-a', box: BOX, topic: 'job', how: 'thread', whose: 'ys' } },
    { id: 'mail.b1', unread: true, mail: { from: SAM.email, name: SAM.name, to: US, subject: 'Question about the niche', body: 'Can you make the niche two inches taller? The client changed her mind.', at: at(0, '7:40'), mid: '<b1@x>', th: 'th-b', box: BOX, topic: 'job', whose: 'ys' } },
    { id: 'mail.c1', jobId: B, unread: false, mail: { from: RINA.email, name: RINA.name, to: US, subject: 'Changes from the meeting', body: long, all: 'mail/c1/all.txt', at: at(2, '15:30'), mid: '<c1@x>', th: 'th-c', box: BOX, topic: 'job', how: 'said', files: [pdf(0, 'Plans rev 3.pdf', 5400000)], big: ['Walkthrough.mov'] } },
    { id: 'mail.m1', jobId: B, unread: true, kind: 'money', for: ['ys', 'hudy', 'accounting'], mail: { from: 'billing@stonehouse.example', name: 'Stone House', to: US, subject: 'Invoice 2207', body: 'Your invoice is attached. It is due January 15.', at: at(0, '6:15'), mid: '<m1@x>', th: 'th-m', box: BOX, topic: 'money', how: 'said', whose: 'ys', files: [pdf(0, 'Invoice 2207.pdf', 60000)] } },
    { id: 'mail.f1', jobId: B, unread: true, by: 'ys', mail: { from: BOX, name: 'Yanky', to: [SAM], subject: 'Re: Start date', body: 'We start Monday at 8.', at: at(0, '7:55'), th: 'th-f', box: BOX, echo: true, by: 'ys', topic: 'job', state: 'failed', why: 'The mailbox is full' } },
  ].map((n) => ({ text: `${n.mail.name}: ${n.mail.subject}`, when: 'Just now', kind: 'field', ...n }))
  S.commit((s) => {
    if (o.only) s.notices = s.notices.filter((n) => !n.mail)
    s.notices.unshift(...list)
    list.filter((n) => n.jobId && !n.for).forEach((n) => (n.mail.files || []).forEach((f) => s.files.push({ id: `${n.id}.${f.i}`, jobId: n.jobId, name: f.name, type: f.type, size: f.size, kind: /quantit/i.test(f.name) ? 'paperwork' : /plans/i.test(f.name) ? 'plans' : /image/.test(f.type) ? 'photo' : 'other', at: 'Dec 29', path: f.path, from: 'Email', who: n.mail.name, mail: n.id, ...(/image/.test(f.type) ? { thumb: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${f.i === 1 ? '#c9b79a' : '#a8b9b0'}"/><rect x="140" y="60" width="120" height="180" fill="#f4efe6"/></svg>`)}` } : {}) })))
  }, undefined, { undo: false })
  return { A, B }
}, o)
