"""CP-SAT seating solver. Pure function: solve(input_dict) -> plan_dict.

Input:
  {
    "families": [{name, size, elders, wheelchairs, sit_with[], keep_apart[],
                  pinned_table?}],
    "floor":    {tables: [{id,row,col,seats,wheelchair_spots}],
                 doors: [{row,col}], heaters: [{row,col}]},
    "baseline": {"seats": {name: table_id}} | absent,   # published plan
    "move_weight": int (optional, default 100),
    "time_limit": float seconds (optional, default 10),
    "seed": int (optional, default 42),
  }

Output (plan contract):
  {status: "optimal"|"best_found", seats: {name: table_id},
   unseated: [name], compromises: [{name, reason}],
   moved: [{name, from, to}]}
"""
from __future__ import annotations

import time

from ortools.sat.python import cp_model

from .costs import DEFAULT_MOVE_WEIGHT, baseline_table_for, build_cost_matrix, unseated_cost
from .repair import greedy_replan
from .split import split_families
from .warmth import rate_tables

SIT_TOGETHER_PENALTY = 50       # per split "sit together" wish
ADJACENT_FEUD_PENALTY = 300     # per feuding pair at adjacent tables
PIN_VIOLATION_PENALTY = 10_000_000  # used only when pins make the model infeasible
MAX_ADJACENT_PRODUCTS = 60_000  # safety cap on pair-term variables
# Not one per CPU: each thread searches differently, and with only 2 (Lambda has
# 2 vCPUs) re-plans often stalled and moved 40 guests instead of 3 (EXP-5).
SEARCH_THREADS = 8


def _cheb(a, b):
    return max(abs(a[0] - b[0]), abs(a[1] - b[1]))


def _adjacent_table_pairs(tables):
    """Unordered pairs of table ids at king-distance 1."""
    pos = {t["id"]: (t["row"], t["col"]) for t in tables}
    ids = list(pos)
    pairs = []
    for i, a in enumerate(ids):
        for b in ids[i + 1:]:
            if _cheb(pos[a], pos[b]) == 1:
                pairs.append((a, b))
    return pairs


