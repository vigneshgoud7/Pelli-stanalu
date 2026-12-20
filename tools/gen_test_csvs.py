#!/usr/bin/env python3
"""Generate fake-guest CSVs for the Shaadi Seating Solver.

Format (one row per family):
    family, size, elders, wheelchairs, sit_with, keep_apart

sit_with / keep_apart hold family names separated by ';'.

Usage: python3 tools/gen_test_csvs.py
Writes CSVs into test-data/.
"""
import csv
import random
from pathlib import Path

FIRST = [
    "Aarav", "Vivaan", "Aditya", "Arjun", "Sai", "Reyansh", "Krishna", "Ishaan",
    "Rohan", "Kabir", "Ananya", "Diya", "Aadhya", "Myra", "Sara", "Ira",
    "Vihaan", "Atharv", "Dhruv", "Kian", "Anika", "Navya", "Pihu", "Riya",
    "Dev", "Ayaan", "Shiv", "Parth", "Om", "Kavya", "Naina", "Zoya",
    "Yash", "Rudra", "Aditi", "Meera", "Kavitha", "Sanjay", "Priya", "Rahul",
    "Neha", "Amit", "Sunita", "Vikram", "Pooja", "Rajesh", "Kavita", "Suresh",
    "Anil", "Rekha", "Manoj", "Deepa", "Ramesh", "Suman", "Ashok", "Lata",
    "Gopal", "Mira", "Nikhil", "Tara", "Sameer", "Leela", "Harish", "Usha",
]
LAST = [
    "Sharma", "Verma", "Patel", "Gupta", "Mehta", "Shah", "Reddy", "Nair",
    "Iyer", "Singh", "Kumar", "Das", "Bose", "Chatterjee", "Mukherjee",
    "Rao", "Pillai", "Joshi", "Kulkarni", "Desai", "Bhatt", "Agarwal",
    "Malhotra", "Kapoor", "Bansal", "Chauhan", "Rathore", "Thakur", "Yadav",
    "Pandey", "Tiwari", "Dubey", "Chandra", "Bose", "Ghosh", "Banerjee",
]

rng = random.Random(20261217)


def family_name(i: int) -> str:
    return f"{FIRST[i % len(FIRST)]} {LAST[(i * 7 + 3) % len(LAST)]}"


def gen(n_families: int, avg_size: float = 3.3, seed: int = 0,
        keep_apart_pairs: int = 4, sit_together_pairs: int = 12,
        wheelchair_pct: float = 0.04, elder_pct: float = 0.18,
        giant_family: bool = False) -> list[list[str]]:
    r = random.Random(seed)
    names = [family_name(i) for i in range(n_families)]
    rows = []
    for i, name in enumerate(names):
        if giant_family and i == 0:
            size = 14  # deliberately bigger than a typical 10-12 seat table
        else:
            size = max(1, round(r.gauss(avg_size, 1.2)))
        elders = min(size, sum(1 for _ in range(size) if r.random() < elder_pct))
        wheelchairs = min(size, 1 if r.random() < wheelchair_pct * size else 0)
        sit_with = ""
        if i < sit_together_pairs * 2 and i % 2 == 0:
            sit_with = names[i + 1]
        keep_apart = ""  # assigned after loop to guarantee disjoint pairs
        rows.append([name, size, elders, wheelchairs, sit_with, keep_apart])
    # keep-apart pairs: first K families vs last K families (never sit_with partners)
    k = min(keep_apart_pairs, n_families // 2)
    for j in range(k):
        rows[j][5] = names[n_families - 1 - j]
        rows[n_families - 1 - j][5] = names[j]
    return rows


def write_csv(path: Path, rows: list[list[str]]) -> None:
    with path.open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["family", "size", "elders", "wheelchairs", "sit_with", "keep_apart"])
        w.writerows(rows)
    guests = sum(r[1] for r in rows)
    print(f"{path.name}: {len(rows)} families, ~{guests} guests")


def main() -> None:
    out = Path(__file__).resolve().parent.parent / "test-data"
    out.mkdir(exist_ok=True)

    cases = [
        ("small-10f.csv",        dict(n_families=10,   seed=1)),
        ("medium-50f.csv",      dict(n_families=50,   seed=2)),
        ("large-120f.csv",      dict(n_families=120,  seed=3)),   # ~400 guests target
        ("edge-giant-family.csv", dict(n_families=60, seed=4, giant_family=True)),
        ("edge-tight-warm.csv", dict(n_families=80,  seed=5, elder_pct=0.30,
                                    wheelchair_pct=0.08, keep_apart_pairs=8)),
    ]
    for filename, kw in cases:
        write_csv(out / filename, gen(**kw))


if __name__ == "__main__":
    main()
