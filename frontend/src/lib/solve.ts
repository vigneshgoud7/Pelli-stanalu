// "Seat everyone": save the guests and floor, start a solve, then poll the run
// every 1.5 s until the plan is ready. Solving is asynchronous because a solve
// can outlast API Gateway's ~30 s limit (see AGENTS.md, Architecture).

import type { Family, FloorPlan, Plan } from '../types'
import { ApiError, createEvent, getRun, saveEvent, startSolve } from './api'

const POLL_MS = 1500
// The API reports a run as failed after 120 s; stop waiting a little later.
const GIVE_UP_MS = 150_000

export interface SolveResult {
  eventId: string
  run: string
  plan: Plan
  cached: boolean
}

export interface RunResult {
  plan: Plan
  cached: boolean
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const looksLikePlan = (plan: Plan) =>
  typeof plan.seats === 'object' &&
  plan.seats !== null &&
  !Array.isArray(plan.seats) &&
  Array.isArray(plan.unseated) &&
  Array.isArray(plan.compromises)

// Pass the eventId from an earlier call to keep using the same event, so a
// published plan stays its baseline. Throws ApiError for API errors (400 with
// details, 429 busy) and Error when the run fails or takes too long.
export async function seatEveryone(
  families: Family[],
  floor: FloorPlan,
  eventId?: string,
  moveWeight?: number,
  useCache?: boolean,
): Promise<SolveResult> {
  if (!import.meta.env.VITE_API_URL) {
    throw new Error('VITE_API_URL is not set, so there is no server to send the plan to.')
  }

  let id = eventId ?? (await createEvent()).event_id
  try {
    await saveEvent(id, families, floor)
  } catch (e) {
    // The event from an earlier call is gone (e.g. the stack was redeployed): start a new one.
    if (!(eventId && e instanceof ApiError && e.status === 404)) throw e
    id = (await createEvent()).event_id
    await saveEvent(id, families, floor)
  }
  const started = await startSolve(id, moveWeight, useCache)
  const result = await awaitRun(id, started.run, { skipFirstPoll: Boolean(started.cached) })
  return { eventId: id, run: started.run, ...result }
}

// Poll a run until its plan is ready. skipFirstPoll is for cached runs, which
// are already marked "done" in DynamoDB. Throws Error when the run fails or
// takes too long.
export async function awaitRun(
  eventId: string,
  run: string,
  opts?: { skipFirstPoll?: boolean },
): Promise<RunResult> {
  const giveUpAt = Date.now() + GIVE_UP_MS
  let firstPoll = true
  while (Date.now() < giveUpAt) {
    // Cached runs are already marked "done" in DynamoDB; fetch immediately without waiting 1.5 s.
    if (!firstPoll || !opts?.skipFirstPoll) {
      await sleep(POLL_MS)
    }
    firstPoll = false
    const result = await getRun(eventId, run)
    if (result.status === 'done' && result.plan) {
      // An out-of-date API (or solver) can send another shape; fail loudly, not with a blank page.
      if (!looksLikePlan(result.plan)) {
        throw new Error('The server sent the plan in a shape this page cannot read. The API may need redeploying.')
      }
      return { plan: result.plan, cached: Boolean(result.cached) }
    }
    if (result.status === 'failed') {
      throw new Error(result.error ?? 'Something went wrong while working out the plan. Please try again.')
    }
  }
  throw new Error('The plan is taking too long. Please try again.')
}

export interface SolveErrorInfo {
  message: string
  details: string[] // on a 400, every bad family or table
}

// Turn whatever seatEveryone threw into something to show the planner.
export function describeSolveError(e: unknown): SolveErrorInfo {
  if (e instanceof ApiError) {
    // 429 comes from the api Lambda (3 solves already running) or from API
    // Gateway's throttle, whose body has no "error", so don't rely on the text.
    if (e.status === 429) return { message: 'Busy right now, try again in a few seconds.', details: [] }
    return { message: e.message, details: e.status === 400 ? e.details : [] }
  }
  // fetch throws TypeError when the request never got a response (offline, CORS, wrong URL).
  if (e instanceof TypeError) {
    return { message: 'Could not reach the server. Check your connection and try again.', details: [] }
  }
  if (e instanceof Error) return { message: e.message, details: [] }
  return { message: 'Something went wrong. Please try again.', details: [] }
}
