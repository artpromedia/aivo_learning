// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bffGet, bffMutate } from "@/lib/platform-api/client";
import { LessonContentReviewClient } from "../LessonContentReviewClient";

vi.mock("@/lib/platform-api/client", () => ({
  bffGet: vi.fn(),
  bffMutate: vi.fn(),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DIGEST = "a".repeat(64);
const groups = [
  { id: "subject_teacher", label: "Subject teacher", anyOf: ["certified_teacher"], subjectKey: "math" },
  { id: "access_specialist", label: "Access specialist", anyOf: ["sped_specialist", "speech_language_pathologist"] },
];

const item = {
  kind: "scored_lesson_forms" as const,
  key: "pixel.debug-boundary-error.v2",
  version: 2,
  title: "Pixel debug boundary error",
  digest: DIGEST,
  intendedUse: "Server-served scored lesson copy.",
  requiredGroups: groups,
  checklist: ["Check evidence forms and cues."],
  content: { gradeBand: "8", forms: [{ id: "independent", fields: [{ id: "work" }] }], checks: ["Check the work."], cues: ["Try a model."] },
  review: { status: "draft_pending_review", satisfiedGroups: [], missingGroups: ["subject_teacher", "access_specialist"], approvals: [], changesRequested: [] },
  latestDecisions: [],
};

const reviewer = {
  reviewerId: "reviewer-2",
  reviewerName: "Ada Reviewer",
  qualifications: ["certified_teacher"],
  qualificationDetail: "Middle grades mathematics",
  subjectKeys: ["math"],
  active: true,
};

function queueItem(assigned = false) {
  return {
    kind: "scored_lesson_forms" as const,
    key: item.key,
    version: item.version,
    digest: DIGEST,
    title: item.title,
    groups: groups.map((group) => ({
      groupId: group.id,
      label: group.label,
      state: assigned && group.id === "subject_teacher" ? "assigned" as const : "unassigned" as const,
      assignment: assigned && group.id === "subject_teacher"
        ? { id: "assignment-1", reviewerId: reviewer.reviewerId, leaseExpiresAt: "2026-12-08T12:00:00.000Z", attempt: 1 }
        : null,
      eligibleReviewers: 1,
      expiredLeases: 0,
    })),
  };
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;
let queueRead: ReturnType<typeof queueItem>[];

function mockReads() {
  vi.mocked(bffGet).mockImplementation(async (path: string) => {
    if (path.includes("/queue")) return { status: "success", data: { queue: queueRead } } as never;
    if (path.includes("/items")) return { status: "success", data: { items: [item] } } as never;
    return { status: "success", data: { reviewers: [reviewer] } } as never;
  });
}

async function mount(actorId = "operator-1") {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<LessonContentReviewClient actorId={actorId} canManage />);
    await Promise.resolve();
    await Promise.resolve();
  });
  return host;
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

function textButton(label: string): HTMLButtonElement {
  const found = Array.from(host!.querySelectorAll("button")).find((button) => button.textContent?.includes(label));
  if (!found) throw new Error(`button not found: ${label}`);
  return found as HTMLButtonElement;
}

function field(labelText: string): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement {
  const found = Array.from(host!.querySelectorAll("label")).find((label) => label.textContent?.startsWith(labelText));
  const control = found?.querySelector("input, textarea, select");
  if (!control) throw new Error(`field not found: ${labelText}`);
  return control as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
}

async function changeField(labelText: string, value: string) {
  const control = field(labelText);
  const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), "value");
  await act(async () => {
    descriptor?.set?.call(control, value);
    control.dispatchEvent(new Event(control instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
    if (!(control instanceof HTMLSelectElement)) control.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

async function fillReview() {
  await changeField("Reviewer ID", "operator-1");
  await changeField("Reviewer name", "Operator One");
  await changeField("Reviewer qualification", "certified_teacher");
  await changeField("Qualification detail", "Middle grades mathematics");
  await changeField("Reviewed at", "2026-12-01T12:00");
  await changeField("Reason / review notes", "Checked every form, key, check, and cue.");
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.clearAllMocks();
});

beforeEach(() => {
  queueRead = [queueItem()];
  mockReads();
  vi.mocked(bffMutate).mockResolvedValue({ status: "success", data: {} } as never);
});

describe("lesson content review", () => {
  it("loads the queue, displays grade and full server reviewer copy and fingerprint without prefilled reviewer fields", async () => {
    await mount();

    expect(host!.textContent).toContain("Grade: 8");
    expect(host!.querySelector('[data-testid="lesson-review-fingerprint"]')?.textContent).toBe(DIGEST);
    expect(host!.querySelector('[data-testid="lesson-review-copy"]')?.textContent).toContain('"forms"');
    expect(host!.querySelector('[data-testid="lesson-review-copy"]')?.textContent).toContain('"cues"');
    expect((field("Reviewer ID") as HTMLInputElement).value).toBe("");
    expect((field("Reviewer name") as HTMLInputElement).value).toBe("");
    expect((field("Reviewer qualification") as HTMLSelectElement).value).toBe("");
    expect((field("Reviewed at") as HTMLInputElement).value).toBe("");
  });

  it("submits the exact displayed fingerprint with manually entered reviewer details and a required reason", async () => {
    await mount();
    await fillReview();
    await act(async () => textButton("Approve").click());

    const [method, path, rawBody] = vi.mocked(bffMutate).mock.calls[0];
    const body = rawBody as Record<string, unknown> & { reviewedAt?: string; clientRequestId?: string };
    expect(method).toBe("POST");
    expect(path).toBe("learning/api/learning/content-reviews");
    expect(body).toMatchObject({
      contentKind: "scored_lesson_forms",
      contentKey: item.key,
      contentVersion: 2,
      contentDigest: DIGEST,
      reviewer: {
        id: "operator-1",
        name: "Operator One",
        qualification: "certified_teacher",
        qualificationDetail: "Middle grades mathematics",
      },
      decision: "approved",
      notes: "Checked every form, key, check, and cue.",
    });
    expect(body.reviewedAt).toBe(new Date("2026-12-01T12:00").toISOString());
    expect(typeof body.clientRequestId).toBe("string");
  });

  it("requires another reviewer after the signed-in operator has approved one group", async () => {
    const previouslyApproved = {
      ...item,
      latestDecisions: [{ reviewerId: "operator-1", decision: "approved" as const, reviewedAt: "2026-11-30T12:00:00.000Z" }],
    };
    vi.mocked(bffGet).mockImplementation(async (path: string) => {
      if (path.includes("/queue")) return { status: "success", data: { queue: queueRead } } as never;
      if (path.includes("/items")) return { status: "success", data: { items: [previouslyApproved] } } as never;
      return { status: "success", data: { reviewers: [reviewer] } } as never;
    });
    await mount();

    expect(host!.textContent).toContain("A different reviewer must give this approval.");
    expect(textButton("Approve").disabled).toBe(true);
  });

  it("shows the digest-changed refusal and reloads the review reads", async () => {
    vi.mocked(bffMutate).mockResolvedValue({
      status: "error",
      code: "review_digest_mismatch",
      error: "the content changed since this packet was generated",
      httpStatus: 409,
    } as never);
    await mount();
    await fillReview();
    await act(async () => textButton("Approve").click());
    await flush();

    expect(host!.querySelector('[role="alert"]')?.textContent).toBe(
      "This lesson changed after it was reviewed. Review the new version.",
    );
    expect(vi.mocked(bffGet).mock.calls.filter(([path]) => path.includes("/queue")).length).toBeGreaterThan(1);
  });

  it("assigns from the reviewer registry and releases the queue assignment with a reason", async () => {
    vi.mocked(bffMutate).mockImplementation(async (_method: string, path: string) => {
      if (path.endsWith("/assignments")) queueRead = [queueItem(true)];
      return { status: "success", data: {} } as never;
    });
    await mount();
    await changeField("Assign reviewer", reviewer.reviewerId);
    await act(async () => textButton("Assign reviewer").click());
    await flush();

    expect(vi.mocked(bffMutate).mock.calls[0]).toMatchObject([
      "POST",
      "learning/api/learning/content-reviews/assignments",
      { contentKind: item.kind, contentKey: item.key, groupId: "subject_teacher", reviewerId: reviewer.reviewerId },
    ]);
    await changeField("Reason to release", "Assignment no longer needed.");
    await act(async () => textButton("Release assignment").click());

    expect(vi.mocked(bffMutate).mock.calls[1]).toMatchObject([
      "POST",
      "learning/api/learning/content-reviews/assignments/assignment-1/release",
      { reason: "Assignment no longer needed." },
    ]);
  });

  it("renders an empty queue and retries a failed read", async () => {
    queueRead = [];
    await mount();
    expect(host!.textContent).toContain("No lessons are awaiting review.");

    vi.mocked(bffGet).mockResolvedValueOnce({ status: "error", error: "NETWORK" } as never);
    await act(async () => textButton("Retry / reload").click());
    await flush();
    expect(host!.querySelector('[role="alert"]')?.textContent).toContain("service is unavailable");
  });
});
