/* (Dec 28, Jacob: "I love how you like integrated the green with the logo… it's not too much, but at the same time, it's not
 * just plain") Cobblestone's stone, faint, on Cobblestone's green: the side menu, the top of a window, what's next on Today */
import { MARK } from '@/tileos/features/docpaper'
import { cn } from '@/tileos/lib/utils'

export const Stone = ({ className }: { className: string }) => <span aria-hidden className={cn('pointer-events-none absolute block opacity-[.06] [&_path]:!fill-[#f6f3ec]', className)} dangerouslySetInnerHTML={{ __html: MARK }} />
