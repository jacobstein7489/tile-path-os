/* (Dec 29) A day's jobs, ready to draw (lib/daypage): each job's updates of that day, a room at a time, its whole videos and its
 * pictures. One place for the page David opens (made on the server) and for the same page shown before it goes. Plain data in,
 * plain data out */
import type { DiaryEntry, Media } from '@/tileos/data/field'
import { sameName, sayDay } from './updatewords'
import type { DayJob, DayView } from '@/lib/daypage'

export type DayIn = { id: string; name: string; address?: string; pct?: number; entries: DiaryEntry[]; rooms: { name: string; surfaces: { name: string }[] }[] }
/** src: where a picture or a video is. Nothing: it isn't up yet */
export function dayView(o: { day: string; from: string; jobs: DayIn[]; src: (m: Media) => { url: string; thumb?: string } | undefined }): DayView {
  return {
    day: o.day, from: o.from,
    jobs: o.jobs.map((j): DayJob => {
      const say = sayDay(j.entries, j.rooms), at = (m: Media) => o.src(m)
      const pics = say.media.filter((m) => m.kind !== 'video').flatMap((m) => { const s = at(m); return s?.url ? [{ room: m.room, url: s.url }] : [] })
      const films = say.media.filter((m) => m.kind === 'video'), videos = films.flatMap((m) => { const s = at(m); return s?.url ? [{ url: s.url, ...(s.thumb ? { poster: s.thumb } : {}) }] : [] })
      /* two updates the same day: a room once, both things said */
      const rooms = say.said.reduce<DayJob['rooms']>((l, r) => { const was = l.find((x) => sameName(x.room, r.room)); if (was) { if (!was.say.includes(r.say)) was.say = `${was.say} ${r.say}` } else l.push({ room: r.room, say: r.say, pics: pics.filter((p) => sameName(p.room, r.room)).map((p) => p.url) }); return l }, [])
      /* the ones only tapped: where each wall and floor is up to */
      say.areas.forEach((a) => { if (say.said.some((r) => sameName(r.room, a.room))) return; const words = `${a.surface} ${a.word.toLowerCase()}.`, was = rooms.find((x) => sameName(x.room, a.room)); if (was) was.say = `${was.say} ${words}`; else rooms.push({ room: a.room, say: words, pics: pics.filter((p) => sameName(p.room, a.room)).map((p) => p.url) }) })
      const used = new Set(rooms.flatMap((r) => r.pics.slice(0, 1)))
      const address = (j.address || '').trim()
      return {
        id: j.id, name: j.name, ...(address && !/to confirm/i.test(address) ? { address } : {}), ...(typeof j.pct === 'number' ? { pct: j.pct } : {}), rooms,
        ...(rooms.length ? {} : { words: say.words || say.done.join('\n') || (say.notes.length || say.issues.length || say.media.length ? '' : 'The crew was there.') }),
        notes: say.notes, issues: say.issues, videos, ...(films.length > videos.length ? { coming: true } : {}), photos: pics.map((p) => p.url).filter((u) => !used.has(u)),
      }
    }),
  }
}