def _build_and_solve(parts, tables, warmth, costs, unseated_costs,
                     baseline_seats, move_weight, sit_pairs, feud_pairs,
                     adjacent_pairs, pins_relaxed, time_limit, seed,
                     start=None):
    """Build the model and solve it. `start` ({part: table or None}) is a complete
    plan obeying the hard rules; when given, every variable is hinted from it so
    CP-SAT takes it as its first solution and only returns something better."""
    model = cp_model.CpModel()
    tids = [t["id"] for t in tables]

    # Candidate tables per part: must fit seats and wheelchair spots.
    x = {}
    for p in parts:
        for t in tables:
            tid = t["id"]
            if int(p["size"]) > int(t.get("seats", 0)):
                continue
            if int(p.get("wheelchairs", 0)) > int(t.get("wheelchair_spots", 0)):
                continue
            x[(p["name"], tid)] = model.NewBoolVar(f"x_{p['name']}_{tid}")
    unseated = {p["name"]: model.NewBoolVar(f"u_{p['name']}") for p in parts}

    # Each part: exactly one table or unseated.
    for p in parts:
        vars_ = [x[(p["name"], tid)] for tid in tids if (p["name"], tid) in x]
        model.Add(sum(vars_) + unseated[p["name"]] == 1)

    # Table capacities.
    for t in tables:
        tid = t["id"]
        seated = [x[(p["name"], tid)] for p in parts if (p["name"], tid) in x]
        if seated:
            model.Add(sum(int(p["size"]) * x[(p["name"], tid)]
                          for p in parts if (p["name"], tid) in x)
                      <= int(t.get("seats", 0)))
            model.Add(sum(int(p.get("wheelchairs", 0)) * x[(p["name"], tid)]
                          for p in parts if (p["name"], tid) in x)
                      <= int(t.get("wheelchair_spots", 0)))

    # Keep-apart: never share a table (hard).
    for a, b in feud_pairs:
        for tid in tids:
            xa = x.get((a, tid)); xb = x.get((b, tid))
            if xa is not None and xb is not None:
                model.Add(xa + xb <= 1)

    # Pins.
    pin_vars = []
    for p in parts:
        pin = p.get("pinned_table")
        if pin and (p["name"], pin) in x:
            pin_vars.append((p["name"], pin, x[(p["name"], pin)]))
    if not pins_relaxed:
        for _, _, var in pin_vars:
            model.Add(var == 1)

    # Pair terms: sit-together wishes.
    split_terms = []
    pair_vars = []  # (var, [(part, table), ...]): var is 1 iff all those seats are taken
    split_vars = []  # (var, a, b): var is 1 iff a and b are not at the same table
    for a, b in sit_pairs:
        together = []
        for tid in tids:
            xa = x.get((a, tid)); xb = x.get((b, tid))
            if xa is None or xb is None:
                continue
            y = model.NewBoolVar(f"t_{a}_{b}_{tid}")
            model.AddMultiplicationEquality(y, [xa, xb])
            together.append(y)
            pair_vars.append((y, [(a, tid), (b, tid)]))
        if together:
            s = model.NewBoolVar(f"split_{a}_{b}")
            model.Add(s + sum(together) == 1)
            split_terms.append(s)
            split_vars.append((s, a, b))

    # Pair terms: feuding families at adjacent tables (penalty, not hard).
    adj_terms = []
    adj_count = 0
    for a, b in feud_pairs:
        for t1, t2 in adjacent_pairs:
            for (ta, tb) in ((t1, t2), (t2, t1)):
                xa = x.get((a, ta)); xb = x.get((b, tb))
                if xa is None or xb is None:
                    continue
                adj_count += 1
                if adj_count > MAX_ADJACENT_PRODUCTS:
                    break
                prod = model.NewBoolVar(f"adj_{a}_{b}_{ta}_{tb}")
                model.AddMultiplicationEquality(prod, [xa, xb])
                adj_terms.append(prod)
                pair_vars.append((prod, [(a, ta), (b, tb)]))
            if adj_count > MAX_ADJACENT_PRODUCTS:
                break
        if adj_count > MAX_ADJACENT_PRODUCTS:
            break

    # Objective.
    obj = []
    for (fname, tid), var in x.items():
        obj.append(costs[(fname, tid)] * var)
    for p in parts:
        obj.append(unseated_costs[p["name"]] * unseated[p["name"]])
    for s in split_terms:
        obj.append(SIT_TOGETHER_PENALTY * s)
    for pr in adj_terms:
        obj.append(ADJACENT_FEUD_PENALTY * pr)
    if pins_relaxed:
        for _, _, var in pin_vars:
            obj.append(-PIN_VIOLATION_PENALTY * var)  # reward honoring the pin
    model.Minimize(sum(obj))

    if start is not None:
        for p in parts:
            st = start.get(p["name"])
            for tid in tids:
                if (p["name"], tid) in x:
                    model.AddHint(x[(p["name"], tid)], 1 if tid == st else 0)
            model.AddHint(unseated[p["name"]], 0 if st else 1)
        for var, seats in pair_vars:
            model.AddHint(var, int(all(start.get(n) == tid for n, tid in seats)))
        for var, a, b in split_vars:
            model.AddHint(var, int(not (start.get(a) and start.get(a) == start.get(b))))

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = time_limit
    solver.parameters.num_workers = SEARCH_THREADS
    solver.parameters.random_seed = seed
    solver.parameters.log_search_progress = False
    status = solver.Solve(model)

    return solver, status, x, unseated, model


