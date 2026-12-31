/* (Dec 29, 10:16, Jacob: "What's going to happen when you press send?… You should see what it's going to look like before you
 * send it") What goes out with a PO, word for word: on WhatsApp and by email, to whoever approves it, to the installer, to the
 * ones asked if they can do it. Sending takes it from here, and so does the window that shows it first (sendpo) */
import type { Store } from '@/tileos/store'
import { PEOPLE, fmtMoney, type PersonKey } from '@/tileos/data/model'
import type { IPO, IPOLine } from '@/tileos/data/field'
import type { WaFormKey } from '@/lib/waforms'
import { sizeOf } from '@/lib/mailkit'
import { ipoMail, workMail } from './mailout'
import { poSays, sumOf } from '@/lib/poline'

export type Goes = { /** on WhatsApp */ text: string; /** the approved message that takes its place when they last wrote more than a day ago */ form: WaFormKey & ('po' | 'check' | 'ask' | 'update'); mail: { subject: string; html: string } }
type Work = { jobId: string; crew: PersonKey; lines: IPOLine[] }
const sum: (ls: IPOLine[]) => number = sumOf
const of = (s: Store, w: Work) => ({ job: s.jobs[w.jobId]?.name || 'the job', he: PEOPLE[w.crew]?.short || 'there', cash: fmtMoney(sum(w.lines)) })

/** his PO, to him */
export function poGoes(s: Store, p: Pick<IPO, 'id' | 'jobId' | 'crew' | 'rev' | 'lines' | 'changes'>, link: string): Goes {
  const { job, he } = of(s, p), all = sum([...p.lines, ...p.changes.filter((c) => c.status !== 'pending').map((c) => ({ ...c, item: c.text }))])
  return { form: 'po', text: `Hi ${he}, ${poSays({ job, id: p.id, rev: p.rev, total: all }).wa}\n${link}`, mail: ipoMail(s, p, link) }
}
/** the same PO, to whoever approves it before it goes to him */
export function checkGoes(s: Store, w: Work & { id: string; /** who approves it */ who: string }, link: string): Goes {
  const { job, he, cash } = of(s, w)
  return {
    form: 'check', text: `Hi ${w.who}, please approve ${he}’s PO for ${job}, ${cash}. Open it to approve it or change it: ${link}`,
    mail: workMail(s, { subject: `Approve ${he}’s PO · ${job} · ${cash}`, first: w.who, say: `Here is ${he}’s PO for ${job}. Open it to approve it, change it, or send it back.`, link, button: 'Open PO', jobId: w.jobId, total: sum(w.lines), sub: [`${he}’s pay`, w.id, sizeOf(w.lines)].filter(Boolean).join(' · ') }),
  }
}
/** can you do this job? to each of the ones asked, at his prices */
export function askGoes(s: Store, w: Work, link: string): Goes {
  const { job, he, cash } = of(s, w)
  return {
    form: 'ask', text: `Hi ${he}, can you do ${job}? Your pay is ${cash}. Open it to see the work, and tell us yes, no, or your price: ${link}`,
    mail: workMail(s, { subject: `Can you do ${job}?`, first: he, say: `Can you do ${job}? Open it to see the work, and tell us yes, no, or your price. This isn’t a PO yet: we tell you if the job is yours.`, link, button: 'See the job', jobId: w.jobId, total: sum(w.lines), sub: ['Your pay', sizeOf(w.lines)].filter(Boolean).join(' · ') }),
  }
}
