/* (Dec 24, Jacob: "If I go to a project, I uploaded the wrong estimate… how do I delete the whole thing? It's not good.
 * Square footage, the whole thing is no good… I don't want to delete manual whatever") Remove this estimate: the file,
 * and what it put in the scope — the rooms and the walls and floors it added, the square feet it gave. What was typed in
 * by hand stays, and so does anything the crew started. One Undo.
 * An estimate that came in before Tile OS marked what each paper puts in (Dec 24): it can't tell its square feet from
 * the rest, so it asks — clear the square feet on every wall and floor (the rooms, walls, floors and tiles stay; then
 * the right estimate fills them in), or just the file. */
import { askDelete } from '@/tileos/components/ui/sure'
import * as React from 'react'
import { Trash2 } from 'lucide-react'
import { useStore, addHist, meOf, recalc, type Store } from '@/tileos/store'
import { Modal } from '@/tileos/components/ui/overlay'
import { Button } from '@/tileos/components/ui/core'
import { REAL } from '@/tileos/lib/save'
import { removeFile } from '@/tileos/lib/files'
import type { Room, Surface, FileRec } from '@/tileos/data/jobs'

/** the crew is on it: never taken out, its square feet never cleared (the crew is measured against them) */
const started = (x: Surface) => (x.pct || 0) > 0 || !!x.tiledOn || !!x.groutedOn || x.state === 'done'

