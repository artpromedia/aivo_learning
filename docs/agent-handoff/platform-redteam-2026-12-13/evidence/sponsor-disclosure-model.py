#!/usr/bin/env python3
"""A model of the sponsor disclosure rule as written in proposal-d14-dashboard-data.md section 1.4a
(commit e6d6fa53), and a reader who knows membership and uses every published figure together.

A learner is identified by the base region they sit in (the set of cohorts they belong to), because a
reader who knows membership cannot tell two learners of one base region apart. A world is the number
of active learners in each base region.

variant "written": minutes are published for every row the row rule leaves; rates for the rows the
                   rate rule leaves (the text of 1.4a).
variant "together": a row's minutes are published only where its rate is (minutes and rates share
                    one set of rows).
variant "all": every cohort's minutes and rate when every region passes the pair test, none when
               one fails; the total follows its own pair test.
variant "prefix": the longest run of cohorts, in id order, whose regions all pass.

Usage: python3 sponsor-disclosure-model.py                 the two examples, every variant
       python3 sponsor-disclosure-model.py search          the search, every variant (slow)
       python3 sponsor-disclosure-model.py search all      the search for one variant

Minutes are modelled as zero or not zero. This is a model of the proposal's text, not of code.
"""
import itertools, sys
from collections import defaultdict

MIN = 5
VARIANTS = tuple(sys.argv[2].split(",")) if len(sys.argv) > 2 else ("written", "together", "all", "prefix")

def ok_pair(a, n):
    i = n - a
    return (a == 0 or a >= MIN) and (i == 0 or i >= MIN)

def atoms(regions, rows):
    """Group base regions by their membership pattern over the given cohort ids."""
    g = defaultdict(list)
    for r in regions:
        g[tuple(c in r for c in rows)].append(r)
    return list(g.values())

def row_rule(sizes, cohort_ids):
    regions = [r for r, n in sizes.items() if n > 0]
    counted = {c: sum(n for r, n in sizes.items() if c in r) for c in cohort_ids}
    pub = sorted(c for c in cohort_ids if counted[c] >= MIN)
    while True:
        failing = [a for a in atoms(regions, pub) if 0 < sum(sizes[r] for r in a) < MIN]
        if not failing or not pub:
            break
        cands = [c for c in pub if any(c in r for a in failing for r in a)]
        pub.remove(max(cands) if cands else max(pub))
    return pub, counted

def rate_rule(sizes, active, pub):
    regions = [r for r, n in sizes.items() if n > 0]
    rate = list(pub)
    total = True
    while True:
        failing = [a for a in atoms(regions, rate)
                   if not ok_pair(sum(active[r] for r in a), sum(sizes[r] for r in a))]
        if not failing:
            break
        cands = [c for c in rate if any(c in r for a in failing for r in a)]
        if cands:
            rate.remove(max(cands))
        elif rate:
            rate.remove(max(rate))
        else:
            total = False
            break
    return rate, total

def published(sizes, active, cohort_ids, variant):
    """Everything a reader gets, as a hashable value."""
    regions = [r for r, n in sizes.items() if n > 0]
    pub, counted = row_rule(sizes, cohort_ids)
    u = sum(sizes.values())
    if 0 < u < MIN:                                  # the total's minutes and rate are withheld
        return ("small-total",)
    if variant in ("written", "together"):
        rate, total = rate_rule(sizes, active, pub)
        minute_rows = pub if variant == "written" else rate
        total_minutes = True if variant == "written" else total
    else:
        def passes(rows):
            return all(ok_pair(sum(active[r] for r in a), sum(sizes[r] for r in a)) for a in atoms(regions, rows))
        total = passes([])
        total_minutes = True
        if variant == "all":            # every cohort's usage, or none
            rate = list(pub) if passes(pub) else []
        elif variant == "prefix":       # the longest run of cohorts, in id order, that passes
            rate = []
            for k in range(len(pub), -1, -1):
                if passes(pub[:k]):
                    rate = list(pub[:k]); break
        minute_rows = rate
    out = [("rate-rows", tuple(rate)), ("total-rate", total), ("minute-rows", tuple(minute_rows))]
    for c in rate:
        out.append(("active", c, sum(active[r] for r in regions if c in r)))
    if total:
        out.append(("active", "T", sum(active[r] for r in regions)))
    # minutes: a sum over a set is zero exactly when nobody in the set is active
    rows = [frozenset(r for r in regions if c in r) for c in minute_rows]
    if total_minutes:
        rows.append(frozenset(regions))
    for coef in itertools.product((-1, 0, 1), repeat=len(rows)):
        v = {r: sum(k for k, row in zip(coef, rows) if r in row) for r in regions}
        if all(x >= 0 for x in v.values()) and any(x > 0 for x in v.values()):
            support = tuple(sorted((r for r in regions if v[r] > 0), key=sorted))
            out.append(("minutes>0", support, any(active[r] > 0 for r in support)))
    return tuple(sorted(set(out), key=repr))

