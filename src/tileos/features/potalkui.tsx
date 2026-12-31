/* (Dec 31, 12:10, Jacob: "we should have an AI that you can talk to, like do this, do that, and it adjusts instead of having to
 * manually bulk edit") One line at the foot of an installer's PO, right over its total: say it, or type it, and the lines change. Tap
 * the mic once and talk: it stops by itself when he does, and it's done. What it did is said right over it, with Undo (KeptBar), and
 * the total under it moves. Not clear: it asks one short thing back, and the next words are the answer. The words and the sums are
 * potalk's. The AI can't be reached: what was said stays in the box, and Bulk edit is one tap away */
import * as React from 'react'
import { ArrowUp, Check, Mic, X } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { REAL } from '@/tileos/lib/save'
import { useSmall } from '@/tileos/lib/phone'
import { IN_FRAME, openOwnTab, useVoice } from '@/tileos/components/ui/voice'
import { NO_SUGGEST } from '@/tileos/components/ui/core'
import { addSaid } from '@/tileos/components/ui/mic'
import { Helper } from './helper'
import { doTalk, readTalk, talkHint, talkPrompt, type Heard, type TalkDone, type TalkOn, type Turn } from './potalk'

/** there's an AI to talk to (the real app) */
export const talks = () => !!REAL.ai
const ROUND = 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full outline-none transition active:scale-95 focus-visible:ring-2 focus-visible:ring-brand-200 disabled:opacity-50'
const SORRY = 'I didn’t get that. Say it another way?'

