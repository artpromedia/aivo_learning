"""Compare supplied review examples with a generated-activity ID inventory. Python 3.9+."""
import argparse
from collections import Counter
import csv
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
DESIGN = ROOT / "Prototype" / "gate3b"


def rows(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def analyse(fixture, out):
    if fixture:
        source = json.loads(fixture.read_text(encoding="utf-8"))
        main_tags = {r["tag"] for r in source["templates"]}
    else:
        matrix = rows(ROOT / "Integration" / "Template-crosswalk.csv")
        main_tags = {r["Main tag at 8771b9f1"] for r in matrix if r["Main tag at 8771b9f1"]}
    main_ids = {s.rsplit("@", 1)[0] for s in main_tags}
    templates = json.loads((DESIGN / "registry.json").read_text(encoding="utf-8"))["templates"]
    registry = {r["id"]: r for r in templates}
    tags = {r["id"] + "@" + str(r["version"]) for r in templates}
    examples = rows(DESIGN / "coverage.csv")
    writer = csv.writer(out)
    writer.writerow(["Tutor", "Subject", "Example grade", "Title", "Design reference only",
                     "New ID count", "New IDs", "Existing IDs with proposed version changes",
                     "Selection slots as designed", "s7 design", "Outside proposed band list",
                     "Decision to review", "Prototype evidence", "Review status", "Hosted review"])
    counts = Counter()
    used = set()
    for row in examples:
        steps = [row["Step " + str(n)] for n in range(1, 9)]
        if steps[0] != "welcome" or steps[2] != "teach":
            raise ValueError("Unexpected structural steps in " + row["Title"])
        grade = int(row["Instructional example"].replace("K", "0"))
        band = "k5" if grade <= 5 else "6-8" if grade <= 8 else "9-12"
        order = [(f"s{i}", template) for i, template in enumerate(steps, 1) if i not in (1, 3)]
        names = {key for _, key in order}
        used.update(names)
        new = sorted(names - main_ids)
        changed = sorted(k for k in names & main_ids if k + "@" + str(registry[k]["version"]) not in main_tags)
        outside = [sid + " " + k for sid, k in order if band not in registry[k]["bands"]]
        select = sum(registry[k]["demand"] == "selection" for _, k in order)
        decisions = []
        if outside:
            decisions.append("Band exception needs review")
        if row["Scoring design"] == "unscored" and registry[steps[6]]["judgement"] == "keyed":
            decisions.append("Keep unscored. Hold any separate technique check for approval")
        for sid, k in order:
            if sid not in registry[k]["slots"] or row["Tutor"].lower() not in registry[k]["tutors"]:
                decisions.append("Check tutor or slot permission for " + sid)
        counts.update(new=bool(new), outside=bool(outside), slots=len(outside),
                      over=select > 2, reported="Browser completion" in row["Completion"])
        writer.writerow([row["Tutor"], row["Subject"], row["Instructional example"], row["Title"],
                         row["Skill reference"], len(new), ", ".join(new), ", ".join(changed), select,
                         steps[6], ", ".join(outside), ". ".join(decisions), row["Completion"],
                         row["Curriculum review"], row["Open example"]])
    print(f"{len(tags)} proposed tags, {len(tags & main_tags)} exact matches, {len(set(registry) - main_ids)} new IDs.",
          f"{len(used)} proposed IDs used across {len(examples)} examples.",
          f"{counts['new']} examples need a new ID. {counts['over']} exceed two selection slots in the design.",
          f"{counts['slots']} proposed band exceptions across {counts['outside']} examples.",
          f"{counts['reported']} example(s) report a browser completion in the supplied CSV.",
          sep="\n", file=sys.stderr)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--fixture", type=Path, help="Optional generated-activity-contract.json from a newer checkout")
    parser.add_argument("--output", type=Path, help="Write UTF-8 CSV here. Default is standard output.")
    args = parser.parse_args()
    if args.output:
        with args.output.open("w", encoding="utf-8-sig", newline="") as target:
            analyse(args.fixture, target)
    else:
        analyse(args.fixture, sys.stdout)
