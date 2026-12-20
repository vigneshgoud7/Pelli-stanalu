import csv
import json
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FLOOR_PATH = ROOT / "sample-data" / "floor.json"
CSV_PATH = ROOT / "test-data" / "large-120f.csv"


def request(base_url: str, method: str, path: str, body=None):
    url = f"{base_url.rstrip('/')}{path}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"} if body is not None else {}
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        raw = e.read().decode("utf-8")
        raise RuntimeError(f"{method} {path} -> HTTP {e.code}: {raw}") from e


def load_families_csv(path: Path) -> list[dict]:
    families = []
    with path.open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            name = (row.get("name") or row.get("family") or "").strip()
            if not name:
                continue
            fam = {
                "name": name,
                "size": int(row.get("size") or row.get("guests") or 1),
                "elders": int(row.get("elders") or 0),
                "wheelchairs": int(row.get("wheelchairs") or row.get("wheelchair") or 0),
                "sit_with": [x.strip() for x in (row.get("sit_with") or "").split(";") if x.strip()],
                "keep_apart": [x.strip() for x in (row.get("keep_apart") or "").split(";") if x.strip()],
            }
            if row.get("id"):
                fam["id"] = row["id"].strip()
            families.append(fam)
    return families


def part_size(name: str, sizes: dict[str, int]) -> int:
    """Guests in one entry of plan["seats"]: a family, or a part "Name (i/n)" of a split family.

    Mirrors backend/seating/split.py: parts are near-equal, remainder to the earliest parts.
    """
    if name in sizes:
        return sizes[name]
    m = re.fullmatch(r"(.*) \((\d+)/(\d+)\)", name)
    if m and m.group(1) in sizes:
        base, rem = divmod(sizes[m.group(1)], int(m.group(3)))
        return base + (1 if int(m.group(2)) - 1 < rem else 0)
    return 0


def poll_run(base_url: str, event_id: str, run_id: str, timeout_s: int = 60) -> dict:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        _, res = request(base_url, "GET", f"/events/{event_id}/runs/{run_id}")
        status = res.get("status")
        if status == "done":
            return res
        if status == "failed":
            raise RuntimeError(f"Run {run_id} failed: {res.get('error')}")
        time.sleep(1.0)
    raise TimeoutError(f"Run {run_id} did not finish within {timeout_s}s")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    flags = {a for a in sys.argv[1:] if a.startswith("-")}
    if len(args) < 1 or not flags.issubset({"--fresh"}):
        print("Usage: python tools/demo.py <ApiUrl> [--fresh]")
        sys.exit(1)

    api_url = args[0]
    use_cache = "--fresh" not in flags
    print(f"Using API: {api_url} (use_cache={use_cache})\n")

    # 1. Create event
    _, created = request(api_url, "POST", "/events", {})
    event_id = created.get("event_id") or created.get("id")
    print(f"[1/5] Created event: {event_id}")

    # 2. Load & upload sample floor + 120 families
    floor = json.loads(FLOOR_PATH.read_text(encoding="utf-8"))
    families = load_families_csv(CSV_PATH)
    request(api_url, "PUT", f"/events/{event_id}", {"floor": floor, "families": families})
    total_guests = sum(f["size"] for f in families)
    print(f"[2/5] Uploaded {len(families)} families ({total_guests} guests)")

    # 3. Initial solve & poll
    t0 = time.time()
    _, solve1 = request(api_url, "POST", f"/events/{event_id}/solve", {"move_weight": 100, "use_cache": use_cache})
    run1 = solve1["run"]
    res1 = poll_run(api_url, event_id, run1)
    plan1 = res1.get("plan") or {}
    cached_note = ", cached" if res1.get("cached") else ""
    print(f"[3/5] Solve #1 done in {time.time() - t0:.1f}s (run={run1}, status={plan1.get('status')}, unseated={len(plan1.get('unseated', []))}{cached_note})")

    # 4. Publish baseline plan
    request(api_url, "POST", f"/events/{event_id}/publish", {"run": run1})
    print(f"[4/5] Published baseline run: {run1}")

    # 5. Late family arrives (Kapoor, size 6) -> re-solve
    late_family = {
        "name": "Kapoor Late",
        "size": 6,
        "elders": 1,
        "wheelchairs": 0,
        "sit_with": [],
        "keep_apart": [],
    }
    families.append(late_family)
    request(api_url, "PUT", f"/events/{event_id}", {"floor": floor, "families": families})

    t1 = time.time()
    _, solve2 = request(api_url, "POST", f"/events/{event_id}/solve", {"move_weight": 100, "use_cache": use_cache})
    run2 = solve2["run"]
    res2 = poll_run(api_url, event_id, run2)
    plan2 = res2.get("plan") or {}
    # The plan contract calls it "moved": [{name, from, to}], with no sizes.
    moves = plan2.get("moved") or []
    sizes = {f["name"]: f["size"] for f in families}
    moved_guests = sum(part_size(m["name"], sizes) for m in moves)
    print(f"[5/5] Re-plan done in {time.time() - t1:.1f}s (run={run2}, status={plan2.get('status')})")
    for m in moves:
        print(f"      {m['name']} ({part_size(m['name'], sizes)}): {m['from']} -> {m['to']}")
    print(f"\nResult: {len(moves)} families / {moved_guests} of {sum(sizes.values())} guests moved.")


if __name__ == "__main__":
    main()