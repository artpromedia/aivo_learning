"""Generate src/nova-topic-crosswalk.ts from two inputs.

Usage: python generate-nova-topic-crosswalk.py <crosswalk_json> <family_matrix_csv> <output_ts>

O14 (owner accepted the recommended default on 2026-11-15): the crosswalk is
regenerated from committed inputs, never hand-edited, and a drift test fails
on a hand-edit. Status: NOT YET POSSIBLE. Neither input is in the repository
(this script arrived without them in 36b382125), and the committed
nova-topic-crosswalk.ts was edited by hand after it was generated
(8aea0904a, 710a14435, 54166ffff: the TeachingSpec import and
proposedTopicTeachingSpec, learnerJourney "server_program_gated_off" with a
learnerJourneyNote), so this template no longer reproduces it. Until the
inputs are committed, tests/nova-frozen-universe.test.ts holds the
crosswalk to the owner-frozen scope.
"""
import argparse
import csv
import json
from pathlib import Path


parser = argparse.ArgumentParser()
parser.add_argument("crosswalk_json", type=Path)
parser.add_argument("family_matrix_csv", type=Path)
parser.add_argument("output_ts", type=Path)
args = parser.parse_args()

source = json.loads(args.crosswalk_json.read_text())
with args.family_matrix_csv.open(newline="", encoding="utf-8-sig") as family_file:
    family_rows = [row for row in csv.DictReader(family_file) if row["tutor"].lower() == "nova"]

families = [
    {"id": row["familyId"], "title": row["familyTitle"], "tutor": "nova"}
    for row in family_rows
]
canonical = []
for row in source["canonical"]:
    evidence_count = row["evidenceStatementCount"]
    canonical.append({
        **row,
        "mapped": True,
        "compiled": True,
        "semanticallyValidated": True,
        "renderedWeb": True,
        "renderedNative": True,
        "previewJourney": "passed",
        "learnerJourney": "blocked_backend",
        "zeroEvidenceStatements": evidence_count == 0,
    })

proposed = [
    {
        "id": f"{family}:{focus}",
        "family": family,
        "kind": kind,
        "focus": focus,
        "status": "proposed_unbound",
        "spec": spec,
    }
    for family, kind, focus, spec in [
        ("M19", "logic_graph", "venn_sets", {"universe": [1, 12], "setA": "even", "setB": "multiples_of_3"}),
        ("M19", "logic_graph", "conditional", {"p": "a number is a multiple of 4", "q": "it is even", "counterexample": 6}),
        ("M19", "logic_graph", "truth_table", {"op": "implies"}),
        ("M19", "logic_graph", "recursion_trace", {"a1": 3, "add": 4, "n": 5}),
        ("M19", "logic_graph", "shortest_path", {
            "nodes": ["A", "B", "C", "D", "E"],
            "edges": [["A", "B", 2], ["B", "E", 10], ["A", "C", 5], ["C", "D", 1], ["D", "E", 1]],
        }),
        ("M19", "logic_graph", "pattern_vs_proof", {"testedStart": 0, "testedThrough": 39, "counterexample": 40}),
        ("M20", "finance_ledger", "make_change", {"priceCents": 365, "paidCents": 500}),
        ("M20", "finance_ledger", "budget", {"incomeCents": 6000, "expensesCents": [1800, 1250, 975], "savingsGoalCents": 1500}),
        ("M20", "finance_ledger", "discount_tax", {"priceCents": 4000, "discountBasisPoints": 2500, "taxBasisPoints": 800}),
        ("M20", "finance_ledger", "simple_interest", {"principalCents": 100000, "rateBasisPoints": 500, "years": 3}),
        ("M20", "finance_ledger", "compound_interest", {"principalCents": 100000, "rateBasisPoints": 500, "years": 3}),
        ("M20", "finance_ledger", "loan_total", {"principalCents": 200000, "monthlyRateBasisPoints": 100, "payments": 12}),
        ("M20", "finance_ledger", "inflation", {"principalCents": 5000, "rateBasisPoints": 400, "years": 2}),
        ("M20", "finance_ledger", "insurance_ev", {
            "lossCents": 50000, "probabilityBasisPoints": 100, "premiumCents": 800, "riskPreference": "risk_neutral",
        }),
    ]
]

template = '''import type { MathTopicKind } from "./math-topic-map.js";

export interface NovaTopicFamilyDefinition {
  id: `M${string}`;
  title: string;
  tutor: "nova";
}

export const NOVA_TOPIC_FAMILY_DEFINITIONS = __FAMILIES__ as const satisfies readonly NovaTopicFamilyDefinition[];
export type NovaTopicFamilyId = (typeof NOVA_TOPIC_FAMILY_DEFINITIONS)[number]["id"];

export interface NovaCanonicalSkillCrosswalk {
  [key: string]: unknown;
  canonicalSkillId: string;
  grade: string;
  label: string;
  universeRefs: readonly string[];
  mapKey: string;
  resolvedBy: "universeRef" | "skillCode" | "canonicalOnlyRow";
  kind: MathTopicKind;
  family: NovaTopicFamilyId;
  secondaryFamily: NovaTopicFamilyId | null;
  evidenceStatementCount: number;
  mapped: boolean;
  compiled: boolean;
  semanticallyValidated: boolean;
  renderedWeb: boolean;
  renderedNative: boolean;
  previewJourney: "not_run" | "passed";
  learnerJourney: "blocked_backend";
  zeroEvidenceStatements: boolean;
}

export const NOVA_CANONICAL_SKILLS = __CANONICAL__ as const satisfies readonly NovaCanonicalSkillCrosswalk[];

export interface NovaProposedTopic {
  id: string;
  family: "M19" | "M20";
  kind: "logic_graph" | "finance_ledger";
  focus: string;
  status: "proposed_unbound";
  spec: Readonly<Record<string, unknown>>;
}

export const NOVA_PROPOSED_TOPICS = __PROPOSED__ as const satisfies readonly NovaProposedTopic[];
'''

output = template.replace("__FAMILIES__", json.dumps(families, ensure_ascii=False, indent=2))
output = output.replace("__CANONICAL__", json.dumps(canonical, ensure_ascii=False, indent=2))
output = output.replace("__PROPOSED__", json.dumps(proposed, ensure_ascii=False, indent=2))
args.output_ts.write_text(output)
