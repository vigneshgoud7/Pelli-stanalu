import base64
import json
import time

import pytest

GOOD_FLOOR = {
    "tables": [
        {"id": "T1", "row": 0, "col": 0, "seats": 10, "wheelchair_spots": 2},
        {"id": "T2", "row": 0, "col": 3, "seats": 10, "wheelchair_spots": 0},
    ],
    "doors": [{"row": 0, "col": 5}],
    "heaters": [{"row": 1, "col": 0}],
}
GOOD_FAMILIES = [
    {"name": "Sharma", "size": 6, "elders": 2, "wheelchairs": 1, "sit_with": ["Verma"], "keep_apart": ["Kapoor"]},
    {"name": "Verma", "size": 4, "elders": 1, "wheelchairs": 0, "sit_with": ["Sharma"], "keep_apart": []},
    {"name": "Kapoor", "size": 5, "elders": 0, "wheelchairs": 0, "sit_with": [], "keep_apart": ["Sharma"],
     "pinned_table": "T2"},
]
GOOD_BODY = {"families": GOOD_FAMILIES, "floor": GOOD_FLOOR}


def new_event(call):
    status, body = call("POST /events")
    assert status == 201
    return body["event_id"]


def saved_event(call):
    event_id = new_event(call)
    status, _ = call("PUT /events/{id}", GOOD_BODY, id=event_id)
    assert status == 200
    return event_id


def test_new_event_id_is_128_bit_hex(call):
    ids = {new_event(call) for _ in range(5)}
    assert len(ids) == 5
    for event_id in ids:
        assert len(event_id) == 32 and int(event_id, 16) >= 0


def test_new_event_has_empty_floor_object(call):
    event_id = new_event(call)
    status, body = call("GET /events/{id}", id=event_id)
    assert status == 200
    assert body["families"] == []
    assert body["floor"] == {"tables": [], "doors": [], "heaters": []}
    assert body["published_run"] is None


def test_unknown_or_malformed_event_is_404(call):
    assert call("GET /events/{id}", id="0" * 32)[0] == 404
    assert call("GET /events/{id}", id="not-an-id")[0] == 404
    assert call("PUT /events/{id}", GOOD_BODY, id="0" * 32)[0] == 404


def test_save_then_load_round_trips_with_whole_numbers(call):
    event_id = saved_event(call)
    status, body = call("GET /events/{id}", id=event_id)
    assert status == 200
    assert body["families"] == GOOD_FAMILIES
    assert body["floor"] == GOOD_FLOOR
    assert body["families"][0]["size"] == 6  # a number, not "6"


def test_base64_body_is_accepted(app):
    event_id = json.loads(app.handler({"routeKey": "POST /events"}, None)["body"])["event_id"]
    raw = base64.b64encode(json.dumps(GOOD_BODY).encode()).decode()
    resp = app.handler({"routeKey": "PUT /events/{id}", "pathParameters": {"id": event_id},
                        "body": raw, "isBase64Encoded": True}, None)
    assert resp["statusCode"] == 200


@pytest.mark.parametrize("change, expected", [
    (lambda b: b["families"].append(dict(b["families"][0])), 'duplicate family name'),
    (lambda b: b["families"][1].update(sit_with=["Vermaa"]), "unknown name(s) in sit_with: Vermaa"),
    (lambda b: b["families"][1].update(elders=9), "exceed family size"),
    (lambda b: b["families"][1].update(size="4"), "size must be a whole number"),
    (lambda b: b["families"][2].update(pinned_table="T9"), 'pinned to table "T9"'),
    (lambda b: b["floor"]["tables"].append(dict(b["floor"]["tables"][0])), "duplicate table id"),
    (lambda b: b["floor"]["tables"][0].update(wheelchair_spots=11), "more wheelchair spots than seats"),
    (lambda b: b["floor"].update(tables=[]), "floor.tables must be a non-empty list"),
    (lambda b: b.update(families=[{**GOOD_FAMILIES[1], "name": f"F{i}"} for i in range(201)]),
     "Too many families"),
])
def test_bad_input_gets_400_naming_the_problem(call, change, expected):
    event_id = new_event(call)
    body = json.loads(json.dumps(GOOD_BODY))
    change(body)
    status, resp = call("PUT /events/{id}", body, id=event_id)
    assert status == 400
    assert any(expected in d for d in resp["details"]), resp


def test_invalid_json_is_400(call):
    event_id = new_event(call)
    assert call("PUT /events/{id}", "{not json", id=event_id)[0] == 400


def test_solve_needs_saved_guests_and_floor(call):
    event_id = new_event(call)
    status, body = call("POST /events/{id}/solve", {}, id=event_id)
    assert status == 400
    assert "guest list" in body["error"]


