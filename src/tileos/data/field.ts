/* Field records: the daily diary per room (with photos and videos) and the installer POs.
 * The diary is what the crew sends each day, measured against the original plan of rooms and surfaces. */
import type { PersonKey, SwatchKey } from './model'
import type { LogLine } from './work'

export interface Media {
  id: string
  kind: 'photo' | 'video'
  /** demo photos are drawn from the tile itself; real uploads carry a local url */
  sw?: SwatchKey
  url?: string
  cap: string
  dur?: string
  surface?: string
  /** (Dec 7) kept for real: the project's file it is (in the company's storage) — what's shown, not a link on the phone */
  fileId?: string
}
export interface DiaryItem { surface: string; from: number; to: number }
export interface DiaryRoom { room: string; items: DiaryItem[]; media: Media[]; note?: string; /** (Dec 29) what he said about it, walking the job: what's done, what isn't. The team reads it, a contractor doesn't */ say?: string; /** the walls and floors he said aren't done */ no?: string[]; /** (Dec 29, 18:54, Jacob: "have the videos and pictures from each area") its own part of the video he walked it with: which one, from when till when (seconds) */ clip?: Clip }
export interface Clip { of: string; from: number; to: number }
export interface DiaryEntry {
  id: string
  date: string
  day: string
  who: PersonKey
  workers?: number
  rooms: DiaryRoom[]
  issues?: string[]
  tomorrow?: string[]
  /** (Dec 27) sent on to the contractor's people: who got it, and when */
  shared?: { to: string[]; day: string; time: string }
  note?: string
  /** (Dec 4) the time it was sent ("5:12 PM") and who sent it (who is the crew it's about) */
  time?: string
  by?: PersonKey
  /** (Dec 29, 13:07, Jacob: "I gotta be able to upload and move on to the next thing") filmed, and saved that second: what he said is
   *  still going in by itself. no: it couldn't, and why */
  filling?: { no?: string }
  /** everything he said in it, as it was written down */
  heard?: string
  /** its first one, on a job that was going already: what was done before (on no bill, nobody's pay), and where each was */
  before?: { room: string; surface: string; from: number; to: number }[]
}

let mid = 0
const P = (sw: SwatchKey, cap: string, surface?: string): Media => ({ id: 'm' + ++mid, kind: 'photo', sw, cap, surface })
const V = (sw: SwatchKey, cap: string, dur: string, surface?: string): Media => ({ id: 'm' + ++mid, kind: 'video', sw, cap, dur, surface })
const I = (surface: string, from: number, to: number): DiaryItem => ({ surface, from, to })

