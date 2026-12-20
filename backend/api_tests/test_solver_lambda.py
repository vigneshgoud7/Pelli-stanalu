"""The solver Lambda: reads the event from DynamoDB, solves, saves the plan."""

import pytest

FLOOR = {
    "tables": [{"id": f"T{i + 1}", "row": 0, "col": i, "seats": 10, "wheelchair_spots": 1} for i in range(3)],
    "doors": [],
    "heaters": [],
}


def fam(name, size, **extra):
    return {"name": name, "size": size, "elders": 0, "wheelchairs": 0, "sit_with": [], "keep_apart": [], **extra}


def save(call, event_id, families):
    assert call("PUT /events/{id}", {"families": families, "floor": FLOOR}, id=event_id)[0] == 200


def solve(call, solver, event_id):
    """Start a run through the API and do what Step Functions would do with it."""
    run = call("POST /events/{id}/solve", {}, id=event_id)[1]["run"]
    summary = solver.handler({"event_id": event_id, "run_id": run, "move_weight": 100}, None)
    body = call("GET /events/{id}/runs/{run}", id=event_id, run=run)[1]
    assert body["status"] == "done"
    return run, body["plan"], summary


@pytest.fixture
def event_id(call):
    return call("POST /events")[1]["event_id"]


def test_seats_the_saved_families_and_follows_the_rules(call, solver, event_id):
    save(call, event_id, [fam("Sharma", 6, keep_apart=["Kapoor"]), fam("Verma", 4, sit_with=["Sharma"]),
                          fam("Kapoor", 4), fam("Iyer", 5, pinned_table="T3")])
    _, plan, summary = solve(call, solver, event_id)
    assert set(plan["seats"]) == {"Sharma", "Verma", "Kapoor", "Iyer"}
    assert plan["seats"]["Sharma"] == plan["seats"]["Verma"] != plan["seats"]["Kapoor"]
    assert plan["seats"]["Iyer"] == "T3"
    assert plan["unseated"] == [] and plan["moved"] == []
    assert summary["seated"] == 4 and summary["unseated"] == 0


def test_family_that_does_not_fit_is_unseated_with_a_reason(call, solver, event_id):
    save(call, event_id, [fam(f"F{i}", 8) for i in range(4)])  # 3 tables
    _, plan, _ = solve(call, solver, event_id)
    assert len(plan["unseated"]) == 1
    assert {"name": plan["unseated"][0], "reason": "not enough seats left"} in plan["compromises"]


def test_replan_starts_from_the_published_plan(call, solver, event_id):
    families = [fam("A", 6), fam("B", 4), fam("C", 5), fam("D", 3), fam("E", 7)]
    save(call, event_id, families)
    run, first, _ = solve(call, solver, event_id)
    assert call("POST /events/{id}/publish", {"run": run}, id=event_id)[0] == 200

    save(call, event_id, families + [fam("Late", 5)])  # 30 guests for 30 seats
    _, second, _ = solve(call, solver, event_id)
    changed = {n for n, t in first["seats"].items() if second["seats"][n] != t}
    assert second["unseated"] == [] and "Late" in second["seats"]
    assert {m["name"] for m in second["moved"]} == changed
    for m in second["moved"]:
        assert (m["from"], m["to"]) == (first["seats"][m["name"]], second["seats"][m["name"]])


def test_baseline_and_move_weight_reach_the_solver(call, solver, event_id, monkeypatch):
    save(call, event_id, [fam("A", 6), fam("B", 4)])
    run, first, _ = solve(call, solver, event_id)
    call("POST /events/{id}/publish", {"run": run}, id=event_id)

    seen = {}
    monkeypatch.setattr(solver, "solve", lambda payload: seen.update(payload) or first)
    solver.handler({"event_id": event_id, "run_id": run, "move_weight": 7}, None)
    assert seen["baseline"] == {"seats": first["seats"]}
    assert seen["move_weight"] == 7 and seen["time_limit"] == 5
    assert all(type(f["size"]) is int for f in seen["families"])


