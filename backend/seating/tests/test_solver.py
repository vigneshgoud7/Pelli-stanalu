"""Solver tests mapped to docs/build-plan.md "Solver tests to write" (1-14).

Fixtures are small and deterministic. Floor: 10 tables of 10 seats on a 2x5 grid,
one door top-left area, one heater bottom-right area.
"""
import csv
import os
import pytest

from backend.seating import solve
from backend.seating.warmth import rate_tables


def make_floor(n_tables=10, seats=10, wc=1, rows=2, cols=5,
               doors=None, heaters=None):
    tables = []
    for i in range(n_tables):
        tables.append({"id": f"T{i+1}", "row": i // cols, "col": i % cols,
                       "seats": seats, "wheelchair_spots": wc})
    return {
        "tables": tables,
        "doors": doors if doors is not None else [{"row": 0, "col": 0}],
        "heaters": heaters if heaters is not None else [{"row": 3, "col": 4}],
    }


def fam(name, size, elders=0, wc=0, sit_with=None, keep_apart=None, pin=None):
    f = {"name": name, "size": size, "elders": elders, "wheelchairs": wc,
         "sit_with": sit_with or [], "keep_apart": keep_apart or []}
    if pin:
        f["pinned_table"] = pin
    return f


def run(families, floor=None, baseline=None, **kw):
    payload = {"families": families, "floor": floor or make_floor(),
               "time_limit": kw.pop("time_limit", 10), "seed": kw.pop("seed", 42)}
    if baseline:
        payload["baseline"] = baseline
    payload.update(kw)
    return solve(payload)


# --- test 1: every family at one table or unseated, never both/neither ---------
def test_every_family_seated_xor_unseated():
    fams = [fam(f"F{i}", 3) for i in range(15)]
    plan = run(fams, make_floor(n_tables=4))  # too few tables -> some unseated
    for f in fams:
        n = f["name"]
        seated = n in plan["seats"]
        unseated = n in plan["unseated"]
        assert seated != unseated, f"{n} both/neither"
    assert plan["unseated"], "expected some unseated with only 4 tables"


# --- test 2: no table exceeds seats or wheelchair spots -------------------------
def test_table_capacity_respected():
    fams = [fam(f"F{i}", 4, wc=1 if i % 2 else 0) for i in range(10)]
    floor = make_floor(n_tables=4, seats=10, wc=2)
    plan = run(fams, floor)
    fam_size = {f["name"]: f["size"] for f in fams}
    fam_wc = {f["name"]: f["wheelchairs"] for f in fams}
    used = {}
    used_wc = {}
    for name, tid in plan["seats"].items():
        used[tid] = used.get(tid, 0) + fam_size[name]
        used_wc[tid] = used_wc.get(tid, 0) + fam_wc[name]
    for t in floor["tables"]:
        assert used.get(t["id"], 0) <= t["seats"]
        assert used_wc.get(t["id"], 0) <= t["wheelchair_spots"]


# --- test 3: keep-apart never shares a table ------------------------------------
def test_keep_apart_never_share():
    fams = [fam("UncleA", 4, keep_apart=["UncleB"]),
            fam("UncleB", 4, keep_apart=["UncleA"]),
            fam("Other", 4)]
    plan = run(fams, make_floor(n_tables=2, seats=10))
    if "UncleA" in plan["seats"] and "UncleB" in plan["seats"]:
        assert plan["seats"]["UncleA"] != plan["seats"]["UncleB"]


# --- test 4: pinned family stays -------------------------------------------------
def test_pinned_family_stays():
    fams = [fam("Pinned", 3, pin="T3"), fam("Free", 3)]
    plan = run(fams)
    assert plan["seats"]["Pinned"] == "T3"


# --- test 5: elder gets warm/OK table when room ----------------------------------
def test_elder_not_draughty_when_warm_available():
    floor = make_floor(n_tables=4, seats=10,
                       doors=[{"row": 0, "col": 0}],
                       heaters=[{"row": 1, "col": 4}])
    # T1 (0,0): door<=2, heater far -> draughty. T4 (0,3): heater<=2, door>2 -> warm.
    ratings = rate_tables(floor)
    warm_tables = [tid for tid, w in ratings.items() if w == "warm"]
    assert warm_tables, "fixture needs at least one warm table"
    fams = [fam("ElderFam", 2, elders=2)] + [fam(f"F{i}", 3) for i in range(3)]
    plan = run(fams, floor)
    seat = plan["seats"]["ElderFam"]
    assert ratings[seat] != "draughty"


