/* (Dec 7) A project's photos and videos — every one in one place: from the daily updates (with their room), the
 * touch-ups, a problem, a message, a site visit, or added right here. The newest first, a day at a time; tap one to see
 * it big and flip through the rest. Add more: a phone opens its camera and its photos, a computer its files (or drop
 * them on the page). Each one is kept in the company's storage with the project — never only on the phone it came from. */
import * as React from 'react'
import { Camera, Images, Play, Video } from 'lucide-react'
import { canRecord } from '@/tileos/lib/reccan'
import { useStore } from '@/tileos/store'
import { Button, BAR_MAIN } from '@/tileos/components/ui/core'
import { PageMore } from '@/tileos/components/ui/pagemore'
import { PaperBar, BarSum, BAR_SUM } from './kit'
import { ChipTabs } from '@/tileos/components/ui/page'
import { toast } from '@/tileos/lib/pop'
import { Swatch } from '@/tileos/components/ui/swatch'
import { cn } from '@/tileos/lib/utils'
import type { Job, PersonKey } from '@/tileos/data/model'
import type { FileRec } from '@/tileos/data/jobs'
import type { DiaryEntry, Media } from '@/tileos/data/field'
import { clipOf } from '../field'
import { keepFiles, fileUrl, isMediaFile, isVideoFile } from '@/tileos/lib/files'
import { useFileSrc } from '@/tileos/lib/mediasrc'
import { TODAY, addDays, dayShort, isoFromLabel } from '@/tileos/lib/today'

type Pic = { id: string; kind: 'photo' | 'video'; rec?: FileRec; m?: Media; day: string; iso: string; room?: string; who?: PersonKey; from?: string; /** a room's own part of a video: from when till when, and how long */ part?: { from: number; to: number; dur: string } }

/** every photo and video on a project, the newest first: the kept ones, and the daily updates' that aren't kept files
 *  (the sample ones) */
export function picsOf(s: { files: FileRec[]; diary: Record<string, { date: string; who: PersonKey; rooms: { room: string; media: Media[] }[] }[] | undefined> }, jobId: string): Pic[] {
  const files: Pic[] = s.files.filter((f) => f.jobId === jobId && isMediaFile(f)).map((f) => ({ id: f.id, kind: isVideoFile(f) ? 'video' : 'photo', rec: f, day: f.at, iso: isoFromLabel(f.at) || '', room: f.room, who: f.by, from: f.from }))
  const kept = new Set(files.map((p) => p.id))
  const diary: Pic[] = (s.diary[jobId] || []).flatMap((e) => e.rooms.flatMap((r) => r.media
    /* a kept one is there already; one only on the phone it came from (a link that's gone) isn't shown */
    .filter((m) => !(m.fileId && kept.has(m.fileId)) && (!!m.sw || (!!m.url && !m.url.startsWith('blob:'))))
    .map((m) => ({ id: m.id, kind: m.kind, m, day: e.date, iso: isoFromLabel(e.date) || '', room: r.room, who: e.who, from: 'Daily update' }))))
  return [...files, ...diary].sort((a, b) => b.iso.localeCompare(a.iso))
}
/** (Dec 29, 18:54, Jacob: "literally have the videos and pictures from each area") each room's own part of the videos he walked the job
 *  with: with the room's pictures (all of them together, the whole video is there already) */
export function partsOf(s: { files: FileRec[]; diary: Record<string, DiaryEntry[] | undefined> }, jobId: string): Pic[] {
  return (s.diary[jobId] || []).flatMap((e) => e.rooms.flatMap((r): Pic[] => {
    const c = r.clip && clipOf(e, r.room), rec = c && s.files.find((f) => f.id === c.fileId)
    return c && (rec || (c.url && !c.url.startsWith('blob:'))) ? [{ id: c.id, kind: 'video', rec, m: c, day: e.date, iso: isoFromLabel(e.date) || '', room: r.room, who: e.who, from: 'Daily update', part: { from: c.from!, to: c.to!, dur: c.dur! } }] : []
  }))
}
const dayWord = (iso: string, label: string) => (iso === TODAY ? 'Today' : iso === addDays(TODAY, -1) ? 'Yesterday' : iso ? dayShort(iso) : label)

