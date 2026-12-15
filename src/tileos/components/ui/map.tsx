/* (Dec 14) A map: the streets (OpenStreetMap's, credited in the corner) in quiet grays, so the pins are what you see;
 * pins close together show as one round count (tap it: closer). Drag to move; pinch, the wheel, a double tap or + −
 * to zoom. No library: the streets are pictures in a grid, the pins are buttons. */
import * as React from 'react'
import { Minus, Plus, Maximize2, LocateFixed } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'

export type LatLng = { lat: number; lng: number }
export type MapDot = LatLng & { id: string; color: string; title: string }
export type MapView = LatLng & { z: number }
export type MapHandle = {
  /** show these (all of them, a margin around) */
  fit: (pts: LatLng[]) => void
  /** what's on the screen now: its corners */
  bounds: () => { n: number; s: number; e: number; w: number } | null
  /** (Dec 15) go to this spot, this close */
  show: (v: MapView) => void
}

const T = 256
const MINZ = 3
const MAXZ = 18
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** a spot → pixels on the whole world's map at that zoom (Web Mercator, the way every web map draws) */
export function project(lat: number, lng: number, z: number) {
  const size = T * 2 ** z
  const sin = Math.sin((clamp(lat, -85.05112878, 85.05112878) * Math.PI) / 180)
  return { x: ((lng + 180) / 360) * size, y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size }
}
export function unproject(x: number, y: number, z: number): LatLng {
  const size = T * 2 ** z
  const n = Math.PI - (2 * Math.PI * y) / size
  return { lat: (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), lng: (x / size) * 360 - 180 }
}
/** the view that shows all of these, a margin around (one: close up) */
export function fitView(pts: LatLng[], w: number, h: number, pad = 44): MapView {
  if (!pts.length) return { lat: 40.06, lng: -74.4, z: 8 }
  if (pts.length === 1) return { ...pts[0], z: 15 }
  const ps = pts.map((p) => project(p.lat, p.lng, 0))
  const minX = Math.min(...ps.map((p) => p.x)), maxX = Math.max(...ps.map((p) => p.x))
  const minY = Math.min(...ps.map((p) => p.y)), maxY = Math.max(...ps.map((p) => p.y))
  const zx = Math.log2(Math.max(1, w - 2 * pad) / Math.max(maxX - minX, 1e-9))
  const zy = Math.log2(Math.max(1, h - 2 * pad) / Math.max(maxY - minY, 1e-9))
  return { ...unproject((minX + maxX) / 2, (minY + maxY) / 2, 0), z: clamp(Math.min(zx, zy), MINZ, 16) }
}

