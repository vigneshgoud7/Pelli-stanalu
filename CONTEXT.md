# Shaadi Seating Solver: project context

**For the team and coding agents:** shared status and log for the team repo. Read it with AGENTS.md. After every few small changes, update "Current status" and add to the "Log". Public repo: no keys, no real guest data. Do not add a co-author line to commits without asking.

## Current status (Sat 19 Dec 2026, ~00:50 IST, build day 3)
- **Guest Studio browser integration (19 Dec, Codex, local).** The site now includes the Drama Graph, Peace Score, Winter Comfort heatmap, venue and rules editor, Chaos Lab, drafts, solver comparisons, manual seat review, history, and QR Seat Finder. Family Seating can open a copy of the current winter wedding in Studio and keep its own workflow in the same browser tab. Chromium verified both solvers through the site, all four disruption scenarios, and the phone navigation. The new build has not been deployed.
- **Guest planner import (19 Dec, Codex, local).** The archive's individual seating, disruption recovery, plan history, and Studio operations are implemented as additive API routes. They share the Sydney SAM stack, solver container, and DynamoDB table. The family planner retains its existing routes. A local HTTP smoke test seated all 400 guests before and after a table collapse and retrieved both plan versions. AWS deployment was outside this change.
- **New Sydney staging deployment verified (Codex).** The `shaadi-seating-solver` SAM stack and Amplify staging app were deployed in the newly connected Sydney project. Live URL https://staging.d2vt4gzv3fa3li.amplifyapp.com . Chromium verified the exact new frontend build, sample seating (405/405), publishing, a late arrival of six (411/411, six existing guests moved across two families, optimal), cancellation, refresh, baseline restore, resizing, and phone-width CSV import and shortage reporting. The production frontend build and lint passed.
- Idea chosen: Shaadi Seating Solver. Deadline Sun 20 Dec midnight IST.
- Team: Shivang Suman (leader), Akshat Rai, Shashwat Saurav, plus Harsh (joined 17 Dec; Shashwat is checking his AWS project invite). All are GitHub collaborators.
- One repo: `shaadi-seating-solver` (public, MIT). Run `pre-commit install` once per clone (gitleaks secret scan).
- **API is live** (Shivang redeployed from `main`, 17 Dec ~20:30); `python tools/smoke_api.py <ApiUrl>` passes all 22 checks. The `ApiUrl` is in the group chat, not in this public repo. Shashwat's `sam deploy` blocker (S3 Access Denied) was a stale login, fixed 17 Dec 21:18 with `aws logout` then `aws login`. Task 6 was deployed from that login.
- **Frontend is live on Amplify Hosting** (17 Dec 21:03, Sydney, app `shaadi-seating-solver`, branch `staging`, manual zip upload, no Git link). The guests screen loads and the API accepts calls from the site (CORS). **Day-1 goal met** (21:06): with the sample wedding loaded, "Seat everyone" on the live site showed the stub plan in about 5 s. Site: https://staging.d1em80jptfmq7z.amplifyapp.com (in the README since 18 Dec, team decision: judges need it; the API is throttled and capped at 3 solves).
- Redeploying the frontend: build with `VITE_API_URL` set, then zip the contents of `dist` with forward-slash paths. PowerShell 5.1 `Compress-Archive` writes `assets\...` with backslashes, which may break the JS and CSS on Amplify. Do not commit `site.zip`.
- **Real solver is live** (task 6, 17 Dec 21:37) as a container Lambda (`backend/solver_lambda/`): the live site seats all 120 sample families at 42 tables. Deploying now needs Docker and `sam build --use-container` first (see MASTER_CONTEXT.md).
- **Re-planning works live** (R-15 fixed): a late family of 6 moved 3 to 6 guests in 8 of 8 live runs, all proven optimal (EXP-6). The first solve after a deploy takes about 20 s longer, so warm it up before recording.
- Backend (deployed): SAM template (`infra/`) and api Lambda (`backend/api/`) with all six routes, input checks, 128-bit event IDs, solve cap (429). 58 backend tests green (`python -m pytest backend -q`).
- Frontend (`frontend/`, Vite + React + TS): guests screen works locally (Akshat). `src/types.ts` and `src/lib/api.ts` match the API; `public/sample-floor.json` and `public/sample-wedding.csv` are the sample wedding.
- **Harsh: task 3.** The "Seat everyone →" button is wired on `main` (`d8104d2`) and works on the live site. Do not merge `harsh/seat-button` (separate scaffold, conflicts with `frontend/`); delete it once on `main`. Harsh edits `App.tsx` and a new `src/lib/solve.ts`; Akshat keeps `src/components/`.
- Sample wedding hall: `sample-data/floor.json` (42 tables of 10). Seats all 405 guests on a laptop (docs/experiments.md EXP-3).
- **Frontend redeployed 18 Dec ~17:45 IST** (Shashwat; Amplify app `shaadi-seating-solver`, branch `staging`, job 2, built from `e86671b`): tasks 9, 10, 12, 13, 14, 15 are live. Full demo story checked on the live site in a browser: sample wedding seated 405 of 405 in 14.9 s, Publish, then late family of 6 with 1 elder re-planned `optimal` in 8.1 s, "5 of 405 guests move" (2 families), no console errors. Two live `tools/demo.py` runs: 9 of 411 moved (`best_found`) and 8 of 411 (`optimal`). For the video say "5 to 9 of about 400", or the number on screen.
- **Frontend UI redesign + tasks 9, 10, 12, 13, 14, 15** (18 Dec, Harsh; deployed and checked live 18 Dec ~17:45, see above): all 3 screens restyled in the marigold/haldi/mehndi theme (`Rozha One` + `Mukta`, plain CSS, responsive mobile layout). Step 2 uses Layout A (marigold flower tables where each petal is a seat, warmth by colour + centre icon matching `warmth.py` 16/9/17, architectural doors & heaters, inline family search, Mehndi Table Details card with seat icons, `Pin / Unpin family`, "Why here?" / "Why not [Table]?", `Publish plan`, clickable Unseated & Compromises). Step 3 (`LateChangeScreen`) adds add/cancel/resize family forms, `move_weight` slider, hero `N of M guests move` diff view with rani-pink table highlights, and `Keep the old plan` / `Publish new plan`. `oxlint`, `tsc -b && vite build`, and SSR verification pass; NOT yet checked against the live API.
- **Re-plan fix live** (18 Dec ~20:45, `674476a`, solver redeployed by Shashwat): re-plans start from a greedy plan that seats the changes (`backend/seating/repair.py`, EXP-8). Live: 11 of 11 re-plans `optimal` in 3 to 7 s, 4 to 9 guests moved (before: 4 of 10 hit the 10 s cap and moved 11 to 18). Website check: "7 of 411 guests move", `Optimal re-plan`.
- **Task 21 `demo.py` done** (Shivang). Its first live run printed "0 of 411 guests moved", but the script always printed 0: fixed in `fae5a30`. **Demo scenario chosen** (EXP-7, local): add a family of 6 with 1 elder. No table ever has room for 6 (at most 3 or 4 spare seats at one table), and the re-plan moved 5 guests in 3 of 3 runs, `optimal` in 1 to 3 s. Quote only the live number.
- **20 s launch teaser made** (19 Dec ~00:30, Shashwat + Claude Code with the open-source `/brag` skill, `brag-slim`): the real live site animated (late RSVP hook, 405 of 405 seated, then a family of 6 → "9 of 411 guests move", optimal; AWS outro with the live link), with music generated in code. Not in the repo (Shashwat has the mp4). Use it to open the final video or for social posts; it does not replace the under-3-minute demo with AWS on screen. Its audio has not been listened to yet: check before using.
- **Custom drag-and-drop floor plan editor + DynamoDB solve cache** (18 Dec, Harsh + Antigravity, local — pending backend `sam deploy`, `tools/warm_cache.py`, and Amplify frontend redeploy):
  - Backend: deterministic SHA-256 solve cache in DynamoDB (`backend/api/cache.py`, `backend/api/app.py`, `backend/solver_lambda/handler.py`, `Dockerfile`), preserving the exact 7-key `plan` contract and full Publish/Late-change support, with `use_cache: false` bypass and 4 new API/solver tests. Added `tools/warm_cache.py` (pre-warms all sample & test CSVs in DynamoDB) and `--fresh` flag on `tools/demo.py`.
  - Frontend: interactive drag-and-drop hall editor (`FloorPlanEditor.tsx`, `lib/floorEditor.ts`) accessible before solving on Guests and via "Edit hall layout" on Seating Plan — drag/swap tables, drag heaters/doors along walls or inside hall with live warmth recalculation, adjust seats/wheelchair spots, resize grid, quick presets, plus tap-to-move fallback; 1-click test dataset picker (`lib/datasets.ts`, `public/test-data/*.csv`); cache indicator + "Re-solve live on AWS" button. `oxlint`, `tsc -b && vite build`, SSR verification, and all 58 backend `pytest` tests pass.
