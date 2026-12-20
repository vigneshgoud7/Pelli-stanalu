# Bugs, Blockers & Risks

Canonical risk register — MASTER_CONTEXT.md indexes here.
Types: Bug / Technical blocker / Dependency / Product risk / Integration risk /
Security risk / Deadline risk / Demo risk.

| ID | Issue | Type | Severity | Owner | Status | Impact | Proposed resolution |
|---|---|---|---|---|---|---|---|
| R-1 | Teammates' AWS verification/invite/login unconfirmed | Dependency | High | Shivang | OPEN | Blocks all deploys | "Before you start" checklist in build-plan |
| R-2 | No budget alert configured | Dependency | Medium | Shashwat | CLOSED | Free-plan overage once public URL is live | ~5 min task — do before first deploy (build-plan, "Before you start") |
| R-3 | More soft rules slow solver | Technical risk | Medium | Anyone | OPEN | Could blow 10s cap | Cap pairs, keep time limit, tune weights |
| R-4 | Container Lambda issues | Technical risk | Medium | Anyone | MITIGATED | Deploy failure day 3 | Validated by the planning trial deploy (EXP-2); deploy day 1–2 |
| R-5 | Cold start on camera | Demo risk | Medium | Anyone | OPEN | First solve after a deploy or a quiet spell takes about 20 s longer (EXP-6) | Warm-up solve just before recording |
| R-6 | UI eats build time | Deadline risk | High | Anyone | OPEN | Core features slip | Fixed grid only; freeze day 3, 22:00 |
| R-7 | Public repo leaks secrets/real names | Security risk | High | All | OPEN | DQ/submission risk | Fake names; add gitleaks pre-commit hook (build-plan task 1); no keys ever |
| R-8 | Full-scale (400-guest) solve unverified | Technical risk | Medium | Anyone | UNVERIFIED | Solver may not scale | EXP-3: run on 120-family sample as soon as solver exists |
| R-9 | "From scratch" comparison is weak for demo | Product risk | Low | Anyone | OPEN | Judges may question metric | Frame honestly: minimal-move is the feature |
| R-10 | Minimum elders-in-draught can rise after re-plan | Product risk | Low | Anyone | KNOWN | Compromises must be shown | Already in design: always show compromises |
| R-11 | Demo numbers can drift: multi-worker CP-SAT is non-deterministic | Demo risk | Medium | Anyone | OPEN | "Only N moved" differs between takes | Fix `random_seed`; rehearse one scripted scenario (build-plan settled details) |
| R-12 | Spec gaps could break "always returns a plan" (pins vs keep-apart infeasibility, stuck runs, publish race) | Technical blocker | High | Anyone | OPEN | No plan returned / client polls forever | See "Spec gaps" in docs/build-plan.md — settle before solver coding |
| R-13 | AWS account verification still in progress (CloudShell refused "account verification is in progress, up to two days") | Dependency | High | Shashwat | MITIGATED (Amplify deployed) | Amplify Hosting was not refused, so the public URL exists; other services could still be refused until verification finishes | If another service is refused, open a free AWS Support case (Account and billing) asking to finish verification |
| R-14 | `sam deploy` fails from Shashwat's login ("S3 error: Access Denied" at CreateChangeSet); Shivang's works with the same role | Technical blocker | High | Shashwat | CLOSED (task 6 deployed from this login) | Task 6 needs Docker (Shashwat) and a deploy | Cause: stale login. If it comes back: `aws logout`, then `aws login` |
| R-15 | Re-plans on Lambda often stall: 4 of 6 moved 40 guests when 3 was enough (EXP-5) | Demo risk | High | Shashwat | CLOSED (`032f2df`) | The "moves few people" feature fails on the live site | Fixed with 8 search threads instead of one per CPU: 8 of 8 live re-plans optimal, 3 to 6 guests moved (EXP-6) |
