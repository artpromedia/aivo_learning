"""Retain the complete audit denominator; never translate subset tests to a pass."""
from pathlib import Path
import csv

ROOT = Path(__file__).resolve().parents[1] / "docs" / "admin-saas"
PARTIAL_ACCEPTANCE = {
    "SAAS01", "SAAS02", "SAAS04", "SAAS05", "SAAS06", "SAAS08", "SAAS09",
    "SAAS10", "SAAS11", "SAAS16", "SAAS20", "SAAS25", "SAAS29", "SAAS30",
}
REGRESSION_SUBSETS = {"SAAS02", "SAAS05", "SAAS10", "SAAS16", "SAAS20"}
PARTIAL_CAPABILITIES = {
    "CAP01", "CAP02", "CAP03", "CAP05", "CAP09", "CAP11", "CAP12",
    "CAP17", "CAP20", "CAP27", "CAP28", "CAP29", "CAP34", "CAP35",
}

def update(source, destination, acceptance):
    with (ROOT / source).open(newline="") as file:
        reader = csv.DictReader(file)
        fields = reader.fieldnames
        rows = list(reader)
    for row in rows:
        if acceptance:
            identifier = row["acceptanceId"]
            row["implementationStatus"] = (
                "PARTIAL — see IMPLEMENTATION_STATUS.md"
                if identifier in PARTIAL_ACCEPTANCE else "OPEN — not repaired/verified in this change"
            )
            row["executionStatus"] = (
                "REGRESSION SUBSET ONLY — full scenario not executed"
                if identifier in REGRESSION_SUBSETS else "NOT EXECUTED — full acceptance remains open"
            )
            row["evidenceArtifactsForFixedPlatform"] = (
                "IMPLEMENTATION_STATUS.md; scripts/src/admin-saas-regression.test.ts; "
                "scripts/src/migration-smoke.test.mjs; scripts/src/staff-browser-smoke.mjs"
            )
        else:
            row["implementationFixStatus"] = (
                "PARTIAL — see IMPLEMENTATION_STATUS.md"
                if row["capabilityId"] in PARTIAL_CAPABILITIES else "OPEN — original scope retained"
            )
            row["realServiceE2E"] = "NOT RUN — subset regression checks are not full service E2E"
            row["deployedVerification"] = "NOT RUN — development only"
    with (ROOT / destination).open("w", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)
    print(f"{destination}: preserved {len(rows)} rows; no full acceptance passes claimed.")

update("Platform_Admin_SaaS_Acceptance_Ledger.csv", "Current_Acceptance_Ledger.csv", True)
update("Platform_Admin_SaaS_Capability_Matrix.csv", "Current_Capability_Matrix.csv", False)
