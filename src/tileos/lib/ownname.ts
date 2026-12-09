/* (Dec 9) The admin's own name. The place the company's admin took when he first signed in came named "Yaakov Stein"
 * (the sample team's admin), and he goes by Yanky Stein. A copy of the data kept somewhere older (a phone, the Lovable
 * preview's own data) kept putting the sample name back, so his name kept changing. Only the admin's place, only that
 * name: anyone else, and any other name he picks, is never touched. */
import type { Member } from '@/tileos/data/model'

const SAMPLE = /^ya+kov\s+stein$/i
/** the team with the admin's place called Yanky Stein again — null when there's nothing to put right */
export function ownName<T extends { team?: Member[] }>(d: T): T | null {
  const team = d.team || []
  const i = team.findIndex((m) => m && m.role === 'owner' && SAMPLE.test([m.first, m.last].filter(Boolean).join(' ').trim()))
  if (i < 0) return null
  return { ...d, team: team.map((m, j) => (j === i ? { ...m, first: 'Yanky', last: 'Stein' } : m)) }
}