def leaks(sizes, cohort_ids, variant):
    """Worlds grouped by what is published. What a reader may learn about a group of 5 or more is that
    nobody is active, everybody is, or at least 5 are and at least 5 are not. A leak is anything
    sharper that holds in every world of a class:
      small-same: the learners known to be all active (or all inactive) number 1 to 4 in all;
      small-mixed: among the other learners, a known group whose active count is fixed and where the
                   active or the inactive learners number 1 to 4."""
    regions = [r for r, n in sizes.items() if n > 0]
    classes = defaultdict(list)
    for combo in itertools.product(*[range(sizes[r] + 1) for r in regions]):
        active = dict(zip(regions, combo))
        classes[published(sizes, active, cohort_ids, variant)].append(combo)
    found = []
    idx = range(len(regions))
    for out, worlds in classes.items():
        all_act = [i for i in idx if all(w[i] == sizes[regions[i]] for w in worlds)]
        none_act = [i for i in idx if all(w[i] == 0 for w in worlds)]
        for kind, grp in (("all active", all_act), ("all inactive", none_act)):
            n = sum(sizes[regions[i]] for i in grp)
            if 1 <= n < MIN:
                found.append(("small-same " + kind, tuple(regions[i] for i in grp), n, None, worlds[0]))
        rest = [i for i in idx if i not in all_act and i not in none_act]
        for k in range(1, len(rest) + 1):
            for g in itertools.combinations(rest, k):
                acts = {sum(w[i] for i in g) for w in worlds}
                if len(acts) == 1:
                    a = next(iter(acts)); n = sum(sizes[regions[i]] for i in g)
                    if 1 <= a < MIN or 1 <= n - a < MIN:
                        found.append(("small-mixed", tuple(regions[i] for i in g), n, a, worlds[0]))
    return found, len(classes)

def name(r):
    return "+".join(sorted(r)) if r else "no cohort"

if __name__ == "__main__":
    F = frozenset
    print("== Example 1: C1 of 5 (nobody active), 7 learners in no cohort (5 active)")
    sizes = {F(["c1"]): 5, F(): 7}
    for variant in VARIANTS:
        act = {F(["c1"]): 0, F(): 5}
        out = published(sizes, act, ["c1"], variant)
        lk, _ = leaks(sizes, ["c1"], variant)
        hit = lk
        print(f"  {variant}: rate rows {dict((o[0], o[1:]) for o in out if o[0] in ('rate-rows','total-rate','minute-rows'))}")
        for kind, g, n, a, w in hit:
            print(f"    leak ({kind}) in world {w}: group [{', '.join(name(r) for r in g)}] of {n}, active {a}")
    print("== Example 2: five disjoint cohorts of 5, one active learner in each")
    ids = ["c1", "c2", "c3", "c4", "c5"]
    sizes = {F([c]): 5 for c in ids}
    for variant in VARIANTS:
        act = {F([c]): 1 for c in ids}
        out = published(sizes, act, ids, variant)
        head = dict((o[0], o[1:]) for o in out if o[0] in ("rate-rows", "total-rate", "minute-rows"))
        tot = [o for o in out if o[0] == "active"]
        print(f"  {variant}: {head} active figures {tot}")
        lk, _ = leaks(sizes, ids, variant)
        for kind, g, n, a, w in lk[:3]:
            print(f"    leak ({kind}) in world {w}: group [{', '.join(name(r) for r in g)}] of {n}, active {a}")
        print(f"    leaks found in this layout: {len(lk)}")
    if len(sys.argv) > 1 and sys.argv[1] == "search":
        for variant in VARIANTS:
            # every layout of two cohorts, region sizes from a small set, every activity pattern
            n_lay = n_leaky = 0
            regs2 = [F(), F(["c1"]), F(["c2"]), F(["c1", "c2"])]
            for combo in itertools.product((0, 1, 4, 5, 6, 10), repeat=4):
                if sum(combo) == 0:
                    continue
                sizes = dict(zip(regs2, combo))
                lk, _ = leaks(sizes, ["c1", "c2"], variant)
                n_lay += 1
                n_leaky += 1 if lk else 0
            print(f"two cohorts, {variant}: {n_lay} layouts, {n_leaky} with a leak")
            # three cohorts, regions of 0 or 5, at most five regions in use
            regs3 = [F(s) for k in range(4) for s in itertools.combinations(["c1", "c2", "c3"], k)]
            n_lay = n_leaky = 0
            first = None
            for combo in itertools.product((0, 5), repeat=8):
                if not 1 <= sum(1 for x in combo if x) <= 5:
                    continue
                sizes = dict(zip(regs3, combo))
                lk, _ = leaks(sizes, ["c1", "c2", "c3"], variant)
                n_lay += 1
                if lk:
                    n_leaky += 1
                    first = first or (sizes, lk[0])
            print(f"three cohorts, {variant}: {n_lay} layouts, {n_leaky} with a leak")
            if first:
                s, l = first
                print("   first:", {name(r): n for r, n in s.items() if n}, "->", l[0], [name(r) for r in l[1]], "of", l[2], "active", l[3], "world", l[4])
