"""Retain the complete audit denominator; never translate subset tests to a pass."""
from pathlib import Path
import csv

ROOT = Path(__file__).resolve().parents[1] / "docs" / "admin-saas"
PARTIAL_ACCEPTANCE = {
    "SAAS01", "SAAS02", "SAAS04", "SAAS05", "SAAS06", "SAAS08", "SAAS09",
    "SAAS10", "SAAS11", "SAAS16", "SAAS20", "SAAS25", "SAAS29", "SAAS30",
}
REGRESSION_SUBSETS = {"SAAS02", "SAAS05", "SAAS06", "SAAS09", "SAAS10", "SAAS16", "SAAS20"}
PARTIAL_CAPABILITIES = {
    "CAP01", "CAP02", "CAP03", "CAP05", "CAP09", "CAP11", "CAP12",
    "CAP08", "CAP17", "CAP20", "CAP27", "CAP28", "CAP29", "CAP34", "CAP35",
}
AUTHORITY_CAPABILITIES = {
    "CAP02": "PARTIAL — native sessions/workspace membership/additional roles revalidated; sid-less/external/all-service and suspension convergence still open",
    "CAP03": "PARTIAL — staff legacy aliases refused; customer DTO/audit/revocation repaired; governed migrations and full managed HTTP/UI journeys still open",
    "CAP08": "PARTIAL — SCIM user writes/audit/revocation/token scope repaired; groups and real IdP lifecycle remain open",
    "CAP27": "PARTIAL — support and identity/SCIM user/grant audit transactions repaired; all other business producers still require closure",
}
AUTHORITY_ACCEPTANCE = {
    "SAAS05": "PARTIAL — native session/member/additional-role readback covered; sid-less/external/all-service and suspension convergence open",
    "SAAS06": "PARTIAL — legacy staff mutation refusals and safe customer DTO owner tested; complete alias/step-up/managed lifecycle still open",
    "SAAS09": "PARTIAL — SCIM user and delegated grant audit rollback plus legacy user rollback covered; full producer/outbox/crash matrix open",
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
            if identifier in AUTHORITY_ACCEPTANCE:
                row["implementationStatus"] = AUTHORITY_ACCEPTANCE[identifier]
                row["evidenceArtifactsForFixedPlatform"] += (
                    "; Evidence_Notes/authority-repair.md; scripts/src/admin-saas-authority.test.ts"
                )
        else:
            row["implementationFixStatus"] = (
                "PARTIAL — see IMPLEMENTATION_STATUS.md"
                if row["capabilityId"] in PARTIAL_CAPABILITIES else "OPEN — original scope retained"
            )
            row["realServiceE2E"] = "NOT RUN — subset regression checks are not full service E2E"
            row["deployedVerification"] = "NOT RUN — development only"
            if row["capabilityId"] in AUTHORITY_CAPABILITIES:
                row["implementationFixStatus"] = AUTHORITY_CAPABILITIES[row["capabilityId"]]
    with (ROOT / destination).open("w", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=fields, lineterminator="\n")
        writer.writeheader()
        writer.writerows(rows)
    print(f"{destination}: preserved {len(rows)} rows; no full acceptance passes claimed.")

update("Platform_Admin_SaaS_Acceptance_Ledger.csv", "Current_Acceptance_Ledger.csv", True)
update("Platform_Admin_SaaS_Capability_Matrix.csv", "Current_Capability_Matrix.csv", False)
