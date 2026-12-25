/* (Dec 24, Jacob: "every single page, every single button… super simple and clean") a page's top: its one main button,
 * and ··· beside it for the rest — the same on every page, on a phone too (no row of buttons before the list) */
import * as React from 'react'
import { MoreHorizontal } from 'lucide-react'
import { Button } from './core'
import { Menu, MenuItem } from './overlay'

export type MoreItem = { label: string; icon?: React.ReactNode; onSelect: () => void; hint?: string; mark?: string; markValue?: string }
export function PageMore({ items, label = 'More' }: { items: (MoreItem | null | false | undefined)[]; label?: string }) {
  const list = items.filter(Boolean) as MoreItem[]
  if (!list.length) return null
  return (
    <Menu align="end" width={290} trigger={<Button icon={<MoreHorizontal />} aria-label={label} title={label} className="h-10 w-10 shrink-0 rounded-full border-transparent bg-wash-2 px-0 text-ink shadow-none hover:bg-wash-3 max-md:h-12 max-md:w-12 max-md:rounded-full max-md:px-0 [&>svg]:!h-[1.125rem] [&>svg]:!w-[1.125rem] [&>svg]:text-ink-2" data-page-more />}>
      {list.map((x) => <MenuItem key={x.label} icon={x.icon} hint={x.hint} onSelect={x.onSelect} {...(x.mark ? { [x.mark]: x.markValue ?? '' } : {})}>{x.label}</MenuItem>)}
    </Menu>
  )
}
