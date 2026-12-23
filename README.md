# Swiss AI Safety — National Overview

A GitHub Pages site mapping which Swiss parliamentarians have signalled a stance on AI safety,
modelled on the [ASVA National Overview](https://aisafetyvoteralliance.co.uk/overview).

## How members are graded

| Grade | Meaning | Source |
| --- | --- | --- |
| **Very good** | Proposed one of the motions | `author` role on a motion |
| **Good** | Co-signed one of the motions | `cosign` role on a motion |
| **Neutral** | Could have signed, did not | other National Council members |
| **No position yet** | Could not sign: the motions were tabled in the National Council | Council of States members |

The motions are the six equivalent National Council motions **26.4653–26.4658**
("Internationale KI-Sicherheit mit Schweizer Führungsanspruch gestalten"), including
[26.4657](https://www.parlament.ch/de/ratsbetrieb/suche-curia-vista/geschaeft?AffairId=20264657).

The National Council adopted all six on 18 December 2026 without a roll-call vote
([Official Bulletin, 26.4657](https://www.parlament.ch/de/ratsbetrieb/amtliches-bulletin/amtliches-bulletin-die-verhandlungen?SubjectId=83853)),
so no individual votes exist and the grades still rest on proposing and co-signing only.
The motions now go to the Council of States.

## The map

- Each **canton** is shaded by the aggregate stance of its parliamentarians
  (very good = 2, good = 1, neutral or no position yet = 0; averaged over the canton's members).
  Grey cantons have no signalled stance.
- **Hovering (or tapping) a canton** lists its National Council and Council of States
  members, each shown with a dot in their stance colour.

## The member list

Below the map, all 246 members are listed A–Z by surname with their stance written out,
so the browser's own search (Ctrl+F) finds any name.

## Data

- `data/members.json` — all 246 active members of the 52nd legislative period with
  canton, council, party and stance (from the parlament.ch Curia Vista web services).
- `data/motions.json` — the six motions with their proposers, co-signers and outcome.
- `data/cantons.geojson` — Swiss canton boundaries.
- `src/fetch_data.py` — script that regenerates the member/motion data from
  `ws-old.parlament.ch`.

## Development

Plain static site — no build step. Serve the repository root, e.g.:

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

GitHub Pages is served from the `main` branch root.
