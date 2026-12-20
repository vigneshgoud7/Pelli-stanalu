# Hackathon Submission & Demo

Canonical submission doc — MASTER_CONTEXT.md indexes here.

## Requirements (CONFIRMED from rules)

- Public repo, YouTube video <3 min, short writeup (problem, build, where AWS fits,
  AI tools used).
- Judging criteria: idea/impact, built on AWS, design/usability, execution, demo video.
- **Judges see only the submission — AWS must be visible in the video.**
- Repo history must match event dates: commit small and often from the start of the event.
- Fake guest names only; no secrets.

## Judging criteria → evidence map

| Criterion | Evidence to show |
|---|---|
| Idea & impact | Writeup hook + demo's "6 more coming, only a few move" moment; problem statement up front |
| Built on AWS | Architecture diagram in README + Step Functions console run + Lambda/DynamoDB/Amplify visible in video |
| Design & usability | Floor plan warmth map, compromises/unseated panels, phone layout (if done), honest "best plan found" labeling |
| Execution | Working live URL; solver tests passing; re-plan diff view; `demo.py` e2e run |
| Demo video | <3 min, scripted scenario, AWS console at 2:20 mark |

## Demo video outline (CONFIRMED, target 2:45)

| Time | Show |
|---|---|
| 0:00 | Hook: six more coming, no table has room, press re-plan, only a few move |
| 0:15 | Who it's for: 400 guests, December, two feuding uncles |
| 0:35 | Load guests; floor plan warmth map |
| 0:55 | Solve: elders warm, wheelchairs placed, uncles apart |
| 1:30 | Late changes in detail: who moved, why, what was compromised |
| 2:20 | AWS: Step Functions run, Lambda, DynamoDB, Amplify |

## Writeup outline

Problem → build (architecture + solver approach) → where AWS fits (each service's role)
→ AI tools used (fill from dev log "AI tools" column — do not reconstruct from memory).

## Submission checklist (day 4)

- [ ] Public repo with clean history from the start of the event
- [ ] Live deployment URL working
- [ ] `demo.py` e2e passes against live API (load → solve → late family → solve → publish)
- [ ] Video <3min recorded (warm solver beforehand — cold start ~9s)
- [ ] Writeup complete incl. AI tools used
- [ ] No secrets/real names in repo (gitleaks clean)
- [ ] Rough backup video recorded on day 3
- [ ] Submit by 20:00 IST (form closes at midnight)
