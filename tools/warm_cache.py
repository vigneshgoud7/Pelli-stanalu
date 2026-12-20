"""Pre-warm the DynamoDB solve cache for every sample & test CSV dataset.

Runs each dataset against sample-data/floor.json through the live API so the
real OR-Tools solver computes and stores each plan in DynamoDB. Subsequent
testers get instant (<1 s) responses while keeping Publish and Late Change
fully backed by DynamoDB.

Usage (Python stdlib only):
  python tools/warm_cache.py <ApiUrl>
  python tools/warm_cache.py <ApiUrl> --fresh   # force re-solving even if cached
"""

import csv
import json
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FLOOR_PATH = ROOT / "sample-data" / "floor.json"

DATASETS = [
    ("sample-wedding (120f, live site default)", ROOT / "frontend" / "public" / "sample-wedding.csv"),
    ("small-10f", ROOT / "test-data" / "small-10f.csv"),
    ("medium-50f", ROOT / "test-data" / "medium-50f.csv"),
    ("edge-giant-family (60f)", ROOT / "test-data" / "edge-giant-family.csv"),
    ("edge-tight-warm (80f)", ROOT / "test-data" / "edge-tight-warm.csv"),
    ("large-120f", ROOT / "test-data" / "large-120f.csv"),
]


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
        try:
            parsed = json.loads(raw)
        except ValueError:
            parsed = {"error": raw}
        return e.code, parsed


def load_families_csv(path: Path) -> list[dict]:
    families = []
    with path.open(newline="", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            name = (row.get("name") or row.get("family") or "").strip()
            if not name:
                continue
            families.append({
                "name": name,
                "size": int(row.get("size") or row.get("guests") or 1),
                "elders": int(row.get("elders") or 0),
                "wheelchairs": int(row.get("wheelchairs") or row.get("wheelchair") or 0),
                "sit_with": [x.strip() for x in (row.get("sit_with") or "").split(";") if x.strip()],
                "keep_apart": [x.strip() for x in (row.get("keep_apart") or "").split(";") if x.strip()],
            })
    return families


def start_solve_with_retry(base_url: str, event_id: str, use_cache: bool) -> dict:
    for attempt in range(6):
        code, body = request(base_url, "POST", f"/events/{event_id}/solve", {"move_weight": 100, "use_cache": use_cache})
        if code == 202:
            return body
        if code == 429 and attempt < 5:
            wait = 2.0 + attempt
            print(f"    (throttled/busy, retrying in {wait:.0f}s...)")
            time.sleep(wait)
            continue
        raise RuntimeError(f"POST /events/{event_id}/solve -> HTTP {code}: {body}")
    raise RuntimeError("Exceeded retry limit while starting solve")


def poll_run(base_url: str, event_id: str, run_id: str, timeout_s: int = 90) -> dict:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        code, res = request(base_url, "GET", f"/events/{event_id}/runs/{run_id}")
        if code != 200:
            raise RuntimeError(f"GET run -> HTTP {code}: {res}")
        status = res.get("status")
        if status == "done":
            return res
        if status == "failed":
            raise RuntimeError(f"Run {run_id} failed: {res.get('error')}")
        time.sleep(1.5)
    raise TimeoutError(f"Run {run_id} did not finish within {timeout_s}s")


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("-")]
    flags = {a for a in sys.argv[1:] if a.startswith("-")}
    if len(args) != 1 or not flags.issubset({"--fresh"}):
        sys.exit(__doc__)

    api_url = args[0]
    use_cache = "--fresh" not in flags
    floor = json.loads(FLOOR_PATH.read_text(encoding="utf-8"))

    print(f"Warming DynamoDB solve cache against {api_url} (use_cache={use_cache})\n")
    for label, path in DATASETS:
        if not path.exists():
            print(f"SKIP {label}: missing {path}")
            continue
        families = load_families_csv(path)
        guests = sum(f["size"] for f in families)
        code, created = request(api_url, "POST", "/events", {})
        if code != 201:
            raise RuntimeError(f"POST /events -> HTTP {code}: {created}")
        event_id = created["event_id"]

        code, saved = request(api_url, "PUT", f"/events/{event_id}", {"floor": floor, "families": families})
        if code != 200:
            raise RuntimeError(f"PUT /events/{event_id} -> HTTP {code}: {saved}")

        t0 = time.time()
        started = start_solve_with_retry(api_url, event_id, use_cache=use_cache)
        run_id = started["run"]
        res = poll_run(api_url, event_id, run_id)
        dt = time.time() - t0
        plan = res.get("plan") or {}
        source = "CACHE HIT" if res.get("cached") else "SOLVED & CACHED"
        print(
            f"  [{source:15s}] {label:42s} "
            f"{len(families):3d}f / {guests:3d}g -> {plan.get('status'):10s} "
            f"(unseated={len(plan.get('unseated', []))}) in {dt:.1f}s"
        )
        # Respect the 1 solve/s API Gateway rate limit between datasets.
        time.sleep(1.2)

    print("\nAll test datasets are now warmed in DynamoDB.")


if __name__ == "__main__":
    main()
