"""Table warmth rating from floor-plan geometry.

Distance is chess-king cells: max(|dRow|, |dCol|).
  draughty: a door within 2 and no heater within 2
  warm:     a heater within 2 and no door within 2
  ok:       everything else
"""

WARM, OK, DRAUGHTY = "warm", "ok", "draughty"


def _cheb(a: tuple[int, int], b: tuple[int, int]) -> int:
    return max(abs(a[0] - b[0]), abs(a[1] - b[1]))


def rate_tables(floor: dict) -> dict[str, str]:
    """Return {table_id: warmth} for every table in the floor plan."""
    doors = [(d["row"], d["col"]) for d in floor.get("doors", [])]
    heaters = [(h["row"], h["col"]) for h in floor.get("heaters", [])]
    ratings = {}
    for t in floor.get("tables", []):
        pos = (t["row"], t["col"])
        door_near = any(_cheb(pos, d) <= 2 for d in doors)
        heat_near = any(_cheb(pos, h) <= 2 for h in heaters)
        if door_near and not heat_near:
            ratings[t["id"]] = DRAUGHTY
        elif heat_near and not door_near:
            ratings[t["id"]] = WARM
        else:
            ratings[t["id"]] = OK
    return ratings
