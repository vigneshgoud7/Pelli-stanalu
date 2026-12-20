"""Per-(family, table) cost matrix.

Everything that depends only on (family, table) is a plain number here:
elder warmth penalties and the move surcharge vs the published baseline.
Pair terms (sit-together, adjacent feuds) and the unseated cost are handled
in solver.py because they are not simple cell costs.
"""
from __future__ import annotations

from .warmth import DRAUGHTY, OK

UNSEATED_PER_PERSON = 100_000
ELDER_AT_DRAUGHTY = 1_000   # per elder
ELDER_AT_OK = 100           # per elder; elders compete for warm tables
DEFAULT_MOVE_WEIGHT = 100   # per person moved away from the published plan


def unseated_cost(part: dict) -> int:
    return UNSEATED_PER_PERSON * int(part.get("size", 0))


def baseline_table_for(part: dict, baseline_seats: dict[str, str]) -> str | None:
    """Resolve a part's baseline table across split/unsplit transitions."""
    if not baseline_seats:
        return None
    if part["name"] in baseline_seats:
        return baseline_seats[part["name"]]
    orig = part.get("orig", part["name"])
    if orig in baseline_seats:
        return baseline_seats[orig]
    # Family was previously split and is now unsplit: prefer "(1/" if present.
    prefix = f"{orig} ("
    first_match = None
    for k, v in baseline_seats.items():
        if k.startswith(prefix):
            if k.startswith(f"{orig} (1/"):
                return v
            if first_match is None:
                first_match = v
    return first_match


def build_cost_matrix(
    parts: list[dict],
    tables: list[dict],
    warmth: dict[str, str],
    baseline_seats: dict[str, str] | None = None,
    move_weight: int = DEFAULT_MOVE_WEIGHT,
) -> dict[tuple[str, str], int]:
    """Return {(part_name, table_id): cost} plus unseated costs via helper.

    Costs:
      - elder at draughty table: ELDER_AT_DRAUGHTY per elder
      - elder at OK table:       ELDER_AT_OK per elder
      - moved vs baseline:       move_weight per person (only if the part had a
                                 baseline seat at a different table)
    """
    baseline_seats = baseline_seats or {}
    costs: dict[tuple[str, str], int] = {}
    for p in parts:
        elders = int(p.get("elders", 0))
        base_table = baseline_table_for(p, baseline_seats)
        for t in tables:
            tid = t["id"]
            c = 0
            w = warmth.get(tid, OK)
            if elders:
                if w == DRAUGHTY:
                    c += ELDER_AT_DRAUGHTY * elders
                elif w == OK:
                    c += ELDER_AT_OK * elders
            if base_table is not None and base_table != tid:
                c += move_weight * int(p.get("size", 0))
            costs[(p["name"], tid)] = c
    return costs
