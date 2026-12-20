import type { FloorPlan, Table } from '../types'
import { rateTables } from './warmth'

// Limits match backend/api/validate.py
export const MAX_TABLES = 60
export const MIN_ROWS = 3
export const MAX_ROWS = 9
export const MIN_COLS = 3
export const MAX_COLS = 10
export const MIN_SEATS = 2
export const MAX_SEATS = 20

export interface FloorSummary {
  tables: number
  seats: number
  wheelchairSpots: number
  warm: number
  ok: number
  draughty: number
  doors: number
  heaters: number
}

export function summarizeFloor(floor: FloorPlan): FloorSummary {
  const ratings = rateTables(floor)
  let seats = 0
  let wheelchairSpots = 0
  let warm = 0
  let ok = 0
  let draughty = 0
  for (const t of floor.tables) {
    seats += t.seats
    wheelchairSpots += t.wheelchair_spots
    const w = ratings.get(t.id) ?? 'ok'
    if (w === 'warm') warm++
    else if (w === 'draughty') draughty++
    else ok++
  }
  return {
    tables: floor.tables.length,
    seats,
    wheelchairSpots,
    warm,
    ok,
    draughty,
    doors: floor.doors.length,
    heaters: floor.heaters.length,
  }
}

export function getEditorBounds(floor: FloorPlan, minRows = 6, minCols = 7): { rows: number; cols: number } {
  let maxTableRow = 0
  let maxTableCol = 0
  for (const t of floor.tables) {
    if (t.row > maxTableRow) maxTableRow = t.row
    if (t.col > maxTableCol) maxTableCol = t.col
  }
  // Account for bottom/right perimeter doors or heaters (placed at rows+1 / cols+1).
  let maxEdgeRow = maxTableRow
  let maxEdgeCol = maxTableCol
  for (const c of [...floor.doors, ...floor.heaters]) {
    if (c.row > maxEdgeRow + 1) maxEdgeRow = c.row - 1
    if (c.col > maxEdgeCol + 1) maxEdgeCol = c.col - 1
  }
  return {
    rows: Math.max(MIN_ROWS, Math.min(MAX_ROWS, Math.max(minRows, maxTableRow, maxEdgeRow))),
    cols: Math.max(MIN_COLS, Math.min(MAX_COLS, Math.max(minCols, maxTableCol, maxEdgeCol))),
  }
}

export function isInteriorCell(row: number, col: number, rows: number, cols: number): boolean {
  return row >= 1 && row <= rows && col >= 1 && col <= cols
}

export function isWallCell(row: number, col: number, rows: number, cols: number): boolean {
  const onHorizontalWall = (row === 0 || row === rows + 1) && col >= 1 && col <= cols
  const onVerticalWall = (col === 0 || col === cols + 1) && row >= 1 && row <= rows
  return onHorizontalWall || onVerticalWall
}

export function describeCell(row: number, col: number, rows: number, cols: number): string {
  if (row === 0) return `Top wall, column ${col}`
  if (row === rows + 1) return `Bottom wall, column ${col}`
  if (col === 0) return `Left wall, row ${row}`
  if (col === cols + 1) return `Right wall, row ${row}`
  return `Row ${row}, Col ${col}`
}

export function nextTableId(tables: Table[]): string {
  const used = new Set(tables.map((t) => t.id))
  for (let n = 1; n <= MAX_TABLES + 100; n++) {
    const id = `T${n}`
    if (!used.has(id)) return id
  }
  return `T${tables.length + 1}`
}

const sameCell = (a: { row: number; col: number }, row: number, col: number) => a.row === row && a.col === col

export function moveTableTo(floor: FloorPlan, tableId: string, row: number, col: number): FloorPlan {
  const source = floor.tables.find((t) => t.id === tableId)
  if (!source || (source.row === row && source.col === col)) return floor

  const targetTable = floor.tables.find((t) => t.id !== tableId && sameCell(t, row, col))
  const tables = floor.tables.map((t) => {
    if (t.id === tableId) return { ...t, row, col }
    if (targetTable && t.id === targetTable.id) return { ...t, row: source.row, col: source.col }
    return t
  })

  // If an interior heater sat on the destination cell, swap it into the vacated cell.
  const heaters = floor.heaters.map((h) =>
    sameCell(h, row, col) ? { row: source.row, col: source.col } : h,
  )

  return { ...floor, tables, heaters }
}

export function addTableAt(
  floor: FloorPlan,
  row: number,
  col: number,
  seats = 10,
  wheelchairSpots = 0,
): { floor: FloorPlan; tableId: string } | null {
  if (floor.tables.length >= MAX_TABLES) return null
  if (floor.tables.some((t) => sameCell(t, row, col))) return null
  if (floor.heaters.some((h) => sameCell(h, row, col))) return null
  if (floor.doors.some((d) => sameCell(d, row, col))) return null

  const id = nextTableId(floor.tables)
  const clampedSeats = Math.max(MIN_SEATS, Math.min(MAX_SEATS, seats))
  const clampedWc = Math.max(0, Math.min(clampedSeats, wheelchairSpots))
  const table: Table = { id, row, col, seats: clampedSeats, wheelchair_spots: clampedWc }
  return { floor: { ...floor, tables: [...floor.tables, table] }, tableId: id }
}

