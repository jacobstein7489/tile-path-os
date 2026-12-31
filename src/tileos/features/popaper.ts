/* (Dec 31, 16:57, Jacob: "You should have a PDF version, maybe") an installer's PO on paper, saved from the office: the same one his link has */
import { useStore } from '@/tileos/store'
import { PEOPLE } from '@/tileos/data/model'
import type { IPO } from '@/tileos/data/field'
import { sumOf } from '@/lib/poline'
import { saveMade } from '@/tileos/lib/savefile'
import { toast } from '@/tileos/lib/pop'

export async function savePoPdf(p: IPO) {
  try {
    const [{ poPdf, pdfName }, { hisLines, withChanges }] = await Promise.all([import('@/lib/popdf'), import('@/lib/popage')])
    const s = useStore.getState(), job = s.jobs[p.jobId], lines = withChanges(p), sent = [...p.log].reverse().find((l) => /^(?:Sent|Approved|Emailed|Given)\b/i.test(l.text))?.date
    const page = {
      id: p.id, rev: p.rev || 1, name: PEOPLE[p.crew].short, full: PEOPLE[p.crew].name, job: job?.name || 'A job', address: job?.address && !/to confirm/i.test(job.address) ? job.address : undefined, rooms: [],
      lines: hisLines(lines), total: sumOf(lines), sent: p.status === 'Draft' ? undefined : sent,
      ...(p.status === 'Accepted' || p.status === 'Rejected' ? { answer: { ok: p.status === 'Accepted', day: p.date } } : {}),
    }
    await saveMade(poPdf(page), pdfName(page))
  } catch { toast.error('Couldn’t make the PDF. Try again') }
}
