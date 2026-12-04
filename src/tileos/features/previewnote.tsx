import * as React from 'react'
import { previewDbOf } from '../lib/previewdb'

/* (Dec 4) only in Lovable's preview: a small line at the bottom that says whose data it's showing (lib/previewdb); on
 * a phone just above its bar, on the left, clear of the assistant. The published app never shows it. It can't be
 * tapped: everything under it works as always. */
export function PreviewDbNote() {
  const [on] = React.useState(() => {
    try { return previewDbOf(window.location.hostname, String(import.meta.env.VITE_SUPABASE_URL || '')) } catch { return null }
  })
  if (!on) return null
  return (
    <div
      data-preview-db={on}
      className="pointer-events-none fixed left-4 bottom-[calc(env(safe-area-inset-bottom,0px)+4.5rem)] z-[9999] w-max max-w-[calc(100vw-32px)] lg:bottom-4 lg:left-1/2 lg:-translate-x-1/2 rounded-full border border-line bg-white/95 px-3 py-1 text-center text-[12px] font-medium leading-snug text-ink-2 shadow-sm"
    >
      {on === 'own' ? 'Lovable preview · test data, not your company’s' : 'Lovable preview · your company’s data'}
    </div>
  )
}