def _extract(solver, status, x, unseated, parts, tables, warmth,
             baseline_seats, feud_pairs_orig, sit_pairs, adjacent_pairs=()):
    tids = [t["id"] for t in tables]
    seats = {}
    unseated_names = []
    for p in parts:
        name = p["name"]
        if solver.BooleanValue(unseated[name]):
            unseated_names.append(name)
            continue
        for tid in tids:
            v = x.get((name, tid))
            if v is not None and solver.BooleanValue(v):
                seats[name] = tid
                break

    # Compromises: unmet sit-together wishes, adjacent feuds, elders in draughty
    # tables, reasons for unseated.
    compromises = []
    seat_of = {n: t for n, t in seats.items()}
    for a, b in sit_pairs:
        if not (a in seat_of and b in seat_of and seat_of[a] == seat_of[b]):
            compromises.append({"name": f"{a} / {b}",
                                "reason": "sit-together wish not met"})
    adj_set = {tuple(sorted(pair)) for pair in adjacent_pairs}
    for a, b in feud_pairs_orig:
        if a in seat_of and b in seat_of:
            if tuple(sorted((seat_of[a], seat_of[b]))) in adj_set:
                compromises.append(
                    {"name": f"{a} / {b}",
                     "reason": "feuding families seated at adjacent tables"})
    part_by_name = {p["name"]: p for p in parts}
    for name, tid in seats.items():
        p = part_by_name[name]
        if int(p.get("elders", 0)) > 0 and warmth.get(tid) == "draughty":
            compromises.append({"name": name,
                                "reason": "elders seated at a draughty table"})
    # Unseated reasons: say what is short.
    loads = {t["id"]: {"seats": 0, "wc": 0} for t in tables}
    tinfo = {t["id"]: t for t in tables}
    for name, tid in seats.items():
        p = part_by_name[name]
        loads[tid]["seats"] += int(p["size"])
        loads[tid]["wc"] += int(p.get("wheelchairs", 0))
    available = [
        (max(0, int(t["seats"]) - loads[t["id"]]["seats"]),
         max(0, int(t.get("wheelchair_spots", 0)) - loads[t["id"]]["wc"]))
        for t in tables
    ]
    total_free_seats = sum(free_seats for free_seats, _ in available)
    total_free_spots = sum(free_spots for _, free_spots in available)
    for name in unseated_names:
        p = part_by_name[name]
        need_s, need_w = int(p["size"]), int(p.get("wheelchairs", 0))
        spots_at_tables_that_fit = [
            free_spots for free_seats, free_spots in available if free_seats >= need_s
        ]
        if total_free_spots < need_w:
            reason = "not enough wheelchair spots left"
        elif total_free_seats < need_s:
            reason = "not enough seats left"
        elif not spots_at_tables_that_fit:
            reason = "no single table has enough free seats for this family"
        elif max(spots_at_tables_that_fit) < need_w:
            reason = "no table with enough free seats has enough wheelchair spots for this family"
        else:
            reason = "no table can take this family"
        compromises.append({"name": name, "reason": reason})

    # Moved vs baseline (build-plan definition: in both plans, different table;
    # new or cancelled families never count).
    moved = []
    if baseline_seats:
        for name, to in seats.items():
            frm = baseline_table_for(part_by_name[name], baseline_seats)
            if frm is not None and frm != to:
                moved.append({"name": name, "from": frm, "to": to})

    status_str = "optimal" if status == cp_model.OPTIMAL else "best_found"
    return {
        "status": status_str,
        "seats": seats,
        "unseated": unseated_names,
        "compromises": compromises,
        "moved": moved,
    }


