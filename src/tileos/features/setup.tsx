/* Set up projects — for now, while the projects that were already going get put in. Just the basics, so everything is
 * where it belongs and the app can be used: every open project on one list, the same kind of list as Projects and
 * Estimates — where it stands, and what's still missing of the basics (the client, the installer, the site manager,
 * the start). Tap one: its window — where it stands, who's on it, how far, the dates, on hold, its papers — Save.
 * (Dec 7) The papers for any of them, many at once: dropped anywhere on the page (or picked from the box on top), each
 * goes to the project its name says (it asks when it can't tell) and in as what it is — the estimates read for their
 * rooms, the tile paperwork for its tiles (papers.tsx). "Go through them one by one" does them in a row. Once every one
 * is set up, the page leaves the menu by itself. */
import * as React from 'react'
import { Check, ChevronRight, ListChecks } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { Page, Group, EmptyState, HEAD_ROW, STICKY_HEAD, PX } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import type { Job } from '@/tileos/data/model'
import { allOpenList, missingOf } from './catchup'
import { standOf } from './projectlist'
import { PaperDrop, addPapers, usePageDrop } from './papers'
import { QbScopesButton } from './qbscopeui'
import { QbJobsButton } from './qbjobsui'
import { payNeedsOf } from './payready'
import { AddressesButton, noSpotN } from './addresses'
import { hasSpot } from './pin'

/** what's still missing on a project — the basics: the client, the installer, the site manager, the start (its papers
 *  aren't asked for here). (Dec 8) And being worked on: what its pay and bills need to come out of the daily updates
 *  with a price — its square feet, his PO prices, a price to bill (said here, not on top of Installer pay and Billing) */
export function setupMissing(s: Store, j: Job): string[] {
  /* (Dec 21) a job that needs only its address: only that */
  if (j.addressOnly) return missingOf(s, j)
  return [...missingOf(s, j), ...payNeedsOf(s, j).map((n) => n.word)]
}
/** (Dec 9, 23:28) the two papers every job needs: its scope of work (rooms with their walls and floors) and the tile
 *  store's paperwork (its tiles) — Set up projects says for each job which is in */
export function papersOf(s: Pick<Store, 'rooms' | 'tiles'>, j: Job): { scope: boolean; tile: boolean } {
  return { scope: (s.rooms[j.id] || []).some((r) => r.surfaces.length > 0), tile: Object.keys(s.tiles[j.id] || {}).length > 0 }
}
/** how many open projects aren't set up yet — the number next to it in the menu */
export const setupLeft = (s: Store) => allOpenList(s).filter((j) => !j.caughtUp).length
/** the menu has it while any open project isn't set up, or one being worked on still needs something for its pay or
 *  bills (the admin) */
export const setupOn = (s: Store) => (s.role === 'owner' || s.role === 'pm') && (setupLeft(s) > 0 || allOpenList(s).some((j) => !j.addressOnly && (payNeedsOf(s, j).length > 0 || !papersOf(s, j).scope || !papersOf(s, j).tile)) || noSpotN(s) > 0)

const COLS = { '--list': 'minmax(0,1.1fr) minmax(0,0.9fr) minmax(0,1.2fr) 7rem 7.5rem 8.5rem' } as React.CSSProperties
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)

