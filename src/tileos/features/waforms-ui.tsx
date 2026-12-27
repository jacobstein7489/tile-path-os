/* (Dec 24, Jacob: "let's continue about WhatsApp") step 2 in the app: WhatsApp's approved messages (lib/waforms) — how
 * each one stands at Meta (read once in a while, kept here), sent to Meta from Settings → Connections → WhatsApp (the
 * admin), and the automatic ones turned on there, one by one (off till turned on; only once Meta approved it). */
import * as React from 'react'
import { create } from 'zustand'
import { Check, ChevronDown, Clock3, RefreshCw, Send } from 'lucide-react'
import { Avatar, Button } from '@/tileos/components/ui/core'
import { Menu, MenuItem, MenuSep } from '@/tileos/components/ui/overlay'
import { PEOPLE, type PersonKey } from '@/tileos/data/model'
import { TOPICS, whoGets, type WaWho } from '@/lib/wasort'
import { useStore } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { cn } from '@/tileos/lib/utils'
import { WA_FORMS, formWords, type WaAuto, type WaFormKey, type WaFormState } from '@/lib/waforms'
import { Switch } from './automations'

type FormsNow = { forms?: WaFormState[]; why?: string; at?: number; busy?: boolean }
export const useWaForms = create<FormsNow>(() => ({}))

/** how they stand at Meta — read again after ten minutes, or now (force); submit: sent to Meta first (the admin) */
export async function loadForms(o: { force?: boolean; submit?: boolean } = {}): Promise<void> {
  const st = useWaForms.getState()
  if (!REAL.waForms || st.busy) return
  if (!o.force && !o.submit && st.at && Date.now() - st.at < 10 * 60 * 1000) return
  useWaForms.setState({ busy: true })
  const r = await REAL.waForms(!!o.submit).catch((e) => ({ ok: false as const, why: String(e?.message || 'Couldn’t reach Tile OS’s server') }))
  useWaForms.setState(r.ok ? { forms: r.forms, why: undefined, at: Date.now(), busy: false } : { why: r.why, at: Date.now(), busy: false })
}
/** Meta approved it: it can go */
export const useFormReady = (key: WaFormKey) => useWaForms((s) => s.forms?.find((f) => f.key === key)?.status === 'approved')

const AUTO: WaFormKey[] = ['night', 'photos', 'remind', 'happened']
const STATUS: Record<WaFormState['status'], string> = { approved: 'Approved', pending: 'Waiting for Meta', rejected: 'Turned down', paused: 'Paused by Meta', none: 'Not sent yet', other: 'At Meta' }

export function setWaAuto(key: keyof WaAuto, on: boolean) {
  const label = key === 'which' ? 'Ask which project' : WA_FORMS.find((f) => f.key === key)?.label || 'WhatsApp'
  useStore.getState().commit((s) => { s.rules.wa = { ...(s.rules.wa || {}), [key]: on } }, `${label} · ${on ? 'on' : 'off'}`, { sub: on ? 'It goes by itself on WhatsApp from now on.' : undefined })
}

/** (Dec 27, Jacob: "how does the system know what goes where") who gets each kind of message that comes in: the usual person,
 *  or the one picked here. The job's own site manager gets what's about his job */
