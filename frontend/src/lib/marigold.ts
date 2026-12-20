// Marigold flower SVG geometry, warmth palettes, and icon paths matching the
// Shaadi Seating Solver design system.

import type { Table } from '../types'
import type { Warmth } from './warmth'

export interface WarmthLook {
  fill: string
  line: string
  deep: string
  tones: readonly string[]
  word: string
}

export const WARMTH_LOOK: Record<Warmth, WarmthLook> = {
  warm: {
    fill: '#D99B1C',
    line: '#9A6B0A',
    deep: '#B87E0F',
    tones: ['#D99B1C', '#ECC55B', '#F7E3A3', '#C58A14', '#F2D680'],
    word: 'Warm',
  },
  ok: {
    fill: '#DCD7C5',
    line: '#7D7864',
    deep: '#B8B19A',
    tones: ['#DCD7C5', '#C7C1AC', '#EFECE1', '#B3AC96', '#E5E1D2'],
    word: 'OK',
  },
  draughty: {
    fill: '#5B8DB8',
    line: '#2D587E',
    deep: '#417099',
    tones: ['#7AA4C9', '#A3C2DD', '#D1E1EE', '#5B8DB8', '#BACFE3'],
    word: 'Draughty',
  },
}

export const HEAT_GLYPH_SMALL =
  'M-5.6 4.4c-2.4 2.4 2.4 4.4 0 7M0 4.4c-2.4 2.4 2.4 4.4 0 7M5.6 4.4c-2.4 2.4 2.4 4.4 0 7M-7.5 15h15'
export const WIND_GLYPH_SMALL =
  'M-9.5 8.2h9.5a2.3 2.3 0 1 0-2.3-2.3M-9.5 12h14a2.4 2.4 0 1 1-2.4 2.4'

export const HEAT_ICON_PATH =
  'M7 3c-3 3.4 3 6.2 0 10M12 3c-3 3.4 3 6.2 0 10M17 3c-3 3.4 3 6.2 0 10M3 17.5h18M6 21.5h12'
export const WIND_ICON_PATH =
  'M2 8.5h11a3 3 0 1 0-3-3M2 13h17a3.2 3.2 0 1 1-3.2 3.2M2 17.5h8a2.2 2.2 0 1 1-2.2 2.2'
export const CHECK_ICON_PATH = 'M4.5 12.5l5 5L19.5 7'
export const SEARCH_ICON_PATH = 'M10.5 4a6.5 6.5 0 1 0 .01 0M15.5 15.5L21 21'
export const PIN_ICON_PATH = 'M8.5 3h7l-1.2 6.5 3.4 4.3H6.3l3.4-4.3zM12 13.8V21'
export const WHEELCHAIR_ICON_PATH =
  'M9.5 2.5a1.8 1.8 0 1 0 .01 0M9.5 8v7h5.8l2.7 5.5M9.5 11h5M7 12a5.2 5.2 0 1 0 7 7'
export const ELDER_ICON_PATH =
  'M10.5 2.5a2 2 0 1 0 .01 0M10.5 8.5c-3 1-3.8 3.8-3.2 7L6 21.5M8 15l4 2v4.5M9.5 10.5l5 2.5M17 12.5c0-1.6-2.5-1.6-2.5.5M17 12.5v9'
export const BANG_ICON_PATH = 'M12 5v9M12 18.5v.2'

export const SCALLOP_CENTER_HALL =
  'M24.5 0.0Q28.9 5.8 22.6 9.4Q24.5 16.4 17.3 17.3Q16.4 24.5 9.4 22.6Q5.8 28.9 0.0 24.5Q-5.8 28.9 -9.4 22.6Q-16.4 24.5 -17.3 17.3Q-24.5 16.4 -22.6 9.4Q-28.9 5.8 -24.5 0.0Q-28.9 -5.8 -22.6 -9.4Q-24.5 -16.4 -17.3 -17.3Q-16.4 -24.5 -9.4 -22.6Q-5.8 -28.9 -0.0 -24.5Q5.8 -28.9 9.4 -22.6Q16.4 -24.5 17.3 -17.3Q24.5 -16.4 22.6 -9.4Q28.9 -5.8 24.5 -0.0Z'

