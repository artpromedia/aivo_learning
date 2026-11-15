#!/usr/bin/env python3
"""Regenerate handoff/burndown-status.md from the reviewed lane results.

Reads post/bd*-review-*.json (the reviewer's corrected item list for each
lane), plus the hand-kept header, overrides and open-item lists in
handoff/work/status-data.json. Usage: gen-status.py
"""
import glob
import json
import os
import re

SP = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA = json.load(open(os.path.join(SP, "handoff/work/status-data.json")))

ROUND = {"bd1": "Round one", "bd2": "Round two", "bd3a": "Round three", "bd3b": "Round three",
         "bd3c": "Round four", "bd3d": "Round four", "bd4": "Round four", "bd5": "Round five",
         "idfix": "Identity fix", "decA": "Accepted defaults", "grace": "Grace provision"}
ORDER = ["bd1", "bd2", "bd3a", "bd3b", "bd3c", "bd3d", "bd4", "bd5", "idfix", "decA", "grace"]


def cell(text):
    return re.sub(r"\s+", " ", (text or "").replace("|", "/")).strip()


items = {}  # canonical id -> dict(state, commits[], round, remains, deferred)
for rnd in ORDER:
    for path in sorted(glob.glob(os.path.join(SP, f"post/{rnd}-review-*.json"))):
        for it in json.load(open(path)).get("items", []):
            raw = it.get("id") or "?"
            cid = DATA["aliases"].get(raw, raw)
            cur = items.setdefault(cid, {"commits": [], "first": rnd})
            for c in it.get("commits") or []:
                c = c[:9]
                if c not in cur["commits"]:
                    cur["commits"].append(c)
            cur["state"] = it.get("state")
            cur["src"] = cur.get("src") or rnd
            cur["round"] = ROUND[rnd]
            cur["remains"] = it.get("remains") or ""

for cid, o in DATA["overrides"].items():
    items.setdefault(cid, {"commits": [], "round": o.get("round", "")}).update(o)

def is_deferred_id(cid):
    return re.fullmatch(r"[A-Z]{1,2}\d+", cid) is not None

closed = [(k, v) for k, v in items.items() if v["state"] in ("closed", "already-fixed")]
partly = [(k, v) for k, v in items.items() if v["state"] == "partly-closed"]
decide = [(k, v) for k, v in items.items() if v["state"] == "open-needs-decision"]
notdone = [(k, v) for k, v in items.items() if v["state"] == "open-not-done"]
n_def = sum(1 for k, _ in closed if is_deferred_id(k))
n_rev = len(closed) - n_def

out = ["# Burn-down status", "", DATA["header"], "",
       f"Closed so far: {n_def} items from `deferred.md` and {n_rev} found in review. "
       f"Closed in part: {len(partly)}. Returned for a decision: {len(decide)}. Not done: {len(notdone)}. "
       f"Open items found by reviewers: {len(DATA['openEngineering'])} for engineering and "
       f"{len(DATA['openOwner'])} for the owner or an operator.", ""]

def label(cid):
    if is_deferred_id(cid):
        return DATA["labels"].get(cid, cid)
    kind = " (accepted default)" if items[cid].get("src") == "decA" else " (found in review)"
    return DATA["labels"].get(cid, cid) + kind

out += ["## Closed", "", "| Item | Round | Commits |", "|---|---|---|"]
for k, v in closed:
    out.append(f"| {cell(label(k))} | {v['round']} | {', '.join('`'+c+'`' for c in v['commits'])} |")

def table(title, rows, intro=None):
    res = ["", f"## {title}", ""]
    if intro:
        res += [intro, ""]
    res += ["| Item | Commits | What remains |", "|---|---|---|"]
    for k, v in rows:
        res.append(f"| {cell(DATA['labels'].get(k, k))} | {', '.join('`'+c+'`' for c in v['commits'])} | {cell(v['remains'])} |")
    return res

out += table("Closed in part", partly)
out += table("Returned for a decision", decide)
if notdone:
    out += table("Not done", notdone)
out += ["", "## Open items found by reviewers", "", "### For engineering", "", DATA["openEngineeringIntro"], ""]
out += [f"- {cell(x)}" for x in DATA["openEngineering"]]
out += ["", "### For the owner or an operator", "", DATA["openOwnerIntro"], ""]
out += [f"- {cell(x)}" for x in DATA["openOwner"]]
open(os.path.join(SP, "handoff/burndown-status.md"), "w").write("\n".join(out) + "\n")
print(f"closed {n_def} deferred + {n_rev} review; partly {len(partly)}; decision {len(decide)}; not done {len(notdone)}; "
      f"open eng {len(DATA['openEngineering'])}; open owner {len(DATA['openOwner'])}")
