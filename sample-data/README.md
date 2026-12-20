# Sample wedding

The "sample wedding" button and the demo use these files. All names are invented.

| File | What |
|---|---|
| `floor.json` | The hall: 42 tables of 10 (420 seats) on a 6 x 7 grid, two doors, three heaters, 24 wheelchair spots. Made by `tools/make_sample_floor.py`. |
| Guest list | `test-data/large-120f.csv`: 120 families, 405 guests, 67 elders, 17 wheelchair users. The frontend serves the same file as `frontend/public/sample-wedding.csv`. |

Warmth map (W warm, . OK, D draughty, H heater, # door):

```
   H
 WWWWWDD
HWWWWWDD
 WW...DD#
 WW...DD
HW.DDDDD
 W.DDDD.
    #
```

Warm seats are scarce on purpose (16 warm tables), so the solver has real trade-offs to make.

Try it with the real solver on your machine:

```bash
python tools/solve_sample.py
```
