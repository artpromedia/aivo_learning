import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { scopedClientMessages } from "@/i18n/messages";
import enMessages from "../../../../messages/en.json";
import deMessages from "../../../../messages/de.json";
vi.mock("@/components/auth/useStepUp", () => ({ useStepUp: () => ({ run: vi.fn(), node: null }) }));
import { PrivacyJobDetails } from "@/app/platform/privacy/jobs/PrivacyJobsClient";
import { adaptPrivacyJob } from "../privacy-execution";

const render = (job: ReturnType<typeof adaptPrivacyJob>, locale = "en") => renderToStaticMarkup(
  <NextIntlClientProvider locale={locale} timeZone="UTC" messages={scopedClientMessages(locale === "de" ? deMessages : enMessages, []) as AbstractIntlMessages}>
    <PrivacyJobDetails job={job} />
  </NextIntlClientProvider>,
);

describe("privacy job evidence rendering", () => {
  it("renders complete as scoped with pending owners and actionable failures", () => {
    const job = adaptPrivacyJob({ id: "job", tenant_id: "tenant", status: "complete", operation: "erase", receipt_json: { scope: "declared_classes", externalOwnersPending: ["object-store"], checkpointDigest: "digest" }, checkpoint_json: { __owners: { storage: { ok: false, error: "offline", counts: { erased: 0 } } } } });
    const html = render(job);
    for (const text of ["complete", "fullDsarConfirmed: false", "does not fulfill a full DSAR", "object-store", "Action required", "offline", "digest", "B08/BR12"]) expect(html).toContain(text);
  });
  it("does not silently equate every blocked job with legal hold", () => {
    const job = adaptPrivacyJob({ id: "job", tenant_id: "tenant", status: "blocked" });
    const html = render(job);
    expect(html).toContain("legal hold or unclassified data");
    expect(html).toContain("does not expose the block reason");
    expect(html).toContain("No owner receipts recorded");
  });
  it("translates missing evidence and owner failures without changing API values", () => {
    const job = adaptPrivacyJob({ id: "raw-job", tenant_id: "raw-tenant", status: "blocked", checkpoint_json: { __owners: { storage: { ok: false, error: "RAW_OFFLINE", counts: { erased: 0 } } } } });
    const html = render(job, "de");
    expect(html).toContain(deMessages.d05Operations.privacyJobs.ownerFailure);
    expect(html).toContain(deMessages.d05Operations.privacyJobs.notRecorded);
    expect(html).toContain(deMessages.d05Operations.privacyJobs.fields.checkpointDigest);
    expect(html).toContain("RAW_OFFLINE");
    expect(html).toContain("raw-job");
    expect(html).not.toContain("d05Operations.privacyJobs.");
  });
});
