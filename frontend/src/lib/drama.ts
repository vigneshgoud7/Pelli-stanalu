import type { RadarEdge, RadarNode } from '../components/DramaGraph'
import { partInfo } from './parts'
import type { Family, FloorPlan, Plan } from '../types'

// CSVs identify families, so numbered dots represent members of each family.
// Existing family rules are drawn between representative dots.
export function existingRadar(families: Family[], floor: FloorPlan, plan: Plan | null) {
  const parts = partInfo(families, floor)
  const tablesByFamily = new Map<string, string[]>()
  for (const [partName, table] of Object.entries(plan?.seats ?? {})) {
    const part = parts.get(partName)
    if (!part) continue
    const tables = tablesByFamily.get(part.orig) ?? []
    for (let i = 0; i < part.size; i++) tables.push(table)
    tablesByFamily.set(part.orig, tables)
  }
  const nodes: RadarNode[] = []
  const edges: RadarEdge[] = []
  const first = new Map<string, string>()
  for (const family of families) {
    const members = Array.from({ length: family.size }, (_, i) => ({
      id: JSON.stringify([family.name, i]), label: `${family.name} · guest ${i + 1}`,
      group: family.name, table: tablesByFamily.get(family.name)?.[i],
    }))
    nodes.push(...members)
    if (!members.length) continue
    first.set(family.name, members[0].id)
    for (const member of members.slice(1)) edges.push({
      id: JSON.stringify(['family', members[0].id, member.id]), source: members[0].id,
      target: member.id, kind: 'family', severity: 1,
    })
  }
  const seen = new Set<string>()
  for (const family of families) {
    for (const [kind, names] of [['feud', family.keep_apart], ['friend', family.sit_with]] as const) {
      for (const name of names) {
        const a = first.get(family.name), b = first.get(name)
        if (!a || !b || a === b) continue
        const id = JSON.stringify([kind, ...[a, b].sort()])
        if (seen.has(id)) continue
        seen.add(id)
        edges.push({ id, source: a, target: b, kind, severity: 5 })
      }
    }
  }
  return { nodes, edges }
}
