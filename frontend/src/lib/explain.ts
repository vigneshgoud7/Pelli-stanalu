// Honest, rule-based explanations for "Why here?" and "Why not Table N?",
// mirroring backend/seating/solver.py and backend/seating/warmth.py.

import type { Family, FloorPlan, Plan } from '../types'
import { plural, tableLabel } from './marigold'
import type { PartInfo, TableOccupancy } from './parts'
import type { Warmth } from './warmth'

const cheb = (a: { row: number; col: number }, b: { row: number; col: number }) =>
  Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col))

function symmetricPartners(
  origName: string,
  families: Family[],
  field: 'sit_with' | 'keep_apart',
): string[] {
  const out = new Set<string>()
  const self = families.find((f) => f.name === origName)
  if (self) {
    for (const n of self[field]) {
      if (n !== origName) out.add(n)
    }
  }
  for (const f of families) {
    if (f.name !== origName && f[field].includes(origName)) {
      out.add(f.name)
    }
  }
  return [...out]
}

function tablesOfFamily(origName: string, plan: Plan, parts: Map<string, PartInfo>): string[] {
  const tids = new Set<string>()
  for (const [partName, tid] of Object.entries(plan.seats)) {
    const info = parts.get(partName)
    if (info && info.orig === origName) tids.add(tid)
  }
  return [...tids]
}

export function explainWhyHere(
  part: PartInfo,
  tableId: string,
  plan: Plan,
  families: Family[],
  floor: FloorPlan,
  parts: Map<string, PartInfo>,
  warmthMap: Map<string, Warmth>,
): string {
  const out: string[] = []
  const fam = families.find((f) => f.name === part.orig)
  const table = floor.tables.find((t) => t.id === tableId)
  const warmth = warmthMap.get(tableId) ?? 'ok'
  const label = tableLabel(tableId)

  if (fam?.pinned_table === tableId) {
    out.push(`${part.orig} is pinned to ${label}.`)
  }

  if (part.elders > 0) {
    if (warmth === 'warm') {
      out.push(`${part.name} has ${plural(part.elders, 'elder')}, and ${label} is warm.`)
    } else if (warmth === 'ok') {
      out.push(`${part.name} has ${plural(part.elders, 'elder')}, and ${label} is away from the doors.`)
    } else {
      out.push(
        `No warmer table had ${plural(part.size, 'seat')} free${part.wheelchairs > 0 ? ' with wheelchair access' : ''}, so ${plural(part.elders, 'elder')} from ${part.name} is near a door.`,
      )
    }
  }

  if (part.wheelchairs > 0 && table) {
    out.push(
      `${label} has ${plural(table.wheelchair_spots, 'wheelchair spot')} for ${part.name}.`,
    )
  }

  if (part.isPart && fam) {
    out.push(`${fam.name} (${fam.size} guests) is larger than the biggest table, so this part sits together here.`)
  }

  const foes = symmetricPartners(part.orig, families, 'keep_apart')
  const tableById = new Map(floor.tables.map((t) => [t.id, t]))
  const currentTable = tableById.get(tableId)
  const adjacentFoes: string[] = []
  const separatedFoes: string[] = []
  for (const foe of foes) {
    const foeTables = tablesOfFamily(foe, plan, parts)
    const isAdj =
      currentTable !== undefined &&
      foeTables.some((ft) => {
        const t2 = tableById.get(ft)
        return t2 !== undefined && cheb(currentTable, t2) === 1
      })
    if (isAdj) adjacentFoes.push(foe)
    else if (foeTables.length > 0) separatedFoes.push(foe)
  }

  const pals = symmetricPartners(part.orig, families, 'sit_with')
  const sameTablePals: string[] = []
  const otherTablePals: { name: string; table: string }[] = []
  for (const pal of pals) {
    const palTables = tablesOfFamily(pal, plan, parts)
    if (palTables.includes(tableId)) sameTablePals.push(pal)
    else if (palTables.length > 0) otherTablePals.push({ name: pal, table: tableLabel(palTables[0]) })
  }

  if (sameTablePals.length > 0) {
    out.push(`Seated together with ${sameTablePals.join(', ')}.`)
  } else if (otherTablePals.length > 0) {
    out.push(
      `Asked to sit with ${otherTablePals.map((p) => `${p.name} (at ${p.table})`).join(', ')}. That wish is unmet in this plan.`,
    )
  }

  if (adjacentFoes.length > 0) {
    out.push(`Kept off the same table as ${adjacentFoes.join(', ')}, though seated at an adjacent table.`)
  } else if (separatedFoes.length > 0) {
    out.push(`All ${part.size} sit together, well away from ${separatedFoes.join(', ')}.`)
  } else if (!part.isPart && sameTablePals.length === 0) {
    out.push(`All ${part.size} sit together at ${label}.`)
  }

  return out.join(' ')
}

