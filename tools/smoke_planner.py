"""Exercise the guest planner's public demo and disruption recovery over HTTP."""

import argparse
import json
from urllib.parse import quote
from urllib.request import Request, urlopen


def request(base_url, path, payload=None):
    data = None if payload is None else json.dumps(payload).encode()
    req = Request(base_url + path, data=data, headers={"Content-Type": "application/json"})
    with urlopen(req, timeout=40) as response:
        return json.load(response)


def check(condition, message):
    if not condition:
        raise RuntimeError(message)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("api_url", help="Base URL of the local or deployed API")
    args = parser.parse_args()
    url = args.api_url.rstrip("/")
    wedding = request(url, "/demo-wedding")
    plan = request(url, "/solve", {"wedding": wedding})["plan"]
    count = len(wedding["guests"])
    check(len(plan["assignments"]) == count, f"Initial solve failed: {plan['violations']}")
    occupied = set(plan["assignments"].values())
    table = next(t for t in wedding["tables"] if t["id"] in occupied and not t["accessible"])
    recovery = request(url, "/chaos", {
        "wedding": wedding,
        "plan": plan,
        "event": {"type": "table_collapse", "params": {"tableId": table["id"]}},
    })
    recovered = recovery["plan"]
    check(len(recovered["assignments"]) == count, f"Recovery failed: {recovered['violations']}")
    check(table["id"] not in recovered["assignments"].values(), "Guests remain at the collapsed table.")
    diff = recovery["diff"]
    check(diff["keptCount"] + len(diff["moved"]) == count, "The diff does not account for every guest.")
    history = request(url, f"/plans/{quote(wedding['weddingId'], safe='')}")
    check(history == [plan, recovered], "The solve and recovery were not saved in order.")
    print(f"{count} seated before and after losing table {table['id']}. "
          f"{diff['keptCount']} stayed, {len(diff['moved'])} moved, {len(history)} versions saved.")


if __name__ == "__main__":
    main()
