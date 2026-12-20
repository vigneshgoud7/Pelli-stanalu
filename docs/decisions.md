# Decisions Log

Every important product, design, architecture, and implementation decision.
Canonical list — MASTER_CONTEXT.md indexes here. Statuses: CONFIRMED / PROPOSED /
REJECTED / SUPERSEDED. Never erase reversed decisions; mark them SUPERSEDED.

| ID | Decision | Reasoning | Alternatives | Status |
|---|---|---|---|---|
| D-1 | Shaadi Seating Solver over Andaaz Se | Execution risk lower | Andaaz Se | CONFIRMED |
| D-2 | OR-Tools CP-SAT, not LLM/ML | Hard constraints need correctness + explainability | LLM planning, ML | CONFIRMED |
| D-3 | Assign families not guests | ~120 units, ~5,000 booleans, fast solves | Per-guest assignment | CONFIRMED |
| D-4 | Unseated = penalty not hard rule | Always returns a plan; shortages shown with reasons | Hard "everyone seated" → infeasible | CONFIRMED |
| D-5 | Published plan baseline + move penalty + hint | Minimal-disruption re-plans (the pitch) | Re-solve from scratch | CONFIRMED |
| D-6 | 10s solve cap | Score within ~8% of 20s; responsive UI | Longer solves | CONFIRMED |
| D-7 | Plain-code explanations, no LLM | Deterministic, honest, cheap | Bedrock explanations | CONFIRMED |
| D-8 | UI honesty: "best plan found" unless optimal | Tight cases hit time limit | Always say "optimal" | CONFIRMED |
| D-9 | Region ap-southeast-2 | Free-plan project lives there | us-east-1 | CONFIRMED |
| D-10 | Solver = container Lambda at 3008 MB | OR-Tools too big for zip; 3008 MB = 2 vCPUs max | Zip package, provisioned concurrency | CONFIRMED |
| D-11 | Step Functions between API and solver | Solves outlive ~30s API Gateway limit; run visible in demo | Sync invoke, SQS | CONFIRMED |
| D-12 | SAM template for all IaC | No click-ops; reproducible | Console/manual | CONFIRMED |
| D-13 | Fixed-grid floor plan first, drag later | UI is the biggest time sink | Drag-and-drop editor | CONFIRMED |
| D-14 | Code in one public repo, `shaadi-seating-solver` (MIT) | The submission needs a public repo | — | CONFIRMED |
| D-15 | 6-role agent pipeline in `agents/` (tool-agnostic markdown personas) | Async team + AI-assisted dev; any provider can load personas | Provider-specific config only | CONFIRMED |
| D-16 | MASTER_CONTEXT.md as index + Right-now block; facts live in one file each | Doc was duplicating AGENTS.md/build-plan/CONTEXT.md; every agent session paid the cost | One giant context file | CONFIRMED |
| D-17 | No fixed roles — claim tasks from `docs/build-plan.md` Who column | Flexibility; one task per person; never two in same folder | Fixed 3-way role split | CONFIRMED |
| D-18 | Build-plan settled details (Vite+React+TS plain CSS; Python backend + shared `backend/seating/`; HTTP API; single DDB table `EVENT#`/`META`+`RUN#`; king-move distance; adjacency = penalty ~300; `Name (i/n)` splits; input limits; solve throttle + 429 at 3 running) | Removes day-1 blockers; recorded in `docs/build-plan.md` | Decide during build | CONFIRMED |
| D-19 | Test CSV generator + datasets (`test-data/`, `tools/gen_test_csvs.py`) | Reusable fake-guest data at multiple scales | Hand-write CSVs | CONFIRMED |
| D-20 | Solver = weighted single-objective CP-SAT (cost matrix per family×table + pair terms), NOT two-stage comfort-then-moves | Supports the comfort-vs-moves slider; one solve stays inside the 10s cap | Two-stage solve (hard move guarantee, no slider, ~2× time) | CONFIRMED |
| D-21 | "Why not table 3?" = counterfactual re-solve (force family to table, diff the cost), behind a button since each costs a solve | Honest explanation in plain code, no LLM; matches "answers match the solver's own rules" | Rule-listing only | PROPOSED (Should-have, build-plan task 14) |
| D-22 | Solver robustness for Lambda: store exact solver input in each `RUN#` item (~20KB, laptop replay), report CP-SAT best bound as "within X% of best possible", retry with backoff on throttle, nested timeouts (solver 10s / Lambda 60s / SFN 90s) | Debuggability on live site; `best_found` becomes evidence; account concurrency is 10 | None — adopted from design review | Timeouts and retry on refused calls CONFIRMED in task 6; stored input and "within X%" still PROPOSED |
