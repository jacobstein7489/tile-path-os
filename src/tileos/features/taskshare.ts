/* One person does it — or two, whoever gets to it first; everyone who needs to can see it.
 *   owner     — the one person whose job it is (always exactly one)
 *   also      — others who can do it too: on their Today as well; whoever does it first closes it for all
 *   Watching  — (Dec 4) one list: whoever asked to watch it, and whoever gave it or asked for it (by itself, until they
 *               stop). They hear when it moves; if it isn't done on its day, it's on their Today in its person's card
 *               with Remind; once it's not being handled, they hear that in the morning 
 *   everyone  — pinned to the top of every login's Today until it's done */
import { useStore, NOW, meOf, clockNow, addHist, kindOfTask, watchingOf, toTrash } from '@/tileos/store'
import { offerNotify } from '@/tileos/lib/notify'
import { PEOPLE, type PersonKey, type Role } from '@/tileos/data/model'
import type { Task } from '@/tileos/data/work'

const S = () => useStore.getState()
export const followersOf = (t: Task): PersonKey[] => watchingOf(t)

export function toggleFollow(id: string, who: PersonKey, quiet = false) {
  const t0 = S().tasks.find((x) => x.id === id)
  if (!t0) return
  const on = !followersOf(t0).includes(who)
  const you = who === meOf(S().role)
  S().commit(
    (s) => {
      const t = s.tasks.find((x) => x.id === id)!
      const asked = (t.followers || []).filter((p) => p !== who)
      if (on) {
        t.followers = [...asked, who]
        if (t.unwatched) { t.unwatched = t.unwatched.filter((p) => p !== who); if (!t.unwatched.length) delete t.unwatched }
      } else {
        if (asked.length) t.followers = asked
        else delete t.followers
        /* whoever gave it or asked for it watches it by itself — stopping is kept */
        if (who === t.givenBy || who === t.by) t.unwatched = Array.from(new Set([...(t.unwatched || []), who]))
      }
      t.log.push({ date: NOW, who: meOf(s.role), text: on ? `${PEOPLE[who].name} is watching it` : `${PEOPLE[who].name} stopped watching` })
    },
    /* quiet: ticked in the Watching list — the line says it right away, no pop-up for each tick */
    quiet ? undefined : you ? (on ? 'You’re watching it' : 'You stopped watching it') : on ? `${PEOPLE[who].short} is watching it now` : `${PEOPLE[who].short} stopped watching`,
    { undo: false, sub: on ? (you ? 'You hear when it moves. If it isn’t done on its day, it’s on your Today.' : 'They hear when it moves.') : undefined },
  )
}
/** someone else can do it too: it's on their Today as well, and whoever does it first closes it for both */
export function toggleAlso(id: string, who: PersonKey, quiet = false) {
  const t0 = S().tasks.find((x) => x.id === id)
  if (!t0 || who === t0.owner) return
  const on = !(t0.also || []).includes(who)
  S().commit(
    (s) => {
      const t = s.tasks.find((x) => x.id === id)!
      const cur = (t.also || []).filter((p) => p !== t.owner)
      const next = on ? [...cur, who] : cur.filter((p) => p !== who)
      t.also = next.length ? next : undefined
      /* doing it — so not watching it */
      if (on && t.followers?.includes(who)) { t.followers = t.followers.filter((p) => p !== who); if (!t.followers.length) delete t.followers }
      const r = s.team.find((m) => m.key === who)?.role as Role | undefined
      if (on && r && !t.for.includes(r)) t.for = [...t.for, r]
      t.log.push({ date: NOW, who: meOf(s.role), text: on ? `${PEOPLE[who].name} can do it too` : `${PEOPLE[who].name} taken off it` })
    },
    /* ticked right in Who: you see it change there — nothing pops up */
    quiet ? undefined : on ? `On ${PEOPLE[who].short}’s Today too` : `Off ${PEOPLE[who].short}’s Today`,
    { undo: false, sub: !quiet && on ? 'Whoever does it first closes it for both.' : undefined },
  )
}
export function setEveryone(id: string, on: boolean) {
  S().commit(
    (s) => {
      const t = s.tasks.find((x) => x.id === id)
      if (!t) return
      t.everyone = on
      t.log.push({ date: NOW, who: meOf(s.role), text: on ? 'Pinned to everyone’s Today' : 'Unpinned from everyone’s Today' })
    },
    on ? 'Everyone sees it on their Today' : 'Back to the owner and followers',
    { undo: false, sub: on ? 'It stays at the top of every login until it’s done.' : undefined },
  )
}