/* 119 Park Place — Philip and 4 workers, Sep 14 to Sep 26. Every number below adds up to today's room progress. */
export const DIARY0: Record<string, DiaryEntry[]> = {
  '119': [
    {
      id: 'd119-0926', date: 'Sep 26', day: 'Sat, Sep 26', who: 'philip', workers: 4,
      rooms: [
        { room: 'Guest Bath', items: [I('Shower walls', 40, 55), I('Niche', 0, 50)], media: [P('subway', 'Shower walls at 55%', 'Shower walls'), P('subway', 'Niche. Mitered edges started', 'Niche')] },
        { room: 'Master Bath', items: [I('Shower wall A', 70, 80), I('Shower wall B', 20, 40)], media: [V('toscana', 'Master shower · walk-around', '0:42', 'Shower wall A')] },
      ],
      tomorrow: ['Guest Bath', 'Powder Room'],
      note: 'Monday: guest bath walls and the powder floor.',
    },
    {
      id: 'd119-0925', date: 'Sep 25', day: 'Fri, Sep 25', who: 'philip', workers: 4, shared: { to: ['GC project manager'], day: '2026-09-25', time: '4:05 PM' },
      rooms: [
        { room: 'Master Bath', items: [I('Shower wall A', 40, 70), I('Shower wall B', 0, 20)], media: [P('toscana', 'Wall A. Full tile at the doorway', 'Shower wall A'), P('toscana', 'Wall B. Niche layout marked', 'Shower wall B')] },
        { room: 'Girls Bath', items: [], media: [], note: '4 of 6 brass profiles arrived. Corners wait for the last 2.' },
      ],
      issues: ['2 brass profiles still to come for the girls bath corners'],
    },
    {
      id: 'd119-0924', date: 'Sep 24', day: 'Thu, Sep 24', who: 'philip', workers: 4,
      rooms: [
        { room: 'Master Bath', items: [I('Shower wall A', 0, 40)], media: [P('toscana', 'Wall A · vertical stack', 'Shower wall A')] },
        { room: 'Guest Bath', items: [I('Shower walls', 25, 40)], media: [P('subway', 'Guest shower walls at 40%', 'Shower walls')] },
        { room: 'Boys Bath', items: [I('Shower walls', 0, 20)], media: [], note: 'Client asked for the main walls full height · CO-004. Holding at 3 ft.' },
      ],
      issues: ['Client asked for full height in the boys bath (CO-004)'],
    },
    {
      id: 'd119-0923', date: 'Sep 23', day: 'Wed, Sep 23', who: 'philip', workers: 4,
      rooms: [
        { room: 'Guest Bath', items: [I('Shower walls', 0, 25)], media: [P('subway', 'Starting the shower walls from the top', 'Shower walls')] },
        { room: 'Girls Bath', items: [I('Shower walls', 30, 60)], media: [V('pearl', 'Girls shower walls', '0:18', 'Shower walls')] },
      ],
    },
    {
      id: 'd119-0922', date: 'Sep 22', day: 'Tue, Sep 22', who: 'philip', workers: 4,
      rooms: [
        { room: 'Girls Bath', items: [I('Main walls', 50, 100), I('Shower walls', 0, 30)], media: [P('pearl', 'Main walls finished at 3 ft', 'Main walls')] },
        { room: 'Boys Bath', items: [I('Main walls', 60, 100)], media: [P('pearl', 'Main walls to 3 ft', 'Main walls')] },
        { room: 'Master Bath', items: [], media: [P('hex', 'Shower drain. Question for the plumber', 'Shower floor')], note: 'Not starting the shower floor until the plumber confirms the drain.' },
      ],
      issues: ['Master shower drain. Waiting on the plumber'],
    },
    {
      id: 'd119-0921', date: 'Sep 21', day: 'Mon, Sep 21', who: 'philip', workers: 4,
      rooms: [
        { room: 'Boys Bath', items: [I('Floor', 60, 100), I('Main walls', 0, 60)], media: [P('pearl', 'Main walls going up', 'Main walls')] },
        { room: 'Girls Bath', items: [I('Main walls', 0, 50)], media: [P('pearl', 'Main walls, offset 1/2', 'Main walls')] },
      ],
    },
    {
      id: 'd119-0918', date: 'Sep 18', day: 'Fri, Sep 18', who: 'philip', workers: 4,
      rooms: [
        { room: 'Girls Bath', items: [I('Floor', 0, 100)], media: [P('bianco', 'Girls bath floor finished', 'Floor')] },
        { room: 'Boys Bath', items: [I('Floor', 0, 60)], media: [P('bianco', 'Long side to the door', 'Floor')] },
      ],
    },
    {
      id: 'd119-0917', date: 'Sep 17', day: 'Thu, Sep 17', who: 'philip', workers: 4,
      rooms: [
        { room: 'Kitchen', items: [I('Backsplash', 50, 100), I('Range wall', 0, 100)], media: [P('calacatta', 'Kitchen finished', 'Range wall'), V('calacatta', 'Kitchen walk-around', '0:34', 'Backsplash')], note: 'Kitchen finished.' },
      ],
    },
    {
      id: 'd119-0916', date: 'Sep 16', day: 'Wed, Sep 16', who: 'philip', workers: 4,
      rooms: [
        { room: 'Guest Bath', items: [I('Shower floor', 0, 100)], media: [P('hex', 'Shower floor pitched to the drain', 'Shower floor')] },
        { room: 'Kitchen', items: [I('Backsplash', 0, 50)], media: [P('calacatta', 'Backsplash centered on the range', 'Backsplash')] },
      ],
    },
    {
      id: 'd119-0915', date: 'Sep 15', day: 'Tue, Sep 15', who: 'philip', workers: 4,
      rooms: [
        { room: 'Guest Bath', items: [I('Floor', 60, 100), I('Curb', 0, 100)], media: [P('bianco', 'Guest bath floor finished', 'Floor'), V('bianco', 'Floor and curb', '0:21', 'Floor')] },
      ],
    },
    {
      id: 'd119-0914', date: 'Sep 14', day: 'Mon, Sep 14', who: 'philip', workers: 4,
      rooms: [
        { room: 'Guest Bath', items: [I('Floor', 0, 60)], media: [P('bianco', 'First rows, long side to the door', 'Floor')], note: 'Started in the guest bath.' },
      ],
    },
  ],
  '118': [
    {
      id: 'd118-0926', date: 'Sep 26', day: 'Sat, Sep 26', who: 'leo', workers: 2,
      rooms: [
        { room: 'Kitchen', items: [I('Wall B – Sink', 0, 40)], media: [P('calacatta', 'Sink wall, centered on the window', 'Wall B – Sink')] },
        { room: 'Hall Bath', items: [I('Tub walls', 30, 50)], media: [P('subway', 'Tub walls at 50%', 'Tub walls')], note: 'Edges wait on the satin nickel trim.' },
      ],
      issues: ['Metal trim still not here · PO-1042'],
    },
    {
      id: 'd118-0925', date: 'Sep 25', day: 'Fri, Sep 25', who: 'leo', workers: 2,
      rooms: [
        { room: 'Master Bath', items: [I('Vanity wall', 0, 100)], media: [P('calacatta', 'Vanity wall finished', 'Vanity wall')] },
        { room: 'Hall Bath', items: [I('Tub walls', 0, 30)], media: [] },
      ],
    },
  ],
  '2385': [
    {
      id: 'd2385-0926', date: 'Sep 26', day: 'Sat, Sep 26', who: 'alex', workers: 3,
      rooms: [{ room: 'Ballroom', items: [I('Epoxy grout', 40, 70)], media: [P('grigio', 'Epoxy grout on the ballroom field', 'Epoxy grout'), V('grigio', 'Ballroom walk-through', '0:24', 'Epoxy grout')], note: 'About a day of epoxy left.' }],
      tomorrow: ['Ballroom'],
    },
    {
      id: 'd2385-0925', date: 'Sep 25', day: 'Fri, Sep 25', who: 'alex', workers: 3,
      rooms: [{ room: 'Ballroom', items: [I('Border', 70, 100), I('Epoxy grout', 0, 40)], media: [P('calacatta', 'Border finished all around', 'Border')] }],
    },
  ],
  '24c': [
    {
      id: 'd24c-0926', date: 'Sep 26', day: 'Sat, Sep 26', who: 'walter', workers: 3,
      rooms: [{ room: 'Basement bath', items: [], media: [P('subway', 'Walls prepped, waiting on tile', 'Walls')], note: 'Walls are prepped, still waiting on 12 boxes of wall tile from the store.' }],
      issues: ['12 boxes of T-06 still outstanding'],
    },
    {
      id: 'd24c-0925', date: 'Sep 25', day: 'Fri, Sep 25', who: 'walter', workers: 3,
      rooms: [{ room: 'Basement bath', items: [I('Floor', 70, 100)], media: [P('bianco', 'Basement bath floor grouted', 'Floor')] }],
    },
  ],
}

