/* Items — the materials catalog the takeoff orders from (pictures, brands, how it's sold), and our labor rates.
 * Tile isn't here: the GC's tile store delivers it and we log it on the project.
 * Products come in from QuickBooks or a supplier's price list; prices are samples. */
import { askDelete } from '@/tileos/components/ui/sure'
import { smp } from '@/tileos/lib/save'
import * as React from 'react'
import { PageMore } from '@/tileos/components/ui/pagemore'
import { MoreHorizontal, RefreshCw, Plus, Upload, Package, Hammer, Truck, Check, FileSpreadsheet, Sparkles, Camera, Layers, Grid3x3, Droplets, ScrollText, PanelTop, Shovel, Ruler, Wrench, SprayCan, CircleDollarSign, HardHat, AlertTriangle, Pencil, Trash2, ListChecks } from 'lucide-react'
import { useStore } from '@/tileos/store'
import { Button, Chip, TextInput, Field, OptionCard } from '@/tileos/components/ui/core'
import { Modal, Tip, Menu, MenuItem, MenuLabel } from '@/tileos/components/ui/overlay'
import { Page, Filter, ClearFilters, Table, Th, Tr, Td, EmptyRow, Bubbles, EmptyState, GroupRow, type BubbleColor } from '@/tileos/components/ui/page'
import { SearchSelect } from '@/tileos/components/ui/select'
import { readQB, ITEM_GROUPS, type QBRead } from './qbimport'
import { loadQbPrices, qbPrice, useQbPrices } from './qbprices'
import { ProductPic } from '@/tileos/components/ProductPic'
import { cn } from '@/tileos/lib/utils'
import { PEOPLE, fmtMoney } from '@/tileos/data/model'
import { MAT_CAT, MAT_GROUPS, matGroupOf, ITEM_TYPE_LABEL, type Item, type MatCat, type MatGroup, type PicKind } from '@/tileos/data/items'
import { MAT_RULES0, type MatRules } from '@/tileos/data/takeoff'

/** the picture for any item — materials by their package, labor by a hammer */
export function ItemThumb({ item, size = 44, className }: { item?: Item; size?: number; className?: string }) {
  if (item?.photo && item.type !== 'material') return <img src={item.photo} alt={item.name} width={size} height={size} className={cn('shrink-0 rounded-xl border border-line-2 bg-white object-cover', className)} style={{ width: size, height: size }} />
  if (!item || item.type !== 'material') return <span className={cn('inline-flex shrink-0 items-center justify-center rounded-xl bg-wash-2 text-faint', className)} style={{ width: size, height: size }}>{item?.type === 'labor' ? <Hammer className="h-4 w-4" /> : <Package className="h-4 w-4" />}</span>
  const cat = MAT_CAT[item.cat || 'supplies']
  return <ProductPic kind={item.pic || 'box'} color={item.tint || cat.color} label={item.product || item.name.split(' ')[0]} sub={item.pack} photo={item.photo} size={size} className={cn('shrink-0', className)} />
}
const price = (n: number) => fmtMoney(n, { cents: n % 1 !== 0 })
/** a real photo for a product — shrunk to a light thumbnail, then shown everywhere the product is */
export function setItemPhoto(id: string, f: File) {
  const r = new FileReader()
  r.onload = () => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, 480 / Math.max(img.width, img.height))
      const cv = document.createElement('canvas')
      cv.width = Math.round(img.width * k)
      cv.height = Math.round(img.height * k)
      cv.getContext('2d')?.drawImage(img, 0, 0, cv.width, cv.height)
      const url = cv.toDataURL('image/jpeg', 0.86)
      useStore.getState().commit((s) => { const it = s.items.find((x) => x.id === id); if (it) it.photo = url }, 'Photo added', { undo: false, sub: 'It shows in the catalog, on POs and in the supplier’s email.' })
    }
    img.src = String(r.result)
  }
  r.readAsDataURL(f)
}
const CAT_ICON: Record<MatCat, React.ReactNode> = { mortar: <Layers />, grout: <Grid3x3 />, waterproofing: <Droplets />, membrane: <ScrollText />, board: <PanelTop />, prep: <Shovel />, trim: <Ruler />, supplies: <Wrench />, care: <SprayCan /> }
const CAT_COLOR: Record<MatCat, BubbleColor> = { mortar: 'indigo', grout: 'amber', waterproofing: 'blue', membrane: 'orange', board: 'violet', prep: 'cyan', trim: 'slate', supplies: 'slate', care: 'green' }

