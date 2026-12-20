"""Write sample-data/floor.json: the sample wedding hall.

42 tables of 10 (420 seats) on a 6 x 7 grid, one cell apart so that
neighbouring tables count as adjacent. Walls are row 0, row 7, col 0 and col 8.

  - Main entrance on the bottom wall, a side door on the right wall.
  - Heaters on the left wall and the top wall.
  - Wheelchair spots (2 each) along the front row and the left aisle,
    where there is room for a chair.

Run from the repo root:  python tools/make_sample_floor.py
"""

import json
import os

ROWS, COLS, SEATS = 6, 7, 10
DOORS = [{"row": 7, "col": 4}, {"row": 3, "col": 8}]
HEATERS = [{"row": 2, "col": 0}, {"row": 5, "col": 0}, {"row": 0, "col": 3}]


def wheelchair_spots(row: int, col: int) -> int:
    front_row = row == ROWS
    left_aisle = col == 1
    return 2 if front_row or left_aisle else 0


def build() -> dict:
    tables = []
    for r in range(1, ROWS + 1):
        for c in range(1, COLS + 1):
            tables.append({
                "id": f"T{len(tables) + 1}",
                "row": r,
                "col": c,
                "seats": SEATS,
                "wheelchair_spots": wheelchair_spots(r, c),
            })
    return {"tables": tables, "doors": DOORS, "heaters": HEATERS}


if __name__ == "__main__":
    out = os.path.join(os.path.dirname(__file__), "..", "sample-data", "floor.json")
    with open(out, "w") as fh:
        json.dump(build(), fh, indent=2)
        fh.write("\n")
    print(f"Wrote {os.path.normpath(out)}")
