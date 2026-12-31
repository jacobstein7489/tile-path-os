/* (Dec 29, 10:51, Jacob: "I want to see what it looks like on his end… it's like a funny link. You don't see what's going on")
 * A message of ours, the way it is on their phone: the words, and the button that opens our page (tap it here: what he sees).
 * And how far it got, as WhatsApp says it: on its way, sent, delivered, read, or that it didn't go and why */
import { SquareArrowOutUpRight } from 'lucide-react'
import { useStore, meOf, clockNow, NOW, type Store } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { showPop } from '@/tileos/lib/pop'
import type { Notice } from '@/tileos/data/work'
import { pageOf, splitPage, type OurPage } from '@/lib/walink'

const S = () => useStore.getState()
const STEP: Record<string, number> = { sent: 1, delivered: 2, read: 3, failed: 4 }
const WORD: Record<string, string> = { sent: 'Sent', delivered: 'Delivered', read: 'Read' }
const ten = (p?: string) => (p || '').replace(/\D/g, '').slice(-10)
const hour = (iso?: string) => { const d = new Date(iso || ''); return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) }

/** its words without the address, and the page its button opens */
export function linePage(n: Notice): { words: string; page: OurPage | null } {
  const got = splitPage(n.wa?.body || '')
  return n.wa?.page ? { words: got.words, page: pageOf(n.wa.page) } : got
}
/** how far it got, beside its time. One from before this, with no word from WhatsApp: only its time */
export function lineState(n: Notice): string {
  const w = n.wa
  if (!w?.echo || w.failed) return ''
  if (w.waiting) return 'Goes when they reply'
  if (w.state && WORD[w.state]) return WORD[w.state]
  return w.sid ? (Date.now() - Date.parse(w.at || '') < 120_000 ? 'On its way' : 'Not confirmed yet') : ''
}

/** what they see when they tap it */
export function openLine(n: Notice, page: OurPage) {
  const s = S()
  if ((page.kind === 'po' || page.kind === 'check') && s.ipos.some((p) => p.id === page.id)) s.open({ t: 'hispage', id: page.id, as: page.kind, line: n.id })
  else if (page.kind === 'ask' && s.asks.some((a) => a.id === page.id)) s.open({ t: 'hispage', ask: page.id, crew: page.crew, line: n.id })
  else window.open(page.url, '_blank', 'noopener')
}
export function LineButton({ n, page, ours }: { n: Notice; page: OurPage; ours: boolean }) {
  return (
    <button type="button" onClick={() => openLine(n, page)} data-wa-page={page.kind}
      className={cn('-mx-3 mt-2 flex w-[calc(100%+1.5rem)] items-center justify-center gap-2 border-t px-3 pb-1 pt-2.5 text-[0.9375rem] font-semibold transition', ours && !n.wa?.waiting ? 'border-white/25 text-white hover:bg-white/10' : 'border-brand-200 text-brand-700 hover:bg-brand-100/50')}>
      <SquareArrowOutUpRight className="h-4 w-4" />{page.button}
    </button>
  )
}

/** the last message about a PO: to whoever approves it, or his own */
export function poLine(s: Pick<Store, 'notices'>, id: string, kind: 'po' | 'check'): Notice | undefined {
  return s.notices.filter((n) => { const p = n.wa?.echo ? linePage(n).page : null; return p?.kind === kind && p.id === id }).sort((a, b) => Date.parse(b.wa!.at || '') - Date.parse(a.wa!.at || ''))[0]
}
/** in a few words, for the PO's own window: "Opened 10:52 AM" (his page), "Sent on WhatsApp 10:50 AM" (by hand), "Read 10:50 AM" */
export function poGot(s: Pick<Store, 'notices' | 'ipos'>, id: string, kind: 'po' | 'check'): string {
  const p = s.ipos.find((x) => x.id === id), on = kind === 'check' ? p?.check : p, seen = kind === 'check' ? p?.check?.seen : p?.seen?.rev === (p?.rev || 1) ? p?.seen?.at : undefined
  if (seen) return `Opened ${hour(seen)}`
  if (on?.mine) return `${on.by?.includes('text') ? 'Texted' : 'Sent on WhatsApp'} ${hour(on.mine)}`
  const n = poLine(s, id, kind), at = n?.wa?.state && !n.wa.failed ? ` ${hour(n.wa.stateAt)}` : ''
  return !n ? '' : n.wa!.waiting ? 'Goes when he answers the office' : `${lineState(n)}${at}`.trim()
}

/** it isn't with him: WhatsApp said no, it waits for his answer, or it has to go from Jacob's own (yes). Sent to whoever approves it a
 *  few minutes ago, and nothing says he has it (maybe) */
