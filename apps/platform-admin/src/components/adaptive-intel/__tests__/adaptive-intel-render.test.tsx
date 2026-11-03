/**
 * Adaptive Intelligence Operations consoles — server-render tests (node env,
 * no DOM; platform-admin's dashboard-render pattern).
 *
 * Pins:
 *   • Capability Matrix: registry unreachable → the DESIGNED unavailable
 *     state (named, with reason code), never an empty/green table; adapter
 *     downgrades render visibly; verification absence says "No receipt";
 *   • State Gallery: the COMPLETE doc-03 vocabulary renders (8 data states +
 *     12 workflow states + 12 learner states), including the red
 *     internal-only `mock` tile labeled per the doc — and the page component
 *     presents itself as a reference, not runtime state;
 *   • Plan/Retention health: the honest cross-plane unavailable state with
 *     runbook copy — no fabricated metric anywhere.
 */
import type { ComponentProps, ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";

import { loadMessages, scopedClientMessages } from "@/i18n/messages";
import { CapabilityMatrixClient } from "../CapabilityMatrixClient";
import { StateGallery } from "../StateGallery";
import { PlanRetentionHealth } from "../PlanRetentionHealth";
import { adaptCapabilityRegistry } from "@/lib/adaptive-intel/capability-shared";
import {
  DATA_STATES,
  LEARNER_STATES,
  WORKFLOW_STATES,
} from "@/lib/adaptive-intel/state-vocabulary";

// The Capability Matrix reads its product copy from the admin catalogs now
// (UI-STR-06), so rendering it requires the intl context — the same provider
// wrapper the shell-i18n suite uses. timeZone pinned so the "Last verified"
// column formats deterministically under renderToStaticMarkup.
const messages = (await loadMessages("en")) as ComponentProps<
  typeof NextIntlClientProvider
>["messages"];
const renderIntl = (el: ReactElement) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" timeZone="UTC" messages={messages}>
      {el}
    </NextIntlClientProvider>,
  );
const germanMessages = scopedClientMessages(await loadMessages("de"), ["intel", "common"]) as ComponentProps<
  typeof NextIntlClientProvider
>["messages"];
const renderGerman = (el: ReactElement) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="de" timeZone="UTC" messages={germanMessages}>
      {el}
    </NextIntlClientProvider>,
  );

const rows = () =>
  adaptCapabilityRegistry({
    capabilities: [
      {
        capability: "retrieval-check-scoring",
        surface: "learner-review",
        tutor: "spark",
        gradeBand: "3-5",
        locale: "en",
        modality: "text",
        worker: "web-local",
        state: "live",
        lastVerifiedAt: "2026-08-26T10:00:00Z",
        evidenceRef: "vr_9f3a12",
        fallback: "deterministic plan",
        owner: "adaptive-core",
        runbookRef: "RB-ADAPT-01",
      },
      // Claims live but carries NO receipt → must render Not run.
      {
        capability: "oral-reading-asr",
        surface: "learner-studio",
        locale: "en",
        modality: "speech",
        state: "live",
      },
      // Unknown state value → must render Not run, never a healthy default.
      {
        capability: "misconception-detector",
        surface: "teacher-queue",
        locale: "en",
        modality: "text",
        state: "green",
      },
    ],
  });

