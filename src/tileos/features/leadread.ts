/* (Dec 31, 8:44, Jacob: "I want to start bringing in stuff there") Leads out of whatever they're in: a spreadsheet, a pasted list, a PDF, a screenshot,
 * a picture of a card or of a sign at a site, a few words said out loud. A table with names over its columns, or a tidy list, is read right here;
 * anything else the company's AI reads. Nothing is added by itself: what was found shows first (features/leadwin).
 *   And a comment on a lead, for what it says by itself: "spoke to him, wants a price, call Monday" is a call, where he's up to, and Monday */
import { REAL } from '@/tileos/lib/save'
import { TODAY, addDays, dow } from '@/tileos/lib/today'
import { readSheet, tidyPhone } from './importclients'
import { askAI, pagesOf, ReadError } from './reader'

export type Found = { name: string; company?: string; phone?: string; email?: string; note?: string; projects?: string[]; owner?: string; source?: string }
type Col = keyof Omit<Found, 'projects'> | 'projects' | 'first' | 'last'
const COLS: [Col, RegExp][] = [
  ['first', /^first ?(name)?$/i], ['last', /^(last|family) ?(name)?$/i],
  ['name', /^(((full|contact|customer|client|lead|person)('s)?|primary contact) ?(name)?|name|contact ?person|who)$/i],
  ['company', /^(company|business|builder|gc|general contractor|contractor|organi[sz]ation|firm|developer|account) ?(name)?$/i],
  ['phone', /^((cell|mobile|work|office|main|business|direct) ?)?(phone|cell|mobile|tel|telephone|number) ?(number|no\.?|#|1)?$/i],
  ['email', /^e-?mail ?(address|1)?$/i],
  ['projects', /^((project|job|site|street|mailing|billing)s? ?(address|location|name)?|address(es)?|location|sites?|where)$/i],
  ['note', /^(notes?|comments?|remarks?|description|details|what)$/i],
  ['owner', /^(owner|who has it|assignee|assigned( to)?|sales ?(person|rep)|rep)$/i], ['source', /^((lead )?source|from|referred by|referral)$/i],
]
const MAIL = /[^\s,;<>()]+@[^\s,;<>()]+\.[a-z]{2,}/i
const phoneIn = (c: string) => /(\d\D*){7,}/.test(c) && /^[\d\s()+.\-/x#]+(ext\.?\s*\d+)?$/i.test(c.trim())
const clean = (f: Found): Found | null => {
  const t = (v?: string) => (v || '').replace(/\s+/g, ' ').trim() || undefined, name = t(f.name) || t(f.company) || t(f.email) || t(f.phone)
  if (!name) return null
  const company = t(f.company), phone = t(f.phone), projects = (f.projects || []).map((p) => p.trim()).filter(Boolean)
  return { name, ...(company && company.toLowerCase() !== name.toLowerCase() ? { company } : {}), ...(phone ? { phone: tidyPhone(phone) || phone } : {}), ...(t(f.email) ? { email: t(f.email)!.toLowerCase() } : {}), ...(t(f.note) ? { note: t(f.note) } : {}), ...(projects.length ? { projects } : {}), ...(t(f.owner) ? { owner: t(f.owner) } : {}), ...(t(f.source) ? { source: t(f.source) } : {}) }
}

/** a table with names over its columns (the first few lines may say something else) */
export function fromTable(rows: string[][]): Found[] | null {
  for (let r = 0; r < Math.min(8, rows.length - 1); r++) {
    const at = new Map<Col, number>()
    rows[r].forEach((h, i) => { const k = COLS.find(([c, re]) => !at.has(c) && re.test((h || '').trim()))?.[0]; if (k) at.set(k, i) })
    if (at.size < 2 || !(at.has('name') || at.has('company') || at.has('first'))) continue
    /* a real table: its lines as full as its names, more or less */
    const body = rows.slice(r + 1).filter((x) => x.some((c) => (c || '').trim()))
    if (body.filter((x) => x.length >= Math.min(rows[r].length, 2)).length < body.length / 2) continue
    return body.map((x) => {
      const v = (k: Col) => (at.has(k) ? (x[at.get(k)!] || '').trim() : '')
      return clean({ name: v('name') || [v('first'), v('last')].filter(Boolean).join(' '), company: v('company'), phone: v('phone'), email: v('email'), note: v('note'), owner: v('owner'), source: v('source'), projects: v('projects').split(/\s*[;|]\s*|\n/) })
    }).filter((x): x is Found => !!x)
  }
  return null
}
/** one line of a CSV: cells split by commas (tabs, semicolons), "quoted, ones" kept whole */
function cellsOf(line: string, sep: string): string[] {
  const out: string[] = []
  let cur = '', q = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ } else if (ch === '"') q = false; else cur += ch }
    else if (ch === '"' && !cur.trim()) { q = true; cur = '' } else if (ch === sep) { out.push(cur.trim()); cur = '' } else cur += ch
  }
  out.push(cur.trim())
  return out
}
/** the lines of a list: a quoted cell can go over a line break */
function linesOf(text: string): string[] {
  const out: string[] = []
  let cur = '', q = false
  for (const ch of text.replace(/\r\n?/g, '\n')) { if (ch === '"') q = !q; if (ch === '\n' && !q) { out.push(cur); cur = '' } else cur += ch }
  if (cur) out.push(cur)
  return out.filter((l) => l.trim())
}
/** a list the way it's typed: with names over its columns, or each line one (its phone, its email, the rest its name and company) */
export function parseLeads(text: string): Found[] {
  const lines = linesOf(text)
  if (!lines.length) return []
  const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(',') ? ',' : lines[0].includes(';') ? ';' : ','
  const table = lines.length > 1 ? fromTable(lines.map((l) => cellsOf(l, sep))) : null
  if (table) return table
  return lines.map((line) => {
    const cells = line.split(/\t|,|;/).map((c) => c.trim()).filter(Boolean), email = cells.find((c) => MAIL.test(c)), phone = cells.find((c) => c !== email && phoneIn(c)), words = cells.filter((c) => c !== email && c !== phone)
    return /^(name|names|contact)$/i.test(words[0] || '') ? null : clean({ name: words[0] || '', company: words[1], phone, email: email && (MAIL.exec(email)?.[0] || email) })
  }).filter((x): x is Found => !!x)
}
/** it's a tidy list: nearly every line has a phone or an email of its own, and not a whole sentence around it */
const tidy = (text: string) => { const l = linesOf(text), n = l.filter((x) => { const c = x.split(/\t|,|;/).map((y) => y.trim()); return c.length > 1 && c.every((y) => y.split(/\s+/).length <= 6) && c.some((y) => MAIL.test(y) || phoneIn(y)) }).length; return l.length > 0 && n >= l.length * 0.7 }

/* ---------------- the AI ---------------- */
const jsonIn = (raw: string): any => { const a = raw.indexOf('{'), b = raw.lastIndexOf('}'); if (a < 0 || b < a) return null; try { return JSON.parse(raw.slice(a, b + 1)) } catch { return null } }
const ASK = `This is what the office of a tile installation company has about possible customers: builders, contractors, developers, designers, homeowners. It can be a list, a spreadsheet, a screenshot of contacts or a chat, a business card, a sign at a construction site, or a few words someone said.

Give every person or company in it once, in the order they're in. Answer with JSON only:
{"leads":[{"name":"","company":"","phone":"","email":"","address":"","note":""}]}
- "name": the person. No person: the company.
- "company": the company, when it says one.
- "phone": the cell first, when there are a few. "email".
- "address": where the job or the site is. Not the address of their own office.
- "note": what else it says about them that matters, short (how many houses, who sent them, when to call). Else "".
- Leave empty what it doesn't say. Never make anything up, and never read a phone number you can't see clearly.
- Not us: Cobblestone, and the people of Cobblestone, aren't leads.`
async function aiRead(text: string, pages: Blob[], signal?: AbortSignal): Promise<Found[]> {
  const j = jsonIn(await askAI(`${ASK}${text.trim() ? `\n\nThis is it:\n"""\n${text.trim().slice(0, 60_000)}\n"""` : ''}`, pages, signal)), l = Array.isArray(j?.leads) ? j.leads : null
  if (!l) throw new ReadError('bad', 'It couldn’t be read. Try a clearer picture, or paste the words.')
  const v = (x: unknown) => (typeof x === 'string' || typeof x === 'number' ? String(x) : '')
  return l.map((x: any) => clean({ name: v(x?.name), company: v(x?.company), phone: v(x?.phone), email: v(x?.email), note: v(x?.note), projects: [v(x?.address)] })).filter((x: Found | null): x is Found => !!x)
}
/** twice the same (a page and the next one, a card's two sides): once */
const once = (l: Found[]) => l.filter((x, i) => !l.slice(0, i).some((y) => x.name.toLowerCase() === y.name.toLowerCase() && (x.company || '').toLowerCase() === (y.company || '').toLowerCase() && (!x.phone || !y.phone || x.phone === y.phone)))
const SHEET = /\.(xlsx|xlsm|xls|csv|tsv)$/i
/** everyone in it */
export async function readLeads(o: { text?: string; files?: File[] }, signal?: AbortSignal): Promise<Found[]> {
  const out: Found[] = [], looks: File[] = []
  for (const f of o.files || []) {
    if (SHEET.test(f.name) || /spreadsheetml|ms-excel|text\/csv/i.test(f.type)) {
      const rows = (await readSheet(f)).filter((r) => r.some((c) => (c || '').trim())), t = fromTable(rows), words = rows.map((r) => r.join('\t')).join('\n')
      out.push(...(t || (REAL.ai && !tidy(words) ? await aiRead(words, [], signal) : parseLeads(words))))
    } else if (/^text\//.test(f.type) || /\.(txt|vcf)$/i.test(f.name)) out.push(...(await readLeads({ text: await f.text() }, signal)))
    else looks.push(f)
  }
  if (looks.length) { const pages = await pagesOf(looks, 16); if (!pages.length) throw new ReadError('kind', 'That kind of file can’t be read here. A picture, a PDF or an Excel file can.'); for (let i = 0; i < pages.length; i += 8) out.push(...(await aiRead(o.text || '', pages.slice(i, i + 8), signal))) }
  else if (o.text?.trim()) { const t = linesOf(o.text), table = t.length > 1 ? fromTable(t.map((l) => cellsOf(l, l.includes('\t') ? '\t' : ','))) : null; out.push(...(table || (REAL.ai && !tidy(o.text) ? await aiRead(o.text, [], signal) : parseLeads(o.text)))) }
  return once(out)
}

/** what a comment on a lead says by itself. Nothing sure in it, or no AI: null */
export async function readComment(name: string, text: string): Promise<{ how?: 'call' | 'visit'; answer?: string; day?: string } | null> {
  if (!REAL.ai || text.trim().split(/\s+/).length < 2) return null
  const D = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], days = Array.from({ length: 10 }, (_, i) => addDays(TODAY, i))
  const j = jsonIn(await REAL.ai(`Someone in the office of a tile installation company wrote this about ${name}, a possible customer they want to win:
"""${text.trim().slice(0, 1200).replace(/"""/g, '"')}"""

The days: ${days.map((d, i) => `${D[dow(d)]} ${d}${i ? '' : ' (today)'}`).join(', ')}.

Answer with JSON only: {"how":"","answer":"","day":""}
- "how": "call" when it says they called, talked or left a message by now. "visit" when it says they met or went by. Else "".
- "answer": "interested" (open to it, wants to meet or see samples), "callback" (asked to be called again), "noanswer" (nobody picked up), "price" (wants a price or sent plans), "notnow" (not interested, has someone, not now). Only when it says so. Else "".
- "day": the day to be in touch again, a date like the ones above, only when it says one ("next week" is the Monday after). Else "".
Never guess.`, [], undefined, { fast: true }).catch(() => ''))
  if (!j) return null
  const day = typeof j.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(j.day) && j.day >= TODAY && j.day <= addDays(TODAY, 400) ? j.day : undefined, how = j.how === 'call' || j.how === 'visit' ? j.how : undefined
  const answer = ['interested', 'callback', 'noanswer', 'price', 'notnow'].includes(j.answer) ? (j.answer as string) : undefined
  return how || answer || day ? { how, answer, day } : null
}