export function updateTable(
  floor: FloorPlan,
  tableId: string,
  patch: Partial<Pick<Table, 'seats' | 'wheelchair_spots'>>,
): FloorPlan {
  return {
    ...floor,
    tables: floor.tables.map((t) => {
      if (t.id !== tableId) return t
      const seats = Math.max(MIN_SEATS, Math.min(MAX_SEATS, patch.seats ?? t.seats))
      const wheelchair_spots = Math.max(0, Math.min(seats, patch.wheelchair_spots ?? t.wheelchair_spots))
      return { ...t, seats, wheelchair_spots }
    }),
  }
}

export function removeTable(floor: FloorPlan, tableId: string): FloorPlan {
  if (floor.tables.length <= 1) return floor
  return { ...floor, tables: floor.tables.filter((t) => t.id !== tableId) }
}

export function moveHeaterTo(floor: FloorPlan, index: number, row: number, col: number): FloorPlan {
  const cur = floor.heaters[index]
  if (!cur || sameCell(cur, row, col)) return floor
  if (floor.tables.some((t) => sameCell(t, row, col))) return floor
  if (floor.doors.some((d) => sameCell(d, row, col))) return floor
  if (floor.heaters.some((h, i) => i !== index && sameCell(h, row, col))) return floor
  const heaters = floor.heaters.map((h, i) => (i === index ? { row, col } : h))
  return { ...floor, heaters }
}

export function addHeaterAt(floor: FloorPlan, row: number, col: number): { floor: FloorPlan; index: number } | null {
  if (floor.tables.some((t) => sameCell(t, row, col))) return null
  if (floor.doors.some((d) => sameCell(d, row, col))) return null
  if (floor.heaters.some((h) => sameCell(h, row, col))) return null
  const heaters = [...floor.heaters, { row, col }]
  return { floor: { ...floor, heaters }, index: heaters.length - 1 }
}

export function removeHeater(floor: FloorPlan, index: number): FloorPlan {
  return { ...floor, heaters: floor.heaters.filter((_, i) => i !== index) }
}

export function moveDoorTo(
  floor: FloorPlan,
  index: number,
  row: number,
  col: number,
  rows: number,
  cols: number,
): FloorPlan {
  const cur = floor.doors[index]
  if (!cur || sameCell(cur, row, col)) return floor
  if (!isWallCell(row, col, rows, cols)) return floor
  if (floor.heaters.some((h) => sameCell(h, row, col))) return floor
  if (floor.doors.some((d, i) => i !== index && sameCell(d, row, col))) return floor
  const doors = floor.doors.map((d, i) => (i === index ? { row, col } : d))
  return { ...floor, doors }
}

export function addDoorAt(
  floor: FloorPlan,
  row: number,
  col: number,
  rows: number,
  cols: number,
): { floor: FloorPlan; index: number } | null {
  if (!isWallCell(row, col, rows, cols)) return null
  if (floor.heaters.some((h) => sameCell(h, row, col))) return null
  if (floor.doors.some((d) => sameCell(d, row, col))) return null
  const doors = [...floor.doors, { row, col }]
  return { floor: { ...floor, doors }, index: doors.length - 1 }
}

export function removeDoor(floor: FloorPlan, index: number): FloorPlan {
  return { ...floor, doors: floor.doors.filter((_, i) => i !== index) }
}

export function findFirstEmptyInteriorCell(
  floor: FloorPlan,
  rows: number,
  cols: number,
): { row: number; col: number } | null {
  for (let r = 1; r <= rows; r++) {
    for (let c = 1; c <= cols; c++) {
      if (
        !floor.tables.some((t) => sameCell(t, r, c)) &&
        !floor.heaters.some((h) => sameCell(h, r, c)) &&
        !floor.doors.some((d) => sameCell(d, r, c))
      ) {
        return { row: r, col: c }
      }
    }
  }
  return null
}

export function findFirstEmptyWallCell(
  floor: FloorPlan,
  rows: number,
  cols: number,
  preferSide: 'top-left' | 'bottom-right' = 'top-left',
): { row: number; col: number } | null {
  const candidates: { row: number; col: number }[] = []
  if (preferSide === 'top-left') {
    for (let c = 1; c <= cols; c++) candidates.push({ row: 0, col: c })
    for (let r = 1; r <= rows; r++) candidates.push({ row: r, col: 0 })
    for (let r = 1; r <= rows; r++) candidates.push({ row: r, col: cols + 1 })
    for (let c = 1; c <= cols; c++) candidates.push({ row: rows + 1, col: c })
  } else {
    for (let c = 1; c <= cols; c++) candidates.push({ row: rows + 1, col: c })
    for (let r = 1; r <= rows; r++) candidates.push({ row: r, col: cols + 1 })
    for (let r = 1; r <= rows; r++) candidates.push({ row: r, col: 0 })
    for (let c = 1; c <= cols; c++) candidates.push({ row: 0, col: c })
  }
  for (const cell of candidates) {
    if (
      !floor.doors.some((d) => sameCell(d, cell.row, cell.col)) &&
      !floor.heaters.some((h) => sameCell(h, cell.row, cell.col))
    ) {
      return cell
    }
  }
  return null
}