/* ================= installer POs (what we pay the crew for this project) ================= */
export interface IPOLine { item: string; qty: string; amount: number; itemId?: string; n?: number; rate?: number; /** the room it's in, as on the estimate */ room?: string; /** (Dec 29) and the floor that room is on: "1st floor" */ floor?: string; /** the estimate's own words for it (lib/memo: what's shown of them) */ note?: string; /** (Dec 30) what the estimate says of the whole room, right under its name ("Marble"): on each of its lines */ about?: string; /** (Dec 31) it's part of the job with no pay of its own (metals): on purpose, never a price that's missing */ free?: boolean }
export interface IPOChange { co: string; text: string; qty: string; amount: number; status: 'pending' | 'sent' | 'accepted' }
/** (Dec 26, 21:00, Jacob: "I want David to review it first… make modifications, something very easy") a PO looked over
 *  before it goes: he got it on a page of his own (lib/pocheck.server), changed what he wanted, and sent it on to the
 *  installer, or back with a note */
export interface IPOCheck {
  /** who looks it over, and when he got it (ISO); who asked him to; what the customer pays (his page says how much of it this is) */
  who: string; key?: string; at: string; from?: string; sold?: number
  /** (Dec 29) and for each line of it (0: it's in another line's price) and each room priced as one, the most of it installers
   *  should get (a percent), and whoever else has a PO on the job: he sees it the way the office does */
  est?: { lines: number[]; rooms?: Record<string, number> }; limit?: number; also?: { sum: number; who: string }
  /** it didn't reach him: why */
  missed?: string
  /** (Dec 29) how it went out: WhatsApp, email */
  by?: string[]
  /** (Dec 29) the office's number can't write to him: it has to go from Jacob's own WhatsApp; when it did; and when he opened his page */
  own?: boolean; mine?: string; seen?: string
  /** a PO that's out already: the change he looks at (the PO stays as it is until he sends it on), and the estimates it adds */
  lines?: IPOLine[]; ests?: string[]
  /** sent on (true) or back (false); none yet: he has it */
  ok?: boolean; said?: string; note?: string
  /** what he changed, in words (each kind of change once: lib/poline briefOf), and what it came to before */
  changed?: string[]; before?: number
  /** the office's app did the rest (its to-do, the project's history, QuickBooks) */
  done?: boolean
}
/** (Dec 26, 21:00, Jacob: "what if I want to send a PO to a few people? And I'll see who accepts it… with their pricing…
 *  I don't want to send it and then I'm going to be screwed") one job put to a few installers, each with his own
 *  prices: can you do it? A yes is only that. Nobody has the job until the office gives it to one of them */