# --- test 6: family bigger than any table is split and fully seated --------------
def test_giant_family_split_and_seated():
    floor = make_floor(n_tables=4, seats=5)  # max table = 5
    fams = [fam("Giant", 12), fam("Small", 3)]
    plan = run(fams, floor)
    parts = [n for n in plan["seats"] if n.startswith("Giant (")]
    assert len(parts) >= 3, f"expected >=3 parts, got {parts}"
    assert "Small" in plan["seats"]
    assert not plan["unseated"]


# --- test 7: shortage reasons name what is short ---------------------------------
def test_unseated_reason_names_shortage():
    # Wheelchair shortage: seats free but zero wheelchair spots
    floor = make_floor(n_tables=1, seats=10, wc=0)
    fams = [fam("WCfam", 3, wc=2)]
    plan = run(fams, floor)
    assert any(n.startswith("WCfam") for n in plan["unseated"])
    reason = next(c["reason"] for c in plan["compromises"]
                  if c["name"].startswith("WCfam"))
    assert "wheelchair" in reason.lower()

    # Seat shortage: two families of 3, one table of 3
    floor2 = make_floor(n_tables=1, seats=3, wc=1)
    fams2 = [fam("A", 3), fam("B", 3)]
    plan2 = run(fams2, floor2)
    unseated_name = plan2["unseated"][0]
    reason2 = next(c["reason"] for c in plan2["compromises"]
                   if c["name"] == unseated_name)
    assert "seat" in reason2.lower()


def test_unseated_reason_when_wheelchair_spots_are_spread_across_tables():
    floor = make_floor(n_tables=3, seats=10, wc=2)
    plan = run([fam("Wheelchair family", 5, wc=5)], floor)

    assert plan["unseated"] == ["Wheelchair family"]
    assert plan["compromises"] == [{
        "name": "Wheelchair family",
        "reason": "no table with enough free seats has enough wheelchair spots for this family",
    }]


# --- test 8: re-solve with no changes moves nobody --------------------------------
def test_resolve_no_changes_moves_nobody():
    fams = [fam(f"F{i}", 3, elders=i % 4 == 0) for i in range(12)]
    floor = make_floor()
    p1 = run(fams, floor)
    p2 = run(fams, floor, baseline={"seats": p1["seats"]})
    assert p2["moved"] == [], f"unexpected moves: {p2['moved']}"
    assert p2["seats"] == p1["seats"]


# --- test 9: late family that fits spare seats moves nobody ------------------------
def test_late_family_fitting_moves_nobody():
    floor = make_floor(n_tables=4, seats=10)  # 40 seats
    fams = [fam(f"F{i}", 3) for i in range(10)]  # 30 guests, 10 spare
    p1 = run(fams, floor)
    fams2 = fams + [fam("Late", 4)]
    p2 = run(fams2, floor, baseline={"seats": p1["seats"]})
    assert "Late" in p2["seats"]
    assert p2["moved"] == [], f"unexpected moves: {p2['moved']}"


# --- test 10: late family that doesn't fit moves fewer than from scratch ------------
def test_late_family_no_room_minimal_moves():
    floor = make_floor(n_tables=3, seats=10)  # 30 seats
    fams = [fam(f"F{i}", 5) for i in range(6)]  # 30 guests, full
    p1 = run(fams, floor)
    assert len(p1["seats"]) == 6
    fams2 = fams + [fam("Late", 6)]
    p2 = run(fams2, floor, baseline={"seats": p1["seats"]})
    # from-scratch comparison: solve same input with no baseline
    p3 = run(fams2, floor)
    moved_with_baseline = len(p2["moved"])
    # count "moves" vs p1 seats as a proxy for disruption from scratch
    seats3 = p3["seats"]
    changed_scratch = sum(1 for n, t in seats3.items()
                          if n in p1["seats"] and p1["seats"][n] != t)
    assert moved_with_baseline < changed_scratch or moved_with_baseline <= 2, \
        f"baseline moves={moved_with_baseline}, scratch changed={changed_scratch}"


