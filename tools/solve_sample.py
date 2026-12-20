"""Seat the sample wedding with the real solver, on this machine.

Reads a guest CSV and a floor-plan JSON, runs backend.seating.solve and prints
a summary. Run from the repo root:

  python tools/solve_sample.py
  python tools/solve_sample.py --guests test-data/medium-50f.csv --time-limit 5
"""

import argparse
import collections
import csv
import json
import os
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from backend.seating import solve  # noqa: E402
from backend.seating.warmth import rate_tables  # noqa: E402


def read_families(path: str) -> list[dict]:
    def names(cell: str) -> list[str]:
        return [n.strip() for n in (cell or "").split(";") if n.strip()]

    with open(path, newline="") as fh:
        return [
            {
                "name": row["family"].strip(),
                "size": int(row["size"]),
                "elders": int(row["elders"]),
                "wheelchairs": int(row["wheelchairs"]),
                "sit_with": names(row["sit_with"]),
                "keep_apart": names(row["keep_apart"]),
            }
            for row in csv.DictReader(fh)
        ]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--guests", default="test-data/large-120f.csv")
    ap.add_argument("--floor", default="sample-data/floor.json")
    ap.add_argument("--time-limit", type=float, default=10.0)
    args = ap.parse_args()

    families = read_families(args.guests)
    with open(args.floor) as fh:
        floor = json.load(fh)

    start = time.perf_counter()
    plan = solve({"families": families, "floor": floor, "time_limit": args.time_limit})
    elapsed = time.perf_counter() - start

    warmth = rate_tables(floor)
    size = {f["name"]: f["size"] for f in families}
    elders = {f["name"]: f["elders"] for f in families}
    elder_tables = collections.Counter()
    for name, tid in plan["seats"].items():
        # Parts of a split family ("Name (1/2)") are not counted here.
        elder_tables[warmth[tid]] += elders.get(name, 0)

    guests = sum(size.values())
    unseated = sum(size.get(n, 0) for n in plan["unseated"])
    print(f"Guests file:  {args.guests} ({len(families)} families, {guests} guests)")
    print(f"Floor plan:   {args.floor} ({len(floor['tables'])} tables, "
          f"{sum(t['seats'] for t in floor['tables'])} seats)")
    print(f"Status:       {plan['status']}  in {elapsed:.1f} s (cap {args.time_limit:g} s)")
    print(f"Seated:       {guests - unseated} of {guests} guests; unseated families: {len(plan['unseated'])}")
    print(f"Elders by table warmth: {dict(elder_tables)}")
    print(f"Compromises:  {len(plan['compromises'])}")
    for c in plan["compromises"][:10]:
        print(f"  - {c['name']}: {c['reason']}")


if __name__ == "__main__":
    main()