type Props = {
  dots: MapDot[]
  /** the pin that's open: drawn bigger, on top */
  picked?: string | null
  onPick: (id: string | null) => void
  /** where it opens: all the pins (again when this changes) */
  fitKey?: string
  className?: string
  /** over the map, top left (what's on it) */
  children?: React.ReactNode
  /** it moved or zoomed (read what's on the screen with bounds()) */
  onView?: () => void
  /** (Dec 15) where you are: a blue dot (not a pin) */
  me?: LatLng | null
  /** the button to go to where you are */
  onLocate?: () => void
  /** where it opens, when it isn't all the pins */
  start?: MapView | null
}
export const SlippyMap = React.forwardRef<MapHandle, Props>(function SlippyMap({ dots, picked, onPick, fitKey, className, children, onView, me, onLocate, start }, ref) {
  const box = React.useRef<HTMLDivElement>(null)
  const [size, setSize] = React.useState({ w: 0, h: 0 })
  const [view, setView] = React.useState<MapView | null>(null)
  const viewRef = React.useRef<MapView | null>(null)
  viewRef.current = view
  const told = React.useRef(onView)
  told.current = onView
  React.useEffect(() => { if (view) told.current?.() }, [view])
  React.useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  /* opens on all the pins (and again when what's on it changes) */
  const ready = size.w > 0 && size.h > 0
  React.useEffect(() => { if (ready) setView(start || fitView(dots, size.w, size.h)) }, [fitKey, ready]) // eslint-disable-line react-hooks/exhaustive-deps
  const toGeo = (px: number, py: number, v: MapView) => { const c = project(v.lat, v.lng, v.z); return unproject(c.x + px - size.w / 2, c.y + py - size.h / 2, v.z) }
  /** zoom to z, the spot under (px, py) staying put */
  const zoomAt = (v: MapView, z: number, px: number, py: number): MapView => {
    const nz = clamp(z, MINZ, MAXZ)
    const g = toGeo(px, py, v)
    const p = project(g.lat, g.lng, nz)
    return { ...unproject(p.x - (px - size.w / 2), p.y - (py - size.h / 2), nz), z: nz }
  }
  React.useImperativeHandle(ref, () => ({
    fit: (pts) => { if (size.w && size.h) setView(fitView(pts, size.w, size.h, 56)) },
    show: (v) => setView({ ...v, z: clamp(v.z, MINZ, MAXZ) }),
    bounds: () => {
      const v = viewRef.current
      if (!v || !size.w) return null
      const a = toGeo(0, 0, v), b = toGeo(size.w, size.h, v)
      return { n: a.lat, w: a.lng, s: b.lat, e: b.lng }
    },
  }), [size.w, size.h]) // eslint-disable-line react-hooks/exhaustive-deps

  /* moving it: one finger (or the mouse) drags; two fingers pinch. A drag isn't a tap on a pin */
  const ptrs = React.useRef(new Map<number, { x: number; y: number }>())
  const anchor = React.useRef<{ v: MapView; pts: { x: number; y: number }[] } | null>(null)
  const dragging = React.useRef(false)
  const travel = React.useRef(0)
  const local = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const begin = () => { anchor.current = viewRef.current ? { v: viewRef.current, pts: [...ptrs.current.values()] } : null }
  const onDown = (e: React.PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    ptrs.current.set(e.pointerId, local(e))
    if (ptrs.current.size === 1) { travel.current = 0; dragging.current = false }
    begin()
  }
  const onMove = (e: React.PointerEvent) => {
    if (!ptrs.current.has(e.pointerId) || !anchor.current) return
    const was = ptrs.current.get(e.pointerId)!
    const now = local(e)
    travel.current += Math.abs(now.x - was.x) + Math.abs(now.y - was.y)
    ptrs.current.set(e.pointerId, now)
    if (!dragging.current && (travel.current > 5 || ptrs.current.size > 1)) {
      dragging.current = true
      try { box.current?.setPointerCapture(e.pointerId) } catch { /* fine */ }
    }
    if (!dragging.current) return
    const a = anchor.current
    const pts = [...ptrs.current.values()]
    if (pts.length === 1 && a.pts.length === 1) {
      const c = project(a.v.lat, a.v.lng, a.v.z)
      setView({ ...unproject(c.x - (pts[0].x - a.pts[0].x), c.y - (pts[0].y - a.pts[0].y), a.v.z), z: a.v.z })
    } else if (pts.length >= 2 && a.pts.length >= 2) {
      const d0 = Math.hypot(a.pts[0].x - a.pts[1].x, a.pts[0].y - a.pts[1].y) || 1
      const d1 = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1
      const m0 = { x: (a.pts[0].x + a.pts[1].x) / 2, y: (a.pts[0].y + a.pts[1].y) / 2 }
      const m1 = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 }
      const z = clamp(a.v.z + Math.log2(d1 / d0), MINZ, MAXZ)
      const g = toGeo(m0.x, m0.y, a.v)
      const p = project(g.lat, g.lng, z)
      setView({ ...unproject(p.x - (m1.x - size.w / 2), p.y - (m1.y - size.h / 2), z), z })
    }
  }
  const onUp = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId)
    begin()
  }
  /* the wheel zooms where the mouse is (the page doesn't scroll under it) */
  React.useEffect(() => {
    const el = box.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      const v = viewRef.current
      if (!v) return
      e.preventDefault()
      const r = el.getBoundingClientRect()
      setView(zoomAt(v, v.z - e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0022), e.clientX - r.left, e.clientY - r.top))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [size.w, size.h]) // eslint-disable-line react-hooks/exhaustive-deps
  /* a tap that wasn't a drag, on the map itself: the open pin closes */
  const tapMap = (e: React.MouseEvent) => { if (!dragging.current && e.target === e.currentTarget) onPick(null) }
  const step = (d: number) => { const v = viewRef.current; if (v) setView(zoomAt(v, Math.round(v.z) + d, size.w / 2, size.h / 2)) }

  /* the streets: pictures at the nearest whole zoom, stretched a little between them */
  const tiles: { key: string; src: string; left: number; top: number; px: number }[] = []
  if (view && ready) {
    const tz = clamp(Math.round(view.z), MINZ, MAXZ)
    const sc = 2 ** (view.z - tz)
    const c = project(view.lat, view.lng, tz)
    const n = 2 ** tz
    const x0 = Math.floor((c.x - size.w / 2 / sc) / T), x1 = Math.floor((c.x + size.w / 2 / sc) / T)
    const y0 = Math.max(0, Math.floor((c.y - size.h / 2 / sc) / T)), y1 = Math.min(n - 1, Math.floor((c.y + size.h / 2 / sc) / T))
    for (let tx = x0; tx <= x1; tx++) for (let ty = y0; ty <= y1; ty++) {
      tiles.push({ key: `${tz}/${tx}/${ty}`, src: `https://tile.openstreetmap.org/${tz}/${((tx % n) + n) % n}/${ty}.png`, left: (tx * T - c.x) * sc + size.w / 2, top: (ty * T - c.y) * sc + size.h / 2, px: T * sc })
    }
  }
  /* the pins: close ones (under 40 px apart, zoomed out) as one count */
  type Shown = { key: string; x: number; y: number; dots: MapDot[] }
  const shown: Shown[] = []
  if (view && ready) {
    const c = project(view.lat, view.lng, view.z)
    const cells = new Map<string, Shown>()
    const CELL = view.z >= 16 ? 0 : 40
    for (const d of dots) {
      const p = project(d.lat, d.lng, view.z)
      const x = p.x - c.x + size.w / 2
      const y = p.y - c.y + size.h / 2
      if (x < -40 || y < -40 || x > size.w + 40 || y > size.h + 40) continue
      const k = CELL && d.id !== picked ? `${Math.floor(p.x / CELL)}:${Math.floor(p.y / CELL)}` : `d:${d.id}`
      const g = cells.get(k)
      if (g) { g.dots.push(d); g.x += x; g.y += y } else cells.set(k, { key: k, x, y, dots: [d] })
    }
    cells.forEach((g) => { g.x /= g.dots.length; g.y /= g.dots.length; shown.push(g) })
    shown.sort((a, b) => (a.dots.some((d) => d.id === picked) ? 1 : 0) - (b.dots.some((d) => d.id === picked) ? 1 : 0) || a.y - b.y)
  }
  const openGroup = (g: Shown) => {
    const v = viewRef.current
    if (!v) return
    const same = g.dots.every((d) => Math.abs(d.lat - g.dots[0].lat) < 1e-5 && Math.abs(d.lng - g.dots[0].lng) < 1e-5)
    if (same || v.z >= 15.5) { setView(zoomAt(v, v.z + 2, g.x, g.y)); return }
    setView(fitView(g.dots, size.w, size.h, 64))
  }

  return (
    <div
      ref={box}
      className={cn('relative touch-none select-none overflow-hidden bg-[#eeece7]', className)}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onClick={tapMap}
      onDoubleClick={(e) => { const v = viewRef.current; if (!v) return; const p = local(e); setView(zoomAt(v, v.z + 1, p.x, p.y)) }}
      data-map
      data-map-z={view ? view.z.toFixed(2) : ''}
      data-map-at={view ? `${view.lat.toFixed(4)},${view.lng.toFixed(4)}` : ''}
    >
      {/* the streets, in quiet grays (one filter for all of them) */}
      <div className="pointer-events-none absolute inset-0 [filter:saturate(0.12)_contrast(0.94)_brightness(1.05)]" aria-hidden>
        {tiles.map((t) => <img key={t.key} src={t.src} alt="" draggable={false} decoding="async" className="absolute max-w-none" style={{ left: t.left, top: t.top, width: t.px + 0.5, height: t.px + 0.5 }} />)}
      </div>
      {shown.map((g) => {
        if (g.dots.length === 1) {
          const d = g.dots[0]
          const on = d.id === picked
          return (
            <button
              key={g.key}
              type="button"
              title={d.title}
              aria-label={d.title}
              onClick={(e) => { e.stopPropagation(); if (!dragging.current) onPick(on ? null : d.id) }}
              className="absolute z-[2] flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center outline-none"
              style={{ left: g.x, top: g.y, zIndex: on ? 4 : 2 }}
              data-map-dot={d.id}
            >
              <span className={cn('block rounded-full border-2 border-white shadow-[0_1px_3px_rgba(35,34,30,.45)] transition-transform', on ? 'h-[1.125rem] w-[1.125rem] ring-2 ring-ink' : 'h-3.5 w-3.5')} style={{ background: d.color }} />
            </button>
          )
        }
        const colors = Array.from(new Set(g.dots.map((d) => d.color)))
        const big = g.dots.length >= 100 ? 'h-11 min-w-11 text-[0.75rem]' : g.dots.length >= 10 ? 'h-9 min-w-9 text-[0.75rem]' : 'h-7 min-w-7 text-[0.6875rem]'
        return (
          <button
            key={g.key}
            type="button"
            aria-label={`${g.dots.length} here: closer`}
            onClick={(e) => { e.stopPropagation(); if (!dragging.current) openGroup(g) }}
            className={cn('absolute z-[3] flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white px-1.5 font-semibold tabular-nums text-white shadow-[0_1px_4px_rgba(35,34,30,.4)] outline-none', big)}
            style={{ left: g.x, top: g.y, background: colors.length === 1 ? colors[0] : '#3d3a33' }}
            data-map-group={g.dots.length}
          >
            {g.dots.length}
          </button>
        )
      })}
      {/* where you are: a blue dot with a soft ring */}
      {me && view && ready && (() => {
        const c = project(view.lat, view.lng, view.z)
        const p = project(me.lat, me.lng, view.z)
        const x = p.x - c.x + size.w / 2, y = p.y - c.y + size.h / 2
        if (x < -20 || y < -20 || x > size.w + 20 || y > size.h + 20) return null
        return <span className="pointer-events-none absolute z-[1] h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[#1a73e8] shadow-[0_0_0_6px_rgba(26,115,232,.18),0_1px_3px_rgba(0,0,0,.35)]" style={{ left: x, top: y }} aria-label="You are here" data-map-me />
      })()}
      {children && <div className="pointer-events-none absolute left-3 top-3 z-[5] [&>*]:pointer-events-auto">{children}</div>}
      <div className="absolute right-3 top-3 z-[5] flex flex-col overflow-hidden rounded-xl border border-line bg-white shadow-[0_2px_8px_-4px_rgba(35,34,30,.3)]" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Closer" onClick={(e) => { e.stopPropagation(); step(1) }} className="flex h-9 w-9 items-center justify-center text-ink-2 hover:bg-wash"><Plus className="h-4 w-4" /></button>
        <button type="button" aria-label="Farther" onClick={(e) => { e.stopPropagation(); step(-1) }} className="flex h-9 w-9 items-center justify-center border-t border-line-2 text-ink-2 hover:bg-wash"><Minus className="h-4 w-4" /></button>
        <button type="button" aria-label="See them all" onClick={(e) => { e.stopPropagation(); if (size.w) setView(fitView(dots, size.w, size.h)) }} className="flex h-9 w-9 items-center justify-center border-t border-line-2 text-ink-2 hover:bg-wash" data-map-fit><Maximize2 className="h-3.5 w-3.5" /></button>
        {onLocate && <button type="button" aria-label="Where I am" onClick={(e) => { e.stopPropagation(); onLocate() }} className="flex h-9 w-9 items-center justify-center border-t border-line-2 text-[#1a73e8] hover:bg-wash" data-map-locate><LocateFixed className="h-4 w-4" /></button>}
      </div>
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" onPointerDown={(e) => e.stopPropagation()} className="absolute bottom-0 right-0 z-[5] rounded-tl-md bg-white/85 px-1.5 py-0.5 text-[0.625rem] text-muted">© OpenStreetMap</a>
    </div>
  )
})
