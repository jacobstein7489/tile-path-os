/* Field work: the daily update against the original plan, the room diary with photos and videos,
 * a change asked on site (one click starts the change order, the installer PO change and the tile),
 * the designer meeting and the height check. */
import { smp } from '@/tileos/lib/save'
import * as React from 'react'
import {
  Play, ImagePlus, X, ChevronLeft, ChevronRight, Check, Send, ArrowLeftRight, PauseCircle, Package, Receipt, HardHat, Camera,
  CheckCircle2, Circle, Ban, Clock3, Plus, Eye, CalendarClock, Ruler, Sparkles, FileText, Images, AlertTriangle,
} from 'lucide-react'
import { toast } from '@/tileos/lib/pop'
import { useStore } from '@/tileos/store'
import { Button, Pill, Avatar, Chip, Field, TextInput, TextArea, Card, CardHeader, Empty, IconCircle, Segmented, Count, Stepper as NumStepper, WIN_TITLE } from '@/tileos/components/ui/core'
import { Modal, Pop } from '@/tileos/components/ui/overlay'
import { FlowSteps } from '@/tileos/components/ui/page'
import { Swatch, TileImg } from '@/tileos/components/ui/swatch'
import { Bar, MiniSteps } from '@/tileos/components/ui/progress'
import { cn, TONE } from '@/tileos/lib/utils'
import { PEOPLE, fmtMoney, personOf, type Job, type PersonKey } from '@/tileos/data/model'
import { SURF_LABEL, SURF_TONE, surfacePct, jobPct, roomPct, floorsOf, countedOf, type Room, type Surface, tileOf, tilesOf, tileLine } from '@/tileos/data/jobs'
import { TILED_PCT, PREP_PCT, lineWord, pctWord, prepFits, startOfDay } from './progress'
import { takesTile } from './steps'
import { GREEN, ProgBar, PROG_WORD, PAPER, FloorBand, ROOM_BAND, ROOM_GRAY, ROOM_NAME } from './job/kit'
import type { Media } from '@/tileos/data/field'
import { sendDailyUpdate, siteChange, sendCO, approveChange, logMeeting, recordHeights, nextCO, setWalk } from './flows'
import { TODAY, dayShort, addDays, dow, labelFromIso, md } from '@/tileos/lib/today'
import { SearchSelect } from '@/tileos/components/ui/select'
import { keepFiles } from '@/tileos/lib/files'
import { useFileSrc } from '@/tileos/lib/mediasrc'

type MediaX = Media & { room?: string; day?: string; who?: PersonKey }

/* ================= photos and videos ================= */
export function MediaTile({ m, className, onClick, showCap, onRemove }: { m: Media; className?: string; onClick?: () => void; showCap?: boolean; onRemove?: () => void }) {
  /* (Dec 7) kept for real: its file (a photo's small picture at once), not the link it had on the phone it came from */
  const rec = useStore((s) => (m.fileId ? s.files.find((f) => f.id === m.fileId) : undefined))
  const kept = useFileSrc(rec)
  const url = rec ? kept : m.url
  return (
    <span className={cn('group relative block aspect-[4/3] w-full overflow-hidden rounded-xl bg-wash-2', className)}>
      <button type="button" onClick={onClick} className="absolute inset-0 block text-left" aria-label={m.cap}>
        {url ? (
          m.kind === 'video' ? <video src={url} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <img src={url} alt={m.cap} className="h-full w-full object-cover" />
        ) : (
          <span className="absolute inset-0">
            <Swatch kind={m.sw || 'bianco'} size={160} radius={0} className="!h-full !w-full" />
          </span>
        )}
        {/* soft light so a tile pattern reads like a photo taken on site */}
        <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_28%_18%,rgba(255,255,255,.28),transparent_55%),linear-gradient(to_top,rgba(13,22,40,.42),transparent_48%)]" />
        {m.kind === 'video' && (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-md bg-[rgba(13,22,40,.62)] px-1.5 py-0.5 text-[0.6875rem] font-semibold text-white">
            <Play className="h-3 w-3 fill-white" />
            {m.dur || 'Video'}
          </span>
        )}
        {showCap && <span className="absolute inset-x-2 bottom-1.5 truncate text-[0.71875rem] font-medium text-white">{m.cap}</span>}
      </button>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label="Remove" className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/95 text-ink-2 shadow-pop hover:text-bad-600">
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </span>
  )
}

export function MediaModal({ items, index: start, level }: { items: MediaX[]; index: number; level: number }) {
  const close = useStore((s) => s.close)
  const [i, setI] = React.useState(start || 0)
  const m = items[i]
  React.useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setI((v) => Math.min(items.length - 1, v + 1))
      if (e.key === 'ArrowLeft') setI((v) => Math.max(0, v - 1))
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [items.length])
  const rec = useStore((s) => (m?.fileId ? s.files.find((f) => f.id === m.fileId) : undefined))
  const big = useFileSrc(rec, { full: true })
  if (!m) return null
  const url = rec ? big : m.url
  return (
    <Modal level={level} size="lg" onClose={close} title={m.cap} sub={[m.room, m.surface, m.day].filter(Boolean).join(' · ')}>
      <div className="relative overflow-hidden rounded-2xl bg-wash-2">
        {url ? (
          m.kind === 'video' ? <video key={url} src={url} controls playsInline className="max-h-[60vh] w-full bg-ink object-contain" /> : <img src={url} alt={m.cap} className="max-h-[60vh] w-full object-contain" />
        ) : (
          <div className="relative aspect-[4/3] max-h-[60vh] w-full">
            <Swatch kind={m.sw || 'bianco'} size={400} radius={0} className="!h-full !w-full" />
            <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_90%_at_28%_18%,rgba(255,255,255,.28),transparent_55%),linear-gradient(to_top,rgba(13,22,40,.3),transparent_45%)]" />
            {m.kind === 'video' && (
              <button onClick={() => toast('Sample video. Real videos play right here')} className="absolute inset-0 m-auto inline-flex h-16 w-16 items-center justify-center rounded-full bg-white/95 text-ink shadow-pop" aria-label="Play">
                <Play className="ml-1 h-7 w-7 fill-ink" />
              </button>
            )}
          </div>
        )}
        {i > 0 && (
          <button onClick={() => setI(i - 1)} aria-label="Previous" className="absolute left-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-ink shadow-pop">
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        {i < items.length - 1 && (
          <button onClick={() => setI(i + 1)} aria-label="Next" className="absolute right-3 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-ink shadow-pop">
            <ChevronRight className="h-5 w-5" />
          </button>
        )}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 text-[0.84375rem] text-muted">
        <span className="inline-flex items-center gap-2">{m.who && <Avatar who={m.who} size={22} />}{m.who ? PEOPLE[m.who].name : ''}{m.kind === 'video' ? ` · video ${m.dur || ''}` : ''}</span>
        <span className="tnum">{!url && m.sw && <span className="mr-3 rounded-md bg-wash-2 px-2 py-0.5 text-[0.75rem] font-medium">Sample {m.kind}</span>}{i + 1} of {items.length}</span>
      </div>
      {items.length > 1 && (
        <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
          {items.map((x, k) => (
            <button key={x.id} onClick={() => setI(k)} className={cn('w-[5.25rem] shrink-0 rounded-xl ring-2 transition', k === i ? 'ring-brand-500' : 'ring-transparent opacity-80 hover:opacity-100')}>
              <MediaTile m={x} />
            </button>
          ))}
        </div>
      )}
    </Modal>
  )
}

/* ================= progress bits ================= */
function Delta({ from, to }: { from: number; to: number }) {
  return (
    <span className="relative block h-2 w-full overflow-hidden rounded-full bg-wash-2">
      <span className={cn('absolute inset-y-0 left-0 rounded-full', from >= 100 ? 'bg-ok-500/60' : 'bg-brand-200')} style={{ width: `${from}%` }} />
      <span className={cn('absolute inset-y-0 rounded-full', to >= 100 ? 'bg-ok-500' : 'bg-brand-600')} style={{ left: `${from}%`, width: `${Math.max(0, to - from)}%` }} />
    </span>
  )
}
const stateDot = (x: Surface) =>
  x.state === 'done' ? <CheckCircle2 className="h-[1.125rem] w-[1.125rem] shrink-0 fill-[#2c4a3e] text-white" /> :
  ['blocked'].includes(x.state) ? <Ban className="h-[1.125rem] w-[1.125rem] shrink-0 text-bad-500" /> :
  ['hold', 'waitmat', 'unknown'].includes(x.state) ? <PauseCircle className="h-[1.125rem] w-[1.125rem] shrink-0 text-warn-500" /> :
  surfacePct(x) > 0 ? <Clock3 className="h-[1.125rem] w-[1.125rem] shrink-0 text-ink-2" /> : <Circle className="h-[1.125rem] w-[1.125rem] shrink-0 text-[#cfc8bc]" />

/* ================= the room diary ================= */
export function roomMedia(diary: { day: string; who: PersonKey; rooms: { room: string; media: Media[] }[] }[] | undefined, room: string): MediaX[] {
  return (diary || []).flatMap((e) => (e.rooms.find((r) => r.room === room)?.media || []).map((m) => ({ ...m, room, day: e.day, who: e.who })))
}