export function poStuck(s: Pick<Store, 'notices' | 'ipos'>, id: string, kind: 'po' | 'check'): 'yes' | 'maybe' | '' {
  const p = s.ipos.find((x) => x.id === id), on = kind === 'check' ? p?.check : p, w = poLine(s, id, kind)?.wa
  if (!p || !on || on.mine || (kind === 'check' ? p.check?.seen : p.seen?.rev === (p.rev || 1))) return ''
  if (on.own || on.missed || w?.waiting || w?.failed) return 'yes'
  if (kind === 'po' || ['delivered', 'read'].includes(w?.state || '')) return ''
  return Date.now() - Date.parse(p.check?.at || '') > 3 * 60_000 ? 'maybe' : ''
}

/* ---------------- asked for, and taken ---------------- */
const lineOf = (s: Pick<Store, 'notices'>, sid: string) => s.notices.find((n) => n.wa?.sid === sid)
/** how far these got, put on their lines. WhatsApp's own reports come by themselves; this is for the ones not told yet */
export async function askStates(ids: string[]): Promise<void> {
  const want = ids.filter((id) => { const w = lineOf(S(), id)?.wa; return !!w && (STEP[w.state || ''] || 0) < 3 })
  if (!want.length || !REAL.waHow) return
  const got = await REAL.waHow(want)
  const more = Object.entries(got).filter(([id, g]) => (STEP[g.state] || 0) > (STEP[lineOf(S(), id)?.wa?.state || ''] || 0))
  if (more.length) S().commit((x) => { more.forEach(([id, g]) => { const n = lineOf(x, id); if (!n?.wa) return; n.wa.state = g.state as 'sent'; n.wa.stateAt = g.at; if (g.state === 'failed') { n.wa.failed = g.why || 'WhatsApp didn’t say why.'; n.unread = true } }) }, undefined, { undo: false })
}
/** just sent: asked a few times, till WhatsApp says */
export function follow(sid?: string) {
  if (sid && REAL.waHow) [4_000, 15_000, 60_000].forEach((ms) => setTimeout(() => void askStates([sid]), ms))
}

/** one that didn't go after all: said once, to whoever sent it. About a PO, and he doesn't have it by email either: the PO says so */
export function takeStates() {
  const s0 = S()
  if (!['owner', 'pm', 'office'].includes(s0.role)) return
  /* (before today) "please reply to this message" went, and the PO waits behind it: he doesn't have it */
  const openOf = (s: Pick<Store, 'ipos'>, page: OurPage | null) => { const p = page?.id ? s.ipos.find((x) => x.id === page.id) : undefined, on = page?.kind === 'check' ? p?.check : page?.kind === 'po' ? p : undefined; return p && on && !on.own && !on.mine && (page!.kind === 'check' ? p.check!.ok === undefined && !p.check!.seen : p.status === 'Sent' && !p.seen) ? on : undefined }
  const behind = s0.notices.filter((n) => n.wa?.waiting && openOf(s0, linePage(n).page))
  if (behind.length) s0.commit((s) => behind.forEach((n) => { const on = openOf(s, linePage(n).page); if (on) { on.own = true; on.by = (on.by || []).filter((x) => x !== 'WhatsApp') } }), undefined, { undo: false })
  for (const n0 of s0.notices.filter((n) => n.wa?.state === 'failed' && !n.wa.told)) {
    const w0 = n0.wa!, why = w0.failed || 'WhatsApp didn’t say why.', late = Date.now() - Date.parse(w0.at || '') > 3600_000
    /* "please reply" didn't reach him: what waits behind it won't go either */
    const page = linePage(n0).page || (w0.form === 'reply' ? s0.notices.filter((n) => n.wa?.waiting && ten(n.wa.from) === ten(w0.from)).map((n) => linePage(n).page).find(Boolean) : null) || null
    s0.commit((s) => {
      const n = s.notices.find((x) => x.id === n0.id)
      if (!n?.wa) return
      n.wa.told = true
      const p = page?.id ? s.ipos.find((x) => x.id === page.id) : undefined
      if (!p) return
      const c = page!.kind === 'check' ? p.check : undefined, open = page!.kind === 'check' ? !!c && c.ok === undefined : p.status === 'Sent'
      if (!open) return
      p.log.push({ date: NOW, time: clockNow(), who: 'system', text: `WhatsApp didn’t reach ${c ? c.who : 'him'}. ${why}` })
      const on = c || p
      on.by = (on.by || []).filter((x) => x !== 'WhatsApp'); on.own = true
      if (!on.by.length) on.missed = why.replace(/\.$/, '')
    }, undefined, { undo: false })
    if (!late && w0.by === meOf(s0.role)) showPop({ title: page?.id ? 'It didn’t get there on WhatsApp' : 'A WhatsApp didn’t go', sub: page?.id ? `${why} Open the PO and send it again.` : why, tone: 'warn' })
  }
}
