/* A job's button for the day, the same on Today and on the route: on a phone, the camera (stop, and that job is done); one that's begun
 * already is finished; on a computer, its update; a job in touch-ups, its touch-ups; a day that wasn't sent, that day */
import { useStore } from '@/tileos/store'
import type { Job } from '@/tileos/data/model'
import { TODAY } from '@/tileos/lib/today'
import { useMedia } from '@/tileos/lib/phone'
import { canRecord } from '@/tileos/lib/reccan'
import { begun, useDrafts } from './job/update'

export type StopGo = { kind: 'film' | 'daily' | 'touchups'; word: string; go: () => void }
/** the whole row of it: its update, or its touch-ups */
export const openJobDay = (job: Job, missed?: string) => { const s = useStore.getState(); if (job.stage === 'punch' && !missed) s.open({ t: 'touchups', jobId: job.id }); else s.open({ t: 'daily', jobId: job.id, ...(missed ? { day: missed } : {}) }) }
export function useStopGo(): (job: Job, missed?: string) => StopGo {
  const drafts = useDrafts(), films = useMedia('(pointer: coarse)') && canRecord()
  return (job, missed) => {
    const mine = begun(drafts[job.id]) && drafts[job.id].day === TODAY, go = () => openJobDay(job, missed)
    if (missed) return { kind: 'daily', word: 'Send', go }
    if (job.stage === 'punch') return { kind: 'touchups', word: 'Touch-ups', go }
    if (films && !mine) return { kind: 'film', word: 'Film it', go: () => useStore.getState().open({ t: 'video', jobId: job.id, update: TODAY }) }
    return { kind: 'daily', word: mine ? 'Finish' : 'Update', go }
  }
}
