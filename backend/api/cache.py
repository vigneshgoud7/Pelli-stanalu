"""Deterministic DynamoDB cache keys for seating solves.

Shared by both the API Lambda (reads cached plans on POST /events/{id}/solve)
and the solver container Lambda (writes solved plans after CP-SAT finishes).
"""

import hashlib
import json

CACHE_VERSION = "v2"
RESULT_FIELDS = ("status", "seats", "unseated", "compromises", "moved")


def cache_key_item(digest: str) -> dict:
    return {"PK": f"CACHE#{CACHE_VERSION}", "SK": f"KEY#{digest}"}


def _canon_family(f: dict) -> dict:
    return {
        "name": str(f["name"]),
        "size": int(f["size"]),
        "elders": int(f.get("elders", 0)),
        "wheelchairs": int(f.get("wheelchairs", 0)),
        "sit_with": sorted(str(x) for x in f.get("sit_with", [])),
        "keep_apart": sorted(str(x) for x in f.get("keep_apart", [])),
        "pinned_table": str(f["pinned_table"]) if f.get("pinned_table") is not None else None,
    }


def _canon_floor(floor: dict) -> dict:
    tables = sorted(
        (
            {
                "id": str(t["id"]),
                "row": int(t["row"]),
                "col": int(t["col"]),
                "seats": int(t["seats"]),
                "wheelchair_spots": int(t.get("wheelchair_spots", 0)),
            }
            for t in floor.get("tables", [])
        ),
        key=lambda t: t["id"],
    )
    doors = sorted(
        ({"row": int(d["row"]), "col": int(d["col"])} for d in floor.get("doors", [])),
        key=lambda c: (c["row"], c["col"]),
    )
    heaters = sorted(
        ({"row": int(h["row"]), "col": int(h["col"])} for h in floor.get("heaters", [])),
        key=lambda c: (c["row"], c["col"]),
    )
    return {"tables": tables, "doors": doors, "heaters": heaters}


def solve_cache_key(families: list, floor: dict, baseline_seats, move_weight: int) -> str:
    """Return a SHA-256 hex digest uniquely identifying a solve input."""
    canon_families = sorted((_canon_family(f) for f in families), key=lambda f: f["name"])
    canon_baseline = (
        {str(k): str(v) for k, v in sorted(baseline_seats.items())}
        if isinstance(baseline_seats, dict) and baseline_seats
        else None
    )
    payload = {
        "v": CACHE_VERSION,
        "families": canon_families,
        "floor": _canon_floor(floor),
        "baseline": canon_baseline,
        "move_weight": int(move_weight),
    }
    raw = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def extract_cacheable_result(data) -> dict | None:
    """Return only the 5 solver result fields (never id/published), or None if incomplete."""
    if not isinstance(data, dict):
        return None
    if not all(field in data for field in RESULT_FIELDS):
        return None
    if not isinstance(data["seats"], dict):
        return None
    if not isinstance(data["unseated"], list) or not isinstance(data["compromises"], list) or not isinstance(data["moved"], list):
        return None
    return {field: data[field] for field in RESULT_FIELDS}
