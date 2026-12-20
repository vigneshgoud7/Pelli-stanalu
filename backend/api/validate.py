"""Input checks for PUT /events/{id}.

Limits and rules come from docs/build-plan.md ("Limits on input"). Every error
names the family or table it is about, so the planner knows what to fix.
"""

MAX_FAMILIES = 200
MAX_GUESTS = 1000
MAX_TABLES = 60

FAMILY_INT_FIELDS = ("size", "elders", "wheelchairs")
TABLE_INT_FIELDS = ("row", "col", "seats", "wheelchair_spots")


def _is_int(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _check_cells(cells, label: str, errors: list[str]) -> None:
    if not isinstance(cells, list):
        errors.append(f"floor.{label} must be a list")
        return
    for i, cell in enumerate(cells):
        if not isinstance(cell, dict) or not all(_is_int(cell.get(k)) for k in ("row", "col")):
            errors.append(f"floor.{label}[{i}] needs whole-number row and col")


def validate_floor(floor) -> list[str]:
    errors: list[str] = []
    if not isinstance(floor, dict):
        return ["floor must be an object with tables, doors and heaters"]

    tables = floor.get("tables")
    if not isinstance(tables, list) or not tables:
        errors.append("floor.tables must be a non-empty list")
        tables = []
    if len(tables) > MAX_TABLES:
        errors.append(f"Too many tables: {len(tables)} (limit {MAX_TABLES})")

    seen: set[str] = set()
    for i, t in enumerate(tables):
        if not isinstance(t, dict):
            errors.append(f"floor.tables[{i}] must be an object")
            continue
        tid = t.get("id")
        label = f'Table "{tid}"' if isinstance(tid, str) and tid else f"floor.tables[{i}]"
        if not isinstance(tid, str) or not tid.strip():
            errors.append(f"{label}: id must be a non-empty string")
        elif tid in seen:
            errors.append(f"{label}: duplicate table id")
        else:
            seen.add(tid)
        for key in TABLE_INT_FIELDS:
            v = t.get(key)
            if not _is_int(v) or v < 0:
                errors.append(f"{label}: {key} must be a whole number, 0 or more")
        if _is_int(t.get("seats")) and _is_int(t.get("wheelchair_spots")):
            if t["seats"] < 1:
                errors.append(f"{label}: seats must be at least 1")
            if t["wheelchair_spots"] > t["seats"]:
                errors.append(f"{label}: more wheelchair spots than seats")

    _check_cells(floor.get("doors", []), "doors", errors)
    _check_cells(floor.get("heaters", []), "heaters", errors)
    return errors


def validate_families(families, table_ids: set[str]) -> list[str]:
    if not isinstance(families, list):
        return ["families must be a list"]
    errors: list[str] = []
    if len(families) > MAX_FAMILIES:
        errors.append(f"Too many families: {len(families)} (limit {MAX_FAMILIES})")

    names: list[str] = []
    for i, f in enumerate(families):
        name = f.get("name") if isinstance(f, dict) else None
        names.append(name.strip() if isinstance(name, str) else "")
    name_set = {n for n in names if n}

    seen: set[str] = set()
    guests = 0
    for i, f in enumerate(families):
        if not isinstance(f, dict):
            errors.append(f"families[{i}] must be an object")
            continue
        name = names[i]
        label = f'"{name}"' if name else f"families[{i}]"
        if not name:
            errors.append(f"{label}: name is missing")
        elif name in seen:
            errors.append(f"{label}: duplicate family name")
        else:
            seen.add(name)

        ints_ok = True
        for key in FAMILY_INT_FIELDS:
            v = f.get(key)
            if not _is_int(v) or v < 0:
                errors.append(f"{label}: {key} must be a whole number, 0 or more")
                ints_ok = False
        if ints_ok:
            if f["size"] < 1:
                errors.append(f"{label}: size must be at least 1")
            if f["elders"] > f["size"] or f["wheelchairs"] > f["size"]:
                errors.append(f"{label}: elders or wheelchair users exceed family size {f['size']}")
            guests += f["size"]

        for key in ("sit_with", "keep_apart"):
            others = f.get(key, [])
            if not isinstance(others, list) or not all(isinstance(o, str) for o in others):
                errors.append(f"{label}: {key} must be a list of family names")
                continue
            unknown = sorted({o for o in others if o not in name_set})
            if unknown:
                errors.append(f"{label}: unknown name(s) in {key}: {', '.join(unknown)}")
            if name and name in others:
                errors.append(f"{label}: lists itself in {key}")

        pin = f.get("pinned_table")
        if pin is not None and pin not in table_ids:
            errors.append(f'{label}: pinned to table "{pin}", which is not on the floor plan')

    if guests > MAX_GUESTS:
        errors.append(f"Too many guests: {guests} (limit {MAX_GUESTS})")
    return errors


def validate_event(body) -> list[str]:
    """Check a PUT /events/{id} body. Returns a list of problems; empty means OK."""
    if not isinstance(body, dict):
        return ["Body must be a JSON object with families and floor"]
    floor_errors = validate_floor(body.get("floor"))
    tables = body.get("floor", {}).get("tables", []) if isinstance(body.get("floor"), dict) else []
    table_ids = {t["id"] for t in tables if isinstance(t, dict) and isinstance(t.get("id"), str)}
    return floor_errors + validate_families(body.get("families"), table_ids)
