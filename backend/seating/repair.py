"""Greedy starting plan for a re-plan: keep everyone, make room for the changes.

Given the published plan, keep every family at its old table where it still fits,
then place the new or grown families. When no table has room, empty part of one
table and move those families on, making room for them in turn if needed (a
chain of moves, at most MAX_CHAIN deep), always choosing the fewest guests moved.

The result obeys the hard rules (seats, wheelchair spots, keep-apart, pins), so
CP-SAT can take it as its first solution and only improve on it. Plain code, so
it does not depend on how fast Lambda's CPUs are (docs/experiments.md EXP-8).
"""
from __future__ import annotations

from itertools import combinations

from .costs import baseline_table_for

MAX_CHAIN = 2            # a new family evicts some; those may evict once more
MAX_RESIDENTS_TRIED = 6  # families per table considered for eviction


class _Hall:
    def __init__(self, tables, feud_pairs):
        self.tids = [t["id"] for t in tables]
        self.seats = {t["id"]: int(t.get("seats", 0)) for t in tables}
        self.spots = {t["id"]: int(t.get("wheelchair_spots", 0)) for t in tables}
        self.used = {tid: 0 for tid in self.tids}
        self.wc = {tid: 0 for tid in self.tids}
        self.at = {tid: {} for tid in self.tids}  # table -> {name: part}
        self.where: dict[str, str] = {}
        self.feuds: dict[str, set[str]] = {}
        for a, b in feud_pairs:
            self.feuds.setdefault(a, set()).add(b)
            self.feuds.setdefault(b, set()).add(a)

    def fits(self, p, tid, ignore=()):
        if p.get("pinned_table") and p["pinned_table"] != tid:
            return False
        out = [self.at[tid][n] for n in ignore if n in self.at[tid]]
        if int(p["size"]) + self.used[tid] - sum(int(q["size"]) for q in out) > self.seats[tid]:
            return False
        wcs = int(p.get("wheelchairs", 0))
        if wcs + self.wc[tid] - sum(int(q.get("wheelchairs", 0)) for q in out) > self.spots[tid]:
            return False
        foes = self.feuds.get(p["name"], ())
        return not any(n in foes and n not in ignore for n in self.at[tid])

    def move(self, p, tid):
        """Seat p at tid (None = unseat). Returns where it was, for undo."""
        old = self.where.pop(p["name"], None)
        if old is not None:
            del self.at[old][p["name"]]
            self.used[old] -= int(p["size"])
            self.wc[old] -= int(p.get("wheelchairs", 0))
        if tid is not None:
            self.at[tid][p["name"]] = p
            self.used[tid] += int(p["size"])
            self.wc[tid] += int(p.get("wheelchairs", 0))
            self.where[p["name"]] = tid
        return old


def _place(hall, p, costs, depth, banned, budget):
    """Cheapest way to seat p: (guests moved, [(part, table), ...]) or None.

    Counts only guests other than p. Leaves the hall as it found it.
    """
    free = [tid for tid in hall.tids if tid not in banned and hall.fits(p, tid)]
    if free:
        tid = min(free, key=lambda t: (costs.get((p["name"], t), 0), t))
        return 0, [(p, tid)]
    if depth == 0:
        return None
    best = None
    for tid in hall.tids:
        if tid in banned or (p.get("pinned_table") and p["pinned_table"] != tid):
            continue
        movable = [q for q in hall.at[tid].values() if not q.get("pinned_table")]
        movable = sorted(movable, key=lambda q: int(q["size"]))[:MAX_RESIDENTS_TRIED]
        subsets = [s for k in range(1, len(movable) + 1) for s in combinations(movable, k)]
        subsets.sort(key=lambda s: sum(int(q["size"]) for q in s))
        for out in subsets:
            moved = sum(int(q["size"]) for q in out)
            limit = min(budget, best[0] if best else budget)
            if moved >= limit:
                break
            if not hall.fits(p, tid, ignore={q["name"] for q in out}):
                continue
            undo = [(q, hall.move(q, None)) for q in out]
            undo.append((p, hall.move(p, tid)))
            total, actions, ok = moved, [(p, tid)], True
            for q in sorted(out, key=lambda q: -int(q["size"])):
                sub = _place(hall, q, costs, depth - 1, banned | {tid}, limit - total)
                if sub is None:
                    ok = False
                    break
                total += sub[0]
                for r, t in sub[1]:
                    undo.append((r, hall.move(r, t)))
                actions += sub[1]
            for r, t in reversed(undo):
                hall.move(r, t)
            if ok and total < limit:
                best = (total, actions)
                break  # bigger subsets at this table move more guests
    return best


def greedy_replan(parts, tables, costs, baseline_seats, feud_pairs):
    """Return {part name: table id or None} obeying every hard rule."""
    hall = _Hall(tables, feud_pairs)
    to_place = []
    for p in parts:
        target = p.get("pinned_table") or baseline_table_for(p, baseline_seats)
        if target in hall.seats and hall.fits(p, target):
            hall.move(p, target)
        else:
            to_place.append(p)
    for p in sorted(to_place, key=lambda p: -int(p["size"])):
        found = _place(hall, p, costs, MAX_CHAIN, frozenset(), float("inf"))
        if found is not None:
            for r, t in found[1]:
                hall.move(r, t)
    return {p["name"]: hall.where.get(p["name"]) for p in parts}
