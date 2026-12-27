/* (Dec 27) The day's updates by email (lib/daymail.server sends them in the evening): who gets them, what the email looks
 * like with the updates that are in, and a test to yourself (Settings → Automations). */
import { useStore, meOf, type Store } from '@/tileos/store'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { TODAY, addDays, dayShort, md } from '@/tileos/lib/today'
import { REAL, PUBLISHED } from '@/tileos/lib/save'
import { sayDay } from '@/tileos/lib/updatewords'
import { dayMailCompose, type DayMailJob } from '@/tileos/lib/daymail'
import { isVideoFile } from '@/tileos/lib/files'
import { mailOut, siteOf } from './mailout'

export const DAY_MAIL_AT = 19
/** the people picked for it — nobody picked: the owners */
export function dayMailPeople(s: Pick<Store, 'rules' | 'team'>): PersonKey[] {
  return s.rules.dayMail?.to || s.team.filter((m) => m.role === 'owner' && m.status !== 'off').map((m) => m.key as PersonKey)
}
/** the day it shows in Settings: today, or the last day that had an update */
function lastDay(s: Store): string {
  for (let k = 0; k < 21; k++) { const d = addDays(TODAY, -k); if (Object.values(s.diary).some((l) => (l || []).some((e) => e.date === md(d)))) return d }
  return TODAY
}
/** the email as it would go for that day. inApp: the pictures from here, to look at it */
export function dayMailWords(s: Store, o: { inApp?: boolean } = {}): { subject: string; html: string; text: string; n: number; pics: { filename: string; content: string; content_id: string; content_type: string }[] } {
  const day = lastDay(s)
  const pics: { filename: string; content: string; content_id: string; content_type: string }[] = []
  const jobs = Object.entries(s.diary).flatMap(([id, all]): DayMailJob[] => {
    const entries = (all || []).filter((e) => e.date === md(day))
    const job = s.jobs[id]
    if (!entries.length || !job) return []
    const say = sayDay(entries, s.rooms[id] || [])
    const videos = say.media.filter((m) => m.kind === 'video').length
    const shown = [...say.media.filter((m) => m.kind !== 'video'), ...say.media.filter((m) => m.kind === 'video')].flatMap((m) => {
      const f = m.fileId ? s.files.find((x) => x.id === m.fileId) : undefined
      const p = /^data:(image\/[a-z+]+);base64,(.+)$/i.exec(f?.thumb || '')
      if (o.inApp) return p ? [{ src: f!.thumb!, alt: m.surface || m.room }] : m.url && !(f && isVideoFile(f)) && m.kind !== 'video' ? [{ src: m.url, alt: m.surface || m.room }] : []
      if (!p || pics.length >= 9) return []
      const cid = `t${pics.length}`
      pics.push({ filename: `${cid}.jpg`, content: p[2], content_id: cid, content_type: p[1] })
      return [{ src: `cid:${cid}`, alt: m.surface || m.room }]
    }).slice(0, 3)
    const e = entries[0]
    const words = say.words || say.done.join(' ')
    return [{ site: siteOf(job), pct: job.pct ?? 0, who: [PEOPLE[e.who]?.short, e.workers ? `${e.workers} ${e.workers === 1 ? 'person' : 'people'}` : ''].filter(Boolean).join(' · '), words: words || (say.notes.length || say.issues.length || say.media.length ? '' : 'The crew was there. Nothing marked.'), notes: say.notes, issues: say.issues, pics: shown, videos, photos: say.media.length - videos, ...(say.media.length ? { link: `${PUBLISHED}/` } : {}) }]
  }).sort((a, b) => a.site.localeCompare(b.site))
  return { ...dayMailCompose(jobs, { day: dayShort(day), site: PUBLISHED }), n: jobs.length, pics }
}
/** the same email, to me only */
export async function dayMailTest(): Promise<{ ok: true; to: string[] } | { ok: false; why: string }> {
  const s = useStore.getState()
  const me = s.team.find((m) => m.key === meOf(s.role))
  const to = Array.from(new Set([REAL.email, me?.email].map((x) => (x || '').trim().toLowerCase()).filter(Boolean)))
  if (!to.length) return { ok: false, why: 'You have no email on the team yet' }
  const m = dayMailWords(s)
  if (!m.n) return { ok: false, why: 'No updates yet to show in it' }
  const r = await mailOut({ to, subject: `Test · ${m.subject}`, html: m.html, text: m.text, attachments: m.pics }, s)
  return r.ok ? { ok: true, to } : r
}