describe("Capability Matrix — defensive states", () => {
  it("renders scoped German capability copy without the English source", () => {
    const html = renderGerman(
      <CapabilityMatrixClient rows={null} readState="unavailable" reasonCode="http_503" />,
    );
    expect(html).toContain("Die Fähigkeits-Registry konnte nicht gelesen werden");
    expect(html).toContain("Zustände stammen ausschließlich aus den signierten Verifikationsbelegen");
    expect(html).not.toContain("The capability registry could not be read");
  });

  it("registry unreachable renders the designed unavailable state, never a table", () => {
    const html = renderIntl(
      <CapabilityMatrixClient rows={null} readState="unavailable" reasonCode="http_503" />,
    );
    expect(html).toContain("could not be read");
    expect(html).toContain("unknown, not green and not red");
    expect(html).toContain("HTTP_503");
    expect(html).toContain("never renders green");
    expect(html).not.toContain("<table");
    // No capability chip claims anything.
    expect(html).not.toContain(">Live<");
  });

  it("verified live renders Live; unverified live claim and unknown state render Not run", () => {
    const html = renderIntl(
      <CapabilityMatrixClient rows={rows()} readState="ok" reasonCode={null} />,
    );
    // Exactly one verified-live badge (the state-filter <option> is not a badge).
    expect((html.match(/Live<\/span>/g) ?? []).length).toBe(1);
    // Both downgraded rows render Not run badges, with the downgrade visible.
    expect((html.match(/Not run<\/span>/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(html).toContain("live_claim_without_verification_receipt");
    expect(html).toContain("state_unrecognized");
    // Absent verification renders as absence, never a healthy blank.
    expect(html).toContain("No receipt");
    expect(html).toContain("Never verified");
    // The standing rule ships with the table.
    expect(html).toContain("never renders green");
  });

  it("a truthful empty registry says so — distinct from unavailable", () => {
    const html = renderIntl(
      <CapabilityMatrixClient rows={[]} readState="empty" reasonCode={null} />,
    );
    expect(html).toContain("truthful empty");
    expect(html).not.toContain("could not be read");
  });
});

describe("State Gallery — the complete doc-03 vocabulary", () => {
  it("renders every data, workflow and learner state plus the red internal-only mock tile", () => {
    const html = renderIntl(<StateGallery />);
    for (const entry of [...DATA_STATES, ...WORKFLOW_STATES, ...LEARNER_STATES]) {
      expect(html, entry.id).toContain(`data-gallery-state="${entry.id}"`);
    }
    // The counts pin the closed unions: 8 + 12 + 12 (+ mock).
    expect(DATA_STATES).toHaveLength(8);
    expect(WORKFLOW_STATES).toHaveLength(12);
    expect(LEARNER_STATES).toHaveLength(12);
    // The mock tile, labeled exactly per doc 03, in the red (blocked) tone.
    expect(html).toContain('data-gallery-state="mock"');
    expect(html).toContain("impossible in production builds");
    expect(html).toMatch(/data-gallery-state="mock"[^>]*>mock</);
    expect(html).toContain("bg-red-50 text-red-700");
    // Doc-03 rules render as the standing captions.
    expect(html).toContain("unknown never renders as 0%/red/blank");
    expect(html).toContain("no optimistic success unless the server contract supports it");
    expect(html).toContain("no single green/yellow/red scale across concepts");
    expect(html).toContain("never for learner performance");
  });
});

describe("Plan/Retention health — honest cross-plane unavailable", () => {
  it("renders the unavailable state + runbook, and fabricates no metric", () => {
    const planes = [
      {
        key: "today-plan" as const,
        label: "Today Plan health",
        backingStore: "apps/web · web_adaptive_daily_plans / web_adaptive_plan_events",
        read: {
          state: "unavailable" as const,
          data: null,
          source: "web-local plane · no exported aggregate",
          readAt: "2026-08-27T12:00:00.000Z",
          reasonCode: "WEB_LOCAL_PLANE_NOT_EXPORTED",
          retryable: false,
        },
      },
      {
        key: "retention" as const,
        label: "Retention & review health",
        backingStore: "apps/web · web_retention_checks / web_retention_events",
        read: {
          state: "unavailable" as const,
          data: null,
          source: "web-local plane · no exported aggregate",
          readAt: "2026-08-27T12:00:00.000Z",
          reasonCode: "WEB_LOCAL_PLANE_NOT_EXPORTED",
          retryable: false,
        },
      },
    ];
    const html = renderIntl(<PlanRetentionHealth planes={planes} />);
    expect(html).toContain("Web-local plane telemetry not yet exported");
    expect(html).toContain("WEB_LOCAL_PLANE_NOT_EXPORTED");
    expect(html).toContain("web_adaptive_daily_plans");
    expect(html).toContain("web_retention_checks");
    expect(html).toContain("Runbook");
    expect(html).toContain("Aggregate ops telemetry");
    // The honest-console guarantee: no number claims a measurement.
    expect(html).toContain("No figure here is zero");
    expect(html).not.toMatch(/\d+%\s*(complete|retention|healthy)/i);
  });
});
