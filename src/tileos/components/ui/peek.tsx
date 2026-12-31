/* (Dec 31, 17:12, Jacob, on a to-do that came from a WhatsApp video: "Why wouldn't you have it nicely same way with the video right
 * here? You know, it is empty. You should have it filled in") A photo or a video, small, the same everywhere: what's in it. A video with no
 * little picture of its own (they come from WhatsApp without one) shows its first moment, never a black square */
import * as React from 'react'
import { Camera, Play } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import type { FileRec } from '@/tileos/data/jobs'
import { isVideoFile, showFile } from '@/tileos/lib/files'
import { useFileSrc } from '@/tileos/lib/mediasrc'

/** what fills the square: put in a box that's `relative overflow-hidden` */
export function PeekFace({ f, big }: { f: FileRec; /** a square you'd call big */ big?: boolean }) {
  const vid = isVideoFile(f), src = useFileSrc(f.thumb ? undefined : f), pic = f.thumb || (vid ? undefined : src)
  return (
    <>
      {pic ? <img src={pic} alt="" className="h-full w-full object-cover" />
        : vid && src ? <video src={src.startsWith('data:') ? src : `${src}#t=0.1`} muted playsInline preload="metadata" tabIndex={-1} aria-hidden className="pointer-events-none h-full w-full object-cover" data-peek-first />
          : <span className="flex h-full w-full items-center justify-center text-faint">{!vid && <Camera className={big ? 'h-5 w-5' : 'h-4 w-4'} />}</span>}
      {vid && <span className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className={cn('inline-flex items-center justify-center rounded-full bg-black/55 text-white', big ? 'h-7 w-7' : 'h-5 w-5')}><Play className={cn('ml-px fill-current', big ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5')} /></span></span>}
    </>
  )
}
/** its photos and videos on a line: the first one, and how many when there's more. A tap shows them */
export function Peek({ media, cap, room, className }: { media: FileRec[]; cap: string; room?: string; className?: string }) {
  const f = media[0]
  if (!f) return null
  return (
    <button type="button" onClick={(e) => { e.stopPropagation(); void showFile(f, media, { cap, room }) }} aria-label={`${isVideoFile(f) ? 'Play the video' : 'See the picture'} of ${cap}`} className={cn('relative h-10 w-10 shrink-0 overflow-hidden rounded-[0.625rem] border border-line-2 bg-wash-2 outline-none focus-visible:ring-2 focus-visible:ring-brand-300', className)} data-peek={f.id}>
      <PeekFace f={f} />
      {media.length > 1 && <span className="absolute bottom-0 right-0 rounded-tl-md bg-black/60 px-1 text-[0.6875rem] font-semibold leading-4 text-white tnum" data-peek-more>{media.length}</span>}
    </button>
  )
}
