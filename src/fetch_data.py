#!/usr/bin/env python3
"""Collect Swiss parliament data for the AI-safety overview map.

Sources:
  - ws-old.parlament.ch (Web Services of the Swiss Parliament)
  - Equivalent motions 26.4653-26.4658 ("Internationale KI-Sicherheit mit
    Schweizer Fuehrungsanspruch gestalten")

Outputs:
  - data/motions.json : the motions with proposers and signers
  - data/members.json : all active parliamentarians with canton and stance
"""
import json
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = "https://ws-old.parlament.ch"
MOTION_IDS = [20264653, 20264654, 20264655, 20264656, 20264657, 20264658]

# Outcome in the National Council, from the Official Bulletin. All six motions
# were adopted without a roll call, so there are no per-member votes to grade.
OUTCOME = {
    "council": "NR",
    "date": "2026-12-18",
    "result": "adopted",
    "rollCall": False,
    "label": "Adopted by the National Council, 18 December 2026 (no roll call)",
}


def get_json(url):
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        raw = r.read().decode("utf-8")
    # the API emits raw control characters inside JSON tokens; strip them
    raw = re.sub(r"[\x00-\x1f]+", "", raw)
    return json.loads(raw)


def fetch_councillors():
    """Page through all councillors, return the active ones."""
    seen = {}
    page = 1
    while page < 100:
        arr = get_json(f"{BASE}/councillors?format=json&pageNumber={page}")
        if not isinstance(arr, list) or not arr:
            break
        for c in arr:
            seen[c["id"]] = c
        if not arr[-1].get("hasMorePages"):
            break
        page += 1
    return [c for c in seen.values() if c.get("active") is True]


def fetch_detail(cid):
    try:
        return get_json(f"{BASE}/councillors/{cid}?format=json")
    except Exception:
        return None


def fetch_motions():
    motions = []
    for mid in MOTION_IDS:
        a = get_json(f"{BASE}/affairs/{mid}?format=json&lang=de")
        roles = [
            {"type": r["type"], "id": r["councillor"]["id"], "name": r["councillor"]["name"]}
            for r in a.get("roles", [])
        ]
        motions.append({
            "affairId": mid,
            "shortId": a["shortId"],
            "title": a.get("title", ""),
            "council": a["deposit"]["council"]["abbreviation"],
            "submitted": a["deposit"]["date"][:10],
            "outcome": OUTCOME,
            "roles": roles,
        })
    return motions


def main():
    motions = fetch_motions()
    print(f"motions: {len(motions)}")
    for m in motions:
        print(f"  {m['shortId']} author={[r['name'] for r in m['roles'] if r['type']=='author']} "
              f"cosigners={sum(1 for r in m['roles'] if r['type']=='cosign')}")

    active = fetch_councillors()
    print(f"active councillors: {len(active)}")

    with ThreadPoolExecutor(max_workers=12) as ex:
        details = list(ex.map(fetch_detail, [c["id"] for c in active]))

    # stance lookup from motions
    stance = {}  # id -> {"stance": ..., "motions": [shortId,...]}
    for m in motions:
        for r in m["roles"]:
            cid = r["id"]
            if r["type"] == "author":
                s = "proposer"
            elif r["type"] == "cosign":
                s = "signer"
            else:
                continue
            prev = stance.get(cid)
            if prev is None or s == "proposer":
                stance[cid] = {"stance": s, "motions": [m["shortId"]]}
            else:
                stance[cid]["motions"].append(m["shortId"])

    members = []
    for d in details:
        if not d:
            continue
        cid = d["id"]
        # The motions were tabled in the National Council, so Council of States
        # members could not sign them: "pending" (no position yet), not "neutral".
        default = "pending" if d.get("council") == "S" else "neutral"
        st = stance.get(cid, {"stance": default, "motions": []})
        members.append({
            "id": cid,
            "name": f"{d.get('lastName','')} {d.get('firstName','')}".strip(),
            "firstName": d.get("firstName", ""),
            "lastName": d.get("lastName", ""),
            "council": "NR" if d.get("council") == "N" else ("SR" if d.get("council") == "S" else d.get("council")),
            "canton": d.get("cantonName") or d.get("canton"),
            "cantonName": d.get("canton"),
            "party": d.get("party"),
            "faction": d.get("faction"),
            "stance": st["stance"],
            "motions": st["motions"],
        })
    members.sort(key=lambda m: (m["canton"] or "", m["council"], m["name"]))

    with open("data/motions.json", "w") as f:
        json.dump(motions, f, ensure_ascii=False, indent=1)
    with open("data/members.json", "w") as f:
        json.dump(members, f, ensure_ascii=False, indent=1)

    from collections import Counter
    print(Counter(m["stance"] for m in members))
    print(Counter(m["canton"] for m in members).most_common())


if __name__ == "__main__":
    main()
