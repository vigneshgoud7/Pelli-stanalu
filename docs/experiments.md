# Experiments & Validation

Measured results only. Never claim improvements without recorded numbers.
Canonical log — MASTER_CONTEXT.md indexes here.

## EXP-1: CP-SAT feasibility test (planning, before the build)

- **Setup:** synthetic data, 2 cores. Exact family/table counts and random seed: **not recorded — experiment is
  not reproducible as-run.** Treat numbers as directional only.
- **Hypothesis:** CP-SAT can produce fast, minimal-disruption re-plans.

| Case | First plan | Re-plan for late family of 6 | Existing guests moved | Moved if re-run from scratch |
|---|---|---|---|---|
| Simple (5 runs) | <1s, optimal | <1s | 5–7 | 255–388 |
| Scarce warm tables + 60 together-pairs (3 runs) | hit 20s limit | 2–7s | 5–11 | 358–377 |

- **Findings:** in every tight run no table could take the late family without moving
  someone (honest "before" for demo). "From scratch" is a weak comparison (nothing
  tells that solve to keep anyone in place). Min elders-in-draught can rise after a
  late change (1→2 in one run) — compromises must be shown. 24–29 of 60 random
  together-pairs stayed split — show unmet wishes.
- **Rule:** quote ONLY numbers from the finished build in README/writeup/video.

## EXP-2: AWS trial deploy during planning (ap-southeast-2)

- Step Functions → container Lambda (OR-Tools). Both runs OPTIMAL.
- Cold ~9s, warm ~0.2s end-to-end. Limits measured: Lambda memory max 3008 MB (2 vCPUs),
  account concurrency 10. Re-verify if AWS changes them.
- Stack deleted after; SAM managed bucket stack (`aws-sam-cli-managed-default`) kept.
- **Lesson:** keep Docker Desktop running for `sam build`; warm up solver before demo.

## EXP-3: Full-scale solver validation (first plan done; late change still to do)

- **Setup:** `python tools/solve_sample.py` with `test-data/large-120f.csv` (120 families,
  405 guests, 67 elders, 17 wheelchair users) and `sample-data/floor.json` (42 tables of
  10 = 420 seats; 16 warm, 9 OK, 17 draughty; 24 wheelchair spots). `random_seed` 42,
  10 s cap, 4 cores (cloud dev container, **not Lambda**: Lambda has 2 vCPUs).
- **Result (2 runs):** `best_found` at the 10 s cap both times. All 405 guests seated,
  0 elders at draughty tables (59 to 60 warm, 7 to 8 OK), 3 to 4 "sit together" wishes
  unmet out of 12. Runs differ despite the fixed seed: multi-worker CP-SAT is
  non-deterministic (R-11).
- **Still to record:** moved-count on a scripted late change, and the same run on Lambda.
- **Determinism:** fix `random_seed` in the solver for the demo scenario and rehearse
  it once. Multi-worker CP-SAT is non-deterministic, so "only N moved" can drift
  between takes (see risks.md R-11). Consider `num_workers=1` for the demo take if it
  stays fast enough.

## EXP-4: Solver container, run locally

- **Setup:** the image `sam build` makes for task 6, in Docker with Lambda's limits (2 CPUs,
  3008 MB), behind the real `backend/api/app.py` with moto for DynamoDB. Same sample
  wedding as EXP-3. `python tools/smoke_api.py` passed all 22 checks. One run, **not on AWS**.
- **First plan:** `best_found` at the 10 s cap (10.8 s in the container); all 120 families seated.
- **Re-plan for a late family of 6 (no elders or wishes):** `optimal` in 4.0 s; 3 families
  (7 guests) moved, everyone seated.
- **Still to record:** the same on Lambda, with the cold start.

## EXP-5: Real solver on Lambda (live stack)

- **Setup:** task 6 deployed, 3008 MB Lambda (2 vCPUs, so 2 search threads), same sample
  wedding. `python tools/smoke_api.py` passed all 22 checks.
- **First plan:** `best_found` at the 10 s cap, everyone seated, no elder in the draught.
  The first call after the deploy took about 30 s (cold start: init passed Lambda's 10 s
  limit and restarted).
- **Re-plan for a late family of 6, same published plan, 6 runs:** 2 runs `optimal` in about
  6 s moving 3 guests (1 family); **4 runs hit the cap and moved 40 guests (13 families)**
  and put an elder at a draughty table.
- **Likely cause: too few search threads** (confirmed by EXP-6). Same case in the local container on 2 CPUs at under half
  of Lambda's speed, 6 seeds each: 2 threads gave one bad result of 6 (31 guests moved),
  8 threads gave the 3-guest optimum 6 of 6 times in 3 to 4 s.
- EXP-4 missed this: Docker still reports all the laptop's cores, so it ran 16 threads.

## EXP-6: Re-plans on Lambda with 8 search threads (live stack)