/** Resize the hall grid; refuses to shrink across occupied tables or interior heaters. */
export function resizeFloorGrid(
  floor: FloorPlan,
  curRows: number,
  curCols: number,
  nextRows: number,
  nextCols: number,
): { ok: true; floor: FloorPlan; rows: number; cols: number } | { ok: false; reason: string } {
  const clampedRows = Math.max(MIN_ROWS, Math.min(MAX_ROWS, nextRows))
  const clampedCols = Math.max(MIN_COLS, Math.min(MAX_COLS, nextCols))

  const blockingTable = floor.tables.find((t) => t.row > clampedRows || t.col > clampedCols)
  if (blockingTable) {
    return {
      ok: false,
      reason: `Move ${blockingTable.id} (Row ${blockingTable.row}, Col ${blockingTable.col}) inside the hall before shrinking.`,
    }
  }
  const blockingHeater = floor.heaters.find(
    (h) => isInteriorCell(h.row, h.col, curRows, curCols) && (h.row > clampedRows || h.col > clampedCols),
  )
  if (blockingHeater) {
    return {
      ok: false,
      reason: `Move the interior heater at Row ${blockingHeater.row}, Col ${blockingHeater.col} before shrinking.`,
    }
  }

  const snapWall = (cell: { row: number; col: number }) => {
    if (cell.row === 0) return { row: 0, col: Math.max(1, Math.min(clampedCols, cell.col)) }
    if (cell.row >= curRows + 1) return { row: clampedRows + 1, col: Math.max(1, Math.min(clampedCols, cell.col)) }
    if (cell.col === 0) return { row: Math.max(1, Math.min(clampedRows, cell.row)), col: 0 }
    if (cell.col >= curCols + 1) return { row: Math.max(1, Math.min(clampedRows, cell.row)), col: clampedCols + 1 }
    return cell
  }

  const dedupe = (list: { row: number; col: number }[], taken: Set<string>) => {
    const out: { row: number; col: number }[] = []
    for (const c of list) {
      const k = `${c.row},${c.col}`
      if (!taken.has(k)) {
        taken.add(k)
        out.push(c)
      }
    }
    return out
  }

  const taken = new Set<string>()
  const doors = dedupe(floor.doors.map(snapWall), taken)
  const heaters = dedupe(floor.heaters.map(snapWall), taken)
  return { ok: true, floor: { ...floor, doors, heaters }, rows: clampedRows, cols: clampedCols }
}

export function createIntimateHall(): FloorPlan {
  const tables: Table[] = []
  let idx = 1
  for (let row = 1; row <= 3; row++) {
    for (let col = 1; col <= 4; col++) {
      tables.push({
        id: `T${idx++}`,
        row,
        col,
        seats: 10,
        wheelchair_spots: col === 1 ? 2 : 0,
      })
    }
  }
  return {
    tables,
    doors: [{ row: 4, col: 3 }],
    heaters: [
      { row: 0, col: 2 },
      { row: 2, col: 0 },
    ],
  }
}

export function createStarterHall(): FloorPlan {
  const tables: Table[] = []
  let idx = 1
  for (let row = 2; row <= 3; row++) {
    for (let col = 2; col <= 4; col++) {
      tables.push({
        id: `T${idx++}`,
        row,
        col,
        seats: 10,
        wheelchair_spots: col === 2 ? 2 : 0,
      })
    }
  }
  return {
    tables,
    doors: [{ row: 5, col: 3 }],
    heaters: [{ row: 0, col: 3 }],
  }
}

export function floorsEqual(a: FloorPlan | null, b: FloorPlan | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  if (a.tables.length !== b.tables.length || a.doors.length !== b.doors.length || a.heaters.length !== b.heaters.length) {
    return false
  }
  const normTables = (ts: Table[]) =>
    [...ts]
      .sort((x, y) => x.id.localeCompare(y.id))
      .map((t) => `${t.id}:${t.row},${t.col},${t.seats},${t.wheelchair_spots}`)
      .join('|')
  const normCells = (cs: { row: number; col: number }[]) =>
    [...cs]
      .sort((x, y) => x.row - y.row || x.col - y.col)
      .map((c) => `${c.row},${c.col}`)
      .join('|')
  return (
    normTables(a.tables) === normTables(b.tables) &&
    normCells(a.doors) === normCells(b.doors) &&
    normCells(a.heaters) === normCells(b.heaters)
  )
}
