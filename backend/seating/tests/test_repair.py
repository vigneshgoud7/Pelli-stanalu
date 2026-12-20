"""Greedy starting plan for re-plans (backend/seating/repair.py), and the re-plan
that starts from it. See docs/experiments.md EXP-8 for why it exists."""
import csv
import json
import os

from backend.seating import solve
from backend.seating.repair import greedy_replan
from backend.seating.split import split_families

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))


def tables(n, seats=10, wc=1):
    return [{"id": f"T{i + 1}", "row": 0, "col": 3 * i, "seats": seats, "wheelchair_spots": wc}
            for i in range(n)]


def part(name, size, wc=0, keep_apart=(), pin=None):
    return {"name": name, "orig": name, "size": size, "elders": 0, "wheelchairs": wc,
            "sit_with": [], "keep_apart": list(keep_apart), "pinned_table": pin}


def check_hard_rules(plan, parts, tabs, feuds=()):
    size = {p["name"]: p for p in parts}
    for t in tabs:
        here = [size[n] for n, tid in plan.items() if tid == t["id"]]
        assert sum(p["size"] for p in here) <= t["seats"], t["id"]
        assert sum(p["wheelchairs"] for p in here) <= t["wheelchair_spots"], t["id"]
    for a, b in feuds:
        assert not (plan[a] and plan[a] == plan[b]), (a, b)
    for p in parts:
        if p["pinned_table"]:
            assert plan[p["name"]] == p["pinned_table"], p["name"]


def guests_moved(plan, before, parts):
    size = {p["name"]: p["size"] for p in parts}
    return sum(size[n] for n, t in before.items() if plan.get(n) != t)


def test_keeps_everyone_when_the_new_family_fits():
    tabs = tables(2)
    parts = [part("A", 6), part("B", 3), part("Late", 4)]
    before = {"A": "T1", "B": "T2"}
    plan = greedy_replan(parts, tabs, {}, before, [])
    assert plan["Late"] is not None and guests_moved(plan, before, parts) == 0


def test_makes_room_with_the_fewest_guests_moved():
    # 1, 2, 2, 2 spare seats; a family of 5 fits only if H and I (4 guests) move.
    tabs = tables(4)
    parts = [part("A", 3), part("B", 3), part("C", 3), part("D", 4), part("E", 4),
             part("F", 5), part("G", 3), part("H", 2), part("I", 2), part("J", 4),
             part("Late", 5)]
    before = {"A": "T1", "B": "T1", "C": "T1", "D": "T2", "E": "T2",
              "F": "T3", "G": "T3", "H": "T4", "I": "T4", "J": "T4"}
    plan = greedy_replan(parts, tabs, {}, before, [])
    check_hard_rules(plan, parts, tabs)
    assert plan["Late"] == "T4"
    assert guests_moved(plan, before, parts) == 4


def test_chain_of_moves_when_one_step_is_not_enough():
    # Spare seats 1, 3, 2. The family of 6 sits at T2 only after F5 moves to T1,
    # which first needs F4 to move from T1 to T3.
    tabs = tables(3)
    parts = [part("F1", 1), part("F2", 1), part("F3", 5), part("F4", 2),
             part("F5", 3), part("F6", 4), part("F7", 4), part("F8", 4), part("Late", 6)]
    before = {"F1": "T1", "F2": "T1", "F3": "T1", "F4": "T1",
              "F5": "T2", "F6": "T2", "F7": "T3", "F8": "T3"}
    plan = greedy_replan(parts, tabs, {}, before, [])
    check_hard_rules(plan, parts, tabs)
    assert plan["Late"] == "T2"
    assert guests_moved(plan, before, parts) == 5


def test_respects_keep_apart_wheelchairs_and_pins():
    tabs = tables(3)
    parts = [part("A", 4, wc=1), part("B", 4), part("Foe", 3), part("C", 2, pin="T3"),
             part("Late", 4, wc=1, keep_apart=["Foe"])]
    before = {"A": "T1", "B": "T2", "Foe": "T2", "C": "T3"}
    feuds = [("Foe", "Late")]
    plan = greedy_replan(parts, tabs, {}, before, feuds)
    check_hard_rules(plan, parts, tabs, feuds)
    # T1's wheelchair spot is taken and T2 has the feud, so Late goes to T3 with the pinned C.
    assert plan["Late"] == "T3" and plan["C"] == "T3"


def test_leaves_the_family_unseated_when_nothing_works():
    tabs = tables(1)
    parts = [part("A", 5, pin="T1"), part("B", 5, pin="T1"), part("Late", 3)]
    before = {"A": "T1", "B": "T1"}
    plan = greedy_replan(parts, tabs, {}, before, [])
    assert plan["Late"] is None and plan["A"] == plan["B"] == "T1"


def _sample_wedding():
    def names(cell):
        return [n.strip() for n in (cell or "").split(";") if n.strip()]
    with open(os.path.join(ROOT, "frontend/public/sample-wedding.csv"), newline="") as fh:
        families = [{"name": r["family"].strip(), "size": int(r["size"]), "elders": int(r["elders"]),
                     "wheelchairs": int(r["wheelchairs"]), "sit_with": names(r["sit_with"]),
                     "keep_apart": names(r["keep_apart"])} for r in csv.DictReader(fh)]
    with open(os.path.join(ROOT, "frontend/public/sample-floor.json")) as fh:
        floor = json.load(fh)
    return families, floor


def test_replan_cut_short_still_seats_the_late_family():
    """Before EXP-8, a re-plan stopped early often left the late family unseated
    or reshuffled dozens of guests. It now starts from the greedy plan, so even a
    1 s search seats the family and moves only a few guests."""
    families, floor = _sample_wedding()
    with open(os.path.join(os.path.dirname(__file__), "data", "sample_published_plan.json")) as fh:
        published = json.load(fh)["seats"]
    late = {"name": "Kapoor", "size": 6, "elders": 1, "wheelchairs": 0, "sit_with": [], "keep_apart": []}
    plan = solve({"families": families + [late], "floor": floor, "time_limit": 1,
                  "baseline": {"seats": published}})
    assert "Kapoor" in plan["seats"] and not plan["unseated"]
    size = {p["name"]: p["size"] for p in split_families(families, floor["tables"])}
    assert sum(size[m["name"]] for m in plan["moved"]) <= 15