export type PaperPut = { rooms: string[]; walls: number; filled: number; sf: number; started: number }
/** what a paper put in that's still there (and not started) */
export function paperPut(rooms: Room[], src: string): PaperPut {
  const out: PaperPut = { rooms: [], walls: 0, filled: 0, sf: 0, started: 0 }
  for (const r of rooms) {
    for (const x of r.surfaces) {
      const mine = x.src === src, gave = x.sfSrc === src && !!x.sf
      if (!mine && !gave) continue
      if (started(x)) { out.started++; continue }
      if (mine) out.walls++
      else out.filled++
      if (x.sfSrc === src && x.sf) out.sf += x.sf
    }
    if (r.src === src && r.surfaces.every((x) => x.src === src && !started(x))) out.rooms.push(r.name)
  }
  out.sf = Math.round(out.sf)
  return out
}
const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`
/** "2 rooms, 6 walls and floors, the square feet on 3 more (412 SF)" */
export function putWords(p: PaperPut): string {
  return [
    p.rooms.length ? n(p.rooms.length, 'room', 'rooms') : '',
    p.walls ? n(p.walls, 'wall or floor', 'walls and floors') : '',
    p.filled ? `the square feet on ${p.walls ? `${p.filled} more` : n(p.filled, 'wall or floor', 'walls and floors')}` : '',
  ].filter(Boolean).join(', ') + (p.sf ? ` (${p.sf.toLocaleString('en-US')} SF)` : '')
}

/** square feet that aren't started, on the whole project — what "clear them all" clears */
const clearable = (rooms: Room[]) => rooms.reduce((k, r) => k + r.surfaces.filter((x) => x.sf && !started(x)).length, 0)

/** the file off the project and out of storage, with what it put in (how: 'put'), or every square foot not started
 *  cleared (how: 'clear', an estimate from before the marks), or just the file — one commit, one Undo */
export function takeOutPaper(fileId: string, how: 'put' | 'clear' | 'file') {
  const s0 = useStore.getState()
  const f = s0.files.find((x) => x.id === fileId)
  if (!f) return
  if (how === 'file') { void removeFile(f); return }
  const me = meOf(s0.role)
  let said = ''
  s0.commit((st) => {
    const rooms = st.rooms[f.jobId] || []
    const touched = new Set<string>()
    if (how === 'put' && f.src) {
      const p = paperPut(rooms, f.src)
      said = putWords(p)
      for (const r of rooms) {
        const before = r.surfaces.length
        r.surfaces = r.surfaces.filter((x) => !(x.src === f.src && !started(x)))
        r.surfaces.forEach((x) => { if (x.sfSrc === f.src && !started(x)) { delete x.sf; delete x.sfSrc; touched.add(r.name) } })
        if (r.surfaces.length !== before) touched.add(r.name)
      }
      st.rooms[f.jobId] = rooms.filter((r) => !(r.src === f.src && !r.surfaces.length && p.rooms.includes(r.name)))
    } else if (how === 'clear') {
      let k = 0, sf = 0
      rooms.forEach((r) => r.surfaces.forEach((x) => { if (x.sf && !started(x)) { k++; sf += x.sf; delete x.sf; delete x.sfSrc; touched.add(r.name) } }))
      said = `the square feet on ${n(k, 'wall or floor', 'walls and floors')}${sf ? ` (${Math.round(sf).toLocaleString('en-US')} SF)` : ''}`
    }
    recalc(st, f.jobId, [...touched])
    st.files = st.files.filter((x) => x.id !== f.id)
    addHist(st, f.jobId, { who: me, kind: 'setup', title: `Estimate removed · ${f.name}`, detail: said ? `Taken out with it: ${said}` : undefined })
  }, 'Estimate removed', { sub: said ? `Taken out with it: ${said}.` : undefined })
  /* out of storage too (a mistake is put back with Undo while the record is kept; the file itself goes) */
  if (f.path && REAL.files) void REAL.files.remove(f.path).catch(() => undefined)
}

/** Remove this estimate: what it takes out, said before it's done */
export function TakeOutModal({ fileId, level }: { fileId: string; level: number }) {
  const s = useStore()
  const f = s.files.find((x) => x.id === fileId)
  React.useEffect(() => { if (!f) s.close() }, [f]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!f) return null
  const rooms = s.rooms[f.jobId] || []
  const p = f.src ? paperPut(rooms, f.src) : null
  const has = !!p && (p.rooms.length > 0 || p.walls > 0 || p.filled > 0)
  const all = clearable(rooms)
  const go = (how: 'put' | 'clear' | 'file') => { s.close(); takeOutPaper(f.id, how) }
  const footer = has
    ? <><Button onClick={() => go('file')} data-takeout-file>Just the file</Button><div className="ml-auto" aria-hidden /><Button variant="danger" icon={<Trash2 />} onClick={() => go('put')} data-takeout-put>Delete it and what it filled in</Button></>
    : !f.src && all > 0
    ? <><Button onClick={() => go('file')} data-takeout-file>Just the file</Button><div className="ml-auto" aria-hidden /><Button variant="danger" icon={<Trash2 />} onClick={() => go('clear')} data-takeout-clear>Delete it and clear the square feet</Button></>
    : <><div className="ml-auto" aria-hidden /><Button variant="danger" icon={<Trash2 />} onClick={() => go('file')} data-takeout-file>Delete</Button></>
  return (
    <Modal level={level} size="sm" onClose={s.close} title="Delete this estimate?" sub={f.name} footer={footer}>
      <div className="flex flex-col gap-3 text-[0.9375rem] leading-relaxed text-ink-2" data-takeout={has ? 'put' : !f.src && all > 0 ? 'clear' : 'file'}>
        {has ? (
          <>
            <p data-takeout-says>It takes out what it put in the scope: {putWords(p!)}.</p>
            <p className="text-muted">What was typed in by hand stays{p!.started ? `, and so do ${n(p!.started, 'wall or floor', 'walls and floors')} the crew started` : ''}.</p>
          </>
        ) : !f.src && all > 0 ? (
          <>
            <p data-takeout-says>Tile OS can’t tell which square feet came from this estimate. It came in before Tile OS kept track.</p>
            <p className="text-muted">Clear the square feet on all {n(all, 'wall or floor', 'walls and floors')}: the rooms, walls, floors and tiles stay. Then add the right estimate and it fills them in.</p>
          </>
        ) : (
          <p data-takeout-says>{f.src ? 'Nothing it put in is left in the scope. Just the file goes.' : 'The file goes. The scope stays as it is.'}</p>
        )}
      </div>
    </Modal>
  )
}

/** a project file's Remove: an estimate asks what goes with it; anything else just goes */
export function removeProjectFile(s: Store, f: FileRec) {
  if (f.doc === 'Estimate') s.open({ t: 'takeout', fileId: f.id })
  else askDelete('Delete this file?', () => void removeFile(f), f.name)
}
