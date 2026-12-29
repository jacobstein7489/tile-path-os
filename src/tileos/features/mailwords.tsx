/* (Dec 28, 17:18, Jacob: "We got to be able to set this up how we want it to say, with the logos and everything. It should
 * be somewhere part of settings") Settings → Email: every email that goes out, its words, and what it looks like while
 * they're typed. The same picture of it is on the window that asks before an invoice goes out */
import * as React from 'react'
import { Check, ChevronRight, Upload } from 'lucide-react'
import { useStore, type Store } from '@/tileos/store'
import { REAL, PUBLISHED, realMe } from '@/tileos/lib/save'
import { Button, TextArea } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { cn } from '@/tileos/lib/utils'
import { showPop } from '@/tileos/lib/pop'
import { PEOPLE } from '@/tileos/data/model'
import { mailCard, mailTable, type MailFont, type MailStyle } from '@/lib/mailkit'
import { FILLS, MAILS, USUAL_FOOT, USUAL_SIGN, fillBody, mailOf, signOf, footOf, strayFills, wordsOf, type Fill, type FillValues, type MailKey, type MailWords } from '@/tileos/lib/mailwords'
import { billMail, estimateMail, makeMail } from './mailmake'
import { mailLive, mailOut } from './mailout'
import { firstNameOf } from './qbsync'

/* ---------------- what they get ---------------- */
/** the email as it arrives: a small page of its own, so nothing of the app's look gets on it */
export function MailPreview({ subject, html, className }: { subject: string; html: string; className?: string }) {
  const ref = React.useRef<HTMLIFrameElement>(null)
  const [h, setH] = React.useState(260)
  const inside = html.split(`${PUBLISHED}/`).join('/')
  const fit = React.useCallback(() => { const d = ref.current?.contentDocument; if (d?.body) setH(Math.max(120, Math.ceil(d.body.getBoundingClientRect().height))) }, [])
  const put = React.useCallback(() => { const d = ref.current?.contentDocument; if (!d?.body) return; d.body.innerHTML = inside; d.querySelectorAll('img').forEach((i) => { i.onload = fit; i.onerror = fit }); fit(); setTimeout(fit, 250) }, [inside, fit])
  React.useEffect(put, [put])
  React.useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => fit())
    ro.observe(el)
    return () => ro.disconnect()
  }, [fit])
  return (
    <div className={cn('overflow-hidden rounded-[0.875rem] border border-line bg-[#ffffff]', className)} data-mail-preview>
      <div className="border-b border-line-2 px-5 py-3 text-[0.9375rem] font-semibold leading-snug text-ink" data-mail-subject>{subject}</div>
      <iframe ref={ref} onLoad={put} title="What they get" sandbox="allow-same-origin" srcDoc={'<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;background:#ffffff}body{overflow-wrap:break-word}[data-look=plain]{padding:24px;box-sizing:border-box}a{pointer-events:none}</style></head><body></body></html>'} style={{ height: h }} className="block w-full border-0" />
    </div>
  )
}

/* ---------------- the words, and what's filled in ---------------- */
/** the subject and the message, and the parts Tile OS fills in: one tap puts it where you're typing */
export function WordsFields({ words, onChange, fills }: { words: MailWords; onChange: (w: MailWords) => void; fills: Fill[] }) {
  const last = React.useRef<'subject' | 'body'>('body')
  const box = React.useRef<HTMLDivElement>(null)
  /* both boxes are as tall as their words: nothing in them is cut off */
  React.useLayoutEffect(() => { box.current?.querySelectorAll('textarea').forEach((el) => { el.style.height = 'auto'; el.style.height = `${Math.max(el.dataset.mailWord === 'body' ? 180 : 0, el.scrollHeight + 2)}px` }) }, [words.body, words.subject])
  const add = (f: Fill) => {
    const k = last.current, el = box.current?.querySelector<HTMLTextAreaElement>(`[data-mail-word=${k}]`)
    const at = el?.selectionStart ?? words[k].length, to = el?.selectionEnd ?? at, bit = `{${f}}`
    onChange({ ...words, [k]: words[k].slice(0, at) + bit + words[k].slice(to) })
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + bit.length, at + bit.length) })
  }
  const stray = strayFills(`${words.subject}\n${words.body}`, fills)
  const LABEL = 'text-[0.8125rem] font-semibold text-ink-2'
  return (
    <div ref={box} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5"><span className={LABEL}>Subject</span><TextArea mic={false} rows={1} value={words.subject} onFocus={() => { last.current = 'subject' }} onChange={(e) => onChange({ ...words, subject: e.target.value.replace(/\s*\n\s*/g, ' ') })} className="min-h-0 text-[0.9375rem]" data-mail-word="subject" /></label>
      <label className="flex flex-col gap-1.5"><span className={LABEL}>Message</span><TextArea mic={false} value={words.body} onFocus={() => { last.current = 'body' }} onChange={(e) => onChange({ ...words, body: e.target.value })} className="text-[0.9375rem] leading-relaxed" data-mail-word="body" /></label>
      {stray.length > 0 && <p className="m-0 text-[0.875rem] font-medium leading-snug text-bad-600" data-mail-stray>Tile OS doesn’t know {stray.join(', ')}. Use one of the ones below.</p>}
      <div className="flex flex-col gap-2">
        <span className={LABEL}>Filled in for you</span>
        <div className="flex flex-wrap gap-1.5">
          {fills.map((f) => <button key={f} type="button" title={FILLS[f]} onMouseDown={(e) => e.preventDefault()} onClick={() => add(f)} className="inline-flex h-8 items-center rounded-lg border border-line bg-white px-2.5 text-[0.8125rem] font-medium text-ink-2 transition-colors hover:border-brand-300 hover:text-brand-700 max-sm:h-10 max-sm:px-3" data-mail-fill={f}>{f}</button>)}
        </div>
      </div>
    </div>
  )
}