export function PoTalk({ on, onDo, onUndo, onShow, onBulk }: {
  on: TalkOn; onDo: (d: TalkDone) => void
  /** back to before the last change (nothing to go back to: it says so) */ onUndo?: () => void
  /** its send window, or what he'll see */ onShow: (w: 'send' | 'check' | 'look') => void
  onBulk: () => void
}) {
  const [text, setText] = React.useState('')
  const [turns, setTurns] = React.useState<Turn[]>([])
  const [busy, setBusy] = React.useState(false)
  const [say, setSay] = React.useState(''), [err, setErr] = React.useState('')
  const small = useSmall()
  /* the lines as they are when the answer comes */
  const now = React.useRef({ on, onUndo, text, hearing: '', busy, turns })
  const abort = React.useRef<AbortController | null>(null), after = React.useRef(false), box = React.useRef<HTMLInputElement>(null)
  const hint = React.useMemo(() => talkHint(on), [on.rows.length, on.who]) // eslint-disable-line react-hooks/exhaustive-deps
  const mic = useVoice((t) => setText((x) => addSaid(x, t)), hint, { keep: true, pause: 1900, onDone: () => { after.current = true } })
  now.current = { on, onUndo, text, hearing: mic.hearing, busy, turns }
  React.useEffect(() => () => abort.current?.abort(), [])
  /* he's done talking: it goes a moment after the last words are in */
  React.useEffect(() => {
    if (!after.current || mic.on || mic.busy) return
    const t = window.setTimeout(() => { if (!after.current) return; after.current = false; void go(`${now.current.text} ${now.current.hearing}`) }, 500)
    return () => window.clearTimeout(t)
  }, [mic.on, mic.busy, mic.hearing, text]) // eslint-disable-line react-hooks/exhaustive-deps

  const go = async (words0: string) => {
    const words = words0.replace(/\s+/g, ' ').trim()
    if (!words || now.current.busy || !REAL.ai) return
    setBusy(true); setSay(''); setErr(''); setText(words)
    const ac = (abort.current = new AbortController())
    try {
      /* (the quick one that thinks a little: which lines were meant has to be right) */
      const raw = await REAL.ai(talkPrompt(now.current.on, now.current.turns, words), [], ac.signal, { walk: true })
      if (ac.signal.aborted) return
      let h: Heard
      try { h = readTalk(raw) } catch { h = { ops: [], ask: '', say: SORRY } }
      const back = h.ops.some((x) => x.op === 'undo'), rest = h.ops.filter((x) => x.op !== 'undo')
      if (back) { now.current.onUndo?.(); /* the lines as they were, on the screen again, before anything else */ await new Promise((r) => window.setTimeout(r, 60)) }
      const d = doTalk(now.current.on, rest)
      if (d.did) onDo(d)
      const said = h.ask || h.say || (back && !now.current.onUndo && !d.did ? 'There’s nothing to undo.' : d.missed && !d.did ? 'I don’t see that on this PO. Say it another way?' : !d.did && !d.show && !back ? SORRY : '')
      setSay(said)
      setTurns((l) => [...l, { me: true, text: words }, { me: false, text: [back && 'Undone.', d.did && `Done: ${d.did}`, said].filter(Boolean).join(' ') || 'Done.' }].slice(-8))
      setText('')
      if (d.show) onShow(d.show)
      if (!small) box.current?.focus({ preventScroll: true })
    } catch (e: any) {
      if (ac.signal.aborted || e?.code === 'cancelled') return
      setErr(e?.message ? String(e.message).replace(/\s*·\s*/g, '. ').replace(/\.$/, '') : 'I couldn’t reach the AI')
    } finally { if (!ac.signal.aborted) setBusy(false) }
  }
  const talk = () => { setErr(''); setText(''); after.current = false; mic.start() }
  const done = () => { after.current = true; mic.stop() }
  const drop = () => { after.current = false; mic.cancel(); setText('') }
  const shown = mic.on || mic.busy ? [text, mic.hearing].filter(Boolean).join(' ') : text
  const wait = busy || mic.busy
  const line = say || err || mic.err
  const like = small ? 'Tell me what to change' : 'Tell me what to change, like “floors at $4, no pay for the niches”'
  return (
    <div className={cn('mb-2 rounded-[0.875rem] border bg-white text-[0.9375rem] shadow-[0_0.625rem_1.75rem_-0.875rem_rgba(28,48,40,.45)] transition-colors focus-within:border-brand-300', mic.on ? 'border-brand-300' : 'border-line')} data-po-talk={mic.on ? 'listening' : wait ? 'busy' : 'idle'}>
      {line && !mic.on && (
        <div className="flex items-start gap-3 border-b border-line-2 px-4 py-2.5 leading-snug" role="status" data-talk-says={say ? 'say' : 'err'}>
          <span className={cn('min-w-0 flex-1 break-words', say ? 'text-ink' : 'text-warn-700')}>
            {say || err || mic.err}{err && '.'}
            {mic.err === IN_FRAME && !say && !err ? <button type="button" onClick={openOwnTab} className="ml-2 font-semibold text-brand-700 hover:underline">Open Tile OS in its own tab</button>
              : err && <button type="button" onClick={onBulk} className="ml-2 font-semibold text-brand-700 hover:underline" data-talk-bulk>Use Bulk edit</button>}
          </span>
          {say && <button type="button" onClick={() => setSay('')} aria-label="Close" className="-mr-1.5 -mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-faint hover:bg-wash hover:text-ink"><X className="h-3.5 w-3.5" /></button>}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); void go(text) }} className="flex min-h-12 items-center gap-2.5 py-1.5 pl-3 pr-1.5">
        <Helper size={26} still mood={wait ? 'thinking' : mic.on ? 'listening' : 'idle'} className="shrink-0" />
        <input {...NO_SUGGEST} ref={box} value={shown} readOnly={mic.on || wait} onChange={(e) => { if (!mic.on && !wait) { setText(e.target.value); if (err) setErr('') } }} enterKeyHint="send"
          placeholder={mic.on ? (mic.quiet ? 'I don’t hear anything. Is the mic on?' : 'Listening') : wait ? 'One second' : say && /\?$/.test(say) ? 'Your answer' : like} aria-label="Tell me what to change on this PO"
          className={cn('h-9 min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted', wait ? 'text-muted' : 'text-ink')} data-talk-text />
        {mic.on ? (
          <>
            <span className="flex h-5 shrink-0 items-center gap-[0.1875rem]" aria-hidden data-talk-level>{[0.6, 1, 0.75].map((k, i) => <span key={i} className={cn('block h-5 w-[0.1875rem] rounded-full bg-brand-500 transition-transform duration-75', !mic.metering && 'animate-pulse')} style={{ transform: `scaleY(${Math.max(0.18, Math.min(1, (mic.metering ? mic.level * 1.8 : 0.5) * k))})` }} />)}</span>
            <button type="button" onClick={drop} aria-label="Never mind" className={cn(ROUND, 'text-muted hover:bg-wash')} data-talk-drop><X className="h-4 w-4" /></button>
            <button type="button" onClick={done} aria-label="Done talking" className={cn(ROUND, 'bg-brand-600 text-white hover:bg-brand-700')} data-talk-done><Check className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.75} /></button>
          </>
        ) : wait ? (
          <span className="mr-2.5 flex shrink-0 gap-1" role="status" aria-label="One second">{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-500" style={{ animationDelay: `${i * 140}ms` }} />)}</span>
        ) : text.trim() || !mic.can ? (
          <button type="submit" disabled={!text.trim()} aria-label="Do it" className={cn(ROUND, 'bg-brand-600 text-white hover:bg-brand-700')} data-talk-go><ArrowUp className="h-[1.125rem] w-[1.125rem]" strokeWidth={2.5} /></button>
        ) : (
          <button type="button" onClick={talk} aria-label="Talk" title="Talk" className={cn(ROUND, 'bg-brand-600 text-white hover:bg-brand-700')} data-talk-mic><Mic className="h-[1.125rem] w-[1.125rem]" /></button>
        )}
      </form>
    </div>
  )
}
