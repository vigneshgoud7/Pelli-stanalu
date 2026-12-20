# MASTER_CONTEXT.md — Index + Right Now

Entry point for the project. **Each fact lives in exactly one file** — this file only
indexes and holds the live handoff block. If info here conflicts with a linked file,
the linked file wins; fix this file.

Canonical status labels: **CONFIRMED / PROPOSED / IN PROGRESS / BLOCKED / UNVERIFIED /
REJECTED / Unknown / TBD**. (Task statuses like READY/BACKLOG live only in the build plan.)

---

## RIGHT NOW (update every session)

- **As of:** build day 2 (feature freeze day 3, 22:00 IST; deadline day 4, midnight IST)
- **Repo:** one repo only, `github.com/shashwatsrv/shaadi-seating-solver` (public, MIT).
  The old `-team` planning repo's history was merged into `main` with the SAM branch.
  Everyone works on `main`; run `pre-commit install` once per clone (gitleaks).
- **API is live** (Shivang redeployed from `main` with `sam deploy`). Live check
  passed: `python tools/smoke_api.py <ApiUrl>` (22 checks: create, save sample, bad
  save 400, 404, solve, poll, contract-shaped plan, publish, hard rules, late-family re-plan, CORS PUT). The `ApiUrl` is
  in the stack outputs and the group chat, not in this public repo.
- **Frontend is live on Amplify Hosting** (Sydney, branch `staging`, manual
  zip upload). Page, assets and CORS checked. Site: https://staging.d1em80jptfmq7z.amplifyapp.com (in the README). How to redeploy: `CONTEXT.md`.
- **Real solver is live** (task 6): "Seat everyone" on the live site
  seats all 120 sample families at 42 tables. Day-1 goal was met.
- **Re-planning works live** (R-15 fixed in `032f2df`): a late family of 6 moved 3 to 6
  guests in 8 of 8 runs, all proven optimal (docs/experiments.md EXP-6).
- **Done in code (all tests green: `python -m pytest backend -q`, 48 tests):**
  - Solver (tasks 4, 11): `backend/seating/`.
  - Task 1: README, LICENSE, gitleaks hook.
  - Tasks 2 + 7 (**deployed**): `infra/template.yaml` + `backend/api/`. All six
    routes incl. `POST /events` and `PUT /events/{id}`; input checks with a 400 that
    lists every bad row; 128-bit event IDs; max 3 solves at once (429); solve route
    throttled to 1/s (burst 3); failed or stuck runs report `failed`; plans follow the
    contract shape. API tests in `backend/api_tests/` (moto, no AWS needed).
  - Task 6 (**deployed**): `backend/solver_lambda/` runs the real solver as a container
    Lambda. `tools/smoke_api.py` passes on the live API (docs/experiments.md EXP-4, EXP-5).
  - Task 5: `sample-data/floor.json` (42 tables of 10, warmth mix 16/9/17) + guest list
    `test-data/large-120f.csv`. Seats all 405 guests on a laptop (docs/experiments.md EXP-3).
  - Task 8 (**deployed**): `frontend/` guests screen. Builds and lints clean.
  - Task 21 (**done & verified live**, Shivang): `tools/demo.py` zero-dependency
    (stdlib-only) e2e script. Live run passed all 5 steps: created 128-bit event, uploaded
    120 families (405 guests), initial solve finished in 14.0s (`best_found`, 0 unseated),
    published baseline, re-planned late family of 6 (`Kapoor Late`) in 6.2s (`optimal`).
    **Correction:** that run printed "0 of 411 guests moved", but `demo.py` always printed 0
    (it read `moves` instead of `moved`); fixed in `fae5a30`. The real count for that run is
    unknown: re-run `python tools/demo.py <ApiUrl>` for the live number. Locally the same late
    family moves 5 to 7 guests, and no table has room for 6 (docs/experiments.md EXP-7).
