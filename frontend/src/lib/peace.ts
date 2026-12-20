import { partInfo, seatedGuests } from './parts'
import type { Family, FloorPlan, Plan } from '../types'

export interface PlacementCounts { moved: number; stayed: number; left: number }

// Count only guests present in both versions. Removed or unseated guests are
// reported separately, so cancellations never inflate the stability claim.
export function placementCounts(before: Plan, oldFamilies: Family[], oldFloor: FloorPlan,
  after: Plan, families: Family[], floor: FloorPlan): PlacementCounts {
  const oldParts = partInfo(oldFamilies, oldFloor)
  const newParts = partInfo(families, floor)
  let moved = 0, stayed = 0
  for (const [name, from] of Object.entries(before.seats)) {
    const to = after.seats[name]
    if (!to) continue
    const count = Math.min(oldParts.get(name)?.size ?? 0, newParts.get(name)?.size ?? 0)
    if (from === to) stayed += count
    else moved += count
  }
  return { moved, stayed, left: Math.max(0, seatedGuests(before, oldParts) - moved - stayed) }
}

// A presentation heuristic, calculated from the visible plan. Each fraction
// is bounded and the deductions are shown in the score's explanation.
export function peaceScore(plan: Plan, families: Family[], floor: FloorPlan) {
  const total = families.reduce((n, f) => n + f.size, 0)
  const parts = partInfo(families, floor)
  const seated = seatedGuests(plan, parts)
  const moved = plan.moved.reduce((n, m) => n + (parts.get(m.name)?.size ?? 0), 0)
  const affected = new Set(plan.compromises.map((c) => c.name)).size
  const score = total ? Math.round(100 - 70 * Math.max(0, total - seated) / total
    - 20 * Math.min(1, moved / total) - 10 * Math.min(1, affected / Math.max(1, families.length))) : 0
  return Math.max(0, Math.min(100, score))
}
