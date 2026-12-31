/* (Dec 26, Jacob: "when I send a video, I can't see it in Tile OS") the photos, videos, voice notes and papers of a
 * WhatsApp message in its chat: seen, played and opened right there, the same way as in the app's own messages. Under
 * them, the project they're saved in — or, when nobody can tell, which project it is: tap it, done. */
import * as React from 'react'
import { Check, ChevronDown, FileText, FolderInput, Images, Play, Plus, X } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { Menu, MenuItem } from '@/tileos/components/ui/overlay'
import type { Notice } from '@/tileos/data/work'
import type { FileRec } from '@/tileos/data/jobs'
import { fileUrl, openFile, showFile, sizeLabel } from '@/tileos/lib/files'
import { useFileSrc } from '@/tileos/lib/mediasrc'
import { dayHere, filesSaid, isPic, isVid, type WaFile } from '@/lib/wajob'
import { TODAY, addDays, dayShort } from '@/tileos/lib/today'
import { ProjectChip } from './formkit'
import { Voice } from './messages'
import { canFill, readKept, useReading } from './job/filmit'
import { choicesFor, getFiles, keepOut, missingOf, projectFiles, recOf, saveIn, savedIn, undecided, waFiles } from './wafiles'

type One = { n: Notice; f: WaFile; rec: FileRec }
const voiceKind = (t: string) => /^audio\//i.test(t)
/** a message that's only photos and videos, no words: several in a row are one block, like WhatsApp's album */
export const onlyPics = (n: Notice): boolean => !!n.wa && !n.wa.body && !n.wa.heard && !n.wa.made?.length && !n.wa.tell?.length && !n.wa.form && !n.wa.failed && n.wa.type !== 'sticker' && waFiles(n).length > 0 && !missingOf(n).length && waFiles(n).every((f) => isPic(f.type) || isVid(f.type))
/** it's shown for what it is: nothing to say besides ("A video") */
export const seen = (n: Notice): boolean => (n.wa?.media?.length || 0) > 0 && (waFiles(n).length > 0 || !!REAL.waMedia)

/** the chat in blocks: each message by itself, or photos and videos sent one after the other together (five minutes) */
export function blocksOf(s: Store, items: Notice[]): Notice[][] {
  const out: Notice[][] = []
  for (const n of items) {
    const last = out[out.length - 1], p = last?.[last.length - 1]
    if (p && onlyPics(p) && onlyPics(n) && !!p.wa!.echo === !!n.wa!.echo && savedIn(s, p) === savedIn(s, n) && undecided(s, p) === undecided(s, n)
      && Math.abs(Date.parse(n.wa!.at || '') - Date.parse(p.wa!.at || '')) < 5 * 60_000) last.push(n)
    else out.push([n])
  }
  return out
}

