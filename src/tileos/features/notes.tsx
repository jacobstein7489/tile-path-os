/* The notes on a task or a step — the same on both, at the same place in every window (under the white list): only when
 * someone wrote one. None yet: just "Add a note" (quiet words, no box) — tapped, the box opens to type in (or the mic,
 * to say it). With notes: their name, then what people wrote (never what the app did), newest first — who and when
 * under each — on white, the box to add one under them. A note is always the writer's own. (Dec 1: most of what
 * happens is in the flow itself — Told, Being fixed, a meeting set — so a note is only for what the flow doesn't say:
 * "Philip is on site tomorrow morning", "3 weeks lead time".) */
import * as React from 'react'
import { ArrowUp, PencilLine } from 'lucide-react'
import { Avatar, NO_SUGGEST } from '@/tileos/components/ui/core'
import { Mic, addSaid } from '@/tileos/components/ui/mic'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { TODAY, md } from '@/tileos/lib/today'
import { cn } from '@/tileos/lib/utils'

export type NoteLine = { date: string; who: string; text: string; time?: string }

export function Notes({ notes, onAdd, me, kind, className, focus }: {
  notes: NoteLine[]
  /** no box to add one when it's done */
  onAdd?: (text: string) => void
  /** opened to write one (a meeting's Add notes): the box ready to type in */
  focus?: boolean
  me: PersonKey
  /** the marks the checks look for: data-task-notes / data-step-notes … */
  kind: 'task' | 'step' | 'event'
  className?: string
}) {
  const [text, setText] = React.useState('')
  /* the box: open when there are notes already, when asked to write one, or once "Add a note" is tapped */
  const [open, setOpen] = React.useState(!!focus)
  const add = () => { const v = text.trim(); if (!v || !onAdd) return; onAdd(v); setText('') }
  const name = (w: string) => (w === 'system' ? 'Tile OS' : w === me ? 'You' : PEOPLE[w as PersonKey]?.short || w)
  const today = md(TODAY)
  const ready = !!text.trim()
  if (!notes.length && !onAdd) return null
  /* (Dec 4) a computer: a step smaller (the words, the rows, the box); a phone keeps its size (16px in the box: no zoom) */
  /* nothing written yet: quiet words to start one — no empty box */
  if (!notes.length && !open) {
    return (
      <div className={cn('flex justify-start', className)} {...{ [`data-${kind}-notes`]: '' }}>
        <button type="button" onClick={() => setOpen(true)} className="-ml-3.5 inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-[0.9375rem] font-medium text-[#8a867e] transition hover:bg-black/[.04] hover:text-ink-2 sm:min-h-9 sm:text-[0.875rem]" data-note-start>
          <PencilLine className="h-4 w-4" />Add a note
        </button>
      </div>
    )
  }
  return (
    <div className={className} {...{ [`data-${kind}-notes`]: '' }}>
      {notes.length > 0 && <div className="px-3.5 pb-2 text-[0.8125rem] font-semibold text-[#8a867e]" data-notes-head>Notes</div>}
      <div className="overflow-hidden rounded-[1.125rem] bg-pure shadow-[0_1px_2px_rgba(0,0,0,.04)]">
        {notes.length > 0 && (
          <ul className="scroll-soft flex max-h-[17rem] flex-col overflow-y-auto" {...{ [`data-${kind}-log`]: '' }}>
            {[...notes].reverse().map((l, i) => (
              <li key={i} className="relative flex min-w-0 items-start gap-3 px-3.5 pb-3 pt-3.5 sm:pb-2.5 sm:pt-3 [&+&]:before:absolute [&+&]:before:left-[3.625rem] [&+&]:before:right-0 [&+&]:before:top-0 [&+&]:before:h-px [&+&]:before:bg-[#ebe8e3] [&+&]:before:content-['']">
                {PEOPLE[l.who as PersonKey] ? <Avatar who={l.who as PersonKey} size={32} /> : <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-wash-2 text-[0.6875rem] font-semibold text-muted">OS</span>}
                {/* what they wrote, then who and when under it — plain words, no bubble */}
                <span className="min-w-0 flex-1 pt-0.5">
                  <span className="block max-w-full whitespace-pre-wrap break-words text-[0.96875rem] leading-[1.42] text-ink sm:text-[0.875rem]" data-note-words>{l.text}</span>
                  <span className="mt-0.5 block text-[0.8125rem] text-[#9a968d] tnum sm:text-[0.75rem]">{name(l.who)} · {l.date === today && l.time ? l.time : `${l.date}${l.time ? `, ${l.time}` : ''}`}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {onAdd && (
          /* the box to add one: a plain line at the bottom of the white list — the mic to say it, the arrow to add it */
          <div className={cn('relative flex min-h-[3.25rem] items-center gap-1.5 py-1 pl-4 pr-2.5 sm:min-h-11', notes.length > 0 && "before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-[#ebe8e3] before:content-['']")} data-note-box data-note-open>
            <input
              {...NO_SUGGEST}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') add(); else if (e.key === 'Escape' && !text && !notes.length) { e.stopPropagation(); setOpen(false) } }}
              autoFocus={open && !notes.length}
              placeholder="Add a note"
              aria-label="Add a note"
              className="h-10 min-w-0 flex-1 bg-transparent text-[1rem] text-ink outline-none placeholder:text-[#a6a299] sm:h-9 sm:text-[0.875rem]"
              {...{ [`data-${kind}-note`]: '' }}
            />
            <Mic size="sm" bare onText={(t) => setText((v) => addSaid(v, t))} />
            <button type="button" onClick={add} disabled={!ready} aria-label="Add the note" title="Add the note" className={cn('inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors', ready ? 'bg-brand-600 text-white hover:bg-brand-700' : 'bg-[#e9e6e0] text-white')} data-note-add>
              <ArrowUp className="h-4 w-4" strokeWidth={2.6} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