- **Re-plan fix live** (`674476a`, solver redeployed by Shashwat): re-plans start from a greedy plan that seats the changes (`backend/seating/repair.py`, EXP-8). Live: 11 of 11 re-plans `optimal` in 3 to 7 s, 4 to 9 guests moved (before: 4 of 10 hit the 10 s cap and moved 11 to 18). Website check: "7 of 411 guests move", `Optimal re-plan`.
- **Frontend redeployed** (Shashwat; Amplify app `shaadi-seating-solver`, branch `staging`, job 2, built from `e86671b`): tasks 9, 10, 12, 13, 14, 15 are live. Full demo story checked on the live site in a browser: sample wedding seated 405 of 405 in 14.9 s, Publish, then late family of 6 with 1 elder re-planned `optimal` in 8.1 s, "5 of 405 guests move" (2 families), no console errors. Two live `tools/demo.py` runs: 9 of 411 moved (`best_found`) and 8 of 411 (`optimal`). For the video say "5 to 9 of about 400", or the number on screen.
- **Frontend UI redesign + tasks 9, 10, 12, 13, 14, 15** (Harsh; **deployed**, see above):
  all three screens restyled in the Haldi/Marigold/Mehndi design (`Rozha One` + `Mukta`, plain CSS,
  no UI library) with a Toran garland header and mobile-responsive layout:
  - Step 1 (`GuestsScreen`): sample wedding + CSV upload/drag-drop, guest filter, row errors, pinned badges.
  - Step 2 (`FloorPlanScreen`, Layout A — start from a table): marigold flower hall map (`lib/marigold.ts`,
    one petal per seat, warmth by colour + centre icon matching `warmth.py` 16/9/17), architectural doors &
    heaters, inline family search, Mehndi-bordered `TablePanel` with elder/wheelchair seat icons,
    `Pin / Unpin family` (`pinned_table`), rule-accurate "Why here?" / "Why not [Table]?" (`lib/explain.ts`),
    live `Publish plan` button, and clickable Unseated & Compromises card (tasks 9, 10, 14, 15).
  - Step 3 (`LateChangeScreen`): add/cancel/resize family forms, `move_weight` slider (0–500, default 100),
    hero `N of M guests move` metric, clickable old → new diff list with rani-pink moved-table highlights,
    and `Keep the old plan` / `Publish new plan` controls (tasks 12, 13, 15).
  - `npm run lint` (`oxlint`: 0 warnings/errors), `npm run build` (`tsc -b && vite build`), and React SSR
    verification on `sample-wedding.csv` + `sample-floor.json` all pass; checked on the live site (see above).
- **Open gaps:**
  - DONE: frontend `types.ts` + `api.ts` follow the API; `frontend/public/sample-floor.json`
    added. Wired to "Seat everyone →" (`d8104d2`).
  - DONE (deployed, checked live): tasks 9, 10, 12, 13, 14, 15 frontend — see above.
  - Small UX fix: the late-change hero says "5 of 405 guests move" (baseline count) while the header says "411 of 411 seated"; consider "5 of 411".
  - DONE: task 21 (`tools/demo.py`) — verified live; move count fixed in `fae5a30`, re-run live once.
  - Task 3 is Harsh's (claimed `66b76c9`): DONE, works on the
    live site. Branch `harsh/seat-button` is a separate scaffold: do not merge, delete.
  - `main` history was squashed/cleaned (`84e4dd6 Initial commit` + later commits).
- **Current deployer:** Shashwat. Budget alert is set (Q-4 closed).
- **Deploy blocker fixed:** Shashwat's `sam deploy` failed with "S3 error:
  Access Denied" because of a stale login, not permissions. If it comes back:
  `aws logout`, then `aws login`. Task 6 was deployed from that login (R-14 closed).
- **To deploy the backend (changed by task 6):** with Docker Desktop running, `git pull`,
  `cd infra`, `sam build --use-container`, then `sam deploy`. A `sam deploy` without the
  build no longer works.
- **Old clones:** local clones made before the history squash refuse `git pull` ("unrelated histories"). Clone afresh; do not merge.
- **Custom drag-and-drop floor plan editor + DynamoDB solve cache** (Harsh + Antigravity, **done in code, pending backend `sam deploy`, `tools/warm_cache.py`, and Amplify frontend redeploy**):
  - Backend: deterministic SHA-256 solve cache in DynamoDB (`backend/api/cache.py`, `backend/api/app.py`, `backend/solver_lambda/handler.py`, `Dockerfile`) preserving the 7-key `plan` contract and full Publish/Late-change support, `use_cache: false` bypass, `tools/warm_cache.py`, `tools/demo.py --fresh`. All 58 backend tests green (`python -m pytest backend -q`).
  - Frontend: interactive drag-and-drop hall editor (`FloorPlanEditor.tsx`, `lib/floorEditor.ts`) on Guests and Seating Plan (drag/swap tables, drag heaters/doors with live warmth colours, edit seats/wheelchairs, resize grid, presets, tap-to-move), 1-click test dataset picker (`public/test-data/*.csv`, `lib/datasets.ts`), and `Cached` pill + "Re-solve live on AWS" button. `oxlint`, `tsc -b && vite build`, and SSR verification pass.
