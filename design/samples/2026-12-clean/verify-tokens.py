#!/usr/bin/env python3
"""Check the Gate A map and contrast ledger offline with the Python standard library.

Run directly for standalone review. Add --repo ROOT to compare the package JSON
at the review base. Add --studio DIR to compare the original, extracted v15 files.
Use --samples DIR to check a different snapshot without installing this script there.
"""
import argparse
import csv
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

# Hash each complete sorted list of (JSON pointer or declaration path, old value).
# Metadata fields starting with "$" are comments and never enter the generator.
SOURCE = {
    "Package": (1605, "24118152c0d9ec7fc8a0a8ae2e40d971d10c87382773faf66aed28a122c9a458"),
    "Studio": (359, "ab15514de325b62862f654bd9d12bb5d67285c586dd2b3de240f941aa4da814b"),
    "Adult": (36, "7dcc0f0c38c9ace3fb7aa3fa3d2b4847df02b78cd78a6c1b83d341539cf51644"),
    "Frontend": (4, "6d142c454a8476b1d1665bb95e07392732ab21254497afd66401667329f8d560"),
    "Types": (24, "53a0c85f79c72d5247e92ea1113a6b859b759f9db43ad00601c868306757be92"),
}
PAIR_INPUTS = "4cd1e475d239935ea5db452ad7a51a135333d7df7d446e0ff4e9da8b0d387934"
CORE = {
    "ink": "#28233F", "muted": "#5D5671", "page": "#F9F8FE", "surface": "#FFFFFF",
    "soft": "#F1F0F6", "boundary": "#817D94", "operator": "#211E30", "line": "#E4E0EC",
    "accent": "#6331C8", "mark": "#7C3AED", "focus": "#1649AD",
    "warmInk": "#143F35", "warmPage": "#FFFAF1",
}
TUTORS = "nova sage spark chrono pixel echo harmony atlas cadence vigor lingua forge compass muse homework".split()
DISPOSITIONS = set("Alias Retain Retire Override Content Reference Illustration Option Preference".split())


