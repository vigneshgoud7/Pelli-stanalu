"""Solver Lambda (container image): the solve step of the Step Functions run.

Reads the saved guests and floor plan, adds the published plan as the baseline
so a re-plan moves few people, solves, and saves the plan on the run item. Any
exception is left to Step Functions, which marks the run as failed.
"""

import logging
import os
import time
from decimal import Decimal

import boto3

from backend.api.cache import cache_key_item, extract_cacheable_result, solve_cache_key
from backend.seating import solve

log = logging.getLogger(__name__)

dynamodb = boto3.resource("dynamodb")
table = dynamodb.Table(os.environ["TABLE_NAME"])
SOLVE_SECONDS = float(os.environ.get("SOLVE_SECONDS", "10"))


def _plain(value):
    """DynamoDB returns numbers as Decimal; the solver wants int."""
    if isinstance(value, list):
        return [_plain(v) for v in value]
    if isinstance(value, dict):
        return {k: _plain(v) for k, v in value.items()}
    if isinstance(value, Decimal):
        return int(value)
    return value


def _get(event_id, sort_key):
    # Consistent read: the client saves the guests and starts a solve right after.
    key = {"PK": f"EVENT#{event_id}", "SK": sort_key}
    return _plain(table.get_item(Key=key, ConsistentRead=True).get("Item"))


def _published_seats(event_id, meta):
    run_id = meta.get("published_run")
    if not run_id:
        return None
    run = _get(event_id, f"RUN#{run_id}")
    # Without its baseline a re-plan would quietly move everyone, so fail instead.
    if not run or not run.get("plan"):
        raise RuntimeError(f"Published run {run_id} has no plan")
    return run["plan"]["seats"]


def handler(event, context):
    event_id = event["event_id"]
    run_id = event["run_id"]

    meta = _get(event_id, "META")
    if not meta:
        raise RuntimeError("Event not found")

    run = _get(event_id, f"RUN#{run_id}")
    draft = run.get("draft") if run else None
    inputs = draft or meta
    move_weight = event.get("move_weight", 100)
    baseline_meta = {"published_run": run["baseline_run"]} if draft else meta
    baseline_seats = _published_seats(event_id, baseline_meta)
    result = solve({
        "families": inputs["families"],
        "floor": inputs["floor"],
        "baseline": {"seats": baseline_seats},
        "move_weight": move_weight,
        "time_limit": SOLVE_SECONDS,
    })
    plan = {"id": run_id, "published": False, **result}

    table.update_item(
        Key={"PK": f"EVENT#{event_id}", "SK": f"RUN#{run_id}"},
        UpdateExpression="SET #s = :s, #p = :p REMOVE #e",
        ExpressionAttributeNames={"#s": "status", "#p": "plan", "#e": "error"},
        ExpressionAttributeValues={":s": "done", ":p": plan},
    )

    cacheable = extract_cacheable_result(result)
    if cacheable is not None and not draft:
        try:
            digest = solve_cache_key(meta["families"], meta["floor"], baseline_seats, move_weight)
            table.put_item(
                Item={**cache_key_item(digest), "result": cacheable, "updated_at": int(time.time())}
            )
        except Exception:
            log.warning("Failed to store solve result in cache", exc_info=True)
    # Step Functions shows this in the console: a summary, no guest names.
    return {
        "run": run_id,
        "status": plan["status"],
        "seated": len(plan["seats"]),
        "unseated": len(plan["unseated"]),
        "moved": len(plan["moved"]),
    }