/* ---------------- a job to show it on ---------------- */
/** the email with a real one's details (the newest of its kind), else made-up ones */
function sampleMail(s: Store, k: MailKey, words?: MailWords): { subject: string; html: string; text: string } {
  const by = PEOPLE[realMe(s)]?.name || 'Cobblestone Tile'
  if (k === 'estimate') {
    const e = [...s.estimates].reverse().find((x) => s.jobs[x.jobId])
    const j = e ? s.jobs[e.jobId] : undefined
    return estimateMail(s.rules, { doc: e?.qb?.doc || '2045', project: j?.name || '123 Main Street', first: firstOf(s, j?.clientId) || 'Sarah', total: 18450, by, words })
  }
  if (k === 'ipo' || k === 'po') {
    const v: FillValues = { 'first name': 'Leo', supplier: 'Tile Depot', project: '123 Main Street, Lakewood', amount: '$2,400', 'po number': 'PO-204', 'needed by': 'Jan 12', 'my name': by }
    return makeMail(s.rules, k, v, { words, inside: k === 'ipo' ? mailCard({ top: '123 Main Street, Lakewood', big: '$2,400', sub: 'Your pay · 3 areas, 8 lines', link: '#', button: 'Open your PO' }) : `<p style="margin:0"><b>PO:</b> PO-204<br><b>Job site:</b> 123 Main Street, Lakewood<br><b>Needed on site:</b> Jan 12</p>${mailTable(['Item', 'Qty', 'Price', 'Amount'], [['Thinset, 50 lb', '40 bags', '$22', '$880'], ['Cement board', '60 sheets', '$14', '$840']], ['Total', '$1,720'])}` })
  }
  const kind = k === 'remind' ? 'deposit' : k
  const real = [...s.money].reverse().find((m) => m.kind === kind && m.amount && s.jobs[m.jobId])
  const j = real ? s.jobs[real.jobId] : undefined
  const m = { id: 'x', jobId: '', step: 1, state: 'waiting' as const, note: '', log: [], due: '', kind, title: real?.title.replace(/ · partly paid$/i, '') || { deposit: 'Deposit 20%', progress: 'Progress bill 2', final: 'Final bill', retainage: 'Retainage' }[kind], amount: real?.amount || 4800, ref: real?.ref || '#1052' }
  return billMail(s.rules, m as any, { project: j?.name || '123 Main Street', first: firstOf(s, j?.clientId) || 'Sarah', by, link: '#', reminder: k === 'remind', words })
}
const firstOf = (s: Store, clientId?: string) => { const c = clientId ? s.clients[clientId] : undefined; return firstNameOf(c, c?.contacts?.find((x) => x.email)?.email) }

/** the test: to whoever is signed in, never to a client */
async function sendTest(s: Store, m: { subject: string; html: string; text: string }) {
  const to = REAL.email || s.team.find((x) => x.key === realMe(s))?.email
  if (!mailLive() || !to) { showPop({ title: 'Email isn’t on in this copy', sub: 'In your real app, the test is emailed to you.', tone: 'warn' }); return }
  const r = await mailOut({ to: [to], subject: `Test · ${m.subject}`, html: m.html, text: m.text, alone: true }, s)
  showPop(r.ok ? { title: 'Test sent', sub: `To ${to}. Nobody else got it.` } : { title: 'The test didn’t go out', sub: `${r.why}.`, tone: 'warn' })
}

