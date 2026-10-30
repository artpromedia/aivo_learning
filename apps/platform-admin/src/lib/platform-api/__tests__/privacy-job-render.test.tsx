import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
vi.mock("@/components/auth/useStepUp", () => ({ useStepUp: () => ({ run: vi.fn(), node: null }) }));
import { PrivacyJobDetails } from "@/app/platform/privacy/jobs/PrivacyJobsClient";
import { adaptPrivacyJob } from "../privacy-execution";

describe("privacy job evidence rendering", () => {
  it("renders complete as scoped with pending owners and actionable failures", () => {
    const job = adaptPrivacyJob({ id: "job", tenant_id: "tenant", status: "complete", operation: "erase", receipt_json: { scope: "declared_classes", externalOwnersPending: ["object-store"], checkpointDigest: "digest" }, checkpoint_json: { __owners: { storage: { ok: false, error: "offline", counts: { erased: 0 } } } } });
    const html = renderToStaticMarkup(<PrivacyJobDetails job={job} />);
    for (const text of ["complete", "fullDsarConfirmed: false", "does not fulfill a full DSAR", "object-store", "Action required", "offline", "digest", "B08/BR12"]) expect(html).toContain(text);
  });
  it("does not silently equate every blocked job with legal hold", () => {
    const job = adaptPrivacyJob({ id: "job", tenant_id: "tenant", status: "blocked" });
    const html = renderToStaticMarkup(<PrivacyJobDetails job={job} />);
    expect(html).toContain("legal hold or unclassified data");
    expect(html).toContain("does not expose the block reason");
    expect(html).toContain("No owner receipts recorded");
  });
});
