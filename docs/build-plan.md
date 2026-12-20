# Build plan

Planning only: no code here. Architecture, scope and solver rules are in [AGENTS.md](../AGENTS.md). This file says what to do, in what order, and settles the details that were still open.

## How we work (no roles)
- Anyone takes any task. Claim it by putting your name in the **Who** column and pushing that change first.
- One task per person at a time. Finish it, then take the next free one from the top.
- Two people never work in the same folder at once. That matters more than the order.
- Work on `main`: `git pull --rebase`, small commits, push often. `main` must always deploy.
- Only one person deploys at a time. Say so in the group chat first.
- If a task is stuck for 45 minutes, ask.

## Before you start
- [ ] All three see "cleared to take part" on the hackathon page
- [ ] Docker Desktop running; `aws login` works (project **New Project**, region `ap-southeast-2`)
- [ ] Everyone has read AGENTS.md and this file
- [x] **Budget alert set** (~5 min, needs an email) — the public URL goes live today
- [ ] Spec gaps below agreed (15 min sync) — they change the contract and solver

## Tasks

### Day 1: live skeleton, then solver
| # | Task | Folder | Needs | Done when | Who |
|---|---|---|---|---|---|
| 1 | Create the empty public repo `shaadi-seating-solver`, add licence, short README, and a **gitleaks pre-commit hook** (~10 min). | root | — | All three have pushed a commit | |
| 2 | SAM template: HTTP API, api Lambda, DynamoDB, Step Functions returning a fixed stub plan | `infra/`, `backend/api/` | 1 | `POST /solve` then polling returns the stub | Shivang (done, deployed) |
| 3 | Vite React app with one button that solves and shows the stub; deploy on Amplify | `frontend/` | 1 (live test needs 2) | **Button on the live site shows the stub plan** | Harsh (done, checked live) |
| 4 | Solver with tests: warmth, splitting, hard rules, penalties, 10 s cap | `backend/seating/` | 1 | All solver tests below pass on a laptop | Devin (done) |
| 5 | Sample wedding: about 400 guests, 120 families, 42 tables of 10, invented names | `sample-data/` | 1 | Solver seats it on a laptop; time and status noted | Shashwat (done) |

2, 3 and 4 touch different folders, so they can run at the same time. If 2 and 3 are not working together by 14:00, everyone stops and fixes that.

### Day 2: real plan on screen
| # | Task | Folder | Needs | Done when | Who |
|---|---|---|---|---|---|
| 6 | Solver as a container Lambda, replacing the stub | `infra/`, `backend/` | 2, 4 | Live solve of the sample wedding works | Shashwat (done, checked live) |
| 7 | api Lambda: all calls, input checks, throttling | `backend/api/` | 2 | Bad input gets a clear 400; a burst of solves gets 429 | Shashwat (done, deployed) |
| 8 | Guests screen: CSV upload, sample button, bad rows listed | `frontend/` | 3 | Sample loads in one click | Akshat (done, deployed) |
| 9 | Floor plan screen: grid, warmth colours, doors, heaters, who sits where | `frontend/` | 3 | **400 guests on screen from a live solve** | Devin + Harsh (done, checked live) |
| 10 | Unseated list and compromises panel | `frontend/` | 9 | Every unmet wish is visible | Harsh (done, checked live) |

### Day 3: the feature that wins. Freeze at 22:00
| # | Task | Folder | Needs | Done when | Who |
|---|---|---|---|---|---|
| 11 | Re-plan in the solver: move penalty, hint, list of moves, with tests | `backend/seating/` | 4 | Late family of 6 moves only a few people | Devin (done) |
| 12 | Publish, and late-change form (add, cancel, change size) | `frontend/`, `backend/api/` | 7, 9 | Works on the live site | Harsh (done, checked live) |
| 13 | Moves view: old and new table for each moved family, highlighted on the plan | `frontend/` | 11, 12 | **Full demo story works live** | Harsh (done, checked live) |
| 14 | "Why here?" and "Why not table 3?" | `backend/seating/`, `frontend/` | 6, 9 | Answers match the solver's own rules | Harsh (frontend rules-based, deployed) |
| 15 | Phone layout; then pin a family; then the slider | `frontend/` | 13 | Each one only if the previous is done | Harsh (done, deployed) |
| 16 | Rough backup video | none | 13 | Saved before sleeping | |

If 13 is not working by 18:00, drop 14 and 15 and all help with 13.