export interface AskOne { crew: PersonKey; lines: IPOLine[]; missed?: string; answer?: { say: 'yes' | 'no' | 'price'; at: string; reason?: string; /** his own prices */ lines?: IPOLine[]; note?: string } }
export interface Ask { id: string; /** the estimates it's for (none: the whole job) */ ests?: string[]; jobId: string; date: string; at: string; by: PersonKey; list: AskOne[]; /** who got it, and his PO ('none': closed, nobody did) */ given?: PersonKey | 'none'; po?: string; /** the others were told it's taken */ told?: boolean }
export interface IPO { id: string; /** (Dec 26, 22:20, Jacob: "if it's in a separate estimate, then I want to convert just that") the estimates in QuickBooks it's made from (their ids).
   *  None: made before that, for all of the job's */ ests?: string[]; /** (Dec 26) someone looks it over first */ check?: IPOCheck; jobId: string; crew: PersonKey; status: 'Draft' | 'Sent' | 'Accepted' | 'Rejected'; date: string; lines: IPOLine[]; changes: IPOChange[]; log: LogLine[]; reason?: string; /** revision number once it's been changed after he had it */ rev?: number; /** the last time Tile OS emailed it to him, and where */ mailed?: { at: string; to: string }; /** (Dec 25) his answer on his own page, to the revision he saw */ answer?: { ok: boolean; reason?: string; at: string; rev: number }; /** (Dec 26) a second installer on the job, for a part of it: his own PO — the job's installer, and the job's PO, stay who
   *  they were */ extra?: boolean; /** (Dec 25) it didn't reach him (no number, WhatsApp said no): why */ missed?: string; /** (Dec 29) how it went out: WhatsApp, email */ by?: string[]; /** (Dec 29) the same as on the check: from his own WhatsApp, when, and this revision's page opened */ own?: boolean; mine?: string; seen?: { rev: number; at: string }; /** (Dec 25) its copy in QuickBooks: its id and number there, or why it isn't in yet */ qb?: { key: string; id?: string; doc?: string; error?: string; closed?: boolean; /** (Dec 31) 2: its lines there are how many × his rate */ v?: number } }