/* ---------------- Settings → Email: the list ---------------- */
/** what it says, in a line: its first words after the hello, on a made-up job */
const SHORT: FillValues = { project: 'the job', amount: '$3,200', 'invoice number': '#1052', 'estimate number': '#2045', 'po number': 'PO-204', bill: 'the deposit', 'my name': 'your name', supplier: 'the supplier', 'needed by': 'Jan 12' }
const firstLine = (w: MailWords) => { const l = fillBody(w.body, SHORT).split(/\n+/).map((x) => x.trim()).filter(Boolean); return l.find((x) => !/^(hi|hello|dear|good morning)\b/i.test(x)) || l[0] || '' }
export function MailWordsCard() {
  const s = useStore()
  const row = 'flex w-full items-center gap-4 border-t border-line-2 px-5 py-3.5 text-left transition-colors first:border-t-0 hover:bg-wash max-sm:px-4'
  return (
    <section className="flex flex-col gap-2" data-mail-words-list>
      <h3 className="px-1 text-[0.9375rem] font-bold text-ink">What each email says</h3>
      <div className="overflow-hidden rounded-[1.25rem] border border-line bg-white">
        <button type="button" className={row} onClick={() => s.open({ t: 'mailwords', k: 'every' })} data-mail-words="every">
          <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-semibold text-ink">Every email</span><span className="block break-words text-[0.8125rem] leading-snug text-muted">How they look, the logo, and how they end</span></span>
          <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
        </button>
        {MAILS.map((m) => (
          <button key={m.k} type="button" className={row} onClick={() => s.open({ t: 'mailwords', k: m.k })} data-mail-words={m.k}>
            <span className="min-w-0 flex-1"><span className="block text-[0.9375rem] font-semibold text-ink">{m.label}</span><span className="block break-words text-[0.8125rem] leading-snug text-muted">{firstLine(wordsOf(s.rules, m.k))}</span></span>
            <span className="w-20 shrink-0 text-right text-[0.8125rem] text-muted max-sm:hidden">{m.who}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-faint" />
          </button>
        ))}
      </div>
    </section>
  )
}

/* ---------------- one of them ---------------- */
const TWO = 'grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-start gap-8 max-md:grid-cols-1 max-md:gap-6'
export function MailWordsModal({ k, level }: { k: MailKey | 'every'; level: number }) {
  return k === 'every' ? <EveryMail level={level} /> : <OneMail key={k} k={k} level={level} />
}
function OneMail({ k, level }: { k: MailKey; level: number }) {
  const s = useStore()
  const spec = mailOf(k)
  const saved = wordsOf(s.rules, k)
  const [w, setW] = React.useState<MailWords>(saved)
  const [busy, setBusy] = React.useState(false)
  const same = (a: MailWords, b: MailWords) => a.subject === b.subject && a.body === b.body
  const bad = !w.subject.trim() || !w.body.trim() || strayFills(`${w.subject}\n${w.body}`, spec.fills).length > 0
  const look = sampleMail(s, k, w)
  const save = () => {
    s.commit((st) => { const all = { ...(st.rules.mailWords || {}) }; if (same(w, spec.usual)) delete all[k]; else all[k] = { subject: w.subject.trim(), body: w.body.trim() }; st.rules.mailWords = all }, undefined, { undo: false })
    s.close()
  }
  return (
    <Modal level={level} size="lg" onClose={s.close} title={spec.label} sub={`Goes to the ${spec.who.toLowerCase()}`} inlineClose footer={
      <div className="flex w-full flex-wrap items-center gap-2">
        <button type="button" disabled={busy || bad} onClick={async () => { setBusy(true); await sendTest(s, look); setBusy(false) }} className="min-h-9 text-[0.9375rem] font-semibold text-brand-700 hover:underline disabled:opacity-50" data-mail-test-one>{busy ? 'Sending' : 'Send me a test'}</button>
        {!same(w, spec.usual) && <button type="button" onClick={() => setW(spec.usual)} className="ml-3 min-h-9 text-[0.9375rem] font-semibold text-brand-700 hover:underline" data-mail-usual>Reset</button>}
        <span className="ml-auto flex gap-2 max-sm:ml-0 max-sm:w-full max-sm:[&>*]:flex-1"><Button onClick={s.close}>Cancel</Button><Button variant="primary" disabled={bad || same(w, saved)} onClick={save} data-mail-save>Save</Button></span>
      </div>
    }>
      {k === 'estimate' && !s.rules.email?.estimates && <p className="mb-5 mt-0 rounded-[0.875rem] bg-wash px-4 py-3 text-[0.9375rem] leading-snug text-ink-2" data-mail-est-qb>QuickBooks sends your estimates now, with the words set there. These are used once Estimates has its own address on the Email page.</p>}
      <div className={TWO} data-mail-words-edit={k}>
        <WordsFields words={w} onChange={setW} fills={spec.fills} />
        <MailPreview subject={look.subject} html={look.html} />
      </div>
    </Modal>
  )
}