/** one square: the photo (its small picture at once), a video with its play mark, a sample drawn from its tile */
function Tile({ p, onClick }: { p: Pic; onClick: () => void }) {
  const src = useFileSrc(p.rec)
  const url = p.rec ? src : p.m?.url
  return (
    <button type="button" onClick={onClick} className="group relative block aspect-square w-full overflow-hidden rounded-[0.75rem] bg-[#e4dfd6] text-left outline-none transition focus-visible:ring-2 focus-visible:ring-brand-500" aria-label={[p.room, p.from, p.kind === 'video' ? 'video' : 'photo'].filter(Boolean).join(' · ')} data-pic={p.kind} data-pic-room={p.room || ''}>
      {url
        ? p.kind === 'video'
          ? <video src={url.startsWith('data:') ? url : `${url}#t=${p.part ? p.part.from + 1 : 0.1}`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
          : <img src={url} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
        : p.m?.sw ? <Swatch kind={p.m.sw} size={200} radius={0} className="!h-full !w-full" /> : null}
      {p.kind === 'video' && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[rgba(20,24,32,.55)] text-white backdrop-blur-[2px]"><Play className="ml-0.5 h-[1.125rem] w-[1.125rem] fill-white" /></span>
        </span>
      )}
      {p.part && <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[0.75rem] font-semibold tnum text-white" data-photo-part={p.part.dur}>{p.part.dur}</span>}
      {p.room && <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-[linear-gradient(to_top,rgba(13,22,40,.55),transparent)] px-2 pb-1.5 pt-5 text-[0.75rem] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 max-sm:hidden">{p.room}</span>}
    </button>
  )
}

export function PhotosTab({ job }: { job: Job }) {
  const s = useStore()
  const all = picsOf(s, job.id), parts = partsOf(s, job.id)
  const rooms = Array.from(new Set([...all, ...parts].map((p) => p.room).filter((r): r is string => !!r)))
  const [room, setRoom] = React.useState<string>('')
  const inRoom = (r: string) => [...parts, ...all].filter((p) => p.room === r).sort((a, b) => b.iso.localeCompare(a.iso))
  const list = room ? inRoom(room) : all
  const ref = React.useRef<HTMLInputElement>(null)
  const [busy, setBusy] = React.useState(0)
  const [over, setOver] = React.useState(false)
  const add = async (files: File[]) => {
    const media = files.filter((f) => isMediaFile({ name: f.name, type: f.type }))
    if (!media.length) return
    setBusy(media.length)
    /* only what made it into the company's storage is kept — one that didn't go up says so */
    try {
      const { recs, problem } = await keepFiles(job.id, media, 'photo', { from: 'Added', stored: true, ...(room ? { room } : {}) })
      if (problem) toast.error(recs.length ? `${media.length - recs.length} of them didn’t go up · try those again` : `They didn’t go up · ${problem}`)
    } finally { setBusy(0) }
  }
  /* tap one: big, and the rest of what's showing to flip through */
  const open = async (i: number) => {
    const items = await Promise.all(list.map(async (p) => ({
      id: p.id, kind: p.kind, sw: p.m?.sw, day: p.day, who: p.who, ...(p.rec && p.part ? { fileId: p.rec.id } : {}), ...(p.part ? { from: p.part.from, to: p.part.to, dur: p.part.dur, room: p.room } : {}),
      url: p.rec ? ((await fileUrl(p.rec).catch(() => undefined)) || p.rec.thumb) : p.m?.url,
      cap: [p.room, p.from && p.from !== 'Added' ? p.from : ''].filter(Boolean).join(' · ') || (p.kind === 'video' ? 'Video' : 'Photo'),
    })))
    s.open({ t: 'media', items, index: i })
  }
  const days: { iso: string; label: string; pics: Pic[] }[] = []
  list.forEach((p) => { const d = days.find((x) => x.label === p.day); if (d) d.pics.push(p); else days.push({ iso: p.iso, label: p.day, pics: [p] }) })
  const videos = all.filter((p) => p.kind === 'video').length
  return (
    <div
      className={cn('flex flex-col gap-4 rounded-[1rem] transition-colors', over && 'bg-brand-50/60 outline outline-2 outline-dashed outline-brand-300')}
      onDragOver={(e) => { if (Array.from(e.dataTransfer.types).includes('Files')) { e.preventDefault(); setOver(true) } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false) }}
      onDrop={(e) => { e.preventDefault(); setOver(false); void add(Array.from(e.dataTransfer.files || [])) }}
      data-photos-tab={all.length}
    >
      <input ref={ref} type="file" accept="image/*,video/*" multiple className="hidden" aria-label="Add photos and videos" onChange={(e) => { const l = Array.from(e.target.files || []); e.target.value = ''; void add(l) }} data-photos-input />
      {/* (Dec 25) the same bar as every tab's: how many (the tab already says "Photos"), the one main button, and ···
          for a video of the job (recorded in Tile OS, kept under today whatever its length) */}
      <PaperBar className="mb-0" mark="data-photos-bar" lead={
        all.length && all.length === videos ? <span className={BAR_SUM} data-photos-count><b className="font-semibold tnum text-ink">{videos} {videos === 1 ? 'video' : 'videos'}</b></span>
          : <BarSum n={all.length - videos} one="photo" many="photos" none="No photos yet" mark="data-photos-count" rest={videos > 0 ? <span className="tnum"> · {videos} {videos === 1 ? 'video' : 'videos'}</span> : undefined} />
      }>
        <Button variant="primary" className={BAR_MAIN} icon={<Camera />} disabled={!!busy} onClick={() => ref.current?.click()} data-photos-add>{busy ? `Adding ${busy}…` : canRecord() ? 'Add photos' : 'Add photos and videos'}</Button>
        {canRecord() && <PageMore label="More for the photos" items={[{ label: 'Record a video', icon: <Video className="h-4 w-4" />, onSelect: () => s.open({ t: 'video', jobId: job.id }), mark: 'data-photos-record' }]} />}
      </PaperBar>
      {/* a room at a time (when the pictures say their rooms) */}
      {/* the same chips as every list's (Billing's, a project's) */}
      {rooms.length > 1 && (
        <div data-photos-rooms>
          <ChipTabs value={room || 'all'} onChange={(k) => setRoom(k === 'all' ? '' : k)} items={[{ key: 'all', label: 'All', count: all.length }, ...rooms.map((r) => ({ key: r, label: r, count: inRoom(r).length }))]} />
        </div>
      )}
      {days.map((d) => (
        <section key={d.label} aria-label={dayWord(d.iso, d.label)} data-photos-day={d.label}>
          <div className="mb-2 flex items-baseline gap-2 px-0.5">
            <span className="text-[0.9375rem] font-semibold text-ink">{dayWord(d.iso, d.label)}</span>
            <span className="text-[0.8125rem] text-muted tnum">{d.pics.length}</span>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-2 max-sm:grid-cols-3 max-sm:gap-1.5">
            {d.pics.map((p) => <Tile key={p.id} p={p} onClick={() => void open(list.indexOf(p))} />)}
          </div>
        </section>
      ))}
      {!all.length && (
        <button type="button" onClick={() => ref.current?.click()} className="flex flex-col items-center justify-center gap-2 rounded-[1rem] border-[1.5px] border-dashed border-[#d8d1c5] bg-[#faf8f4] px-6 py-12 text-center transition-colors hover:border-brand-300" data-photos-empty>
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-pure text-brand-600 shadow-[0_1px_2px_rgba(0,0,0,.07)]"><Images className="h-[1.375rem] w-[1.375rem]" /></span>
          <span className="text-[0.9375rem] font-semibold text-ink">Add the first ones</span>
          <span className="max-w-[26rem] text-[0.8125rem] text-muted">Or drop them here. The daily updates’ photos come in by themselves.</span>
        </button>
      )}
      {room && !list.length && <div className="py-6 text-center text-[0.875rem] text-muted">No photos of {room} yet.</div>}
    </div>
  )
}
