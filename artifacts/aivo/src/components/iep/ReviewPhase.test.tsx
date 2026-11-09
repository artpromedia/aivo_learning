// @vitest-environment jsdom
/**
 * Station 3 (records import) honesty rules from
 * design_handoff_family_journey/handoff/04-ACCEPTANCE.md:
 *
 *   • "Finalize's disabled state carries its reason in text" — this is the ONE
 *     disabled control the journey permits, and only because the blocker is
 *     named beside it;
 *   • the source pane never renders as an empty box that reads like a failed
 *     load: when the read path carries no text, it says so.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { IepIngestion, IepIngestionItem } from "@/lib/contracts/types";

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("next-intl", async () => {
  const nodeFs = await import("node:fs");
  const nodePath = await import("node:path");
  const messages = JSON.parse(
    nodeFs.readFileSync(nodePath.join(process.cwd(), "messages", "en.json"), "utf8"),
  ) as Record<string, unknown>;
  const resolve = (parts: string[]): unknown =>
    parts.reduce<unknown>((cur, p) => (cur as Record<string, unknown> | undefined)?.[p], messages);
  return {
    useTranslations: (ns?: string) => {
      const t = (key: string, vals?: Record<string, unknown>) => {
        const found = resolve([...(ns ? ns.split(".") : []), ...key.split(".")]);
        if (typeof found !== "string") throw new Error(`MISSING CATALOG KEY: ${ns}.${key}`);
        let s = found.replace(
          /\{(\w+), plural, one \{([^}]*)\} other \{([^}]*)\}\}/g,
          (_m, name: string, one: string, other: string) => {
            const n = Number(vals?.[name] ?? 0);
            return (n === 1 ? one : other).replaceAll("#", String(n));
          },
        );
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.raw = (key: string) => key;
      return t;
    },
    useFormatter: () => ({ dateTime: (d: Date) => d.toDateString() }),
  };
});

vi.mock("@/components/primitives/Toast", () => ({ useToast: () => () => {} }));

const { ReviewPhase } = await import("./IepIngestionFlow");

let root: Root | null = null;
let host: HTMLDivElement | null = null;

function render(ui: React.ReactElement): HTMLDivElement {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(ui));
  return host;
}

afterEach(() => {
  if (root) act(() => root!.unmount());
  host?.remove();
  root = null;
  host = null;
});

const item = (over: Partial<IepIngestionItem> = {}): IepIngestionItem =>
  ({
    id: "it-1",
    kind: "accommodation",
    text: "Visual checklist for every multi-step task",
    confidence: "high",
    decision: "pending",
    flag: null,
    ...over,
  }) as IepIngestionItem;

const ingestion = (over: Partial<IepIngestion> = {}): IepIngestion =>
  ({
    id: "ing-1",
    learnerId: "l-1",
    learnerName: "Jordan",
    fileName: "jordan-iep-2026.pdf",
    status: "review",
    sourceText: "",
    counts: { accepted: 0, pending: 2, rejected: 0 },
    items: [item(), item({ id: "it-2" })],
    ...over,
  }) as IepIngestion;

describe("records review — the one allowed disabled control names its reason", () => {
  it("names the outstanding decisions beside a disabled Finalize", () => {
    const el = render(
      <ReviewPhase ing={ingestion()} sourceText="" busy={false} onDecide={() => {}} onFinish={() => {}} />,
    );
    const finish = [...el.querySelectorAll("button")].find((b) => b.textContent!.includes("Create draft IEP"))!;
    expect((finish as HTMLButtonElement).disabled).toBe(true);
    // The reason is TEXT on screen, not a title attribute, and the button
    // points at it for assistive technology.
    const reasonId = finish.getAttribute("aria-describedby");
    expect(reasonId).toBe("iep-finish-reason");
    expect(el.querySelector(`#${reasonId}`)!.textContent).toBe("2 items still need a decision");
  });

  it("singularises one outstanding decision", () => {
    const el = render(
      <ReviewPhase
        ing={ingestion({ counts: { accepted: 1, pending: 1, rejected: 0 } })}
        sourceText=""
        busy={false}
        onDecide={() => {}}
        onFinish={() => {}}
      />,
    );
    expect(el.querySelector("#iep-finish-reason")!.textContent).toBe("1 item still needs a decision");
  });

  it("explains the OTHER blocker — everything decided but nothing accepted", () => {
    const el = render(
      <ReviewPhase
        ing={ingestion({ counts: { accepted: 0, pending: 0, rejected: 2 } })}
        sourceText=""
        busy={false}
        onDecide={() => {}}
        onFinish={() => {}}
      />,
    );
    expect(el.querySelector("#iep-finish-reason")!.textContent).toBe(
      "Accept at least one item before adding this record.",
    );
  });

  it("drops the reason and enables Finalize once the server-side rule is met", () => {
    const el = render(
      <ReviewPhase
        ing={ingestion({ counts: { accepted: 2, pending: 0, rejected: 0 } })}
        sourceText=""
        busy={false}
        onDecide={() => {}}
        onFinish={() => {}}
      />,
    );
    expect(el.querySelector("#iep-finish-reason")).toBeNull();
    const finish = [...el.querySelectorAll("button")].find((b) => b.textContent!.includes("Create draft IEP"))!;
    expect((finish as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("records review — the source pane never lies about what it has", () => {
  it("says the text is not shown rather than rendering an empty box", () => {
    const el = render(
      <ReviewPhase ing={ingestion()} sourceText="" busy={false} onDecide={() => {}} onFinish={() => {}} />,
    );
    const pane = el.querySelector("section[aria-label='Source document']")!;
    expect(pane.querySelector("pre")).toBeNull();
    expect(pane.textContent).toContain("The extracted text isn't shown on this screen");
  });

  it("renders the real text when the read path actually carries it", () => {
    const el = render(
      <ReviewPhase
        ing={ingestion()}
        sourceText="Section 5 — Supplementary Aids & Services"
        busy={false}
        onDecide={() => {}}
        onFinish={() => {}}
      />,
    );
    const pane = el.querySelector("section[aria-label='Source document']")!;
    expect(pane.querySelector("pre")!.textContent).toContain("Supplementary Aids");
    expect(pane.textContent).not.toContain("isn't shown on this screen");
  });
});
