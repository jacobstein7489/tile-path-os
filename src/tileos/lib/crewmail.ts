/* The crew list email, word for word — one place, used by the app (the evening's, when the site manager taps Send) and
 * by the server (the same list again first thing that morning, by itself). Plain data in, the email out: nothing here
 * reads the app's store, so the server can use it as is.
 * (Dec 3) It looks like the app: the warm page, one white sheet, each part under the app's soft band (On site, Nobody
 * there, Touch-ups still open, On hold) with how many, and one line a project — the installer's circle in his own
 * colors, the project in bold, who and where under it, how many people on the right. */

export type CrewLine = { jobId: string; crew: string; workers: number; note: string; /** (Dec 15) nobody there: why (kept with the list, so changing it starts from it) */ why?: string; /** the crew's name, when he's no longer on the team */ name?: string }
export type JobLite = { name?: string; address?: string; stage?: string; hold?: { shortage?: unknown; reason?: string; since?: string; until?: string } | null | false | true }
export type PunchLite = { jobId: string; text: string; status: string; owner?: string }

/** (Dec 15, Jacob: "Yakov sent out a list yesterday… the email at 7 a.m. had different things") The crew list sent for a
 *  day, kept as it went out: its lines in order (the notes too), and what the email showed around them — the projects'
 *  names and places, the touch-ups still open, what's on hold, as they were then. That morning's email is this, word
 *  for word (it used to be rebuilt from the projects that morning: a project he'd added, his notes, a project he took
 *  off when he sent it again — those came out different). The app shows it too (Schedule: tap the day). Sent again for
 *  the same day: this one replaces it */
export type CrewSent = {
  day: string
  /** the day and the time it was sent ("2026-12-14", "6:12 PM") */
  on: string
  time: string
  /** who sent it, and their name then */
  by: string
  byName?: string
  rows: CrewLine[]
  jobs: Record<string, JobLite>
  punch: PunchLite[]
  /** (Dec 15) fixed after the day (the record only — nothing emailed): who and when */
  fixed?: { by: string; on: string; time: string }
  /** (Dec 15) nothing was sent that day: put in after it, for the record */
  added?: boolean
  /** (Dec 15) what the list moved by itself (back on, started, on hold), and how each was before: sent again for the
   *  same day without it, it goes back */
  moves?: KeptMove[]
}
export type KeptMove = { jobId: string; move: 'back' | 'start' | 'hold'; why?: string; was?: Record<string, any> }
/** a day gone by: just its lines and its projects' names and places (the email's extras aren't needed again) */
export function slimSent(x: CrewSent): CrewSent {
  const { moves: _moves, ...y } = x
  return { ...y, jobs: Object.fromEntries(x.rows.map((r) => [r.jobId, x.jobs?.[r.jobId]]).filter((e): e is [string, JobLite] => !!e[1])), punch: [] }
}
const liteJob = (j: JobLite): JobLite => {
  const h = j.hold
  const hold = h && typeof h === 'object' ? { ...(h.shortage ? { shortage: true } : {}), ...(h.reason ? { reason: String(h.reason) } : {}), ...(h.since ? { since: String(h.since) } : {}), ...(h.until ? { until: String(h.until) } : {}) } : h ? true : undefined
  return { ...(j.name ? { name: j.name } : {}), ...(j.address ? { address: j.address } : {}), ...(j.stage ? { stage: j.stage } : {}), ...(hold ? { hold } : {}) }
}
/** what the email needs around its lines, out of every project: the lines' own, the touch-ups still open, what's on hold */
export function crewSnap(jobs: Record<string, JobLite | undefined>, punch: PunchLite[], rows: CrewLine[]): { jobs: Record<string, JobLite>; punch: PunchLite[] } {
  const keep: Record<string, JobLite> = {}
  const open = punch.filter((p) => p.status !== 'verified')
  rows.forEach((r) => { const j = jobs[r.jobId]; if (j) keep[r.jobId] = liteJob(j) })
  Object.entries(jobs).forEach(([id, j]) => {
    if (!j) return
    if ((j.stage === 'punch' && !j.hold && open.some((p) => p.jobId === id)) || (j.hold && !['complete', 'closeout'].includes(j.stage || ''))) keep[id] = liteJob(j)
  })
  return { jobs: keep, punch: open.filter((p) => keep[p.jobId]).map((p) => ({ jobId: p.jobId, text: p.text, status: p.status, ...(p.owner ? { owner: p.owner } : {}) })) }
}
/** that morning's email: the list sent for that day the evening before, as it went out. Sent that same morning:
 *  everyone has it already. None kept (a list sent before Dec 15): null — the server rebuilds it the old way */