type Tab = 'ours' | 'material' | 'labor'
const UNITS = ['SF', 'LF', 'EA', 'HR', 'LS', 'bag', 'pail', 'tube', 'unit', 'box']
export function ItemsPage() {
  const s = useStore()
  /* (Dec 28) what each one costs is what QuickBooks has: read when the page opens */
  useQbPrices((x) => x.at)
  React.useEffect(() => { void loadQbPrices() }, [])
  const ours = s.items.filter((i) => i.id.startsWith('qb-'))
  const [tab, setTab] = React.useState<Tab>(ours.length ? 'ours' : 'material')
  /* (Dec 24, Jacob: "separate them by categories. Right now it's like scrolling through") one kind at a time */
  const [cat0, setCat] = React.useState<MatCat | 'all'>('all')
  const [grp0, setGrp] = React.useState('all')
  const [need, setNeed] = React.useState<'all' | 'price' | 'rate'>('all')
  const [vendor, setVendor] = React.useState('all')
  const [q, setQ] = React.useState('')
  const mats = s.items.filter((i) => i.type === 'material' && !i.id.startsWith('qb-'))
  const catKeys = (Object.keys(MAT_CAT) as MatCat[]).filter((c) => mats.some((i) => (i.cat || 'supplies') === c))
  const cat = (cat0 !== 'all' && catKeys.includes(cat0) ? cat0 : catKeys.length ? catKeys[0] : 'all') as MatCat | 'all'
  const grpKeys = ITEM_GROUPS.filter((g) => ours.some((i) => (i.group || 'Tile install') === g))
  const grp = (grp0 !== 'all' && grpKeys.includes(grp0) ? grp0 : grpKeys.length ? grpKeys[0] : 'all') as string
  const labor = s.items.filter((i) => i.type !== 'material' && i.id !== 'o-room' && !i.id.startsWith('qb-'))
  const vendors = Array.from(new Set(mats.map((i) => i.vendor).filter(Boolean))) as string[]
  const match = (i: Item) => (!q || `${i.name} ${i.desc || ''} ${i.brand || ''} ${i.product || ''} ${i.qb}`.toLowerCase().includes(q.toLowerCase())) && (vendor === 'all' || i.vendor === vendor)
  /* in the list's own order: thinset before grout, inside each of the four */
  const order = (Object.keys(MAT_CAT) as MatCat[])
  /* a search looks through every kind */
  const shownMats = mats.filter((i) => (q ? true : cat === 'all' || (i.cat || 'supplies') === cat) && match(i)).sort((a, b) => order.indexOf(a.cat || 'supplies') - order.indexOf(b.cat || 'supplies'))
  const shownLabor = labor.filter(match)
  const noPrice = ours.filter((i) => !i.price)
  const noRate = ours.filter((i) => i.type === 'labor' && !i.cost)
  const shownOurs = ours.filter((i) => match(i) && (q || need !== 'all' || grp === 'all' || (i.group || 'Tile install') === grp) && (need === 'all' || (need === 'price' ? !i.price : i.type === 'labor' && !i.cost)))
  const groups = ITEM_GROUPS.filter((g) => ours.some((i) => (i.group || 'Tile install') === g))
  const cats = MAT_GROUPS.filter((g) => mats.some((i) => matGroupOf(i.cat).key === g.key))
  const title = tab === 'ours' ? (need === 'price' ? 'No price yet' : need === 'rate' ? 'No installer rate yet' : q ? 'Your items' : grp === 'all' ? 'Your items' : grp) : tab === 'material' ? (q || cat === 'all' ? 'Materials' : MAT_CAT[cat].label) : 'Labor rates'
  const count = tab === 'ours' ? shownOurs.length : tab === 'material' ? shownMats.length : shownLabor.length
  const can = canChangeItems(s.role)
  return (
    <Page
      title="Items"
      actions={<>
        {canChangeItems(s.role) && <Button variant="primary" icon={<Plus />} onClick={() => s.open({ t: 'newitem' })} data-new-item>Add a material</Button>}
        <PageMore label="More for items" items={[{ label: 'Import from QuickBooks', icon: <Upload className="h-4 w-4" />, onSelect: () => s.open({ t: 'importitems' }), mark: 'data-import-items' }, canChangeItems(s.role) && { label: 'From the list', hint: 'Metals, thinset and more, ready to add', icon: <ListChecks className="h-4 w-4" />, onSelect: () => s.open({ t: 'catalog' }), mark: 'data-open-catalog' }]} />
      </>}
      top={
        <Bubbles
          items={[
            ...(ours.length ? [{ key: 'ours', label: 'Your items', count: ours.length, sub: 'from QuickBooks', icon: <FileSpreadsheet />, color: 'blue' as BubbleColor, on: tab === 'ours' && need === 'all', onClick: () => { setTab('ours'); setNeed('all') } }] : []),
            ...(ours.length ? [{ key: 'price', label: 'No price yet', count: noPrice.length, icon: <CircleDollarSign />, color: 'amber' as BubbleColor, on: tab === 'ours' && need === 'price', onClick: () => { setTab('ours'); setNeed(need === 'price' ? 'all' : 'price') } }] : []),
            ...(ours.length ? [{ key: 'rate', label: 'No installer rate', count: noRate.length, icon: <HardHat />, color: 'orange' as BubbleColor, on: tab === 'ours' && need === 'rate', onClick: () => { setTab('ours'); setNeed(need === 'rate' ? 'all' : 'rate') } }] : []),
            { key: 'material', label: 'Materials', count: mats.length, icon: <Package />, color: ours.length ? 'slate' : 'blue', on: tab === 'material', onClick: () => { setTab('material'); setCat('all') }, gapBefore: ours.length > 0 },
            ...(!ours.length ? [{ key: 'labor', label: 'Labor rates', count: labor.length, icon: <Hammer />, color: 'blue' as BubbleColor, on: tab === 'labor', onClick: () => setTab('labor') }] : []),
          ]}
        />
      }
      /* (Dec 24, Jacob: "separate them by categories") one kind at a time — the kinds on top, one tap each */
      tabs={tab === 'material' && !q ? catKeys.map((c) => ({ key: c, label: MAT_CAT[c].label, count: mats.filter((i) => (i.cat || 'supplies') === c).length }))
        : tab === 'ours' && need === 'all' && !q ? grpKeys.map((g) => ({ key: g, label: g, count: ours.filter((i) => (i.group || 'Tile install') === g).length })) : undefined}
      tab={tab === 'material' ? cat : grp}
      onTab={(k: string) => (tab === 'material' ? setCat(k as MatCat) : setGrp(k))}
      toolbar={
        <>
          {(q || need !== 'all' || tab === 'labor') && <span className="bar-title mr-2 flex-1 text-[0.9375rem] font-semibold text-ink">{title} <span className="ml-1 text-[0.8125rem] font-semibold text-faint">{count}</span></span>}
          <ClearFilters show={vendor !== 'all' || !!q} onClear={() => { setVendor('all'); setQ('') }} />
        </>
      }
      find={{ value: q, onChange: setQ, placeholder: tab === 'material' ? 'Search brand or product' : 'Search items', phone: true }}
    >
      {tab === 'ours' && (
        <Table minWidth={820}>
          <thead>
            <tr>
              <Th className="xl:w-[18rem]">Item</Th>
              <Th w="5rem">Unit</Th>
              <Th w="8rem" right>We charge</Th>
              <Th w="10.5rem" right className="max-md:hidden">We pay the installer</Th>
              <Th w="7rem" right className="max-lg:hidden">Margin</Th>
              <Th w="3rem" />
            </tr>
          </thead>
          <tbody>
            {shownOurs.map((i) => (
              <Tr key={i.id} onClick={() => s.open({ t: 'item', id: i.id })} data-item={i.id}>
                <Td>
                  <div className="flex min-w-0 items-center gap-3">
                    <ItemThumb item={i} size={36} />
                    <div className="min-w-0">
                      <div className="break-words text-[0.9375rem] text-ink">{i.name}</div>
                      <div className="break-words text-[0.8125rem] text-muted">{i.desc || ITEM_TYPE_LABEL[i.type]}</div>
                    </div>
                  </div>
                </Td>
                <Td className="text-[0.875rem] text-ink-2">{i.unit}</Td>
                <Td right>{qbPrice(i.qb) ? <span title="Set in QuickBooks"><MoneyEdit value={i.price} empty="Priced per job" can={false} label={`What we charge · ${i.name}`} onSave={() => undefined} mark="price" /></span> : <MoneyEdit value={i.price} empty="Priced per job" can={can} label={`What we charge · ${i.name}`} onSave={(n) => setItem(i.id, { price: n })} mark="price" />}</Td>
                <Td right className="max-md:hidden">{i.type === 'labor' || i.cost ? <MoneyEdit value={i.cost} empty="Not set" can={can} label={`What we pay the installer · ${i.name}`} onSave={(n) => setItem(i.id, { cost: n })} mark="cost" /> : null}</Td>
                <Td right className="tnum text-muted max-lg:hidden">{i.cost && i.price ? `${Math.round(((i.price - i.cost) / i.price) * 100)}%` : ''}</Td>
                <Td right>{can && <ItemMenu i={i} />}</Td>
              </Tr>
            ))}
            {!shownOurs.length && <EmptyRow colSpan={6} title="No items match" sub="Try another group or clear the search." />}
          </tbody>
        </Table>
      )}
      {tab === 'material' && (
        <Table minWidth={760}>
          <thead>
            <tr>
              <Th className="xl:w-[18rem]">Material</Th>
              <Th w="10rem" className="max-md:hidden">Supplier</Th>
              {/* (Dec 24, Jacob: "write how much each thing… set the amounts for each item") what it covers, the
                  takeoff's own numbers — changed right here */}
              <Th w="12rem" className="max-lg:hidden">Covers</Th>
              <Th right className="w-[8rem] max-md:w-[5.75rem]">We pay</Th>
              <Th w="3rem" />
            </tr>
          </thead>
          <tbody>
            {shownMats.map((i) => <MatRow key={i.id} i={i} can={can} />)}
            {!shownMats.length && <EmptyRow colSpan={5} title="No materials match" sub="Try another kind or clear the search." />}
          </tbody>
        </Table>
      )}
      {tab === 'labor' && (
        <Table minWidth={760}>
          <thead>
            <tr>
              <Th className="xl:w-[18rem]">Rate</Th>
              <Th w="4.5rem" className="max-md:hidden">Unit</Th>
              <Th w="7.5rem" right>We charge</Th>
              <Th w="8.75rem" right className="max-md:hidden">We pay the installer</Th>
              <Th w="5.5rem" right className="max-lg:hidden">Margin</Th>
            </tr>
          </thead>
          <tbody>
            {shownLabor.map((i) => (
              <Tr key={i.id} onClick={() => s.open({ t: 'item', id: i.id })}>
                <Td>
                  <div className="break-words text-[0.9375rem] text-ink">{i.name}</div>
                  <div className="break-words text-[0.8125rem] text-muted">{ITEM_TYPE_LABEL[i.type]} · QuickBooks {i.qb}</div>
                </Td>
                <Td className="text-[0.875rem] text-muted max-md:hidden">{i.unit}</Td>
                <Td right className="tnum text-ink">{price(i.price)}</Td>
                <Td right className="tnum max-md:hidden">{i.cost ? price(i.cost) : ''}</Td>
                <Td right className="tnum text-muted max-lg:hidden">{i.cost && i.price ? `${Math.round(((i.price - i.cost) / i.price) * 100)}%` : ''}</Td>
              </Tr>
            ))}
            {!shownLabor.length && <EmptyRow colSpan={5} title="No rates match" />}
          </tbody>
        </Table>
      )}
    </Page>
  )
}