def test_preview_keeps_baseline_until_published(call, solver, event_id, monkeypatch):
    families = [fam("A", 6), fam("B", 4)]
    save(call, event_id, families)
    baseline, first, _ = solve(call, solver, event_id)
    assert call("POST /events/{id}/publish", {"run": baseline}, id=event_id)[0] == 200
    draft = {"families": families + [fam("Late", 3)], "floor": {**FLOOR, "heaters": [{"row": 1, "col": 1}]}}
    status, response = call("POST /events/{id}/solve", {"draft": draft, "move_weight": 42}, id=event_id)
    assert status == 202 and response["draft"] is True
    run = response["run"]
    seen = {}
    real_solve = solver.solve
    monkeypatch.setattr(solver, "solve", lambda payload: seen.update(payload) or real_solve(payload))
    solver.handler({"event_id": event_id, "run_id": run, "move_weight": 42}, None)
    assert seen["families"] == draft["families"] and seen["floor"] == draft["floor"]
    assert seen["baseline"] == {"seats": first["seats"]} and seen["move_weight"] == 42
    _, event = call("GET /events/{id}", id=event_id)
    assert event["families"] == families and event["floor"] == FLOOR and event["published_run"] == baseline
    assert call("POST /events/{id}/publish", {"run": run}, id=event_id)[0] == 200
    _, event = call("GET /events/{id}", id=event_id)
    assert event["families"] == draft["families"] and event["floor"] == draft["floor"]
    assert event["published_run"] == run


def test_preview_requires_a_valid_draft_and_unchanged_baseline(call, solver, event_id):
    families = [fam("A", 6)]
    save(call, event_id, families)
    draft = {"families": families + [fam("Late", 2)], "floor": FLOOR}
    assert call("POST /events/{id}/solve", {"draft": draft}, id=event_id)[0] == 409
    baseline, _, _ = solve(call, solver, event_id)
    call("POST /events/{id}/publish", {"run": baseline}, id=event_id)
    assert call("POST /events/{id}/solve", {"draft": {"families": [], "floor": FLOOR}}, id=event_id)[0] == 400
    assert call("POST /events/{id}/solve", {"draft": "bad"}, id=event_id)[0] == 400
    preview = call("POST /events/{id}/solve", {"draft": draft}, id=event_id)[1]["run"]
    solver.handler({"event_id": event_id, "run_id": preview}, None)
    replacement, _, _ = solve(call, solver, event_id)
    call("POST /events/{id}/publish", {"run": replacement}, id=event_id)
    assert call("POST /events/{id}/publish", {"run": preview}, id=event_id)[0] == 409
    assert call("GET /events/{id}", id=event_id)[1]["families"] == families


def test_preview_without_a_table_does_not_change_the_published_event(call, solver, event_id):
    families = [fam("A", 6), fam("B", 5), fam("C", 4)]
    save(call, event_id, families)
    baseline, first, _ = solve(call, solver, event_id)
    call("POST /events/{id}/publish", {"run": baseline}, id=event_id)
    removed = first["seats"]["A"]
    draft_floor = {**FLOOR, "tables": [t for t in FLOOR["tables"] if t["id"] != removed]}
    run = call("POST /events/{id}/solve", {"draft": {"families": families, "floor": draft_floor}}, id=event_id)[1]["run"]
    solver.handler({"event_id": event_id, "run_id": run}, None)
    plan = call("GET /events/{id}/runs/{run}", id=event_id, run=run)[1]["plan"]
    assert removed not in plan["seats"].values()
    assert call("GET /events/{id}", id=event_id)[1]["published_run"] == baseline