def digest(rows):
    data = json.dumps(sorted(rows), ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(data).hexdigest()


def flatten(obj, path=""):
    if isinstance(obj, (dict, list)):
        for key, value in (obj.items() if isinstance(obj, dict) else enumerate(obj)):
            if str(key).startswith("$"):
                continue
            escaped = str(key).replace("~", "~0").replace("/", "~1")
            yield from flatten(value, path + "/" + escaped)
    else:
        yield [path, obj if isinstance(obj, str) else json.dumps(obj)]


def luminance(hex_color):
    if not re.fullmatch("#[0-9A-Fa-f]{6}", hex_color):
        raise ValueError("Expected an opaque RGB value, got " + hex_color)
    def linear(byte):
        channel = int(byte, 16) / 255
        return channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4
    r, g, b = [linear(hex_color[i:i + 2]) for i in (1, 3, 5)]
    return 0.2126*r + 0.7152*g + 0.0722*b


def contrast(fg, bg):
    lo, hi = sorted([luminance(fg), luminance(bg)])
    return (hi + 0.05) / (lo + 0.05)


def expect(condition, reason):
    if not condition:
        raise ValueError(reason)


def read_rows(path, header):
    with path.open(encoding="utf-8-sig", newline="") as handle:
        columns, *rows = csv.reader(handle)
    expect(columns == header, f"Unexpected columns in {path.name}")
    expect(all(len(row) == len(header) and all(row) for row in rows), f"Incomplete row in {path.name}")
    return rows


def run(args):
    files = ["token-map.csv", "token-contrast.csv", "base.css"]
    missing = [x for x in files if not (args.samples / x).is_file()]
    expect(not missing, "Missing " + ", ".join(missing))
    rows = read_rows(args.samples / files[0], ["Source", "Path", "Old", "Proposed key", "Value", "Disposition"])
    records, names, sources = {}, {}, defaultdict(list)
    for source, path, old, dest, value, decision in rows:
        location = source + path
        expect(location not in records, "Duplicate " + location)
        expect(decision in DISPOSITIONS, "Unknown disposition at " + location)
        expect(dest not in names or names[dest] == value, "Inconsistent value for " + dest)
        sources[source].append([path, old])
        names[dest] = value
        records[location] = value
    expect(set(sources) == set(SOURCE), "Unexpected source group")
    for source, (count, expected) in SOURCE.items():
        expect(len(sources[source]) == count and digest(sources[source]) == expected, "Source mismatch in " + source)
    if args.repo:
        path = args.repo / "packages/design-tokens/tokens.json"
        compare_source(path, sources["Package"])
    if args.studio:
        compare_source(args.studio / "Reference/Visual/design-tokens.json", sources["Studio"])
        compare_source(args.studio / "Prototype/adult/adult-register.json", sources["Adult"])
    css = (args.samples / "base.css").read_text(encoding="utf8")
    css_names = {"surface": "white", "mark": "brand", "accent": "primary", "warmInk": "ink", "warmPage": "page"}
    for name, value in CORE.items():
        expect(names["access." + name] == value, "Incorrect core mapping for "+name)
        custom = css_names.get(name, name)
        selector = ":root[data-palette=warm]" if name.startswith("warm") else ":root"
        body = re.search(re.escape(selector) + r"\s*\{([^}]+)\}", css)
        expect(body, "Missing CSS selector " + selector)
        var = re.search(r"--" + custom + r"\s*:\s*(#[a-f\d]+)", body[1], re.I)
        expect(var, "Missing CSS property " + custom)
        actual = var[1].upper()
        if len(actual) == 4:
            actual = "#" + "".join(i * 2 for i in actual[1:])
        expect(actual == value, "CSS differs from map for " + name)
    for grade in ("prek2", "g35", "g68", "g912"):
        for prefix, field in (("root", "type-body"), ("native", "typeBody")):
            base = f"Package/{prefix}/register/{grade}/"
            expect(int(records[base+"target"]) >= 64 and int(records[base+field]) >= 18, "Undersized "+base)
    for k, floor in {"control.target.learner":64, "control.target.simple":96, "control.target.adult":44,
                     "control.target.primary":48, "size.adultBody":16, "size.learnerBody":18}.items():
        expect(int(names[k]) >= floor, "Undersized " + k)
    for k in ("press", "panel", "reduced"):
        expect(records["Package/learnerStage/motion/" + k] == "0", "Motion budget for "+k)
    for k in ("font.readable", "font.latin", "font.round.heading", "font.round.body", "font.locale.ar"):
        expect(k in names, "Missing type role "+k)
    weak = set()
    for t in TUTORS:
        brand, action, tint = [names[f"tutor.{t}.{k}"] for k in ("brand", "action", "tint")]
        if contrast(brand, CORE["surface"]) < 3:
            weak.add(t)
        expect(min(contrast(action, tint),contrast(action, CORE["surface"])) >= 4.5, "Tutor contrast for " + t)
        if t != "homework":
            expect(action == records["Package/root/tutor/"+t] == records["Package/native/tutorColor/"+t],
                   "Inconsistent tutor "+t)
    expect(weak == set("sage spark pixel atlas vigor lingua compass".split()), "Unexpected bright tutor results")
    pairs = read_rows(args.samples / files[1], ["Scope","Pair","Foreground","FG hex","Background","BG hex","Ratio","Minimum","Result"])
    expect(digest([r[:6] + [r[7]] for r in pairs]) == PAIR_INPUTS, "Missing or changed pair definition")
    checks = Counter()
    for scope, detail, _, fg, _, bg, shown, floor, result in pairs:
        score = contrast(fg, bg)
        passed = score >= float(floor)
        expect(floor in {"3","4.5"} and f"{score:.2f}" == shown, "Ratio or minimum for " + detail)
        expect(result == ("Pass" if passed else "Fail"), "Incorrect result for " + detail)
        if scope == "Proposed":
            expect(passed, "Ineligible proposed pair " + detail)
        checks[scope] += 1
    print(f"PASS  {len(rows)} source mappings, {len(names)} consistent destinations, {len(CORE)} CSS colors")
    print(f"PASS  {len(pairs)} ratios recomputed, {checks['Proposed']} proposed pairs meet their thresholds")
    print(f"PASS  {len(TUTORS)} identities, {len(weak)} legacy brand colors below 3:1, all dark alternatives pass")
    print("PASS  register minimums, motion limits and type role coverage")
    if args.studio or args.repo:
        print("PASS  supplied source JSON matches the inventory")


def compare_source(path, expected):
    actual = list(flatten(json.loads(path.read_text(encoding="utf-8-sig"))))
    expect(sorted(expected) == sorted(actual), f"Different source file {path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--samples", type=Path, default=Path(__file__).resolve().parent)
    parser.add_argument("--repo", type=Path)
    parser.add_argument("--studio", type=Path)
    try:
        run(parser.parse_args())
    except (OSError, ValueError, KeyError, csv.Error) as e:
        print("FAIL ", e, file=sys.stderr)
        sys.exit(1)
