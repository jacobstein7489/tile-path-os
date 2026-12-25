/* (Dec 25, Jacob: "the project page still looks the same… When you open up a project, should it be collapsed or should
 * everything be open?") A project at a glance — what a project opens on: everything about the job, each part a small
 * card with only what matters now, and a tap to its tab for the rest:
 *   To do          the first few things left, the most pressing first (a problem first, in red)
 *   Where it is    getting ready: each part, done or not; installing: each room, how far; touch-ups: how many left
 *   Scope of work  each room, its tiles and how big
 *   Tile & materials  each tile, where it's at; our materials, in one line
 *   Money          what it comes to, billed, paid, the deposit (whoever sees billing)
 *   Photos         the newest ones
 *   People         the customer and the job's own people, the installer, the site manager
 *   Documents      the newest papers */
import * as React from 'react'
import { ChevronRight, Check } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Avatar } from '@/tileos/components/ui/core'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, fmtMoney, type Job, type PersonKey } from '@/tileos/data/model'
import { countedOf, roomPct, tilesOf, tilesOn } from '@/tileos/data/jobs'
import { isMediaFile, isVideoFile } from '@/tileos/lib/files'
import { useFileSrc } from '@/tileos/lib/mediasrc'
import { Swatch } from '@/tileos/components/ui/swatch'
import { todoRows } from './whatsleft'
import { picsOf } from './photos-tab'
import { tileStatus } from './scope-tab'
import { tracksFor } from '../tracks'
import { takeoff } from '../takeoff'
import { stepsFor, isGettingReady } from '../steps'
import { pictureOf } from '../progressbill'
import { installerOf } from '../upcoming'
import type { BoardTab } from './board'

/** a card: its name, and a tap anywhere on its top row to the part for the rest — a count when it's a list, else just › */
function Card({ title, count, onMore, children, mark, className }: { title: string; count?: number; onMore?: () => void; children: React.ReactNode; mark: string; className?: string }) {
  const name = <span className="text-[1.0625rem] font-semibold tracking-[-0.01em] text-ink" role="heading" aria-level={3}>{title}</span>
  return (
    <section className={cn('flex min-w-0 flex-col rounded-2xl bg-white p-4 shadow-[0_0_0_1px_rgba(0,0,0,0.05),0_1px_2px_rgba(0,0,0,0.04)] max-sm:p-3.5', className)} data-ov-card={mark}>
      {onMore
        ? <button type="button" onClick={onMore} className="group -mx-1.5 -mt-1.5 mb-1 flex min-h-10 w-[calc(100%+0.75rem)] items-center justify-between gap-3 rounded-xl px-1.5 text-left transition-colors hover:bg-wash" aria-label={`Open ${title}`} data-ov-more={mark}>
            {name}
            <span className="inline-flex shrink-0 items-center gap-0.5 text-[0.9375rem] text-muted transition-colors group-hover:text-ink tnum">{count ? count : null}<ChevronRight className="h-[1.125rem] w-[1.125rem]" /></span>
          </button>
        : <div className="mb-1 flex min-h-[2.125rem] items-center">{name}</div>}
      {children}
    </section>
  )
}
/** one line in a card: what (whole, never cut), and what's on its right */
function Line({ children, right, onClick, mark, tone }: { children: React.ReactNode; right?: React.ReactNode; onClick?: () => void; mark?: string; tone?: 'bad' | 'muted' }) {
  const body = (
    <>
      <span className={cn('min-w-0 flex-1 break-words text-[0.9375rem] leading-snug', tone === 'bad' ? 'text-bad-600' : tone === 'muted' ? 'text-muted' : 'text-ink')}>{children}</span>
      {right != null && <span className="flex shrink-0 items-center gap-2 text-[0.8125rem] text-muted tnum">{right}</span>}
    </>
  )
  const cls = 'flex min-h-10 w-full items-center gap-3 border-t border-line-2 py-2 text-left first:border-t-0'
  return onClick
    ? <button type="button" onClick={onClick} className={cn(cls, '-mx-2 w-[calc(100%+1rem)] rounded-lg px-2 transition-colors hover:bg-wash')} {...(mark ? { [mark]: '' } : {})}>{body}</button>
    : <div className={cls} {...(mark ? { [mark]: '' } : {})}>{body}</div>
}
/** what a step waits for, as a thing: "after the site check", never the step's own button words */
const AFTER: Record<string, string> = {
  estimate: 'the estimate', getpaper: 'the paperwork', rooms: 'the paperwork', qty: 'the quantities', setup: 'the underlayment',
  design: 'the meeting', change: 'the scope', tile: 'the tile and grout', layouts: 'the layouts', level: 'the floor levels',
  heights: 'the site check', fixes: 'the fixes', sheets: 'the room sheets', installer: 'the installer', walk: 'the walk-through',
  confirmed: 'his yes', order: 'the delivery date', delivered: 'the tile', materials: 'the order', matin: 'the materials', deposit: 'the deposit',
}
const Empty = ({ children }: { children: React.ReactNode }) => <div className="py-2 text-[0.9375rem] text-muted">{children}</div>
/** a thin bar: how far */
const Bar = ({ pct, done }: { pct: number; done?: boolean }) => (
  <span className="block h-1.5 w-16 overflow-hidden rounded-full bg-wash-2"><span className={cn('block h-full rounded-full', done ? 'bg-ok-500' : 'bg-brand-500')} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></span>
)

