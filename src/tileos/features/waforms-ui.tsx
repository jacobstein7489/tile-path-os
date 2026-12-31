/* (Dec 24, Jacob: "let's continue about WhatsApp") step 2 in the app: WhatsApp's approved messages (lib/waforms) — how
 * each one stands at Meta (read once in a while, kept here), sent to Meta from Settings → Connections → WhatsApp (the
 * admin), and the automatic ones turned on there, one by one (off till turned on; only once Meta approved it). */
import { create } from 'zustand'
import { useStore } from '@/tileos/store'
import { REAL } from '@/tileos/lib/save'
import { WA_FORMS, type WaAuto, type WaFormKey, type WaFormState } from '@/lib/waforms'
import { formsOff } from '@/lib/wahand'

type FormsNow = { forms?: WaFormState[]; why?: string; at?: number; busy?: boolean }
export const useWaForms = create<FormsNow>(() => ({}))

/** how they stand at Meta — read again after ten minutes, or now (force); submit: sent to Meta first (the admin) */
export async function loadForms(o: { force?: boolean; submit?: boolean } = {}): Promise<void> {
  const st = useWaForms.getState()
  if (!REAL.waForms || st.busy) return
  /* (Dec 31) nothing goes to Meta for approval: there are none, and nobody is asked */
  if (formsOff(useStore.getState().rules)) { if (!st.forms || st.forms.length) useWaForms.setState({ forms: [], why: undefined, at: Date.now() }); return }
  if (!o.force && !o.submit && st.at && Date.now() - st.at < 10 * 60 * 1000) return
  useWaForms.setState({ busy: true })
  const r = await REAL.waForms(!!o.submit).catch((e) => ({ ok: false as const, why: String(e?.message || 'Couldn’t reach Tile OS’s server') }))
  useWaForms.setState(r.ok ? { forms: r.forms, why: undefined, at: Date.now(), busy: false } : { why: r.why, at: Date.now(), busy: false })
}
/** Meta approved it: it can go */
export const useFormReady = (key: WaFormKey) => useWaForms((s) => s.forms?.find((f) => f.key === key)?.status === 'approved')

export const STATUS: Record<WaFormState['status'], string> = { approved: 'Approved', pending: 'Waiting for Meta', rejected: 'Turned down', paused: 'Paused by Meta', none: 'Not sent yet', other: 'At Meta' }

export function setWaAuto(key: keyof WaAuto, on: boolean) {
  const label = key === 'which' ? 'Ask which job' : WA_FORMS.find((f) => f.key === key)?.label || 'WhatsApp'
  useStore.getState().commit((s) => { s.rules.wa = { ...(s.rules.wa || {}), [key]: on } }, `${label} · ${on ? 'on' : 'off'}`, { sub: on ? 'It goes by itself on WhatsApp from now on.' : undefined })
}
