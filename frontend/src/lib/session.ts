import type { Family, FloorPlan } from '../types'

const KEY = 'shaadi-seating-solver:event'
const BASELINE_KEY = 'shaadi-seating-solver:baseline'

export interface Session {
  eventId: string
  runId?: string
}

interface BaselineInput {
  eventId: string
  runId: string
  families: Family[]
  floor: FloorPlan
}

// A re-plan saves new event inputs. Keep the inputs from publish time in
// this tab so refresh can still offer to restore the previous plan.
export function saveBaseline(input: BaselineInput): void {
  try {
    sessionStorage.setItem(BASELINE_KEY, JSON.stringify(input))
  } catch {
    // The current page can still restore its in-memory baseline.
  }
}

export function loadBaseline(eventId: string, runId: string): BaselineInput | null {
  try {
    const input = JSON.parse(sessionStorage.getItem(BASELINE_KEY) ?? 'null') as BaselineInput | null
    return input?.eventId === eventId && input.runId === runId ? input : null
  } catch {
    return null
  }
}

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (typeof data?.eventId === 'string') {
      return { eventId: data.eventId, runId: typeof data.runId === 'string' ? data.runId : undefined }
    }
    return null
  } catch {
    return null
  }
}

export function saveSession(eventId: string, runId?: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(runId ? { eventId, runId } : { eventId }))
  } catch {
    // Storage full or blocked: the app still works, it just won't survive a refresh.
  }
}

export function clearSession(): void {
  try {
    localStorage.removeItem(KEY)
    sessionStorage.removeItem(BASELINE_KEY)
  } catch {
    // Ignore.
  }
}