export function explainWhyNot(
  part: PartInfo,
  currentTableId: string,
  otherTableId: string,
  plan: Plan,
  families: Family[],
  floor: FloorPlan,
  parts: Map<string, PartInfo>,
  occMap: Map<string, TableOccupancy>,
  warmthMap: Map<string, Warmth>,
): string {
  const otherLabel = tableLabel(otherTableId)
  if (currentTableId === otherTableId) {
    return `${part.name} is already at ${otherLabel}. Choose another table to compare.`
  }

  const out: string[] = []
  const fam = families.find((f) => f.name === part.orig)
  const otherTable = floor.tables.find((t) => t.id === otherTableId)
  const occ = occMap.get(otherTableId)
  const takenSeats = occ?.guests ?? 0
  const takenWc = occ?.wheelchairs ?? 0
  const capacity = otherTable?.seats ?? 0
  const wcCapacity = otherTable?.wheelchair_spots ?? 0
  const freeSeats = Math.max(0, capacity - takenSeats)
  const freeWc = Math.max(0, wcCapacity - takenWc)

  if (fam?.pinned_table && fam.pinned_table !== otherTableId) {
    out.push(`${part.orig} is pinned to ${tableLabel(fam.pinned_table)}.`)
  }

  if (part.wheelchairs > 0) {
    if (wcCapacity < part.wheelchairs) {
      out.push(
        wcCapacity === 0
          ? `${otherLabel} has no wheelchair spots, and ${part.name} needs ${part.wheelchairs}.`
          : `${otherLabel} only has ${plural(wcCapacity, 'wheelchair spot')}, and ${part.name} needs ${part.wheelchairs}.`,
      )
    } else if (freeWc < part.wheelchairs) {
      out.push(
        `${otherLabel} has ${freeWc === 0 ? 'no' : `only ${freeWc}`} free wheelchair ${freeWc === 1 ? 'spot' : 'spots'} left.`,
      )
    }
  }

  if (part.size > freeSeats) {
    out.push(
      `${part.name} needs ${plural(part.size, 'seat')} and ${
        freeSeats === 0 ? 'none are' : freeSeats === 1 ? 'only 1 is' : `only ${freeSeats} are`
      } free.`,
    )
  }
  if (
    (part.size <= capacity && part.size > freeSeats) ||
    (part.wheelchairs <= wcCapacity && part.wheelchairs > freeWc)
  ) {
    out.push('Freeing enough space would require rearranging this table.')
  }

  const foes = symmetricPartners(part.orig, families, 'keep_apart')
  const tableById = new Map(floor.tables.map((t) => [t.id, t]))
  for (const foe of foes) {
    const foeTables = tablesOfFamily(foe, plan, parts)
    if (foeTables.includes(otherTableId)) {
      out.push(`${foe} is at ${otherLabel}, and these families must be kept apart.`)
    } else if (otherTable) {
      const adjTable = foeTables.find((ft) => {
        const t2 = tableById.get(ft)
        return t2 !== undefined && cheb(otherTable, t2) === 1
      })
      if (adjTable) {
        out.push(`${foe} is next door at ${tableLabel(adjTable)}. Seating the families at adjacent tables adds a penalty.`)
      }
    }
  }

  const otherWarmth = warmthMap.get(otherTableId) ?? 'ok'
  if (part.elders > 0 && otherWarmth === 'draughty') {
    out.push(`${otherLabel} is draughty, and ${part.name} has ${plural(part.elders, 'elder')}.`)
  }

  const pals = symmetricPartners(part.orig, families, 'sit_with')
  const splitPals = pals.filter((pal) => {
    const palTables = tablesOfFamily(pal, plan, parts)
    return palTables.includes(currentTableId) && !palTables.includes(otherTableId)
  })
  if (splitPals.length > 0) {
    out.push(`Moving there would separate ${part.name} from ${splitPals.join(', ')}.`)
  }

  if (out.length === 0) {
    return `${part.name} fits at ${otherLabel} in the current layout. Moving them would change this seating plan.`
  }
  return out.join(' ')
}

/** Find the table(s) and first family name referenced by a solver compromise entry. */
export function resolveCompromiseTarget(
  compromiseName: string,
  plan: Plan,
): { tableId: string; partName: string; tables: string[] } | null {
  const candidates = compromiseName
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean)

  const tables: string[] = []
  let firstTable: string | null = null
  let firstPart: string | null = null

  for (const name of candidates) {
    const tid = plan.seats[name]
    if (tid) {
      if (!tables.includes(tid)) tables.push(tid)
      if (!firstTable) {
        firstTable = tid
        firstPart = name
      }
    }
  }

  if (!firstTable || !firstPart) return null
  return { tableId: firstTable, partName: firstPart, tables }
}

/** Collect all table IDs involved in any reported compromise (excluding unseated entries). */
export function flaggedTables(plan: Plan): Set<string> {
  const set = new Set<string>()
  const unseatedSet = new Set(plan.unseated)
  for (const c of plan.compromises) {
    if (unseatedSet.has(c.name)) continue
    const target = resolveCompromiseTarget(c.name, plan)
    if (target) {
      for (const tid of target.tables) set.add(tid)
    }
  }
  return set
}