/* ---------------- what's the same on all of them ---------------- */
/** a picture made small enough for an email, kept see-through */
async function smallLogo(file: File): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url })
    const w = img.naturalWidth || 520, h = img.naturalHeight || 200, k = Math.min(1, 520 / w, 400 / h)
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/png')
  } finally { URL.revokeObjectURL(url) }
}
/** (Dec 28, 19:19, Jacob: "you want to make different styles, fonts") how every email looks, as a small picture of each */
const LOOKS: { k: MailStyle; label: string }[] = [{ k: 'green', label: 'Green' }, { k: 'light', label: 'White' }, { k: 'plain', label: 'Plain letter' }]
function LookPick({ value, onChange }: { value: MailStyle; onChange: (k: MailStyle) => void }) {
  const LINE = 'block h-[0.1875rem] rounded-full bg-[#d5cfc4]'
  return (
    <div role="radiogroup" aria-label="How every email looks" className="grid grid-cols-3 gap-2.5">
      {LOOKS.map((x) => (
        <button key={x.k} type="button" role="radio" aria-checked={value === x.k} onClick={() => onChange(x.k)} data-mail-style-pick={x.k} className="group flex flex-col items-center gap-1.5 rounded-[0.875rem] outline-none focus-visible:ring-[0.1875rem] focus-visible:ring-brand-100">
          <span className={cn('relative flex h-24 w-full flex-col overflow-hidden rounded-[0.75rem] border-[1.5px] p-2 transition-colors', x.k === 'plain' ? 'bg-white' : 'bg-[#efebe4]', value === x.k ? 'border-forest-600' : 'border-line group-hover:border-[#cbc4b8]')} aria-hidden>
            <span className={cn('flex min-h-0 flex-1 flex-col overflow-hidden', x.k !== 'plain' && 'rounded-[0.375rem] bg-white')}>
              {x.k === 'green' ? <span className="flex h-5 shrink-0 items-center bg-forest-700 px-1.5"><span className="h-1 w-7 rounded-full bg-[#f7f4ed]" /></span>
                : <span className={cn('flex h-5 shrink-0 items-center px-1.5', x.k === 'light' && 'border-t-[0.1875rem] border-forest-700')}><span className="h-1 w-7 rounded-full bg-forest-700" /></span>}
              <span className="flex flex-col gap-1 px-1.5 pt-1"><span className={cn(LINE, 'w-full')} /><span className={cn(LINE, 'w-3/4')} /><span className="mt-0.5 block h-4 w-full rounded-[0.1875rem] bg-[#e6eee9]" /><span className={cn(LINE, 'w-1/2')} /></span>
            </span>
            {value === x.k && <span className="absolute bottom-1.5 right-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full bg-forest-600 text-white"><Check className="h-3 w-3" strokeWidth={3.2} /></span>}
          </span>
          <span className={cn('text-[0.875rem]', value === x.k ? 'font-semibold text-ink' : 'text-ink-2')}>{x.label}</span>
        </button>
      ))}
    </div>
  )
}
function EveryMail({ level }: { level: number }) {
  const s = useStore()
  const [style, setStyle] = React.useState<MailStyle>(s.rules.mailLook?.style || 'green'), [font, setFont] = React.useState<MailFont>(s.rules.mailLook?.font || 'clean')
  const [sign, setSign] = React.useState(signOf(s.rules)), [foot, setFoot] = React.useState(footOf(s.rules))
  const [logo, setLogo] = React.useState(''), [busy, setBusy] = React.useState(false)
  const pick = React.useRef<HTMLInputElement>(null)
  const me = PEOPLE[realMe(s)]?.name || 'Cobblestone Tile'
  const rules = { ...s.rules, mailLook: { ...(s.rules.mailLook || {}), sign, foot, style, font, ...(logo ? { logo: 'new' } : {}) } }
  const look = sampleMail({ ...s, rules } as Store, 'deposit')
  const html = logo ? look.html.replace(/<img src="[^"]*"/, `<img src="${logo}"`) : look.html
  const stray = strayFills(sign, ['my name'])
  const changed = sign !== signOf(s.rules) || foot !== footOf(s.rules) || style !== (s.rules.mailLook?.style || 'green') || font !== (s.rules.mailLook?.font || 'clean') || !!logo
  const save = async () => {
    let v = s.rules.mailLook?.logo
    if (logo) {
      setBusy(true)
      const r = REAL.mailLogo ? await REAL.mailLogo(logo).catch(() => ({ ok: false as const, why: 'Couldn’t reach the server' })) : { ok: true as const, v: 'sample' }
      setBusy(false)
      if (!r.ok) { showPop({ title: 'The logo wasn’t saved', sub: `${r.why}. The rest is still here to save.`, tone: 'warn' }); return }
      v = r.v
    }
    s.commit((st) => { st.rules.mailLook = { ...(sign.trim() && sign.trim() !== USUAL_SIGN ? { sign: sign.trim() } : {}), ...(foot.trim() && foot.trim() !== USUAL_FOOT ? { foot: foot.trim() } : {}), ...(v ? { logo: v } : {}), ...(style !== 'green' ? { style } : {}), ...(font !== 'clean' ? { font } : {}) } }, undefined, { undo: false })
    s.close()
  }
  const LABEL = 'text-[0.8125rem] font-semibold text-ink-2'
  return (
    <Modal level={level} size="lg" onClose={s.close} title="Every email" sub="The same on all of them" inlineClose footer={
      <div className="flex w-full justify-end gap-2 max-sm:[&>*]:flex-1"><Button onClick={s.close}>Cancel</Button><Button variant="primary" disabled={!changed || !!stray.length || busy} onClick={() => void save()} data-mail-save>{busy ? 'Saving' : 'Save'}</Button></div>
    }>
      <div className={TWO} data-mail-words-edit="every">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-2"><span className={LABEL}>Look</span><LookPick value={style} onChange={setStyle} /></div>
          <div className="flex flex-col gap-2">
            <span className={LABEL}>Font</span>
            <div role="radiogroup" aria-label="Font" className="grid grid-cols-2 gap-2.5">
              {([['clean', 'Clean', '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'], ['classic', 'Classic', 'Georgia, "Times New Roman", serif']] as const).map(([k, label, f]) => (
                <button key={k} type="button" role="radio" aria-checked={font === k} onClick={() => setFont(k)} data-mail-font-pick={k} style={{ fontFamily: f }} className={cn('flex h-12 items-center justify-center rounded-[0.75rem] border-[1.5px] bg-white text-[1.0625rem] outline-none transition-colors focus-visible:ring-[0.1875rem] focus-visible:ring-brand-100', font === k ? 'border-forest-600 text-ink' : 'border-line text-ink-2 hover:border-[#cbc4b8]')}>{label}</button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <span className={LABEL}>Logo</span>
            <span className="flex items-center gap-4">
              <span className="inline-flex h-20 w-32 items-center justify-center rounded-[0.875rem] border border-line bg-[#ffffff] p-3"><img src={logo || (s.rules.mailLook?.logo && REAL.mailLogo ? `/api/logo?v=${encodeURIComponent(s.rules.mailLook.logo)}` : '/logo-email-wide.png')} alt="Your logo" className="max-h-full max-w-full object-contain" data-mail-logo /></span>
              <Button icon={<Upload />} onClick={() => pick.current?.click()} data-mail-logo-pick>Change the logo</Button>
              <input ref={pick} type="file" accept="image/*" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { setLogo(await smallLogo(f)) } catch { showPop({ title: 'That picture couldn’t be opened', sub: 'Use a PNG or a JPG.', tone: 'warn' }) } }} data-mail-logo-file />
            </span>
          </div>
          <label className="flex flex-col gap-1.5"><span className={LABEL}>Sign-off</span><TextArea mic={false} value={sign} onChange={(e) => setSign(e.target.value)} className="min-h-[7rem] text-[0.9375rem] leading-relaxed" data-mail-sign /></label>
          {stray.length > 0 ? <p className="m-0 text-[0.875rem] font-medium leading-snug text-bad-600">Tile OS doesn’t know {stray.join(', ')}. Use {'{my name}'}.</p> : <p className="-mt-3 text-[0.8125rem] leading-snug text-muted">{'{my name}'} is whoever sends it: {fillBody('{my name}', { 'my name': me })} for you.</p>}
          <label className="flex flex-col gap-1.5"><span className={LABEL}>The line at the bottom</span><TextArea mic={false} value={foot} onChange={(e) => setFoot(e.target.value)} placeholder="Your address, phone or website" className="min-h-[4.5rem] text-[0.9375rem] leading-relaxed" data-mail-foot /></label>
        </div>
        <MailPreview subject={look.subject} html={html} />
      </div>
    </Modal>
  )
}
