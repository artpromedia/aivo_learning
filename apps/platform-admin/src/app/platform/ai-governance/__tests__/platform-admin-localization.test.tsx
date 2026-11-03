import { describe, expect, it, vi } from "vitest";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { scopedClientMessages } from "@/i18n/messages";
import { SectionStateProvider } from "@/components/ui/SectionState";
import deMessages from "../../../../../messages/de.json";
import { AiGovernanceClient } from "../AiGovernanceClient";
import { AuditClient } from "../../audit/AuditClient";
import { EmailsClient } from "../../emails/EmailsClient";
import { EvidencePanel } from "../../compliance/EvidencePanel";
import { ConfigClient } from "../../config/ConfigClient";
import { ExportsClient } from "../../exports/ExportsClient";
import { ExportWizard } from "@/components/export/ExportWizard";
import { ExportJobCard } from "@/components/export/ExportJobCard";
import { ReadOnlyNotice } from "@/components/ui/PermissionStates";
import { DiffViewer } from "@/components/ui/OperationReceipt";
import { ReleaseEvidence } from "../../compliance/ReleaseEvidence";
import { TutorReleaseEvidence } from "../../compliance/TutorReleaseEvidence";
import { PolicyApproval } from "../../compliance/PolicyDependencies";
import type { TutorCertification, TutorCoverage, TutorEvidenceRead } from "@/lib/platform-api/tutor-release-evidence";
import type { ExportJob } from "@aivo/admin-contracts/export-policy";

const navigation = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => navigation,
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/platform",
}));

vi.mock("@/components/auth/useStepUp", () => ({
  useStepUp: () => ({ run: vi.fn(), node: null }),
}));

const operator = { name: "Anna Beispiel", email: "anna@example.test", initials: "AB" };

function render(element: ReactNode, namespaces: readonly string[]) {
  return renderToStaticMarkup(
    <NextIntlClientProvider
      locale="de"
      timeZone="UTC"
      messages={scopedClientMessages(deMessages, namespaces) as AbstractIntlMessages}
    >
      <SectionStateProvider>{element}</SectionStateProvider>
    </NextIntlClientProvider>,
  );
}

describe("platform-admin route-scoped German copy", () => {
  it("renders the AI governance client with its route payload", () => {
    const html = render(<AiGovernanceClient />, ["aiGovernance"]);
    expect(html).toContain(deMessages.platformB.aiGovernance.usageHeading);
    expect(html).not.toContain("AI governance");
  });

  it("renders the audit client with its route payload", () => {
    const html = render(<AuditClient canManage={false} />, ["audit"]);
    expect(html).toContain(deMessages.platformB.audit.gridHeading);
    expect(html).not.toContain("Global audit");
  });

  it("renders email outbox copy with its route payload", () => {
    const html = render(<EmailsClient canManage={false} operator={operator} />, ["emails"]);
    expect(html).toContain(deMessages.platformB.emails.gridHeading);
    expect(html).not.toContain("Email delivery");
  });

  it("renders compliance evidence copy with its route payload", () => {
    const html = render(
      <EvidencePanel
        bundles={[]}
        state={"unavailable" as never}
        source="compliance"
        readAt="2025-01-01T00:00:00.000Z"
        operator={operator}
      />,
      ["compliance", "complianceWork"],
    );
    expect(html).toContain(deMessages.platformB.complianceWork.evidence.title);
    expect(html).not.toContain("Evidence bundles");
  });

  it("renders release, tutor, and policy evidence copy in German", () => {
    const unavailable = {
      state: "unavailable",
      data: null,
      source: "tutor-evidence",
      readAt: "2025-01-01T00:00:00.000Z",
      reasonCode: "not_configured",
      retryable: false,
    } satisfies TutorEvidenceRead<TutorCertification> & TutorEvidenceRead<TutorCoverage>;
    const html = render(
      <>
        <ReleaseEvidence />
        <TutorReleaseEvidence
          certification={unavailable}
          coverage={unavailable}
        />
        <PolicyApproval policy={{ version: "v1", status: "draft" }} />
      </>,
      ["compliance", "complianceWork"],
    );
    expect(html).toContain(deMessages.platformB.compliance.manifest.title);
    expect(html).toContain(deMessages.platformB.compliance.tutorEvidence.title);
    expect(html).toContain(deMessages.platformB.complianceWork.dependencies.policyStatus.draft);
    expect(html).not.toContain("Release manifest preview");
  });

  it("renders configuration copy with its route payload", () => {
    const html = render(<ConfigClient canManage={false} operator={operator} />, [
      "config",
      "configWork",
      "operationReceipt",
    ]);
    expect(html).toContain(deMessages.platformB.configWork.loading);
  });

  it("renders export client and wizard copy with their route payload", () => {
    const html = render(
      <>
        <ExportsClient role={"platform_admin" as never} canManage={false} operator={operator} />
        <ExportWizard
          datasets={["platform.tenants"]}
          availableFields={() => [{ key: "name", label: deMessages.platformB.exportsWork.fields.organizationName }]}
          scopeSummary={deMessages.platformB.exportsWork.scopeSummary}
          estimateRows={async () => 1}
          requiresStepUp={() => false}
          onStepUp={async () => null}
          onSubmit={async () => "job-1"}
          onClose={() => undefined}
        />
      </>,
      ["exports", "exportsWork", "exportWizard", "exportJob"],
    );
    expect(html).toContain(deMessages.platformB.exportWizard.title);
    expect(html).toContain(deMessages.platformB.exportWizard.steps.dataset);
    expect(html).not.toContain("Start export");
  });

  it("renders export job status labels in German", () => {
    const job = {
      id: "job-1",
      dataset: "platform.tenants",
      status: "ready",
      requestedBy: "Anna Beispiel",
      requestedAt: "2025-01-01T00:00:00.000Z",
      scopeSummary: "Alle Organisationen",
      reason: "Quartalsprüfung",
      reference: null,
      rowCount: 3,
      sizeBytes: 1024,
      checksum: null,
      expiresAt: null,
      errorClass: null,
      auditRef: null,
      downloads: [],
    } as ExportJob;
    const html = render(
      <ExportJobCard job={job} />,
      ["exports", "exportsWork", "exportWizard", "exportJob"],
    );
    expect(html).toContain(deMessages.platformB.exportJob.statuses.ready);
  });

  it("renders permission state copy in German", () => {
    const html = render(
      <ReadOnlyNotice grantor="Sicherheitsleitung" grantedOn="heute" />,
      ["leads", "permissionStates"],
    );
    expect(html).toContain(
      deMessages.platformB.permissionStates.readOnlyBody
        .replace("{grantor}", "Sicherheitsleitung")
        .replace("{grantedOn}", "heute"),
    );
    expect(html).not.toContain("Read-only access");
  });

  it("renders operation receipt labels in German", () => {
    const html = render(
      <DiffViewer diff={[{ field: "status", before: "draft", after: "active" }]} />,
      ["config", "configWork", "operationReceipt"],
    );
    expect(html).toContain(deMessages.platformB.operationReceipt.before);
    expect(html).toContain(deMessages.platformB.operationReceipt.after);
  });
});
