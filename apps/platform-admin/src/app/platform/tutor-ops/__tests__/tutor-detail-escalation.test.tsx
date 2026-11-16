// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import enMessages from "../../../../../messages/en.json";
import { scopedClientMessages } from "@/i18n/messages";
import { adaptTutorOpsReadiness } from "@/lib/platform-api/tutor-ops-shared";
import { TutorDetailClient } from "../[slug]/TutorDetailClient";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined, push: () => undefined }),
}));

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
});

describe("A02 TutorDetailClient read-only escalation notice", () => {
  it("renders PLATFORM_ADMIN escalation notice on Controls tab when canManage is false", async () => {
    const matrix = adaptTutorOpsReadiness({
      generatedAt: "2026-08-13T10:00:00.000Z",
      windowDays: 7,
      tutors: [
        {
          tutorKey: "nova",
          profileVersion: "1.0.0",
          personaVersion: "nova-tutor@2026.07",
          toolsetVersion: "all-tutors@1",
          actionPolicyVersion: "standard@1",
          domainTools: ["read_math_work"],
          modelFamilyBinding: "aivo-educore",
          trainingDatasetManifestIds: ["nova-agent@v1"],
          deploymentStage: "canary",
          rolloutPercent: 25,
          readinessState: "deployed",
          reasonCodes: [],
          control: { paused: false, killSwitch: false, reason: "" },
          gate: { available: true, reasonCode: "available", reason: "ok" },
          lifecycle: { persisted: true, stage: "canary", rolloutPercent: 25, recertRequired: false, reason: "canary" },
          tools: [],
          activeSessions: { state: "ok", count: 0, basis: "db" },
          openIncidents: { state: "ok", count: 0 },
          metrics: { turns: 0, accepted: 0, fallbackRate: 0, invalidActionRate: 0, avgLatencyMs: 0, servingModes: {} },
        },
      ],
    });

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root!.render(
        <NextIntlClientProvider
          locale="en"
          timeZone="UTC"
          messages={scopedClientMessages(enMessages, ["tutorOps", "tutorControlConfirm"]) as AbstractIntlMessages}
        >
          <TutorDetailClient
            row={matrix.tutors[0]}
            traces={null}
            tracesState="unavailable"
            tracesReasonCode="http_503"
            incidents={null}
            incidentsState="unavailable"
            readinessProvenance={{ source: "tutor-svc", readAt: "2026-08-13T10:00:00.000Z" }}
            canManage={false}
            operatorName="Viewer Op"
            operatorEmail="viewer@aivolearning.com"
          />
        </NextIntlClientProvider>,
      );
    });

    const controlsTab = [...container.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === enMessages.platformB.tutorOps.detail.tab6,
    );
    expect(controlsTab).toBeTruthy();

    await act(async () => {
      controlsTab!.click();
    });

    const banner = container.querySelector('[data-testid="tutor-detail-readonly-escalation"]');
    expect(banner).not.toBeNull();
    expect(banner!.textContent).toContain("PLATFORM_ADMIN");
  });
});
