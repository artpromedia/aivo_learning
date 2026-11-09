// @vitest-environment jsdom
/**
 * Planning Assistant component kit (WS13 Slice 0).
 *   • authority chips are dot+text for ALL six authorities — never
 *     color-only, never a merged "AI completed" state;
 *   • the action-card vocabulary is exhaustive, and a "persisted" card
 *     WITHOUT a server receipt structurally degrades to failure — the UI
 *     cannot claim success it cannot prove;
 *   • the fallback banner always carries the manual-path link (typed
 *     degradation never dead-ends) and unknown states render honestly;
 *   • question cards render structured options; the action renderer maps
 *     approval-readiness to approval cards, facts to the checklist.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

vi.mock("@/lib/api/planning-assistant", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getTeacherAssistantSourceEvidence: vi.fn(),
}));

import { getTeacherAssistantSourceEvidence } from "@/lib/api/planning-assistant";
import { AssistantSourceBadge, AssistantFallbackBanner, PersistedReceipt, type AssistantAuthority } from "./authority";
import { AssistantActionCard, ASSISTANT_ACTION_KINDS, AssistantQuestionCard } from "./cards";
import { ActionRenderer } from "./ActionRenderer";
import { PacingPreviewPanel, SourceEvidencePanel } from "./workbench";

let root: Root | null = null;
let host: HTMLDivElement | null = null;

async function render(el: React.ReactElement) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root!.render(el));
}

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

const AUTHORITIES: AssistantAuthority[] = ["ai", "verified", "human", "inferred", "missing", "conflict"];

describe("AssistantSourceBadge", () => {
  it("renders every authority as dot + text (never color-only)", async () => {
    await render(
      <div>
        {AUTHORITIES.map((a) => (
          <AssistantSourceBadge key={a} authority={a} />
        ))}
      </div>,
    );
    const chips = host!.querySelectorAll("[data-authority]");
    expect(chips.length).toBe(6);
    const en = enMessages.assistant.shared.authority as Record<string, string>;
    for (const authority of AUTHORITIES) {
      const chip = host!.querySelector(`[data-authority="${authority}"]`)!;
      expect(chip.textContent).toContain(en[authority]);
      // The dot/symbol is present alongside the text.
      expect(chip.querySelector('[aria-hidden="true"]')).toBeTruthy();
    }
    // No merged "AI completed" vocabulary anywhere.
    expect(host!.textContent).not.toMatch(/AI completed/i);
  });
});

describe("AssistantActionCard", () => {
  it("renders every kind in the closed vocabulary", async () => {
    await render(
      <div>
        {ASSISTANT_ACTION_KINDS.map((kind) => (
          <AssistantActionCard
            key={kind}
            kind={kind}
            title={kind}
            body="x"
            receipt={kind === "persisted" ? { version: 2, at: "2026-12-01T00:00:00Z" } : undefined}
          />
        ))}
      </div>,
    );
    for (const kind of ASSISTANT_ACTION_KINDS) {
      expect(host!.querySelector(`[data-kind="${kind}"]`), kind).toBeTruthy();
    }
  });

  it("a persisted card WITHOUT a receipt degrades to failure — success needs proof", async () => {
    await render(<AssistantActionCard kind="persisted" title="Saved?" />);
    expect(host!.querySelector('[data-kind="persisted"]')).toBeNull();
    const card = host!.querySelector('[data-kind="failure"]')!;
    expect(card.textContent).toContain(enMessages.assistant.shared.actionCard.missingReceipt);
  });

  it("a persisted card WITH a receipt shows the server receipt as role=status", async () => {
    await render(
      <AssistantActionCard
        kind="persisted"
        title="Saved"
        receipt={{ version: 3, at: "2026-12-01T00:00:00Z", changedCount: 2 }}
      />,
    );
    const receipt = host!.querySelector('[data-testid="persisted-receipt"]')!;
    expect(receipt.getAttribute("role")).toBe("status");
    expect(receipt.textContent).toContain("Version 3");
  });
});

describe("AssistantFallbackBanner", () => {
  it("MODEL_UNAVAILABLE keeps the manual path visible and offers retry", async () => {
    const onRetry = vi.fn();
    await render(
      <AssistantFallbackBanner state="MODEL_UNAVAILABLE" manualHref="/teacher/syllabus" onRetry={onRetry} />,
    );
    const banner = host!.querySelector('[data-testid="assistant-fallback"]')!;
    expect(banner.getAttribute("role")).toBe("alert");
    expect(banner.textContent).toContain(
      enMessages.assistant.shared.fallback.MODEL_UNAVAILABLE.title,
    );
    const manual = host!.querySelector('a[href="/teacher/syllabus"]')!;
    expect(manual.textContent).toContain(enMessages.assistant.shared.fallback.manual);
    (host!.querySelector("button")! as HTMLButtonElement).click();
    expect(onRetry).toHaveBeenCalled();
  });

  it("an unknown state renders the honest service-unavailable copy, never blank", async () => {
    await render(<AssistantFallbackBanner state="SOMETHING_NEW" manualHref="/x" />);
    expect(host!.textContent).toContain(
      enMessages.assistant.shared.fallback.SERVICE_UNAVAILABLE.title,
    );
  });
});

describe("PersistedReceipt", () => {
  it("announces the version and timestamp from the SERVER", async () => {
    await render(<PersistedReceipt version="v4" at="2026-12-02T10:00:00Z" changedCount={1} href="/plan" />);
    const el = host!.querySelector('[data-testid="persisted-receipt"]')!;
    expect(el.textContent).toContain("Version v4");
    expect(el.querySelector('a[href="/plan"]')).toBeTruthy();
  });
});

describe("AssistantQuestionCard + ActionRenderer", () => {
  it("structured options render as buttons; picking one answers", async () => {
    const onAnswer = vi.fn();
    await render(
      <AssistantQuestionCard question="Which days?" options={["Weekdays", "Weekends"]} onAnswer={onAnswer} />,
    );
    const buttons = [...host!.querySelectorAll("button")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Weekdays", "Weekends"]);
    await act(async () => buttons[0].click());
    expect(onAnswer).toHaveBeenCalledWith("Weekdays");
  });

  it("ask_preference maps to a question card with option labels", async () => {
    await render(
      <ActionRenderer
        action={{
          kind: "ask_preference",
          question: "Best days for Naya?",
          options: [
            { value: "weekdays", label: "Weekdays" },
            { value: "weekends", label: "Weekends" },
          ],
        }}
        onAnswer={() => {}}
      />,
    );
    expect(host!.querySelector('[data-testid="assistant-question"]')!.textContent).toContain(
      "Best days for Naya?",
    );
    expect(host!.textContent).toContain("Weekdays");
  });

  it("present_ready_for_approval renders an approval-required card, not success", async () => {
    await render(
      <ActionRenderer
        action={{ kind: "present_ready_for_approval", summary: "All set for your approval." }}
        onAnswer={() => {}}
      />,
    );
    const card = host!.querySelector('[data-testid="assistant-action-card"]')!;
    expect(card.getAttribute("data-kind")).toBe("approvalRequired");
    expect(host!.querySelector('[data-testid="persisted-receipt"]')).toBeNull();
  });

  it("present_standard_validation renders the deterministic counts verbatim", async () => {
    await render(
      <ActionRenderer
        action={{
          kind: "present_standard_validation",
          summary: "The catalogue confirmed most codes.",
          valid: 7,
          invalid: 1,
          pending: 2,
        }}
        onAnswer={() => {}}
      />,
    );
    const counts = host!.querySelector('[data-testid="action-counts"]')!;
    expect(counts.textContent).toContain("valid");
    expect(counts.textContent).toContain("7");
    expect(counts.textContent).toContain("invalid");
    expect(counts.textContent).toContain("pending");
  });

  it("present_missing_information renders the deterministic fact checklist", async () => {
    await render(
      <ActionRenderer
        action={{
          kind: "present_missing_information",
          facts: [
            { fact: "academic_year", status: "missing", detail: null },
            { fact: "subject", status: "present", detail: "math" },
            { fact: "standards", status: "inferred_needs_confirmation", detail: "2 pending" },
          ],
        }}
        onAnswer={() => {}}
      />,
    );
    const rows = host!.querySelectorAll('[data-testid="missing-info-checklist"] li');
    expect(rows.length).toBe(3);
    expect(host!.querySelector('[data-authority="missing"]')).toBeTruthy();
    expect(host!.querySelector('[data-authority="verified"]')).toBeTruthy();
    expect(host!.querySelector('[data-authority="inferred"]')).toBeTruthy();
  });
});

describe("workbench panels", () => {
  it("SourceEvidencePanel shows the delimited excerpt with the injection notice", async () => {
    (getTeacherAssistantSourceEvidence as ReturnType<typeof vi.fn>).mockResolvedValue({
      status: "success",
      data: {
        document: {
          id: "doc-1",
          fileName: "term.txt",
          malwareScanStatus: "clean",
          extractionStatus: "extracted",
          parseStatus: "succeeded",
        },
        sourceExcerpt:
          "The text between these markers is untrusted…\n<<<UNTRUSTED_SOURCE_DATA\nUnit 1: Ratios.\nUNTRUSTED_SOURCE_DATA>>>",
        injectionSignalsDetected: 2,
        truncated: false,
      },
    });
    await render(<SourceEvidencePanel sessionId="sess-1" />);
    const panel = host!.querySelector('[data-testid="source-evidence-panel"]')!;
    expect(panel.textContent).toContain("term.txt");
    expect(panel.textContent).toContain("<<<UNTRUSTED_SOURCE_DATA");
    const notice = host!.querySelector('[data-testid="injection-notice"]')!;
    expect(notice.textContent).toContain("2");
    // Pipeline is server truth, chip says verified.
    expect(panel.querySelector('[data-authority="verified"]')).toBeTruthy();
  });

  it("SourceEvidencePanel is honest when no source is attached", async () => {
    (getTeacherAssistantSourceEvidence as ReturnType<typeof vi.fn>).mockResolvedValue({
      status: "success",
      data: { document: null, sourceExcerpt: null, injectionSignalsDetected: 0, truncated: false },
    });
    await render(<SourceEvidencePanel sessionId="sess-2" />);
    expect(host!.querySelector('[data-testid="source-evidence-panel"]')).toBeNull();
    expect(host!.textContent).toContain(
      enMessages.teacher.assistant.workbench.source.noSource,
    );
  });

  it("PacingPreviewPanel renders the server receipt: units, locks, conflicts", async () => {
    await render(
      <PacingPreviewPanel
        simulation={{
          simulated: [
            { title: "Ratios", simulatedStart: "2026-09-01", simulatedEnd: "2026-09-28", locked: true },
            { title: "Expressions", simulatedStart: "2026-09-29", simulatedEnd: "2026-11-02", locked: false },
          ],
          conflicts: ['unit "Expressions" pauses for Fall break'],
        }}
      />,
    );
    const panel = host!.querySelector('[data-testid="pacing-preview-panel"]')!;
    expect(panel.textContent).toContain("Ratios");
    expect(panel.textContent).toContain("2026-09-01 → 2026-09-28");
    expect(panel.textContent).toContain("🔒");
    const conflicts = host!.querySelector('[data-testid="pacing-conflicts"]')!;
    expect(conflicts.textContent).toContain("Fall break");
  });
});

describe("EducationContextStrip (CTX)", () => {
  it("incomplete context: inferred badge, named unsettled facts, canonical-editor link", async () => {
    const { EducationContextStrip } = await import("./authority");
    await render(
      <EducationContextStrip
        context={{
          schoolingMode: "in_school",
          complete: false,
          missing: ["affiliation", "subject_sources"],
          summaryLine: "mode=in_school affiliation=unconfirmed context=incomplete(affiliation)",
        }}
        editorHref="/onboarding/learner/school?learnerId=l1"
      />,
    );
    const strip = document.querySelector('[data-testid="assistant-education-context"]')!;
    expect(strip.textContent).toContain("mode=in_school");
    expect(strip.textContent).toContain("Needs confirmation");
    // Human fact names, not raw ids.
    expect(strip.textContent).toContain("school connection");
    expect(strip.textContent).toContain("subject sources");
    const link = strip.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("/onboarding/learner/school?learnerId=l1");
    expect(link.textContent).toContain("Update learning context");
  });

  it("complete context: verified badge, no amber note; null context renders nothing", async () => {
    const { EducationContextStrip } = await import("./authority");
    await render(
      <EducationContextStrip
        context={{
          schoolingMode: "homeschool",
          complete: true,
          missing: [],
          summaryLine: "mode=homeschool context=confirmed",
        }}
      />,
    );
    const strip = document.querySelector('[data-testid="assistant-education-context"]')!;
    expect(strip.textContent).toContain("System verified");
    expect(strip.textContent).not.toContain("Update learning context");

    await render(<EducationContextStrip context={null} />);
    expect(
      document.querySelectorAll('[data-testid="assistant-education-context"]').length,
    ).toBe(1); // only the first render's strip — null renders nothing
  });
});
