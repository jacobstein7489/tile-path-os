/* (Dec 24, Jacob: "I want to duplicate the project. Do you have such an option?") a project like this one: the same
 * client, designer and tile store, the same scope of work — its rooms, walls and floors, their square feet, tiles, grout,
 * layout and how each is set — under a new name and address. What happened on this one (its to-dos, orders, money,
 * updates, photos, days booked) stays with it: the copy starts at getting ready, like any new project. */
import * as React from 'react'
import { Copy } from 'lucide-react'
import { useStore, addHist, meOf, NOW } from '@/tileos/store'
import { Button, TextInput, Field } from '@/tileos/components/ui/core'
import { Modal } from '@/tileos/components/ui/overlay'
import { AddressInput } from '@/tileos/components/ui/address'
import { placeFrom, streetName, type Pin } from '@/lib/mappin'
import type { Surface } from '@/tileos/data/jobs'

/** how far it got doesn't come along: a copy's walls and floors haven't started */
function fresh(x: Surface): Surface {
  const { pct: _p, tiledOn: _t, groutedOn: _g, later: _l, ...rest } = x as Surface & { tiledOn?: string; groutedOn?: string; later?: boolean }
  const state = ['done', 'working', 'ready', 'notstarted', 'blocked', 'waitmat', 'hold'].includes(String(x.state)) ? 'notstarted' : x.state
  return { ...rest, state } as Surface
}

/** the copy, made — its id */
export function duplicateJob(id: string, name: string, address: string, spot?: Pin): string | undefined {
  const st0 = useStore.getState()
  const j = st0.jobs[id]
  if (!j) return
  const nid = 'p' + Date.now().toString(36)
  const place = placeFrom(address)
  const finalName = name.trim() || streetName(address) || `${j.name} copy`
  st0.commit((st) => {
    st.jobs[nid] = {
      id: nid, name: finalName, client: j.client, clientId: j.clientId,
      address: place.address || (place.pin ? '' : ''), ...(place.pin ? { pin: place.pin } : spot && place.address ? { pin: spot } : {}),
      stage: 'setup', kind: j.kind || 'install', status: 'info', headline: 'New project · setup starts', issues: [], pm: j.pm, site: j.site,
      keyDate: { label: 'Won', value: NOW }, swatch: j.swatch || 'bianco', building: j.building || 'house', stageDates: { won: NOW, setup: NOW },
      ...(j.designerId ? { designerId: j.designerId } : {}), ...(j.tileStore ? { tileStore: j.tileStore } : {}),
    } as any
    st.rooms[nid] = (st.rooms[id] || []).map((r) => ({ ...JSON.parse(JSON.stringify(r)), surfaces: r.surfaces.map((x) => fresh(JSON.parse(JSON.stringify(x)))) }))
    if (st.tiles[id]) st.tiles[nid] = JSON.parse(JSON.stringify(st.tiles[id]))
    st.prep[nid] = { target: 'TBD', meeting: { text: 'TBD' }, installer: 'tbd', confirmed: 'no', paperwork: 'no', po: 'no', material: 'no', deposit: 'na' } as any
    addHist(st, nid, { who: meOf(st.role), kind: 'pricing', title: 'Project created', detail: `A copy of ${j.name}: its client, designer, tile store and scope of work` })
    addHist(st, id, { who: meOf(st.role), kind: 'pricing', title: `Copied to ${finalName}` })
  }, `${finalName} is set up`, { sub: `The same client, designer, tile store and scope of work as ${j.name}.` })
  return nid
}

export function DuplicateModal({ id, level }: { id: string; level: number }) {
  const s = useStore()
  const j = s.jobs[id]
  const [name, setName] = React.useState('')
  const [address, setAddress] = React.useState('')
  const [spot, setSpot] = React.useState<Pin | undefined>(undefined)
  if (!j) return null
  const rooms = (s.rooms[id] || []).length
  const make = () => {
    const nid = duplicateJob(id, name, address, spot)
    s.close()
    if (nid) setTimeout(() => s.go({ page: 'job', id: nid }), 60)
  }
  return (
    <Modal
      level={level}
      size="md"
      onClose={s.close}
      title="Duplicate this project"
      sub={j.name}
      footer={<><div className="ml-auto" aria-hidden /><Button variant="primary" icon={<Copy />} disabled={!name.trim() && !address.trim()} onClick={make} data-dup-make>Make the copy</Button></>}
    >
      <div className="flex flex-col gap-4">
        <Field label="Address"><AddressInput value={address} onChange={setAddress} spot={spot ?? null} onSpot={(p) => setSpot(p || undefined)} placeholder="Street, city · or a Google Maps link" data-dup-address /></Field>
        <Field label="Name"><TextInput data-autofocus value={name} onChange={(e) => setName(e.target.value)} placeholder={streetName(address) || 'Name · e.g. 14 Blinky'} data-dup-name /></Field>
        <p className="text-[0.875rem] leading-relaxed text-muted" data-dup-says>
          Comes along: the client, the designer, the tile store and the scope of work ({rooms} {rooms === 1 ? 'room' : 'rooms'}, with their tiles and how each floor and wall is set). Its to-dos, orders, money and photos stay on {j.name}.
        </p>
      </div>
    </Modal>
  )
}
