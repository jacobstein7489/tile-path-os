/* (Dec 28, 16:53, Jacob: "Anytime you delete something, you should give a warning") One small box for every delete, the same
 * everywhere: what goes, what comes off with it, Cancel and Delete. Nothing is deleted before its Delete is pressed */
import * as React from 'react'
import { create } from 'zustand'
import * as Dialog from '@radix-ui/react-dialog'
import { Trash2 } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'

type Ask = { title: string; sub?: string; yes: string; no: string; go: () => void }
const useSure = create<{ ask: Ask | null }>(() => ({ ask: null }))
/** ask first, then do it: askDelete('Delete this line?', () => …, 'What comes off with it') */
export function askDelete(title: string, go: () => void, sub?: string, yes = 'Delete', no = 'Cancel') { useSure.setState({ ask: { title, sub, yes, no, go } }) }
export function SureBox() {
  const ask = useSure((x) => x.ask)
  const shut = () => useSure.setState({ ask: null })
  if (!ask) return null
  const BTN = 'inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-[0.75rem] px-4 text-[0.9375rem] font-semibold outline-none transition-colors focus-visible:ring-[0.1875rem] focus-visible:ring-brand-100 [&>svg]:h-4 [&>svg]:w-4'
  return (
    <Dialog.Root open onOpenChange={(o) => { if (!o) shut() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[400] animate-overlay-in bg-[rgba(17,19,24,.38)]" />
        <Dialog.Content aria-describedby={undefined} onOpenAutoFocus={(e) => { e.preventDefault(); ;((e.currentTarget as HTMLElement).querySelector('[data-sure-no]') as HTMLElement | null)?.focus() }}
          className="fixed left-1/2 top-1/2 z-[401] w-[min(25rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-[1.25rem] bg-white p-6 shadow-modal outline-none" data-sure>
          <Dialog.Title className="m-0 font-display text-[1.1875rem] font-semibold leading-snug tracking-[-0.01em] text-ink">{ask.title}</Dialog.Title>
          {ask.sub && <p className="mb-0 mt-1.5 text-[0.9375rem] leading-snug text-muted">{ask.sub}</p>}
          <div className="mt-5 flex gap-2.5">
            <button type="button" onClick={shut} className={cn(BTN, 'bg-wash text-ink hover:bg-wash-2')} data-sure-no>{ask.no}</button>
            <button type="button" onClick={() => { const go = ask.go; shut(); go() }} className={cn(BTN, 'bg-bad-600 text-white hover:bg-bad-700')} data-sure-yes><Trash2 />{ask.yes}</button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