/** (Dec 16) go over on site: off Today, it waits on its house (no day of its own: its visit or a meeting there is its
 *  day) — back when you're there, and on the day of a meeting there with everything else waiting there. Off: back on
 *  Today */
export function setGoOver(id: string, on: boolean) {
  const t0 = S().tasks.find((x) => x.id === id)
  const where = t0 ? S().jobs[t0.jobId]?.name : undefined
  S().commit(
    (s) => {
      const t = s.tasks.find((x) => x.id === id)
      if (!t) return
      if (on) {
        t.goOver = true
        delete t.due
        delete t.at
        delete t.dueTone
      } else delete t.goOver
      t.log.push({ date: NOW, time: clockNow(), who: meOf(s.role), text: on ? `Go over on site${where ? ` · ${where}` : ''}` : 'Back on Today' })
    },
    on ? `Go over on site${where ? ` · ${where}` : ''}` : 'Back on Today',
    { sub: on ? 'Off Today. It comes back when you’re there, or the day of a meeting there.' : undefined },
  )
}

/** the time of day it's for ("9:00 AM") — none: any time that day. It goes on its line on Today, in time order */
export function setTaskTime(id: string, at?: string) {
  S().commit((s) => {
    const t = s.tasks.find((x) => x.id === id)
    if (!t || (t.at || '') === (at || '')) return
    if (at) t.at = at
    else delete t.at
    t.log.push({ date: NOW, time: clockNow(), who: meOf(s.role), text: at ? `Time: ${at}` : 'No set time' })
  }, undefined, { undo: false })
  /* a time on a to-do of mine: the phone can say so at that time (once in a while, when notifications are off) */
  const t = S().tasks.find((x) => x.id === id)
  const me = meOf(S().role)
  if (at && t && (t.owner === me || t.also?.includes(me))) void offerNotify(at)
}

/** its day and its time taken off — it waits on Today under "No day set" until it gets one (Undo puts them back) */
export function clearTaskWhen(id: string) {
  const t0 = S().tasks.find((x) => x.id === id)
  if (!t0 || (!t0.due && !t0.at)) return
  S().commit((s) => {
    const t = s.tasks.find((x) => x.id === id)
    if (!t) return
    delete t.due
    delete t.at
    delete t.picked
    t.dueTone = 'neutral'
    t.log.push({ date: NOW, time: clockNow(), who: meOf(s.role), text: 'No day set' })
  }, 'No day set', { sub: 'It stays on Today, under No day set, until it gets one.' })
}

/** a task someone added by hand, taken off the list altogether (Undo puts it back) */
export function removeTask(id: string) {
  const t = S().tasks.find((x) => x.id === id)
  if (!t) return
  S().commit((s) => {
    s.tasks = s.tasks.filter((x) => x.id !== id)
    /* never gone without a trace: on a project it's written in What happened, like a done one — and (Dec 8) it's kept
       30 days under Done → Deleted lately, to be put back */
    if (t.jobId && s.jobs[t.jobId]) addHist(s, t.jobId, { who: meOf(s.role), kind: kindOfTask(t.type), title: `Deleted · ${t.title}` })
    toTrash(s, { id: t.id, kind: 'task', title: t.title, jobId: t.jobId || undefined, by: meOf(s.role), data: JSON.parse(JSON.stringify(t)) })
    /* someone else's: they're told — it doesn't just vanish from their list */
    const me = meOf(s.role)
    const told = Array.from(new Set([t.owner, ...(t.also || [])].filter((p): p is PersonKey => !!p && p !== me && !!PEOPLE[p])))
    if (told.length) s.notices.unshift({ id: 'nx' + Date.now(), jobId: t.jobId || undefined, text: `Deleted · ${t.title} · by ${PEOPLE[me]?.short || 'the office'}`, when: 'Just now', kind: 'field', unread: true, open: t.jobId && s.jobs[t.jobId] ? { t: 'job', id: t.jobId } : undefined, for: told })
  }, 'Deleted', { sub: t.owner && t.owner !== meOf(S().role) ? `${t.title} · ${PEOPLE[t.owner]?.short || 'They'} will see it was deleted` : t.title })
}

