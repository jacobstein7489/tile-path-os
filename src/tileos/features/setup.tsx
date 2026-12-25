/* Set up projects — for now, while the projects that were already going get put in. Just the basics, so everything is
 * where it belongs and the app can be used: every open project on one list, the same kind of list as Projects and
 * Estimates — where it stands, and what's still missing of the basics (the client, the installer, the site manager,
 * the start). Tap one: its window — where it stands, who's on it, how far, the dates, on hold, its papers — Save.
 * (Dec 7) The papers for any of them, many at once: dropped anywhere on the page (or picked from the box on top), each
 * goes to the project its name says (it asks when it can't tell) and in as what it is — the estimates read for their
 * rooms, the tile paperwork for its tiles (papers.tsx). "Go through them one by one" does them in a row. Once every one
 * is set up, the page leaves the menu by itself. */
import * as React from 'react'
import { PageMore } from '@/tileos/components/ui/pagemore'
import { Check, ChevronRight, ListChecks, Upload, MapPin } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { Button } from '@/tileos/components/ui/core'
import { Page, EmptyState, HEAD_ROW, STICKY_HEAD } from '@/tileos/components/ui/page'
import { cn } from '@/tileos/lib/utils'
import type { Job } from '@/tileos/data/model'
import { missingOf, setupJobs, setupIgnored, ignoreSetup } from './catchup'
import { standOf } from './projectlist'
import { addPapers, usePageDrop } from './papers'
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
export const setupLeft = (s: Store) => setupJobs(s).filter((j) => !j.caughtUp).length
/** the menu has it while any open project isn't set up, or one being worked on still needs something for its pay or
 *  bills (the admin) */
export const setupOn = (s: Store) => (s.role === 'owner' || s.role === 'pm') && (setupLeft(s) > 0 || setupJobs(s).some((j) => !j.addressOnly && (payNeedsOf(s, j).length > 0 || !papersOf(s, j).scope || !papersOf(s, j).tile)) || noSpotN(s) > 0)

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1)
/** (Dec 21, 23:05) what's missing, in one line: the first two, and how many more — never a second line, never a "…" */
const missWords = (xs: string[]) => (xs.length <= 2 ? cap(xs.join(', ')) : `${cap(xs.slice(0, 2).join(', '))} and ${xs.length - 2} more`)
/** (Dec 21, 23:05, Jacob: "set up projects… looks pretty nasty… You gotta be able to ignore certain projects") one clean
 *  list, the same as Today's: the project, where it stands, what's still missing in one line, and what's left to do on
 *  it — pointed at: Ignore (off the list, under Ignored to bring back). The papers' columns, the box to drop them in
 *  and the counts on top are gone: papers are dropped anywhere on the page (or Add papers) */
const ROW_GRID = 'md:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)_minmax(0,1.3fr)_13rem] max-md:grid-cols-[minmax(0,1fr)_auto]'

