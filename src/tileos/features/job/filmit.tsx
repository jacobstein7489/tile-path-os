/* (Dec 27, Jacob: "I really want to focus this week on every day to update jobs") Today's update, on top of a project's
 * Progress: film the job and say what's done as you walk (or just say it). It's filled in and opened to look over and
 * send. While it's read, what it's doing is said; when it can't, why, and the other way to do it */
import * as React from 'react'
import { Check, Mic, Square, Video } from 'lucide-react'
import { create } from 'zustand'
import { useStore } from '@/tileos/store'
import { fileBlob } from '@/tileos/lib/files'
import { Button } from '@/tileos/components/ui/core'
import { useVoice, canListen } from '@/tileos/components/ui/voice'
import { cn } from '@/tileos/lib/utils'
import type { Job } from '@/tileos/data/model'
import type { FileRec, Room } from '@/tileos/data/jobs'
import { TODAY, dayShort } from '@/tileos/lib/today'
import { IN_FIELD_STAGES } from '../steps'
import { fillUpdate, type Filmed, type Step } from '../videoread'
import { canRecord } from '@/tileos/lib/reccan'
import { useMedia } from '@/tileos/lib/phone'

/* one job's video being read: it goes on when he looks at something else in the app */
type Now = { step?: Step; /** nobody's words came out of it, or it couldn't */ why?: string; deaf?: boolean }
const useNow = create<Record<string, Now>>(() => ({}))
const put = (jobId: string, n: Now | undefined) => useNow.setState((all) => { const x = { ...all }; if (n) x[jobId] = n; else delete x[jobId]; return x }, true)

/** read it, then today's update opens, filled in */
export async function readUpdate(jobId: string, day: string, from: Filmed | { said: string }, o: { /** its update is open already: it fills in there */ here?: boolean } = {}) {
  const s = useStore.getState()
  const job = s.jobs[jobId]
  if (!job || useNow.getState()[jobId]?.step) return
  put(jobId, { step: 'files' in from ? 'hear' : 'look' })
  const r = await fillUpdate(job, (s.rooms[jobId] || []).filter((x) => x.surfaces.length), s.diary[jobId], day, from, (step) => put(jobId, { step }))
  if (!r.ok) { put(jobId, { why: r.why, deaf: r.deaf }); return }
  put(jobId, undefined)
  if (!o.here) useStore.getState().open({ t: 'daily', jobId, review: true, day })
}

/** the same, from a video that's in the project already (it came on WhatsApp, or at the visit) */
export async function readKept(jobId: string, day: string, rec: FileRec) {
  if (useNow.getState()[jobId]?.step) return
  put(jobId, { step: 'hear' })
  const file = await fileBlob(rec).catch(() => undefined)
  put(jobId, undefined)
  if (!file) { put(jobId, { why: 'The video didn’t open. Try again in a minute' }); return }
  await readUpdate(jobId, day, { files: [file], kept: rec })
}
/** a project's reading: going on, or why it couldn't */
export const useReading = (jobId?: string) => useNow((all) => (jobId ? all[jobId] : undefined))
/** who sends daily updates, on a project that's being worked on */
export const canFill = (s: { role: string; jobs: Record<string, Job> }, jobId?: string) =>
  !!jobId && !!s.jobs[jobId] && IN_FIELD_STAGES.includes(s.jobs[jobId].stage) && ['owner', 'pm', 'office', 'site', 'crew'].includes(s.role)