export function WaWhoSection() {
  const s = useStore()
  const people = s.team.filter((m) => m.status !== 'off' && m.role !== 'crew' && m.role !== 'client' && PEOPLE[m.key as PersonKey]).map((m) => m.key as PersonKey)
  const team = s.team as { key: string; role?: string; status?: string }[]
  const set = (k: keyof WaWho, p?: PersonKey) => s.commit((st) => { const w = { ...(st.rules.waWho || {}) }; if (p) w[k] = p; else delete w[k]; st.rules.waWho = w }, undefined, { undo: false })
  return (
    <div className="border-t border-line-2 px-6 py-4 max-sm:px-4" data-wa-who>
      <div className="text-[0.9375rem] font-semibold text-ink">Who gets what</div>
      <div className="mt-0.5 text-[0.875rem] text-muted">Each message goes to one person, and only their phone rings.</div>
      <div className="mt-2 flex flex-col">
        {TOPICS.map((t) => {
          const picked = s.rules.waWho?.[t.key] as PersonKey | undefined
          const usual = whoGets(t.key, { team })?.to as PersonKey | undefined
          const who = (whoGets(t.key, { team, rules: s.rules.waWho })?.to || usual) as PersonKey | undefined
          return (
            <div key={t.key} className="flex items-center gap-4 border-t border-line-2 py-3 first:border-t-0" data-wa-who-row={t.key}>
              <div className="min-w-0 flex-1">
                <div className="text-[0.9375rem] font-medium text-ink">{t.label}</div>
                <div className="text-[0.8125rem] leading-snug text-muted">{t.about}</div>
              </div>
              <Menu align="end" width={260} trigger={
                <button type="button" className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-line bg-white pl-1.5 pr-3 text-[0.875rem] font-medium text-ink transition hover:bg-wash" aria-label={`Who gets ${t.label.toLowerCase()}`} data-wa-who-pick={who || ''}>
                  {who ? <><Avatar who={who} size={26} />{PEOPLE[who]?.short}</> : <span className="pl-2 text-muted">Nobody yet</span>}<ChevronDown className="h-4 w-4 text-faint" />
                </button>
              }>
                {people.map((p) => <MenuItem key={p} icon={<Avatar who={p} size={22} />} checked={who === p} hint={PEOPLE[p]?.roleLabel} onSelect={() => set(t.key, p === usual && t.key !== 'job' ? undefined : p)} data-wa-who-person={p}>{PEOPLE[p]?.name}</MenuItem>)}
                {t.key === 'job' && picked && <><MenuSep /><MenuItem onSelect={() => set('job')} data-wa-who-usual>Each job’s own site manager</MenuItem></>}
              </Menu>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Settings → Connections → WhatsApp: the approved messages, how each stands, and the automatic ones' switches */
export function WaFormsSection() {
  const s = useStore()
  const st = useWaForms()
  const admin = !!REAL.admin
  React.useEffect(() => { void loadForms() }, [])
  const byKey = new Map((st.forms || []).map((f) => [f.key, f]))
  const toSend = !st.forms || st.forms.some((f) => f.status === 'none' || f.status === 'rejected')
  return (
    <>
    {admin && <WaWhoSection />}
    {/* (Dec 26, Jacob: "How's it going to know which job it is for?") they just wrote, so it needs no approval */}
    {admin && (
      <div className="flex items-start gap-4 border-t border-line-2 px-6 py-4 max-sm:px-4" data-wa-which-auto>
        <div className="min-w-0 flex-1">
          <div className="text-[0.9375rem] font-semibold text-ink">Ask which project</div>
          <div className="mt-0.5 text-[0.875rem] text-muted">Someone on more than one project sends a photo or a video and doesn’t say which. They get the names on WhatsApp and tap one.</div>
        </div>
        <Switch on={!!s.rules.wa?.which} onClick={() => setWaAuto('which', !s.rules.wa?.which)} label="Ask which project" />
      </div>
    )}
    <div className="border-t border-line-2 px-6 py-4 max-sm:px-4" data-wa-forms>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[0.9375rem] font-semibold text-ink">Approved messages</div>
          <div className="mt-0.5 text-[0.875rem] text-muted">To write first, WhatsApp needs messages Meta approved. Tile OS fills in the name and the project.</div>
        </div>
        <button type="button" onClick={() => void loadForms({ force: true })} disabled={st.busy} aria-label="Check again" title="Check again" className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-2 transition hover:bg-wash disabled:opacity-50" data-wa-forms-check><RefreshCw className={cn('h-4 w-4', st.busy && 'animate-spin')} /></button>
      </div>
      {st.why && <p className="mt-2 text-[0.875rem] text-bad-700" data-wa-forms-why>{st.why}</p>}
      <div className="mt-3 flex flex-col">
        {WA_FORMS.map((f) => {
          const at = byKey.get(f.key)
          const status = at?.status || (st.forms ? 'none' : undefined)
          const auto = AUTO.includes(f.key) ? (f.key as keyof WaAuto) : undefined
          const on = !!(auto && s.rules.wa?.[auto])
          return (
            <div key={f.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 border-t border-line-2 py-3 first:border-t-0" data-wa-form={f.key} data-wa-form-status={status || ''}>
              <div className="min-w-0">
                <div className="text-[0.9375rem] font-medium text-ink">{f.label}</div>
                <div className="text-[0.8125rem] leading-snug text-muted">{f.about}</div>
                <div className="mt-1.5 rounded-xl bg-wash px-3 py-2 text-[0.875rem] leading-snug text-ink-2" data-wa-form-words>{formWords(f, f.example)}</div>
                {status === 'rejected' && at?.why && <div className="mt-1 text-[0.8125rem] text-bad-700">{at.why}</div>}
              </div>
              <div className="flex flex-col items-end gap-2 pt-0.5">
                {status && (
                  <span className={cn('inline-flex items-center gap-1 whitespace-nowrap text-[0.8125rem] font-semibold', status === 'approved' ? 'text-ok-700' : status === 'rejected' || status === 'paused' ? 'text-bad-700' : 'text-muted')} data-wa-form-state>
                    {status === 'approved' ? <Check className="h-4 w-4" /> : status === 'pending' ? <Clock3 className="h-3.5 w-3.5" /> : null}{STATUS[status]}
                  </span>
                )}
                {auto && admin && (
                  <label className="inline-flex items-center gap-2 whitespace-nowrap text-[0.8125rem] text-ink-2" title={status === 'approved' ? undefined : 'Once Meta approves it'}>
                    By itself
                    <Switch on={on} disabled={status !== 'approved' && !on} onClick={() => setWaAuto(auto, !on)} label={`${f.label}: by itself`} />
                  </label>
                )}
              </div>
            </div>
          )
        })}
      </div>
      {admin && toSend && (
        <Button variant="primary" icon={<Send />} disabled={st.busy} onClick={() => void loadForms({ submit: true })} className="mt-2" data-wa-forms-send>{st.busy ? 'Sending…' : 'Send to Meta for approval'}</Button>
      )}
      {st.forms?.some((f) => f.status === 'pending') && <p className="mt-2 text-[0.8125rem] text-muted">Meta usually answers within a day.</p>}
    </div>
    </>
  )
}
