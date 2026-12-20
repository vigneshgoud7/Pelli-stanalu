// The solver seats family PARTS, not families: a family bigger than the
// biggest table is split into `Name (i/n)` parts (backend/seating/split.py).
// The plan's `seats`/`unseated` lists use part names, so the UI needs each
// part's size to count guests per table. This mirrors split.py's naming and
// size distribution — keep the two in sync. (A family literally named
// "Foo (1/2)" would confuse this; the CSV rules make that vanishingly rare.)

import type { Family, FloorPlan, Plan } from '../types'

export interface PartInfo {
  name: string // part name as it appears in plan.seats, e.g. "Sharma (1/2)"
  orig: string // original family name
  size: number
  elders: number
  wheelchairs: number
  isPart: boolean
}

// Same distribution as split.py's _distribute: near-equal ints, remainder to
// the earliest parts.
const distribute = (total: number, parts: number): number[] => {
  const base = Math.floor(total / parts)
  const rem = total % parts
  return Array.from({ length: parts }, (_, i) => base + (i < rem ? 1 : 0))
}

const min = Math.min

// Map every part name the solver could produce -> its info.
export function partInfo(families: Family[], floor: FloorPlan): Map<string, PartInfo> {
  const info = new Map<string, PartInfo>()
  const maxSeats = floor.tables.reduce((m, t) => Math.max(m, t.seats), 0)

  for (const f of families) {
    const size = f.size
    const n = size > 0 && maxSeats > 0 ? Math.max(1, Math.ceil(size / maxSeats)) : 1
    if (n === 1) {
      info.set(f.name, { name: f.name, orig: f.name, size, elders: f.elders, wheelchairs: f.wheelchairs, isPart: false })
      continue
    }
    const sizes = distribute(size, n)
    const elders = distribute(f.elders, n).map((e, i) => min(e, sizes[i]))
    const wcs = distribute(f.wheelchairs, n).map((w, i) => min(w, sizes[i]))
    for (let i = 0; i < n; i++) {
      const name = `${f.name} (${i + 1}/${n})`
      info.set(name, { name, orig: f.name, size: sizes[i], elders: elders[i], wheelchairs: wcs[i], isPart: true })
    }
  }
  return info
}

export interface TableOccupancy {
  tableId: string
  guests: number // sum of part sizes; only counted when every part is known
  seats: number
  wheelchairSpots: number
  wheelchairs: number
  families: PartInfo[] // parts seated here, in plan order
  allKnown: boolean // false if a seated name isn't in the guest list (shouldn't happen)
}

export function tableOccupancy(plan: Plan, parts: Map<string, PartInfo>, floor: FloorPlan): Map<string, TableOccupancy> {
  const byTable = new Map<string, PartInfo[]>()
  for (const [name, tableId] of Object.entries(plan.seats)) {
    const info = parts.get(name)
    if (info) byTable.set(tableId, [...(byTable.get(tableId) ?? []), info])
  }

  const tableById = new Map(floor.tables.map((t) => [t.id, t]))
  const out = new Map<string, TableOccupancy>()
  for (const [tableId, list] of byTable) {
    const t = tableById.get(tableId)
    out.set(tableId, {
      tableId,
      guests: list.reduce((s, p) => s + p.size, 0),
      seats: t?.seats ?? 0,
      wheelchairSpots: t?.wheelchair_spots ?? 0,
      wheelchairs: list.reduce((s, p) => s + p.wheelchairs, 0),
      families: list,
      allKnown: true,
    })
  }
  // Tables with seats but nobody assigned yet still deserve an entry so the
  // panel can show "0/10" when clicked — FloorPlanGrid handles empty tables.
  return out
}

export function totalGuests(families: Family[]): number {
  return families.reduce((s, f) => s + f.size, 0)
}

export function seatedGuests(plan: Plan, parts: Map<string, PartInfo>): number {
  let n = 0
  for (const name of Object.keys(plan.seats)) n += parts.get(name)?.size ?? 0
  return n
}

export function movedGuests(plan: Plan, parts: Map<string, PartInfo>): number {
  let n = 0
  for (const m of plan.moved) n += parts.get(m.name)?.size ?? 0
  return n
}