type CardProps = { job: Job; onTab: (t: BoardTab) => void; className?: string }
/* a computer: two columns, each flowing on its own (no card stretched to the one beside it, no holes) — the work on the
   left (to do, where it is, the scope), the things on the right (tile, money, people, papers), the photos across.
   A phone: one column — to do, where it is, tile, scope, photos, money, people, papers */
const COL = 'contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4'
export function OverviewTab({ job, onTab }: { job: Job; onTab: (t: BoardTab) => void }) {
  const s = useStore()
  const money = !['site', 'crew', 'client'].includes(s.role)
  return (
    <div className="flex min-w-0 flex-col gap-4 lg:grid lg:grid-cols-2 lg:items-start max-sm:gap-3" data-overview={job.id}>
      <div className={COL}>
        <TodoCard job={job} onTab={onTab} className="max-lg:order-1" />
        <WhereCard job={job} onTab={onTab} className="max-lg:order-2" />
        <ScopeCard job={job} onTab={onTab} className="max-lg:order-4" />
      </div>
      <div className={COL}>
        <TileCard job={job} onTab={onTab} className="max-lg:order-3" />
        {money && <MoneyCard job={job} onTab={onTab} className="max-lg:order-6" />}
        <PeopleCard job={job} onTab={onTab} className="max-lg:order-7" />
        <DocsCard job={job} onTab={onTab} className="max-lg:order-8" />
      </div>
      <PhotosCard job={job} onTab={onTab} className="max-lg:order-5 lg:col-span-2" />
    </div>
  )
}

/* ---------------- to do ---------------- */
function TodoCard({ job, onTab, className }: CardProps) {
  const s = useStore()
  const { rows } = todoRows(s, job)
  const top = rows.slice(0, 5)
  return (
    <Card title="To do" count={rows.length} onMore={() => onTab('stands')} mark="todo" className={className}>
      {top.map((r) => (
        <Line key={r.key} onClick={r.open} tone={r.tone === 'bad' ? 'bad' : undefined} mark="data-ov-todo"
          right={<>{r.when && <span className={cn(r.late && 'font-medium text-bad-600')}>{r.when}</span>}{r.who && PEOPLE[r.who] && <Avatar who={r.who} size={22} />}</>}>
          {r.what}
        </Line>
      ))}
      {!rows.length && <Empty>Nothing left to do right now.</Empty>}
    </Card>
  )
}

/* ---------------- where it is ---------------- */
function WhereCard({ job, onTab, className }: CardProps) {
  const s = useStore()
  const rooms = (s.rooms[job.id] || []).filter((r) => r.surfaces.length)
  const installing = ['installation', 'punch', 'closeout', 'complete'].includes(job.stage)
  if (installing) {
    const open = s.punch.filter((p) => p.jobId === job.id && p.status !== 'verified')
    /* how far it is: the same number as on the project's top */
    const pct = job.pct ?? (rooms.length ? Math.round(rooms.reduce((n, r) => n + roomPct(r), 0) / rooms.length) : 0)
    return (
      <Card title={job.stage === 'punch' ? 'Touch-ups' : 'Installing'} onMore={() => onTab('progress')} mark="where" className={className}>
        {job.stage === 'punch'
          ? <Line right={<span className="font-semibold text-ink">{open.length ? `${open.length} left` : 'All fixed'}</span>}>Touch-ups to fix</Line>
          : <Line right={<><Bar pct={pct} /><span className="w-9 text-right font-semibold text-ink">{pct}%</span></>}>All of it</Line>}
        {rooms.slice(0, 6).map((r) => {
          const p = roomPct(r)
          return <Line key={r.name} right={<><Bar pct={p} done={p >= 100} /><span className="w-9 text-right">{p}%</span></>} mark="data-ov-room">{r.name}</Line>
        })}
        {rooms.length > 6 && <Line tone="muted">{rooms.length - 6} more rooms</Line>}
      </Card>
    )
  }
  /* getting ready: each part, done or not — the one it's on, and whose */
  const tracks = tracksFor(s, job)
  const ready = tracks.length > 0 && tracks.every((t) => t.state === 'done')
  return (
    <Card title={ready ? 'Ready to start' : 'Getting ready'} onMore={() => onTab('stands')} mark="where" className={className}>
      {tracks.map((t) => {
        const done = t.state === 'done'
        const bad = t.state === 'bad'
        const who = t.lead?.owner
        return (
          <Line key={t.key} tone={done ? 'muted' : bad ? 'bad' : undefined} mark="data-ov-track"
            right={done ? <Check className="h-4 w-4 text-ok-600" strokeWidth={2.5} /> : <>{t.lead?.state === 'later' && t.lead.waitsKey ? <span>after {AFTER[t.lead.waitsKey] || 'the step before'}</span> : null}{who && PEOPLE[who] && <Avatar who={who} size={22} />}</>}>
            {t.label}
          </Line>
        )
      })}
      {!tracks.length && <Empty>Nothing to get ready.</Empty>}
    </Card>
  )
}