/** change an item's numbers (or anything about it) right from its line */
function setItem(id: string, p: Partial<Item>) {
  useStore.getState().commit((st) => { const it = st.items.find((x) => x.id === id); if (it) Object.assign(it, p) }, 'Saved', { undo: false })
}
/** the takeoff orders these by itself — changed, never deleted */
const TAKEOFF_IDS = new Set(['m-sand', 'm-sandyd', 'm-portland', 'm-mesh', 'm-meshb', 'm-felt', 'm-slu', 'm-primer', 'm-membrane', 'm-liner', 'm-wp', 'm-thinset', 'm-grout', 'm-clips', 'm-jolly', 'm-trim', 'm-edge', 'm-protect', 'm-ptape'])
/** delete an item: off Tile OS (one from QuickBooks stays there, and doesn't come back with the next import). POs and
 *  estimates that have it keep it */
export function deleteItem(id: string) {
  const st0 = useStore.getState()
  const it = st0.items.find((x) => x.id === id)
  if (!it) return
  st0.commit((st) => {
    st.items = st.items.filter((x) => x.id !== id)
    if (id.startsWith('qb-') && !st.inactive.includes('item:' + id)) st.inactive.push('item:' + id)
  }, `${it.name} deleted`, { sub: id.startsWith('qb-') ? 'Off Tile OS. It stays in QuickBooks.' : 'POs and estimates that have it keep it.' })
}
/** what a takeoff material covers — the company's own number (Settings → Material numbers), changed right here */
const COVERS: Partial<Record<string, { key: keyof MatRules; unit: string }>> = {
  /* (Dec 24, Jacob's rates) */
  'm-sandyd': { key: 'sandYd', unit: 'SF of mud bed a cubic yard' },
  'm-meshb': { key: 'meshBundle', unit: 'SF a bundle' },
  'm-felt': { key: 'felt', unit: 'SF a roll' },
  'm-protect': { key: 'protect', unit: 'SF a roll' },
  'm-ptape': { key: 'protectTape', unit: 'SF a roll' },
  'm-hbxp': { key: 'wp', unit: 'SF a pail' },
  'm-9235': { key: 'wp', unit: 'SF a kit' },
  'm-strata': { key: 'roll', unit: 'SF a roll' },
  'm-mesh': { key: 'mesh', unit: 'SF a sheet' },
  'm-slu': { key: 'slu', unit: 'SF a bag' },
  'm-primer': { key: 'primer', unit: 'SF a gallon' },
  'm-membrane': { key: 'roll', unit: 'SF a roll' },
  'm-wp': { key: 'wp', unit: 'SF a pail' },
  'm-sand': { key: 'sand', unit: 'bags, 100 SF an inch deep' },
  'm-portland': { key: 'portland', unit: 'bags, 100 SF an inch deep' },
  'm-clips': { key: 'clipsBag', unit: 'clips a bag' },
}
const COVERS_WORDS: Partial<Record<string, string>> = { 'm-thinset': 'Floors and walls · Settings, Numbers', 'm-253g': 'Floors and walls · Settings, Numbers', 'm-253w': 'Floors and walls · Settings, Numbers', 'm-white': 'Floors and walls · Settings, Numbers', 'm-grout': 'By the tile and its joint' }
/** a number on a line, changed right there: a tap, type, Enter (or tap away) */
function NumEdit({ value, words, can, label, onSave, mark, money }: { value: number; words: (n: number) => React.ReactNode; can?: boolean; label: string; onSave: (n: number) => void; mark: string; money?: boolean }) {
  const [on, setOn] = React.useState(false)
  const [v, setV] = React.useState(String(value || ''))
  React.useEffect(() => setV(String(value || '')), [value])
  const save = () => { setOn(false); const n = Math.round((Number(v.replace(/[^0-9.]/g, '')) || 0) * 100) / 100; if (n !== value) onSave(n) }
  if (!can) return <span className="tnum text-ink-2">{words(value)}</span>
  return on ? (
    <span className="inline-flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
      {money && <span className="text-[0.875rem] text-muted">$</span>}
      <input autoFocus aria-label={label} inputMode="decimal" value={v} onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save(); if (e.key === 'Escape') { setV(String(value || '')); setOn(false) } }}
        className="h-8 w-[5.5rem] rounded-md border border-brand-300 bg-white px-2 text-right text-[0.875rem] tnum text-ink outline-none ring-2 ring-brand-100" data-num-edit={mark} />
    </span>
  ) : (
    <button type="button" onClick={(e) => { e.stopPropagation(); setOn(true) }} title="Tap to change" className="-mx-1.5 rounded-md px-1.5 py-1 text-[0.875rem] tnum text-ink transition hover:bg-wash-2" data-num={mark}>{words(value)}</button>
  )
}
function MoneyEdit({ value, empty, can, label, onSave, mark, unit }: { value: number; empty: string; can?: boolean; label: string; onSave: (n: number) => void; mark: string; unit?: string }) {
  return <NumEdit value={value} can={can} label={label} onSave={onSave} mark={mark} money words={(n) => (n ? <>{price(n)}{unit && <span className="text-[0.75rem] text-muted"> / {unit}</span>}</> : <span className="text-faint">{empty}</span>)} />
}
/** an item's menu on its line: everything about it, or delete it (Undo on the note that says so) */
function ItemMenu({ i }: { i: Item }) {
  const s = useStore()
  const locked = TAKEOFF_IDS.has(i.id)
  return (
    <span onClick={(e) => e.stopPropagation()} className="inline-flex">
      <Menu align="end" width={260} trigger={<button type="button" aria-label={`More for ${i.name}`} className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-faint transition hover:bg-wash hover:text-ink" data-item-more={i.id}><MoreHorizontal className="h-4 w-4" /></button>}>
        <MenuItem icon={<Pencil />} onSelect={() => s.open({ t: 'item', id: i.id })}>Change it</MenuItem>
        {locked ? <MenuLabel>The takeoff orders it. It can’t be deleted</MenuLabel>
          : <MenuItem danger icon={<Trash2 />} onSelect={() => askDelete(`Delete ${i.name}?`, () => deleteItem(i.id), i.id.startsWith('qb-') ? 'Off Tile OS. It stays in QuickBooks.' : 'POs and estimates that have it keep it.')} data-item-delete>Delete</MenuItem>}
      </Menu>
    </span>
  )
}

/** one material on the list — its picture, what it is and how it comes, its supplier, what it covers (the takeoff's
 *  number, changed right there), what we pay (changed right there), its menu */
function MatRow({ i, can }: { i: Item; can?: boolean }) {
  const s = useStore()
  const how = [[i.brand, i.product].filter(Boolean).join(' '), i.pack || i.unit].filter(Boolean).join(' · ')
  const cov = COVERS[i.id]
  const rules = { ...MAT_RULES0, ...(s.rules?.mat || {}) }
  return (
    <Tr onClick={() => s.open({ t: 'item', id: i.id })} data-item={i.id}>
      <Td className="py-1.5">
        <div className="flex min-w-0 items-center gap-3">
          <ItemThumb item={i} size={40} />
          <div className="min-w-0">
            <div className="break-words text-[0.9375rem] text-ink">{i.name}</div>
            <div className="break-words text-[0.8125rem] text-muted">{how}<span className="md:hidden">{i.vendor ? ` · ${i.vendor}` : ''}</span></div>
          </div>
        </div>
      </Td>
      <Td className="break-words text-[0.875rem] text-ink-2 max-md:hidden">{i.vendor || ''}</Td>
      <Td className="max-lg:hidden">
        {cov ? <NumEdit value={rules[cov.key]} can={can} label={`What ${i.name} covers`} mark="covers" words={(n) => <>{n} <span className="text-muted">{cov.unit}</span></>} onSave={(n) => s.commit((st) => { st.rules.mat[cov.key] = n }, 'Saved', { undo: false, sub: 'Every project’s materials are worked out with it.' })} />
          : <span className="text-[0.875rem] text-muted">{COVERS_WORDS[i.id] || ''}</span>}
      </Td>
      <Td right><MoneyEdit value={i.cost} empty="No price" can={can} label={`What we pay · ${i.name}`} onSave={(n) => setItem(i.id, { cost: n })} mark="cost" unit={i.unit} /></Td>
      <Td right>{can && <ItemMenu i={i} />}</Td>
    </Tr>
  )
}

/* ================= one item ================= */
export function ItemModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const i = s.items.find((x) => x.id === id)
  const [editing, setEditing] = React.useState(false)
  if (!i) return null
  if (editing && i.type === 'material') return <Modal level={level} size="lg" onClose={s.close} title={`Change ${i.name}`} sub="Everything about it. The projects’ material lists and new POs use it right away"><MaterialForm item={i} onDone={() => setEditing(false)} /></Modal>
  const can = canChangeItems(s.role)
  /* the takeoff's own materials (thinset, grout, board…) can be changed, not deleted — ones you added can */
  const usedByTakeoff = !!i.usedFor || (i.id.startsWith('m-') && !i.id.startsWith('m-own-'))
  const footer = can && i.type === 'material' ? (
    (
      <>
        {usedByTakeoff
          ? <span className="text-[0.78125rem] text-muted">The takeoff works this one out. Change it, it can’t be deleted</span>
          : <Button variant="ghost" icon={<Trash2 />} onClick={() => askDelete(`Delete ${i.name}?`, () => { deleteItem(i.id); s.close() }, 'POs already sent keep it.')}>Delete</Button>}
        <Button className="ml-auto" icon={<Pencil />} onClick={() => setEditing(true)}>Change it</Button>
      </>
    )
  ) : undefined
  const paid = s.pos.flatMap((p) => p.lines.filter((l) => l.itemId === id && l.price).map((l) => ({ po: p, l })))
  const inst = s.ipos.flatMap((p) => p.lines.filter((l) => l.itemId === id && l.rate).map((l) => ({ po: p, l })))
  const onEst = s.estimates.filter((e) => e.revs.some((r) => r.lines.some((l) => l.itemId === id)))
  const mat = i.type === 'material'
  const cat = MAT_CAT[i.cat || 'supplies']
  return (
    <Modal level={level} size="lg" onClose={s.close} footer={footer} title={mat ? `${i.brand || ''} ${i.product || ''}`.trim() || i.name : i.name} sub={mat ? `${i.name} · ${i.pack || i.unit}` : `${ITEM_TYPE_LABEL[i.type]} · per ${i.unit} · QuickBooks ${i.qb}`}>
      <div className={cn('flex gap-6 border-b border-line pb-5 max-sm:flex-col', !mat && !i.photo && 'block')}>
        {(mat || i.photo) && (
          <div className="flex shrink-0 flex-col items-center gap-2 max-sm:self-start">
            {mat ? (
              <div className="flex items-center justify-center rounded-2xl" style={{ background: `${cat.color}14` }}>
                <ProductPic kind={i.pic || 'box'} color={i.tint || cat.color} label={i.product} sub={i.pack} photo={i.photo} size={168} bg={false} />
              </div>
            ) : (
              <img src={i.photo} alt={i.name} className="h-[7.5rem] w-[7.5rem] rounded-2xl border border-line-2 bg-white object-cover" />
            )}
            {can && <PhotoButton i={i} />}
          </div>
        )}
        <div className="min-w-0 flex-1">
          {mat && (
            <div className="mb-4 flex flex-wrap gap-2">
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-wash px-2.5 text-[0.78125rem] font-semibold text-ink-2"><span className="h-2 w-2 rounded-full" style={{ background: cat.color }} />{cat.label}</span>
              {i.vendor && <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-wash px-2.5 text-[0.78125rem] font-semibold text-ink-2"><Truck className="h-3.5 w-3.5" />{i.vendor}</span>}
              {i.usedFor && <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-ok-50 px-2.5 text-[0.78125rem] font-semibold text-ok-700"><Sparkles className="h-3.5 w-3.5" />Takeoff: {i.usedFor.toLowerCase()}</span>}
            </div>
          )}
          {mat && !i.id.startsWith('qb-') ? (
            <div className="grid grid-cols-3 gap-6 max-sm:grid-cols-1">
              <div><div className="text-[0.8125rem] text-muted">We last paid</div><div className="text-[1.375rem] font-semibold tnum text-ink">{price(i.cost)}<span className="text-[0.8125rem] font-medium text-muted"> / {i.unit}</span></div></div>
              <div><div className="text-[0.8125rem] text-muted">On estimates</div><div className="text-[1.375rem] font-semibold tnum text-ink">{price(i.price)}</div></div>
              <div><div className="text-[0.8125rem] text-muted">QuickBooks item</div><div className="mt-1 break-words text-[0.875rem] font-medium text-ink">{i.qb}</div></div>
            </div>
          ) : <ItemEdit i={i} />}
          {!mat && !i.photo && can && <div className="mt-3"><PhotoButton i={i} /></div>}
        </div>
      </div>
      <div className="mb-1.5 mt-6 text-[0.8125rem] font-medium text-muted">{i.type === 'labor' ? 'On installer POs' : 'What we paid, PO by PO'}</div>
      {paid.map(({ po, l }, k) => <Line key={k} onClick={() => s.open({ t: 'po', id: po.id })} title={`${po.id} · ${po.supplier}`} sub={`${s.jobs[po.jobId]?.name} · ${l.qty} · ${po.date || ''}`} right={`${price(l.price!)} / ${i.unit}`} />)}
      {inst.map(({ po, l }, k) => <Line key={'i' + k} onClick={() => s.open({ t: 'ipo', id: po.id })} title={`${po.id} · ${PEOPLE[po.crew].name}`} sub={`${s.jobs[po.jobId]?.name} · ${l.qty}`} right={`${price(l.rate!)} / ${i.unit}`} />)}
      {!paid.length && !inst.length && <div className="py-2 text-[0.875rem] text-muted">Not on any PO yet.</div>}
      {!mat && (
        <>
          <div className="mb-1.5 mt-7 text-[0.8125rem] font-medium text-muted">On estimates</div>
          {onEst.map((e) => <Line key={e.id} onClick={() => s.open({ t: 'estimate', id: e.id })} title={`${e.id} · ${s.jobs[e.jobId]?.name}`} sub={e.status === 'approved' ? 'Approved' : 'Open'} right="" />)}
          {!onEst.length && <div className="py-2 text-[0.875rem] text-muted">Not on any estimate yet.</div>}
        </>
      )}
    </Modal>
  )
}
/** add or change an item's picture — a photo from the phone, or a picture link from the supplier's site.
 *  It shows on the list, on POs and in the supplier's email. */
function PhotoButton({ i }: { i: Item }) {
  const [link, setLink] = React.useState<string | null>(null)
  const saveLink = () => {
    const url = (link || '').trim()
    if (!/^https?:\/\/\S+/i.test(url)) return
    useStore.getState().commit((s) => { const it = s.items.find((x) => x.id === i.id); if (it) it.photo = url }, 'Picture added', { undo: false, sub: 'From the link, if it ever stops loading, the drawn package shows instead.' })
    setLink(null)
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[0.78125rem] font-semibold text-ink-2 hover:bg-wash">
        <Camera className="h-3.5 w-3.5" />{i.photo ? 'Change the photo' : i.type === 'material' ? 'Add the real photo' : 'Add a photo'}
        <input type="file" accept="image/*" aria-label={`Photo of ${i.name}`} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) setItemPhoto(i.id, f); e.target.value = '' }} />
      </label>
      {link === null
        ? <button type="button" onClick={() => setLink('')} className="text-[0.78125rem] font-semibold text-brand-700 hover:underline">Paste a picture link</button>
        : <span className="inline-flex items-center gap-1.5">
            <input autoFocus aria-label="Picture link" value={link} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') saveLink(); if (e.key === 'Escape') setLink(null) }} placeholder="https://… .jpg" className="h-8 w-[15rem] rounded-lg border border-line px-2.5 text-[0.8125rem] text-ink outline-none focus:border-brand-400 max-sm:w-[11rem]" />
            <Button size="sm" variant="primary" disabled={!/^https?:\/\/\S+/i.test(link)} onClick={saveLink}>Use it</Button>
          </span>}
    </span>
  )
}
/** the office, the owner, the estimator and whoever orders can add, change and delete materials */
export const canChangeItems = (role: string) => ['owner', 'pm', 'office', 'estimator', 'materials'].includes(role)
const MAT_UNITS = ['bag', 'pail', 'box', 'roll', 'sheet', 'pc', 'tube', 'gal', 'lb', 'SF', 'LF', 'EA']

