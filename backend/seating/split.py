"""Split families that are bigger than any table into `Name (i/n)` parts.

Parts of the same family get a mutual "sit together" wish. Keep-apart pairs and
pins apply to every part (enforced by the caller expanding them).
"""
from __future__ import annotations


def _distribute(total: int, parts: int) -> list[int]:
    """Split `total` into `parts` near-equal ints, remainder to earliest parts."""
    base, rem = divmod(total, parts)
    return [base + (1 if i < rem else 0) for i in range(parts)]


def split_families(families: list[dict], tables: list[dict]) -> list[dict]:
    """Return a flat list of family parts, each a dict with the family fields.

    A part has keys: name, orig, size, elders, wheelchairs, sit_with, keep_apart,
    pinned_table. `orig` is the original family name.
    """
    if not tables:
        return [_as_part(f) for f in families]
    max_seats = max(t.get("seats", 0) for t in tables)

    # First pass: decide part counts so we can map original -> parts.
    counts = {}
    for f in families:
        size = int(f.get("size", 0))
        n = max(1, -(-size // max(1, max_seats))) if size > 0 else 1
        counts[f["name"]] = n

    parts: list[dict] = []
    by_orig: dict[str, list[str]] = {}
    for f in families:
        name = f["name"]
        size = int(f.get("size", 0))
        n = counts[name]
        if n == 1:
            part = _as_part(f)
            parts.append(part)
            by_orig.setdefault(name, []).append(part["name"])
            continue
        sizes = _distribute(size, n)
        elders = [min(e, s) for e, s in zip(_distribute(int(f.get("elders", 0)), n), sizes)]
        wcs = [min(w, s) for w, s in zip(_distribute(int(f.get("wheelchairs", 0)), n), sizes)]
        for i in range(n):
            pname = f"{name} ({i + 1}/{n})"
            part = {
                "name": pname,
                "orig": name,
                "size": sizes[i],
                "elders": elders[i],
                "wheelchairs": wcs[i],
                "sit_with": [],
                "keep_apart": list(f.get("keep_apart", [])),
                "pinned_table": f.get("pinned_table"),
            }
            parts.append(part)
            by_orig.setdefault(name, []).append(pname)

    # Second pass: sit_with wishes.
    # Sibling parts wish to sit together; cross-family wishes link part i to
    # the same-index part of the target (clamped to its part count).
    part_by_name = {p["name"]: p for p in parts}
    orig_to_parts = by_orig
    for f in families:
        src_names = orig_to_parts.get(f["name"], [])
        for target in f.get("sit_with", []):
            tgt_names = orig_to_parts.get(target, [])
            if not tgt_names:
                continue
            for i, sp_name in enumerate(src_names):
                tp_name = tgt_names[min(i, len(tgt_names) - 1)]
                if tp_name != sp_name and tp_name not in part_by_name[sp_name]["sit_with"]:
                    part_by_name[sp_name]["sit_with"].append(tp_name)
        # siblings of a split family wish to sit together
        if len(src_names) > 1:
            for sp_name in src_names:
                for tp_name in src_names:
                    if tp_name != sp_name and tp_name not in part_by_name[sp_name]["sit_with"]:
                        part_by_name[sp_name]["sit_with"].append(tp_name)

    # keep_apart on parts references ORIGINAL family names; expand to part names.
    for p in parts:
        expanded = []
        for ka in p["keep_apart"]:
            expanded.extend(orig_to_parts.get(ka, [ka]))
        p["keep_apart"] = [x for x in expanded if x != p["name"]]

    return parts


def _as_part(f: dict) -> dict:
    return {
        "name": f["name"],
        "orig": f["name"],
        "size": int(f.get("size", 0)),
        "elders": int(f.get("elders", 0)),
        "wheelchairs": int(f.get("wheelchairs", 0)),
        "sit_with": list(f.get("sit_with", [])),
        "keep_apart": list(f.get("keep_apart", [])),
        "pinned_table": f.get("pinned_table"),
    }