export function morningCrew(sent: Record<string, CrewSent> | undefined, day: string): CrewSent | 'sentThisMorning' | null {
  const x = sent?.[day]
  if (!x || !Array.isArray(x.rows) || !x.rows.length) return null
  return x.on === day ? 'sentThisMorning' : x
}
/** a person's circle: their initials and their two colors (as in the app) */
export type MailFace = { initials: string; bg: string; fg: string }
export type CrewMailData = {
  jobs: Record<string, JobLite | undefined>
  punch: PunchLite[]
  /** a person's full name ("Leo Russo") and short one ("Leo") */
  nameOf: (k: string) => string | undefined
  shortOf: (k: string) => string | undefined
  /** a person's circle, the same as in the app (none: their initials on the app's gray) */
  faceOf?: (k: string) => MailFace | undefined
  /** who sent it ("Yaakov Jacobs") */
  by: string
  /** where the logo is */
  site: string
}

export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
/** every email's frame: the logo on top, the company's name at the bottom */
export const mailFrame = (site: string, inner: string) => `<div style="font:15px/1.55 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1b18;max-width:640px">
<img src="${site}/logo-email.png" width="130" alt="Cobblestone Tile Installation" style="display:block;width:130px;height:auto;border:0;margin:0 0 18px">
${inner}
<p style="margin:22px 0 0;padding-top:12px;border-top:1px solid #ece7df;font-size:12px;color:#8a857b">Cobblestone Tile Installation</p>
</div>`

