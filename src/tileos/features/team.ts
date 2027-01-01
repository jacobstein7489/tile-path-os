/* The admin's controls: who signs in, what they're called, and what each login sees. */
import { useStore } from '@/tileos/store'
import { PEOPLE, ROLES, pagesOf, reportsOf, type Member, type PersonKey, type Role } from '@/tileos/data/model'
import { REAL } from '@/tileos/lib/save'
import { toast } from '@/tileos/lib/pop'

const S = () => useStore.getState()
const roleName = (r: Role) => ROLES.find((x) => x.key === r)?.label.split(' · ')[0] || r

export function addMember(m: Omit<Member, 'key' | 'status'>) {
  /* already on the team with this email: that place, brought up to date — never a second one */
  const mail = (m.email || '').trim().toLowerCase()
  const there = mail ? S().team.find((x) => (x.email || '').trim().toLowerCase() === mail) : undefined
  const key = (there?.key || 'u' + Date.now().toString(36)) as PersonKey
  S().commit(
    (s) => {
      const t = there && s.team.find((x) => x.key === key)
      if (t) Object.assign(t, { ...m, uid: t.uid, status: t.uid ? t.status : 'invited' })
      else s.team.push({ ...m, key, status: 'invited' })
    },
    `${[m.first, m.last].filter(Boolean).join(' ')} is invited`,
    { undo: false, sub: `${m.email ? `An email goes to ${m.email}. ` : ''}They pick a password and land on their Today as ${roleName(m.role)}.` },
  )
  return key
}
export function updateMember(key: PersonKey, patch: Partial<Member>, msg = 'Saved') {
  S().commit((s) => {
    const m = s.team.find((x) => x.key === key)
    if (m) Object.assign(m, patch)
  }, msg, { undo: false })
}
export function setAccess(role: Role, page: string, on: boolean) {
  S().commit((s) => {
    if (page.startsWith('r-')) {
      const now = reportsOf(role, s.rules.reportsFor?.[role])
      ;(s.rules.reportsFor ||= {})[role] = on ? Array.from(new Set([...now, page])) : [...now.filter((p) => p !== page), ...(page === 'r-open' ? ['-r-open'] : [])]
      return
    }
    const cur = pagesOf(role, s.access[role], s.rules.pagesOff), off = (s.rules.pagesOff?.[role] || []).filter((p) => p !== page)
    s.access[role] = on ? Array.from(new Set([...cur, page])) : cur.filter((p) => p !== page)
    ;(s.rules.pagesOff ||= {})[role] = on ? off : [...off, page]
  })
}
export function resetAccess(role: Role) {
  const def = ROLES.find((r) => r.key === role)
  if (!def) return
  S().commit((s) => {
    s.access[role] = [...def.nav]
    if (s.rules.reportsFor) delete s.rules.reportsFor[role]
    if (s.rules.pagesOff) delete s.rules.pagesOff[role]
  }, `${roleName(role)} back to the standard pages`, { undo: false })
}

/** take someone off the team — their login stops working (the real app takes it away on the server, so a sign-in
 *  doesn't put them back); what they did stays in the history. Invite them again any time: a new email goes out. */
export function removeMember(key: PersonKey) {
  const name = PEOPLE[key]?.name || 'They'
  const m = S().team.find((x) => x.key === key)
  S().commit((s) => {
    s.team = s.team.filter((x) => x.key !== key)
    s.tasks.filter((t) => t.owner === key && t.state !== 'done').forEach((t) => (t.owner = 'ys'))
  }, `${name} removed`, { sub: 'Their login stops working. Their open tasks came back to you; everything they did stays in the history.' })
  if (REAL.removeAccess && m && (m.email || m.uid)) {
    REAL.removeAccess({ email: m.email || undefined, uid: m.uid || undefined }).catch((e) => toast.error(`${name} is off the team, but their login couldn’t be stopped: ${e?.message || 'try again'}`))
  }
}