export function SetupPage() {
  const s = useStore()
  const jobs = allOpenList(s)
  const todo = jobs.filter((j) => !j.caughtUp)
  const done = jobs.filter((j) => j.caughtUp)
  const setN = done.length
  const pct = jobs.length ? Math.round((setN / jobs.length) * 100) : 100
  /* papers dragged over the page: the whole page says it takes them */
  const dragging = usePageDrop(true)
  const row = (j: Job) => {
    const miss = setupMissing(s, j)
    /* (Dec 8) set up, but its pay or bills still need something: that's what's left to do on it */
    const needs = j.addressOnly ? [] : payNeedsOf(s, j)
    const ok = !!j.caughtUp
    const st = standOf(s, j)
    /* (Dec 9, 23:28) its scope of work and its tile paperwork: in, or missing */
    const pp = papersOf(s, j)
    const lack = j.addressOnly ? [] : [...(pp.scope ? [] : ['scope of work']), ...(pp.tile ? [] : ['tile paperwork'])]
    const paper = (on: boolean, k: string) => <div className="flex min-w-0 items-center text-[0.875rem] max-md:hidden" data-setup-paper={k} data-in={on ? '1' : '0'}>{on ? <span className="inline-flex items-center gap-1 font-medium text-[#2c8a5b]"><Check className="h-3.5 w-3.5" strokeWidth={3} />In</span> : j.addressOnly ? <span className="text-faint" data-setup-not-needed>Not needed</span> : <span className="font-medium text-warn-700">Missing</span>}</div>
    return (
      <div key={j.id} role="button" tabIndex={0} onClick={() => s.open({ t: 'catchup', id: j.id })} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) s.open({ t: 'catchup', id: j.id }) }}
        className={cn('min-h-[3rem] cursor-pointer items-center border-t border-line-2 transition-colors row-hover max-md:flex max-md:gap-3 max-md:py-2.5 md:grid md:gap-x-6 md:py-1.5', PX)} data-subrow data-setup-row={j.id} data-set={ok ? '1' : '0'}>
        <div className="flex min-w-0 items-center gap-3 max-md:flex-1">
          <span className="min-w-0">
            <span className="block truncate text-[0.9375rem] text-ink" data-setup-name>{j.name}</span>
            {/* a phone: what's missing under the name */}
            <span className={cn('block break-words text-[0.8125rem] md:hidden', miss.length || lack.length ? 'font-medium text-warn-700' : 'text-muted')}>{miss.length || lack.length ? `Missing: ${[...miss, ...lack].join(', ')}` : st.text}</span>
          </span>
        </div>
        <div className="min-w-0 truncate text-[0.875rem] text-muted max-md:hidden" data-setup-stand>{st.text}</div>
        <div className={cn('min-w-0 break-words text-[0.875rem] leading-snug max-md:hidden', miss.length ? 'font-medium text-warn-700' : 'text-muted')} data-setup-missing={miss.join(',')}>{miss.length ? cap(miss.join(' · ')) : <span className="text-faint"></span>}</div>
        {paper(pp.scope, 'scope')}
        {paper(pp.tile, 'tile')}
        <div className="flex shrink-0 items-center justify-end gap-1 text-[0.8125rem]" data-setup-state>
          {/* (Dec 15) set up, but not on Google Maps yet: that's what's left on it */}
          {ok && !hasSpot(j) ? <span className="font-semibold text-brand-700" data-setup-fix="address">Add its address</span> : ok && needs.length ? <span className="font-semibold text-brand-700" data-setup-fix={needs[0].k}>{needs[0].fix}</span> : ok ? <span className="inline-flex items-center gap-1 font-medium text-[#2c8a5b]"><Check className="h-3.5 w-3.5" strokeWidth={3} />Set up</span> : <span className="font-semibold text-brand-700">Set it up</span>}
          <ChevronRight className="h-4 w-4 text-faint" />
        </div>
      </div>
    )
  }
  return (
    <Page
      title="Set up projects"
      sub="Where it stands, who’s on it, the dates and its papers. Tap one, check it, Save."
      actions={<>
        {/* (Dec 7) every project with no scope yet: from its estimate in QuickBooks (the real app, connected) */}
        {/* (Dec 9) QuickBooks' jobs, one an address — the ones going come in here to be set up */}
        <QbJobsButton />
        <QbScopesButton />
        {/* (Dec 15) every project's address from Google Maps */}
        <AddressesButton />
        {setN < jobs.length && <Button variant="primary" icon={<ListChecks />} onClick={() => s.open({ t: 'catchup', all: true })} data-setup-go>Go through them one by one</Button>}
      </>}
      top={
        <div className="flex items-center gap-3 text-[0.9375rem]" data-setup-progress>
          <span className="font-semibold text-ink tnum" data-setup-count>{setN} of {jobs.length} set up</span>
          <span className="h-2 w-48 overflow-hidden rounded-full bg-wash-3 max-sm:w-24" aria-hidden><span className="block h-full rounded-full bg-[#2c8a5b] transition-[width]" style={{ width: `${pct}%` }} /></span>
          {/* (Dec 9, 23:28) the papers: how many have them */}
          <span className="text-muted tnum max-sm:hidden" data-setup-papers-count>{jobs.filter((j) => papersOf(s, j).scope).length} with a scope · {jobs.filter((j) => papersOf(s, j).tile).length} with tile paperwork</span>
        </div>
      }
    >
      {/* (Dec 7) the papers for any of the projects: here, or dropped anywhere on the page */}
      <div className="border-b border-line px-5 py-4 max-sm:px-4 max-sm:py-3.5" data-setup-papers>
        <PaperDrop onFiles={addPapers} label="Drop the papers for any of the projects here" sub="Estimates, tile paperwork, plans. Each one goes to the project its name says. Or click to pick them" phoneLabel="Add papers" phoneSub="Estimates, tile paperwork, plans. Each goes to its project" />
      </div>
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(38,80,207,.08)] p-6" data-page-drop>
          <div className="rounded-[1.25rem] border-[1.5px] border-dashed border-brand-400 bg-pure px-8 py-6 text-center shadow-[0_1.5rem_4rem_-1.5rem_rgba(16,24,40,.35)]">
            <div className="text-[1.125rem] font-semibold text-ink">Let go to add the papers</div>
            <div className="mt-1 text-[0.875rem] text-muted">Each one goes to the project its name says</div>
          </div>
        </div>
      )}
      <div data-even-list style={COLS} data-setup-list>
        {jobs.length > 0 && (
          <div className={cn(HEAD_ROW, 'px-5 md:grid md:gap-x-6', STICKY_HEAD, 'max-md:hidden')} data-list-head data-subrow>
            <span>Project</span><span>Where it stands</span><span>Still missing</span><span>Scope of work</span><span>Tile paperwork</span><span className="text-right">Set up</span>
          </div>
        )}
        {todo.length > 0 && <section><Group label="Not set up yet" count={todo.length} />{todo.map(row)}</section>}
        {done.length > 0 && <section><Group label="Set up" count={done.length} />{done.map(row)}</section>}
        {!jobs.length && <EmptyState icon={<Check />} title="No open projects" sub="Projects that are going show here to be set up." />}
      </div>
    </Page>
  )
}