def test_failures_are_raised_for_step_functions_to_catch(call, solver, event_id):
    with pytest.raises(RuntimeError, match="Event not found"):
        solver.handler({"event_id": "0" * 32, "run_id": "1" * 16}, None)

    save(call, event_id, [fam("A", 6)])
    run, _, _ = solve(call, solver, event_id)
    call("POST /events/{id}/publish", {"run": run}, id=event_id)
    solver.table.delete_item(Key={"PK": f"EVENT#{event_id}", "SK": f"RUN#{run}"})
    with pytest.raises(RuntimeError, match="has no plan"):
        solver.handler({"event_id": event_id, "run_id": run}, None)


def test_second_solve_hits_dynamodb_cache_and_still_supports_publish_and_replan(call, app, solver, event_id):
    families = [fam("A", 6), fam("B", 4), fam("C", 5), fam("D", 3), fam("E", 7)]
    save(call, event_id, families)
    _, first, _ = solve(call, solver, event_id)

    # Fresh event with the same families (in reversed order) and floor hits the DynamoDB cache.
    ev2 = call("POST /events")[1]["event_id"]
    save(call, ev2, list(reversed(families)))
    before_execs = len(app.sfn.list_executions(stateMachineArn=app.STATE_MACHINE_ARN)["executions"])
    status, start_body = call("POST /events/{id}/solve", {}, id=ev2)
    assert status == 202 and start_body.get("cached") is True
    after_execs = len(app.sfn.list_executions(stateMachineArn=app.STATE_MACHINE_ARN)["executions"])
    assert after_execs == before_execs  # no Step Functions execution started

    run2 = start_body["run"]
    _, run_body = call("GET /events/{id}/runs/{run}", id=ev2, run=run2)
    assert run_body["status"] == "done" and run_body.get("cached") is True
    plan2 = run_body["plan"]
    assert set(plan2) == {"id", "status", "published", "seats", "unseated", "compromises", "moved"}
    assert plan2["id"] == run2 and plan2["seats"] == first["seats"]

    # Publishing the cached run and then adding a late family still runs a real baseline re-plan.
    assert call("POST /events/{id}/publish", {"run": run2}, id=ev2)[0] == 200
    save(call, ev2, families + [fam("Late", 5)])
    _, replan_start = call("POST /events/{id}/solve", {}, id=ev2)
    assert replan_start.get("cached") is not True
    solver.handler({"event_id": ev2, "run_id": replan_start["run"], "move_weight": 100}, None)
    replan = call("GET /events/{id}/runs/{run}", id=ev2, run=replan_start["run"])[1]["plan"]
    assert replan["unseated"] == [] and "Late" in replan["seats"]
    changed = {n for n, t in plan2["seats"].items() if replan["seats"][n] != t}
    assert {m["name"] for m in replan["moved"]} == changed


def test_use_cache_false_and_floor_edits_bypass_cache(call, solver, event_id):
    families = [fam("A", 6), fam("B", 4)]
    save(call, event_id, families)
    solve(call, solver, event_id)

    # Explicit bypass starts a real run instead of reading cache.
    ev2 = call("POST /events")[1]["event_id"]
    save(call, ev2, families)
    status, body = call("POST /events/{id}/solve", {"use_cache": False}, id=ev2)
    assert status == 202 and body.get("cached") is not True
    assert call("GET /events/{id}/runs/{run}", id=ev2, run=body["run"])[1] == {"status": "running"}

    # Changing a heater on the floor plan misses the cache too.
    ev3 = call("POST /events")[1]["event_id"]
    custom_floor = {**FLOOR, "heaters": [{"row": 0, "col": 0}]}
    assert call("PUT /events/{id}", {"families": families, "floor": custom_floor}, id=ev3)[0] == 200
    status, body3 = call("POST /events/{id}/solve", {}, id=ev3)
    assert status == 202 and body3.get("cached") is not True
    assert call("GET /events/{id}/runs/{run}", id=ev3, run=body3["run"])[1] == {"status": "running"}