const DOING: { k: Step; now: string; done: string }[] = [
  { k: 'hear', now: 'Listening to what you said', done: 'Heard what you said' },
  { k: 'look', now: 'Filling in the update', done: 'Filled in' },
]
export function FilmIt({ job, rooms, day, here }: { job: Job; rooms: Room[]; day: string; /** inside today's update itself */ here?: boolean }) {
  const now = useNow((all) => all[job.id])
  const cam = React.useRef<HTMLInputElement>(null)
  const [film, setFilm] = React.useState(true)
  /* a phone: the app's own camera (small videos that always go up, the sound kept beside it). A computer: a video that's there */
  const phone = useMedia('(pointer: coarse)')
  const shoot = () => { setFilm(true); put(job.id, undefined); if (phone && canRecord()) useStore.getState().open({ t: 'video', jobId: job.id, update: day, here }); else cam.current?.click() }
  const hint = React.useMemo(() => [job.name, ...new Set(rooms.flatMap((r) => [r.name, ...r.surfaces.map((x) => x.name)]))].join(', ').slice(0, 780), [job.name, rooms])
  const words = React.useRef('')
  const v = useVoice((t) => { words.current = `${words.current} ${t}`.trim() }, hint)
  /* the mic stopped: what he said goes as soon as it's written down */
  const waiting = React.useRef(false)
  React.useEffect(() => {
    if (!waiting.current || v.on || v.busy) return
    const t = setTimeout(() => {
      if (!waiting.current) return
      waiting.current = false
      const said = words.current
      words.current = ''
      if (said) void readUpdate(job.id, day, { said }, { here })
    }, 500)
    return () => clearTimeout(t)
  }, [v.on, v.busy, v.hearing]) // eslint-disable-line react-hooks/exhaustive-deps
  const say = () => { words.current = ''; put(job.id, undefined); setFilm(false); v.start() }
  const reading = !!now?.step
  return (
    <section className="relative rounded-[0.875rem] border border-line bg-white px-5 py-4 max-sm:px-4" data-film={reading ? now!.step : v.on ? 'talking' : now?.why ? 'no' : 'idle'}>
      <input ref={cam} type="file" accept="video/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { setFilm(true); void readUpdate(job.id, day, { files: [f] }, { here }) } }} data-film-camera />
      <div className="font-display text-[1.0625rem] font-bold tracking-[-0.01em] text-ink">{here ? (phone ? 'Film it, or say it' : 'A video, or say it') : day === TODAY ? 'Today’s update' : `${dayShort(day)}’s update`}</div>
      {reading ? (
        <ul className="mt-2.5 flex flex-col gap-2" data-film-steps>
          {DOING.filter((x) => film || x.k === 'look').map((x) => {
            const on = now!.step === x.k, done = x.k === 'hear' && now!.step === 'look'
            return (
              <li key={x.k} className={cn('flex items-center gap-2.5 text-[0.9375rem]', on || done ? 'text-ink' : 'text-faint')} data-film-step={done ? 'done' : on ? 'now' : 'next'}>
                {done ? <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-ok-600 text-white"><Check className="h-3 w-3" strokeWidth={3} /></span>
                  : <span className={cn('h-5 w-5 rounded-full border-2', on ? 'animate-spin border-brand-600 border-t-transparent' : 'border-line')} aria-hidden />}
                {done ? x.done : x.now}
              </li>
            )
          })}
        </ul>
      ) : v.on || v.busy ? (
        <>
          <p className="mt-1.5 min-h-[3rem] text-[1rem] leading-relaxed text-ink" data-film-hearing>{v.hearing || (v.busy ? 'Writing it down' : v.quiet ? 'I don’t hear anything. Is the mic on?' : 'Say the room, then what’s done. Like: “Family room. The floor is done, the border isn’t.”')}</p>
          {v.on && <Button variant="primary" className="mt-3 h-11 w-full justify-center" icon={<Square className="fill-current" />} onClick={() => { waiting.current = true; v.stop() }} data-film-stop>That’s it</Button>}
        </>
      ) : (
        <>
          <p className="mt-1 text-[0.9375rem] leading-snug text-muted" data-film-words>{now?.why ? <span className="text-ink-2">{now.why}. {now.deaf ? 'Say it instead, or tap it below.' : /again/i.test(now.why) ? 'Or tap it below.' : 'Try again, or tap it below.'}</span> : v.err || (phone ? 'Walk through. Say the room, then what’s done and what isn’t.' : 'Add a video of the job, or say what’s done. It fills in by itself.')}</p>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:absolute sm:right-5 sm:top-1/2 sm:mt-0 sm:flex sm:-translate-y-1/2">
            <Button variant={now?.deaf ? undefined : 'primary'} className="h-11 justify-center sm:px-5" icon={<Video />} onClick={shoot} data-film-go>{phone ? 'Film it' : 'Add a video'}</Button>
            {canListen() && <Button variant={now?.deaf ? 'primary' : undefined} className="h-11 justify-center sm:px-5" icon={<Mic />} onClick={say} data-film-say>Say it</Button>}
          </div>
        </>
      )}
    </section>
  )
}

/** in today's update itself: a job with no rooms yet, or one not started (its first update) */
export function FilmHere({ jobId, day }: { jobId: string; day: string }) {
  const job = useStore((s) => s.jobs[jobId])
  const rooms = useStore((s) => s.rooms[jobId])
  return job ? <FilmIt job={job} rooms={rooms || []} day={day} here /> : null
}
