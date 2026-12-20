# Guest planner contract

The guest planner API uses individual guests and camelCase JSON. The family-based planner continues to use the existing `/events` routes and family CSV format.

In the web app, open **Guest Studio** to use this API. Family Seating can create a Studio copy of the current wedding, including a partial seating assignment if some families are unseated.

```text
Guest   {id, name, family, accessible, coldSensitive}
Table   {id, capacity, warmth, accessible, available, x, y}
Edge    {a: guestId, b: guestId, type: "feud" | "friend" | "family", severity: 1–10}
Wedding {weddingId, guests: [Guest], tables: [Table], edges: [Edge]}
Plan    {version, assignments: {guestId: tableId}, peaceScore,
         status: "OPTIMAL" | "FEASIBLE" | "INFEASIBLE", violations: [string]}
Diff    {moved: [{guestId, from, to}], keptCount, addedCount, peaceBefore, peaceAfter}
```

Warmth and the peace score range from 0 to 100. A feasible plan seats every guest. Hard constraints cover table availability and capacity, accessibility, locks, and feuds with severity 8 or higher. Softer preferences contribute to the peace score, which is one minus the share of the worst-case penalty incurred, scaled to 100. A search without a feasible result returns the contract's `INFEASIBLE` status. Studio diagnostics distinguish a proven infeasibility from a search timeout.

| Method and route | Request | Response |
| --- | --- | --- |
| `GET /demo-wedding` | | A synthetic 400-guest wedding with a new wedding ID |
| `POST /solve` | `{wedding, locked?}` | `{plan}` |
| `POST /solve-workflow` | `{wedding, locked?}` | `{plan}` after workflow validation and storage |
| `POST /chaos` | `{wedding, plan, event}` | `{wedding, plan, diff}` |
| `GET /plans/{weddingId}` | | `[Plan]` in version order |
| `POST /studio` | `{action, ...}` | Depends on the action below |

`locked` is a map from guest ID to table ID. Use a random, unguessable `weddingId` for each custom wedding. This ID grants access to its history and baseline on the public API. The dataset generator uses a stable ID for local fixtures.

## Disruption events

| `event.type` | `event.params` | Effect |
| --- | --- | --- |
| `baraat_early` | `{count}` | Locks guests with existing seats in the first `count` roster entries |
| `heater_dies` | `{tableIds}` | Lowers each affected table's warmth by 50 points, to a minimum of zero |
| `extra_guests` | `{count, family}` | Adds guests and family edges to existing relatives |
| `table_collapse` | `{tableId}` | Makes a table unavailable |

Recovery penalizes moves from the previous plan. Both the returned wedding and returned plan are inputs for a subsequent disruption.

## Studio actions

| Action | Request fields in addition to `action` | Response |
| --- | --- | --- |
| `preview` | `wedding, venue?` | `{wedding}` with updated warmth estimates |
| `inspect` | `wedding, plan, guestId, tableId?, locked?, rules?, venue?` | `{reasons, issues}` for a seat and optional proposed move |
| `save` | `wedding, plan, locked?, rules?, venue?` | `{plan, issues}` on success or `{issues}` for conflicts |
| `publish` | Same as `save` | Also returns the published `baseline` on success |
| `baseline` | `weddingId` | `{baseline}`, with `null` before publishing |
| `start` | `wedding, plan?, locked?, rules?, venue?, event?, compare?, usePublished?` | HTTP 202 with `{jobId}` |
| `status` | `jobId` | `{status, trace, expiresAt, updatedAt, result?, error?}` |

Rules accept `together: [{a, b}]`, `distance: [{a, b, distance}]`, `zones: {guestId: zone}`, `tableZones: {tableId: zone}`, and `wheelchairSlots: {tableId: count}`. Venue markers have `{kind: "heater" | "door", x, y, radius, enabled}`. An explicit `heater_dies` event applies its fixed drop for that run.

Poll a job until `done` or `failed`. An ordinary solve returns the updated wedding, plan, locks, and solver diagnostics, plus a current-plan diff or published-plan diff when available. With `compare: true`, the job returns plans and metrics for the balanced, family, comfort, and stability profiles. Use `save` to commit a selected alternative. Job records expire after one day.

The API accepts up to 600 guests, 80 tables, 5,000 relationship edges, and a 240 KB JSON request. Errors are `{error}` and include HTTP 429 when the planner is busy. The synchronous routes are subject to API Gateway's request deadline. Use a Studio job and poll for longer operations.

## Local use

```powershell
python -m pip install -r backend/solver_lambda/requirements.txt
python -m backend.planner.dev_server --port 3001
```

The loopback server uses in-memory planner storage for the session. From a separate shell, run `python tools/smoke_planner.py http://127.0.0.1:3001` for a demo solve, table collapse, and version-history check. Use `python -m backend.planner.cli contract/examples/wedding.json` to solve a file directly, or `python -m backend.planner.data.generate_demo` to regenerate the bundled dataset.

The Sydney SAM template adds these routes to the current API Gateway. The planner uses the shared OR-Tools Lambda and DynamoDB table. Studio jobs run through the Standard state machine. Temporary DynamoDB records keep full weddings out of Step Functions state. The Express workflow logs step activity to CloudWatch without execution payloads.
