/* (Dec 24, Jacob: "every single page, every single button… super simple and clean") a page's top: its one main button,
 * and ··· beside it for the rest — the same on every page, on a phone too (no row of buttons before the list) */
import * as React from 'react'
import { MoreHorizontal } from 'lucide-react'
import { Button, BAR_ROUND } from './core'
import { Menu, MenuItem } from './overlay'

export type MoreItem = { label: string; icon?: React.ReactNode; onSelect: () => void; hint?: string; mark?: string; markValue?: string }
export function PageMore({ items, label = 'More' }: { items: (MoreItem | null | false | undefined)[]; label?: string }) {
  const list = items.filter(Boolean) as MoreItem[]
  if (!list.length) return null
  return (
    <Menu align="end" width={290} trigger={<Button icon={<MoreHorizontal />} aria-label={label} title={label} className={BAR_ROUND} data-page-more />}>
      {list.map((x) => <MenuItem key={x.label} icon={x.icon} hint={x.hint} onSelect={x.onSelect} {...(x.mark ? { [x.mark]: x.markValue ?? '' } : {})}>{x.label}</MenuItem>)}
    </Menu>
  )
}