const LL = (date: string, who: PersonKey, text: string): LogLine => ({ date, who, text })
export const IPOS0: IPO[] = [
  {
    id: 'IPO-119', jobId: '119', crew: 'philip', status: 'Accepted', date: 'Sep 12',
    lines: [
      { item: 'Floor tile. Set and grout', qty: '330 SF', amount: 4950, itemId: 'i-floor', n: 330, rate: 15 },
      { item: 'Wall tile. Set and grout', qty: '650 SF', amount: 11700, itemId: 'i-wall', n: 650, rate: 18 },
      { item: 'Mosaic · shower floors', qty: '28 SF', amount: 840, itemId: 'i-mosaic', n: 28, rate: 30 },
      { item: 'Metal edges and corners', qty: 'All rooms', amount: 900, itemId: 'i-edge' },
    ],
    changes: [
      { co: 'CO-003', text: 'Powder accent wall to 48″', qty: '+8 SF', amount: 160, status: 'accepted' },
      { co: 'CO-004', text: 'Boys bath main walls to full height', qty: '+96 SF wall tile', amount: 1730, status: 'pending' },
    ],
    log: [LL('Sep 12', 'ys', 'Sent to Philip with the installer package'), LL('Sep 12', 'philip', 'Accepted'), LL('Sep 12', 'ys', 'CO-003 added · +8 SF'), LL('Sep 12', 'philip', 'Accepted CO-003')],
  },
  {
    id: 'IPO-118', jobId: '118', crew: 'leo', status: 'Accepted', date: 'Sep 4',
    lines: [
      { item: 'Floor tile. Set and grout', qty: '300 SF', amount: 4500, itemId: 'i-floor', n: 300, rate: 15 },
      { item: 'Wall tile. Set and grout', qty: '310 SF', amount: 5580, itemId: 'i-wall', n: 310, rate: 18 },
      { item: 'Metal edges and corners', qty: '40 pieces', amount: 600, itemId: 'i-edge' },
    ],
    changes: [{ co: 'CO-001', text: 'Kitchen backsplash return', qty: '+12 SF', amount: 220, status: 'accepted' }],
    log: [LL('Sep 4', 'ys', 'Sent to Leo'), LL('Sep 5', 'leo', 'Accepted')],
  },
  {
    id: 'IPO-24C', jobId: '24c', crew: 'walter', status: 'Accepted', date: 'Aug 10',
    lines: [{ item: 'Floor tile. Set and grout', qty: 'about 190 SF', amount: 2850 }, { item: 'Wall tile. Set and grout', qty: 'about 260 SF', amount: 4680 }],
    changes: [],
    log: [LL('Aug 10', 'ys', 'Sent to Walter'), LL('Aug 11', 'walter', 'Accepted')],
  },
  {
    id: 'IPO-2385', jobId: '2385', crew: 'alex', status: 'Accepted', date: 'Jul 17',
    lines: [{ item: 'Ballroom field tile · set', qty: 'about 1,800 SF', amount: 21600 }, { item: 'Border and powder rooms', qty: 'about 420 SF', amount: 6300 }],
    changes: [{ co: 'CO-002', text: 'Ballroom epoxy grout upgrade', qty: 'Ballroom', amount: 1400, status: 'accepted' }],
    log: [LL('Jul 17', 'ys', 'Sent to Alex'), LL('Jul 17', 'alex', 'Accepted')],
  },
  {
    id: 'IPO-828', jobId: '828', crew: 'philip', status: 'Accepted', date: 'Jul 29',
    lines: [{ item: 'Lobby and entrance. Set and grout', qty: 'about 1,400 SF', amount: 16800 }],
    changes: [],
    log: [LL('Jul 29', 'ys', 'Sent to Philip'), LL('Jul 29', 'philip', 'Accepted')],
  },
]
