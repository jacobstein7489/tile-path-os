/* (Dec 1) one look for every small part you tap to set something — who does it, its day, where it stands, the project
 * on a new to-do: a small tile, its corners eased like a tile's edge, filled in the soft grout color, no outline. The
 * same height and letters in a window, on a form and on a list. People are the one round thing (their circles). */
export const TILE_CHIP =
  'inline-flex h-8 min-w-0 max-w-full shrink-0 items-center gap-1.5 rounded-[0.625rem] bg-wash px-2.5 text-left text-[0.875rem] font-medium leading-none text-ink-2 [&>svg]:h-4 [&>svg]:w-4 [&>svg]:shrink-0 [&>svg]:text-muted max-sm:h-9 max-sm:text-[0.9375rem]'
/** …one you can change: a step darker under the pointer and when pressed */
export const TILE_CHIP_TAP = 'cursor-pointer transition-colors hover:bg-wash-2 active:bg-wash-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300'