### Day 4: ship
| # | Task | Needs | Done when | Who |
|---|---|---|---|---|
| 17 | Bug fixes only | 13 | Full story run three times without a fault | Shashwat + Claude Code (8 live paths passed, no faults; see CONTEXT.md log) |
| 18 | README and writeup: problem, build, where AWS fits, AI tools used | 13 | Read once by someone who did not write it | Shashwat + Claude Code (drafted; needs a read by someone else, and the AI-tools gaps filled) |
| 19 | Final video, under 3 min, AWS on screen | 17 | On YouTube by 16:00 | |
| 20 | Submit | 18, 19, 22 | Submitted by 20:00 (the form closes at midnight) | |
| 21 | `demo.py` end-to-end script against the live API: load sample → solve → add late family → solve → publish. Doubles as e2e test, backup demo, and throttle check | root/tools | 13 | One command reproduces the whole demo story | Shivang (done; move count fixed `fae5a30`) |
| 22 | Remove the internal notes from the repo before submitting: `CONTEXT.md`, `AGENTS.md` (the only docs that still carry dates), `MASTER_CONTEXT.md` and the `agents/` folder (agent role files from planning, unused since roles were dropped, D-17). First move what the submission needs into the README or writeup: the AI-tools list (`docs/writeup.md` cites the CONTEXT.md log) and the data contract. Then fix what points at them: `README.md`, `docs/` (incl. the writeup's Devin line "agent-pipeline planning docs" and decision D-15) and code comments in `frontend/src/` (`git grep -E 'CONTEXT\.md\|AGENTS\.md\|MASTER_CONTEXT\|agents/'`) | 18 | None of the four is in the repo and nothing points at them | |

## Settled details
These were open. Change one only if it turns out wrong, and then update this file.

**Frontend:** Vite, React and TypeScript, plain CSS, no UI library. It is deployed by uploading the built files to Amplify from the command line, which avoids linking GitHub to the AWS project.

**Backend:** Python throughout. One shared `backend/seating/` package holds the rules. The small Lambdas (api, validate, explain, save) are ordinary zips and never import OR-Tools, so only the solve step has the slow cold start.

**API type:** API Gateway HTTP API, which is simpler than REST API and can throttle each route.

**DynamoDB:** one table, on-demand billing.
| PK | SK | Holds |
|---|---|---|
| `EVENT#<id>` | `META` | families, floor plan, ID of the published run |
| `EVENT#<id>` | `RUN#<run>` | status (`running`, `done`, `failed`), error text, plan |

Families and floor plan sit in one item. At 120 families that should be well under DynamoDB's 400 KB item limit. Nothing expires before judging ends.

**Distance:** count cells like a chess king, so the larger of the row gap and the column gap. "Within 2" means that number is 2 or less. "Adjacent" tables have a distance of 1.

**Family bigger than a table:** split into parts named `Sharma (1/2)`, `Sharma (2/2)`. Each part is its own entry in `seats`, so the data contract does not change. Parts get a "sit together" wish with each other. Keep-apart pairs and pins apply to every part.

**What counts as moved:** a family in both the published plan and the new one, at a different table. New and cancelled families are never counted as moved. A family whose size changed counts as moved only if its table changed; use the new size for the penalty.

**Feuding pairs at adjacent tables:** a penalty (start at 300 per pair), not a hard rule, so it can never leave someone unseated.

**Slider:** changes only the weight for moving a guest (default 100). An optional `move_weight` in the solve request carries it.

**Limits on input:** at most 200 families, 1,000 guests and 60 tables. Reject unknown names in `sit_with` or `keep_apart`, duplicate family names, and elders or wheelchair users exceeding the family size. Say which row is wrong.

**Protecting the credits:** throttle the solve route at the API, and have the api Lambda refuse a solve (429, "busy, try again") when 3 are already running. Count running solves with `ListExecutions(RUNNING)` on the state machine — a counter leaks and leaves you at a permanent 429. Reserved concurrency probably cannot be used while the account limit is 10, so do not rely on it.

**Solver determinism:** fix `random_seed` for the demo scenario and rehearse it once. Multi-worker CP-SAT is non-deterministic — "only N moved" can drift between takes.

## Spec gaps to settle (confirm before coding; change the contract in AGENTS.md in the same commit)

1. **Pins can make the model infeasible.** Pins and keep-apart are both hard rules; two pinned feuding families (or pins over capacity) return no plan, breaking "always returns a plan". Either validate pins in the `validate` step and 400 with the conflict named, or make pins a heavy penalty. Add a solver test either way.
2. **Family identity is the name.** A rename breaks the "moved" diff, and `Name (1/2)` can collide with a real name. Add an `id` field to the family contract when the contract is agreed, while it's cheap.
3. **Publish race.** Someone can publish between your solve and your publish; "moved" is then computed against a stale baseline. Store `baseline_run` in the plan; `POST /publish` returns 409 on mismatch.
4. **Stuck runs.** Nothing writes `failed` if the solver crashes — clients poll "running" forever. Add a Step Functions `Catch` → save `failed`, plus a state-machine timeout.
5. **Smaller items:**
   - **CORS** between Amplify origin and the API (classic day-1 stall) — configure on HTTP API day 1.
   - Is `sit_with` symmetric? (If A sits_with B, must B sit_with A?) Pick one, document it.
   - Event IDs must be **128-bit random** — the ID is the only access control on a public no-login API.

### Additions to the data contract, to agree first
Existing shapes stay as they are. These fill gaps:
| Call | Addition | Why |
|---|---|---|
| `GET /events/{id}` | New call: families, floor, published plan | Without it a page refresh loses everything |
| `POST /events/{id}/solve` | Returns `{run}`; optional `move_weight` in the request | The client needs the run to poll; the slider needs the weight |
| `GET /events/{id}/runs/{run}` | `{status, plan?, error?}` | Says what "status" contains |
| `POST /events/{id}/publish` | Request is `{run}` | Says which plan becomes the baseline |
| `POST /events` | Returns `{event_id}`: 32 hex characters (128 random bits) | The ID is the only access control |
| All calls | Errors are `{error, details?}`; `details` lists every bad row or table on a 400 | The UI can show each problem |
| Table `id` | A string, such as `"T1"` (the solver and API use strings) | Frontend `types.ts` still says number: change it |

## Solver tests to write
1. Every family is at one table or in `unseated`, never both or neither.
2. No table exceeds its seats or its wheelchair spots.
3. A keep-apart pair never shares a table, even when that leaves someone unseated.
4. A pinned family stays at its table.
5. An elder gets a warm or OK table when one has room.
6. A family bigger than any table is split and fully seated.
7. Too few seats: the unseated reason says seats. Too few wheelchair spots: it says wheelchair spots.
8. Starting from an optimal published plan, solving again with no changes moves nobody.
9. A late family with no elders or wishes that fits in spare seats moves nobody.
10. A late family that does not fit moves fewer people than solving from scratch.
11. After a cancellation, someone moves only if that removes a bigger penalty than the move adds (for example, an elder leaving a draughty table).
12. When time runs out, the status is `best_found`, not `optimal`.
13. Every split "together" pair and every elder in the draught appears in `compromises`.
14. A conflicting pin (two pinned feuding families, or pins over capacity) never returns no plan — per the spec-gap decision: either rejected at validate with a named conflict, or resolved by penalty.
15. A solve started before a newer publish does not silently diff against the stale baseline (`baseline_run` check → 409).

## Screens
Three steps along the top: Guests, Floor plan, Late change. The floor plan is the centre of the app.

**1. Guests**
```
+----------------------------------------------------------+
| Shaadi Seating      [1 Guests]  2 Floor plan  3 Changes  |
+----------------------------------------------------------+
|  Who is coming?                                          |
|  [ Use a sample wedding ]    [ Upload a CSV ]            |
|                                                          |
|  402 guests   121 families   38 elders   6 wheelchairs   |
|  ! Row 14: "Vermaa" in keep_apart is not on the list     |
|                                                          |
|  Family      Size  Elders  Wheelchairs  With     Apart   |
|  Sharma        6     2         0        Gupta    Mehta   |
|  Gupta         4     1         1        Sharma   -       |
|                                                          |
|                                  [ Seat everyone -> ]    |
+----------------------------------------------------------+
```

**2. Floor plan**
```
+----------------------------------------------------------+
|  Best plan found      400 of 402 seated     [ Publish ]  |
+--------------------------------------+-------------------+
|  DOOR                                | Table 7    9/10   |
|   ( 1)  ( 2)  ( 3)  ( 4)  ( 5)       | Warm              |
|   ( 6)  [ 7]  ( 8)  ( 9)  (10)       | Sharma   6        |
|  HEAT                          HEAT  | Gupta    3        |
|   (11)  (12)  (13)  (14)  (15)       | Why here?         |
|                                      +-------------------+
|  warm    OK    draughty              | 2 not seated      |
|  (colour and a label, never colour   | Khan, 2: no       |
|   alone)                             | wheelchair spot   |
|                                      | 5 compromises  v  |
+--------------------------------------+-------------------+
```

**3. Late change**
```
+----------------------------------------------------------+
|  What changed?                                           |
|  [ Family added | Cancelled | Size changed ]             |
|  Name [ Kapoor ]  Size [ 6 ]  Elders [ 1 ]   [ Re-plan ] |
+----------------------------------------------------------+
|  Kapoor seated at table 12.  7 of 402 guests move.       |
|                                                          |
|  Iyer     4   table 12 -> table 9    made room           |
|  Das      3   table 9  -> table 31   made room           |
|                                                          |
|  (floor plan below, moved families highlighted)          |
|  [ Keep the old plan ]               [ Publish new plan ]|
+----------------------------------------------------------+
```
The numbers are placeholders. "7 of 402 guests move" is the line the demo is built around, so make it the biggest text on that screen.

**States every screen needs:** empty, solving (say it takes about 10 seconds, or a little longer the first time), failed with a retry button, and busy. On a phone, the side panel drops below the plan.