/** the app's colors (src/styles.css), for an email */
const C = { canvas: '#edeae4', sheet: '#fcfbf9', line: '#e0dad0', line2: '#e9e4dc', wash: '#f1ede7', ink: '#23221e', ink2: '#44413a', muted: '#6a665b', faint: '#8f8a7f', bad: '#c03a2d', warn: '#965808', gray: '#ebe5dc' }
const FONT = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`
/** a person's two colors from the app's classes ("bg-[#ebe4fa]", "text-[#5a3eae]", "bg-wash-2") */
export function faceColors(p?: { initials?: string; bg?: string; fg?: string }): MailFace | undefined {
  if (!p?.initials) return undefined
  const hex = (cls = '', dflt: string) => cls.match(/#[0-9a-f]{3,8}/i)?.[0] || (/white/.test(cls) ? '#ffffff' : /bg-ink/.test(cls) ? C.ink : dflt)
  return { initials: p.initials, bg: hex(p.bg, C.gray), fg: hex(p.fg, C.ink2) }
}
const initialsOf = (name: string) => name.replace(/[^A-Za-z ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('') || '·'

/** "Crews for Tue, Nov 24": each project with its crew (the crew's circle, who and where, how many), who's nowhere that
 *  day, the touch-ups still open and what's on hold. That morning's (morning: true): "Crews today · …", and it says it's
 *  last night's list */
export function crewMailCompose(d: CrewMailData, rows: CrewLine[], day: string, o: { morning?: boolean } = {}): { subject: string; html: string; text: string } {
  const on = rows.filter((r) => r.workers > 0)
  /* (Dec 15) nobody there and on hold (the crew list put it there): under On hold, with why and since — not twice */
  const heldNow = (r: CrewLine) => { const j = d.jobs[r.jobId]; return !!j?.hold && !['complete', 'closeout'].includes(j.stage || '') }
  const off = rows.filter((r) => !(r.workers > 0) && !heldNow(r))
  const people = on.reduce((n, r) => n + r.workers, 0)
  const dt = new Date(day + 'T12:00:00')
  const dayWords = dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  const count = `${on.length} ${on.length === 1 ? 'job' : 'jobs'}, ${people} ${people === 1 ? 'person' : 'people'}`
  const subject = o.morning ? `Crews today, ${dayWords} · ${count}` : `Crews for ${dayWords} · ${count}`
  const crewName = (r: CrewLine) => d.nameOf(r.crew) || 'No installer yet'
  /* (Dec 25, Jacob: "it shows up the name and the actual address… which makes it look horrible") each job once, by its
     site: its address (no address: its name) — as every email names a job */
  const siteOfJ = (j?: JobLite) => ((j?.address || '').trim() || j?.name || 'A project')
  const jobName = (r: CrewLine) => siteOfJ(d.jobs[r.jobId])
  /* by crew: each crew's projects together (A to Z), the crew's circle on each — who's where at a glance */
  const crews = Array.from(new Set(on.map(crewName))).sort((a, b) => a.localeCompare(b))
  const groups = crews.map((c) => { const list = on.filter((r) => crewName(r) === c).sort((a, b) => jobName(a).localeCompare(jobName(b))); return { c, list, n: list.reduce((k, r) => k + r.workers, 0) } })
  /* everyone in the loop: the touch-ups still open, and the jobs on hold: what has to happen on each, and why it waits */
  const jobs = Object.entries(d.jobs).filter((x): x is [string, JobLite] => !!x[1])
  const tu = jobs.filter(([, j]) => j.stage === 'punch' && !j.hold).map(([id, j]) => ({ j, open: d.punch.filter((p) => p.jobId === id && p.status !== 'verified') })).filter((x) => x.open.length).sort((a, b) => siteOfJ(a.j).localeCompare(siteOfJ(b.j)))
  const held = jobs.map(([, j]) => j).filter((j) => j.hold && !['complete', 'closeout'].includes(j.stage || '')).sort((a, b) => siteOfJ(a).localeCompare(siteOfJ(b)))
  const whyHeld = (j: JobLite) => { const h = j.hold && typeof j.hold === 'object' ? j.hold : undefined; return [h?.shortage ? 'Waiting for the tile' : h?.reason || 'On hold', h?.since ? `since ${h.since}` : '', h?.until ? `until ${h.until}` : ''].filter(Boolean).join(' · ') }
  const sum = [`${on.length} ${on.length === 1 ? 'job' : 'jobs'}`, `${people} ${people === 1 ? 'person' : 'people'}`, tu.length ? `${tu.length} with touch-ups` : '', held.length ? `${held.length} on hold` : '', `from ${d.by}`].filter(Boolean).join(' · ')
  const title = o.morning ? `Where the crews are today, ${dayWords}` : `Where the crews are ${dayWords}`
  const again = o.morning ? 'Last night’s list, again this morning.' : ''

  /* ---- the app's pieces, in email ---- */
  /** a person's circle, in their own colors */
  const circle = (k?: string) => {
    if (!k) return `<div style="width:28px;height:28px"></div>`
    const f = d.faceOf?.(k) || { initials: initialsOf(d.nameOf(k) || k), bg: C.gray, fg: C.ink2 }
    return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="28" height="28" align="center" valign="middle" style="width:28px;height:28px;border-radius:14px;background:${f.bg};color:${f.fg};font:700 ${f.initials.length > 1 ? 10 : 12}px/28px ${FONT};text-align:center">${esc(f.initials)}</td></tr></table>`
  }
  /** a part's band: its name and how many (the app's soft band) — and what's on its right */
  const band = (label: string, n: number, right = '') => `<tr><td colspan="2" style="background:${C.wash};border-top:1px solid ${C.line};border-bottom:1px solid ${C.line2};padding:8px 0 8px 18px;font:600 14px/20px ${FONT};color:${C.ink}">${esc(label)}&nbsp;&nbsp;<span style="font-size:12px;color:${C.muted}">${n}</span></td><td align="right" style="background:${C.wash};border-top:1px solid ${C.line};border-bottom:1px solid ${C.line2};padding:8px 18px 8px 0;font:600 13px/20px ${FONT};color:${C.muted};white-space:nowrap">${esc(right)}</td></tr>`
  /** one line: a circle, the project in bold and what to know under it, and what's on its right */
  const line = (o2: { who?: string; title: string; under?: string[]; right?: string; rightColor?: string; first?: boolean }) => `<tr>
<td width="46" valign="top" style="width:46px;padding:11px 0 11px 18px;${o2.first ? '' : `border-top:1px solid ${C.line2};`}">${circle(o2.who)}</td>
<td valign="top" style="padding:11px 10px;${o2.first ? '' : `border-top:1px solid ${C.line2};`}font:15px/21px ${FONT};color:${C.ink}"><div style="font-weight:600">${esc(o2.title)}</div>${(o2.under || []).filter(Boolean).map((u) => `<div style="font-size:13px;line-height:19px;color:${C.muted}">${esc(u)}</div>`).join('')}</td>
<td align="right" valign="top" style="padding:11px 18px 11px 0;${o2.first ? '' : `border-top:1px solid ${C.line2};`}font:14px/21px ${FONT};color:${o2.rightColor || C.ink2};white-space:nowrap">${esc(o2.right || '')}</td>
</tr>`
  const ppl = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`
  const onSite = on.length ? band(o.morning ? 'On site today' : 'On site', on.length, ppl(people)) + groups.flatMap((g) => g.list).map((r, i) => line({ who: r.crew, title: jobName(r), under: [d.shortOf(r.crew) || crewName(r), r.note], right: ppl(r.workers), first: i === 0 })).join('\n') : ''
  /* on a project that's going (or about to) with nobody there that day: which, whose, and why */
  const nobody = off.length ? band(`Nobody there ${dayWords}`, off.length) + off.map((r, i) => line({ who: r.crew, title: jobName(r), under: [[d.shortOf(r.crew) || crewName(r), r.note].filter(Boolean).join(' · ')], right: 'Nobody', rightColor: C.muted, first: i === 0 })).join('\n') : ''
  const tuHtml = tu.length ? band('Touch-ups still open', tu.length) + tu.map(({ j, open }, i) => {
    const owner = open.find((p) => p.owner)?.owner
    return line({ who: owner, title: siteOfJ(j), under: open.map((p) => `• ${p.text}${p.status === 'verify' ? ' (fixed, to check)' : ''}${p.owner ? ` · ${d.shortOf(p.owner) || ''}` : ''}`), right: `${open.length} to fix`, first: i === 0 })
  }).join('\n') : ''
  const heldHtml = held.length ? band('On hold', held.length) + held.map((j, i) => line({ title: siteOfJ(j), under: [whyHeld(j)], right: 'On hold', rightColor: C.warn, first: i === 0 })).join('\n') : ''
  const sheet = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse">
${onSite}
${nobody}
${tuHtml}
${heldHtml}
</table>`
  const html = `<div style="background:${C.canvas};padding:24px 12px;font:15px/1.5 ${FONT};color:${C.ink}">
<div style="max-width:640px;margin:0 auto">
<img src="${d.site}/logo-email.png" width="120" alt="Cobblestone Tile Installation" style="display:block;width:120px;height:auto;border:0;margin:0 0 16px 4px">
<div style="background:${C.sheet};border:1px solid ${C.line};border-radius:14px;overflow:hidden">
<div style="padding:18px 18px 16px">
<div style="font:700 20px/26px ${FONT};letter-spacing:-0.01em;color:${C.ink}">${esc(title)}</div>
<div style="margin-top:4px;font:14px/20px ${FONT};color:${C.muted}">${esc(sum)}</div>${again ? `\n<div style="margin-top:2px;font:13px/18px ${FONT};color:${C.faint}">${esc(again)}</div>` : ''}
</div>
${sheet}
</div>
<p style="margin:14px 4px 0;font:12px/16px ${FONT};color:${C.faint}">Cobblestone Tile Installation</p>
</div>
</div>`
  const text = [
    title, sum, ...(again ? [again] : []), '',
    ...groups.flatMap((g) => [`${g.c} · ${g.n}`, ...g.list.map((r) => `   ${jobName(r)} · ${r.workers}${r.note ? ` · ${r.note}` : ''}`)]),
    '', `Total: ${people}`,
    ...(off.length ? ['', `Nobody there ${dayWords}`, ...off.map((r) => `   ${jobName(r)} · ${[crewName(r), r.note].filter(Boolean).join(' · ')}`)] : []),
    ...(tu.length ? ['', 'Touch-ups still open', ...tu.flatMap(({ j, open }) => [siteOfJ(j), ...open.map((p) => `   • ${p.text}`)])] : []),
    ...(held.length ? ['', 'On hold', ...held.map((j) => `   ${siteOfJ(j)} · ${whyHeld(j)}`)] : []),
  ].join('\n')
  return { subject, html, text }
}