- **Refresh no longer loses the plan** (19 Dec, Devin): the browser remembers `{eventId, runId}` in localStorage (`frontend/src/lib/session.ts`) and on load re-fetches families, floor, latest plan and published plan from the existing API (`GET /events/{id}`, `GET .../runs/{run}`; `awaitRun` extracted in `lib/solve.ts`). No backend change. Unsaved edits (CSV re-upload, floor drags, pins after the last solve) are still lost; a "New event" button in the header resets. `publishedFamilies` on restore is the current saved list (server doesn't store the publish-time snapshot). **Deployed to Amplify 19 Dec** (job 8, verified live bundle contains the session code); live refresh check still pending.
- **Screenshot and workflow pass** (19 Dec, Codex). Rozha One and Mukta ship with the frontend. Late changes require a published baseline, support removing individual queued edits, and show the same unseated and compromise lists as Seating plan. The browser tab retains the inputs from publish time so “Keep the old plan” can restore the guest list and hall after a refresh. Verified against the real Python handlers and OR-Tools with local AWS service emulation. Amplify staging still serves the previous build.
- **Wheelchair shortage reasons** (19 Dec, Codex). The solver now checks whether one table has enough free seats and wheelchair spots for the whole family. Cache version v2 picks up the new reasons on the next solve. The full local Chromium run passed, including cancellation, a refresh before restoring the published plan, resize after an injected solve failure, and CSV upload and shortage reporting at phone width. All 59 backend tests passed.
- **Staging build preparation** (19 Dec, Codex). The solver Docker context includes the two API files required by its Dockerfile. The rebuilt image imports the Lambda handler and seats a sample family with OR-Tools. The staging ZIP was built with the existing Sydney API endpoint and validated with `index.html` and bundled assets at the expected archive paths.
- Next: redeploy backend (`sam build --use-container && sam deploy`), run `python tools/warm_cache.py <ApiUrl>`, and redeploy frontend on Amplify; rough backup video (task 16); README/writeup (task 18). Redeploy the frontend with `aws amplify create-deployment` → `curl.exe -T site.zip "<zipUploadUrl>"` → `aws amplify start-deployment` (app `shaadi-seating-solver`, branch `staging`; get the app ID with `aws amplify list-apps`); run from the folder that holds `site.zip`.
- No fixed roles: anyone claims the next free task in docs/build-plan.md.

## Event rules (Winter Hacks)
- Deadline: Sun 20 Dec midnight IST.
- Submit: public repo, YouTube video under 3 min, short writeup (problem, build, where AWS fits, AI tools used).
- Judged on: idea and impact, built on AWS, design and usability, execution, demo video.
- Judges see only the submission. AWS must be visible in the video.
- Repo history must match the event dates, so commit small and often from the 17th.
- Rules: https://www.wemakedevs.org/aws/winter/rules

## The pitch
For the family member stuck doing seating for 400 guests. It seats everyone, keeps elders out of the draught and the two uncles apart, and when plans change late it **moves as few people as possible**.

## Scope
**Must**
- Load guests from CSV, plus a "sample wedding" button
- Floor plan with doors and heaters, tables coloured by warmth
- Solve and show who sits where, with any compromises listed
- Late RSVP, cancellation or head-count change: re-plan, moved families highlighted
- Anyone who cannot be seated shows in an "unseated" list with the reason
- Deployed public URL

**Should**
- "Why is this family here?" and "Why not table 3?"
- Slider: protect comfort vs move fewer people
- Pin a family to a table
- Keep the uncles off adjacent tables too
- Usable on a phone screen

**Stretch** (only once all Must items work)
- Paste a WhatsApp RSVP; Bedrock + Strands Agents fills the form; user confirms
- QR code "find my table" page

**Not building:** logins, event management screens, native mobile app.

## Solver (OR-Tools CP-SAT)
Nothing is trained: this is a constraint solver. It assigns families, not individual guests (about 120 units instead of 400).

**Flow**
1. Read families, floor plan, rules.
2. Split families bigger than a table; rate each table warm, OK or draughty.
3. One yes/no variable per family per table (about 5,000), plus "unseated" per family.
4. Add hard rules, then penalties.
5. If a plan has been published, add the moving penalty and start from a complete plan: the published seats, with the changes seated greedily at the fewest guests moved (`repair.py`, EXP-8).
6. Search for the lowest total penalty, capped at 10 s.
7. Return seats, unseated, compromises, moves. Publishing makes it the new baseline.

**Hard rules**
- Each family at exactly one table, or unseated
- Seats and wheelchair spots within capacity (wheelchair users count in both)
- Keep-apart pairs never share a table
- Pinned families stay put

**Penalties (starting weights)**
- Unseated: 100000 per person
- Elder at a draughty table: 1000 per elder
- Moving a guest away from the published plan: 100 per person
- Splitting a "sit together" pair: 50
- Later tuning: about 100 per elder at an OK table, so elders compete for warm ones

**Warmth (grid cells):** draughty = door within 2 and no heater within 2; warm = heater within 2 and no door within 2; OK = the rest.
**Explanations:** plain code listing the rules a table would break and the penalties it would add. No LLM.
**Honesty in UI:** say "best plan found" unless the solver reports optimal.
**Shortages:** say what is short (seats or wheelchair spots).

## Data contract (agree before splitting work)
CSV, one row per family: `family, size, elders, wheelchairs, sit_with, keep_apart` (names in the last two separated by `;`).

```
floor:  { tables: [{id, row, col, seats, wheelchair_spots}], doors: [{row, col}], heaters: [{row, col}] }
family: { name, size, elders, wheelchairs, sit_with: [name], keep_apart: [name], pinned_table? }
plan:   { id, status: "optimal" | "best_found", published, seats: {name: table_id}, unseated: [name],
          compromises: [{name, reason}], moved: [{name, from, to}] }
```

| Call | Does |
|---|---|
| POST /events | New event with a random ID |
| PUT /events/{id} | Save families and floor plan |
| POST /events/{id}/solve | Start a Step Functions run |
| GET /events/{id}/runs/{run} | Status, and the plan when done |
| POST /events/{id}/publish | Make a plan the baseline |

## Architecture
```
React on Amplify Hosting
  -> API Gateway -> Lambda "api" (save data, start solve, poll status)
       -> Step Functions "solve-plan"
            validate -> solve -> diff + explain -> save
       -> DynamoDB (event, tables, families, plan versions)
```
- Solver Lambda is a container image (OR-Tools is large). Give it high memory for more vCPUs; check the account's limit.
- Solve runs asynchronously: a solve can take 10 s or more, and API Gateway cuts requests off at about 30 s.
- Public URL with no login: throttle the API (especially solve) so strangers cannot burn credits.
- Infrastructure in an AWS SAM template in the repo.

## Feasibility test (pre-build plans, synthetic data, throwaway code, 2 cores)
| Case | First plan | Re-plan for a late family of 6 | Existing guests moved | Moved if re-run from scratch |
|---|---|---|---|---|
| Simple (5 runs) | under 1 s, optimal | under 1 s | 5 to 7 | 255 to 388 |
| Scarce warm tables + 60 "together" pairs (3 runs) | hit 20 s limit | 2 to 7 s | 5 to 11 | 358 to 377 |

- The tight row is a re-run: the first version changed the "together" pairs between solves (it said 1 to 10 moved).
- Score at 10 s was within about 8% of the score at 20 s.
- In all tight runs no table could take the late family without moving someone (largest gap 4 or 5 seats). That is the honest "before" for the demo.
- "From scratch" is a weak comparison: nothing tells that solve to keep anyone in place.
- In one run the fewest possible elders in the draught rose from 1 to 2 with the late family, so compromises must be shown.
- 24 to 29 of the 60 random "together" pairs stayed split; show unmet wishes.
- Quote only numbers from the finished build in the demo.

## Prep, pre-build plans (practice only, nothing reused)
- [x] Register; finish AWS Builder Center student verification (mandatory). Shashwat done in pre-build plans; team of 3: Shivang Suman (leader), Akshat Rai, Shashwat Saurav. Check the other two are verified.
- [x] AWS account: Free plan "project" (new AWS experience), account ...3494, home Region ap-southeast-2 (Sydney), $100 credits, plan ends 14 Jun 2027. CLI signs in with `aws login` (default profile, region saved). Root/IAM-user sign-in does not apply; sign in through the project.
- [x] Budget alert (set 17 Dec by Shashwat)
- [x] Install AWS CLI 2.43.7, SAM CLI 1.175.0; Docker 29.6.1, Node 22, Python 3.13 already present
- [x] Practise: Step Functions calling a container Lambda; delete it afterwards. Done during pre-build plans in ap-southeast-2 (code in local practice/, git-excluded). Both runs OPTIMAL; cold ~9 s, warm ~0.2 s end to end. Account limits: Lambda memory max 3008 MB (2 vCPUs), concurrency 10. Stack, ECR repo, Lambda and state machine deleted; only SAM's managed S3 bucket stack (aws-sam-cli-managed-default) remains, reused by sam deploy. Keep Docker Desktop running for sam build.
- [ ] Talk to someone who has done wedding seating; note their real rules
- [x] Sketch three screens: guests, floor plan, late change (text sketches in docs/build-plan.md)
- [ ] Request Bedrock model access (stretch feature)

## Build schedule
| Day | Goal | Done when |
|---|---|---|
| Thu 17 | Skeleton deployed end to end, then solver with tests | A button on the live site gets a stub plan back |
| Fri 18 | Real solver in Lambda, DynamoDB, floor plan UI | A 400-guest plan shows on screen |
| Sat 19 | Late changes, diff view, explanations. Freeze at 22:00 | Full demo story works on the live site; rough backup video recorded |
| Sun 20 | Fixes, README, writeup, video | Video by 16:00, submitted by 20:00 |

No fixed roles; tasks are claimed one at a time from docs/build-plan.md.

## Demo video (aim for 2:45)
| Time | Show |
|---|---|
| 0:00 | Hook: six more are coming, no table has room, press re-plan, only a few move |
| 0:15 | Who it is for: 400 guests, December, two uncles |
| 0:35 | Load guests; floor plan warmth map |
| 0:55 | Solve; elders warm, wheelchairs placed, uncles apart |
| 1:30 | Late changes in detail: who moved, why, what was compromised |
| 2:20 | AWS: Step Functions run, Lambda, DynamoDB, Amplify |

## Risks
- More soft rules slow the solver: cap solve time, limit "together" pairs.
- Container Lambda trouble: practise before the 17th, deploy it on day 1 or 2.
- Cold start on camera: run one solve just before recording.
- UI eats the time: fixed grid floor plan first, drag and drop later.
- Public repo: fake guest names only, no AWS keys.

## Log
| Date (IST) | Who | Work | Files | AI tools used | Commit |
|---|---|---|---|---|---|
| 19 Dec | Codex | Connected the archived Studio screens to the guest solver, added a winter wedding import and seat QR links, and checked the two workflows in Chromium. | `frontend/`, `contract/CONTRACT.md`, `README.md` | Codex | — |
| 19 Dec | Codex | Integrated the guest-level planner from the supplied ZIP, including the asynchronous Studio, synchronous workflow, synthetic demo, and tests. Kept the existing event contract and frontend. | `backend/planner/`, `backend/api_tests/`, `infra/`, `contract/`, `tools/smoke_planner.py` | Codex | — |
| Pre-build plans | Team | Chose Shaadi Seating Solver over Andaaz Se; wrote plan; ran feasibility test | (throwaway `practice/`) | Unknown | — |
| Pre-build plans | Team | Drew flowcharts; plan review (cancellations, unseated list, baseline, warmth, data contract, throttling, 10s cap) | `docs/flowcharts.png` | Unknown | — |
| Pre-build plans | Team | Wrote AGENTS.md; created repo; invited teammates | `AGENTS.md` | Unknown | — |
| Pre-build plans | Team | Renamed repo to `-team`; decided fresh `shaadi-seating-solver` for code on 17 Dec | — | Unknown | — |
| Pre-build plans | Shashwat | AWS account (Free plan, ap-southeast-2); `aws login`; practice deploy of Step Functions + OR-Tools container Lambda, then deleted; limits recorded | local `practice/` (excluded) | Unknown | — |
| Pre-build plans | Team | CONTEXT.md + flowcharts moved into team repo | `CONTEXT.md`, `docs/flowcharts.png` | Unknown | — |
| Pre-build plans | Devin (agent) | 6-role agent pipeline + ORCHESTRATOR.md; MASTER_CONTEXT.md v1 | `agents/*`, `MASTER_CONTEXT.md`, `CONTEXT.md` | Devin | `cd9dd48`, `4aea509` |
| Pre-build plans, 17 Dec | Shashwat | Dropped role split; build plan with claimable tasks, settled details, screen sketches | `docs/build-plan.md`, `AGENTS.md`, `CONTEXT.md`, `MASTER_CONTEXT.md` | Unknown | `2dd7a20` |
| 17 Dec 00:04 | Akshat | Test CSV generator + 5 datasets | `tools/gen_test_csvs.py`, `test-data/*.csv` | Devin | `dc3e1e9` |
| 17 Dec | Devin (agent) | MASTER_CONTEXT.md v2.0: index + Right-now block; detail moved to `docs/decisions.md`, `docs/experiments.md`, `docs/risks.md`, `docs/submission.md`; spec gaps + demo.py + gitleaks + budget alert added to build-plan | `MASTER_CONTEXT.md`, `docs/*.md`, `CONTEXT.md` | Devin | `4e8be5b` (via Akshat) |
| 17 Dec | Devin (agent) | Solver core: `backend/seating/` pure-CP-SAT package (warmth, split, cost matrix, solve) + 15 pytest tests all green; 120-family smoke: all seated, best_found at 10s cap | `backend/seating/*`, `backend/seating/tests/*`, `.gitignore`, `docs/decisions.md` (D-20..22) | Devin | this commit |
| 17 Dec | Shashwat + Devin (agent) | Merged `feat/sam-skeleton-stub` (SAM template, api Lambda stub, Step Functions stub) into main | `infra/`, `backend/api/` | Devin | `97793b9` |
| 17 Dec | Devin (agent) | Frontend scaffold + guests screen: Vite React TS, CSV parse/validate, sample wedding button, family table; api.ts contract stub (unused); steps 2–3 placeholders | `frontend/*`, `CONTEXT.md` | Devin | `634f12a`, `8c5d037` |
| 17 Dec | Shashwat + Claude Code (agent) | README, MIT licence, gitleaks pre-commit hook; repo renamed to `shaadi-seating-solver` | `README.md`, `LICENSE`, `.pre-commit-config.yaml`, `.gitignore` | Claude Code | `cef5a4d`, `e9a4f80`, `8956992` |
| 17 Dec 18:41–19:34 | Harsh | Claimed task 3 (button that solves and shows the stub; Amplify deploy). First attempt on branch `harsh/seat-button` is a separate scaffold, not to be merged; moving the work to `frontend/` on `main` | `docs/build-plan.md` | Unknown | `66b76c9` |
| 17 Dec | Shashwat + Claude Code (agent) | API: `POST /events`, `PUT /events/{id}`, input checks, 128-bit IDs, solve cap, failed-run handling, contract-shaped stub; template routes, CORS PUT, solve throttle; 23 API tests (moto) | `backend/api/*`, `backend/api_tests/*`, `infra/template.yaml`, `docs/build-plan.md` | Claude Code | `13c70bc`..`0f6de4a` |
| 17 Dec | Shashwat + Claude Code (agent) | Sample wedding hall (task 5) + local solve script; EXP-3 recorded | `sample-data/*`, `tools/make_sample_floor.py`, `tools/solve_sample.py`, `docs/experiments.md` | Claude Code | `dc5839a`, `5074d99` |
| 17 Dec | Shashwat + Claude Code (agent) | Frontend types and API client matched to the API; sample floor plan served by the frontend | `frontend/src/types.ts`, `frontend/src/lib/api.ts`, `frontend/public/sample-floor.json` | Claude Code | `4a6073c`, `799dfca` |
| 17 Dec | Harsh + Claude Code (agent) | Task 3 wiring: "Seat everyone" saves guests + sample floor, starts a solve, polls every 1.5 s, shows the plan grouped by table on step 2; shows 400 details, 429 busy, failed runs, unreachable server and a plan in the wrong shape. Works against `backend/api/app.py` run locally on moto; against the deployed API it stops at `POST /events` (old stack, see status) | `frontend/src/lib/solve.ts`, `frontend/src/components/PlanScreen.tsx`, `frontend/src/App.tsx`, `frontend/src/index.css` | Claude Code | not committed |
| 17 Dec ~20:30 | Shivang (deploy) + Shashwat + Claude Code (agent) | Redeployed the backend from `main` (old skeleton stack deleted); live smoke test passed (12 checks); `sam deploy` blocker on Shashwat's login recorded | `tools/smoke_api.py`, `MASTER_CONTEXT.md`, `CONTEXT.md` | Claude Code | this commit |
| 17 Dec 21:03 | Shashwat + Claude Code (agent) | Deployed the frontend to Amplify Hosting (Sydney, `staging`, manual zip upload), built against the live API; account verification did not block it. Page, assets and CORS preflight checked; "Seat everyone" not clicked on the live site yet | `CONTEXT.md` | Claude Code | this commit |
| 17 Dec 21:06 | Shashwat + Claude Code (agent) | **Day-1 goal met:** on the live site, loaded the sample wedding (405 guests, 120 families) and clicked "Seat everyone"; event, save, solve and poll all succeeded, the Step Functions run took 0.7 s, and step 2 showed the stub plan (4 families at T1 and T2) | `CONTEXT.md`, `MASTER_CONTEXT.md` | Claude Code | this commit |
| 17 Dec 21:18 | Shashwat + Claude Code (agent) | Fixed the `sam deploy` blocker: every failed call used a login from pre-build plans, and after `aws logout` and `aws login` CloudFormation reads the template from S3 again (checked with `validate-template`; no full deploy run). Build plan tasks 2, 3, 7 and 8 marked done | `CONTEXT.md`, `MASTER_CONTEXT.md`, `docs/risks.md`, `docs/build-plan.md` | Claude Code | `1ef7473`, this commit |
| 17 Dec 21:35 | Shashwat + Claude Code (agent) | Task 6: solver as a container Lambda (reads the event and published plan, solves, saves the run), Step Functions retry and nested time limits, stub removed, 5 new tests; smoke test now checks the hard rules and a late-family re-plan. Image built and tested locally, not deployed | `backend/solver_lambda/`, `backend/api_tests/`, `infra/`, `tools/smoke_api.py`, `docs/` | Claude Code | this commit |
| 17 Dec 21:37 | Shashwat + Claude Code (agent) | Deployed task 6 (real solver) to the live stack; smoke test passed (22 checks) and the live site shows a real 120-family plan. Found that re-plans on Lambda often stall (R-15), measured in EXP-5. R-14 closed | `docs/`, `CONTEXT.md`, `MASTER_CONTEXT.md` | Claude Code | this commit |
| 17 Dec 21:51 | Shashwat + Claude Code (agent) | Fixed R-15: solver uses 8 search threads instead of one per CPU; redeployed. Same re-plan on Lambda went from 4 of 6 runs moving 40 guests to 6 of 6 moving 3; two more fresh events moved 6 each (EXP-6) | `backend/seating/`, `AGENTS.md`, `docs/`, `CONTEXT.md`, `MASTER_CONTEXT.md` | Claude Code | `032f2df`, this commit |
| 17 Dec late | Devin (agent) | Task 9: floor plan screen — `lib/warmth.ts` ports the solver's warmth rules, `lib/parts.ts` maps `Name (i/n)` split parts to sizes for guest counts, `FloorPlanGrid` + `TablePanel` + `FloorPlanScreen` replace `PlanScreen`; grid colours verified identical to `warmth.py` on the sample floor (16 warm / 9 OK / 17 draughty), SSR smoke test passed. Not yet checked against the live API | `frontend/src/lib/warmth.ts`, `frontend/src/lib/parts.ts`, `frontend/src/components/FloorPlan*.tsx`, `TablePanel.tsx`, `frontend/src/App.tsx`, `frontend/src/index.css`, `docs/build-plan.md`, `CONTEXT.md` | Devin | this commit |
| 18 Dec | Harsh + Antigravity (agent) | Frontend UI redesign (Layout A from Claude Design) + tasks 10, 12, 13, 14, 15: Toran marigold header with live `Publish plan`, Haldi/Marigold/Mehndi plain-CSS theme (`Rozha One` + `Mukta`), marigold-petal hall map, family search, `Pin / Unpin`, rule-based "Why here?" / "Why not?", clickable Unseated & Compromises, and Late Change screen (add/cancel/resize, `move_weight` slider, hero `N of M guests move` diff, Keep old / Publish new). Lint, build, and SSR smoke check green; pending Amplify redeploy & live check | `frontend/index.html`, `frontend/public/favicon.svg`, `frontend/src/**`, `MASTER_CONTEXT.md`, `CONTEXT.md`, `docs/build-plan.md` | Claude Design, Antigravity | this commit |
| 18 Dec 16:45 | Shashwat + Claude Code (agent) | Fixed `demo.py` move count (read `moved`, not `moves`; sizes from the family list incl. split parts); checked it end to end against the api and solver code on moto (3 families / 7 of 411 moved). EXP-7: 9 late changes against 3 published sample plans; pick "add 6, 1 elder" for the video (5 moved every time). Corrected the task 21 result in MASTER_CONTEXT.md | `tools/demo.py`, `docs/experiments.md`, `MASTER_CONTEXT.md`, `CONTEXT.md`, `docs/build-plan.md` | Claude Code | `fae5a30`, this commit |
| 18 Dec 17:45 | Shashwat + Claude Code (agent) | Redeployed the frontend (built from `e86671b` with the live `ApiUrl`; Amplify `staging` job 2 SUCCEED). Live browser check of the full story: 405/405 seated, publish, late family of 6 (1 elder) → "5 of 405 guests move", `optimal`, 8.1 s. Live `demo.py`: 9 and 8 of 411 moved. Tasks 9, 10, 12–15 marked deployed | `CONTEXT.md`, `MASTER_CONTEXT.md`, `docs/build-plan.md` | Claude Code | this commit |
| 18 Dec 20:45 | Shashwat + Claude Code (agent) | Found why some live re-plans moved 11 to 24 guests (search cut short, late family unseated in the hint); added `repair.py` greedy starting plan + full hint, 6 tests; deployed the solver from a fresh clone (old local clones predate the 17 Dec squash and cannot pull). Live: 11 of 11 optimal, 4 to 9 moved (EXP-8) | `backend/seating/`, `docs/experiments.md`, `AGENTS.md`, `CONTEXT.md`, `MASTER_CONTEXT.md` | Claude Code | `674476a`, this commit |
| 18 Dec 21:30 | Shashwat + Claude Code (agent) | Task 18 drafted: README brought up to the live build (status + live numbers, accurate AWS flow, throttling, re-plan starting plan, features, demo.py) and `docs/writeup.md` (problem, build, AWS, AI tools from this log; 8 "Unknown" entries flagged) | `README.md`, `docs/writeup.md`, `docs/build-plan.md` | Claude Code | this commit |
| 18 Dec 22:15 | Shashwat + Claude Code (agent) | Task 17 bug sweep on the live site (scripted browser): chained add → publish → cancel (0 moved) → keep old → resize (two-step chain), pins honoured on re-plan, bad CSV rows listed, 500 guests/420 seats shows 8 unseated with reasons, iPhone layout. No faults, no console errors. Gaps: on a phone the hall map scrolls sideways with no hint; a page refresh loses all state. AGENTS.md architecture corrected to the deployed flow | `AGENTS.md`, `docs/build-plan.md`, `CONTEXT.md` | Claude Code | this commit |
| 18 Dec 23:35 | Shashwat + Claude Code (agent) | Live site link added to the README (judges need it; risk accepted: throttling, 3-solve cap, budget alert). Also live since 23:20: header tagline "हर मेहमान, सही स्थान", phone swipe hint for the hall map | `README.md`, `CONTEXT.md`, `MASTER_CONTEXT.md` | Claude Code | this commit |
| 19 Dec 00:30 | Shashwat + Claude Code (agent) | 21 s launch teaser for the video intro / social posts, made with the open-source `/brag` agent skill (`brag-slim`): live site driven by Playwright (405/405 seated; Kapoor family of 6 with 1 elder → 9 of 411 moved, `optimal`), real app markup and CSS animated, soundtrack generated in code. Checked: no table had room for 6 (max 2 free seats), no elder in the draught. Video kept out of the repo | `CONTEXT.md` | Claude Code, /brag skill | this commit |
| 18 Dec | Shashwat + Claude Code (agent) | Removed every date and clock-time stamp from the docs except CONTEXT.md and AGENTS.md (the schedule now reads day 1 to day 4; the decisions and changelog tables lost their Date column). Added task 22: take CONTEXT.md and AGENTS.md out of the repo before submitting, after moving the AI-tools list and data contract into the README/writeup | `MASTER_CONTEXT.md`, `agents/`, `docs/build-plan.md`, `docs/decisions.md`, `docs/experiments.md`, `docs/risks.md`, `docs/submission.md` | Claude Code | this commit |
| 18 Dec | Shashwat + Claude Code (agent) | Task 22 widened: also remove `MASTER_CONTEXT.md` and `agents/` before submitting (agent role files unused since roles were dropped, D-17); fix the writeup's Devin line and D-15/D-16 | `docs/build-plan.md` | Claude Code | this commit |
| 18 Dec | Shashwat + Claude Code (agent) | Pre-build work in `docs/` reworded as planning (EXP-1 feasibility test, EXP-2 trial deploy, R-4); D-14 no longer mentions the private planning repo | `docs/decisions.md`, `docs/experiments.md`, `docs/risks.md`, `docs/build-plan.md` | Claude Code | this commit |
| 18 Dec | Shashwat + Claude Code (agent) | EXP-1 setup trimmed to "synthetic data, 2 cores"; this session's 4 doc commits fast-forwarded onto `main` | `docs/experiments.md` | Claude Code | `2b388c9` |
| 18 Dec | Harsh + Antigravity (agent) | Custom drag-and-drop floor plan editor (live warmth, drag/swap tables, doors, heaters, seats/wheelchairs, resize, presets, tap-to-move) + 1-click test dataset picker + real DynamoDB solve cache (`cache.py`, `app.py`, `solver_lambda`, `tools/warm_cache.py`, `demo.py --fresh`, 4 backend tests). All 58 backend `pytest` tests, `oxlint`, `tsc -b && vite build`, and SSR checks pass; pending AWS/Amplify redeploy and cache warm | `backend/api/*`, `backend/solver_lambda/*`, `backend/api_tests/*`, `tools/warm_cache.py`, `tools/demo.py`, `frontend/public/test-data/*`, `frontend/src/**`, `CONTEXT.md` | Antigravity | this commit |
| 19 Dec | Devin (agent) | Refresh persistence: localStorage session (`lib/session.ts`), restore on mount via `getEvent`/`awaitRun`/`getRun`, "New event" reset in Header; `awaitRun` extracted from `seatEveryone`. Build + lint green; pending Amplify redeploy | `frontend/src/lib/session.ts`, `frontend/src/lib/solve.ts`, `frontend/src/App.tsx`, `frontend/src/components/Header.tsx`, `CONTEXT.md` | Devin | this commit |
| 19 Dec | Codex | Compared the five reference views in Chromium and bundled the reference fonts. Verified the winter wedding from sample import through publish and the arrival of six guests with the real solver. The browser plan and move totals agreed with the solver output. All 58 backend tests and the frontend build and lint passed. | `frontend/`, `CONTEXT.md` | Codex | this commit |
| 19 Dec | Codex | Fixed the reason when wheelchair spots are spread across tables and bumped the solve cache version. Repeated the full desktop and phone workflow with real OR-Tools and local AWS service emulation. All 59 backend tests passed. | `backend/api/cache.py`, `backend/seating/`, `CONTEXT.md` | Codex | this commit |
| 19 Dec | Codex | Fixed the solver Docker context and verified the rebuilt image by importing the Lambda handler and solving a seating fixture. Prepared the Amplify staging ZIP against the existing Sydney API. | `backend/.dockerignore`, `CONTEXT.md` | Codex | this commit |
| 19 Dec | Codex | Deployed the SAM backend and Amplify staging build to the newly connected Sydney project. Live Chromium tests passed for seating, publishing, late arrival, cancellation, refresh, resizing and phone-width CSV import. The late arrival moved six guests across two families. | `CONTEXT.md` | Codex | this commit |
