/* (Dec 27) The day's updates in one email: every job that was updated today, what got done in words, its photos, and its
 * video a tap away. It goes out by itself in the evening (lib/daymail.server), and Settings shows it as it will look: one
 * place writes it for both. Plain data in, the email out. */
import { esc } from './crewmail'
import { mailButton, mailFrame, mailParas, type MailLook } from '@/lib/mailkit'

export type DayPic = { /** "cid:…" in the email, a picture's own data in the app */ src: string; alt: string; video?: boolean }
export type DayMailJob = {
  /** the job's address (none: its name) */
  site: string
  pct?: number
  /** "Leo · 3 people" */
  who?: string
  /** (Dec 29) a room at a time, what he said about it */
  rooms?: { room: string; say: string }[]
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

const C = { track: '#e9e4db', green: '#3f6b58', line: '#ece7dd', ink: '#23221e', ink2: '#44413a', muted: '#6f6a60', bad: '#b23a2e' }
const T = 'role="presentation" cellpadding="0" cellspacing="0" border="0"'
/** what its link says: the video first */
const openWords = (j: DayMailJob) => (j.videos ? (j.videos === 1 ? 'Watch the video' : `Watch the ${j.videos} videos`) : j.photos > j.pics.length ? `See all ${j.photos} photos` : 'Open it')

/** (Dec 29) in the look picked in Settings, Email, like every other one: Cobblestone's green, the day, one button to all of it */
export function dayMailCompose(jobs: DayMailJob[], o: { /** "Mon, Dec 28" */ day: string; /** a day before, sent later */ past?: boolean; /** the day's page, every job on it */ link?: string; /** who it's to, and from */ first?: string; from?: string; look?: MailLook }): { subject: string; html: string; text: string } {
  const today = jobs.filter((j) => !j.late)
  const n = today.length
  const count = `${n} ${n === 1 ? 'job' : 'jobs'}`
  const title = o.past ? `The jobs on ${o.day}` : `Today’s jobs, ${o.day}`, films = jobs.some((j) => j.videos)
  const hi = `Here ${n === 1 ? 'is' : 'are'} ${o.past ? `the ${count} from ${o.day}` : `today’s ${n === 1 ? 'job' : count}`}: ${films ? 'the videos, and ' : ''}what got done in each room.`
  const button = films ? 'See the jobs and the videos' : 'See the jobs'
  const block = (j: DayMailJob) => {
    const pct = typeof j.pct === 'number' ? Math.max(0, Math.min(100, Math.round(j.pct))) : undefined
    const line = (x: string, css = '') => `<div style="margin-top:6px;font-size:15px;line-height:1.5;color:${C.ink2};${css}">${esc(x).replace(/\n/g, '<br>')}</div>`
    return `<tr><td style="padding:20px 0;border-top:1px solid ${C.line}">
<table ${T} width="100%"><tr>
<td valign="top" style="font-size:18px;line-height:1.35;font-weight:700;color:${C.ink}">${esc(j.site)}</td>
${pct === undefined ? '' : `<td valign="top" align="right" style="font-size:15px;line-height:1.6;font-weight:600;color:${C.muted};white-space:nowrap;padding-left:12px">${pct}%</td>`}
</tr></table>
${j.late || j.who ? `<div style="font-size:14px;line-height:1.4;color:${C.muted}">${esc([j.late ? `For ${j.late}` : '', j.who || ''].filter(Boolean).join(' · '))}</div>` : ''}
${pct === undefined ? '' : `<table ${T} width="100%" style="margin:8px 0 0"><tr>${pct ? `<td width="${pct}%" height="6" style="height:6px;line-height:6px;font-size:0;background:${C.green};border-radius:3px">&nbsp;</td>` : ''}${pct < 100 ? `<td height="6" style="height:6px;line-height:6px;font-size:0;background:${C.track};border-radius:3px">&nbsp;</td>` : ''}</tr></table>`}
${(j.rooms || []).map((r) => `<div style="margin-top:8px;font-size:15px;line-height:1.5;color:${C.ink2}"><b style="color:${C.ink}">${esc(r.room)}.</b> ${esc(r.say)}</div>`).join('')}${j.words ? line(j.words) : ''}${j.notes.map((x) => line(x)).join('')}${j.issues.map((x) => line(x, `font-weight:600;color:${C.bad}`)).join('')}
${j.pics.length ? `<table ${T} style="margin-top:12px"><tr>${j.pics.slice(0, 3).map((p, i) => `<td style="padding-left:${i ? 8 : 0}px">${j.link ? `<a href="${esc(j.link)}" style="text-decoration:none">` : ''}<img src="${esc(p.src)}" width="150" alt="${esc(p.alt)}" style="display:block;width:100%;max-width:150px;height:auto;border:0;border-radius:12px">${j.link ? '</a>' : ''}</td>`).join('')}</tr></table>` : ''}
${j.link ? `<div style="margin-top:12px"><a href="${esc(j.link)}" style="font-size:15px;font-weight:700;color:#2c4a3e;text-decoration:underline">${esc(openWords(j))}</a></div>` : ''}
</td></tr>`
  }
  const html = mailFrame(`${o.first ? mailParas(`Hi ${o.first},\n\n${hi}`) : `<div style="font-size:26px;line-height:1.2;font-weight:700;letter-spacing:-.02em;color:${C.ink}">${esc(title)}</div>
<div style="margin-top:4px;font-size:16px;color:${C.muted}">${esc(o.from ? `${count}, from ${o.from}` : count)}</div>`}
${o.link ? mailButton(o.link, button) : '<div style="height:18px"></div>'}
<table ${T} width="100%" style="width:100%;border-collapse:collapse">
${jobs.map(block).join('\n')}
</table>`, o.look)
  const text = [...(o.first ? [`Hi ${o.first},`, '', hi] : [title, count]), ...(o.link ? [`${button}: ${o.link}`] : []), ...jobs.flatMap((j) => ['', `${j.site}${j.pct === undefined ? '' : ` · ${Math.round(j.pct)}%`}`, ...(j.late || j.who ? [[j.late ? `For ${j.late}` : '', j.who || ''].filter(Boolean).join(' · ')] : []), ...(j.rooms || []).map((r) => `${r.room}. ${r.say}`), ...[j.words, ...j.notes, ...j.issues].filter(Boolean), ...(j.link ? [`${openWords(j)}: ${j.link}`] : [])])].join('\n')
  return { subject: n === 1 && !jobs.some((j) => j.late) ? `${today[0].site}, ${o.day}` : o.past ? `${count}, ${o.day}` : `Today’s ${count}, ${o.day}`, html, text }
}
