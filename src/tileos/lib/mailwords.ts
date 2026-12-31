/* (Dec 28, 17:18, Jacob: "the wording that it sends out, a deposit email, a progress email. We got to be able to set this
 * up how we want it to say, with the logos and everything") The words of each email a client, an installer or a supplier
 * gets. Settings → Email has them all: the subject and the message in the company's own words, with the parts that change
 * ({first name}, {project}, {amount}) filled in by Tile OS. The logo is on top of every one, the sign-off and the line at
 * the bottom are the same on all of them */
export type MailKey = 'deposit' | 'progress' | 'final' | 'retainage' | 'remind' | 'estimate' | 'ipo' | 'po'
export type MailWords = { subject: string; body: string }
export type MailLookRules = { /** (Dec 28) on green, on white, or a plain letter; its letters clean or classic (none said: green, clean) */ style?: 'green' | 'light' | 'plain'; font?: 'clean' | 'classic'; /** what every email ends with */ sign?: string; /** the small line at the very bottom */ foot?: string; /** the company's own logo, kept on the server: which one */ logo?: string }

export const FILLS = {
  'first name': 'Who it goes to',
  project: 'The job',
  amount: 'How much',
  'invoice number': 'Its number',
  bill: 'What it’s for',
  'estimate number': 'Its number',
  'po number': 'Its number',
  'needed by': 'The day it’s needed on site',
  supplier: 'Their name',
  'my name': 'Whoever sends it',
} as const
export type Fill = keyof typeof FILLS

const BILL: Fill[] = ['first name', 'project', 'amount', 'invoice number', 'bill', 'my name']
export const MAILS: { k: MailKey; label: string; who: string; fills: Fill[]; usual: MailWords }[] = [
  { k: 'deposit', label: 'Deposit invoice', who: 'Client', fills: BILL, usual: { subject: 'Deposit invoice {invoice number} · {project}', body: 'Hello {first name},\n\nHere is the deposit invoice for {project}. The PDF is attached.\n\nQuestions about it? Just reply to this email.' } },
  { k: 'progress', label: 'Progress bill', who: 'Client', fills: BILL, usual: { subject: 'Progress bill {invoice number} · {project}', body: 'Hello {first name},\n\nHere is the bill for the work done so far at {project}. The PDF is attached.\n\nQuestions about it? Just reply to this email.' } },
  { k: 'final', label: 'Final invoice', who: 'Client', fills: BILL, usual: { subject: 'Final invoice {invoice number} · {project}', body: 'Hello {first name},\n\nHere is the final invoice for {project}. The PDF is attached.\n\nThank you for working with us. Questions about it? Just reply to this email.' } },
  { k: 'retainage', label: 'Retainage', who: 'Client', fills: BILL, usual: { subject: 'Retainage invoice {invoice number} · {project}', body: 'Hello {first name},\n\nHere is the invoice for the retainage on {project}. The PDF is attached.\n\nQuestions about it? Just reply to this email.' } },
  { k: 'remind', label: 'Payment reminder', who: 'Client', fills: BILL, usual: { subject: 'Reminder: invoice {invoice number} · {project}', body: 'Hello {first name},\n\nA friendly reminder that invoice {invoice number} for {project} still has {amount} open. It’s attached again.\n\nIf it’s already on its way, thank you.' } },
  { k: 'estimate', label: 'Estimate', who: 'Client', fills: ['first name', 'project', 'amount', 'estimate number', 'my name'], usual: { subject: 'Estimate {estimate number} · {project}', body: 'Hello {first name},\n\nHere is our estimate for {project}. The PDF is attached.\n\nReply to approve it, or tell us what you’d like to change.' } },
  { k: 'ipo', label: 'Installer’s PO', who: 'Installer', fills: ['first name', 'project', 'amount', 'po number', 'my name'], usual: { subject: '{po number} · {project} · your PO from Cobblestone Tile', body: 'Hi {first name},\n\nHere is your PO for {project} ({po number}). Open it to see the work, room by room. Then tap Accept, or tell us you can’t take it.' } },
  { k: 'po', label: 'Order to a supplier', who: 'Supplier', fills: ['supplier', 'project', 'amount', 'po number', 'needed by', 'my name'], usual: { subject: '{po number} · {project} · needed {needed by}', body: 'Hi {supplier} team,\n\nHere is our purchase order {po number}.\nPlease reply to confirm it and the delivery date, with {po number} in the subject.' } },
]
export const mailOf = (k: MailKey) => MAILS.find((x) => x.k === k)!
export const USUAL_SIGN = 'Thank you,\n{my name}\nCobblestone Tile'
export const USUAL_FOOT = 'Cobblestone Tile Installation'

type Saved = { mailWords?: Partial<Record<MailKey, MailWords>>; mailLook?: MailLookRules }
/** an email's words: the company's own, else the usual ones */
export const wordsOf = (rules: Saved, k: MailKey): MailWords => { const w = rules.mailWords?.[k]; return w && w.subject.trim() && w.body.trim() ? w : mailOf(k).usual }
export const signOf = (rules: Saved) => rules.mailLook?.sign?.trim() || USUAL_SIGN
export const footOf = (rules: Saved) => rules.mailLook?.foot?.trim() || USUAL_FOOT

const TOKEN = /\{\s*([^{}\n]{1,40}?)\s*\}/g
/** the parts in the words that aren't ones Tile OS knows here ("{frist name}"): never sent like that */
export const strayFills = (text: string, fills: readonly string[]): string[] => Array.from(new Set(Array.from(text.matchAll(TOKEN)).filter((m) => !fills.includes(m[1].toLowerCase())).map((m) => m[0])))
export type FillValues = Partial<Record<Fill, string>>
const put = (text: string, v: FillValues, none: (all: string, k: string) => string) => text.replace(/[ \t]?\{\s*([^{}\n]{1,40}?)\s*\}/g, (all, k: string) => {
  const key = k.toLowerCase() as Fill
  if (!(key in FILLS)) return all
  const x = (v[key] || '').trim()
  return x ? (/^[ \t]/.test(all) ? all[0] : '') + x : none(all, k)
})
/** the message, filled in. A part with nothing to say goes with the space before it: "Hello {first name}," is "Hello," */
export const fillBody = (text: string, v: FillValues): string => put(text, v, () => '').replace(/[ \t]+$/gm, '').trim()
/** the subject, filled in: its parts are between dots. One with nothing to say isn't there ("needed {needed by}") */
export const fillSubject = (text: string, v: FillValues): string => text.split(' · ').map((x) => { let empty = false; const y = put(x, v, (_, k) => { if (k.toLowerCase() === 'needed by') empty = true; return '' }).trim(); return empty ? '' : y }).filter(Boolean).join(' · ') || text.trim()
/** only what's known filled in, the rest still to be: the words of one email, to change before it goes */
export const fillKnown = (text: string, v: FillValues): string => put(text, v, (all, k) => (k.toLowerCase() === 'first name' ? '' : all))
