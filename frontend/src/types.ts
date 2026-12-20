// Data contract from AGENTS.md — keep in sync with backend/seating and the API.
// Table IDs are strings such as "T1", as the solver and API use them.

export interface Family {
  name: string
  size: number
  elders: number
  wheelchairs: number
  sit_with: string[]
  keep_apart: string[]
  pinned_table?: string
}

export interface Table {
  id: string
  row: number
  col: number
  seats: number
  wheelchair_spots: number
}

export interface FloorPlan {
  tables: Table[]
  doors: { row: number; col: number }[]
  heaters: { row: number; col: number }[]
}

export type PlanStatus = 'optimal' | 'best_found'

export interface Plan {
  id: string
  status: PlanStatus
  published: boolean
  seats: Record<string, string> // family name -> table id
  unseated: string[] // family names; the reason for each is in compromises
  compromises: { name: string; reason: string }[]
  moved: { name: string; from: string; to: string }[]
}

export interface CsvRowError {
  row: number // 1-based line number in the uploaded file
  message: string
}
