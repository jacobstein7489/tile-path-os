/* Leads. (Dec 31, Jacob: "if I want to delete a lead, I don't have an option"; 8:44: "the leads page can use some help… you add a comment, you can edit
 * it, you can delete it… I want to start bringing in stuff there… one of the most important things"; 8:47: "it should pop up from the real maps")
 * The page, a lead's window, its comments, its projects on Google's addresses, adding one, bringing them in, deleting one. Made-up people */
const { start, open, openWin, st, shot, is, done, APP } = require('./lib.cjs')
const LIB = `/@fs${APP}/src/tileos/`
const words = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim()
;(async () => {
  const b = await start()
  for (const size of (process.env.SIZES || 'desk,phone').split(',')) {
    const T = (w) => `${size}: ${w}`, p = await open(b, size, { scale: size === 'phone' ? 2 : 1 }), phone = size === 'phone'
    const dlg = () => p.locator('[role=dialog]').last(), box = (k) => dlg().locator('input:visible').nth(k), shut = async () => { await st(p, (s) => s.closeAll()); await p.waitForTimeout(300) }
    const lead = (name) => st(p, (s, name) => { const l = s.leads.find((x) => x.name === name); return l ? { ...l, todo: s.tasks.filter((t) => t.lead === l.id && t.state !== 'done').map((t) => [t.title, t.due, t.owner]) } : null }, name)
    const quiet = async () => { await p.evaluate(() => [...document.querySelectorAll('[data-center-pop] button')].pop()?.click()); await p.waitForTimeout(200) }
    const undo = async () => { await p.locator('[data-center-pop] button', { hasText: 'Undo' }).click(); await p.waitForTimeout(400) }
    /* the real maps, and the AI, made up */
    await p.evaluate(() => {
      const R = window.__REAL
      R.places = { suggest: async (q) => { (window.__typed ||= []).push(q); return { ok: true, list: [['412 Sample Avenue', 'Lakewood, NJ'], ['412 Sample Avenue', 'Long Branch, NJ']].map(([main, sub], i) => ({ id: 'g' + i, main, sub, text: `${main}, ${sub}, USA` })) } }, locate: async (q) => ({ ok: true, address: q, pt: { lat: 40.09, lng: -74.21 } }) }
      window.__asks = []; window.__ai = R.ai
    })
    const says = (v) => p.evaluate((v) => { window.__REAL.ai = v === null ? undefined : async (q, pages) => { window.__asks.push([q, pages?.length || 0]); if (v === 'down') throw new Error('The AI is busy right now. Try again in a minute.'); return typeof v === 'string' ? v : JSON.stringify(v) } }, v)
    await says(null)

    /* ---------- nothing there yet ---------- */
    await st(p, (s) => { s.commit((x) => { x.leads = [] }, undefined, { undo: false }); s.go({ page: 'leads' }) }); await p.waitForTimeout(600)
    is(T('nothing yet: how to start'), (await words(p.locator('[data-leads-empty]'))).replace(/^No leads yet /, ''), 'Bring in the list you have, in any form. Or add one, or our own clients to reach again. Bring in a list Add a lead Our clients')
    is(T('…and no empty boxes, no search over nothing'), [await p.locator('[data-lead-pipeline]').count(), await p.locator('[data-lead-goals]').count(), await p.locator('[placeholder="Search leads"]').count()], [0, 0, 0])

    /* ---------- adding one, its address off the real maps ---------- */
    await p.click('[data-leads-add]'); await p.waitForTimeout(400)
    is(T('no AI: no box that can’t work'), await p.locator('[data-lead-fill]').count(), 0)
    is(T('nobody in it: it can’t be added'), await p.locator('[data-lead-save]').isDisabled(), true)
    await box(0).fill('Sam Ortiz'); await box(1).fill('Ortiz Builders'); await box(2).fill('732 555 0177')
    await p.locator('[data-lead-address]').pressSequentially('412 Sam', { delay: 20 }); await p.waitForTimeout(600)
    is(T('Google’s own addresses pop up as it’s typed'), [await p.locator('[data-address-hit]').count(), await words(p.locator('[data-address-hits]'))], [2, '412 Sample Avenue Lakewood, NJ 412 Sample Avenue Long Branch, NJ Powered by Google'])
    await p.locator('[data-address-hit]').first().click(); await p.waitForTimeout(500); is(T('…and it says it’s on the map'), await p.locator('[data-address-google=on]').count(), 1)
    await p.locator('[data-lead-new-note]').fill('Two houses. Call after 3'); await p.click('[data-lead-save]'); await p.waitForTimeout(450)
    let l = await lead('Sam Ortiz')
    is(T('…and it says so'), (await words(p.locator('[data-center-pop]').last())).replace(/ Undo.*$/, ''), 'Sam Ortiz is on Leads')
    is(T('added: who, whose, the note, the project with its pin'), [l.company, l.step, l.owner, l.note, l.projects.map((x) => [x.address, !!x.pin]), l.log.length], ['Ortiz Builders', 'reach', 'ys', 'Two houses. Call after 3', [['412 Sample Avenue, Lakewood, NJ', true]], 1])
    /* the same one again */
    await p.click('[data-leads-add]'); await p.waitForTimeout(350); await box(0).fill('Somebody'); await box(2).fill('(732) 555-0177'); await p.waitForTimeout(150)
    is(T('the same phone again: that one, not a second'), [await words(p.locator('[data-lead-twin]')), await p.locator('[data-lead-save]').isDisabled()], ['Sam Ortiz is on Leads already. Open', true])
    await p.click('[data-lead-twin]'); await p.waitForTimeout(450); is(T('…one tap opens them'), await p.locator(`[data-lead-window="${l.id}"]`).count(), 1)

    /* ---------- the window ---------- */
    const win = p.locator('[data-lead-window]')
    is(T('on the green: the company, where it’s up to, the name, the number'), [await words(win.locator('[data-win-band-name]')), await words(win.locator('[data-win-cat]')), await words(win.locator('[data-win-title]')), await words(win.locator('[data-win-where]'))], ['Ortiz Builders', 'To reach', 'Sam Ortiz', '(732) 555-0177'])
    is(T('Call is a call'), await p.locator('[data-lead-call-win]').getAttribute('href'), 'tel:7325550177'); is(T('no email: no Email button'), await p.locator('[data-lead-email]').count(), 0)
    is(T('its lines'), await p.locator('[data-lead-window] [data-win-line]').evaluateAll((e) => e.map((x) => x.getAttribute('data-win-line'))), ['who', 'when', 'project', 'project-new'])
    is(T('its project: the street, then the town'), await words(p.locator('[data-lead-project]')), 'Project 412 Sample Avenue Lakewood, NJ')
    is(T('its history: added, then what was known'), await words(p.locator('[data-lead-log]')), (x) => /^Activity You added this lead \d+:\d\d [AP]M YS You Two houses\. Call after 3 Today$/.test(x) || /Two houses\. Call after 3/.test(x) && x.indexOf('added this lead') < x.indexOf('Two houses'))
    const buttons = await p.locator('[data-lead-answer]').evaluateAll((e) => e.map((x) => { const r = x.getBoundingClientRect(); return [x.textContent, Math.round(r.top), Math.round(r.height), Math.round(r.width)] }))
    is(T('five answers, three and two, each line even'), [buttons.map((x) => x[0]), new Set(buttons.slice(0, 3).map((x) => x[1])).size, new Set(buttons.slice(3).map((x) => x[1])).size, new Set(buttons.map((x) => x[2])).size, Math.max(...buttons.slice(0, 3).map((x) => x[3])) - Math.min(...buttons.slice(0, 3).map((x) => x[3])) <= 1], [['Interested', 'Call back', 'No answer', 'Wants a price', 'Not now'], 1, 1, 1, true])
    await shot(p, `lead-${size}-1`)

    /* one tap: it's done */
    await p.click('[data-lead-answer=interested]'); await p.waitForTimeout(450); l = await lead('Sam Ortiz')
    is(T('Interested: talking, in two days, on Today by itself'), [l.step, l.next, l.todo, l.log.at(-1).what, l.log.at(-1).kind, !!l.log.at(-1).first], ['talking', '2026-12-30', [['Follow up with Sam Ortiz (Ortiz Builders)', 'Dec 30', 'ys']], 'Called. Interested', 'call', true])
    is(T('…and it says so'), (await words(p.locator('[data-center-pop]').last())).replace(/ Undo.*$/, ''), 'Interested Follow up Wed. 1 of 3 new calls this week.')
    await undo(); l = await lead('Sam Ortiz'); is(T('Undo: as it was'), [l.step, l.next || null, l.todo, l.log.length], ['reach', null, [], 1])
    await p.click('[data-lead-answer=interested]'); await p.waitForTimeout(400); await p.locator('[data-lead-went] button', { hasText: 'Visited' }).click(); await p.click('[data-lead-answer=callback]'); await p.waitForTimeout(400)
    await p.click('[data-lead-answer=noanswer]'); await p.waitForTimeout(400); l = await lead('Sam Ortiz')
    is(T('a visit, then a follow-up: one to-do, the newest day'), [l.log.slice(1).map((g) => [g.what, g.kind, !!g.first]), l.todo.length, l.next], [[['Called. Interested', 'call', true], ['Visited. Call back', 'visit', false], ['Called. No answer', 'call', false]], 1, '2026-12-30'])
    const goals = () => p.locator('[data-goal]').evaluateAll((e) => e.map((x) => x.getAttribute('data-goal-n')))
    is(T('this week’s goals counted each'), await goals(), ['1/3', '1/1', '1/3'])
    is(T('its lines: no estimate until they want a price'), await p.locator('[data-lead-estimate]').count(), 0)

    /* ---------- comments: write, change, delete ---------- */
    const note = p.locator('[data-note-box] input:visible').last(), say = async (t) => { await note.fill(t); await p.keyboard.press('Enter'); await p.waitForTimeout(650) }
    const mine = () => p.locator('[data-chat-note="mine"] [data-note-words]'), more = (k) => p.locator('[data-note-more]:visible').nth(k)
    await say('Likes the big slabs'); is(T('written: it’s the last line, in view, the box empty'), [await words(mine().last()), await note.inputValue(), await mine().last().evaluate((x) => { const r = x.getBoundingClientRect(), f = document.querySelector('[data-note-box-bottom]')?.getBoundingClientRect(); return r.top > 0 && r.bottom <= (f ? f.top : innerHeight) + 1 })], ['Likes the big slabs', '', true])
    await more(-1 + await p.locator('[data-note-more]:visible').count()).click(); await p.waitForTimeout(250); is(T('its ···: Edit and Delete'), await words(p.locator('[role=menu]')), 'Edit Delete')
    await p.click('[data-note-edit]'); await p.waitForTimeout(250); const area = p.locator('[data-note-editing] textarea'); is(T('Edit: its words, ready'), await area.inputValue(), 'Likes the big slabs')
    await area.fill('Likes the big slabs, 48 by 48'); await p.click('[data-note-save]'); await p.waitForTimeout(350); l = await lead('Sam Ortiz')
    is(T('changed, and it says edited'), [l.log.at(-1).what, l.log.at(-1).edited, (await words(p.locator('[data-chat-note="mine"]').last())).includes('edited')], ['Likes the big slabs, 48 by 48', true, true])
    await p.locator('[data-note-more]:visible').last().click(); await p.waitForTimeout(250); await p.click('[data-note-delete]'); await p.waitForTimeout(350)
    is(T('Delete asks first'), await words(p.locator('[data-sure]')), (x) => /^Delete this note\? Likes the big slabs, 48 by 48/.test(x)); await p.click('[data-sure-no]'); await p.waitForTimeout(250); is(T('Cancel: still there'), (await lead('Sam Ortiz')).log.length, 5)
    await p.locator('[data-note-more]:visible').last().click(); await p.waitForTimeout(250); await p.click('[data-note-delete]'); await p.waitForTimeout(300); await p.click('[data-sure-yes]'); await p.waitForTimeout(400)
    is(T('deleted'), (await lead('Sam Ortiz')).log.length, 4); await undo(); is(T('Undo brings it back'), (await lead('Sam Ortiz')).log.at(-1).what, 'Likes the big slabs, 48 by 48')
    /* a call marked by mistake, deleted: the week counts one less; the next call is the new one */
    const show = p.locator('[data-chat-earlier]'); if (await show.count()) { await show.click(); await p.waitForTimeout(300) }
    const line = (t) => p.locator('[data-chat-note="mine"]', { hasText: t })
    await line('Called. Interested').locator('[data-note-more]').click(); await p.waitForTimeout(250); await p.click('[data-note-delete]'); await p.waitForTimeout(300); await p.click('[data-sure-yes]'); await p.waitForTimeout(400)
    is(T('a call that wasn’t one: not counted any more'), await goals(), ['0/3', '1/1', '1/3'])
    /* what was known when it came in: the same */
    await line('Two houses').locator('[data-note-more]').click(); await p.waitForTimeout(250); await p.click('[data-note-edit]'); await p.waitForTimeout(250); await p.locator('[data-note-editing] textarea').fill('Three houses. Call after 3'); await p.click('[data-note-save]'); await p.waitForTimeout(350)
    is(T('the first note changed too'), (await lead('Sam Ortiz')).note, 'Three houses. Call after 3')
    await line('Three houses').locator('[data-note-more]').click(); await p.waitForTimeout(250); await p.click('[data-note-delete]'); await p.waitForTimeout(300); await p.click('[data-sure-yes]'); await p.waitForTimeout(400); is(T('…and deleted'), (await lead('Sam Ortiz')).note ?? null, null)

    /* ---------- a comment is read for what it says ---------- */
    await says({ how: 'call', answer: 'price', day: '2027-01-04' }); await say('Spoke to him, wants a price for the lobby. Call Monday'); await p.waitForTimeout(500); l = await lead('Sam Ortiz')
    is(T('“wants a price, call Monday”: pricing, Monday, a follow-up counted'), [l.step, l.next, l.todo.map((x) => x[1]), l.log.at(-1).what, l.log.at(-1).kind], ['price', '2027-01-04', ['Jan 4, 2027'], 'Spoke to him, wants a price for the lobby. Call Monday', 'call'])
    is(T('it says what it did'), (await words(p.locator('[data-center-pop]').last())).replace(/ Undo.*$/, ''), 'Pricing Follow up Jan 4. 2 of 3 follow-ups this week.')
    is(T('now its Estimate line is there'), await words(p.locator('[data-lead-estimate]')), 'Estimate Start one')
    await undo(); l = await lead('Sam Ortiz'); is(T('Undo: the comment stays, the rest as it was'), [l.log.at(-1).what, l.log.at(-1).kind || null, l.step, l.next], ['Spoke to him, wants a price for the lobby. Call Monday', null, 'reached', '2026-12-30'])
    await says({ how: '', answer: '', day: '' }); await say('His brother is a plumber'); await p.waitForTimeout(300); l = await lead('Sam Ortiz'); is(T('nothing in it: just a comment'), [l.log.at(-1).kind || null, l.step], [null, 'reached'])
    await says('down'); await say('Uses someone from Brooklyn'); await p.waitForTimeout(300); is(T('the AI is down: the comment is kept, nothing breaks'), [(await lead('Sam Ortiz')).log.at(-1).what, p.errs], ['Uses someone from Brooklyn', []])
    await says({ how: 'call', answer: 'nonsense', day: '2019-01-01' }); await say('Left a message'); await p.waitForTimeout(400); l = await lead('Sam Ortiz'); is(T('a day gone by isn’t taken'), [l.log.at(-1).kind, l.next >= '2026-12-28', l.step], ['call', true, 'reached'])
    await says(null)

    /* ---------- its lines: changed right there ---------- */
    await quiet(); await p.locator('[data-win-cat]').click(); await p.waitForTimeout(250); await p.click('[data-win-cat-pick=no]'); await p.waitForTimeout(400); l = await lead('Sam Ortiz'); is(T('moved to Not now: no follow-up left'), [l.step, l.next || null, l.todo.length, await p.locator('[data-lead-answers]').count()], ['no', null, 0, 0])
    await undo(); is(T('Undo'), (await lead('Sam Ortiz')).step, 'reached')
    /* a second project: Google's address, a name; changed; deleted with the warning */
    await p.click('[data-lead-project-new]'); await p.waitForTimeout(250); await p.locator('[data-lead-project-address]').pressSequentially('412', { delay: 20 }); await p.waitForTimeout(100); is(T('three letters: not asked yet'), await p.locator('[data-address-hit]').count(), 0)
    await p.locator('[data-lead-project-address]').pressSequentially(' Sa', { delay: 20 }); await p.waitForTimeout(600); await shot(p, `lead-${size}-2`); await p.locator('[data-address-hit]').nth(1).click(); await p.waitForTimeout(450)
    await p.locator('[data-lead-project-form] input').nth(1).fill('The hotel'); await p.click('[data-lead-project-add]'); await p.waitForTimeout(400); l = await lead('Sam Ortiz')
    is(T('the second project, with its pin'), l.projects.map((x) => [x.name || '', x.address, !!x.pin]), [['', '412 Sample Avenue, Lakewood, NJ', true], ['The hotel', '412 Sample Avenue, Long Branch, NJ', true]])
    await p.locator('[data-lead-project]').nth(1).click(); await p.waitForTimeout(250); is(T('tapped: what can be done with it'), await words(p.locator('[role=menu]')), 'Directions Start an estimate Edit Delete')
    await p.click('[data-lead-project-edit]'); await p.waitForTimeout(300); is(T('Edit: its address and name are in it, nothing pops up over it'), [await p.locator('[data-lead-project-address]').inputValue(), await p.locator('[data-lead-project-form] input').nth(1).inputValue(), await p.locator('[data-address-hit]').count()], ['412 Sample Avenue, Long Branch, NJ', 'The hotel', 0])
    await p.locator('[data-lead-project-form] input').nth(1).fill('The big hotel'); await p.click('[data-lead-project-add]'); await p.waitForTimeout(400); l = await lead('Sam Ortiz'); is(T('changed, its pin kept'), [l.projects[1].name, !!l.projects[1].pin], ['The big hotel', true])
    await p.locator('[data-lead-project]').nth(1).click(); await p.waitForTimeout(250); await p.click('[data-lead-project-remove]'); await p.waitForTimeout(350); is(T('Delete asks first'), await words(p.locator('[data-sure]')), (x) => /^Delete this project\? The big hotel\. From Ortiz Builders/.test(x)); await p.click('[data-sure-yes]'); await p.waitForTimeout(400); is(T('one left'), (await lead('Sam Ortiz')).projects.length, 1)
    /* a wrong phone, a wrong name */
    await quiet(); await p.locator('[data-win-more]:visible').click(); await p.waitForTimeout(250); await p.click('[data-lead-edit]'); await p.waitForTimeout(450); is(T('Edit: the same window, with who it is'), [await box(0).inputValue(), await box(2).inputValue(), await dlg().locator('input:visible').count()], ['Sam Ortiz', '732 555 0177', 4])
    await box(0).fill('Sam Right'); await box(2).fill('732 555 0178'); await p.locator('[data-lead-save]:visible').click(); await p.waitForTimeout(500); l = await lead('Sam Right')
    is(T('saved, and its to-do says the new name'), [l.phone, l.todo.map((x) => x[0]), await p.locator('[data-lead-window]:visible').count()], ['732 555 0178', ['Follow up with Sam Right (Ortiz Builders)'], 1])

    /* ---------- Delete: asked first, Undo, and 30 days ---------- */
    const id = l.id, has = () => st(p, (s, id) => [s.leads.some((x) => x.id === id), s.tasks.filter((t) => t.lead === id && t.state !== 'done').length], id), del = async () => { await quiet(); await p.locator('[data-win-more]:visible').click(); await p.waitForTimeout(250); await p.click('[data-win-remove]'); await p.waitForTimeout(350) }
    await del(); is(T('the warning'), await words(p.locator('[data-sure]')), 'Delete Sam Right? Its follow-up and its project go too. You can put it back for 30 days. Cancel Delete'); await p.click('[data-sure-no]'); await p.waitForTimeout(300); is(T('Cancel: nothing happens'), await has(), [true, 1])
    await del(); await p.click('[data-sure-yes]'); await p.waitForTimeout(500); is(T('gone, with its follow-up; the window is closed'), [await has(), await st(p, (s) => s.modals.length)], [[false, 0], 0])
    await undo(); is(T('Undo brings back both'), await has(), [true, 1])
    await openWin(p, { t: 'lead', id }); await del(); await p.click('[data-sure-yes]'); await p.waitForTimeout(500); await st(p, (s) => s.go({ page: 'today', tab: 'done' })); await p.waitForTimeout(700)
    const bin = p.locator('[data-deleted-lately]'); if ((await bin.getAttribute('data-deleted-open')) === '0') { await bin.locator('button').first().click(); await p.waitForTimeout(350) }
    const row = p.locator(`[data-deleted-row="lead:${id}"]`); is(T('Done, Deleted lately: it’s there'), await words(row), (x) => /^Sam Right, Ortiz Builders Lead · Deleted by you · \w+ \d+ Put back$/.test(x)); await row.locator('[data-put-back]').click(); await p.waitForTimeout(450); is(T('Put back: the lead and its follow-up'), await has(), [true, 1])
    /* one with an estimate: it stays */
    const job = await st(p, (s, id) => { const j = Object.values(s.jobs)[0].id; s.commit((x) => { x.leads.find((l) => l.id === id).jobId = j }, undefined, { undo: false }); return j }, id)
    await st(p, (s) => s.go({ page: 'leads' })); await p.waitForTimeout(400); await openWin(p, { t: 'lead', id }); is(T('its estimate: its own line'), await p.locator(`[data-lead-job="${job}"]`).count(), 1); await del(); is(T('…stays, and the warning says so'), (await words(p.locator('[data-sure]'))).includes('Its estimate stays.'), true)
    await p.click('[data-sure-yes]'); await p.waitForTimeout(400); is(T('the project is still there'), await st(p, (s, j) => !!s.jobs[j], job), true)

    /* ---------- say it, paste it, a picture ---------- */
    await says({ leads: [{ name: 'Joe Sample', company: 'Sample Homes', phone: '7325550199', email: 'Joe@Example.com', address: '9 Test Lane, Jackson', note: 'Three houses' }] })
    await openWin(p, { t: 'leadnew' }); await p.locator('[data-lead-fill-text]').fill('Joe from Sample Homes, three houses at 9 Test Lane'); await p.keyboard.press('Enter'); await p.waitForTimeout(500)
    is(T('said in one line: it fills in'), [await p.locator('[data-lead-fill-text]').inputValue(), ...(await dlg().locator('input:visible').evaluateAll((e) => e.slice(1).map((x) => x.value))), await p.locator('[data-lead-new-note]').inputValue()], ['', 'Joe Sample', 'Sample Homes', '(732) 555-0199', 'joe@example.com', '9 Test Lane, Jackson', 'Three houses'])
    await p.click('[data-lead-save]'); await p.waitForTimeout(400); is(T('added'), (await lead('Joe Sample')).projects[0].address, '9 Test Lane, Jackson')
    await says({ leads: [{ name: 'Ann One', phone: '7325550120' }, { name: 'Bob Two', phone: '7325550121' }] }); await openWin(p, { t: 'leadnew' })
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64')
    await p.setInputFiles('[data-lead-fill-file]', { name: 'two.png', mimeType: 'image/png', buffer: png }); await p.waitForTimeout(1200)
    is(T('a picture with two people: the list of them, both ticked'), [await p.locator('[data-leads-found]').getAttribute('data-leads-found'), await words(p.locator('[data-leads-import-go]')), await p.evaluate(() => window.__asks.at(-1)[1])], ['2', 'Add 2', 1])
    await p.click('[data-leads-import-go]'); await p.waitForTimeout(400); is(T('both added'), [!!(await lead('Ann One')), !!(await lead('Bob Two'))], [true, true])
    await says('sorry, I can’t'); await openWin(p, { t: 'leadnew' }); await p.locator('[data-lead-fill-text]').fill('hello there my friend'); await p.keyboard.press('Enter'); await p.waitForTimeout(400); is(T('it couldn’t be read: it says so, and the words stay'), [await words(p.locator('[data-lead-fill] [role=alert]')), await p.locator('[data-lead-fill-text]').inputValue()], ['It couldn’t be read. Try a clearer picture, or paste the words.', 'hello there my friend']); await shut()

    /* ---------- bringing them in ---------- */
    await says(null); await openWin(p, { t: 'leadimport' }); await shot(p, `lead-${size}-3`)
    await p.locator('[data-leads-paste]').fill('Builder,Contact person,Cell phone,E-mail,Job address,Comments,Rep\nHill Homes,Ada Hill,732-555-0161,ADA@example.com,"12 Pine St, Howell","Likes marble, call in spring",Yakov\nReed Builders,,732 555 0162,,,,\nSample Homes,Joe Sample,,,,,\n,,,,,,'); await p.click('[data-leads-read]'); await p.waitForTimeout(400)
    is(T('a table: read by its columns; the one there already unticked'), [await p.locator('[data-leads-found]').getAttribute('data-leads-found'), await words(p.locator('[data-leads-row="0"]')), await words(p.locator('[data-leads-row="1"]')), await words(p.locator('[data-leads-row="2"]')), await words(p.locator('[data-leads-import-go]'))], ['3', 'Ada Hill Hill Homes · (732) 555-0161 · ada@example.com 12 Pine St, Howell', 'Reed Builders (732) 555-0162', 'Joe Sample On Leads already', 'Add 2']); await shot(p, `lead-${size}-4`)
    await p.click('[data-leads-row="1"]'); await p.waitForTimeout(150); is(T('unticked: one less'), await words(p.locator('[data-leads-import-go]')), 'Add 1'); await p.click('[data-leads-row="1"]'); await p.click('[data-leads-import-go]'); await p.waitForTimeout(400); l = await lead('Ada Hill')
    is(T('…and says how many'), (await words(p.locator('[data-center-pop]').last())).replace(/ Undo.*$/, ''), '2 leads added')
    is(T('added with everything it said, to whoever has it'), [l.company, l.email, l.note, l.projects.map((x) => x.address), l.owner, !!(await lead('Reed Builders'))], ['Hill Homes', 'ada@example.com', 'Likes marble, call in spring', ['12 Pine St, Howell'], 'yakov', true])
    /* the readers themselves: any way it's written */
    const read = (o) => p.evaluate(async ([LIB, o]) => { const m = await import(`${LIB}features/leadread.ts`); const files = (o.files || []).map(([n, t, b]) => new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], n, { type: t })); try { return await m.readLeads({ text: o.text, files }) } catch (e) { return String(e.message || e) } }, [LIB, o]), b64 = (t) => Buffer.from(t).toString('base64')
    is(T('a plain list'), await read({ text: 'Al Gray, Gray Homes, 732-555-0101\nBea Fox, 732.555.0102, bea@example.com\nCy Dunn' }), [{ name: 'Al Gray', company: 'Gray Homes', phone: '(732) 555-0101' }, { name: 'Bea Fox', phone: '(732) 555-0102', email: 'bea@example.com' }, { name: 'Cy Dunn' }])
    is(T('first and last names in their own columns, with tabs'), await read({ text: 'First Name\tLast Name\tCompany Name\tPhone Number\nAl\tGray\tGray Homes\t7325550101\nBea\tFox\t\t' }), [{ name: 'Al Gray', company: 'Gray Homes', phone: '(732) 555-0101' }, { name: 'Bea Fox' }])
    is(T('a CSV file, a line over its columns, a cell over two lines'), await read({ files: [['list.csv', 'text/csv', b64('Our leads 2026,,\nName,Phone,Notes\nAl Gray,7325550101,"Big house\nin spring"\n')]] }), [{ name: 'Al Gray', phone: '(732) 555-0101', note: 'Big house in spring' }])
    is(T('twice in it: once'), (await read({ text: 'Al Gray, 732-555-0101\nAL GRAY, 7325550101' })).length, 1)
    is(T('a sentence with no AI isn’t cut to pieces that are lost'), (await read({ text: 'Call Al' }))[0].name, 'Call Al')
    await says({ leads: [{ name: 'Al Gray', phone: '(732) 555-0101' }, { name: '', company: '', phone: '' }] }); await p.evaluate(() => { window.__asks = [] })
    is(T('a sentence: the AI reads it, an empty one isn’t taken'), [await read({ text: 'I met Al Gray at the site on Pine, his number is 732 555 0101 and he builds six a year' }), await p.evaluate(() => window.__asks.length)], [[{ name: 'Al Gray', phone: '(732) 555-0101' }], 1])
    await p.evaluate(() => { window.__asks = [] }); await read({ text: 'Al Gray, Gray Homes, 732-555-0101\nBea Fox, 732.555.0102' }); is(T('a tidy list never needs the AI'), await p.evaluate(() => window.__asks.length), 0)
    await says('down'); is(T('the AI is busy: it says so'), await read({ text: 'I met Al Gray at the site on Pine, his number is on the sign' }), 'The AI is busy right now. Try again in a minute.'); await says(null)
    /* our own clients */
    await openWin(p, { t: 'leadimport', clients: true }); const who = await words(p.locator('[data-leads-clients] button').first()); await p.locator('[data-leads-clients] button').first().click(); await p.locator('[data-leads-clients] button').nth(1).click(); is(T('our clients: two picked'), await words(p.locator('[data-leads-import-go]')), 'Add 2'); await p.click('[data-leads-import-go]'); await p.waitForTimeout(400); l = await lead(who); is(T('a client, to reach again'), [l.kind, l.source, !!l.clientId], ['client', 'Our client', true])

    /* ---------- the page ---------- */
    await st(p, (s) => s.commit((x) => { const day = (n) => new Date(Date.UTC(2026, 11, 28 + n)).toISOString().slice(0, 10), L = (id, name, company, step, next, o = {}) => ({ id, name, company, phone: `732555${1000 + x.leads.length}`, kind: 'new', step, owner: 'ys', next, made: day(-9), log: [{ date: day(-9), who: 'ys', what: 'Added' }], ...o })
      x.leads = []; const put = (...a) => x.leads.push(L(...a)); put('a', 'Dana Wells', 'Wells Construction', 'reached', day(-2), { log: [{ date: day(-5), who: 'ys', what: 'Called · No answer', kind: 'call', first: true }, { date: day(-1), who: 'ys', what: 'Likes terrazzo' }] }); put('b', 'Oak & Pine', 'Oak & Pine', 'price', day(0), { kind: 'client' }); put('c', 'Willow Homes', '', 'reach'); put('d', 'Ben Carter', 'Carter Homes', 'reach'); put('e', 'Max Romano', 'Romano and Sons', 'talking', day(1), { owner: 'yakov' }); put('f', 'Eli Frost', 'Frost Builders', 'talking', undefined); put('g', 'Leo Marsh', 'Marsh Development', 'won'); put('h', 'Nina Park', 'Park Design', 'no') }, undefined, { undo: false })); await p.waitForTimeout(500)
    const list = () => p.locator('[data-lead-group]').evaluateAll((e) => e.map((g) => [g.querySelector('[data-band]')?.textContent.replace(/\s+/g, ' ').trim() || '', [...g.querySelectorAll('[data-lead]')].map((r) => r.getAttribute('data-lead')).join('')]))
    is(T('who to call today first, then new ones, then what’s coming'), await list(), [['Today2', 'ab'], ['Not reached yet2', 'dc'], ['Coming up1', 'e'], ['No day set1', 'f']]); await shot(p, `lead-${size}-5`)
    is(T('the steps on top: how many at each'), (await words(p.locator('[data-lead-pipeline]'))).replace(/[^\d A-Za-z]/g, ''), (x) => /6 Active 2 To reach 1 Reached 2 Talking 1 Pricing 0 Estimate sent 1 Won 1 Not now/.test(x))
    if (!phone) {
      is(T('a line: the day and the words in their own columns'), await p.locator('[data-lead=a]').evaluate((r) => [...r.children].filter((x) => x.offsetParent).map((x) => x.innerText.replace(/\s+/g, ' ').trim())), ['Dana Wells', 'Wells Construction', '(732) 555-1000', 'Yesterday Likes terrazzo', '', 'Reached'])
      const heads = await p.locator('[data-list-head] > span:visible').evaluateAll((e) => e.map((x) => Math.round(x.getBoundingClientRect().left))), cells = await p.locator('[data-lead=e]').evaluate((r) => [...r.children].filter((x) => x.offsetParent).map((x) => Math.round(x.getBoundingClientRect().left)))
      is(T('every column straight under its name'), heads.map((x, i) => Math.abs(x - cells[i]) <= 1), heads.map(() => true))
      is(T('every line one height'), new Set(await p.locator('[data-lead]').evaluateAll((e) => e.map((x) => Math.round(x.getBoundingClientRect().height)))).size, 1)
    } else {
      is(T('a line: who, their company, and Call right there'), [await words(p.locator('[data-lead=e]')), await p.locator('[data-lead=a] [data-lead-call]').getAttribute('href')], ['Max Romano Romano and Sons · Tomorrow', 'tel:7325551000'])
      is(T('List, Map and the search on one line'), await p.evaluate(() => { const a = document.querySelector('[placeholder="Search leads"]').getBoundingClientRect(), z = [...document.querySelectorAll('[data-bar-main] button')].find((x) => /Map/.test(x.textContent)).getBoundingClientRect(); return Math.abs(a.top + a.height / 2 - z.top - z.height / 2) < 3 && a.right <= innerWidth }), true)
    }
    is(T('nothing sticks out sideways'), await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
    const q = p.locator('[placeholder="Search leads"]'); await q.fill('terrazzo'); await p.waitForTimeout(250); is(T('found by what was said'), (await list()).map((x) => x[1]), ['a']); await q.fill('marsh'); await p.waitForTimeout(250); is(T('found though it’s won'), (await list()).map((x) => x[1]), ['g']); await q.fill('zzz'); await p.waitForTimeout(250); is(T('not there: it says so'), await words(p.locator('[data-leads-list]')), (x) => /Nothing matches/.test(x)); await q.fill(''); await p.waitForTimeout(250)
    const bub = (t) => p.locator('[data-lead-pipeline] button', { hasText: t }).first(); await bub('Won').click(); await p.waitForTimeout(250); is(T('a step picked: just those'), (await list()).map((x) => x[1]), ['g']); await bub('Won').click(); await p.waitForTimeout(250); is(T('again: all of them'), (await list()).length, 4)
    /* many */
    await st(p, (s) => s.commit((x) => { for (let i = 0; i < 60; i++) x.leads.push({ id: 'm' + i, name: `Made Up ${String(i).padStart(2, '0')}`, kind: 'new', step: 'reach', owner: 'ys', made: '2026-12-20', log: [] }) }, undefined, { undo: false })); await p.waitForTimeout(400)
    is(T('a long list: a page at a time, the group’s whole count'), [await p.locator('[data-lead]').count(), await words(p.locator('[data-pager-at]')), await words(p.locator('[data-lead-group-head=new]'))], [25, '1–25 of 66', 'Not reached yet 62']); await p.click('[data-pager-next]'); await p.waitForTimeout(250); is(T('the next page goes on from there'), [await p.locator('[data-lead]').count(), (await list())[0][0]], [25, 'Not reached yet62'])
    /* a line opens it; Today's follow-up opens the same window */
    await q.fill('Eli'); await p.waitForTimeout(300); await p.locator('[data-lead=f]').click({ position: { x: 60, y: 14 } }); await p.waitForTimeout(450); is(T('tapped: its window'), await p.locator('[data-lead-window=f]').count(), 1); await shut(); await q.fill('')
    /* the map: ours, and Google's own addresses as it's typed */
    await p.locator('[data-bar-main] button', { hasText: 'Map' }).click(); await p.waitForTimeout(900); await p.locator('[data-leads-q]').pressSequentially('412 Sam', { delay: 20 }); await p.waitForTimeout(700); is(T('the map’s search: Google’s addresses pop up'), await p.locator('[data-leads-street]').count(), 2)
    await p.locator('[data-leads-street]').first().click(); await p.waitForTimeout(700); is(T('…picked: it’s on the map, to add to a lead'), await words(p.locator('[data-map-card=found]')), '412 Sample Avenue Lakewood, NJ Directions Start an estimate Add to a lead'); await shot(p, `lead-${size}-6`)
    await p.locator('[data-map-to-lead]').click(); await p.waitForTimeout(400); await p.locator('[data-lead-pick-q]').fill('Ben'); await p.waitForTimeout(200); await p.click('[data-lead-pick=d]'); await p.waitForTimeout(400); is(T('added to his projects, on the map'), (await lead('Ben Carter')).projects.map((x) => [x.address, !!x.pin]), [['412 Sample Avenue, Lakewood, NJ', true]])
    await p.locator('button:visible', { hasText: 'List' }).first().click(); await p.waitForTimeout(400); is(T('back on the list'), await p.locator('[data-leads-list]').count(), 1)
    is(T('no errors on the page'), p.errs, []); await p.close()
  }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(1) })