- **Change:** fixed 8 search threads instead of one per CPU (`032f2df`). Everything else as EXP-5.
- **Same event and published plan as EXP-5, 6 runs:** 6 of 6 `optimal`, 3 guests (1 family)
  moved, no elder in the draught, 2.4 to 3.8 s of Lambda time when warm.
- **Two fresh events** (`tools/smoke_api.py` twice, all checks passed): both re-plans `optimal`
  in 5 to 6 s, 6 guests moved each (5 and 3 families).
- **First plans:** still `best_found` at the 10 s cap, all 120 families seated.
- **Local check before deploying** (2 slow CPUs, 5 other late changes, 3 seeds each): 8 threads
  `optimal` 15 of 15; 2 threads 13 of 15, with one run moving 51 guests instead of 14.
- **Cold start:** the first solve after a deploy takes about 20 s longer (23 s for a re-plan
  that takes about 5 s warm).

## EXP-7: Which late change to demo, and the `demo.py` count (local, 2 cores)

- **`demo.py` bug:** it read `plan["moves"]`, but the contract key is `moved`, and its entries
  have no size, so it always printed "0 guests moved". The "0 of 411" live result for task 21
  was this bug, not the solver. Fixed: sizes come from the family list (split parts as in
  `split.py`). Against the real api and solver code on moto, the fixed script printed
  3 families / 7 of 411 guests moved for its late family (6 people, 1 elder).
- **Setup:** site sample (`frontend/public/sample-wedding.csv` + `sample-floor.json`, 405 guests,
  420 seats). Three first plans (each `best_found` at 10 s, all seated, no elder in the draught),
  each used as the published plan; nine late changes against each. Pinned to 2 cores of a
  cloud container, so not Lambda timings.
- **No table can take a family of 6 in any first plan:** the most spare seats at one table was
  3, 4 and 4 (15 spare seats spread over 8 to 10 tables). The "no table has room" hook is true.
- **Results, guests moved across the three plans (all 27 re-plans `optimal`, 0.6 to 6 s, none unseated):**
  | Late change | Guests moved |
  |---|---|
  | Add 6, no elders | 5, 3, 3 |
  | **Add 6, 1 elder (`demo.py`)** | **5, 5, 5** |
  | Add 6, 2 elders | 5, 5, 5 |
  | Add 6, 1 wheelchair | 7, 9, 8 |
  | Add 7, no elders | 5, 3, 3 |
  | Add 8, 1 elder | 14, 8, 10 |
  | Family of 4 grows to 7 | 13, 12, 12 |
  | Family of 4 grows to 8, 1 elder | 13, 21, 20 (one run left an elder in the draught) |
  | Cancel a family of 5+ | 0, 0, 0 |
- **Pick for the video:** add a family of 6 with 1 elder. It moved 5 guests every time here and 7
  in the moto run, which tells the story best. Rehearse it once on the live site, and quote
  only the live number.

## EXP-8: Re-plans cut short on Lambda, and a greedy starting plan

- **Live, before the fix** (`305e4c7` deployed; late family of 6 with 1 elder; 10 API runs + 3 browser runs):
  4 of 10 API re-plans hit the 10 s cap (`best_found`) and moved 11, 18, 17 and 18 guests; the other 6 were
  `optimal` with 4 to 10. One browser run moved 24. So "only a few move" held for about 6 takes in 10.
- **Cause:** the solve was hinted with the published seats only, so the hint left the late family unseated
  (600,000 penalty). Seating it needs a chain of moves when spare seats are spread thinly (at most 2 at any
  table in one real first plan), and a search cut short kept whatever reshuffle it had found.
- **Reproduced locally** (4 real published plans of the site sample, 1 core, 0.5 to 2 s limits, 24 runs):
  the late family stayed unseated in 14, and other runs moved 35, 49, 340 and 348 guests.
- **Fix:** `backend/seating/repair.py` builds a starting plan in plain code: keep everyone who still fits,
  seat the changes at the table that moves the fewest guests, with chains of up to two moves. It obeys
  every hard rule and takes at most 21 ms on the sample. The solver hints every variable from it, pair
  terms included, so CP-SAT starts from it and only returns something better.
- **After, same 24 runs:** late family seated in 24 of 24, 4 to 13 guests moved. At the real 10 s limit on
  1 core: 12 of 12 `optimal` in 3 to 6 s, 7 or 8 moved. Tests: `backend/seating/tests/test_repair.py`
  (its regression test fails on the old solver).
- **Live on Lambda after deploying `674476a`** (same 10-run loop plus one warm-up): 11 of 11
  re-plans `optimal` in 3.2 to 6.8 s, 4 to 9 guests moved, none unseated. Before: 6 of 10 `optimal`, 4 hit the
  cap with 11 to 18 moved. On the live site: "7 of 411 guests move", `Optimal re-plan`, 6.6 s.
