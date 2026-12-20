// Port of backend/seating/warmth.py — keep the rules identical so the colours
// on screen match what the solver used. Distance is chess-king cells:
// max(|dRow|, |dCol|). "Within 2" means that number is 2 or less.

import type { FloorPlan } from '../types'

export type Warmth = 'warm' | 'ok' | 'draughty'

const cheb = (a: { row: number; col: number }, b: { row: number; col: number }) =>
  Math.max(Math.abs(a.row - b.row), Math.abs(a.col - b.col))

export function rateTables(floor: FloorPlan): Map<string, Warmth> {
  const ratings = new Map<string, Warmth>()
  for (const t of floor.tables) {
    const doorNear = floor.doors.some((d) => cheb(t, d) <= 2)
    const heatNear = floor.heaters.some((h) => cheb(t, h) <= 2)
    ratings.set(t.id, doorNear && !heatNear ? 'draughty' : heatNear && !doorNear ? 'warm' : 'ok')
  }
  return ratings
}