/** a material: what it's called, who makes it, how it comes, what we pay and charge, its picture */
function MaterialForm({ item, onDone }: { item?: Item; onDone: (id?: string) => void }) {
  const s = useStore()
  const [f, setF] = React.useState(() => ({
    name: item?.name || '', brand: item?.brand || '', product: item?.product || '', cat: (item?.cat || 'supplies') as MatCat, pack: item?.pack || '', unit: item?.unit || 'bag',
    vendor: item?.vendor || '', cost: item?.cost ? String(item.cost) : '', price: item?.price ? String(item.price) : '', photo: item?.photo || '',
  }))
  const set = (p: Partial<typeof f>) => setF((v) => ({ ...v, ...p }))
  const num = (v: string) => Math.round((Number(v.replace(/[^0-9.]/g, '')) || 0) * 100) / 100
  const vendors = Array.from(new Set([...s.suppliers.map((x) => x.name), ...s.items.map((x) => x.vendor).filter(Boolean) as string[]]))
  const pickPhoto = (file?: File) => {
    if (!file) return
    const r = new FileReader()
    r.onload = () => {
      const img = new Image()
      img.onload = () => {
        const k = Math.min(1, 480 / Math.max(img.width, img.height))
        const cv = document.createElement('canvas')
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k)
        cv.getContext('2d')?.drawImage(img, 0, 0, cv.width, cv.height)
        set({ photo: cv.toDataURL('image/jpeg', 0.86) })
      }
      img.src = String(r.result)
    }
    r.readAsDataURL(file)
  }
  const ok = !!f.name.trim()
  const save = () => {
    if (!ok) return
    const patch: Partial<Item> = { name: f.name.trim(), brand: f.brand.trim() || undefined, product: f.product.trim() || undefined, cat: f.cat, pack: f.pack.trim() || undefined, unit: f.unit, vendor: f.vendor.trim() || undefined, cost: num(f.cost), price: num(f.price), photo: f.photo || undefined }
    if (item) {
      s.commit((st) => { const it = st.items.find((x) => x.id === item.id); if (it) Object.assign(it, patch) }, `${patch.name} saved`)
      onDone(item.id)
    } else {
      const id = 'm-own-' + Date.now().toString(36)
      s.commit((st) => { st.items.push({ id, type: 'material', qb: patch.name!, pic: 'box', ...patch } as Item) }, `${patch.name} added to Items`, { sub: 'It’s on the list for the projects’ materials and POs.' })
      onDone(id)
    }
  }
  const cat = MAT_CAT[f.cat]
  return (
    <div>
      <div className="grid grid-cols-[9.5rem_minmax(0,1fr)] gap-6 max-sm:grid-cols-1">
        <div className="flex flex-col items-center gap-2">
          <div className="flex items-center justify-center rounded-2xl" style={{ background: `${cat.color}14` }}>
            <ProductPic kind={item?.pic || 'box'} color={item?.tint || cat.color} label={f.product || f.name.split(' ')[0] || 'New'} sub={f.pack} photo={f.photo || undefined} size={140} bg={false} />
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[0.78125rem] font-semibold text-ink-2 hover:bg-wash">
            <Camera className="h-3.5 w-3.5" />{f.photo ? 'Change the photo' : 'Add a photo'}
            <input type="file" accept="image/*" className="hidden" onChange={(e) => { pickPhoto(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          {f.photo && <button type="button" onClick={() => set({ photo: '' })} className="text-[0.75rem] font-semibold text-muted hover:text-bad-600">Remove the photo</button>}
        </div>
        <div className="grid min-w-0 grid-cols-2 gap-3 max-sm:grid-cols-1">
          <Field label="Name" className="col-span-2 max-sm:col-span-1"><TextInput data-autofocus aria-label="Material name" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. LFT thinset · 50 lb" className="h-10" /></Field>
          <Field label="Brand"><TextInput aria-label="Brand" value={f.brand} onChange={(e) => set({ brand: e.target.value })} placeholder="e.g. Mapei" className="h-10" /></Field>
          <Field label="Product"><TextInput aria-label="Product" value={f.product} onChange={(e) => set({ product: e.target.value })} placeholder="e.g. Ultraflex LFT" className="h-10" /></Field>
          <Field label="Kind"><SearchSelect label="Kind" value={f.cat} onChange={(v) => set({ cat: v as MatCat })} options={(Object.keys(MAT_CAT) as MatCat[]).map((c) => ({ key: c, label: MAT_CAT[c].label }))} search={false} width={240} /></Field>
          <Field label="How it comes"><TextInput aria-label="How it comes" value={f.pack} onChange={(e) => set({ pack: e.target.value })} placeholder="e.g. 50 lb bag" className="h-10" /></Field>
          <Field label="Counted by"><SearchSelect label="Unit" value={f.unit} onChange={(v) => set({ unit: v })} options={MAT_UNITS.map((u) => ({ key: u, label: u }))} search={false} width={160} /></Field>
          <Field label="Supplier"><SearchSelect label="Supplier" value={f.vendor} onChange={(v) => set({ vendor: v })} options={vendors.map((v) => ({ key: v, label: v }))} placeholder="Pick or type" onCreate={(v) => set({ vendor: v })} createLabel={(q) => `Use “${q}”`} search width={260} /></Field>
          <Field label="We pay" hint={`per ${f.unit}`}><TextInput aria-label="We pay" inputMode="decimal" value={f.cost} onChange={(e) => setF((v) => ({ ...v, cost: e.target.value }))} placeholder="$0.00" className="h-10 tnum" /></Field>
          <Field label="We charge" hint={`per ${f.unit}`}><TextInput aria-label="We charge" inputMode="decimal" value={f.price} onChange={(e) => setF((v) => ({ ...v, price: e.target.value }))} placeholder="$0.00" className="h-10 tnum" /></Field>
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-2 border-t border-line-2 pt-4">
        <Button variant="ghost" onClick={() => onDone(item?.id)}>Cancel</Button>
        <Button variant="primary" disabled={!ok} onClick={save}>{item ? 'Save' : 'Add the material'}</Button>
      </div>
    </div>
  )
}

/** a new material, by hand */
export function NewItemModal({ level }: { level: number }) {
  const s = useStore()
  return (
    <Modal level={level} size="lg" onClose={s.close} title="Add a material" sub="It joins the catalog. The projects’ material lists and POs can use it">
      <MaterialForm onDone={(id) => { s.close(); if (id) setTimeout(() => s.open({ t: 'item', id }), 80) }} />
    </Modal>
  )
}

/** the numbers anyone with the admin login can fix: the unit, what we charge, what we pay the installer */
function ItemEdit({ i }: { i: Item }) {
  const s = useStore()
  const [p, setP] = React.useState(i.price ? String(i.price) : '')
  const [c, setC] = React.useState(i.cost ? String(i.cost) : '')
  const save = (patch: Partial<Item>, msg: string) => s.commit((st) => { const it = st.items.find((x) => x.id === i.id); if (it) Object.assign(it, patch) }, msg, { undo: false })
  const num = (v: string) => Math.round((Number(v.replace(/[^0-9.]/g, '')) || 0) * 100) / 100
  const there = qbPrice(i.qb)
  return (
    <div>
      {i.desc && <div className="mb-4 text-[0.875rem] text-ink-2">{i.desc}</div>}
      <div className="grid grid-cols-[7.5rem_1fr_1fr] gap-4 max-sm:grid-cols-1">
        <Field label="Unit">
          <SearchSelect label="Unit" value={i.unit} onChange={(u) => save({ unit: u }, `${i.name} · per ${u}`)} options={UNITS.map((u) => ({ key: u, label: u }))} search={false} width={160} />
        </Field>
        {/* (Dec 28) its price is the one it has in QuickBooks: changed there, it changes here */}
        {there ? (
          <Field label="We charge" hint="Set in QuickBooks"><div className="flex h-10 items-center text-[0.9375rem] font-medium tnum text-ink" data-item-qb-price>{price(there)}</div></Field>
        ) : (
          <Field label="We charge" hint={i.price ? `per ${i.unit}` : 'Empty = priced on each estimate'}>
            <TextInput inputMode="decimal" value={p} onChange={(e) => setP(e.target.value)} onBlur={() => num(p) !== i.price && save({ price: num(p) }, `${i.name} · ${price(num(p))} / ${i.unit}`)} placeholder="$0.00" className="tnum" />
          </Field>
        )}
        <Field label="We pay the installer" hint={i.type === 'labor' ? 'Goes on his PO and his weekly pay' : 'Only for labor'}>
          <TextInput inputMode="decimal" value={c} onChange={(e) => setC(e.target.value)} onBlur={() => num(c) !== i.cost && save({ cost: num(c) }, `${i.name} · installer gets ${price(num(c))} / ${i.unit}`)} placeholder="$0.00" className="tnum" />
        </Field>
      </div>
      <div className="mt-3 text-[0.78125rem] text-muted">QuickBooks item: {i.qb}{i.group ? ` · ${i.group}` : ''}</div>
    </div>
  )
}

function Line({ title, sub, right, onClick }: { title: string; sub?: string; right?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 border-b border-line-2 px-2 py-2.5 text-left transition-colors row-hover">
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[0.875rem] text-ink">{title}</span>
        {sub && <span className="block break-words text-[0.78125rem] text-muted">{sub}</span>}
      </span>
      {right && <span className="shrink-0 text-[0.875rem] tnum text-ink-2">{right}</span>}
    </button>
  )
}

/* ================= import: QuickBooks or a supplier's price list ================= */
type NewProd = Omit<Item, 'id' | 'type' | 'qb'> & { sku: string }
const PRICE_LIST: NewProd[] = [
  { sku: 'INF-2210', name: 'Rapid-set thinset · 50 lb', brand: 'Mapei', product: 'Ultraflex RS', cat: 'mortar', pic: 'bag', tint: '#5f6670', pack: '50 lb bag', unit: 'bag', price: 64, cost: 47, vendor: 'Infinity' },
  { sku: 'INF-3104', name: 'Epoxy grout · mini unit', brand: 'Laticrete', product: 'SpectraLOCK Pro Mini', cat: 'grout', pic: 'kit', tint: '#7d6b5a', pack: 'Mini unit', unit: 'kit', price: 68, cost: 50, vendor: 'Infinity' },
  { sku: 'INF-4420', name: 'Sound mat · roll', brand: 'Laticrete', product: '125 Sound & Crack', cat: 'membrane', pic: 'roll', tint: '#4569c9', pack: '100 SF roll', unit: 'roll', price: 210, cost: 155, vendor: 'Infinity' },
  { sku: 'INF-5012', name: 'Shower niche 12 × 12', brand: 'Schluter', product: 'KERDI-BOARD-SN', cat: 'board', pic: 'box', tint: '#e08a2a', pack: '12 × 12 in', unit: 'pc', price: 72, cost: 52, vendor: 'Infinity' },
  { sku: 'MW-0880', name: 'Outside corner · brushed brass', brand: 'Schluter', product: 'RONDEC corner', cat: 'trim', pic: 'trim', tint: '#c9a24a', pack: 'Each · 3/8 in', unit: 'pc', price: 14, cost: 10, vendor: 'Metal Works Inc.' },
  { sku: 'INF-6100', name: 'Grout colorant · 8 oz', brand: 'Aqua Mix', product: 'Grout Colorant', cat: 'care', pic: 'tube', tint: '#3e9a68', pack: '8 oz', unit: 'ea', price: 24, cost: 17, vendor: 'Infinity' },
]
export function ImportItemsModal({ level }: { level: number }) {
  const s = useStore()
  const [from, setFrom] = React.useState<'list' | 'qb' | null>(null)
  const [pick, setPick] = React.useState<string[]>(PRICE_LIST.map((p) => p.sku))
  const [read, setRead] = React.useState<(QBRead & { file: string }) | null>(null)
  const [take, setTake] = React.useState<string[]>([])
  const have = (p: NewProd) => s.items.some((i) => i.name === p.name)
  const rows = PRICE_LIST.filter((p) => !have(p))
  const add = () => {
    const chosen = rows.filter((p) => pick.includes(p.sku))
    s.commit((st) => {
      chosen.forEach((p) => {
        const { sku, ...rest } = p
        st.items.push({ ...rest, id: 'm-' + sku.toLowerCase(), type: 'material', qb: `Materials:${p.product}` })
      })
    }, `${chosen.length} products added to the catalog`, { close: true, sub: 'With their pictures, brand and price. QuickBooks gets them as items too.' })
  }
  /* a line that looks like one job's scope, or a stray entry, starts unticked */
  const oneOff = (r: QBRead['rows'][number]) => r.item.price > 15000 || /^bathroom #\d/i.test(r.item.name) || (/^[a-z]{2,5}$/.test(r.item.name) && !r.item.price && !r.item.desc)
  const openFile = (f: File) => {
    const fr = new FileReader()
    fr.onload = () => {
      const r = readQB(String(fr.result || ''), s.items)
      setRead({ ...r, file: f.name })
      setTake(r.rows.filter((x) => x.status !== 'same' && !(x.status === 'new' && oneOff(x))).map((x) => x.item.id))
    }
    fr.readAsText(f)
  }
  /* an item deleted here doesn't come back with the next import */
  const changes = read ? read.rows.filter((r) => r.status !== 'same' && !s.inactive.includes('item:' + r.item.id)) : []
  const doImport = () => {
    if (!read) return
    const chosen = changes.filter((r) => take.includes(r.item.id))
    s.commit((st) => {
      chosen.forEach(({ item }) => {
        const at = st.items.findIndex((x) => x.id === item.id)
        if (at >= 0) st.items[at] = { ...st.items[at], price: item.price, cost: item.cost || st.items[at].cost, desc: item.desc, qb: item.qb }
        else st.items.push(item)
      })
    }, `${chosen.length} ${chosen.length === 1 ? 'item' : 'items'} updated from QuickBooks`, { close: true, sub: 'New estimates use these prices. Estimates already sent keep theirs.' })
  }
  return (
    <Modal
      level={level}
      size="lg"
      onClose={s.close}
      title={from === 'qb' ? 'Import from QuickBooks' : 'Import products'}
      sub={from === 'qb' ? 'Your Products and Services list, exported from QuickBooks as a CSV file.' : 'Your QuickBooks items, or a supplier’s price list.'}
      footer={from === 'list' ? (
        <>
          <span className="text-[0.875rem] text-muted">{pick.filter((k) => rows.some((r) => r.sku === k)).length} of {rows.length} picked</span>
          <Button className="ml-auto" variant="ghost" onClick={() => setFrom(null)}>Back</Button>
          <Button variant="primary" icon={<Check />} disabled={!rows.some((r) => pick.includes(r.sku))} onClick={add}>Add to the catalog</Button>
        </>
      ) : from === 'qb' && read && !read.problem ? (
        <>
          <span className="text-[0.875rem] text-muted">{take.length} of {changes.length} picked</span>
          <Button className="ml-auto" variant="ghost" onClick={() => setRead(null)}>Another file</Button>
          <Button variant="primary" icon={<Check />} disabled={!take.length} onClick={doImport}>Update {take.length} {take.length === 1 ? 'item' : 'items'}</Button>
        </>
      ) : undefined}
    >
      {!from && (
        <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
          <OptionCard icon={<RefreshCw />} tone="ok" title="Your QuickBooks items" sub="The Products and Services export (CSV). New items are added, changed prices are updated." onClick={() => setFrom('qb')} />
          <OptionCard icon={<FileSpreadsheet />} title="A supplier’s price list" sub="Materials from Infinity, Metal Works or anyone. With their pictures. Sample list." onClick={() => setFrom('list')} />
        </div>
      )}
      {from === 'qb' && !read && (
        <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#d0d5dc] bg-wash px-6 py-12 text-center transition hover:border-brand-300 hover:bg-brand-50/40">
          <Upload className="h-6 w-6 text-brand-600" />
          <span className="text-[0.9375rem] font-semibold text-ink">Pick the CSV file from QuickBooks</span>
          <span className="max-w-md text-[0.875rem] text-muted">Export Products and Services from QuickBooks. It saves a .csv file. Payments, deposits, fees and test items are left out by themselves.</span>
          <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) openFile(f) }} />
        </label>
      )}
      {from === 'qb' && read?.problem && (
        <div className="flex items-start gap-3 rounded-xl border border-warn-100 bg-warn-50 px-4 py-3 text-[0.875rem] text-warn-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{read.problem} <button className="font-semibold underline" onClick={() => setRead(null)}>Pick another file</button></span></div>
      )}
      {from === 'qb' && read && !read.problem && (
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-wash px-4 py-3 text-[0.875rem]">
            <span className="inline-flex items-center gap-2 font-semibold text-ink"><FileSpreadsheet className="h-4 w-4 text-ok-600" />{read.file}</span>
            <span className="text-ink-2"><b className="font-semibold">{read.rows.filter((r) => r.status === 'new').length}</b> new</span>
            <span className="text-ink-2"><b className="font-semibold">{read.rows.filter((r) => r.status === 'changed').length}</b> changed</span>
            <span className="text-muted">{read.rows.filter((r) => r.status === 'same').length} the same</span>
            {read.left.length > 0 && <span className="text-muted">{read.left.length} left out (payments, fees, tests)</span>}
          </div>
          {changes.length ? (
            <div className="overflow-hidden rounded-xl border border-line">
              {changes.map((r) => {
                const on = take.includes(r.item.id)
                return (
                  <button key={r.item.id} onClick={() => setTake(on ? take.filter((k) => k !== r.item.id) : [...take, r.item.id])} className="flex w-full items-center gap-3 border-b border-line-2 px-3 py-2.5 text-left last:border-0 row-hover">
                    <span className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[0.375rem] border-2', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#c9c2b7]')}>{on && <Check className="h-3 w-3" strokeWidth={3.4} />}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[0.875rem] font-semibold text-ink">{r.item.name}</span>
                      <span className="block break-words text-[0.78125rem] text-muted">{r.status === 'new' ? `New · ${r.item.group} · per ${r.item.unit}` : `Was ${r.was?.price ? price(r.was.price) : 'no price'}`}{r.item.desc ? ` · ${r.item.desc}` : ''}</span>
                    </span>
                    <span className="shrink-0 text-[0.875rem] font-semibold tnum text-ink">{r.item.price ? price(r.item.price) : 'No price'}</span>
                  </button>
                )
              })}
            </div>
          ) : <div className="py-8 text-center text-[0.875rem] text-muted">Everything matches. Your items are already up to date.</div>}
        </div>
      )}
      {from === 'list' && (
        <div>
          <div className="mb-3 flex items-center gap-3 rounded-xl border border-dashed border-[#d0d5dc] bg-wash px-4 py-3">
            <FileSpreadsheet className="h-5 w-5 text-ok-600" />
            <span className="min-w-0 flex-1 text-[0.875rem]"><b className="font-semibold text-ink">Infinity price list · October.xlsx</b> <span className="text-muted">· sample file · {PRICE_LIST.length} products, {rows.length} new</span></span>
          </div>
          {rows.length ? (
            <div className="overflow-hidden rounded-xl border border-line">
              {rows.map((p) => {
                const on = pick.includes(p.sku)
                return (
                  <button key={p.sku} onClick={() => setPick(on ? pick.filter((k) => k !== p.sku) : [...pick, p.sku])} className="flex w-full items-center gap-3 border-b border-line-2 px-3 py-2.5 text-left last:border-0 row-hover">
                    <span className={cn('inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-[0.375rem] border-2', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-[#c9c2b7]')}>{on && <Check className="h-3 w-3" strokeWidth={3.4} />}</span>
                    <ProductPic kind={p.pic as PicKind} color={p.tint || MAT_CAT[p.cat as MatCat].color} label={p.product} sub={p.pack} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[0.875rem] font-semibold text-ink">{p.brand} {p.product}</span>
                      <span className="block break-words text-[0.78125rem] text-muted">{p.name} · {p.sku}</span>
                    </span>
                    <span className="shrink-0 text-[0.875rem] font-semibold tnum text-ink">{price(p.cost)} <span className="font-normal text-muted">/ {p.unit}</span></span>
                  </button>
                )
              })}
            </div>
          ) : <div className="py-8 text-center text-[0.875rem] text-muted">Everything on this list is already in the catalog.</div>}
        </div>
      )}
    </Modal>
  )
}