def solve(payload: dict) -> dict:
    """Solve one seating instance. Always returns a plan dict."""
    families = payload.get("families", [])
    floor = payload.get("floor", {})
    tables = floor.get("tables", [])
    baseline = payload.get("baseline") or {}
    baseline_seats = (baseline.get("seats") or {}) if isinstance(baseline, dict) else {}
    move_weight = int(payload.get("move_weight", DEFAULT_MOVE_WEIGHT))
    time_limit = float(payload.get("time_limit", 10.0))
    seed = int(payload.get("seed", 42))

    parts = split_families(families, tables)
    warmth = rate_tables(floor)

    # Pair lists on PART names.
    name_set = {p["name"] for p in parts}
    part_orig = {p["name"]: p["orig"] for p in parts}
    sit_pairs = set()
    for p in parts:
        for t in p.get("sit_with", []):
            if t in name_set and t != p["name"]:
                sit_pairs.add(tuple(sorted((p["name"], t))))
    feud_pairs = set()
    for p in parts:
        for t in p.get("keep_apart", []):
            if t in name_set and t != p["name"]:
                feud_pairs.add(tuple(sorted((p["name"], t))))
    # De-dupe symmetric sit_with (A wants B and B wants A is fine — one pair).
    sit_pairs = sorted(sit_pairs)
    feud_pairs = sorted(feud_pairs)

    if not tables or not parts:
        return {"status": "optimal", "seats": {}, "unseated": [p["name"] for p in parts],
                "compromises": [], "moved": []}

    costs = build_cost_matrix(parts, tables, warmth, baseline_seats, move_weight)
    unc = {p["name"]: unseated_cost(p) for p in parts}
    adjacent_pairs = _adjacent_table_pairs(tables)

    # Re-plans: start CP-SAT from a complete plan that keeps the published seats
    # and seats the changes with as few moves as a quick greedy search finds. The
    # solver can then only improve on it. Hinting just the old seats left new
    # families unseated, and on Lambda 4 of 10 re-plans hit the time limit with
    # 11 to 18 guests moved instead of 4 to 10 (docs/experiments.md EXP-8).
    start = None
    if baseline_seats:
        start = greedy_replan(parts, tables, costs, baseline_seats, feud_pairs)

    # Try with hard pins; on infeasible, retry with pins as a heavy reward.
    solver, status, x, unseated, model = _build_and_solve(
        parts, tables, warmth, costs, unc, baseline_seats, move_weight,
        sit_pairs, feud_pairs, adjacent_pairs,
        pins_relaxed=False, time_limit=time_limit, seed=seed, start=start)
    pins_relaxed = False
    if status == cp_model.INFEASIBLE:
        pins_relaxed = True
        solver, status, x, unseated, model = _build_and_solve(
            parts, tables, warmth, costs, unc, baseline_seats, move_weight,
            sit_pairs, feud_pairs, adjacent_pairs,
            pins_relaxed=True, time_limit=time_limit, seed=seed, start=start)

    has_solution = status in (cp_model.OPTIMAL, cp_model.FEASIBLE)
    if not has_solution:
        # Last resort: everyone unseated, so the API always returns a plan.
        return {"status": "best_found", "seats": {},
                "unseated": [p["name"] for p in parts],
                "compromises": [{"name": p["name"],
                                 "reason": "solver found no plan in time"}
                                for p in parts],
                "moved": []}

    plan = _extract(solver, status, x, unseated, parts, tables, warmth,
                    baseline_seats, feud_pairs, sit_pairs, adjacent_pairs)
    relaxed_reported = set()
    if pins_relaxed:
        # Report pins the relaxed solve could not honour.
        seat_of = plan["seats"]
        for p in parts:
            pin = p.get("pinned_table")
            if pin and seat_of.get(p["name"]) != pin:
                relaxed_reported.add(p["name"])
                plan["compromises"].append(
                    {"name": p["name"],
                     "reason": f"pin to table {pin} ignored: conflicts with other rules"})
    for p in parts:
        pin = p.get("pinned_table")
        if pin and (p["name"], pin) not in x and p["name"] not in relaxed_reported:
            plan["compromises"].append(
                {"name": p["name"],
                 "reason": f"pin to table {pin} ignored: table missing or too small"})
    return plan