/* ---------------- scope of work ---------------- */
/** each room: its tiles and how big — what the job is, at a glance */
function ScopeCard({ job, onTab, className }: CardProps) {
  const s = useStore()
  const rooms = (s.rooms[job.id] || []).filter((r) => r.surfaces.length)
  return (
    <Card title="Scope of work" count={rooms.length} onMore={() => onTab('scope')} mark="scope" className={className}>
      {rooms.slice(0, 6).map((r) => {
        const tags = Array.from(new Set(r.surfaces.flatMap((x) => tilesOn(x))))
        const sf = Math.round(countedOf(r.surfaces).reduce((n, x) => n + (x.sf || 0), 0))
        return (
          <Line key={r.name} mark="data-ov-scope" right={<><span>{tags.slice(0, 3).join(', ')}{tags.length > 3 ? ` +${tags.length - 3}` : ''}</span><span className="w-16 text-right">{sf ? `${sf.toLocaleString()} SF` : ''}</span></>}>{r.name}</Line>
        )
      })}
      {rooms.length > 6 && <Line tone="muted">{rooms.length - 6} more rooms</Line>}
      {!rooms.length && <Empty>No rooms yet.</Empty>}
    </Card>
  )
}

/* ---------------- tile & materials ---------------- */
function TileCard({ job, onTab, className }: CardProps) {
  const s = useStore()
  const tags = Array.from(new Set([...tilesOf(job.id).map((t) => t.tag), ...s.checks.filter((c) => c.jobId === job.id).map((c) => c.tag)]))
  const rows = tags.map((tag) => ({ tag, t: tilesOf(job.id).find((x) => x.tag === tag), st: tileStatus(s, job.id, tag) })).filter((x) => !/Not on a wall/.test(x.st.label))
  const tk = takeoff(s, job.id)
  const mstep = isGettingReady(job) ? stepsFor(s, job).find((x) => x.key === 'materials') : undefined
  const toOrder = tk.lines.filter((l) => l.toOrder > 0).length
  const here = tk.lines.filter((l) => l.toOrder <= 0 && l.onSite >= l.need).length
  const matWords = !tk.lines.length ? 'Nothing worked out yet'
    : mstep && mstep.state !== 'done' && mstep.waitsKey ? `After ${AFTER[mstep.waitsKey] || 'the step before'}`
    : toOrder ? `${toOrder} to order` : here === tk.lines.length ? 'All here' : 'Ordered'
  return (
    <Card title="Tile & materials" onMore={() => onTab('materials')} mark="tile" className={className}>
      {rows.slice(0, 5).map((x) => (
        <Line key={x.tag} mark="data-ov-tile" right={<span className={cn(x.st.tone === 'bad' ? 'font-medium text-bad-600' : x.st.tone === 'ok' ? 'text-ok-600' : '')}>{x.st.label}</span>}>
          <span className="font-medium">{x.tag}</span>{x.t?.name ? ` ${x.t.name}` : ''}
        </Line>
      ))}
      {rows.length > 5 && <Line tone="muted">{rows.length - 5} more tiles</Line>}
      {!rows.length && <Line tone="muted">No tile yet</Line>}
      <Line mark="data-ov-materials" right={<span className={cn(toOrder && !(mstep && mstep.waitsFor) ? 'font-medium text-ink' : '')}>{matWords}</span>}>Our materials</Line>
    </Card>
  )
}

