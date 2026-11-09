// @vitest-environment jsdom
/**
 * The journey design system, locked against the handoff
 * (design_handoff_family_journey/handoff/02-COMPONENT-INVENTORY.md +
 * 04-ACCEPTANCE.md). Every assertion here is an acceptance criterion, not a
 * snapshot:
 *
 *   • status is icon + WORD, never colour alone, in all ten states;
 *   • every one of the fifteen invite failure states renders a real recovery
 *     button — no dead ends;
 *   • the baseline gate is an explained card, never a disabled Continue;
 *   • the progress bar exposes the server's numbers and nothing else;
 *   • the stepper is one tab stop with arrow-key traversal;
 *   • copy comes from the real en.json catalog, so a missing key fails here
 *     rather than shipping a raw key to a family.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

import { JOURNEY_ROLES } from "@/lib/journey/roles";
import { JOURNEY_STATUSES } from "@/lib/journey/status-grammar";
import { INVITE_FAILURE_STATES, INVITE_RECOVERY, INVITE_STATES } from "@/lib/journey/invite-states";
import type { ChecklistItem } from "@/lib/journey/setup-checklist";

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
        let s = found;
        // Minimal ICU: {name} and {count, plural, one {#…} other {#…}}
        s = s.replace(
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

const { RoleBadge } = await import("./RoleBadge");
const { StatusChip, RequirementChip } = await import("./StatusChip");
const { TaskSizeChip, ConfidenceChip } = await import("./EffortChips");
const { StageStepper } = await import("./StageStepper");
const { JourneyProgressBar } = await import("./JourneyProgressBar");
const { ChecklistGroup, ChecklistRow } = await import("./Checklist");
const { GateCard } = await import("./GateCard");
const { PrivacyCard, CoachNote } = await import("./PrivacyCard");
const { SavedToast, SyncBanner, ReceiptCard } = await import("./Feedback");
const { SetupHomeSkeleton } = await import("./SetupHomeStation");
const { InviteStateChip, InviteRecoveryActions } = await import("./InviteStateChip");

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

const item = (over: Partial<ChecklistItem> = {}): ChecklistItem => ({
  id: "req:r1:u-devon",
  kind: "requirement",
  group: "required",
  status: "waiting",
  rowIcon: "waiting",
  labelKey: "parentAssessment",
  statusKey: "waitingOnPerson",
  role: "parent",
  memberName: "Devon Carter",
  required: true,
  dueAt: null,
  requirementId: "r1",
  evidenceType: "parent_report",
  pendingCount: null,
  actions: ["remind", "resend", "remove_requirement"],
  ...over,
});

// ---------------------------------------------------------------------------

describe("RoleBadge (#1)", () => {
  it("renders glyph + word for all six roles, glyph hidden from assistive tech", () => {
    for (const role of JOURNEY_ROLES) {
      const el = render(<RoleBadge role={role} />);
      const chip = el.querySelector(`[data-journey-role="${role}"]`)!;
      expect(chip, role).not.toBeNull();
      const glyph = chip.querySelector("[aria-hidden]")!;
      expect(glyph.textContent, role).toBeTruthy();
      // The visible word is what carries the role — never colour, never glyph.
      expect(chip.textContent!.replace(glyph.textContent!, "").trim().length, role).toBeGreaterThan(0);
      act(() => root!.unmount());
      host!.remove();
      root = null;
    }
  });

  it("names a therapist by discipline when one is known", () => {
    const el = render(<RoleBadge role="therapist" discipline="slp" />);
    expect(el.textContent).toContain("Speech-language");
  });

  it("keeps the role word available to screen readers when rendered compact", () => {
    const el = render(<RoleBadge role="parent" compact />);
    const srOnly = el.querySelector(".sr-only")!;
    expect(srOnly.textContent).toContain("Parent");
  });
});

describe("StatusChip / RequirementChip (#2, #3)", () => {
  it("renders every one of the ten states with a word", () => {
    for (const status of JOURNEY_STATUSES) {
      const el = render(<StatusChip status={status} />);
      const chip = el.querySelector(`[data-journey-status="${status}"]`)!;
      expect(chip, status).not.toBeNull();
      expect(chip.textContent!.trim().length, status).toBeGreaterThan(0);
      act(() => root!.unmount());
      host!.remove();
      root = null;
    }
  });

  it("dashes only the two outline chips", () => {
    const optional = render(<StatusChip status="optional" />);
    expect(optional.querySelector("[data-journey-status]")!.className).toContain("border-dashed");
    act(() => root!.unmount());
    host!.remove();
    root = null;
    const complete = render(<StatusChip status="complete" />);
    expect(complete.querySelector("[data-journey-status]")!.className).not.toContain("border-dashed");
  });

  it("announces a failure assertively and everything else politely", () => {
    const failure = render(<StatusChip status="failure" announce />);
    expect(failure.querySelector("[role='alert']")).not.toBeNull();
    act(() => root!.unmount());
    host!.remove();
    root = null;
    const waiting = render(<StatusChip status="waiting" announce />);
    expect(waiting.querySelector("[role='alert']")).toBeNull();
    expect(waiting.querySelector("[role='status']")).not.toBeNull();
  });

  it("renders the required/optional pair as the same grammar", () => {
    const req = render(<RequirementChip required />);
    expect(req.textContent).toContain("Required");
    act(() => root!.unmount());
    host!.remove();
    root = null;
    const opt = render(<RequirementChip required={false} />);
    expect(opt.textContent).toContain("Optional");
  });
});

describe("TaskSizeChip / ConfidenceChip (#4, #5)", () => {
  it("says task size, never minutes", () => {
    const el = render(<TaskSizeChip size="short" />);
    expect(el.textContent).toBe("Short task");
    expect(el.textContent).not.toMatch(/\d/);
  });

  it("renders nothing rather than guessing an unknown size or confidence", () => {
    expect(render(<TaskSizeChip size={null} />).textContent).toBe("");
    act(() => root!.unmount());
    host!.remove();
    root = null;
    expect(render(<ConfidenceChip word={null} />).textContent).toBe("");
  });

  it("says confidence in words, never a percentage", () => {
    const el = render(<ConfidenceChip word="early_signal" />);
    expect(el.textContent).toBe("Early signal");
    expect(el.textContent).not.toContain("%");
  });
});

describe("StageStepper (#6)", () => {
  const stages = [
    { id: "add_learner" as const, status: "complete" as const, blockers: [] },
    { id: "parent_assessment" as const, status: "progress" as const, blockers: [] },
    { id: "contributors" as const, status: "waiting" as const, blockers: [] },
  ];

  it("is a labelled nav with exactly one tab stop", () => {
    const el = render(<StageStepper stages={stages} currentStageId="parent_assessment" />);
    expect(el.querySelector("nav")!.getAttribute("aria-label")).toBe("Setup stages");
    const buttons = [...el.querySelectorAll("button")];
    expect(buttons.filter((b) => b.getAttribute("tabindex") === "0")).toHaveLength(1);
    expect(buttons.filter((b) => b.getAttribute("tabindex") === "-1")).toHaveLength(2);
  });

  it("marks the current stage and exposes each stage's state as words", () => {
    const el = render(<StageStepper stages={stages} currentStageId="parent_assessment" />);
    const current = el.querySelector("[aria-current='step']")!;
    expect(current.getAttribute("data-stage")).toBe("parent_assessment");
    expect(el.querySelector("[data-stage='add_learner'] .sr-only")!.textContent).toBe("Complete");
  });

  it("moves focus with the arrow keys instead of adding tab stops", () => {
    const el = render(<StageStepper stages={stages} currentStageId="add_learner" />);
    const list = el.querySelector("ol")!;
    act(() => {
      list.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    });
    const focused = document.activeElement as HTMLElement;
    expect(focused.getAttribute("data-stage")).toBe("parent_assessment");
  });
});

describe("JourneyProgressBar (#7)", () => {
  it("exposes the server's numbers on a real progressbar", () => {
    const el = render(<JourneyProgressBar complete={3} total={8} />);
    const bar = el.querySelector("[role='progressbar']")!;
    expect(bar.getAttribute("aria-valuenow")).toBe("3");
    expect(bar.getAttribute("aria-valuemax")).toBe("8");
    expect(bar.getAttribute("aria-label")).toBe("3 of 8 setup tasks complete");
    expect(el.textContent).toContain("3 of 8 tasks complete");
  });

  it("never reports more complete than total, whatever it is handed", () => {
    const el = render(<JourneyProgressBar complete={99} total={8} />);
    expect(el.querySelector("[role='progressbar']")!.getAttribute("aria-valuenow")).toBe("8");
  });
});

describe("ChecklistGroup / ChecklistRow (#8)", () => {
  it("states the group's plain-language definition beside its title", () => {
    const el = render(
      <ChecklistGroup group="required" items={[item()]} learnerName="Jordan" />,
    );
    expect(el.textContent).toContain("Required before Jordan's baseline");
    expect(el.textContent).toContain("Required means Jordan's baseline will wait for these");
  });

  it("tells the family that just they are enough on the optional group", () => {
    const el = render(
      <ChecklistGroup group="optional" items={[item({ group: "optional", required: false })]} learnerName="Jordan" />,
    );
    expect(el.textContent).toContain("Just you is enough");
  });

  it("renders a row as role + requirement + status word + one primary action", () => {
    const el = render(<ul>{<ChecklistRow item={item()} />}</ul>);
    expect(el.textContent).toContain("Devon Carter's parent assessment");
    expect(el.querySelector("[data-journey-role='parent']")).not.toBeNull();
    expect(el.querySelector("[data-journey-status='required']")).not.toBeNull();
    // The tile glyph is decorative; the state word is in the row text.
    expect(el.querySelector(".sr-only")!.textContent).toContain("Waiting on someone");
    const buttons = [...el.querySelectorAll("button")];
    expect(buttons[0].textContent).toBe("Send reminder");
  });

  it("puts the rest of the actions behind one overflow menu, never on the row", () => {
    const el = render(<ul>{<ChecklistRow item={item()} />}</ul>);
    const overflow = el.querySelector("[aria-haspopup='menu']")!;
    expect(overflow.getAttribute("aria-expanded")).toBe("false");
    act(() => {
      (overflow as HTMLButtonElement).click();
    });
    const menu = el.querySelector("[role='menu']")!;
    expect([...menu.querySelectorAll("[role='menuitem']")].map((n) => n.textContent)).toEqual([
      "Resend",
      "Remove requirement",
    ]);
  });

  it("renders no requirement chip on a finished row", () => {
    const el = render(
      <ul>{<ChecklistRow item={item({ group: "complete", status: "complete", statusKey: "submitted" })} />}</ul>,
    );
    expect(el.querySelector("[data-journey-status='required']")).toBeNull();
  });

  it("hands the row's action back with the row, so nothing is inferred from position", () => {
    const seen: string[] = [];
    const el = render(<ul>{<ChecklistRow item={item()} onAction={(a, i) => seen.push(`${a}:${i.id}`)} />}</ul>);
    act(() => {
      (el.querySelector("button") as HTMLButtonElement).click();
    });
    expect(seen).toEqual(["remind:req:r1:u-devon"]);
  });
});

describe("GateCard (#9)", () => {
  const blockers = [
    { code: "required_invite_pending", requirementId: "r1", evidenceType: null, role: "parent" as const, itemId: "req:r1:u-devon" },
  ];

  it("explains the lock instead of disabling a button", () => {
    const el = render(
      <GateCard locked waitingOn={2} blockers={blockers} learnerName="Jordan" onSeeWhatsLeft={() => {}} />,
    );
    expect(el.textContent).toContain("Jordan's baseline — waiting on 2 required items");
    expect(el.textContent).toContain("The baseline unlocks the moment the required list is clear");
    // Not one disabled control anywhere in the gate.
    expect([...el.querySelectorAll("button")].some((b) => (b as HTMLButtonElement).disabled)).toBe(false);
  });

  it("singularises one outstanding item", () => {
    const el = render(<GateCard locked waitingOn={1} blockers={[]} learnerName="Jordan" />);
    expect(el.textContent).toContain("waiting on 1 required item");
    expect(el.textContent).not.toContain("1 required items");
  });

  it("links each blocker to the row it points at", () => {
    const focused: string[] = [];
    const el = render(
      <GateCard locked waitingOn={1} blockers={blockers} learnerName="Jordan" onFocusBlocker={(id) => focused.push(id)} />,
    );
    const link = [...el.querySelectorAll("button")].find((b) => b.textContent!.length > 0)!;
    act(() => {
      (link as HTMLButtonElement).click();
    });
    expect(focused).toEqual(["req:r1:u-devon"]);
  });

  it("becomes the hand-off when the server opens the gate", () => {
    const el = render(<GateCard locked={false} waitingOn={0} blockers={[]} learnerName="Jordan" onProceed={() => {}} />);
    expect(el.querySelector("[data-gate='open']")).not.toBeNull();
    expect(el.textContent).toContain("Jordan can start the baseline");
    expect(el.textContent).toContain("Hand off to Jordan");
  });
});

describe("PrivacyCard / CoachNote (#10, #11)", () => {
  it("carries all three commitments verbatim, including the placement promise", () => {
    const el = render(<PrivacyCard learnerName="Jordan" />);
    expect(el.querySelectorAll("li")).toHaveLength(3);
    expect(el.textContent).toContain("Your answers choose supports and presentation");
    expect(el.textContent).toContain("Jordan's own baseline responses determine academic placement");
    expect(el.textContent).toContain("Jordan never sees adult answers");
  });

  it("renders a coach note as a complementary aside, not a status", () => {
    const el = render(<CoachNote>Stuck or unsure?</CoachNote>);
    expect(el.querySelector("aside")).not.toBeNull();
    expect(el.querySelector("[role='status']")).toBeNull();
  });
});

describe("SavedToast / SyncBanner / ReceiptCard (#12, #22, #21)", () => {
  it("promises the resume in the saved toast", () => {
    const el = render(<SavedToast />);
    expect(el.querySelector("[role='status']")).not.toBeNull();
    expect(el.textContent).toContain("Pick up anytime");
  });

  it("keeps the sync banner polite, honest and retryable", () => {
    const el = render(<SyncBanner lastTriedLabel="last tried 30 s ago" onRetry={() => {}} />);
    expect(el.querySelector("[role='status']")).not.toBeNull();
    expect(el.querySelector("[role='alert']")).toBeNull();
    expect(el.textContent).toContain("nothing is lost");
    expect(el.textContent).toContain("Retry now");
  });

  it("shows the receipt id, the timestamp and the canonical-copy statement", () => {
    const el = render(
      <ReceiptCard receiptId="PA-4821" submittedAtLabel="June 3, 2:14 PM" title="Thank you, Maya — submitted" />,
    );
    expect(el.querySelector("[data-receipt-id='PA-4821']")).not.toBeNull();
    expect(el.textContent).toContain("Receipt #PA-4821 · June 3, 2:14 PM");
    expect(el.textContent).toContain("copy of record");
  });
});

describe("InviteStateChip (#25) — the fifteen-state matrix", () => {
  it("renders all fifteen states with a glyph and a word", () => {
    for (const state of INVITE_STATES) {
      const el = render(<InviteStateChip state={state} />);
      const chip = el.querySelector(`[data-invite-state="${state}"]`)!;
      expect(chip, state).not.toBeNull();
      expect(chip.textContent!.trim().length, state).toBeGreaterThan(1);
      act(() => root!.unmount());
      host!.remove();
      root = null;
    }
  });

  it("appends the honest detail without inventing one", () => {
    const el = render(<InviteStateChip state="sent" detail="expires June 14" />);
    expect(el.textContent).toContain("Sent · expires June 14");
    act(() => root!.unmount());
    host!.remove();
    root = null;
    const bare = render(<InviteStateChip state="sent" />);
    expect(bare.textContent).toBe("◔Sent");
  });

  it("gives EVERY failure state at least one real recovery button — no dead ends", () => {
    for (const state of INVITE_FAILURE_STATES) {
      const el = render(<InviteRecoveryActions state={state} onAction={() => {}} />);
      const buttons = [...el.querySelectorAll("button")];
      expect(buttons.length, state).toBeGreaterThan(0);
      expect(buttons.every((b) => !(b as HTMLButtonElement).disabled), state).toBe(true);
      expect(buttons[0].textContent!.trim().length, state).toBeGreaterThan(0);
      act(() => root!.unmount());
      host!.remove();
      root = null;
    }
  });

  it("renders nothing only for the two genuinely in-flight states", () => {
    const silent = INVITE_STATES.filter((s) => INVITE_RECOVERY[s].length === 0);
    expect(silent).toEqual(["sending", "submitted_confirming"]);
  });
});

describe("global acceptance criteria (04-ACCEPTANCE.md)", () => {
  it("gives every interactive control a 44px web target, and primary CTAs 48px", () => {
    const el = render(
      <>
        <ul>{<ChecklistRow item={item()} />}</ul>
        <GateCard locked waitingOn={1} blockers={[]} learnerName="Jordan" onSeeWhatsLeft={() => {}} />
        <GateCard locked={false} waitingOn={0} blockers={[]} learnerName="Jordan" onProceed={() => {}} />
        <InviteRecoveryActions state="declined" onAction={() => {}} />
        <StageStepper
          stages={[{ id: "add_learner" as const, status: "complete" as const, blockers: [] }]}
          currentStageId="add_learner"
        />
      </>,
    );
    for (const button of [...el.querySelectorAll("button")]) {
      const cls = button.className;
      // Icon-only overflow buttons are the design's explicit 36px desktop
      // exception ("Desktop icon buttons 36px + 8px halo"); everything else
      // must carry a 44px floor, and the two primary CTAs 48px.
      const iconOnly = button.getAttribute("aria-haspopup") === "menu";
      const floor = iconOnly ? "min-h-[36px]" : /min-h-\[48px\]/.test(cls) ? "min-h-[48px]" : "min-h-[44px]";
      expect(cls, `${button.textContent || "icon button"} → ${floor}`).toContain(floor);
    }
    // The hand-off and the locked gate's escape hatch are the two CTAs.
    const cta = [...el.querySelectorAll("button")].filter((b) => b.className.includes("min-h-[48px]"));
    expect(cta.length).toBeGreaterThan(0);
  });

  it("collapses motion under prefers-reduced-motion", () => {
    const bar = render(<JourneyProgressBar complete={1} total={4} />);
    expect(bar.querySelector("[role='progressbar'] > div")!.className).toContain("motion-reduce:transition-none");
    act(() => root!.unmount());
    host!.remove();
    root = null;
    const skeleton = render(<SetupHomeSkeleton learnerName="Jordan" />);
    for (const block of [...skeleton.querySelectorAll("div.animate-shimmer")]) {
      expect(block.className).toContain("motion-reduce:animate-none");
    }
  });

  it("puts a visible focus ring on every focusable control", () => {
    const el = render(
      <>
        <ul>{<ChecklistRow item={item()} />}</ul>
        <GateCard locked waitingOn={1} blockers={[]} learnerName="Jordan" onSeeWhatsLeft={() => {}} />
      </>,
    );
    for (const button of [...el.querySelectorAll("button")]) {
      expect(button.className, button.textContent ?? "").toContain("focus-visible:ring-2");
      expect(button.className, button.textContent ?? "").toContain("focus-visible:ring-primary");
    }
  });
});
