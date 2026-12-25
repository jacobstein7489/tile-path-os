/* "How we got that number" — every calculated material shows its math. (Dec 25, Jacob: "how we got to 1 yard, it pops
 * up a huge thing with 1 million words") The answer in one line — all the square feet, the one rule, what it comes to —
 * and the rooms it's for in one short line under it (the rest: a tap). Never a wall of words. */
import * as React from 'react'
import { ChevronDown, ChevronRight, Calculator } from 'lucide-react'
import { cn } from '@/tileos/lib/utils'
import { qtyLabel, type TakeLine } from './takeoff'

const n1 = (x: number) => (x < 10 ? Math.round(x * 10) / 10 : Math.round(x)).toLocaleString('en-US')
/** "136 SF of mud bed ÷ 300 SF a cubic yard" → its rule, "of mud bed ÷ 300 SF a cubic yard" */
const LEAD_SF = /^\s*[\d,.]+\s*SF\s*/i
/** a note's own words, without what's said in brackets ("(a best guess, change it under …)") */
const plain = (t: string) => t.replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim()
export function CalcHow({ line, unit, waste, className, defaultOpen }: { line: TakeLine; unit: string; waste: number; className?: string; defaultOpen?: boolean }) {
  const [open, setOpen] = React.useState(!!defaultOpen)
  const [all, setAll] = React.useState(false)
  const withWaste = Math.abs(line.need - Math.ceil(line.raw - 1e-9)) > 0
  /* the same rule on every wall and floor: said once, with all their square feet */
  const rules = Array.from(new Set(line.uses.map((u) => plain(u.note.replace(LEAD_SF, '')))))
  const one = line.uses.length > 0 && rules.length === 1 && line.uses.every((u) => LEAD_SF.test(u.note))
  const sf = line.uses.reduce((n, u) => n + (u.sf || 0), 0)
  const where = line.uses.map((u) => `${u.room} ${u.surface.toLowerCase()} ${one ? `${u.sf.toLocaleString('en-US')} SF` : n1(u.raw)}`)
  const sum = `${one ? `${sf.toLocaleString('en-US')} SF ${rules[0]}` : line.uses.length === 1 ? plain(line.uses[0].note) : `${line.uses.length} walls and floors`} = ${n1(line.raw)}${withWaste ? ` + ${waste}% extra` : ''} → ${qtyLabel(line.need, unit)}${line.have ? `, ${line.have} already ordered` : ''}`
  return (
    <span className={cn('block', className)}>
      <button type="button" onClick={(e) => { e.stopPropagation(); setOpen(!open) }} className="inline-flex items-center gap-1 text-[0.75rem] font-semibold text-brand-600 hover:text-brand-700" data-calc-open>
        <Calculator className="h-3 w-3" />How we got {qtyLabel(line.need, unit)}{open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
      </button>
      {open && (
        <span className="mt-1.5 block max-w-[34rem] rounded-lg bg-wash px-3 py-2 text-[0.75rem] leading-relaxed" data-calc-how>
          <span className="block font-semibold text-ink" data-calc-sum>{sum}</span>
          {line.uses.length > 0 && (
            <span className="block text-muted" data-calc-where>
              {(all ? where : where.slice(0, 3)).join(' · ')}
              {where.length > 3 && !all && <> · <button type="button" onClick={(e) => { e.stopPropagation(); setAll(true) }} className="font-semibold text-brand-600 hover:text-brand-700">{where.length - 3} more</button></>}
            </span>
          )}
        </span>
      )}
    </span>
  )
}