- **Next action:** redeploy backend (`cd infra`, `sam build --use-container`, `sam deploy`), run `python tools/warm_cache.py <ApiUrl>`, and redeploy frontend on Amplify; rough backup video (task 16); README/writeup review (task 18).
  Redeploying the frontend: build with `VITE_API_URL`, zip `dist/` contents, then `aws amplify create-deployment` →
  `curl.exe -T site.zip "<zipUploadUrl>"` → `aws amplify start-deployment` (app `shaadi-seating-solver`, branch `staging`; get the app ID with `aws amplify list-apps`).
- **Blockers:** spec gaps (Q-11). Account verification did not block Amplify (R-13).

---

## INDEX — where each fact lives

| Topic | Canonical file |
|---|---|
| What we're building, scope (Must/Should/Stretch), architecture, data contract, solver spec, design decisions table, demo video script, build schedule, agent rules | `AGENTS.md` |
| Settled build details (stack, DynamoDB layout, distance rule, splits, limits, throttle), ordered claimable tasks, solver test list, screen sketches | `docs/build-plan.md` |
| Team status, prep checklist, chronological log (with AI-tools column) | `CONTEXT.md` |
| Product/architecture/implementation decisions + reasoning | `docs/decisions.md` |
| Measured results, experiments, reproducibility notes | `docs/experiments.md` |
| Risks, blockers, spec-gap risks | `docs/risks.md` |
| Submission requirements, judging→evidence map, demo outline, checklist | `docs/submission.md` |
| 6-role agent pipeline + orchestrator protocol | `agents/ORCHESTRATOR.md` + `agents/*.md` |
| Build-step + solver flowcharts | `docs/flowcharts.png` |
| Test CSVs (10–120 families + edge cases) | `test-data/`, generator `tools/gen_test_csvs.py` |

---

## OPEN QUESTIONS

| ID | Question | Why it matters | Responsible | Status |
|---|---|---|---|---|
| Q-5 | Real wedding-seating rules from a practitioner? | Solver weights realism | UNASSIGNED | OPEN |
| Q-7 | Bedrock access on Free-plan account? | Stretch feature only | UNASSIGNED | OPEN |
| Q-11 | Spec gaps in `docs/build-plan.md` ("Spec gaps" section: pins, family id, baseline_run, stuck runs, CORS, event ID) — agreed? | Contract stability | Team at next sync | OPEN |

Closed: Q-1 (no roles), Q-2 (AWS access), Q-4 (budget alert set), Q-3 (React comfort — informational only), Q-6 (DynamoDB —
build-plan), Q-8 (adjacency — build-plan), Q-9 (Vite — build-plan).

---

## CHANGELOG

| Version | Summary |
|---|---|
| 1.0 | Initial MASTER_CONTEXT.md (18 sections) seeded from AGENTS.md + CONTEXT.md |
| 1.1 | Reconciled with `docs/build-plan.md` (no-roles, settled details) |
| 2.0 | Restructured to index + Right-now block; detail moved to `docs/decisions.md`, `docs/experiments.md`, `docs/risks.md`, `docs/submission.md`; dev log consolidated into CONTEXT.md; spec gaps + demo.py + gitleaks added to build plan |
| 2.1 | Task 9 floor plan screen added (undeployed); next action updated to frontend redeploy + task 12 |
| 2.2 | Frontend marigold UI redesign (Layout A) + tasks 10, 12, 13, 14, 15 built in code (undeployed); next action updated to Amplify redeploy + live e2e test |
| 2.3 | Task 21 (`tools/demo.py`) added and verified live (120 families / 405 guests solved in 14.0s, late family of 6 re-planned in 6.2s with 0 moves); next action updated to Amplify redeploy + task 16 backup video + task 18 writeup |
| 2.4 | Corrected task 21: the "0 moves" was a `demo.py` counting bug (fixed `fae5a30`); demo scenario chosen in EXP-7 (late family of 6 with 1 elder moves 5 to 7 guests locally) |
| 2.5 | Frontend redeployed (tasks 9–15 live); full demo story checked live (5 of 405 moved, optimal); live demo.py 9 and 8 of 411; next action now task 16 backup video |
| 2.6 | Re-plan fix (`repair.py`, EXP-8) deployed: live re-plans 11 of 11 optimal, 4 to 9 moved; note on pre-squash clones |
| 2.7 | Custom drag-and-drop floor plan editor, 1-click test dataset picker, and DynamoDB solve cache (`cache.py`, `warm_cache.py`, 58 backend tests green) added in code; pending AWS/Amplify redeploy and cache warm |