export function RoomDiary({ job, room, log }: { job: Job; room: Room; /** (Dec 3) just the days — the room's walls and floors are said above it */ log?: boolean }) {
  const s = useStore()
  const entries = (s.diary[job.id] || []).map((e) => ({ e, r: e.rooms.find((x) => x.room === room.name) })).filter((x) => x.r)
  const all = roomMedia(s.diary[job.id], room.name)
  const done = room.surfaces.filter((x) => x.state === 'done')
  const going = room.surfaces.filter((x) => x.state !== 'done' && surfacePct(x) > 0)
  const todo = room.surfaces.filter((x) => x.state !== 'done' && surfacePct(x) === 0)
  const openMedia = (id: string) => s.open({ t: 'media', items: all, index: Math.max(0, all.findIndex((m) => m.id === id)) })
  return (
    <div className={cn('flex flex-col gap-6', log ? 'gap-3' : 'px-6 py-5 max-sm:px-4')}>
      {!log && <div className="rounded-2xl border border-line p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-[0.9375rem] font-semibold text-ink">Done and not done</div>
          <div className="text-[0.84375rem] font-semibold tnum text-ink-2">{room.pct}% installed</div>
        </div>
        <ProgBar pct={room.pct} className="mt-2.5 h-2" />
        <div className="mt-4 grid grid-cols-3 gap-4 max-md:grid-cols-1 max-md:gap-3">
          {[
            { t: 'Finished', list: done, tone: 'text-ink-2' },
            { t: 'In progress', list: going, tone: 'text-ink-2' },
            { t: 'Not started', list: todo, tone: 'text-muted' },
          ].map((c) => (
            <div key={c.t} className="min-w-0">
              <div className={cn('mb-1.5 text-[0.78125rem] font-semibold', c.tone)}>{c.t} · {c.list.length}</div>
              <div className="flex flex-col gap-1.5">
                {c.list.map((x) => (
                  <div key={x.name} className="flex min-w-0 items-center gap-2 text-[0.84375rem] text-ink-2">
                    {stateDot(x)}
                    <span className="min-w-0 flex-1 truncate">{x.name}</span>
                    {c.t === 'In progress' && <span className="text-[0.78125rem] font-semibold tnum text-ink-2">{lineWord(x, takesTile(x.name))}</span>}
                    {c.t === 'Not started' && ['blocked', 'hold', 'waitmat', 'unknown'].includes(x.state) && <span className="truncate text-[0.75rem] font-medium text-warn-700">{x.pending ? x.pending.co : SURF_LABEL[x.state]}</span>}
                  </div>
                ))}
                {!c.list.length && <div className="text-[0.8125rem] text-faint"></div>}
              </div>
            </div>
          ))}
        </div>
      </div>}

      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <div className="text-[1rem] font-semibold text-ink">Day by day</div>
        <div className="text-[0.8125rem] text-muted">{entries.length ? `${entries.length} ${entries.length === 1 ? 'update' : 'updates'} · ${all.length} photos and videos` : 'Filled in by the crew’s daily update'}</div>
      </div>

      {entries.length ? (
        <div className="flex flex-col">
          {entries.map(({ e, r }, k) => (
            <div key={e.id} className="relative flex gap-4 pb-6 last:pb-0">
              <div className="flex flex-col items-center pt-1">
                <span className={cn('h-3 w-3 shrink-0 rounded-full ring-4 ring-wash', k === 0 ? 'bg-[#2c4a3e]' : 'bg-[#c9c2b6]')} />
                {k < entries.length - 1 && <span className="mt-1 w-px flex-1 bg-line" />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[0.90625rem] font-semibold text-ink">{e.day}</span>
                  <span className="inline-flex items-center gap-1.5 text-[0.8125rem] text-muted"><Avatar who={e.who} size={18} />{PEOPLE[e.who].name}{e.workers && e.workers > 1 ? ` + ${e.workers - 1}` : ''}</span>
                  {e.gc && <span className="text-[0.8125rem] text-muted">· sent to the GC</span>}
                </div>
                {r!.items.length > 0 && (
                  <div className="mt-2.5 flex flex-col gap-2">
                    {r!.items.map((it) => (
                      <div key={it.surface} className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-center gap-3 max-sm:grid-cols-[minmax(0,1fr)_3.5rem_auto]">
                        <span className="min-w-0 break-words text-[0.84375rem] font-medium text-ink-2">{it.surface}</span>
                        <ProgBar pct={it.to} className="w-full" />
                        <span className={cn(PROG_WORD, 'whitespace-nowrap')} title={`${it.from}% → ${pctWord(it.to)}`}><span className="font-normal text-forest-600">+{Math.max(0, it.to - it.from)}%</span> · {pctWord(it.to)}</span>
                      </div>
                    ))}
                  </div>
                )}
                {r!.note && <p className="mt-2 text-[0.84375rem] leading-relaxed text-ink-2">{r!.note}</p>}
                {r!.media.length > 0 && (
                  <div className="mt-3 grid grid-cols-4 gap-2 max-sm:grid-cols-3">
                    {r!.media.map((m) => <MediaTile key={m.id} m={m} showCap onClick={() => openMedia(m.id)} />)}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty icon={<Images className="h-6 w-6" />} title="No updates for this room yet" sub="The crew’s daily update fills this in. What was tiled each day, with photos and videos." className="py-8" />
      )}
    </div>
  )
}

export function RoomPhotos({ job, room }: { job: Job; room: Room }) {
  const s = useStore()
  const all = roomMedia(s.diary[job.id], room.name)
  if (!all.length) return <Empty icon={<Images className="h-6 w-6" />} title="No photos yet" sub="Photos and videos from the daily updates land here, by room." className="py-12" />
  const samples = all.some((m) => !m.url)
  return (
    <div className="px-6 py-5 max-sm:px-4">
    {samples && <div className="mb-4 flex items-center gap-2 rounded-xl bg-wash px-3.5 py-2.5 text-[0.8125rem] text-muted"><Images className="h-4 w-4 shrink-0" />Sample pictures for the demo. In the real app the crew’s photos and videos land here from their phones.</div>}
    <div className="grid grid-cols-3 gap-3 max-lg:grid-cols-2">
      {all.map((m, i) => (
        <div key={m.id} className="min-w-0">
          <MediaTile m={m} onClick={() => s.open({ t: 'media', items: all, index: i })} />
          <div className="mt-1.5 truncate text-[0.8125rem] font-medium text-ink">{m.cap}</div>
          <div className="truncate text-[0.75rem] text-muted">{m.day}{m.surface ? ` · ${m.surface}` : ''}</div>
        </div>
      ))}
    </div>
    </div>
  )
}

/** (Dec 7) a daily update's photos and videos, kept for real: each one goes up to the company's storage with the project
 *  (its room with it), and the update points at the kept file — never only a link on the phone it was taken on. They
 *  show on the project's Photos, its Progress and the room's diary */
async function keepDailyMedia(jobId: string, entryId: string, ups: { rn: string; id: string; f: File }[], noRooms: boolean) {
  for (const u of ups) {
    /* only what made it into storage: one that didn't go up says so (the rest of the update is sent either way) */
    const kept = await keepFiles(jobId, [u.f], 'photo', { quiet: true, hist: false, stored: true, from: 'Daily update', ...(noRooms ? {} : { room: u.rn }) }).catch(() => undefined)
    const rec = kept?.recs[0]
    if (!rec) { toast.error(`A ${/^video\//i.test(u.f.type) ? 'video' : 'photo'} from the daily update didn’t go up${kept?.problem ? ` · ${kept.problem}` : ''}`); continue }
    useStore.getState().commit((st) => {
      const mm = (st.diary[jobId] || []).find((e) => e.id === entryId)?.rooms.find((r) => r.room === u.rn)?.media.find((x) => x.id === u.id)
      if (!mm) return
      mm.fileId = rec.id
      /* the phone's own link is no good anywhere else */
      if (mm.url?.startsWith('blob:')) delete mm.url
    }, undefined, { undo: false })
  }
}

/* ================= the daily update ================= */
/* (Dec 2) The same page as the Scope of work — floor by floor (the green bands), room by room (the gray bands), each wall
 * and floor with its tile's picture and its tile — so the crew sees the job the way it's drawn everywhere else. On each
 * line: where it is (the small bar and the word — tap the word to type any other %), and how far it got today in one
 * tap. (Dec 18, Jacob: "I don't see an option prep… a separate button for tiled, a separate button for grouted. It's a
 * little complicated") Four, in the words the crew uses: Prep · Half · Tiled (the tile's in, the grout left) · Grouted
 * (done). Any other %: tap the word. What's passed already keeps its place,
 * empty, so they stand in straight columns down the page. A finished wall or floor just says Done; a finished room is
 * its band. A photo goes with its room (Photo, on its band). Then anything to flag, a note — Send. */
/** the taps on a line: how far it got today — Prep, Half, Tiled, Grouted. What isn't tile (the waterproofing, the
 *  board, a saddle) is the prep itself: Half · Done */
const HALF = 50
const CHOICES = [PREP_PCT, HALF, TILED_PCT, 100]
const CHOICE_W: Record<number, string> = { [PREP_PCT]: 'w-[3.5rem]', [HALF]: 'w-[3.5rem]', [TILED_PCT]: 'w-[3.75rem]', 100: 'w-[4.75rem]' }
const choiceWord = (v: number, tile: boolean) => (v >= 100 ? (tile ? 'Grouted' : 'Done') : v === TILED_PCT ? 'Tiled' : v === PREP_PCT ? 'Prep' : v === HALF ? 'Half' : `${v}%`)
/** where it gets today, in the scope's own words — what isn't tile has no Tiled */
const toWord = (v: number, tile: boolean) => (tile ? (v >= 100 ? 'Grouted' : pctWord(v)) : v >= 100 ? 'Done' : `${v}%`)
/** the word for where a wall or floor is — tap it to type the exact % (more than it was, up to 100) */
function ExactPct({ cur, to, onSet, name, label, className }: { cur: number; to?: number; onSet: (v: number | null) => void; name: string; label: React.ReactNode; className?: string }) {
  const [open, setOpen] = React.useState(false)
  const [v, setV] = React.useState('')
  const n = Math.round(Number(v.replace(/[^\d.]/g, '')))
  const ok = v.trim() !== '' && Number.isFinite(n) && n > cur && n <= 100
  const set = () => { if (!ok) return; onSet(n); setOpen(false) }
  return (
    <Pop open={open} onOpenChange={(o) => { setOpen(o); if (o) setV(to !== undefined ? String(to) : '') }} width={260} align="end" trigger={
      <button type="button" aria-label={`${name}: type how far it is`} title="Tap to type the exact %" className={cn('underline decoration-dotted decoration-[#b9b3a9] underline-offset-[0.1875rem] transition hover:decoration-ink', className)} data-daily-exact>{label}</button>
    }>
      <div className="text-[0.9375rem] font-semibold text-ink">How far is it now?</div>
      <div className="mt-0.5 text-[0.8125rem] text-muted">{name} · {cur ? `${cur}% done before today` : 'not started before today'}</div>
      <div className="mt-3 flex items-center gap-2">
        <label className="relative block min-w-0 flex-1">
          <input autoFocus inputMode="numeric" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') set() }} aria-label="How far, in %" placeholder={String(Math.min(100, cur + 10))}
            className="h-10 w-full rounded-lg border border-line bg-white pl-3 pr-8 text-right text-[1rem] font-semibold tnum text-ink outline-none placeholder:font-normal placeholder:text-faint focus:border-brand-300 focus:ring-[0.1875rem] focus:ring-brand-50" data-daily-exact-input />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[0.9375rem] font-semibold text-muted">%</span>
        </label>
        <Button variant="primary" disabled={!ok} onClick={set} data-daily-exact-set>Set</Button>
      </div>
      {v.trim() !== '' && !ok && <div className="mt-1.5 text-[0.75rem] font-medium text-bad-600">{n <= cur ? `More than ${cur}%, where it was` : 'Up to 100%'}</div>}
      {to !== undefined && <button type="button" onClick={() => { onSet(null); setOpen(false) }} className="mt-2 text-[0.8125rem] font-medium text-muted hover:text-ink" data-daily-exact-clear>Leave it as it was</button>}
    </Pop>
  )
}
const keyOf = (room: string, sf: string) => room + '::' + sf
/** the status column and the taps column — the same width on every line and on the room's band, so everything lines up */
const D_STATUS = 'flex w-[9.5rem] shrink-0 items-center justify-end gap-2.5'
const D_TAPS = 'flex w-[16.75rem] shrink-0 items-center justify-end gap-1.5'

/** one wall or floor in the daily update: its tile's picture, its name and tile — where it is — how far it got today.
 *  (Dec 21) A past day's starts where it was that morning (base), not where it is now */
function DailyLine({ jobId, room, sf, base, t, onSet }: { jobId: string; room: string; sf: Surface; base: number; t?: number; onSet: (v: number | null) => void }) {
  const cur = base
  const takes = takesTile(sf.name)
  /* (Dec 21) Prep: a floor, a bathroom's or a shower's walls — other walls get the tile right away */
  const prep = takes && prepFits(room, sf.name)
  const tile = tileOf(jobId, sf.tile)
  const stopped = ['blocked', 'hold', 'waitmat', 'unknown'].includes(sf.state)
  const done = cur >= 100
  /* where it is, in a word: Not started · Prep · Half · Tiled · Done */
  const word = t !== undefined ? toWord(t, takes) : cur === surfacePct(sf) ? lineWord(sf, takes) || 'Not started' : cur > 0 ? toWord(cur, takes) : 'Not started'
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line-2 px-4 py-2.5 transition-colors max-sm:px-3 md:flex-nowrap', t !== undefined && 'bg-[#f3f6f4]')} data-daily-line={`${room} · ${sf.name}`} data-daily-to={t} {...(done ? { 'data-daily-done': sf.name } : {})}>
      {tile ? <TileImg tile={tile} size={40} radius={5} /> : <span className={cn('h-10 w-10 shrink-0 rounded-[5px]', takes ? 'border border-dashed border-[#cfc8bc] bg-wash' : 'bg-wash-2')} aria-hidden />}
      <span className="min-w-0 flex-1">
        <span className={cn('block text-[0.9375rem] font-semibold leading-snug', done ? 'text-muted' : 'text-ink')} data-daily-name>{sf.name}</span>
        <span className="block text-[0.8125rem] leading-snug text-muted">{tile ? <><b className="font-semibold tnum text-ink-2">{tile.tag}</b> {tile.name}{tile.size ? ` · ${tile.size}` : ''}</> : takes ? 'No tile picked' : 'Not tiled'}</span>
      </span>
      {/* where it is — the scope's bar and word; marked today: from where it was to where it got (tap the word: any %) */}
      <span className={cn(D_STATUS, 'max-md:w-auto')} data-daily-status={stopped ? 'Stopped' : done ? 'Done' : word}>
        {stopped ? <span className="text-[0.8125rem] font-medium text-bad-600">Stopped</span> : (
          <>
            <ProgBar pct={t ?? cur} from={t !== undefined ? cur : undefined} className="w-14 max-md:hidden" />
            {done ? <span className={cn(PROG_WORD, 'w-[2.75rem] font-normal text-muted')}>Done</span>
              : <ExactPct cur={cur} to={t} name={sf.name} onSet={onSet} label={word} className={cn(PROG_WORD, 'w-[4.75rem]', t !== undefined ? 'font-semibold text-ink' : !cur && 'font-normal text-muted')} />}
          </>
        )}
      </span>
      {/* how far it got today — one tap (again: back off) */}
      <span className={cn(D_TAPS, 'max-md:w-full')} role="group" aria-label={`How far is the ${sf.name.toLowerCase()} now?`}>
        {stopped ? <span className="text-right text-[0.8125rem] font-medium text-bad-600" data-daily-stopped>Don’t start · {sf.pending ? `${sf.pending.co} pending` : sf.reason || SURF_LABEL[sf.state]}</span>
          : done ? null
          : CHOICES.map((v) => {
              /* Prep only where it comes first (a floor, a wet wall); what isn't tile (a saddle, the metal) is just Done; a
                 step already passed — its place stays, empty */
              if ((v === PREP_PCT && !prep) || (v !== 100 && !takes) || (v < 100 && v <= cur)) return <span key={v} className={cn('h-9 shrink-0 max-md:flex-1', CHOICE_W[v])} aria-hidden />
              const on = t === v
              return (
                <button key={v} type="button" onClick={() => onSet(on ? null : v)} aria-pressed={on}
                  className={cn('inline-flex h-9 shrink-0 items-center justify-center rounded-full border text-[0.8125rem] font-semibold tnum transition max-md:flex-1', CHOICE_W[v], on ? 'border-transparent text-white' : 'border-line bg-pure text-ink-2 hover:border-[#cfc8bc] hover:bg-wash')}
                  style={on ? { background: GREEN } : undefined} data-daily-choice={v}>
                  {choiceWord(v, takes)}
                </button>
              )
            })}
      </span>
    </div>
  )
}

/** (Dec 18, Jacob: "log progress for Blinky for the last 2 days, but I want to record it each day") the days an update
 *  can be for: today, and the week before it (not Saturdays). A past day's is that day's, sent late */
const DAILY_DAYS = () => {
  const out: { key: string; label: string }[] = []
  for (let d = TODAY; out.length < 7; d = addDays(d, -1)) {
    if (dow(d) === 6) continue
    out.push({ key: d, label: d === TODAY ? `Today · ${dayShort(d)}` : d === addDays(TODAY, -1) ? `Yesterday · ${dayShort(d)}` : dayShort(d) })
  }
  return out
}

export function DailyModal({ jobId, room: startRoom, level, day: askedDay }: { jobId: string; room?: string; level: number; /** (Dec 7) a day that was missed: its update, sent late — it says that day */ day?: string }) {
  const s = useStore()
  /* (Dec 18) the day it's for: today, or one picked from the week before */
  const [day, setDay] = React.useState(askedDay || TODAY)
  const past = day !== TODAY
  const job = s.jobs[jobId]
  const rooms = s.rooms[jobId] || []
  const firstActive = rooms.find((r) => r.surfaces.some((x) => x.state === 'working'))?.name || rooms[0]?.name || ''
  /* no rooms yet: what got done is said in words (and photos) for the whole job */
  const noRooms = !rooms.length
  const room = startRoom || firstActive || 'The job'
  const [targets, setTargets] = React.useState<Record<string, number>>({})
  const [media, setMedia] = React.useState<Record<string, Media[]>>({})
  const [notes, setNotes] = React.useState<Record<string, string>>({})
  const [blocked, setBlocked] = React.useState(false)
  const [shortage, setShortage] = React.useState(false)
  const [change, setChange] = React.useState(false)
  const [tomorrow] = React.useState<string[]>([])
  const [note, setNote] = React.useState('')
  const [gc, setGc] = React.useState(false)
  const fileRef = React.useRef<HTMLInputElement>(null)
  /* the room a photo goes with (its Photo button) */
  const photoFor = React.useRef('')
  /* (Dec 7) each photo's and video's own file — it goes up to the company's storage when the update is sent */
  const fileOf = React.useRef<Record<string, File>>({})
  if (!job) return null
  /* the update is the crew's work, whoever types it — that's what their weekly pay is worked out from */
  const who: PersonKey = job.crew || (s.bookings.find((b) => b.jobId === jobId && b.start <= day && b.end >= day)?.crew as PersonKey) || (s.role === 'crew' ? 'philip' : 'ys')
  const moved = Object.keys(targets).length
  const mediaCount = Object.values(media).reduce((n, l) => n + l.length, 0)

  /* (Dec 21) a past day: where each wall and floor was that morning — its buttons start there */
  const dayIso = day
  const baseOf = (rn: string, x: Surface) => (past ? startOfDay(s.diary[jobId], rn, x.name, surfacePct(x), dayIso) : surfacePct(x))
  /* (Dec 21, Jacob: "It's prep") the prep on the scope as its own line (waterproofing, a skim coat) isn't a line here:
     it's done with the Prep on its floor or wall */
  const linesOf = (rm: Room) => countedOf(rm.surfaces)
  /* what the project looks like after today */
  /* (never lower than where a later day already got it) */
  const after = rooms.map((rm) => ({ ...rm, surfaces: rm.surfaces.map((x) => (targets[keyOf(rm.name, x.name)] !== undefined ? { ...x, pct: Math.max(surfacePct(x), targets[keyOf(rm.name, x.name)]), state: Math.max(surfacePct(x), targets[keyOf(rm.name, x.name)]) >= 100 ? ('done' as const) : ('working' as const) } : x)) }))
  const before = job.pct ?? 0
  const projected = rooms.some((rm) => rm.surfaces.some((x) => x.sf)) ? jobPct(after) : before

  const addFiles = (files: FileList | null) => {
    if (!files?.length) return
    const added: Media[] = Array.from(files).map((f, k) => ({ id: 'u' + Date.now() + k, kind: f.type.startsWith('video') ? 'video' : 'photo', url: URL.createObjectURL(f), cap: f.name.replace(/\.[^.]+$/, '') }))
    Array.from(files).forEach((f, k) => { fileOf.current[added[k].id] = f })
    setMedia((p) => ({ ...p, [room]: [...(p[room] || []), ...added] }))
  }
  const send = () => {
    const names = Array.from(new Set([...Object.keys(targets).map((k) => k.split('::')[0]), ...Object.keys(media).filter((k) => media[k].length), ...Object.keys(notes).filter((k) => notes[k]?.trim())]))
    const ups = Object.entries(media).flatMap(([rn, list]) => list.filter((m) => fileOf.current[m.id]).map((m) => ({ rn, id: m.id, f: fileOf.current[m.id] })))
    const entryId = sendDailyUpdate(jobId, {
      who, workers: job.workers, gc, blocked, shortage, change, tomorrow, note: note.trim() || undefined, day: past ? day : undefined,
      rooms: names.map((name) => ({
        room: name,
        items: Object.entries(targets).filter(([k]) => k.startsWith(name + '::')).map(([k, v]) => ({ surface: k.split('::')[1], to: v })),
        media: (media[name] || []).map((m) => ({ ...m, surface: m.surface || undefined })),
        note: notes[name]?.trim() || undefined,
      })),
    })
    /* its photos and videos go up to the company's storage, by themselves (closing this doesn't stop them) */
    if (entryId && ups.length) void keepDailyMedia(jobId, entryId, ups, noRooms)
    s.close()
    if (change) setTimeout(() => useStore.getState().open({ t: 'sitechange', jobId, room }), 80)
  }
  const pickPhotos = (rn: string) => { photoFor.current = rn; fileRef.current?.click() }
  const addFilesTo = (files: FileList | null) => {
    if (!files?.length) return
    const rn = photoFor.current || firstActive || room
    const added: Media[] = Array.from(files).map((f, k) => ({ id: 'u' + Date.now() + k, kind: f.type.startsWith('video') ? 'video' : 'photo', url: URL.createObjectURL(f), cap: f.name.replace(/\.[^.]+$/, '') }))
    Array.from(files).forEach((f, k) => { fileOf.current[added[k].id] = f })
    setMedia((p) => ({ ...p, [rn]: [...(p[rn] || []), ...added] }))
  }
  const setFor = (rn: string, sf: Surface, v: number | null) => setTargets((p) => { const n = { ...p }; if (v === null) delete n[keyOf(rn, sf.name)]; else n[keyOf(rn, sf.name)] = v; return n })
  const flag = (on: boolean, set: (v: boolean) => void, label: string, attr: string) => (
    <button type="button" onClick={() => set(!on)} aria-pressed={on} className={cn('inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[0.84375rem] font-semibold transition', on ? 'border-warn-300 bg-warn-50 text-warn-800' : 'border-line bg-pure text-ink-2 hover:border-[#cfc8bc] hover:bg-wash')} {...{ [attr]: '' }}>
      {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}{label}
    </button>
  )
  /* floor by floor, room by room — the scope's own order */
  const groups = floorsOf(rooms.filter((rm) => rm.surfaces.length))
  const floors = groups.length > 1 || (!!groups[0] && groups[0].floor !== 'Rooms')
  const crewName = personOf(job.crew) ? `${personOf(job.crew)!.name}’s crew` : 'Site'
  return (
    <Modal
      level={level}
      size="lg"
      tall
      onClose={s.close}
      title="Daily update"
      sub={`${job.name} · ${crewName} · ${dayShort(day)}${past ? ' · sent late' : ''}`}
      bodyClass="px-7 pb-6 pt-3 max-sm:px-4"
      footerClass="px-7"
      footer={
        <>
          <span className="min-w-0 text-[0.84375rem] text-muted max-sm:hidden" data-daily-sum>
            {moved ? <><span className="font-semibold text-ink">{moved} {moved > 1 ? 'walls and floors' : 'wall or floor'}</span> moved</> : 'Nothing marked yet. It still counts: the crew was there.'}
            {mediaCount ? ` · ${mediaCount} photo${mediaCount > 1 ? 's' : ''}` : ''}
          </span>
          <div className="ml-auto" aria-hidden />
          <Button variant="primary" icon={<Send className="h-[1.125rem] w-[1.125rem]" />} onClick={send} data-daily-send-update>Send update</Button>
        </>
      }
    >
      <input ref={fileRef} type="file" accept="image/*,video/*" multiple className="hidden" onChange={(e) => { if (noRooms) addFiles(e.target.files); else addFilesTo(e.target.files); e.target.value = '' }} />
      <div className="mx-auto flex w-full max-w-[52rem] flex-col gap-5" data-daily-page>
        {/* (Dec 18) the day it's for: today unless another is picked */}
        <div className="flex items-center gap-3" data-daily-day={day}>
          <span className="text-[0.9375rem] font-semibold text-ink">Day</span>
          {/* another day: its own marks (where it was that morning is where they start) */}
          <SearchSelect label="Day" value={day} onChange={(v) => { setDay(v); setTargets({}) }} options={DAILY_DAYS()} search={false} width={260} />
        </div>
        {/* the whole job: where it was this morning, and where it gets with what's marked */}
        <div className="flex items-center gap-4" data-daily-total={projected}>
          <span className="flex shrink-0 items-baseline gap-2 tnum">
            <span className="font-display text-[1.375rem] font-semibold leading-none text-ink">{before}%</span>
            {projected > before && <><span className="text-[0.9375rem] text-muted" aria-hidden>→</span><span className="font-display text-[1.375rem] font-semibold leading-none" style={{ color: GREEN }} data-daily-projected>{projected}%</span></>}
            <span className="text-[0.875rem] text-muted">installed</span>
          </span>
          <ProgBar pct={projected} from={projected > before ? before : undefined} className="h-2 min-w-0 flex-1" />
        </div>
        {noRooms ? (
          <div className="flex flex-col gap-3" data-daily-norooms>
            <div>
              <div className="text-[1rem] font-semibold text-ink">{past ? `What got done ${dayShort(day)}?` : 'What got done today?'}</div>
              <div className="mt-0.5 text-[0.84375rem] text-muted">No rooms on this project yet. Say it in a few words. Photos help.</div>
            </div>
            <TextArea value={notes[room] || ''} onChange={(e) => setNotes((p) => ({ ...p, [room]: e.target.value }))} placeholder="e.g. Prepped the master bath walls, set the shower pan" aria-label={past ? 'What got done that day' : 'What got done today'} />
            <div><Button size="sm" icon={<ImagePlus className="h-4 w-4" />} onClick={() => fileRef.current?.click()}>Photos</Button></div>
            {(media[room] || []).length > 0 && (
              <div className="grid grid-cols-6 gap-2 max-md:grid-cols-4 max-sm:grid-cols-3">
                {(media[room] || []).map((m) => <MediaTile key={m.id} m={m} onRemove={() => setMedia((p) => ({ ...p, [room]: (p[room] || []).filter((x) => x.id !== m.id) }))} />)}
              </div>
            )}
          </div>
        ) : (
          <section data-daily-rooms>
            <div className={PAPER}>
              {groups.map((g) => (
                <section key={g.floor} data-floor={g.floor} className="[&+&]:border-t [&+&]:border-line">
                  {floors && <FloorBand floor={g.floor} rooms={g.rooms.length} />}
                  {g.rooms.map((rm, k) => {
                    const finished = linesOf(rm).every((x) => baseOf(rm.name, x) >= 100)
                    const aft = after.find((x) => x.name === rm.name) || rm
                    const p0 = roomPct(rm)
                    const p1 = roomPct(aft)
                    const pics = media[rm.name] || []
                    return (
                      <div key={rm.name} className={cn(k > 0 && 'border-t border-line')} data-daily-room={rm.name} {...(finished ? { 'data-daily-room-done': '' } : {})}>
                        {/* the room's band: its name — how far it is (with today's marks) — a photo for it */}
                        <div className={cn(ROOM_BAND, 'min-h-11 gap-3 px-4 py-1.5 max-sm:px-3')} style={{ background: ROOM_GRAY }}>
                          <b className={cn(ROOM_NAME, 'min-w-0 flex-1 break-words')}>{rm.name}</b>
                          <span className={cn(D_STATUS, 'max-md:w-auto')}>
                            <ProgBar pct={p1} from={p1 > p0 ? p0 : undefined} className="w-14 max-sm:w-10" />
                            <span className={cn(PROG_WORD, 'w-[2.75rem]', p1 > p0 && 'font-semibold text-ink', !p1 && 'font-normal text-muted')}>{p1 >= 100 ? 'Done' : `${p1}%`}</span>
                          </span>
                          <span className={cn(D_TAPS, 'max-md:w-auto')}>
                            <button type="button" onClick={() => pickPhotos(rm.name)} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-pure px-3 text-[0.8125rem] font-semibold text-ink-2 transition hover:border-[#cfc8bc] hover:bg-wash [&_svg]:text-muted" data-daily-photos={rm.name}><Camera className="h-4 w-4" /><span className="max-sm:hidden">Photo</span>{pics.length ? <span className="tnum"> · {pics.length}</span> : null}</button>
                          </span>
                        </div>
                        {/* a finished room is its band — its walls and floors only while there's something left */}
                        {!finished && linesOf(rm).map((sf) => <DailyLine key={sf.name} jobId={jobId} room={rm.name} sf={sf} base={baseOf(rm.name, sf)} t={targets[keyOf(rm.name, sf.name)]} onSet={(v) => setFor(rm.name, sf, v)} />)}
                        {pics.length > 0 && (
                          <div className="grid grid-cols-6 gap-2 border-t border-line-2 px-4 py-2.5 max-md:grid-cols-4 max-sm:grid-cols-3 max-sm:px-3" data-daily-room-photos={rm.name}>
                            {pics.map((m) => <MediaTile key={m.id} m={m} onRemove={() => setMedia((p) => ({ ...p, [rm.name]: (p[rm.name] || []).filter((x) => x.id !== m.id) }))} />)}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </section>
              ))}
              {!groups.length && <div className="px-4 py-3 text-[0.875rem] text-muted">No walls or floors on this project yet.</div>}
            </div>
          </section>
        )}
        <section>
          <div className="mb-2 text-[0.9375rem] font-semibold text-ink">Anything to flag?</div>
          <div className="flex flex-wrap gap-1.5" data-daily-flags>
            {flag(blocked, setBlocked, 'Something blocks tomorrow', 'data-flag-blocked')}
            {flag(shortage, setShortage, 'Short on material', 'data-flag-short')}
            {flag(change, setChange, 'Client asked for a change', 'data-flag-change')}
          </div>
          {change && <div className="mt-2 text-[0.8125rem] text-warn-700">The change opens right after you send.</div>}
          <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="A note for the office (optional)" className="mt-3" aria-label="A note for the office" />
        </section>
        {s.role !== 'crew' && (
          <button type="button" role="switch" aria-checked={gc} onClick={() => setGc((v) => !v)} className="flex items-center gap-3 text-left" data-daily-gc>
            <span className={cn('inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition', gc ? 'bg-brand-600' : 'bg-[#D5DBE4]')}><span className={cn('h-5 w-5 rounded-full bg-white shadow transition', gc && 'translate-x-5')} /></span>
            <span className="min-w-0 text-[0.875rem] text-ink-2">Also send {job.client} a progress report: {past ? `${md(day)}’s` : 'today’s'} progress and photos</span>
          </button>
        )}
      </div>
    </Modal>
  )
}

/* ================= a change asked on site ================= */
const HEIGHTS = ['To the ceiling', '84″', '6 ft', '48″', '4 ft', '3 ft']
const LAYOUTS = ['Herringbone', 'Vertical stack', 'Offset 1/2', 'Offset 1/3', 'Straight lay', 'Chevron']
function feet(h?: string): number | null {
  if (!h) return null
  if (/ceiling|full height/i.test(h)) return 8
  const ft = h.match(/(\d+(?:\.\d+)?)\s*ft/)
  if (ft) return Number(ft[1])
  const inch = h.match(/(\d+)\s*″/)
  if (inch) return Math.round((Number(inch[1]) / 12) * 10) / 10
  return null
}
const isWall = (n: string) => /wall|backsplash|splash|wainscot|niche|tub|shower w/i.test(n)
type CType = 'Height' | 'Tile' | 'Layout' | 'Add area' | 'Leave it out'

/** a change from what was planned — where, what they want now, who asked — and everything it starts: the change order
 *  (priced, OK'd, billed), the installer's PO, the tile, the crew holding that surface. One form for the change asked on
 *  site (its own window) and the change decided at the design meeting (right in the step, when the scope is confirmed). */
function useSiteChange({ jobId, room: r0, surface: s0, by: by0 = 'Homeowner', meeting, compact, onDone }: { jobId: string; room?: string; surface?: string; by?: string; meeting?: boolean; compact?: boolean; onDone?: () => void }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const rooms = s.rooms[jobId] || []
  const [room, setRoom] = React.useState(r0 || rooms[0]?.name || '')
  const rm = rooms.find((x) => x.name === room)
  const firstSf = rm?.surfaces.find((x) => x.name === s0)?.name || rm?.surfaces.find((x) => x.state !== 'done')?.name || rm?.surfaces[0]?.name || ''
  const [surface, setSurface] = React.useState(firstSf)
  React.useEffect(() => {
    if (!rm?.surfaces.some((x) => x.name === surface)) setSurface(rm?.surfaces.find((x) => x.state !== 'done')?.name || rm?.surfaces[0]?.name || '')
  }, [room])
  const sf = rm?.surfaces.find((x) => x.name === surface)
  const [type, setType] = React.useState<CType>(sf && isWall(sf.name) ? 'Height' : 'Layout')
  React.useEffect(() => {
    if (sf && type === 'Height' && !isWall(sf.name)) setType('Layout')
  }, [surface])
  const [to, setTo] = React.useState('')
  const [area, setArea] = React.useState('')
  const [areaSF, setAreaSF] = React.useState(30)
  const [by, setBy] = React.useState(by0)
  const [note, setNote] = React.useState('')
  const [tileTo, setTileTo] = React.useState('')
  const [doIPO, setDoIPO] = React.useState(true)
  const [doTile, setDoTile] = React.useState(true)
  React.useEffect(() => setTo(''), [type, surface])
  const tilesUsed = Array.from(new Set(rooms.flatMap((x) => x.surfaces.map((y) => y.tile)))).filter((t) => tileOf(jobId, t))
  const ipo = s.ipos.find((p) => p.jobId === jobId)
  const crew = ipo?.crew || job?.crew
  const co = nextCO(s, jobId)
  const tile = tileOf(jobId, sf?.tile)
  const area0 = sf?.sf || 40

  /* what it means in square feet */
  let from = ''
  let toLabel = ''
  let sfDelta = 0
  let tileSF = 0
  let tileTag = sf?.tile || ''
  let ipoQty = ''
  let ipoAmount = 0
  if (type === 'Height') {
    from = sf?.height || 'As planned'
    toLabel = to
    const a = feet(sf?.height) ?? 8
    const b = feet(to)
    if (b !== null && a) {
      const length = area0 / a
      sfDelta = Math.round(length * (b - a))
    }
    tileSF = Math.max(0, sfDelta)
    ipoQty = `${sfDelta >= 0 ? '+' : '−'}${Math.abs(sfDelta)} SF ${tile?.tag || ''} install`
    ipoAmount = Math.round((sfDelta * 18) / 10) * 10
  } else if (type === 'Tile') {
    from = tile ? `${tile.tag} ${tile.name}` : sf?.tile || ''
    const nt = tileOf(jobId, tileTo)
    toLabel = nt ? `${nt.tag} ${nt.name}` : ''
    tileTag = tileTo || tileTag
    tileSF = area0
    ipoQty = nt && nt.size !== tile?.size ? `Same ${area0} SF · ${nt.size} instead of ${tile?.size}` : `Same ${area0} SF · new tile`
    ipoAmount = nt && /hex|mosaic/i.test(nt.name) ? Math.round(area0 * 6) : 0
  } else if (type === 'Layout') {
    from = sf?.layout || 'As planned'
    toLabel = to
    tileSF = to ? Math.round(area0 * (/herringbone|chevron/i.test(to) ? 0.12 : 0.05)) : 0
    ipoQty = to ? `${area0} SF · ${to.toLowerCase()} layout` : ''
    ipoAmount = to ? Math.round((area0 * (/herringbone|chevron/i.test(to) ? 4 : 1)) / 10) * 10 : 0
  } else if (type === 'Add area') {
    from = 'Not in the scope'
    toLabel = area.trim() ? `${area.trim()} · ${areaSF} SF` : ''
    sfDelta = areaSF
    tileSF = areaSF
    ipoQty = `+${areaSF} SF install`
    ipoAmount = Math.round((areaSF * 18) / 10) * 10
  } else {
    from = 'In the scope'
    toLabel = 'Leave it out'
    const left = Math.round((area0 * (100 - (sf ? surfacePct(sf) : 0))) / 100)
    sfDelta = -left
    ipoQty = `−${left} SF install`
    ipoAmount = -Math.round((left * 18) / 10) * 10
  }
  const ipoOn = doIPO && !!crew && ipoAmount !== 0
  const tileOn = doTile && tileSF > 0
  const waste = s.checks.find((c) => c.jobId === jobId && c.tag === tileTag)?.wastePct ?? 12
  const tileNeed = Math.ceil(tileSF * (1 + waste / 100))
  const supplier = tileOf(jobId, tileTag)?.suppliedBy === 'GC' || s.checks.find((c) => c.jobId === jobId && c.tag === tileTag)?.suppliedBy === 'GC' ? 'GC' : 'us'
  const ready = !!sf && !!toLabel && toLabel !== from
  const count = 2 + (ipoOn ? 1 : 0) + (tileOn ? 1 : 0)
  const start = () => {
    const label = type === 'Add area' ? 'Extra area' : type === 'Leave it out' ? 'Scope' : type
    siteChange({ jobId, room, surface, label, from, to: toLabel, by, note: note.trim() || undefined, sfDelta, tileTag, tileSF: tileOn ? tileSF : 0, ipoQty, ipoAmount, doIPO: ipoOn, doTile: tileOn, meeting })
    onDone?.()
  }
  /* short and simple, one column: where, what changes, who asked — then, in a few plain lines, what starting it does
     (the installer's PO and the tile can be left out with their tick) */
  const tickBox = (on: boolean) => <span className={cn('inline-flex h-[1.125rem] w-[1.125rem] shrink-0 items-center justify-center rounded-[0.3125rem] border-2', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#c9c2b7] bg-white')}>{on && <Check className="h-3 w-3" strokeWidth={3} />}</span>
  const body = !job ? null : (
    <div className="flex flex-col gap-5" data-change-form>
      <ChangeRow label="Where">
        <div className="grid grid-cols-2 gap-2 max-sm:grid-cols-1">
          <SearchSelect label="Room" value={room} onChange={setRoom} options={rooms.map((x) => ({ key: x.name, label: x.name }))} placeholder="Which room" width={300} />
          {rm && <SearchSelect label="Wall or floor" value={surface} onChange={setSurface} options={rm.surfaces.map((x) => ({ key: x.name, label: x.name, hint: tileOf(jobId, x.tile) ? tileLine(tileOf(jobId, x.tile)) : undefined }))} placeholder="Which wall or floor" width={320} search={false} />}
        </div>
        {sf && <div className="mt-1.5 text-[0.8125rem] text-muted" data-change-planned>Planned: {[tile ? `${tile.tag} ${tile.name} ${tile.size}` : '', sf.layout, sf.height, sf.sf ? `${sf.sf} SF` : '', `${surfacePct(sf)}% installed`].filter(Boolean).join(' · ')}{sf.pending ? ` · ${sf.pending.co} already pending` : ''}</div>}
      </ChangeRow>
      <ChangeRow label="What changes">
        <div className="flex flex-wrap gap-1.5">
          {(['Height', 'Tile', 'Layout', 'Add area', 'Leave it out'] as CType[]).map((x) => <Chip key={x} on={type === x} onClick={() => setType(x)} className="h-9 px-3 text-[0.84375rem]">{x === 'Height' ? 'Height' : x === 'Tile' ? 'Tile' : x === 'Layout' ? 'Layout' : x}</Chip>)}
        </div>
        <div className="mt-2.5">
          {type === 'Height' && (
            <div className="flex flex-wrap gap-1.5">
              {HEIGHTS.filter((h) => feet(h) !== feet(sf?.height)).map((h) => <Chip key={h} on={to === h} onClick={() => setTo(h)} className="h-9 px-3 text-[0.84375rem]">{h}</Chip>)}
            </div>
          )}
          {type === 'Tile' && (
            <SearchSelect label="The new tile" value={tileTo} onChange={setTileTo} placeholder="Pick the new tile" width={340} options={tilesOf(jobId).filter((t) => t.tag !== sf?.tile).map((t) => ({ key: t.tag, label: `${t.tag} ${t.name}`, hint: tilesUsed.includes(t.tag) ? t.size : `${t.size} · new`, lead: <TileImg tile={t} size={20} radius={5} /> }))} />
          )}
          {type === 'Layout' && (
            <div className="flex flex-wrap gap-1.5">
              {LAYOUTS.filter((l) => !sf?.layout?.toLowerCase().startsWith(l.toLowerCase())).map((l) => <Chip key={l} on={to === l} onClick={() => setTo(l)} className="h-9 px-3 text-[0.84375rem]">{l}</Chip>)}
            </div>
          )}
          {type === 'Add area' && (
            <div className="flex flex-wrap items-center gap-3">
              <TextInput value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. A border, tub deck, bench, window sill" className="max-w-[20rem] max-sm:max-w-none" />
              <NumStepper value={areaSF} onChange={setAreaSF} min={1} max={500} suffix="SF" />
            </div>
          )}
          {type === 'Leave it out' && <div className="text-[0.84375rem] text-ink-2">The {sf?.name.toLowerCase()} comes out of the scope. What’s already installed stays billed.</div>}
        </div>
      </ChangeRow>
      <ChangeRow label="Who asked">
        <div className="flex flex-wrap items-center gap-1.5">
          {['Homeowner', 'GC', 'Designer'].map((x) => <Chip key={x} on={by === x} onClick={() => setBy(x)} className="h-9 px-3 text-[0.84375rem]">{x}</Chip>)}
        </div>
        <TextInput mic value={note} onChange={(e) => setNote(e.target.value)} placeholder="A note · what was actually said (optional)" className="mt-2" />
      </ChangeRow>
      {/* what starting it does — plain lines, not boxes */}
      <div className="rounded-xl bg-wash/70 px-4 py-3 text-[0.84375rem] leading-snug text-ink-2" data-change-effects>
        <div className="mb-1.5 font-semibold text-ink">Starting {co}:</div>
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          <li className="flex gap-2"><span className="mt-[0.4375rem] h-1.5 w-1.5 shrink-0 rounded-full bg-faint" />{ready ? `${from} → ${toLabel}. ` : ''}The estimator prices it, the {meeting ? 'client' : 'GC'} approves it, then it’s billed.</li>
          {!!crew && ipoAmount !== 0 && (
            <li><button type="button" role="checkbox" aria-checked={ipoOn} onClick={() => setDoIPO((v) => !v)} className="flex w-full gap-2 text-left" data-change-ipo>{tickBox(ipoOn)}<span>{s.role === 'crew' ? `Your PO gets a change line: ${ipoQty}, once it’s approved.` : `${PEOPLE[crew].name}’s PO gets a change line: ${ipoQty} (${ipoAmount > 0 ? '+' : '−'}${fmtMoney(Math.abs(ipoAmount))}), sent when approved.`}</span></button></li>
          )}
          {tileSF > 0 && (
            <li><button type="button" role="checkbox" aria-checked={tileOn} onClick={() => setDoTile((v) => !v)} className="flex w-full gap-2 text-left" data-change-tile>{tickBox(tileOn)}<span>Tile: about {tileNeed} SF of {tileTag} {tileOf(jobId, tileTag)?.name || ''}, with {waste}% for cuts. {supplier === 'GC' ? 'The GC is asked to order it once approved.' : 'We order it once approved.'}</span></button></li>
          )}
          <li className="flex gap-2"><span className="mt-[0.4375rem] h-1.5 w-1.5 shrink-0 rounded-full bg-faint" />{sf ? `${meeting ? 'The' : personOf(crew) ? `${personOf(crew)!.name}’s` : 'The crew’s'} ${meeting ? `${room.toLowerCase()} ${sf.name.toLowerCase()} waits` : `phone shows “do not start” on the ${room.toLowerCase()} ${sf.name.toLowerCase()}`} until it’s approved. Everything else keeps going.` : 'Only that wall or floor waits.'}</li>
        </ul>
      </div>
    </div>
  )
  return { body, ready, start, co, count, job }
}

/** one line of the change: its name on the left, what to pick on the right */
function ChangeRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_minmax(0,1fr)] items-start gap-x-4 max-sm:grid-cols-1 max-sm:gap-y-1.5">
      <span className="flex min-h-9 items-center text-[0.84375rem] font-semibold text-ink-2">{label}</span>
      <div className="min-w-0">{children}</div>
    </div>
  )
}
export function SiteChangeModal({ jobId, room, surface, level }: { jobId: string; room?: string; surface?: string; level: number }) {
  const s = useStore()
  const f = useSiteChange({ jobId, room, surface, onDone: () => s.close() })
  if (!f.job) return null
  const header = (
    <div className="border-b border-line-2 px-7 pb-5 pt-6 pr-20 max-sm:px-4 max-sm:pb-4 max-sm:pr-14 max-sm:pt-4">
      <div className="flex flex-wrap items-center gap-2 text-[0.84375rem] text-muted">
        <span className="font-semibold text-ink-2">{f.job.name}</span>
        <span>·</span>
        <span>Asked on site · {f.co}</span>
      </div>
      <h2 className={cn(WIN_TITLE, 'mt-1')}>The client wants something different</h2>
    </div>
  )
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      header={header}
      title="Change on site"
      footer={
        <>
          <span className="text-[0.84375rem] text-muted">{f.ready ? '' : 'Pick what changes.'}</span>
          <div className="ml-auto" aria-hidden />
          <Button variant="primary" disabled={!f.ready} icon={<ArrowLeftRight className="h-[1.125rem] w-[1.125rem]" />} onClick={f.start}>Start {f.co}</Button>
        </>
      }
    >
      {f.body}
    </Modal>
  )
}

/** the same change, right in place (confirming the scope after the design meeting) — its buttons under it */
export function SiteChangeForm({ jobId, by, meeting, onDone, onCancel }: { jobId: string; by?: string; meeting?: boolean; onDone: () => void; onCancel: () => void }) {
  const f = useSiteChange({ jobId, by, meeting, compact: true, onDone })
  if (!f.job) return null
  return (
    <section className="rounded-xl border border-line bg-white p-4 max-sm:p-3" data-change-inline>
      {f.body}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line-2 pt-3">
        <span className="mr-auto text-[0.8125rem] text-muted">{f.ready ? '' : 'Pick what changes.'}</span>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" disabled={!f.ready} icon={<ArrowLeftRight className="h-[1.125rem] w-[1.125rem]" />} onClick={f.start}>Start {f.co}</Button>
      </div>
    </section>
  )
}
function Effect({ on, disabled, onToggle, icon, title, sub }: { on: boolean; disabled?: boolean; onToggle?: () => void; icon: React.ReactNode; title: string; sub: string }) {
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border bg-white p-3', on ? 'border-line' : 'border-dashed border-line opacity-70')}>
      <span className={cn('mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', on ? 'bg-brand-50 text-brand-600' : 'bg-wash-2 text-faint')}>{icon}</span>
      <div className="min-w-0 flex-1">
        <div className="text-[0.875rem] font-semibold text-ink">{title}</div>
        <div className="text-[0.78125rem] leading-snug text-muted">{sub}</div>
      </div>
      {onToggle && !disabled ? (
        <button onClick={onToggle} role="switch" aria-checked={on} aria-label={title} className={cn('mt-1 inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition', on ? 'bg-brand-600' : 'bg-[#D5DBE4]')}>
          <span className={cn('h-4 w-4 rounded-full bg-white shadow transition', on && 'translate-x-4')} />
        </button>
      ) : (
        on && <Check className="mt-1.5 h-4 w-4 shrink-0 text-brand-600" strokeWidth={2.6} />
      )}
    </div>
  )
}

/* ================= pricing and approving a change ================= */
export function ChangeApproveModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const m = s.money.find((x) => x.id === id)
  const [amt, setAmt] = React.useState(() => String(m?.amount || m?.meta?.estimate || ''))
  const [by, setBy] = React.useState('GC project manager')
  const [how, setHow] = React.useState('Email')
  if (!m || !m.meta) return null
  const x = m.meta
  const job = s.jobs[m.jobId]
  const co = m.title.split(' · ')[0]
  const approved = m.step >= 0
  const at = approved ? 3 : x.sent ? 2 : 1
  const ipo = s.ipos.find((p) => p.jobId === m.jobId)
  const header = (
    <div className="border-b border-line-2 px-7 pb-5 pt-6 pr-20 max-sm:px-4 max-sm:pb-4 max-sm:pr-14 max-sm:pt-4">
      <div className="flex flex-wrap items-center gap-2 text-[0.84375rem] text-muted">
        <button onClick={() => s.open({ t: 'job', id: m.jobId })} className="font-semibold text-ink-2 hover:text-brand-700">{job?.name}</button>
        <span>·</span>
        <Pill tone="vio" size="sm">Change order</Pill>
      </div>
      <h2 className={cn(WIN_TITLE, 'mt-1')}>{co} · {x.room} {x.surface.toLowerCase()}</h2>
      <div className="mt-4"><MiniSteps steps={['Asked on site', 'Pricing', 'With the GC', 'Approved']} at={at} tone={approved ? 'ok' : 'info'} /></div>
    </div>
  )
  return (
    <Modal level={level} size="lg" onClose={s.close} header={header} title={co}>
      <div className="grid grid-cols-[1fr_19.375rem] gap-8 max-md:grid-cols-1 max-md:gap-6">
        <div className="min-w-0">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-wash px-4 py-3">
              <div className="text-[0.78125rem] font-semibold text-muted">Planned</div>
              <div className="mt-0.5 text-[0.9375rem] font-semibold text-ink">{x.from}</div>
            </div>
            <div className="rounded-xl bg-brand-50 px-4 py-3">
              <div className="text-[0.78125rem] font-semibold text-brand-700">Asked by the {x.by.toLowerCase()}</div>
              <div className="mt-0.5 text-[0.9375rem] font-semibold text-ink">{x.to}</div>
            </div>
          </div>
          <div className="mt-6 text-[0.84375rem] font-semibold text-muted">{approved ? 'What the approval changed' : 'When it’s approved'}</div>
          <div className="mt-2.5 flex flex-col divide-y divide-line-2 rounded-2xl border border-line">
            {[
              { i: <Receipt className="h-4 w-4" />, t: 'Billing', d: `${co} becomes billable · ${fmtMoney(m.amount || x.estimate || 0)}` },
              { i: <HardHat className="h-4 w-4" />, t: 'Crew', d: `The do-not-start lifts; the crew’s instruction becomes “${x.to}”` },
              ...(x.doIPO && ipo ? [{ i: <FileText className="h-4 w-4" />, t: 'Installer PO', d: `${ipo.id} change sent to ${PEOPLE[ipo.crew].name}: ${x.ipoQty}` }] : []),
              ...(x.doTile && x.tileSF > 0 ? [{ i: <Package className="h-4 w-4" />, t: 'Tile', d: `About ${x.tileSF} SF more ${x.tileTag} plus waste · ${tileOf(m.jobId, x.tileTag)?.suppliedBy === 'GC' ? 'the GC is asked to order it' : 'we order it'}` }] : []),
            ].map((r) => (
              <div key={r.t} className="flex items-start gap-3 px-4 py-3">
                <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">{r.i}</span>
                <div className="min-w-0">
                  <div className="text-[0.875rem] font-semibold text-ink">{r.t}</div>
                  <div className="text-[0.8125rem] text-muted">{r.d}</div>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-6 text-[0.84375rem] font-semibold text-muted">Log</div>
          <div className="mt-2 flex flex-col">
            {[...m.log].reverse().map((l, k) => (
              <div key={k} className="flex gap-3 border-b border-line-2 py-2.5 last:border-0">
                <Avatar who={l.who} size={24} />
                <div>
                  <div className="text-[0.875rem] text-ink">{l.text}</div>
                  <div className="text-[0.78125rem] text-muted">{PEOPLE[l.who].name} · {l.date}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-3 self-start rounded-2xl border border-line bg-wash/60 p-4 max-md:order-first max-md:self-stretch">
          <div className="text-[0.84375rem] font-semibold text-muted">Next step</div>
          {approved ? (
            <div className="flex items-center gap-2 text-[0.90625rem] font-semibold text-ok-600"><CheckCircle2 className="h-5 w-5" />Approved · billable</div>
          ) : !x.sent ? (
            <>
              <Field label="Price for the GC" hint={`Estimate: ${fmtMoney(x.estimate || 0)}. Labor, tile handling and setting materials`}>
                <TextInput value={amt} onChange={(e) => setAmt(e.target.value)} placeholder="$0" />
              </Field>
              <Button full variant="primary" icon={<Send className="h-[1.125rem] w-[1.125rem]" />} disabled={!Number(amt.replace(/[^0-9]/g, ''))} onClick={() => sendCO(id, Number(amt.replace(/[^0-9]/g, '')))}>Send {co} to the GC</Button>
            </>
          ) : (
            <>
              <div className="text-[0.875rem] text-ink-2">Waiting on the GC · {fmtMoney(m.amount || 0)}</div>
              <Field label="Approved by">
                <div className="flex flex-wrap gap-2">
                  {['GC project manager', 'Owner’s rep', 'Homeowner'].map((v) => <Chip key={v} on={by === v} onClick={() => setBy(v)} className="h-9 px-3 text-[0.8125rem]">{v}</Chip>)}
                </div>
              </Field>
              <Field label="How">
                <div className="flex flex-wrap gap-2">
                  {['Email', 'Signed CO', 'Verbal'].map((v) => <Chip key={v} on={how === v} onClick={() => setHow(v)} className="h-9 px-3 text-[0.8125rem]">{v}</Chip>)}
                </div>
              </Field>
              <Button full variant="primary" icon={<Check className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.6} />} onClick={() => approveChange(id, { by, how })}>Record approval</Button>
              {how === 'Verbal' && <div className="text-[0.78125rem] text-warn-700">A follow-up to get it in writing is created too.</div>}
            </>
          )}
        </div>
      </div>
    </Modal>
  )
}

/* ================= designer meeting ================= */
export function MeetingModal({ taskId, jobId: jid, kind, level }: { taskId?: string; jobId?: string; kind?: 'walk'; level: number }) {
  const s = useStore()
  const t = taskId ? s.tasks.find((x) => x.id === taskId) : undefined
  const jobId = t?.jobId || jid || ''
  const job = s.jobs[jobId]
  const walk = kind === 'walk'
  const crew = (job?.crew || s.bookings.find((b) => b.jobId === jobId)?.crew) as PersonKey | undefined
  const crewName = personOf(crew)?.name || 'The crew'
  const withOptions = walk ? [crewName, 'Site super', 'GC'] : ['Designer', 'Homeowner', 'GC']
  const [when, setWhen] = React.useState(walk ? 'Wed' : 'Thu')
  const [time, setTime] = React.useState(walk ? '8 AM' : '10 AM')
  const [where, setWhere] = React.useState('On site')
  const [withWho, setWith] = React.useState(withOptions[0])
  if (!job || (!walk && !t)) return null
  const save = () => (walk ? setWalk(jobId, { when, time, where, with: withWho }) : logMeeting(taskId!, { when, time, where, with: withWho }))
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title={walk ? `Walkthrough · ${job.name}` : `Meeting · ${job.name}`}
      sub={walk ? `Walk the rooms with ${crewName} before the start. Heights, layouts, and what not to start.` : t?.where ? `${t.where}. The answers get saved to the surfaces, not to a comment` : undefined}
      footer={
        <>
          <span className="text-[0.84375rem] text-muted">It leaves your list and comes back on the day.</span>
          <div className="ml-auto" aria-hidden />
          <Button variant="primary" icon={<CalendarClock className="h-[1.125rem] w-[1.125rem]" />} onClick={save}>{walk ? 'Set the walkthrough' : 'Set the meeting'}</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="With">
          <SearchSelect label="With" value={withWho} onChange={setWith} options={withOptions.map((v) => ({ key: v, label: v }))} search={false} width={300} />
        </Field>
        <Field label="When">
          <div className="grid grid-cols-2 gap-2">
            <SearchSelect label="Day" value={when} onChange={setWhen} options={MEET_DAYS().map((v) => ({ key: v.key, label: v.label }))} search={false} width={260} />
            <SearchSelect label="Time" value={time} onChange={setTime} options={MEET_TIMES.map((v) => ({ key: v, label: v }))} search={false} width={200} />
          </div>
        </Field>
        <Field label="Where">
          <SearchSelect label="Where" value={where} onChange={setWhere} options={['On site', 'Showroom', 'Our office', 'Video call'].map((v) => ({ key: v, label: v }))} search={false} width={260} />
        </Field>
      </div>
    </Modal>
  )
}
/* the next two weeks of work days, as people say them — "Tomorrow", "Wed", "Oct 21" — and the times, every half hour */
const MEET_DAYS = () => { const out: { key: string; label: string }[] = []; let d = addDays(TODAY, 1); while (out.length < 10) { if (dow(d) !== 0 && dow(d) !== 6) out.push({ key: labelFromIso(d), label: ['Today', 'Tomorrow'].includes(labelFromIso(d)) ? `${labelFromIso(d)} · ${dayShort(d)}` : dayShort(d) }); d = addDays(d, 1) } return out }
const MEET_TIMES = Array.from({ length: 23 }, (_, i) => 6 * 60 + i * 30).map((m) => `${((Math.floor(m / 60) + 11) % 12) + 1}${m % 60 ? ':30' : ''} ${m >= 720 ? 'PM' : 'AM'}`)

/* ================= wall heights measured on site ================= */
const HEIGHT_OPTS = ['To the ceiling', '84″', '48″', '18″ to the cabinets', '3 ft']
export function HeightsModal({ jobId, taskId, level }: { jobId: string; taskId?: string; level: number }) {
  const s = useStore()
  const job = s.jobs[jobId]
  const walls = (s.rooms[jobId] || []).flatMap((r) => r.surfaces.filter((x) => isWall(x.name)).map((x) => ({ room: r.name, sf: x })))
  /* nothing is guessed — each height is what was measured on site */
  const [h, setH] = React.useState<Record<string, string>>({})
  if (!job) return null
  const filled = walls.filter((w) => h[w.room + '::' + w.sf.name])
  return (
    <Modal
      level={level}
      size="lg"
      onClose={s.close}
      title={`Wall heights · ${job.name}`}
      sub="Measured on site. Each height is saved to its wall, and the walls are released to the crew."
      footer={
        <>
          <span className="text-[0.84375rem] text-muted">{filled.length} of {walls.length} walls</span>
          <div className="ml-auto" aria-hidden />
          <Button variant="primary" disabled={!filled.length} icon={<Ruler className="h-[1.125rem] w-[1.125rem]" />} onClick={() => recordHeights(jobId, taskId, filled.map((w) => ({ room: w.room, surface: w.sf.name, height: h[w.room + '::' + w.sf.name] })))}>Save heights</Button>
        </>
      }
    >
      <div className="flex flex-col divide-y divide-line-2 rounded-2xl border border-line">
        {walls.map((w) => {
          const k = w.room + '::' + w.sf.name
          return (
            <div key={k} className="flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3.5">
              <TileImg tile={tileOf(jobId, w.sf.tile)} size={36} />
              <div className="min-w-0 flex-1 basis-[11.25rem]">
                <div className="text-[0.90625rem] font-semibold text-ink">{w.room} · {w.sf.name}</div>
                <div className="text-[0.78125rem] text-muted">{w.sf.height ? `Now: ${w.sf.height}` : w.sf.reason || 'Height not set'}</div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {HEIGHT_OPTS.map((o) => <Chip key={o} on={h[k] === o} onClick={() => setH((p) => ({ ...p, [k]: o }))} className="h-8 px-2.5 text-[0.8125rem]">{o}</Chip>)}
              </div>
            </div>
          )
        })}
        {!walls.length && <div className="px-4 py-6 text-[0.875rem] text-muted">No walls on this project.</div>}
      </div>
    </Modal>
  )
}

/* ================= the installer PO on the project's money tab ================= */
export function InstallerPOCard({ job }: { job: Job }) {
  const s = useStore()
  const ipo = s.ipos.find((p) => p.jobId === job.id)
  if (!ipo)
    return (
      <Card>
        <CardHeader title="Installer PO" sub="What we pay the crew for this project." />
        <div className="px-6 pb-6 max-sm:px-4">
          <div className="rounded-2xl border border-dashed border-line px-4 py-6 text-center text-[0.875rem] text-muted">No crew yet. The installer PO goes out when a crew is booked.</div>
        </div>
      </Card>
    )
  const base = ipo.lines.reduce((n, l) => n + l.amount, 0)
  const extra = ipo.changes.filter((c) => c.status !== 'pending').reduce((n, c) => n + c.amount, 0)
  const ST = { pending: { l: 'Waiting on approval', tone: 'warn' as const }, sent: { l: `Sent to ${PEOPLE[ipo.crew].name}`, tone: 'info' as const }, accepted: { l: 'Accepted', tone: 'ok' as const } }
  return (
    <Card className="overflow-hidden">
      <CardHeader
        title={`Installer PO · ${ipo.id}`}
        sub={`What we pay ${PEOPLE[ipo.crew].name} for this project. Every change is its own line.`}
        action={<Pill tone="ok" size="md"><HardHat className="h-3.5 w-3.5" />{ipo.status} {ipo.date}</Pill>}
      />
      <div className="border-t border-line-2">
        {ipo.lines.map((l) => (
          <div key={l.item} className="grid grid-cols-[minmax(0,1fr)_auto_5.625rem] items-center gap-4 border-b border-line-2 px-6 py-3 text-[0.875rem] max-sm:px-4">
            <span className="min-w-0 truncate font-medium text-ink">{l.item}</span>
            <span className="text-[0.8125rem] text-muted">{l.qty}</span>
            <span className="text-right font-semibold tnum text-ink">{fmtMoney(l.amount)}</span>
          </div>
        ))}
        {ipo.changes.map((c) => (
          <div key={c.co} className="grid grid-cols-[minmax(0,1fr)_auto_5.625rem] items-center gap-4 border-b border-line-2 bg-vio-50/40 px-6 py-3 text-[0.875rem] max-sm:grid-cols-[minmax(0,1fr)_5.625rem] max-sm:px-4">
            <span className="min-w-0">
              <span className="block truncate font-medium text-ink">{c.co} · {c.text}</span>
              <span className="block text-[0.78125rem] text-muted">{c.qty}</span>
            </span>
            <span className="max-sm:order-last max-sm:col-span-2"><Pill tone={ST[c.status].tone} size="sm">{ST[c.status].l}</Pill></span>
            <span className={cn('text-right font-semibold tnum', c.status === 'pending' ? 'text-muted' : 'text-ink')}>{c.amount >= 0 ? '+' : '−'}{fmtMoney(Math.abs(c.amount))}</span>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3 px-6 py-3.5 text-[0.875rem] max-sm:px-4">
          <span className="text-muted">Total with approved changes{smp(' · sample amounts')}</span>
          <span className="text-[1rem] font-bold tnum text-ink">{fmtMoney(base + extra)}</span>
        </div>
      </div>
    </Card>
  )
}

/* open a room on a project — reuses the open project window when there is one */
export function openRoom(jobId: string, room: string, view: 'surfaces' | 'log' | 'photos' = 'surfaces', surface?: string) {
  const s = useStore.getState()
  const top = s.modals[s.modals.length - 1]
  const m = { t: 'room', jobId, room, view, surface }
  if (top?.t === 'room' && top.jobId === jobId) s.swap(m)
  else s.open(m)
}

/* tiny helper used by rooms and the overview */
export function openChangeFor(jobId: string, co: string) {
  const s = useStore.getState()
  if (co === 'CO-004' && jobId === '119') return s.open({ t: 'co004' })
  const m = s.money.find((x) => x.jobId === jobId && x.kind === 'change' && x.title.startsWith(co))
  if (m) s.open({ t: 'coapprove', id: m.id })
}