# --- test 11: after cancellation, moves only when they remove a bigger penalty ------
def test_cancellation_minimal_rearrangement():
    # Baseline: elder stuck at draughty table; cancel a family elsewhere frees a
    # warm table -> at most the elder (and maybe one other) should move.
    floor = make_floor(n_tables=4, seats=10,
                       doors=[{"row": 0, "col": 0}],
                       heaters=[{"row": 1, "col": 3}])
    ratings = rate_tables(floor)
    draughty = next(t for t, w in ratings.items() if w == "draughty")
    warm = next(t for t, w in ratings.items() if w == "warm")
    fams = [fam("ElderFam", 4, elders=2, pin=draughty),
            fam("Blocker", 8, pin=warm),
            fam("CancelMe", 4), fam("Stayer", 4)]
    p1 = run(fams, floor)
    # cancel CancelMe -> re-plan
    fams2 = [f for f in fams if f["name"] != "CancelMe"]
    p2 = run(fams2, floor, baseline={"seats": p1["seats"]})
    # pinned families cannot move; others should barely move
    movable = [m for m in p2["moved"] if m["name"] not in ("ElderFam", "Blocker")]
    assert len(movable) <= 1, f"too many moved: {p2['moved']}"


# --- test 12: timeout -> best_found, not optimal ------------------------------------
def test_timeout_reports_best_found():
    # Big instance + tiny limit -> cannot prove optimal
    fams = [fam(f"F{i}", 2, sit_with=[f"F{(i+1)%60}"] if i % 3 == 0 else None,
                keep_apart=[f"F{(i+7)%60}"] if i % 5 == 0 else None)
            for i in range(60)]
    plan = run(fams, make_floor(n_tables=15, seats=10), time_limit=0.01)
    assert plan["status"] == "best_found"


# --- test 13: split wishes + draughty elders appear in compromises -------------------
def test_compromises_listed():
    floor = make_floor(n_tables=2, seats=4,  # tiny tables force splits/unseated
                       doors=[{"row": 0, "col": 0}],
                       heaters=[{"row": 3, "col": 4}])
    fams = [fam("WishA", 3, sit_with=["WishB"]),
            fam("WishB", 3),
            fam("ElderFam", 2, elders=2)]
    plan = run(fams, floor, time_limit=5)
    names = {c["name"] for c in plan["compromises"]}
    # at least the sit-together wish or an unseated reason must appear
    assert plan["compromises"], "expected compromises on a tight instance"
    assert any("Wish" in n for n in names) or plan["unseated"]


# --- test 14: conflicting pins never return no plan ----------------------------------
def test_conflicting_pins_still_return_plan():
    # Two pinned feuding families forced to the same table -> infeasible pins.
    fams = [fam("PinA", 3, pin="T1", keep_apart=["PinB"]),
            fam("PinB", 3, pin="T1", keep_apart=["PinA"]),
            fam("Free", 3)]
    plan = run(fams, make_floor(n_tables=3))
    assert plan["status"] in ("optimal", "best_found")
    assert isinstance(plan["seats"], dict)
    # pin violations must be reported as compromises
    assert any("pin" in c["reason"].lower() for c in plan["compromises"])


# --- scale smoke: ~120 families -----------------------------------------------------
def test_large_wedding_smoke():
    csv_path = os.path.join(os.path.dirname(__file__), "..", "..", "..",
                            "test-data", "large-120f.csv")
    if not os.path.exists(csv_path):
        pytest.skip("test-data CSV not present")
    fams = []
    with open(csv_path) as f:
        for row in csv.DictReader(f):
            fams.append({
                "name": row["family"], "size": int(row["size"]),
                "elders": int(row["elders"]), "wheelchairs": int(row["wheelchairs"]),
                "sit_with": [s for s in row["sit_with"].split(";") if s],
                "keep_apart": [s for s in row["keep_apart"].split(";") if s],
            })
    # 42 tables of 10 = 420 seats for ~405 guests: tight but feasible-ish
    floor = make_floor(n_tables=42, seats=10, wc=2, rows=7, cols=6,
                       doors=[{"row": 0, "col": 0}, {"row": 0, "col": 5}],
                       heaters=[{"row": 6, "col": 0}, {"row": 6, "col": 5}])
    import time
    t0 = time.time()
    plan = run(fams, floor, time_limit=10)
    elapsed = time.time() - t0
    assert plan["status"] in ("optimal", "best_found")
    seated = len(plan["seats"])
    assert seated > 0
    assert len(plan["unseated"]) == 0
    print(f"\nlarge smoke: {seated} parts seated, {len(plan['unseated'])} unseated, "
          f"{len(plan['moved'])} moved, {elapsed:.1f}s, status={plan['status']}")


