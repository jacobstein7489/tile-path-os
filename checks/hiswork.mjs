/* (Dec 31, 16:57, Jacob: "I want to know if the vendor and the GC's portal is worked out") an installer's own page, the work side: his jobs, when he's on
 * each, what's left for him, a PO that waits for his yes, Done on each thing to fix. As it is now, only what's his, and only what he was told.
 * A made-up database: nothing goes out. node checks/hiswork.mjs */
import { load } from './loadts.mjs'
import { fakeDb } from './fakedb.mjs'
let ok = 0, bad = 0
const is = (w, g, x = true) => { const good = typeof x === 'function' ? x(g) : JSON.stringify(g) === JSON.stringify(x); if (good) ok++; else { bad++; console.log('✗', w, '\n   got ', JSON.stringify(g), '\n   want', typeof x === 'function' ? '(a rule)' : JSON.stringify(x)) } }
process.env.LIST_LINK_SECRET = 'made-up'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'made-up'
const F = fakeDb(); globalThis.__db = F.db; globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ data: [] }), text: async () => '' })
const H = await load('tileos/lib/hiswork.ts'), P = await load('lib/listpage.ts'), S = await load('lib/list.server.ts'), B = await load('lib/bill.server.ts')
const T = '2026-12-31', J = (id, name, stage, x = {}) => ({ id, name, stage, address: `${name}, Lakewood, NJ`, ...x }), po = (id, jobId, status, crew = 'philip') => ({ id, jobId, crew, status }), bk = (jobId, start, end, x = {}) => ({ jobId, crew: 'philip', start, end, ...x }), pu = (id, jobId, text, x = {}) => ({ id, jobId, text, owner: 'philip', status: 'open', ...x })
const R = (name, ...xs) => ({ name, surfaces: xs.map(([n, pct]) => ({ name: n, sf: 100, pct })) })
const base = () => ({
  who: 'philip', today: T,
  jobs: [J('now', '48 Harbor Lane', 'installation'), J('touch', '12 Sample Road', 'punch'), J('soon', '9 Later Court', 'scheduled'), J('nodate', '3 Maybe Way', 'ready'), J('ask', '77 New Street', 'setup'), J('plan', '5 Planned Place', 'setup'), J('over', '1 Old Lane', 'complete'), J('hold', '8 Stop Street', 'installation', { hold: { on: 'Dec 20' } }), J('other', '2 Leo Lane', 'installation')],
  installer: { now: 'philip', touch: 'philip', soon: 'philip', nodate: 'philip', ask: 'philip', plan: 'philip', over: 'philip', hold: 'philip', other: 'leo' },
  rooms: { now: [R('Girls bath', ['Floor', 100], ['Walls', 40], ['Waterproofing', 0]), R('Kitchen', ['Floor', 100]), { ...R('Boys bath', ['Floor', 0]), floor: '2nd floor' }], soon: [R('Den', ['Floor', 0])] },
  bookings: [bk('now', '2026-12-28', '2027-01-08'), bk('soon', '2027-01-11', '2027-01-20'), bk('touch', '2027-01-04', '2027-01-04', { label: 'Return visit' }), bk('plan', '2027-02-01', '2027-02-05', { status: 'pending' })],
  punch: [pu('a', 'touch', 'regrout the niche', { where: 'Master bath', due: 'Dec 28', media: ['f1', 'f2'] }), pu('b', 'touch', 'Caulk the tub', { owner: undefined, note: 'Due Jan 4', where: 'To place' }), pu('c', 'touch', 'Clean the haze', { status: 'verify', byLinkWho: 'philip', byLink: '2026-12-30T15:00:00Z' }), pu('d', 'touch', 'Old one', { status: 'verified', byLinkWho: 'philip', byLink: '2026-12-01T15:00:00Z' }), pu('e', 'touch', 'Leo’s own', { owner: 'leo' }), pu('f', 'over', 'One loose tile'), pu('g', 'other', 'Nobody’s, on Leo’s job', { owner: undefined })],
  tasks: [{ id: 't1', jobId: 'now', title: 'Bring to 48 Harbor Lane: 2 bags of grout', owner: 'philip', state: 'now', due: '2026-12-31' }, { id: 't2', jobId: 'now', title: 'Done already', owner: 'philip', state: 'done' }],
  pos: [po('PO-1', 'now', 'Accepted'), po('PO-2', 'nodate', 'Accepted'), po('PO-3', 'ask', 'Sent'), po('PO-4', 'plan', 'Draft'), po('PO-5', 'other', 'Accepted', 'leo'), po('PO-6', 'over', 'Accepted'), po('PO-7', 'now', 'Accepted')],
})
{ const w = H.hisWork(base()), by = (id) => w.jobs.find((j) => j.id === id)
  is('his jobs with something there: where he is now first, then what’s to fix', w.jobs.map((j) => j.id), ['now', 'touch', 'over'])
  is('its address, without the job’s name said twice', [by('now').address, by('now').place], ['48 Harbor Lane, Lakewood, NJ', 'Lakewood, NJ'])
  is('coming up: the next one first, then no date yet, then on hold', w.soon.map((j) => [j.id, j.start || '', j.stand || '']), [['soon', '2027-01-11', ''], ['nodate', '', ''], ['hold', '', 'hold']])
  is('a PO he didn’t answer: said once, on top', w.wait, [{ po: 'PO-3', job: '77 New Street' }])
  is('only planned for him, not told yet: not on it; somebody else’s: not on it', [...w.jobs, ...w.soon].some((j) => ['plan', 'other', 'ask'].includes(j.id)), false)
  is('he’s there now; he goes back Monday', [by('now').stand, by('touch').start, by('touch').back], ['now', '2027-01-04', true])
  is('to fix: his, and nobody’s yet on his job; late in words, a day ahead in words', by('touch').fix.map((f) => [f.id, f.text, f.where || '', f.when || '', !!f.late, f.media.length]), [['a', 'Regrout the niche', 'Master bath', 'Was due Dec 28', true, 2], ['b', 'Caulk the tub', '', 'By Mon, Jan 4', false, 0]])
  is('what he said is done: two weeks, then gone', by('touch').done.map((f) => [f.id, f.done, !!f.undo]), [['c', 'his', true]])
  is('one loose tile on a job that’s over: still his to fix', by('over').fix.map((f) => f.id), ['f'])
  is('to do, without the job’s name in it', by('now').todo, [{ text: 'Bring 2 bags of grout', when: 'Today' }])
  is('still to install: a room at a time, not the prep', by('now').rooms, [{ name: 'Girls bath', what: 'Walls', pct: 70 }, { name: '2nd floor, Boys bath', what: 'Floor', pct: 0 }])
  is('his POs there', by('now').pos, ['PO-1', 'PO-7']); is('how many to fix', w.left, 3)
  const html = P.renderList({ name: 'Philip', work: w, media: (id) => (id === 'f1' ? { kind: 'photo', url: 'https://files.example/f1' } : { kind: 'video', url: 'https://files.example/f2' }), po: (id) => `/p/${id}`, tabs: { work: '/l/x', bill: '/p/b.x' } })
  is('the page says it: how many, on how many jobs', /3 things to fix on 2 jobs\./.test(html)); is('two tabs: his bill beside it', [/<nav class="tb"><a class="on" aria-current="page">Your work<i>3<\/i><\/a><a href="\/p\/b\.x">Your bill<\/a><\/nav>/.test(html)], [true])
  is('nothing of anybody else’s', /Leo/.test(html), false); is('nothing undefined', /undefined|NaN|\[object/.test(html), false); is('its PO opens; two: by their numbers', [/href="\/p\/PO-3"/.test(html), />PO-1<\/a>/.test(html), />PO-7<\/a>/.test(html), /See your PO/.test(html)], [true, true, true, true])
  const none = P.renderList({ name: 'Jose', work: { jobs: [], soon: [], wait: [], left: 0 }, media: () => undefined, po: () => undefined }); is('nothing yet: it says when his jobs come', [/Nothing to fix right now\. Thank you!/.test(none), /once you accept their PO/.test(none), /class="tb"/.test(none.split('<body')[1])], [true, true, false]) }
{ const E = await load('lib/esc.ts'); is('an address beyond the job’s name: never half a street', [['48 Harbor Lane', '48 Harbor Lane, Toms River, NJ'], ['828 Clyde', '828 Clyde St, Brooklyn NY'], ['828 Clyde St', '828 Clyde St, Brooklyn NY'], ['48 Harbor Lane', '48 harbor lane'], ['48 Harbor Lane', '48 Harbor Lane Toms River'], ['The Smith house', '5 Oak Court, Lakewood'], ['12 Main', '12 Mainland Road']].map(([n, x]) => E.beyond(n, x)), ['Toms River, NJ', '828 Clyde St, Brooklyn NY', 'Brooklyn NY', '', 'Toms River', '5 Oak Court, Lakewood', '12 Mainland Road']) }
{ is('a day as it’s kept: which one', ['Dec 28', 'Jan 4', 'Jan 4, 2028', '2027-02-01', 'Today', ''].map((x) => H.isoOf(x, T) || ''), ['2026-12-28', '2027-01-04', '2028-01-04', '2027-02-01', '', '']) }
/* the real page, from the records */
{ const o = base(), day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date()); o.jobs.forEach((j) => F.put('jobs', j.id, j)); Object.entries(o.rooms).forEach(([k, r]) => F.put('rooms', k, r)); Object.entries(o.installer).forEach(([k, v]) => F.put('prep', k, { installer: v }))
  o.bookings.forEach((b, i) => F.put('bookings', 'b' + i, { ...b, ...(b.jobId === 'now' ? { start: day, end: day } : {}) })); o.punch.forEach((p) => F.put('punch', p.id, p.id === 'c' ? { ...p, byLink: new Date().toISOString() } : p)); o.tasks.forEach((t) => F.put('tasks', t.id, t)); o.pos.forEach((p) => F.put('ipos', p.id, p)); F.put('team', 'philip', { key: 'philip', first: 'Philip' }); F.put('files', 'f1', { id: 'f1', name: 'niche.jpg', type: 'image/jpeg', path: 'now/f1.jpg' }); F.put('files', 'f2', { id: 'f2', name: 'niche.mov', path: 'now/f2.mov' })
  const t = S.listToken('philip'), get = async (x = t) => { const r = await S.listPage(x); return [r.status, await r.text()] }, [st, html] = await get()
  is('his link opens it', [st, /<h1>Hi Philip<\/h1>/.test(html), /48 Harbor Lane/.test(html), /New PO for you<b>77 New Street/.test(html)], [200, true, true, true]); is('its picture and its video', [/<img src="https:\/\/files\.example\/object\/sign\/now\/f1\.jpg/.test(html), /<video[^>]*src="https:\/\/files\.example\/object\/sign\/now\/f2\.mov/.test(html)], [true, true])
  is('his bill is the tab beside it', html.includes(`href="/p/${B.billToken('philip')}"`)); is('not somebody else’s', [/2 Leo Lane/.test(html), /5 Planned Place/.test(html)], [false, false])
  is('a link that isn’t right', (await get('philip.aaaaaaaaaaaaaaaaaaaaaaaa'))[0], 404); is('a helper with no PO: no bill beside it', /class="tb"/.test((await get(S.listToken('jose')))[1].split('<body')[1]), false)
  const tick = (f, x = t) => S.listTick(x, f).then((r) => [r.status, r.headers.get('location')]), at = (id) => { const p = F.get('punch', id); return [p.status, p.byLinkWho || ''] }
  is('Done: fixed, to be checked, and back to where he was', [await tick({ done: 'a' }), at('a')], [[303, `/l/${encodeURIComponent(t)}#i-a`], ['verify', 'philip']]); is('taken back', [await tick({ undo: 'a' }), at('a')].slice(1), [['open', '']])
  await tick({ done: 'b' }); is('nobody’s yet, on his job: his to say', at('b'), ['verify', 'philip']); await tick({ done: 'e' }); await tick({ done: 'g' }); is('somebody else’s, or on somebody else’s job: nothing happens', [at('e'), at('g')], [['open', ''], ['open', '']]); await tick({ done: 'a' }, S.listToken('leo')); is('another one’s link can’t', at('a'), ['open', ''])
  F.put('punch', 'z', { id: 'z', jobId: 'touch', text: 'Added later', owner: 'philip', status: 'open' }); is('added after his link went: it’s on it', /Added later/.test((await get())[1]))
  is('how many on the tab of his bill', await S.leftFor('philip'), 3); const bill = await (await B.billsPage(B.billToken('philip'))).text(); is('his bill’s page: his work is the tab beside it', bill.includes(`<a href="/l/${t}">Your work<i>3</i></a><a class="on" aria-current="page">Your bill</a>`)) }
console.log(`${ok} ok, ${bad} failed`); process.exit(bad ? 1 : 0)
