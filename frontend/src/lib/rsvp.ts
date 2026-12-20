import type { Family, FloorPlan } from '../types'

export type RsvpChange = { name: string; kind: 'added' | 'cancelled' | 'changed'; detail: string; delta: number }

// Family names are the existing CSV contract's identifiers. A rename is
// reported as a cancellation and an addition for the planner to review.
export function compareRsvps(current: Family[], incoming: Family[], floor: FloorPlan) {
  const old = new Map(current.map((f) => [f.name, f]))
  const nextNames = new Set(incoming.map((f) => f.name))
  const tables = new Set(floor.tables.map((t) => t.id))
  const changes: RsvpChange[] = []
  const families = incoming.map((f) => {
    const previous = old.get(f.name)
    if (!previous) {
      changes.push({ name: f.name, kind: 'added', detail: `${f.size} guests`, delta: f.size })
      return f
    }
    const fields: string[] = []
    for (const key of ['size', 'elders', 'wheelchairs'] as const) {
      if (previous[key] !== f[key]) fields.push(`${key}: ${previous[key]} → ${f[key]}`)
    }
    for (const key of ['sit_with', 'keep_apart'] as const) {
      if (JSON.stringify([...previous[key]].sort()) !== JSON.stringify([...f[key]].sort())) {
        fields.push(`${key} updated`)
      }
    }
    if (fields.length) changes.push({ name: f.name, kind: 'changed', detail: fields.join(', '), delta: f.size - previous.size })
    return { ...f, ...(previous.pinned_table && tables.has(previous.pinned_table)
      ? { pinned_table: previous.pinned_table } : {}) }
  })
  for (const f of current) {
    if (!nextNames.has(f.name)) changes.push({ name: f.name, kind: 'cancelled', detail: `${f.size} guests`, delta: -f.size })
  }
  return { families, changes }
}

export type Scenario = 'arrival' | 'cancellation' | 'resize' | 'heater' | 'table'

export function scenarioDraft(
  families: Family[], floor: FloorPlan, kind: Scenario,
  target: string, size: number, name: string,
): { families: Family[]; floor: FloorPlan } {
  if (kind === 'arrival') {
    const clean = name.trim()
    if (!clean || families.some((f) => f.name.toLowerCase() === clean.toLowerCase())) {
      throw new Error('Enter a new, unique family name.')
    }
    if (!Number.isInteger(size) || size < 1) throw new Error('Enter a whole number of guests.')
    return { families: [...families, { name: clean, size, elders: 0, wheelchairs: 0, sit_with: [], keep_apart: [] }], floor }
  }
  if (kind === 'cancellation' || kind === 'resize') {
    if (!families.some((f) => f.name === target)) throw new Error('Choose a family.')
    if (kind === 'cancellation') {
      if (families.length < 2) throw new Error('At least one family must remain.')
      return { floor, families: families.filter((f) => f.name !== target).map((f) => ({
        ...f, sit_with: f.sit_with.filter((n) => n !== target), keep_apart: f.keep_apart.filter((n) => n !== target),
      })) }
    }
    const selected = families.find((f) => f.name === target)!
    if (!Number.isInteger(size) || size < Math.max(1, selected.elders, selected.wheelchairs)) {
      throw new Error('Size must cover the existing elders and wheelchair users.')
    }
    return { floor, families: families.map((f) => f.name === target ? { ...f, size } : f) }
  }
  if (kind === 'heater') {
    const index = Number(target)
    if (!target || !Number.isInteger(index) || !floor.heaters[index]) throw new Error('Choose a heater.')
    return { families, floor: { ...floor, heaters: floor.heaters.filter((_, i) => i !== index) } }
  }
  if (floor.tables.length < 2 || !floor.tables.some((t) => t.id === target)) {
    throw new Error('Choose a table while at least one other table remains.')
  }
  return {
    floor: { ...floor, tables: floor.tables.filter((t) => t.id !== target) },
    families: families.map((f) => f.pinned_table === target ? { ...f, pinned_table: undefined } : f),
  }
}
