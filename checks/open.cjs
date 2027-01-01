/* (Dec 31) Outstanding by job: every open thing on every job is on it, whoever has it, with what was written on it, nothing to click.
   His and the site manager's; on a computer, a phone and paper */
const { start, open, st, shot, is, done } = require('./lib.cjs')
;(async () => {
  const b = await start()
  for (const size of (process.env.ONLY || 'desk,phone').split(',')) for (const role of ['owner', 'site']) {
    const T = (w) => `${size} ${role}: ${w}`, p = await open(b, size), txt = (sel) => p.locator(sel).allInnerTexts().then((x) => x.map((y) => y.replace(/\s+/g, ' ').trim()))
    await p.evaluate((role) => window.__store.getState().commit((s) => {
      s.role = role
      const L = (who, text, date = 'Dec 24') => ({ who, text, date, time: '3:10 PM' }), N = (id, title, jobId, o = {}) => s.tasks.push({ id, title, jobId, type: 'Field', owner: 'yakov', for: ['site'], state: 'now', due: 'Today', tone: 'info', log: [], ...o })
      N('r1', 'Check the height of the floor by the door', '119', { log: [{ date: 'Dec 20', who: 'system', text: 'Created' }, L('yakov', 'It’s high by the closet'), L('ys', 'Send the GC a picture', 'Dec 28'), L('ys', 'Moved to Today')] })
      N('r2', 'Ask the GC when the shower doors come', '530', { owner: 'ys', due: 'Dec 22' }); N('r3', 'Water is coming in by the window', '530', { tone: 'bad' }); N('r4', 'Renew the insurance certificate', '', { owner: 'ys' }); N('r5', 'Call the shop about my van', '', { owner: 'yakov' })
      N('r6', 'Send the deposit invoice', '119', { owner: 'accounting', type: 'Money' }); N('r7', 'Wait for the plumber', '118', { state: 'waiting', waitingOn: 'the plumber', followUp: 'Jan 4' }); N('r9', 'Look at the crack in the hall', '119', { detail: 'Needs two people · Sam Sample on WhatsApp: “Hi, so there is a crack in the hall, I think it is from the heat, let me know”' }); N('r8', 'Already finished', '119', { state: 'done', doneAt: 'Dec 27' })
      s.punch.push({ id: 'pp1', jobId: '119', text: 'Chip by the door', where: 'Lobby · floor', status: 'open', owner: 'leo', note: 'Sam Sample on WhatsApp: “Hi, there is a chip by the door, can somebody come and look at it please”' }, { id: 'pp2', jobId: '119', text: 'Regrout the niche', where: '', status: 'verify', owner: 'philip' }, { id: 'pp3', jobId: '119', text: 'Old one, checked', where: '', status: 'verified', owner: 'philip' })
    }, undefined, { undo: false }), role); await p.waitForTimeout(300)
    await p.evaluate(() => window.__store.getState().go({ page: 'profit' })); await p.waitForTimeout(700)
    if (role === 'site') is(T('Reports opens on it right away'), await p.locator('[data-reports=open]').count(), 1)
    else { is(T('on Reports, with how many jobs'), [await p.locator('[data-report-link=open]').count(), /\d+ jobs/.test(await p.locator('[data-report-num=open]').innerText())], [1, true]); await p.click('[data-report-link=open]'); await p.waitForTimeout(700) }
    /* everything that's open is there */
    const miss = await p.evaluate((role) => {
      const s = window.__store.getState(), PR = ['request', 'estimating', 'proposal', 'followup'], me = role === 'site' ? 'yakov' : 'ys', on = new Set([...document.querySelectorAll('[data-open-line]')].map((x) => x.dataset.openLine)), items = new Set([...document.querySelectorAll('[data-open-item]')].map((x) => x.dataset.openItem))
      const touch = new Set(s.punch.map((p) => p.taskId).filter(Boolean)), mine = (t) => t.owner === me || (t.also || []).includes(me)
      const tasks = s.tasks.filter((t) => t.state !== 'done' && !t.repeat && !t.lead && !t.step && !touch.has(t.id) && !/touch-?\s?ups?/i.test(t.title) && !(t.action?.kind === 'assign') && (s.jobs[t.jobId] ? !s.jobs[t.jobId].lostReason && (role === 'owner' || (!['Money', 'Pricing'].includes(t.type) && !PR.includes(s.jobs[t.jobId].stage)) || mine(t)) : role === 'owner' || mine(t)))
      return { tasks: tasks.filter((t) => !on.has(t.id)).map((t) => t.title), n: tasks.length, punch: s.punch.filter((p) => p.status !== 'verified' && !items.has(p.id)).map((p) => p.text) }
    }, role)
    is(T('every open to-do is on it, whoever has it'), [miss.tasks, miss.n > 15], [[], true]); is(T('every touch-up too'), miss.punch, [])
    is(T('nothing that’s done'), [await p.locator('[data-open-line=r8]').count(), await p.locator('[data-open-item=pp3]').count()], [0, 0])
    /* the comments, written out: what people wrote, not what the app logged */
    is(T('with what they wrote on it'), await txt('[data-open-line=r1] [data-open-note]'), (l) => JSON.stringify(l.map((x) => x.replace(/\s+/g, ' ').trim())) === JSON.stringify(['It’s high by the closet Yakov, Dec 24', 'Send the GC a picture Yaakov, Today']))
    /* (Jan 1, 11:40) not the WhatsApp it came from: what was made of it, and what was added */
    is(T('no WhatsApp words, no dots'), [await p.locator('[data-open-report]').innerText().then((t) => /WhatsApp|from the heat|come and look/.test(t)), (await txt('[data-open-line=r9] [data-open-note]')), await p.locator('[data-open-report] .rounded-full.border').count()], [false, ['Needs two people'], 0])
    is(T('what it waits on'), (await txt('[data-open-line=r7] [data-open-note]'))[0], 'Waiting on the plumber')
    const tu = p.locator('[data-open-job="119"] [data-open-line=touchups]'); is(T('its touch-ups one by one, a line each like the to-dos: what, whose circle, when'), await tu.locator('[data-open-item]').evaluateAll((l) => l.map((x) => [x.querySelector('[data-open-what]').innerText, x.querySelector('[data-faces]').dataset.faces, [...x.querySelectorAll('[data-open-when]')].find((e) => e.getClientRects().length)?.innerText || ''])), [['Chip by the door, lobby', 'leo', ''], ['Regrout the niche', 'philip', 'To check']]); is(T('whose, on every line: circles, no names'), await p.evaluate(() => [...document.querySelectorAll('[data-open-who]')].filter((e) => e.getClientRects().length).every((e) => e.innerText.replace(/\s/g, '').length <= 6)))
    is(T('a problem comes first'), (await p.locator('[data-open-job="530"] [data-open-line]').first().getAttribute('data-open-line')), 'r3')
    is(T('late is red, with its day'), await p.locator('[data-open-line=r2] [data-open-when]:visible').evaluate((x) => [x.textContent, getComputedStyle(x).color]), ['Was due Dec 22', 'rgb(192, 58, 45)'])
    /* the order: in progress, touch-ups, on hold, getting ready */
    const at = await p.evaluate(() => { const s = window.__store.getState(); return [...document.querySelectorAll('[data-open-job]')].map((x) => { const j = s.jobs[x.dataset.openJob]; return !j ? 9 : ['request', 'estimating', 'proposal', 'followup'].includes(j.stage) ? 6 : j.hold ? 3 : j.stage === 'installation' ? 1 : j.stage === 'punch' ? 2 : ['closeout', 'complete'].includes(j.stage) ? 5 : 4 }) })
    is(T('gone through in order'), at, at.slice().sort((a, b) => a - b)); is(T('the last: not about a job'), await p.locator('[data-open-job=none] [data-open-line]').evaluateAll((l) => l.map((x) => x.dataset.openLine).filter((x) => /^r/.test(x)).sort()), role === 'owner' ? ['r4', 'r5'] : ['r5'])
    is(T('money is the office’s'), await p.locator('[data-open-line=r6]').count(), role === 'owner' ? 1 : 0)
    const sum = await txt('[data-open-sum]'), counted = await p.evaluate(() => [...document.querySelectorAll('[data-open-count]')].reduce((n, x) => n + parseInt(x.textContent), 0)), seen = await p.evaluate(() => [...document.querySelectorAll('[data-open-line]')].reduce((n, x) => n + (x.querySelectorAll('[data-open-item]').length || 1), 0))
    is(T('it says how many, and that’s how many there are'), [Number(sum[0].match(/^\d+/)[0]), counted], [seen, seen])
    is(T('nothing is cut, nothing is wider than the screen'), await p.evaluate(() => [document.documentElement.scrollWidth <= innerWidth, [...document.querySelectorAll('[data-open-report] *')].filter((e) => getComputedStyle(e).textOverflow === 'ellipsis').length]), [true, 0]); await shot(p, `rep-${size}-${role}`)
    /* whose, and where it's up to */
    const pick = async (label, name) => { await p.click(`[data-filter=${label}]`); await p.waitForTimeout(200); await p.locator('[role=menuitem]').filter({ hasText: name }).first().click(); await p.waitForTimeout(350) }
    await pick('Whose', role === 'site' ? 'Yaakov' : 'Yakov'); const who = role === 'site' ? 'ys' : 'yakov'
    is(T('one person’s: only his'), await p.evaluate((who) => { const s = window.__store.getState(); return [...document.querySelectorAll('[data-open-line]')].map((x) => s.tasks.find((t) => t.id === x.dataset.openLine)).filter((t) => t && t.owner !== who && !(t.also || []).includes(who)).length }, who), 0)
    await pick('Whose', 'Everyone'); await pick('Status', 'Touch-ups')
    is(T('only the jobs at their touch-ups'), await p.evaluate(() => { const s = window.__store.getState(); return [...document.querySelectorAll('[data-open-job]')].every((x) => s.jobs[x.dataset.openJob].stage === 'punch' && !s.jobs[x.dataset.openJob].hold) }), true); await pick('Status', 'All open')
    /* a line opens the thing; its job's name, the job */
    await p.locator('[data-open-line=r1]').click(); await p.waitForTimeout(500); is(T('a line opens it'), await st(p, (s) => [s.modals.at(-1).t, s.modals.at(-1).id]), ['task', 'r1']); await p.evaluate(() => window.__store.getState().closeAll()); await p.waitForTimeout(250)
    if (size === 'desk') {
      await p.evaluate(() => { window.print = () => { window.__printed = document.getElementById('print-root').innerText } }); await p.click('[data-open-print]'); await p.waitForTimeout(200)
      is(T('on paper: all of it, with its name and the day'), await p.evaluate(() => [/Outstanding by job/.test(window.__printed), /Monday, December 28/.test(window.__printed), /It’s high by the closet/.test(window.__printed), /Chip by the door/.test(window.__printed)]), [true, true, true, true])
    } else is(T('a phone: no Print'), await p.locator('[data-open-print]:visible').count(), 0)
    /* back: the list */
    await p.click('[data-page-back]'); await p.waitForTimeout(400); is(T('‹ Reports: the list of them'), await p.locator('[data-report-link]').evaluateAll((l) => l.map((x) => x.dataset.reportLink)).then((l) => l.slice(0, 2)), ['open', 'crews'])
    is(T('no errors'), p.errs, []); await p.context().close()
  }
  /* who has it: whoever had the crews' report, till it's unticked */
  { const p = await open(b, 'desk'); const m = await p.evaluate(async (APP) => { const x = await import(`/@fs${APP}/src/tileos/data/model.ts`), t = await import(`/@fs${APP}/src/tileos/features/team.ts`), S = window.__store
    const a = [x.reportsOf('site'), x.reportsOf('site', ['r-crews']), x.reportsOf('site', ['r-crews', '-r-open']), x.reportsOf('accounting').includes('r-open'), x.reportsOf('office', undefined, ['r-crews', 'tasks'])]
    t.setAccess('site', 'r-open', false); const off = x.reportsOf('site', S.getState().rules.reportsFor.site); t.setAccess('site', 'r-open', true); return [...a, off, x.reportsOf('site', S.getState().rules.reportsFor.site).sort()] }, process.env.APP)
    is('who has it', m, [['r-open', 'r-crews'], ['r-crews', 'r-open'], ['r-crews'], false, ['r-crews', 'r-open'], ['r-crews'], ['r-crews', 'r-open']]); await p.context().close() }
  await b.close(); process.exit(done() ? 1 : 0)
})().catch((e) => { console.error(e); process.exit(2) })