/** (Dec 8) a note you wrote on a to-do: changed (it says "edited"), or taken off (Undo puts it back). Only your own */
type NoteKey = { date: string; who: string; text: string; time?: string }
const sameNote = (l: NoteKey, k: NoteKey) => l.date === k.date && l.who === k.who && l.text === k.text && (l.time || '') === (k.time || '')
export function editTaskNote(id: string, k: NoteKey, text: string) {
  const me = meOf(S().role)
  if (k.who !== me || !text.trim()) return
  S().commit((s) => {
    const l = s.tasks.find((x) => x.id === id)?.log.find((y) => sameNote(y, k))
    if (!l) return
    l.text = text.trim()
    ;(l as any).edited = true
  }, undefined, { undo: false })
}
export function deleteTaskNote(id: string, k: NoteKey) {
  const me = meOf(S().role)
  if (k.who !== me) return
  S().commit((s) => {
    const t = s.tasks.find((x) => x.id === id)
    if (!t) return
    const i = t.log.findIndex((y) => sameNote(y, k))
    if (i >= 0) t.log.splice(i, 1)
  }, 'Note deleted', { sub: k.text.length > 60 ? k.text.slice(0, 60) + '…' : k.text })
}
/** (Dec 8) something deleted lately, put back as it was (a to-do on its lists again, a PO on its project) */
export function putBack(trashId: string) {
  const x = S().trash.find((y) => y.id === trashId)
  if (!x) return
  S().commit((s) => {
    s.trash = s.trash.filter((y) => y.id !== trashId)
    if (x.kind === 'task' && !s.tasks.some((t) => t.id === x.data?.id)) s.tasks.unshift(x.data)
    if (x.kind === 'ipo' && !s.ipos.some((p) => p.id === x.data?.id)) s.ipos.push(x.data)
    /* (Dec 31) a lead, with the follow-up it had */
    if (x.kind === 'lead' && !(s.leads || []).some((l) => l.id === x.data?.lead?.id)) { (s.leads ||= []).push(x.data.lead); (x.data.tasks || []).forEach((t: Task) => { if (!s.tasks.some((y) => y.id === t.id)) s.tasks.unshift(t) }) }
    if (x.jobId && s.jobs[x.jobId]) addHist(s, x.jobId, { who: meOf(s.role), kind: x.kind === 'task' ? kindOfTask(x.data?.type) : 'schedule', title: `Put back · ${x.title}` })
  }, 'Put back', { sub: x.title })
}

/** its words changed right in its window — what to do, and what it's about (empty: nothing under it) */
export function editTask(id: string, patch: { title?: string; detail?: string; /** (Dec 8) the question it waits on ("Did Philip remove the pantry?") */ check?: string }) {
  S().commit((s) => {
    const t = s.tasks.find((x) => x.id === id)
    if (!t) return
    /* (Dec 18) new words: read again — its line and its button */
    if (patch.title != null && patch.title.trim() && patch.title.trim() !== t.title) { t.title = patch.title.trim(); delete t.short; delete t.act; delete t.head; delete t.gist }
    if (patch.check != null && patch.check.trim() && patch.check.trim() !== t.check) t.check = patch.check.trim()
    /* (Dec 23) new details: the AI's line under the title is written again */
    if (patch.detail != null) { const d = patch.detail.trim(); if (d !== (t.detail || '')) { delete t.gist; delete t.act } if (d) t.detail = d; else delete t.detail }
  }, undefined, { undo: false })
}
/** who may take it off altogether: a task someone added by hand, or asked for (the app's own come and go by
 *  themselves) — the admin, or whoever added it */
export const canRemoveTask = (t: Task, me: PersonKey, admin: boolean) => !t.step && (admin || (!t.action && (t.by === me || (t.log || [])[0]?.who === me)))
/** who may change its words: the same — and (Dec 7) whoever it's for (one the admin gave them is theirs to change too).
 *  Not something to bring (that's what was asked for, in their words) */
export const canEditTask = (t: Task, me: PersonKey, admin: boolean) => !t.req && t.state !== 'done' && (canRemoveTask(t, me, admin) || (!t.step && !t.action && (t.owner === me || !!t.also?.includes(me))))
