/* How each wall and floor is set, and the coverage numbers the material takeoff runs on.
 * The numbers are standard industry figures to start from — the company changes them in Settings
 * so the math matches how its crews really use material. */

export type SurfKind = 'floor' | 'wall' | 'shower-floor'
export type MethodKey = 'slab' | 'mud' | 'slu' | 'membrane' | 'mudpan' | 'cbuwp' | 'cbu' | 'foam' | 'drywall' | 'wpwall' | 'skim'

/* (Dec 24, Jacob: "underlayment I need only for floors. You don't have to include that for walls. But the walls we
   need thinset usually. And waterproofing for… wet walls") a floor: its underlayment (or none). A wall: thinset — and a
   wet wall waterproofing too. A shower floor: the mud pan. The old wall choices (board, foam, skim) aren't offered —
   a wall set on one before reads as the nearest (lib: methodOf) */
export const METHODS: Record<MethodKey, { label: string; short: string; kinds: SurfKind[]; layers: string }> = {
  mud: { label: 'Mud bed', short: 'Mud bed', kinds: ['floor'], layers: 'Wire mesh, sand and Portland, then thinset' },
  slu: { label: 'Self-leveler', short: 'Self-leveler', kinds: ['floor'], layers: 'Primer and self-leveler, then thinset' },
  membrane: { label: 'Uncoupling mat', short: 'Uncoupling mat', kinds: ['floor'], layers: 'Strata_Mat or Ditra, set in thinset' },
  slab: { label: 'No underlayment', short: 'None', kinds: ['floor'], layers: 'Thinset straight on the floor' },
  mudpan: { label: 'Mud pan', short: 'Mud pan', kinds: ['shower-floor'], layers: 'Liner, then sloped sand and Portland' },
  drywall: { label: 'Thinset', short: 'Thinset', kinds: ['wall'], layers: 'Thinset straight on the wall' },
  wpwall: { label: 'Waterproofing', short: 'Waterproofing', kinds: ['wall'], layers: 'Liquid waterproofing, 2 coats, then thinset' },
  cbuwp: { label: 'Waterproofing', short: 'Waterproofing', kinds: [], layers: 'Liquid waterproofing, 2 coats, then thinset' },
  cbu: { label: 'Thinset', short: 'Thinset', kinds: [], layers: 'Thinset straight on the wall' },
  foam: { label: 'Waterproofing', short: 'Waterproofing', kinds: [], layers: 'Liquid waterproofing, 2 coats, then thinset' },
  skim: { label: 'Thinset', short: 'Thinset', kinds: [], layers: 'Thinset straight on the wall' },
}
/** a wall set on an old choice: the nearest one now (board and waterproofing, foam: waterproofing; board, skim: thinset) */
export const OLD_WALL: Partial<Record<MethodKey, MethodKey>> = { cbuwp: 'wpwall', foam: 'wpwall', cbu: 'drywall', skim: 'drywall' }

export interface MatRules {
  thinSmall: number
  thinMed: number
  thinLarge: number
  thinBond: number
  mudIn: number
  panIn: number
  sand: number
  portland: number
  mesh: number
  slu: number
  primer: number
  roll: number
  board: number
  wp: number
  foam: number
  skim: number
  /** grout: pounds in a bag */
  groutBag: number
  /** cement board screws: sheets a box covers */
  screwsBox: number
  /** mesh tape: SF of board a roll covers */
  tapeRoll: number
  /** leveling clips (tile 24″ and up): clips a tile, clips a bag */
  clipsTile: number
  clipsBag: number
  waste: number
}

export const MAT_RULES0: MatRules = {
  thinSmall: 95, thinMed: 70, thinLarge: 40, thinBond: 60,
  mudIn: 1.5, panIn: 2, sand: 15, portland: 1.5, mesh: 17,
  slu: 25, primer: 300, roll: 150, board: 15, wp: 100, foam: 32, skim: 60,
  groutBag: 25, screwsBox: 12, tapeRoll: 300, clipsTile: 3, clipsBag: 250,
  waste: 10,
}

/** the numbers as they show in Settings */
export const MAT_RULE_ROWS: { group: string; rows: { key: keyof MatRules; label: string; unit: string; step: number; min: number; max: number }[] }[] = [
  {
    group: 'Thinset · 50 lb bag',
    rows: [
      { key: 'thinSmall', label: 'Small tile · subway, mosaic', unit: 'SF a bag', step: 5, min: 30, max: 200 },
      { key: 'thinMed', label: 'Tile up to 15″', unit: 'SF a bag', step: 5, min: 30, max: 150 },
      { key: 'thinLarge', label: 'Large format, back-buttered', unit: 'SF a bag', step: 5, min: 20, max: 120 },
      { key: 'thinBond', label: 'Setting a membrane', unit: 'SF a bag', step: 5, min: 20, max: 150 },
    ],
  },
  {
    group: 'Grout',
    rows: [
      { key: 'groutBag', label: 'Grout bag', unit: 'lb a bag. Worked out from each tile’s size and joint', step: 1, min: 5, max: 50 },
    ],
  },
  {
    group: 'Mud. Sand and Portland',
    rows: [
      { key: 'mudIn', label: 'Floor mud bed', unit: 'inches', step: 0.25, min: 0.75, max: 4 },
      { key: 'panIn', label: 'Shower pan, average', unit: 'inches', step: 0.25, min: 1, max: 4 },
      { key: 'sand', label: 'Sand per 100 SF, each inch', unit: 'bags · 50 lb', step: 1, min: 5, max: 40 },
      { key: 'portland', label: 'Portland per 100 SF, each inch', unit: 'bags · 94 lb', step: 0.25, min: 0.5, max: 6 },
      { key: 'mesh', label: 'Wire mesh lath in the mud bed', unit: 'SF a sheet, with the waste. Nothing added', step: 1, min: 8, max: 40 },
    ],
  },
  {
    group: 'Underlayment and waterproofing',
    rows: [
      { key: 'slu', label: 'Self-leveler at ¼″', unit: 'SF a bag', step: 5, min: 10, max: 100 },
      { key: 'primer', label: 'Primer under the self-leveler', unit: 'SF a gallon', step: 10, min: 50, max: 600 },
      { key: 'roll', label: 'Uncoupling membrane', unit: 'SF a roll', step: 5, min: 30, max: 330 },
      { key: 'wp', label: 'Liquid waterproofing, 2 coats', unit: 'SF a pail', step: 5, min: 30, max: 250 },
    ],
  },
  {
    group: 'Leveling clips. Tile 24″ and up',
    rows: [
      { key: 'clipsTile', label: 'Clips a tile', unit: 'clips', step: 1, min: 1, max: 8 },
      { key: 'clipsBag', label: 'Clips a bag', unit: 'clips', step: 50, min: 50, max: 1000 },
    ],
  },
  {
    group: 'Extra',
    rows: [{ key: 'waste', label: 'Added to every material (not the lath)', unit: '%', step: 1, min: 0, max: 30 }],
  },
]
