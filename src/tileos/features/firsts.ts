import { create } from 'zustand'

/** (Dec 9) one of the three to start with on your own Today: its number from the top of the page (1, 2, 3), and why
 *  (the company's AI's words; empty when the rules picked it) */
export type FirstMark = { n: number; why: string; /** (Dec 21) the one Today has next: its window says Next, and why */ next?: boolean }
/** Today keeps it here while it's open, so a to-do's or a step's window says it too: "Start with this", and why. Keyed
 *  by a to-do's id or a step's "s:job:step" */
export const useFirsts = create<{ map: Record<string, FirstMark> }>(() => ({ map: {} }))