def test_solve_finishes_with_contract_shaped_plan(call, solver):
    event_id = saved_event(call)
    status, body = call("POST /events/{id}/solve", {}, id=event_id)
    assert status == 202
    run = body["run"]
    assert len(run) == 16

    assert call("GET /events/{id}/runs/{run}", id=event_id, run=run)[1] == {"status": "running"}

    solver.handler({"event_id": event_id, "run_id": run, "move_weight": 100}, None)
    status, body = call("GET /events/{id}/runs/{run}", id=event_id, run=run)
    assert status == 200 and body["status"] == "done"
    plan = body["plan"]
    assert set(plan) == {"id", "status", "published", "seats", "unseated", "compromises", "moved"}
    assert plan["id"] == run and plan["status"] in ("optimal", "best_found")
    assert isinstance(plan["unseated"], list) and isinstance(plan["moved"], list)


def test_bad_move_weight_is_400(call):
    event_id = saved_event(call)
    assert call("POST /events/{id}/solve", {"move_weight": "lots"}, id=event_id)[0] == 400
    assert call("POST /events/{id}/solve", {"move_weight": -1}, id=event_id)[0] == 400


def test_bad_use_cache_is_400(call):
    event_id = saved_event(call)
    assert call("POST /events/{id}/solve", {"use_cache": "yes"}, id=event_id)[0] == 400
    assert call("POST /events/{id}/solve", {"use_cache": 1}, id=event_id)[0] == 400


def test_cache_key_is_deterministic_and_sensitive_to_changes():
    from decimal import Decimal
    from cache import solve_cache_key

    k1 = solve_cache_key(GOOD_FAMILIES, GOOD_FLOOR, None, 100)
    reordered_fams = list(reversed(GOOD_FAMILIES))
    reordered_floor = {
        "tables": list(reversed(GOOD_FLOOR["tables"])),
        "doors": list(GOOD_FLOOR["doors"]),
        "heaters": list(GOOD_FLOOR["heaters"]),
    }
    decimal_fams = [
        {**f, "size": Decimal(f["size"]), "elders": Decimal(f["elders"]), "wheelchairs": Decimal(f["wheelchairs"])}
        for f in reordered_fams
    ]
    assert solve_cache_key(decimal_fams, reordered_floor, None, 100) == k1

    moved_heater = {**GOOD_FLOOR, "heaters": [{"row": 2, "col": 2}]}
    assert solve_cache_key(GOOD_FAMILIES, moved_heater, None, 100) != k1
    assert solve_cache_key(GOOD_FAMILIES, GOOD_FLOOR, {"Sharma": "T1"}, 100) != k1
    assert solve_cache_key(GOOD_FAMILIES, GOOD_FLOOR, None, 250) != k1


def test_fourth_concurrent_solve_gets_429(call):
    event_id = saved_event(call)
    for _ in range(3):
        assert call("POST /events/{id}/solve", {}, id=event_id)[0] == 202
    status, body = call("POST /events/{id}/solve", {}, id=event_id)
    assert status == 429
    assert "Busy" in body["error"]


def test_stuck_run_is_reported_failed(call, app):
    event_id = saved_event(call)
    run = call("POST /events/{id}/solve", {}, id=event_id)[1]["run"]
    app.table.update_item(Key=app._run_key(event_id, run), UpdateExpression="SET started_at = :t",
                          ExpressionAttributeValues={":t": int(time.time()) - 600})
    status, body = call("GET /events/{id}/runs/{run}", id=event_id, run=run)
    assert status == 200
    assert body["status"] == "failed" and body["error"]


def test_unknown_run_is_404(call):
    event_id = saved_event(call)
    assert call("GET /events/{id}/runs/{run}", id=event_id, run="0" * 16)[0] == 404
    assert call("GET /events/{id}/runs/{run}", id=event_id, run="../META")[0] == 404


def test_publish_only_a_finished_run(call, solver):
    event_id = saved_event(call)
    run = call("POST /events/{id}/solve", {}, id=event_id)[1]["run"]
    assert call("POST /events/{id}/publish", {"run": run}, id=event_id)[0] == 409

    solver.handler({"event_id": event_id, "run_id": run}, None)
    status, body = call("POST /events/{id}/publish", {"run": run}, id=event_id)
    assert status == 200 and body == {"published_run": run}
    assert call("GET /events/{id}", id=event_id)[1]["published_run"] == run


def test_publish_rejects_missing_or_unknown_run(call):
    event_id = saved_event(call)
    assert call("POST /events/{id}/publish", {}, id=event_id)[0] == 400
    assert call("POST /events/{id}/publish", {"run": "f" * 16}, id=event_id)[0] == 404