function Pic({ x, i, many, more, onClick }: { x: One; i: number; many: boolean; more: number; onClick: () => void }) {
  const src = useFileSrc(x.rec)
  const vid = isVid(x.f.type)
  const cls = cn('block object-cover', many ? 'aspect-square w-[7.5rem]' : 'max-h-[18rem] min-h-[8rem] w-[14rem]')
  return (
    <button type="button" onClick={onClick} aria-label={vid ? 'Play the video' : 'Open the photo'} className="relative overflow-hidden rounded-xl bg-black/5" data-wa-pic={x.rec.id} data-wa-pic-kind={vid ? 'video' : 'photo'}>
      {!src ? <span className={cls} /> : vid ? <video src={src.startsWith('data:') ? src : `${src}#t=0.1`} muted playsInline preload="metadata" className={cls} /> : <img src={src} alt="" className={cls} />}
      {vid && !more && <span className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white"><Play className="ml-0.5 h-5 w-5 fill-current" /></span></span>}
      {i === 3 && more > 0 && <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-[1.125rem] font-bold text-white">+{more}</span>}
    </button>
  )
}

/** what came with these messages, in the bubble */
export function WaFiles({ list, name, ours }: { list: Notice[]; name: string; ours: boolean }) {
  const s = useStore()
  const all: One[] = list.flatMap((n) => waFiles(n).map((f) => ({ n, f, rec: recOf(s, n, f) })))
  const sticker = list[0].wa?.type === 'sticker'
  const pics = all.filter((x) => isPic(x.f.type) || isVid(x.f.type))
  const voice = all.filter((x) => voiceKind(x.f.type))
  const docs = all.filter((x) => !pics.includes(x) && !voice.includes(x))
  const look = async (i: number) => {
    const job = savedIn(s, pics[i].n)
    const items = await Promise.all(pics.map(async (x) => ({
      id: x.rec.id, kind: isVid(x.f.type) ? ('video' as const) : ('photo' as const), url: (await fileUrl(x.rec).catch(() => undefined)) || x.rec.thumb,
      cap: x.n.wa!.body || (ours ? 'Sent on WhatsApp' : name), room: job ? s.jobs[job].name : undefined, day: x.rec.at, who: x.rec.by || undefined,
    })))
    s.open({ t: 'media', items, index: i })
  }
  return (
    <>
      {pics.length > 0 && (sticker ? <Sticker rec={pics[0].rec} /> : (
        <div className={cn('-mx-1.5 my-0.5 grid w-fit gap-1', pics.length > 1 ? 'grid-cols-2' : 'grid-cols-1')} data-wa-pics={pics.length}>
          {pics.slice(0, 4).map((x, i) => <Pic key={x.rec.id} x={x} i={i} many={pics.length > 1} more={i === 3 ? pics.length - 4 : 0} onClick={() => void look(i)} />)}
        </div>
      ))}
      {voice.map((x) => <div key={x.rec.id} data-wa-voice={x.rec.id}><Voice m={{ id: x.rec.id, audioPath: x.rec.path, text: '' } as any} mine={ours} /></div>)}
      {docs.map((x) => (
        <button key={x.rec.id} type="button" onClick={() => void (s.files.some((r) => r.id === x.rec.id) ? showFile(x.rec) : openFile(x.rec))} data-wa-doc={x.rec.id}
          className={cn('-mx-1.5 my-0.5 flex w-[15rem] max-w-[calc(100%+0.75rem)] items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition', ours ? 'bg-white/15 hover:bg-white/25' : 'bg-wash hover:bg-wash-2')}>
          <FileText className={cn('h-6 w-6 shrink-0', ours ? 'text-white' : 'text-brand-600')} />
          <span className="min-w-0 flex-1"><span className="block break-words text-[0.875rem] font-semibold leading-snug">{x.rec.name}</span>{!!x.f.size && <span className={cn('block text-[0.75rem]', ours ? 'text-white/75' : 'text-muted')}>{sizeLabel(x.f.size)}</span>}</span>
        </button>
      ))}
      {list.filter((n) => missingOf(n).length > 0).map((n) => <Coming key={n.id} n={n} ours={ours} />)}
    </>
  )
}
function Sticker({ rec }: { rec: FileRec }) {
  const src = useFileSrc(rec)
  return src ? <img src={src} alt="Sticker" className="my-1 block h-28 w-28 object-contain" /> : <span className="block h-28 w-28" />
}
/** not here yet: asked for right away — and when it can't be had, why */
function Coming({ n, ours }: { n: Notice; ours: boolean }) {
  const [why, setWhy] = React.useState<string>()
  const go = React.useCallback(async () => { setWhy(undefined); setWhy(await getFiles(n)) }, [n.id]) // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { void go() }, [go])
  if (!REAL.waMedia) return null
  return (
    <div className={cn('-mx-1.5 my-0.5 flex min-h-11 w-[16rem] max-w-[calc(100%+0.75rem)] items-center justify-between gap-3 rounded-xl px-3 py-2 text-[0.8125rem] leading-snug', ours ? 'bg-white/15' : 'bg-wash text-muted')} data-wa-coming={why ? 'no' : 'going'}>
      <span className="min-w-0">{why ? <><span className={cn('block font-semibold', !ours && 'text-ink-2')}>It didn’t come through</span>{why}</> : 'Getting it'}</span>
      {why && <button type="button" onClick={() => void go()} className={cn('shrink-0 font-semibold', ours ? 'text-white' : 'text-brand-700')} data-wa-again>Try again</button>}
    </div>
  )
}

/** under them: the project they're in; not known: which one it is (asked once for the photos and videos sent together) */
export function WaProject({ list, ask, ours, more }: { list: Notice[]; /** the ones this question is for (the last of them asks) */ ask?: Notice[]; ours: boolean; /** (Dec 31) what else was done with it, a line each */ more?: React.ReactNode[] }) {
  const s = useStore()
  const [moving, setMoving] = React.useState(false)
  const rest = more?.length ? <DidCard>{more}</DidCard> : null
  if (!list.some((n) => projectFiles(n).length)) return rest
  const at = savedIn(s, list[0])
  const job = at ? s.jobs[at] : undefined
  if (moving) return <><Which list={list} not={at} onDone={() => setMoving(false)} />{rest}</>
  if (ask?.length) return <><Which list={ask} />{rest}</>
  if (job) {
    const pics = list.some((n) => projectFiles(n).some((f) => isPic(f.type) || isVid(f.type)))
    return (
    <DidCard>
      <Menu align={ours ? 'end' : 'start'} width={236} trigger={<DidLine more data-wa-saved={job.id}>Saved in {job.name}</DidLine>}>
        <MenuItem icon={<Images className="h-4 w-4" />} onSelect={() => s.open({ t: 'job', id: job.id, tab: pics ? 'photos' : 'files' })} data-wa-open-project>{pics ? 'Open its photos' : 'Open its files'}</MenuItem>
        <MenuItem icon={<FolderInput className="h-4 w-4" />} onSelect={() => setMoving(true)} data-wa-move>Another project</MenuItem>
        <MenuItem icon={<X className="h-4 w-4" />} onSelect={() => keepOut(list)} data-wa-out>Take it out</MenuItem>
      </Menu>
      {more}
      <FillFrom list={list} jobId={job.id} />
    </DidCard>)
  }
  /* someone said it's for none, or took it out: it can still go in one */
  if (list[0].wa?.filed || !undecided(s, list[0])) return (
    <>{rest}<button type="button" onClick={() => setMoving(true)} className="mt-1 inline-flex min-h-8 items-center px-1 text-[0.8125rem] font-semibold text-muted transition hover:text-ink" data-wa-put>Put in a project</button></>
  )
  return rest
}
/** (Dec 31, 16:57, Jacob: "Now what are all these options over here?") under a message: what Tile OS did with it, one card, a line each. They're
 *  done; a tap opens one */
export function DidCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="@container mt-1.5 w-[26rem] max-w-full overflow-hidden rounded-2xl bg-white text-left shadow-[0_0_0_1px_rgba(31,28,22,.07)]" data-wa-did>
      <div className="px-3.5 pb-1.5 pt-2.5 text-[0.8125rem] text-muted">Tile OS did this</div>
      {children}
    </div>
  )
}
export const DidLine = React.forwardRef<HTMLButtonElement, { /** who has it, and when */ right?: string; /** it opens a menu */ more?: boolean; /** finished since */ over?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement> & { [k: `data-${string}`]: string | undefined }>(function DidLine({ right, more, over, children, className, ...rest }, ref) {
  return (
    <button ref={ref} type="button" className={cn('flex min-h-11 w-full items-center gap-2.5 border-t border-line-2 px-3.5 py-2 text-left text-[0.9375rem] leading-snug text-ink outline-none transition hover:bg-wash focus-visible:bg-wash', className)} {...rest}>
      <Check className="h-4 w-4 shrink-0 text-ok-600" strokeWidth={2.6} aria-hidden />
      {/* who has it and when: at the right edge; a phone: under the words, so they keep their room */}
      <span className="flex min-w-0 flex-1 flex-col @min-[380px]:flex-row @min-[380px]:items-center @min-[380px]:gap-3">
        <span className={cn('min-w-0 flex-1 break-words', over && 'text-muted')}>{children}</span>
        {right && <span className="shrink-0 text-[0.8125rem] text-muted">{right}</span>}
      </span>
      {more && <ChevronDown className="h-4 w-4 shrink-0 text-faint" aria-hidden />}
    </button>
  )
})

/** (Dec 27) a video of a job being worked on: that day's update, filled in from it — looked over, then sent */
function FillFrom({ list, jobId }: { list: Notice[]; jobId: string }) {
  const s = useStore()
  const now = useReading(jobId)
  /* (why it couldn't: said where it was asked) */
  const [mine, setMine] = React.useState(false)
  const day = dayHere(list[0].wa?.at) || TODAY
  const vid = list.flatMap((n) => projectFiles(n).filter((f) => isVid(f.type)).map((f) => recOf(s, n, f)))[0]
  if (!vid || day > TODAY || day < addDays(TODAY, -6) || !canFill(s, jobId)) return null
  return (
    <>
      <button type="button" disabled={!!now?.step} onClick={() => { setMine(true); void readKept(jobId, day, vid) }} className="flex min-h-11 w-full items-center gap-2.5 border-t border-line-2 px-3.5 py-2 text-left text-[0.9375rem] font-semibold leading-snug text-brand-700 outline-none transition hover:bg-wash focus-visible:bg-wash disabled:opacity-80" data-wa-fill={now?.step || 'go'}>
        {now?.step ? <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" aria-hidden /> : <Plus className="h-4 w-4 shrink-0" strokeWidth={2.6} aria-hidden />}
        {now?.step ? (now.step === 'hear' ? 'Listening to it' : 'Filling it in') : day === TODAY ? 'Fill in today’s update from it' : `Fill in ${dayShort(day)}’s update from it`}
      </button>
      {mine && now?.why && <span className="block px-3.5 pb-2.5 text-[0.8125rem] leading-snug text-ink-2" data-wa-fill-why>{now.why}.</span>}
    </>
  )
}

/** one line of the question */
const LINE = 'flex min-h-11 w-full items-center gap-3 border-t border-line-2 px-3.5 py-2 text-left text-[0.9375rem] leading-snug transition hover:bg-wash'
/** which project: the likely ones, one tap; or any other */
function Which({ list, not, onDone }: { list: Notice[]; /** the one it's in now */ not?: string; onDone?: () => void }) {
  const s = useStore()
  const files = list.flatMap(projectFiles)
  const among = choicesFor(s, list[list.length - 1]).filter((id) => id !== not).slice(0, 4)
  const pick = (id: string) => { onDone?.(); if (id) saveIn(list, id); else keepOut(list) }
  return (
    <div className="mt-1.5 w-[19rem] max-w-full overflow-hidden rounded-2xl bg-white text-left shadow-[0_0_0_1px_rgba(31,28,22,.07),0_1px_2px_rgba(31,28,22,.06)]" data-wa-which={list.length}>
      <div className="px-3.5 pb-2.5 pt-3 text-[0.9375rem] font-semibold leading-snug text-ink">{files.length === 1 ? `Which project is this ${filesSaid(files)} for?` : `Which project are these ${filesSaid(files)} for?`}
        {/* (Dec 26) whoever sent it was asked on WhatsApp too: whoever answers first */}
        {list.some((n) => n.wa?.asked) && <span className="mt-0.5 block text-[0.8125rem] font-normal text-muted" data-wa-asked>Asked on WhatsApp. It goes in by itself when they answer.</span>}</div>
      {among.map((id) => (
        <button key={id} type="button" onClick={() => pick(id)} className={cn(LINE, 'font-medium text-brand-700')} data-wa-pick={id}>
          <span className="min-w-0 flex-1 break-words">{s.jobs[id].name}</span>
        </button>
      ))}
      <ProjectChip value="" onChange={pick} placeholder={among.length ? 'Another project' : 'Pick the project'} row={cn(LINE, among.length ? 'text-ink-2' : 'font-medium text-brand-700')} />
      {onDone && <button type="button" onClick={onDone} className={cn(LINE, 'text-muted')} data-wa-which-close>Leave it as it is</button>}
    </div>
  )
}