export function SetupPage() {
  const s = useStore()
  /* how many projects have no address from Google Maps yet */
  const addrN = noSpotN(s)
  const jobs = setupJobs(s)
  const ignored = setupIgnored(s)
  const setN = jobs.filter((j) => j.caughtUp).length
  const pct = jobs.length ? Math.round((setN / jobs.length) * 100) : 100
  const [showIgnored, setShowIgnored] = React.useState(false)
  const pickRef = React.useRef<HTMLInputElement>(null)
  /* papers dragged over the page: the whole page says it takes them */
  const dragging = usePageDrop(true)
  const open = (j: Job) => s.open({ t: 'catchup', id: j.id })
  const row = (j: Job) => {
    const ok = !!j.caughtUp
    /* (Dec 8) set up, but its pay or bills still need something: that's what's left to do on it */
    const needs = j.addressOnly ? [] : payNeedsOf(s, j)
    const pp = papersOf(s, j)
    const miss = [...setupMissing(s, j), ...(j.addressOnly ? [] : [...(pp.scope ? [] : ['scope of work']), ...(pp.tile ? [] : ['tile paperwork'])])]
    const st = standOf(s, j)
    const left = ok && !hasSpot(j) ? { k: 'address', text: 'Add its address' } : ok && needs.length ? { k: needs[0].k, text: needs[0].fix } : ok ? { k: 'set', text: 'Set up' } : { k: 'todo', text: 'Set it up' }
    return (
      <div key={j.id} role="button" tabIndex={0} onClick={() => open(j)} onKeyDown={(e) => { if (e.key === 'Enter' && e.target === e.currentTarget) open(j) }}
        className={cn('group/row relative grid min-h-[3.25rem] cursor-pointer items-center gap-x-6 border-t border-line-2 px-5 py-2 transition-colors row-hover max-md:gap-x-3 max-md:px-4', ROW_GRID)} data-subrow data-setup-row={j.id} data-set={ok ? '1' : '0'}>
        <div className="min-w-0">
          <div className="break-words text-[0.9375rem] text-ink" data-setup-name>{j.name}</div>
          {/* a phone: what's missing (or where it stands) under the name — one short line: the first, and how many more */}
          <div className="break-words text-[0.8125rem] text-muted md:hidden" data-setup-missing-phone>{miss.length ? (miss.length === 1 ? cap(miss[0]) : `${cap(miss[0])} and ${miss.length - 1} more`) : st.text}</div>
        </div>
        <div className="min-w-0 break-words text-[0.875rem] text-muted max-md:hidden" data-setup-stand>{st.text}</div>
        <div className={cn('min-w-0 break-words text-[0.875rem] max-md:hidden', miss.length ? 'text-ink-2' : 'text-faint')} data-setup-missing={miss.join(',')}>{miss.length ? missWords(miss) : 'Nothing'}</div>
        <div className="flex items-center justify-end gap-3 text-[0.875rem]" data-setup-state>
          {/* pointed at: Ignore — nothing to set up on this one */}
          <button type="button" onClick={(e) => { e.stopPropagation(); ignoreSetup(j.id, true) }} className="rounded-full px-2.5 py-1 font-semibold text-muted opacity-0 transition hover:bg-wash hover:text-ink focus-visible:opacity-100 group-hover/row:opacity-100 max-md:hidden" title="Nothing to set up on this one. Off the list (Undo in the pop-up)" data-setup-ignore={j.id}>Ignore</button>
          {/* (a phone: the line is the button — only a set-up one says so, with its check) */}
          <span className={cn('inline-flex items-center gap-1 whitespace-nowrap', left.k === 'set' ? 'font-medium text-[#248a3d]' : 'font-semibold text-ink max-md:hidden')} data-setup-fix={left.k}>{left.k === 'set' && <Check className="h-3.5 w-3.5" strokeWidth={3} />}<span className={left.k === 'set' ? 'max-md:hidden' : undefined}>{left.text}</span></span>
          <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
        </div>
      </div>
    )
  }
  return (
    <Page
      title="Set up projects"
      sub="The basics for each project, once. Tap one to set it up. Nothing to set up? Ignore it."
      actions={<>
        {/* (Dec 7) every project with no scope yet: from its estimate in QuickBooks (the real app, connected) */}
        {/* (Dec 9) QuickBooks' jobs, one an address — the ones going come in here to be set up */}
        <QbJobsButton />
        <QbScopesButton />
        {setN < jobs.length && <Button variant="primary" icon={<ListChecks />} onClick={() => s.open({ t: 'catchup', all: true })} data-setup-go>Go through them</Button>}
        {/* (Dec 24) the rest under ···: every project's address from Google Maps; the papers for any of them (or dropped
            anywhere on the page) */}
        <PageMore label="More for setting up" items={[addrN > 0 && { label: `Addresses · ${addrN}`, hint: 'From Google Maps', icon: <MapPin className="h-4 w-4" />, onSelect: () => s.open({ t: 'addresses' }), mark: 'data-setup-addresses', markValue: String(addrN) }, { label: 'Add papers', hint: 'Estimates, tile paperwork, plans', icon: <Upload className="h-4 w-4" />, onSelect: () => pickRef.current?.click(), mark: 'data-setup-add-papers' }]} />
        <input ref={pickRef} type="file" multiple hidden onChange={(e) => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) addPapers(f) }} data-setup-pick />
      </>}
      top={
        <div className="flex items-center gap-3 text-[0.9375rem]" data-setup-progress>
          <span className="font-semibold text-ink tnum" data-setup-count>{setN} of {jobs.length} set up</span>
          <span className="h-2 w-48 overflow-hidden rounded-full bg-wash-3 max-sm:w-24" aria-hidden><span className="block h-full rounded-full bg-[#248a3d] transition-[width]" style={{ width: `${pct}%` }} /></span>
        </div>
      }
    >
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-[90] flex items-center justify-center bg-[rgba(0,113,227,.08)] p-6" data-page-drop>
          <div className="rounded-[1.25rem] border-[1.5px] border-dashed border-brand-400 bg-pure px-8 py-6 text-center shadow-[0_1.5rem_4rem_-1.5rem_rgba(16,24,40,.35)]">
            <div className="text-[1.125rem] font-semibold text-ink">Let go to add the papers</div>
            <div className="mt-1 text-[0.875rem] text-muted">Each one goes to the project its name says</div>
          </div>
        </div>
      )}
      <div data-setup-list>
        {jobs.length > 0 && (
          <div className={cn(HEAD_ROW, 'grid gap-x-6 px-5', ROW_GRID, STICKY_HEAD, 'max-md:hidden')} data-list-head data-subrow>
            <span>Project</span><span>Where it stands</span><span>Still missing</span><span className="text-right">Set up</span>
          </div>
        )}
        <div className="[&>[data-setup-row]:first-child]:border-t-0">{jobs.map(row)}</div>
        {!jobs.length && <EmptyState icon={<Check />} title="Nothing to set up" sub="Projects that are going show here to be set up." />}
        {/* ignored: one quiet line, open it to bring one back */}
        {ignored.length > 0 && (
          <div className="border-t border-line-2" data-setup-ignored={ignored.length}>
            <button type="button" onClick={() => setShowIgnored((x) => !x)} className="flex min-h-11 w-full items-center gap-2 px-5 text-left text-[0.875rem] text-muted transition hover:text-ink max-md:px-4" aria-expanded={showIgnored} data-setup-ignored-toggle>
              <span className="font-semibold text-ink-2">{ignored.length} ignored</span><span>{showIgnored ? 'Hide' : 'Show'}</span>
            </button>
            {showIgnored && ignored.map((j) => (
              <div key={j.id} className={cn('grid min-h-[3rem] items-center gap-x-6 border-t border-line-2 px-5 py-2 max-md:gap-x-3 max-md:px-4', ROW_GRID)} data-setup-ignored-row={j.id}>
                <div className="min-w-0 break-words text-[0.9375rem] text-muted">{j.name}</div>
                <div className="min-w-0 break-words text-[0.875rem] text-muted max-md:hidden">{standOf(s, j).text}</div>
                <div className="max-md:hidden" />
                <div className="flex justify-end"><Button size="sm" onClick={() => ignoreSetup(j.id, false)} data-setup-bring-back={j.id}>Bring back</Button></div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Page>
  )
}