def test_invalid_or_undersized_pin_reported_in_compromises():
    # Non-existent pinned table
    fams1 = [fam("GhostPin", 3, pin="T999"), fam("Other", 3)]
    plan1 = run(fams1, make_floor(n_tables=2, seats=6))
    assert any("pin" in c["reason"].lower() and "ignored" in c["reason"].lower()
               for c in plan1["compromises"])

    # Undersized pinned table (family size 6 pinned to a 4-seat table)
    fams2 = [fam("BigPin", 6, pin="T1"), fam("Small", 2)]
    floor2 = {
        "tables": [
            {"id": "T1", "row": 0, "col": 0, "seats": 4, "wheelchair_spots": 1},
            {"id": "T2", "row": 0, "col": 1, "seats": 8, "wheelchair_spots": 1},
        ],
        "doors": [{"row": 0, "col": 0}],
        "heaters": [{"row": 3, "col": 4}],
    }
    plan2 = run(fams2, floor2)
    assert any("pin" in c["reason"].lower() and "ignored" in c["reason"].lower()
               for c in plan2["compromises"])


def test_split_family_baseline_tracks_moves():
    floor = make_floor(n_tables=3, seats=6)
    fams1 = [fam("Grower", 4), fam("Bystander", 4)]
    p1 = run(fams1, floor)
    orig_table = p1["seats"]["Grower"]

    fams2 = [fam("Grower", 10), fam("Bystander", 4)]
    p2 = run(fams2, floor, baseline={"seats": p1["seats"]})
    grower_parts = [n for n in p2["seats"] if n.startswith("Grower (")]
    assert len(grower_parts) == 2
    moved_names = {m["name"] for m in p2["moved"]}
    moved_grower = [m for m in p2["moved"] if m["name"].startswith("Grower")]
    assert len(moved_grower) >= 1
    for part in grower_parts:
        if p2["seats"][part] == orig_table:
            assert part not in moved_names


def test_adjacent_feud_reported_in_compromises():
    floor = {
        "tables": [
            {"id": "T1", "row": 0, "col": 0, "seats": 5, "wheelchair_spots": 1},
            {"id": "T2", "row": 0, "col": 1, "seats": 5, "wheelchair_spots": 1},
        ],
        "doors": [{"row": 3, "col": 3}],
        "heaters": [{"row": 3, "col": 4}],
    }
    fams = [
        fam("FeudA", 4, keep_apart=["FeudB"]),
        fam("FeudB", 4, keep_apart=["FeudA"]),
    ]
    plan = run(fams, floor)
    assert plan["seats"]["FeudA"] != plan["seats"]["FeudB"]
    assert any(
        "adjacent" in c["reason"].lower()
        and ("FeudA" in c["name"] or "FeudA" in c["reason"])
        and ("FeudB" in c["name"] or "FeudB" in c["reason"])
        for c in plan["compromises"]
    )


def test_unseated_sit_with_reported_in_compromises():
    floor = make_floor(n_tables=1, seats=4)
    fams = [fam("WishA", 4, sit_with=["WishB"]), fam("WishB", 4)]
    plan = run(fams, floor)
    assert len(plan["unseated"]) == 1
    assert any("sit-together wish not met" in c["reason"].lower()
               for c in plan["compromises"])


# --- search threads do not depend on the machine (EXP-5) ------------------------
def test_search_threads_do_not_follow_the_cpu_count(monkeypatch):
    from backend.seating import solver as module
    used = []

    class Recorder(module.cp_model.CpSolver):
        def Solve(self, model, *args):
            used.append(self.parameters.num_workers)
            return super().Solve(model, *args)

    monkeypatch.setattr(os, "cpu_count", lambda: 2)  # what Lambda reports
    monkeypatch.setattr(module.cp_model, "CpSolver", Recorder)
    assert run([fam("A", 4)])["seats"]
    assert used == [8]