export const SCALLOP_CENTER_DETAIL =
  'M22.0 0.0Q26.5 5.3 20.3 8.4Q22.4 15.0 15.6 15.6Q15.0 22.4 8.4 20.3Q5.3 26.5 0.0 22.0Q-5.3 26.5 -8.4 20.3Q-15.0 22.4 -15.6 15.6Q-22.4 15.0 -20.3 8.4Q-26.5 5.3 -22.0 0.0Q-26.5 -5.3 -20.3 -8.4Q-22.4 -15.0 -15.6 -15.6Q-15.0 -22.4 -8.4 -20.3Q-5.3 -26.5 -0.0 -22.0Q5.3 -26.5 8.4 -20.3Q15.0 -22.4 15.6 -15.6Q22.4 -15.0 20.3 -8.4Q26.5 -5.3 22.0 -0.0Z'

export const SINGLE_PETAL_PATH =
  'M-5.5 -21C-12.5 -31 -15 -45 -8 -50.5C-5 -52.6 -1.8 -51.2 0 -48.2C1.8 -51.2 5 -52.6 8 -50.5C15 -45 12.5 -31 5.5 -21Z'

export const WARMTH_TAG: Record<Warmth, { word: string; icon: string }> = {
  warm: { word: 'Warm table', icon: HEAT_ICON_PATH },
  ok: { word: 'OK table', icon: CHECK_ICON_PATH },
  draughty: { word: 'Draughty table', icon: WIND_ICON_PATH },
}

const PETAL_POINTS: ReadonlyArray<readonly [string, ...number[]]> = [
  ['M', -5.5, -21],
  ['C', -12.5, -31, -15, -45, -8, -50.5],
  ['C', -5, -52.6, -1.8, -51.2, 0, -48.2],
  ['C', 1.8, -51.2, 5, -52.6, 8, -50.5],
  ['C', 15, -45, 12.5, -31, 5.5, -21],
]

const petalCache = new Map<number, string[]>()

/** Return SVG paths for N petals arranged evenly around a marigold flower. */
export function getPetals(seatCount: number): string[] {
  const n = Math.max(1, seatCount)
  const cached = petalCache.get(n)
  if (cached) return cached

  const scaleX = n > 10 ? 10 / n : 1
  const out = Array.from({ length: n }, (_, i) => {
    const angle = (i * (360 / n) * Math.PI) / 180
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const body = PETAL_POINTS.map(([cmd, ...vals]) => {
      let s = cmd
      for (let j = 0; j < vals.length; j += 2) {
        const x = vals[j] * scaleX
        const y = vals[j + 1]
        s += `${(x * cos - y * sin).toFixed(1)} ${(x * sin + y * cos).toFixed(1)} `
      }
      return s
    }).join('')
    return `${body}Z`
  })

  petalCache.set(n, out)
  return out
}

export function badgeDisc(x: number, y: number, r = 10.5): string {
  return `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0-${r * 2} 0Z`
}

/** Short label for the center of a marigold table ("T7" -> "7", "VIP" -> "VIP"). */
export function tableShortId(tableId: string): string {
  const m = /^T(\d+)$/i.exec(tableId.trim())
  return m ? m[1] : tableId
}

/** Friendly spoken label ("T7" -> "Table 7", "VIP" -> "Table VIP"). */
export function tableLabel(tableId: string): string {
  const short = tableShortId(tableId)
  return /^table\s/i.test(short) ? short : `Table ${short}`
}

/** Sort tables in natural numeric order ("T1", "T2", ..., "T10", ...). */
export function sortTables(tables: Table[]): Table[] {
  return [...tables].sort((a, b) => {
    const ma = /^T(\d+)$/i.exec(a.id)
    const mb = /^T(\d+)$/i.exec(b.id)
    if (ma && mb) return Number(ma[1]) - Number(mb[1])
    return a.id.localeCompare(b.id, undefined, { numeric: true })
  })
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}
