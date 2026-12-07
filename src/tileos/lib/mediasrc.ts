/* (Dec 7) A kept photo or video, shown: a photo's small picture right away (it's kept with its record, so a page of
 * them opens at once), the file itself when it's wanted big or when there's no small picture (a video) — its link
 * comes from storage when it's shown (a link is good for ten minutes). */
import * as React from 'react'
import type { FileRec } from '@/tileos/data/jobs'
import { fileUrl, isVideoFile } from './files'

/** what to put in an img or a video's src for a kept file: its small picture (a photo), else its link once it's come */
export function useFileSrc(rec?: FileRec, o: { full?: boolean } = {}): string | undefined {
  const small = !o.full && !!rec?.thumb && !isVideoFile(rec)
  const [url, setUrl] = React.useState<string | undefined>(undefined)
  React.useEffect(() => {
    if (!rec || small) return
    let live = true
    fileUrl(rec).then((u) => { if (live) setUrl(u) }).catch(() => undefined)
    return () => { live = false }
  }, [rec?.id, rec?.path, small]) // eslint-disable-line react-hooks/exhaustive-deps
  return small ? rec!.thumb : url || (rec && !isVideoFile(rec) ? rec.thumb : undefined)
}
