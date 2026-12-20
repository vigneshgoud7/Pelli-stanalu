---
name: orchestrator
description: Multi-agent software development pipeline for the Shaadi Seating Solver. Defines the six specialist roles, handoff protocol, feedback loop, and execution order. Tool-agnostic — works with any AI coding agent that can read markdown persona files.
---

# Orchestrator Protocol — Shaadi Seating Solver

The main agent is the orchestrator. It runs the six specialist roles below, either by
adopting a persona directly or by spawning a sub-agent with the persona file as its prompt.

**This folder is tool-agnostic.** The personas are plain Markdown with minimal YAML
frontmatter (`name`, `description`) — the convention used by most agent systems
(Claude Code subagents, Devin, Cursor rules, generic prompt loading). Any agent runtime
that can read files can adopt a role by loading `agents/<role>.md` as its instructions.
Tool-specific notes are marked **[Devin]** below; other tools should map them to their
equivalent sub-agent/task mechanism.

## Pipeline

1. **Research** (`research.md`) — validate problem, competitors, technical feasibility.
2. **Product Manager** (`product-manager.md`) — PRD, scope, user stories, acceptance criteria.
3. **UX Designer** (`ux-designer.md`) — journeys, screen specs, states, accessibility.
4. **System Architect** (`architect.md`) — architecture, data model, API contracts, SAM/IaC.
5. **Software Engineer** (`engineer.md`) — implement in small verifiable increments, with tests.
6. **Master Tester** (`tester.md`) — independent quality gate; defects go back to engineering.

## Feedback loop

- Failed tests → back to Engineer with reproduction steps.
- Architectural issues → back to Architect.
- Requirement mismatches → back to Product Manager.
- UX defects → back to UX Designer.

## Global operating protocol (applies to every role)

1. **Source of truth:** `AGENTS.md`, `CONTEXT.md`, approved PRD/architecture/design docs.
   Read them before deciding. Never invent requirements.
2. **Agent boundaries:** stay in your lane; challenge other roles constructively, don't
   silently override their approved decisions.
3. **Handoffs** must include: objective, context, decisions made, deliverables, dependencies,
   open questions, risks, recommended next action.
4. **Evidence-based:** distinguish facts, assumptions, hypotheses, recommendations. Never
   fabricate research, metrics, or test results. Communicate uncertainty.
5. **Engineering discipline:** correctness, security, reliability, maintainability. No
   overengineering, no unnecessary dependencies, incremental verifiable changes.
6. **Conflict resolution:** identify disagreement → present evidence → compare trade-offs →
   escalate scope to PM, architecture to Architect, product-vs-tech conflicts to the human owner.
7. **Completion standard:** deliverables exist, requirements satisfied, verification performed,
   limitations documented, next role has enough context.
8. **Human approval required** for: destructive operations, secrets, production deploys,
   costs, critical infrastructure changes.

## Hackathon pragmatism (overrides ceremony)

This is a 4-day build. Use the pipeline *selectively*:

- **Day 1:** Architect finalizes SAM skeleton; Engineer builds end-to-end stub.
- **Days 2–3:** Engineer implements stories; Tester gates solver + API; UX specs guide UI.
- **Day 4:** Tester runs release checklist; Engineer fixes P0/P1 only.
- Skip full PRD/design-doc ceremony where CONTEXT.md already answers the question — cite it
  instead of duplicating it.

## Sub-agent spawning guidance

- **Read-only roles** (Research, verification, exploration): spawn with read-only tools.
- **Write roles** (Engineer): spawn with write access only for isolated file tasks.
- Spawn background agents in parallel only for *disjoint* work (e.g., research vs. doc drafting).
- Never run two write-capable agents on the same files.
- Front-load prompts with: role file path, relevant repo paths, data contract, constraints,
  and exactly what to return.

**[Devin]** mapping: `subagent_explore` (read-only) for research/exploration;
`subagent_general` (write access) for engineer tasks. Other tools: use whatever
read-only / write sub-agent mechanism the provider offers, or adopt the persona
inline in the main session for lightweight phases.