/* ---------------- money ---------------- */
function MoneyCard({ job, onTab, className }: CardProps) {
  const s = useStore()
  const p = pictureOf(s, job.id)
  const dep = s.money.find((m) => m.jobId === job.id && m.kind === 'deposit')
  const depWords = !dep ? '' : dep.state === 'paid' ? 'Paid' : dep.step >= 1 ? 'Invoiced, not paid' : 'To invoice'
  const of = p.contract + p.changes
  return (
    <Card title="Billing" onMore={() => onTab('billing')} mark="money" className={className}>
      <Line right={<span className="font-semibold text-ink">{of ? fmtMoney(of) : 'No contract yet'}</span>}>{p.changes ? 'Contract and changes' : 'Contract'}</Line>
      {dep && <Line right={<span className={cn(dep.step === 0 && dep.state !== 'paid' && 'font-medium text-ink')}>{fmtMoney(dep.amount || 0)} · {depWords}</span>}>Deposit</Line>}
      <Line right={<><span>{fmtMoney(p.billed)}</span><span className="w-9 text-right">{p.billedPct}%</span></>}>Invoiced</Line>
      <Line right={<><span>{fmtMoney(p.paid)}</span><span className="w-9 text-right">{p.paidPct}%</span></>}>Paid</Line>
      {p.toBill > 0 && <Line right={<span className="font-semibold text-ink">{fmtMoney(p.toBill)}</span>}>Ready to invoice now</Line>}
    </Card>
  )
}

/* ---------------- photos ---------------- */
function Thumb({ p, onClick }: { p: ReturnType<typeof picsOf>[number]; onClick: () => void }) {
  const src = useFileSrc(p.rec)
  const url = p.rec ? src : p.m?.url
  return (
    <button type="button" onClick={onClick} className="relative block aspect-square w-full overflow-hidden rounded-xl bg-wash-2 outline-none transition focus-visible:ring-2 focus-visible:ring-brand-500" aria-label={p.room ? `A ${p.kind} of ${p.room}` : `A ${p.kind}`} data-ov-photo>
      {url
        ? p.kind === 'video' ? <video src={url.startsWith('data:') ? url : `${url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
        : p.m?.sw ? <Swatch kind={p.m.sw} size={160} radius={0} className="!h-full !w-full" /> : null}
    </button>
  )
}
function PhotosCard({ job, onTab, className }: CardProps) {
  const s = useStore()
  const pics = picsOf(s, job.id)
  return (
    <Card title="Photos" count={pics.length} onMore={() => onTab('photos')} mark="photos" className={className}>
      {pics.length
        ? <div className="grid grid-cols-8 gap-2 max-lg:grid-cols-6 max-sm:grid-cols-4">{pics.slice(0, 8).map((p, i) => <div key={p.id} className={cn(i >= 6 && 'max-lg:hidden', i >= 4 && 'max-sm:hidden')}><Thumb p={p} onClick={() => onTab('photos')} /></div>)}</div>
        : <Empty>No photos yet.</Empty>}
    </Card>
  )
}

/* ---------------- people ---------------- */
function PeopleCard({ job, onTab, className }: CardProps) {
  const s = useStore()
  const crew = (installerOf(s, job) || job.crew) as PersonKey | undefined
  const site = job.site as PersonKey | undefined
  const contacts = (job.contacts || []).slice(0, 3)
  return (
    <Card title="People" onMore={() => onTab('people')} mark="people" className={className}>
      <Line onClick={() => s.open({ t: 'customer', id: job.clientId })} right={<span>Customer</span>} mark="data-ov-person">{job.client}</Line>
      {contacts.map((c, i) => <Line key={i} right={<span>{c.role || 'Contact'}</span>} mark="data-ov-person">{c.name}</Line>)}
      <Line right={<span>Installer</span>} mark="data-ov-person">{crew && PEOPLE[crew] ? <span className="inline-flex items-center gap-2"><Avatar who={crew} size={22} />{PEOPLE[crew].name}</span> : <span className="text-muted">Not picked</span>}</Line>
      {site && PEOPLE[site] && <Line right={<span>Site manager</span>} mark="data-ov-person"><span className="inline-flex items-center gap-2"><Avatar who={site} size={22} />{PEOPLE[site].name}</span></Line>}
    </Card>
  )
}

/* ---------------- documents ---------------- */
function DocsCard({ job, onTab, className }: CardProps) {
  const s = useStore()
  const docs = s.files.filter((f) => f.jobId === job.id && !isMediaFile(f) && !isVideoFile(f))
  const shown = [...docs].reverse().slice(0, 4)
  return (
    <Card title="Documents" count={docs.length} onMore={() => onTab('files')} mark="docs" className={className}>
      {shown.map((f) => <Line key={f.id} right={<span>{f.at}</span>} mark="data-ov-doc">{f.name}</Line>)}
      {!docs.length && <Empty>No papers yet.</Empty>}
    </Card>
  )
}
