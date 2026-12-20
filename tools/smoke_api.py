"""Check a deployed API end to end with the sample wedding.

Creates an event, saves the sample guests and floor plan, checks a bad save is
refused, solves, checks the plan against the hard rules, publishes it, re-plans
for a late family of 6 and checks CORS. About 35 requests and two solves of about
10 s each. Run from anywhere:

  python tools/smoke_api.py https://YOUR-ID.execute-api.ap-southeast-2.amazonaws.com
"""

import csv
import json
import os
import sys
import time
import urllib.error
import urllib.request

if len(sys.argv) != 2:
    sys.exit(__doc__)
API = sys.argv[1].rstrip('/')
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))

def call(method, path, body=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    h = {'Content-Type': 'application/json'} if body is not None else {}
    h.update(headers or {})
    req = urllib.request.Request(API + path, data=data, method=method, headers=h)
    t = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read().decode(); code = r.status; hdrs = dict(r.headers)
    except urllib.error.HTTPError as e:
        raw = e.read().decode(); code = e.code; hdrs = dict(e.headers)
    ms = (time.perf_counter() - t) * 1000
    try: parsed = json.loads(raw) if raw else None
    except ValueError: parsed = raw
    return code, parsed, hdrs, ms

def names(c): return [n.strip() for n in (c or '').split(';') if n.strip()]
fams = [{'name': r['family'].strip(), 'size': int(r['size']), 'elders': int(r['elders']), 'wheelchairs': int(r['wheelchairs']),
         'sit_with': names(r['sit_with']), 'keep_apart': names(r['keep_apart'])}
        for r in csv.DictReader(open(f'{REPO}/test-data/large-120f.csv'))]
floor = json.load(open(f'{REPO}/sample-data/floor.json'))

ok = True
def check(label, cond, extra=''):
    global ok
    ok &= bool(cond)
    print(('PASS ' if cond else 'FAIL ') + label + (f'  [{extra}]' if extra else ''))

c, b, h, ms = call('POST', '/events'); ev = (b or {}).get('event_id', '')
check('POST /events -> 201 with 32-hex event_id', c == 201 and len(ev) == 32, f'{c} {ms:.0f} ms')
c, b, h, ms = call('GET', f'/events/{ev}')
check('GET new event -> empty floor object', c == 200 and b.get('floor') == {'tables': [], 'doors': [], 'heaters': []}, f'{c} {ms:.0f} ms')
c, b, h, ms = call('PUT', f'/events/{ev}', {'families': fams, 'floor': floor})
check('PUT sample wedding (120 families, 42 tables) -> 200', c == 200 and b == {'event_id': ev, 'families': 120, 'tables': 42}, f'{c} {b} {ms:.0f} ms')
c, b, h, ms = call('GET', f'/events/{ev}')
check('GET event round-trips with numbers as numbers', c == 200 and b['families'] == fams and b['floor'] == floor, f'{c} {ms:.0f} ms')
bad = json.loads(json.dumps(fams)); bad[0]['elders'] = 99; bad.append(dict(bad[1]))
c, b, h, ms = call('PUT', f'/events/{ev}', {'families': bad, 'floor': floor})
check('PUT bad rows -> 400 listing each problem', c == 400 and len(b.get('details', [])) >= 2, f"{c} {b.get('details') if isinstance(b, dict) else b}")
c, b, h, ms = call('GET', '/events/' + '0' * 32)
check('unknown event -> 404', c == 404, f'{c}')

def solve(label):
    c, b, h, ms = call('POST', f'/events/{ev}/solve', {})
    run = (b or {}).get('run', '')
    check(f'{label}: POST solve -> 202 with run id', c == 202 and len(run) == 16, f'{c} {ms:.0f} ms')
    start = time.time(); status = None
    while time.time() - start < 90:
        c, b, h, ms = call('GET', f'/events/{ev}/runs/{run}')
        status = (b or {}).get('status')
        if status in ('done', 'failed'): break
        time.sleep(1.5)
    check(f'{label}: run finishes as done', status == 'done', f'{status} after {time.time() - start:.1f} s')
    return run, (b or {}).get('plan') or {}

def check_rules(label, plan, families):
    """No sample family is bigger than a table, so every name should appear once."""
    fam = {f['name']: f for f in families}
    seats = plan.get('seats', {})
    everyone = sorted(list(seats) + plan.get('unseated', []))
    check(f'{label}: every family seated or listed as unseated', everyone == sorted(fam),
          f"{len(seats)} seated, {len(plan.get('unseated', []))} unseated, status {plan.get('status')}")
    over = []
    for t in floor['tables']:
        here = [fam[n] for n, tid in seats.items() if tid == t['id'] and n in fam]
        if sum(f['size'] for f in here) > t['seats'] or sum(f['wheelchairs'] for f in here) > t['wheelchair_spots']:
            over.append(t['id'])
    check(f'{label}: no table over its seats or wheelchair spots', not over, ', '.join(over))
    feuds = [(f['name'], o) for f in families for o in f['keep_apart'] if f['name'] in seats and seats[f['name']] == seats.get(o)]
    check(f'{label}: keep-apart families never share a table', not feuds, str(feuds) if feuds else '')

run, plan = solve('first plan')
check('plan has contract shape', set(plan) == {'id', 'status', 'published', 'seats', 'unseated', 'compromises', 'moved'})
check_rules('first plan', plan, fams)
c, b, h, ms = call('POST', f'/events/{ev}/publish', {'run': run})
check('publish finished run -> 200', c == 200 and b == {'published_run': run}, f'{c}')
c, b, h, ms = call('GET', f'/events/{ev}')
check('event shows published run', b.get('published_run') == run)

late = fams + [{'name': 'Late Family', 'size': 6, 'elders': 0, 'wheelchairs': 0, 'sit_with': [], 'keep_apart': []}]
c, b, h, ms = call('PUT', f'/events/{ev}', {'families': late, 'floor': floor})
check('PUT with a late family of 6 -> 200', c == 200, f'{c}')
_, replan = solve('re-plan')
check_rules('re-plan', replan, late)
before, after = plan.get('seats', {}), replan.get('seats', {})
changed = {n for n in before if n in after and before[n] != after[n]}
size = {f['name']: f['size'] for f in fams}
check('re-plan: moved lists exactly the families whose table changed', {m['name'] for m in replan.get('moved', [])} == changed,
      f'{len(changed)} families, {sum(size.get(n, 0) for n in changed)} guests moved')

c, b, h, ms = call('OPTIONS', f'/events/{ev}', headers={'Origin': 'https://example.amplifyapp.com', 'Access-Control-Request-Method': 'PUT', 'Access-Control-Request-Headers': 'content-type'})
allow = {k.lower(): v for k, v in h.items()}
check('CORS preflight allows PUT from another origin', c in (200, 204) and 'PUT' in allow.get('access-control-allow-methods', ''), f"{c} methods={allow.get('access-control-allow-methods')} origin={allow.get('access-control-allow-origin')}")
print('\nALL PASSED' if ok else '\nSOME CHECKS FAILED')
sys.exit(0 if ok else 1)
