/* (Dec 7) Open questions, on top of the scope of work — what isn't said yet, room by room, and what's asked of someone
 * outside and still waits on their answer (scopeqs). Each question opens where it's answered; answered, it's gone.
 * Nothing open: nothing shown */
import * as React from 'react'
import { MessageCircleQuestion } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { cn } from '@/tileos/lib/utils'
import { scopeQuestions } from '../scopeqs'
import { PAPER } from './kit'

/** who a question went to, in words: "Asked the designer", "Asked the GC", "Asked Best Tile" */
const askedWho = (who?: string) => {
  const w = (who || '').trim()
  if (!w) return 'Asked'
  if (/^(the )?(gc|g\.c\.)$/i.test(w)) return 'Asked the GC'
  if (/^(the )?(designer|client|owner|homeowner|super)$/i.test(w)) return `Asked the ${w.replace(/^the /i, '').toLowerCase()}`
  return `Asked ${w}`
}

export function ScopeQuestions({ jobId, className }: { jobId: string; className?: string }) {
  const s = useStore()
  const q = scopeQuestions(s, jobId)
  if (!q.n || s.role === 'client') return null
  const rows = [
    ...q.rooms.map((r) => ({ key: r.room, label: r.room, qs: r.qs })),
    ...(q.asked.length ? Array.from(new Set(q.asked.map((a) => askedWho(a.who)))).map((who) => ({ key: `asked:${who}`, label: who, qs: q.asked.filter((a) => askedWho(a.who) === who) })) : []),
  ]
  return (
    <section className={cn(PAPER, className)} data-scope-questions={q.n}>
      <header className="flex items-center gap-2.5 px-5 py-2.5 max-sm:px-3">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[0.5rem] bg-warn-50 text-warn-700 [&>svg]:h-4 [&>svg]:w-4" aria-hidden><MessageCircleQuestion /></span>
        <span className="text-[0.9375rem] font-semibold text-ink">Open questions</span>
        <span className="text-[0.875rem] font-semibold tnum text-warn-700" data-scope-questions-n>{q.n}</span>
      </header>
      {rows.map((r) => (
        <div key={r.key} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)] gap-x-4 border-t border-line-2 px-5 py-2.5 max-sm:grid-cols-1 max-sm:gap-y-0.5 max-sm:px-3" data-scope-q-room={r.key}>
          <span className="break-words text-[0.875rem] font-semibold leading-snug text-ink">{r.label}</span>
          <span className="min-w-0 text-[0.875rem] leading-snug text-ink-2">
            {r.qs.map((x, i) => (
              <React.Fragment key={x.key}>
                {i > 0 && <span className="text-faint" aria-hidden> · </span>}
                <button type="button" onClick={() => s.open(x.open as Parameters<typeof s.open>[0])} className="break-words text-left underline-offset-[0.1875rem] hover:text-brand-700 hover:underline" data-scope-q={x.key}>{x.words}</button>
              </React.Fragment>
            ))}
          </span>
        </div>
      ))}
    </section>
  )
}
