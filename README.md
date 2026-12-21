# Shaadi Seating Solver

**Seat 400 wedding guests in seconds, and when plans change late, move as few people as possible.**

Built for **AWS Winter Hacks** (WeMakeDevs) on AWS Lambda, Step Functions, DynamoDB, API Gateway and Amplify.

> **Live demo:** [staging.d1em80jptfmq7z.amplifyapp.com](https://staging.d1em80jptfmq7z.amplifyapp.com) (try "Use a sample wedding", then "Seat everyone") · **Video:** _link added at submission_
>
> On the live site, the sample wedding (405 guests, 120 families, 42 tables) is fully seated in 12 to 15 s.
> When a family of 6 confirms late and no table has room, the re-plan moves **4 to 9 guests**, found optimal in
> 3 to 7 s (11 of 11 live runs, [EXP-8](docs/experiments.md)).

## The problem
Someone in the family always ends up seating the whole wedding: 400 guests, a hall in December with draughty doors, elders who must sit near the heaters, wheelchair users, and two uncles who must never share a table. They finish the chart, and then six more guests confirm the day before. Redoing it by hand means moving half the hall.

## What it does
- **Seats everyone.** It loads guests from a CSV (or a sample wedding) and assigns each family to a table.
- **Respects the hard rules.** It never goes over a table's seats or wheelchair spots, never puts feuding families together, and keeps pinned families where they were pinned.
- **Keeps elders warm.** Tables are rated warm, OK or draughty from where the doors and heaters are, and elders are steered away from the draught.
- **Re-plans with minimal disruption.** After a late RSVP, a cancellation or a head-count change, it re-solves starting from the published plan and charges a penalty for every guest moved. Only a few families change tables, and they are highlighted.
- **Explains itself.** Click a table for "Why is this family here?" and "Why not table 3?", answered from the same rules the solver uses.
- **Lets the planner steer.** Pin a family to a table, search for a family, and use a slider to trade comfort against moving fewer people. Works on a phone screen.
- **Is honest about trade-offs.** Compromises (an elder at a draughty table, a "sit together" wish not met) are always listed. Anyone who cannot be seated appears in an "unseated" list with the reason, such as "not enough seats left" or "not enough wheelchair-accessible seats left". The UI says "best plan found" unless the solver proved the plan optimal.

### Planning tools

**Run the demo** loads the sample wedding, publishes its baseline and adds a late family. The result shows how many previously seated guests moved or stayed. A separate fresh solve supplies the comparison when available and uses additional solver capacity. The Wedding Peace Score deducts points for unseated guests, moves and compromises. Its explanation is available on the seating plan page.

After seating and publishing a plan, use **Compare RSVP CSV** to review additions, cancellations and changes from an updated guest list. **What-if simulator** previews an unexpected family, cancellation, size change, heater failure or unavailable table. Both show moved families and affected tables before you approve and publish. Discarding a preview leaves the baseline in place.

Use **Printable seating chart** to print the published plan or save it as a PDF from the browser. The chart includes table assignments and unseated families.

The preview tools require the updated API and solver alongside the frontend. An older deployed backend cannot run previews.

## How it works on AWS
```
React app on Amplify Hosting
  -> API Gateway HTTP API (throttled, no login)
       -> Lambda "api": check input, save the event, start a solve, report status, publish
            -> Step Functions "solve-plan"
                 Solve (OR-Tools container Lambda: solve, diff against the published plan, save)
                 on any failure -> MarkFailed (writes "failed" straight to DynamoDB)
            -> DynamoDB: events, guest lists, floor plans, every plan version
```

| Service | Role |
|---|---|
| **Amplify Hosting** | Serves the React front end at a public URL |
| **API Gateway** | Public HTTP API, throttled (10 requests/s; solves 1/s, burst 3) so strangers cannot run up costs. The api Lambda also refuses a fourth solve while three are running |
| **Lambda** | The `api` function, plus the solver packaged as a container image (OR-Tools is too large for a zip) |
| **Step Functions** | Runs each solve asynchronously, because a solve can outlast API Gateway's ~30 s request limit. Retries, a 90 s timeout and a catch-all `MarkFailed` step mean the app never waits on a run that died |
| **DynamoDB** | Stores events, guest lists, floor plans and every plan version |
| **AWS SAM** | All infrastructure is defined as code in one template |

Region: `ap-southeast-2` (Sydney).

## The solver
No machine learning and no LLM: seating is a hard-constraint problem, so the planner uses Google's **OR-Tools CP-SAT** constraint solver.

- It assigns **families, not individual guests** (about 120 units instead of 400), which keeps the model small and fast. Families too big for one table are split.
- **Hard rules:** each family sits at one table or is marked unseated; seat and wheelchair capacity; keep-apart pairs never share a table; pinned families stay put.
- **Penalties:**

  | Penalty | Weight |
  |---|---|
  | Guest left unseated | 100000 per person |
  | Elder at a draughty table | 1000 per elder |
  | Feuding families at neighbouring tables | 300 per pair |
  | Elder at an OK (not warm) table | 100 per elder |
  | Guest moved from the published plan | 100 per person (the slider changes this) |
  | "Sit together" pair split | 50 |

- **Warmth** is a grid-distance rule: a table is draughty with a door within 2 cells and no heater within 2, warm with a heater within 2 and no door within 2, and OK otherwise.
- Each solve is **capped at 10 seconds**, using 8 search threads on Lambda's 2 vCPUs.
- **Re-plans start from a good plan.** Plain code first keeps everyone at their published table and seats the change where the fewest guests move, following chains of moves when spare seats are scattered ([`repair.py`](backend/seating/repair.py)). CP-SAT starts from that plan and can only improve on it. Before this, 4 of 10 live re-plans ran out of time with 11 to 18 guests moved; now 11 of 11 finish optimal with 4 to 9 ([EXP-8](docs/experiments.md)).
- **Explanations** ("Why is this family here?", "Why not table 3?") are plain code in the browser that applies the solver's rules and lists the ones a table would break.

## Guest list format
A CSV with one row per family:

```csv
family,size,elders,wheelchairs,sit_with,keep_apart
Sharma,6,2,1,Verma,Kapoor
Verma,4,1,0,Sharma,
Kapoor,5,0,0,,Sharma
```

`sit_with` and `keep_apart` hold family names separated by `;`. All names in this repo are invented.

## Run the tests locally
Needs Python 3.10 or later. The API tests use [moto](https://github.com/getmoto/moto) to fake DynamoDB and Step Functions, so no AWS account is needed.

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install ortools pytest boto3 "moto[dynamodb,stepfunctions]"
python -m pytest backend -q
```

Before your first commit, turn on the secret scanner. It runs [gitleaks](https://github.com/gitleaks/gitleaks) on every commit and blocks anything that looks like a key:

```bash
pip install pre-commit
pre-commit install
```

Sample guest lists from 10 to 120 families are in [`test-data/`](test-data/); [`tools/gen_test_csvs.py`](tools/gen_test_csvs.py) generates more.

To run the whole demo story against a deployed API (sample wedding, solve, publish, late family, re-plan), using only the Python standard library:

```bash
python tools/demo.py <ApiUrl>
```

## Repository layout
| Path | Contents |
|---|---|
| `backend/seating/` | CP-SAT solver: warmth rating, family splitting, cost matrix, re-plan starting plan, solve, and tests |
| `backend/api/` | API Lambda (routes, input checks) |
| `backend/solver_lambda/` | Solver Lambda: handler and Dockerfile for the container image |
| `backend/api_tests/` | API and solver Lambda tests against moto |
| `infra/` | AWS SAM template for the whole backend |
| `frontend/` | Vite + React + TypeScript web app (plain CSS, no UI library) |
| `test-data/` | Synthetic guest lists, including edge cases |
| `tools/` | Demo script (`demo.py`), live smoke test, test-data and sample-hall generators |
| `docs/` | Build plan, design decisions, experiments, risks, submission notes, [writeup](docs/writeup.md), flowcharts |
| `AGENTS.md` | Spec, data contract and design decisions for contributors and coding agents |

## Team
ALGV
