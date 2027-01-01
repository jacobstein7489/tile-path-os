/* (Dec 31) An installer's own page, the work side of it, as the office looks at it before it goes: made from the same things as the page his link
 * opens (lib/list.server), by the same code (tileos/lib/hiswork, lib/listpage) */
import * as React from 'react'
import type { Store } from '@/tileos/store'
import type { PersonKey } from '@/tileos/data/model'
import type { FileRec } from '@/tileos/data/jobs'
import type { ListMedia } from '@/lib/listpage'
import { fileUrl, isVideoFile } from '@/tileos/lib/files'
import { hisWork, type HisWork } from '@/tileos/lib/hiswork'
import { TODAY } from '@/tileos/lib/today'

type Look = Pick<Store, 'jobs' | 'prep' | 'rooms' | 'bookings' | 'punch' | 'tasks' | 'ipos'>
export function hisWorkOf(s: Look, who: PersonKey): HisWork {
  const jobs = Object.values(s.jobs)
  return hisWork({
    who, today: TODAY, jobs, installer: Object.fromEntries(jobs.map((j) => { const k = s.prep[j.id]?.installer; return [j.id, k && k !== 'tbd' ? k : undefined] })), rooms: s.rooms, bookings: s.bookings,
    punch: s.punch, tasks: s.tasks.filter((t) => t.owner === who), pos: s.ipos.filter((p) => p.crew === who),
  })
}
/** the pictures and videos on it, at full size where they're kept (till then, their small picture) */
function useMedia(s: Pick<Store, 'files'>, ids: string[]): (id: string) => ListMedia | undefined {
  const [urls, setUrls] = React.useState<Record<string, string>>({}), files = ids.map((id) => s.files.find((f) => f.id === id)).filter((f): f is FileRec => !!f), key = ids.join(',')
  React.useEffect(() => {
    let on = true
    void Promise.all(files.map(async (f) => [f.id, (await fileUrl(f).catch(() => undefined)) || ''] as const)).then((xs) => { if (on) setUrls(Object.fromEntries(xs.filter(([, u]) => !!u))) })
    return () => { on = false }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return (id) => { const f = files.find((x) => x.id === id), url = f && urls[f.id]; return url ? { kind: isVideoFile(f!) ? 'video' : 'photo', url } : f?.thumb ? { kind: 'photo', url: f.thumb } : undefined }
}
/** the page itself, drawn. bill: his bill is beside it */
export function useWorkPage(s: Store, who: PersonKey, name: string, bill: boolean): { html: string; work: HisWork } {
  const [draw, setDraw] = React.useState<typeof import('@/lib/listpage').renderList>(), work = hisWorkOf(s, who), media = useMedia(s, Array.from(new Set(work.jobs.flatMap((j) => j.fix.flatMap((f) => f.media)))))
  React.useEffect(() => { let on = true; void import('@/lib/listpage').then((m) => { if (on) setDraw(() => m.renderList) }); return () => { on = false } }, [])
  return { work, html: draw ? draw({ name, work, media, po: () => '#', tabs: { work: '#', ...(bill ? { bill: '#' } : {}) } }) : '' }
}
