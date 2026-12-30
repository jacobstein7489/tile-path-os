/* One that's waiting to be sent with a message or an email: what it is, how far up it is, and a cross to take it out */
import { Check, FileText, Play, Video, X } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { useSending } from '@/tileos/lib/files'
import type { Att } from './jobchat'

export function Waiting({ a, onX }: { a: Att; onX: () => void }) {
  const go = useSending((x) => x.list.find((y) => y.id === a.id)), there = useStore((s) => !!a.id && s.files.some((f) => f.id === a.id))
  return (
    <span className="relative inline-flex h-[4.5rem] shrink-0 items-center overflow-hidden rounded-xl bg-wash-2" data-chat-att={a.kind}>
      {a.kind === 'file' ? <span className="flex max-w-[11rem] items-center gap-2 px-3 text-[0.8125rem] font-medium leading-snug text-ink"><FileText className="h-5 w-5 shrink-0 text-ink-2" /><span className="line-clamp-2 break-words">{a.f.name}</span></span>
        : a.thumb ? <img src={a.thumb} alt="" className="h-full w-[4.5rem] object-cover" /> : <span className="inline-flex w-[4.5rem] justify-center text-muted">{a.kind === 'video' ? <Video className="h-5 w-5" /> : null}</span>}
      {a.kind === 'video' && a.thumb && <span className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white"><Play className="ml-0.5 h-3.5 w-3.5 fill-current" /></span></span>}
      {a.kind !== 'file' && (go || there) && <span className="pointer-events-none absolute inset-x-1 bottom-1 inline-flex items-center justify-center rounded bg-black/55 px-1 text-[0.6875rem] font-medium tnum leading-4 text-white">{there ? <Check className="h-3 w-3" strokeWidth={3} /> : `${Math.round(go?.pct || 0)}%`}</span>}
      <button type="button" onClick={onX} aria-label="Take it out" className="absolute right-1 top-1 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white" data-chat-att-x><X className="h-3.5 w-3.5" /></button>
    </span>
  )
}
