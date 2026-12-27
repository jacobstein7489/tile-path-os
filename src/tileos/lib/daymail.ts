/* (Dec 27) The day's updates in one email: every job that was updated today, what got done in words, its photos, and its
 * video a tap away. It goes out by itself in the evening (lib/daymail.server), and Settings shows it as it will look: one
 * place writes it for both. Plain data in, the email out. */
import { esc } from './crewmail'

export type DayPic = { /** "cid:…" in the email, a picture's own data in the app */ src: string; alt: string; video?: boolean }
export type DayMailJob = {
  /** the job's address (none: its name) */
  site: string
  pct?: number
  /** "Leo · 3 people" */
  who?: string
  words: string
  notes: string[]
  issues: string[]
  pics: DayPic[]
  videos: number
  photos: number
  /** its page: the photos and the video, no sign-in */
  link?: string
  /** sent after that day's email went: the day it's for ("Fri, Dec 25") */
  late?: string
}

const C = { canvas: '#edeae4', sheet: '#fcfbf9', line: '#e0dad0', line2: '#e9e4dc', track: '#e9e4db', green: '#335a4a', ink: '#23221e', ink2: '#44413a', muted: '#6a665b', faint: '#8f8a7f', bad: '#c03a2d', blue: '#2650cf' }
const FONT = `-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`
/** what its button says: the video first */
const openWords = (j: DayMailJob) => (j.videos ? (j.videos === 1 ? 'Watch the video' : `Watch the ${j.videos} videos`) : j.photos > j.pics.length ? `See all ${j.photos} photos` : 'Open the update')

export function dayMailCompose(jobs: DayMailJob[], o: { /** "Mon, Dec 28" */ day: string; /** where the logo is */ site: string }): { subject: string; html: string; text: string } {
  const today = jobs.filter((j) => !j.late)
  const n = today.length
  const count = `${n} ${n === 1 ? 'job' : 'jobs'}`
  const title = `Today’s updates, ${o.day}`
  const block = (j: DayMailJob) => {
    const pct = typeof j.pct === 'number' ? Math.max(0, Math.min(100, Math.round(j.pct))) : undefined
    const cells = j.pics.slice(0, 3)
    return `<tr><td style="padding:18px 18px 18px;border-top:1px solid ${C.line2}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="top" style="font:700 17px/23px ${FONT};color:${C.ink}">${esc(j.site)}</td>
${pct === undefined ? '' : `<td valign="top" align="right" style="font:600 14px/23px ${FONT};color:${C.muted};white-space:nowrap;padding-left:12px">${pct}% installed</td>`}
</tr></table>
${j.late || j.who ? `<div style="font:13px/19px ${FONT};color:${C.muted}">${esc([j.late ? `For ${j.late}` : '', j.who || ''].filter(Boolean).join(' · '))}</div>` : ''}
${pct === undefined ? '' : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 0"><tr>${pct ? `<td width="${pct}%" height="6" style="height:6px;line-height:6px;font-size:0;background:${C.green};border-radius:3px">&nbsp;</td>` : ''}${pct < 100 ? `<td height="6" style="height:6px;line-height:6px;font-size:0;background:${C.track};border-radius:3px">&nbsp;</td>` : ''}</tr></table>`}
${j.words ? `<div style="margin-top:10px;font:16px/24px ${FONT};color:${C.ink}">${esc(j.words)}</div>` : ''}
${j.notes.map((x) => `<div style="margin-top:6px;font:15px/22px ${FONT};color:${C.ink2}">${esc(x).replace(/\n/g, '<br>')}</div>`).join('')}
${j.issues.map((x) => `<div style="margin-top:6px;font:600 14px/20px ${FONT};color:${C.bad}">${esc(x)}</div>`).join('')}
${cells.length ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px"><tr>${cells.map((p, i) => `<td style="padding-left:${i ? 8 : 0}px">${j.link ? `<a href="${esc(j.link)}" style="text-decoration:none">` : ''}<img src="${esc(p.src)}" width="150" alt="${esc(p.alt)}" style="display:block;width:100%;max-width:150px;height:auto;border:0;border-radius:10px">${j.link ? '</a>' : ''}</td>`).join('')}</tr></table>` : ''}
${j.link ? `<div style="margin-top:12px"><a href="${esc(j.link)}" style="font:600 15px/22px ${FONT};color:${C.blue};text-decoration:none">${esc(openWords(j))}</a></div>` : ''}
</td></tr>`
  }
  const html = `<div style="background:${C.canvas};padding:24px 12px;font:15px/1.5 ${FONT};color:${C.ink}">
<div style="max-width:640px;margin:0 auto">
<img src="${o.site}/logo-email.png" width="120" alt="Cobblestone Tile Installation" style="display:block;width:120px;height:auto;border:0;margin:0 0 16px 4px">
<div style="background:${C.sheet};border:1px solid ${C.line};border-radius:14px;overflow:hidden">
<div style="padding:18px 18px 16px">
<div style="font:700 20px/26px ${FONT};letter-spacing:-0.01em;color:${C.ink}">${esc(title)}</div>
<div style="margin-top:4px;font:14px/20px ${FONT};color:${C.muted}">${esc(count)}</div>
</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse">
${jobs.map(block).join('\n')}
</table>
</div>
<p style="margin:14px 4px 0;font:12px/16px ${FONT};color:${C.faint}">Cobblestone Tile Installation</p>
</div>
</div>`
  const text = [title, count, ...jobs.flatMap((j) => ['', `${j.site}${j.pct === undefined ? '' : ` · ${Math.round(j.pct)}% installed`}`, ...(j.late || j.who ? [[j.late ? `For ${j.late}` : '', j.who || ''].filter(Boolean).join(' · ')] : []), ...[j.words, ...j.notes, ...j.issues].filter(Boolean), ...(j.link ? [`${openWords(j)}: ${j.link}`] : [])])].join('\n')
  return { subject: `${title} · ${count}`, html, text }
}
