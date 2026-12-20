// Typed client for the API contract in AGENTS.md / docs/build-plan.md.
// Set VITE_API_URL to the ApiUrl output of `sam deploy` (no trailing slash).

import type { Family, FloorPlan, Plan } from '../types'

const API_URL: string = import.meta.env.VITE_API_URL ?? ''

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, data.error ?? `Request failed (${res.status})`, data.details ?? [])
  return data as T
}

// Errors come back as {error, details?}. On a 400, details lists every bad
// family or table; 404 means unknown event or run; 409 means the run is not
// finished; 429 means busy, try again in a few seconds.
export class ApiError extends Error {
  status: number
  details: string[]
  constructor(status: number, message: string, details: string[] = []) {
    super(message)
    this.status = status
    this.details = details
  }
}

export function createEvent(): Promise<{ event_id: string }> {
  return request('POST', '/events')
}

export interface EventData {
  event_id: string
  families: Family[]
  floor: FloorPlan
  published_run: string | null
}

export function getEvent(eventId: string): Promise<EventData> {
  return request('GET', `/events/${eventId}`)
}

export function saveEvent(
  eventId: string,
  families: Family[],
  floor: FloorPlan,
): Promise<{ event_id: string; families: number; tables: number }> {
  return request('PUT', `/events/${eventId}`, { families, floor })
}

export function startSolve(
  eventId: string,
  moveWeight?: number,
  useCache?: boolean,
): Promise<{ run: string; cached?: boolean }> {
  const payload: { move_weight?: number; use_cache?: boolean } = {}
  if (moveWeight !== undefined) payload.move_weight = moveWeight
  if (useCache !== undefined) payload.use_cache = useCache
  return request('POST', `/events/${eventId}/solve`, payload)
}

// Draft inputs are stored on the run. The published event stays unchanged
// until the planner approves that run with publishRun.
export async function startDraftSolve(eventId: string, families: Family[], floor: FloorPlan, moveWeight: number) {
  const response = await request<{ run: string; draft?: boolean }>('POST', `/events/${eventId}/solve`, {
    draft: { families, floor }, move_weight: moveWeight, use_cache: false,
  })
  if (!response.draft) throw new Error('This API does not support previews yet. Deploy the updated backend first.')
  return response
}

export interface RunStatus {
  status: 'running' | 'done' | 'failed'
  plan?: Plan
  cached?: boolean
  error?: string
}

export function getRun(eventId: string, run: string): Promise<RunStatus> {
  return request('GET', `/events/${eventId}/runs/${run}`)
}

export function publishRun(eventId: string, run: string): Promise<{ published_run: string }> {
  return request('POST', `/events/${eventId}/publish`, { run })
}
