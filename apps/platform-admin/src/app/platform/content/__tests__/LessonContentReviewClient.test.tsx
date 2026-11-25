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
const NEW_DIGEST = "b".repeat(64);
const groups = [
  { id: "subject_teacher", label: "Subject teacher", anyOf: ["certified_teacher"], subjectKey: "math" },
  { id: "access_specialist", label: "Access specialist", anyOf: ["sped_specialist", "speech_language_pathologist"] },
];
const fields = [
  {
    id: "work",
    kind: "table",
    label: "Work table",
    rows: 2,
    cols: 2,
    columns: ["input", "output"],
    rowLabels: ["first row", "second row"],
    optional: true,
  },
  { id: "rate", kind: "number", label: "Rate", unit: "m/s" },
  {
    id: "sequence",
    kind: "ordering",
    label: "Order the steps",
    options: [{ id: "one", label: "First option" }, { id: "two", label: "Second option" }],
  },
];

function makeReviewItem({
  version = 2,
  digest = DIGEST,
  latestDecisions = [],
  satisfiedGroups = [],
  missingGroups = groups.map((group) => group.id),
}: {
  version?: number;
  digest?: string;
  latestDecisions?: Array<{ reviewerId: string; decision: "approved" | "changes_requested"; reviewedAt: string }>;
  satisfiedGroups?: string[];
  missingGroups?: string[];
} = {}) {
  return {
    kind: "scored_lesson_forms" as const,
    key: `pixel.debug-boundary-error.v${version}`,
    version,
    title: "Pixel debug boundary error",
    digest,
    intendedUse: "Server-served scored lesson copy.",
    requiredGroups: groups,
    checklist: ["Check evidence forms and cues."],
    content: {
      schema: "scored-lesson/v1",
      gradeBand: "8",
      lesson: {
        steps: [
          {
            id: "step-one",
            prompt: "Prompt one stays exactly as served.\nSecond prompt line.",
            evidenceForm: {
              formId: "pixel-debug-boundary",
              version: 1,
              assistanceAllowed: false,
              fields,
            },
          },
          { id: "step-two", prompt: "Prompt two stays exactly as served." },
        ],
      },
      reserve: { recheck: [], delayed: [] },
      constructedResponses: [
        {
          tag: "pixel-debug-boundary@1",
          title: "Pixel debug boundary evidence",
          fields,
          criteria: [
            {
              id: "rate-value",
              statement: "Criterion statement stays unchanged.",
              check: "exact_value",
              fieldIds: ["rate"],
              expected: "6",
              cue: "Primary cue stays unchanged.",
              cues: ["First cue stays unchanged.", "Second cue stays unchanged."],
            },
          ],
          review: "Reviewer note stays unchanged.",
        },
      ],
    },
    review: {
      status: "draft_pending_review",
      satisfiedGroups,
      missingGroups,
      approvals: [],
      changesRequested: [],
    },
    latestDecisions,
  };
}

const reviewerOne = {
  reviewerId: "reviewer-1",
  reviewerName: "Ada Reviewer",
  qualifications: ["certified_teacher", "sped_specialist"],
  qualificationDetail: "Middle grades mathematics",
  subjectKeys: ["math"],
  active: true,
};
const reviewerTwo = {
  reviewerId: "reviewer-2",
  reviewerName: "Ben Reviewer",
  qualifications: ["sped_specialist"],
  qualificationDetail: "Accessibility specialist",
  subjectKeys: [],
  active: true,
};
const reviewerWrongSubject = {
  reviewerId: "reviewer-wrong-subject",
  reviewerName: "Casey Reviewer",
  qualifications: ["certified_teacher"],
  qualificationDetail: "Science educator",
  subjectKeys: ["science"],
  active: true,
};
const reviewerWrongQualification = {
  reviewerId: "reviewer-wrong-qualification",
  reviewerName: "Drew Reviewer",
  qualifications: ["curriculum_specialist"],
  qualificationDetail: "Math curriculum specialist",
  subjectKeys: ["math"],
  active: true,
};
const reviewers = [reviewerOne, reviewerTwo, reviewerWrongSubject, reviewerWrongQualification];

function makeQueueItem({
  item = makeReviewItem(),
  assigned = false,
}: {
  item?: ReturnType<typeof makeReviewItem>;
  assigned?: boolean;
} = {}) {
  return {
    kind: item.kind,
    key: item.key,
    version: item.version,
    digest: item.digest,
    title: item.title,
    groups: groups.map((group) => ({
      groupId: group.id,
      label: group.label,
      state: assigned && group.id === "subject_teacher" ? "assigned" as const : "unassigned" as const,
      assignment: assigned && group.id === "subject_teacher"
        ? { id: "assignment-1", reviewerId: reviewerOne.reviewerId, leaseExpiresAt: "2026-12-08T12:00:00.000Z", attempt: 1 }
        : null,
      eligibleReviewers: 1,
      expiredLeases: 0,
    })),
  };
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;
let queueRead: ReturnType<typeof makeQueueItem>[];
let itemsRead: ReturnType<typeof makeReviewItem>[];
let reviewersRead: unknown;

function mockReads() {
  vi.mocked(bffGet).mockImplementation(async (path: string) => {
    if (path.includes("/queue")) return { status: "success", data: { queue: queueRead } } as never;
    if (path.includes("/items")) return { status: "success", data: { items: itemsRead } } as never;
    return reviewersRead as never;
  });
}

async function mount() {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<LessonContentReviewClient canManage />);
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

function groupElement(groupId: string): HTMLElement {
  const group = host!.querySelector(`[data-testid="review-group-${groupId}"]`);
  if (!group) throw new Error(`review group not found: ${groupId}`);
  return group as HTMLElement;
}

function field(groupId: string, labelText: string): HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement {
  const group = groupElement(groupId);
  const label = Array.from(group.querySelectorAll("label")).find((entry) => entry.textContent?.trim().startsWith(labelText));
  const control = label?.querySelector("input, textarea, select");
  if (!control) throw new Error(`field not found: ${groupId} / ${labelText}`);
  return control as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
}

function button(groupId: string, labelText: string): HTMLButtonElement {
  const found = Array.from(groupElement(groupId).querySelectorAll("button")).find((entry) => entry.textContent?.includes(labelText));
  if (!found) throw new Error(`button not found: ${groupId} / ${labelText}`);
  return found as HTMLButtonElement;
}

async function changeField(groupId: string, labelText: string, value: string) {
  const control = field(groupId, labelText);
  const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), "value");
  await act(async () => {
    descriptor?.set?.call(control, value);
    if (control instanceof HTMLSelectElement) {
      control.dispatchEvent(new Event("change", { bubbles: true }));
    } else {
      control.dispatchEvent(new Event("input", { bubbles: true }));
      control.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
}

async function fillReview(groupId: string, reviewerId: string, qualification: string, reason = "Checked the server-returned lesson copy.") {
  await changeField(groupId, "Reviewer", reviewerId);
  await changeField(groupId, "Reviewer qualification", qualification);
  await changeField(groupId, "Reviewed at", "2026-12-01T12:00");
  await changeField(groupId, "Reason / review notes", reason);
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.clearAllMocks();
});

beforeEach(() => {
  const item = makeReviewItem();
  queueRead = [makeQueueItem({ item })];
  itemsRead = [item];
  reviewersRead = { status: "success", data: { reviewers } };
  mockReads();
  vi.mocked(bffMutate).mockResolvedValue({ status: "success", data: {} } as never);
});

describe("lesson content review", () => {
  it("starts reviewer and qualification blank and filters registry choices for the group", async () => {
    await mount();
    const reviewerSelect = field("subject_teacher", "Reviewer") as HTMLSelectElement;
    const qualificationSelect = field("subject_teacher", "Reviewer qualification") as HTMLSelectElement;

    expect(reviewerSelect.value).toBe("");
    expect(reviewerSelect.options[0]?.textContent).toBe("Choose reviewer");
    expect(Array.from(reviewerSelect.options).map((option) => option.value)).toEqual(["", reviewerOne.reviewerId]);
    expect(qualificationSelect.value).toBe("");
    expect(Array.from(qualificationSelect.options).map((option) => option.value)).toEqual([""]);

    await changeField("subject_teacher", "Reviewer", reviewerOne.reviewerId);
    expect((field("subject_teacher", "Reviewer qualification") as HTMLSelectElement).value).toBe("");
    expect(Array.from((field("subject_teacher", "Reviewer qualification") as HTMLSelectElement).options).map((option) => option.value))
      .toEqual(["", "certified_teacher"]);
    expect(groupElement("subject_teacher").textContent).toContain(reviewerOne.reviewerName);
    expect(groupElement("subject_teacher").textContent).toContain(reviewerOne.qualificationDetail);
  });

  it("submits registry identity and the displayed fingerprint with blank date/reason until entered", async () => {
    await mount();
    expect((field("subject_teacher", "Reviewed at") as HTMLInputElement).value).toBe("");
    expect((field("subject_teacher", "Reason / review notes") as HTMLTextAreaElement).value).toBe("");
    expect(field("subject_teacher", "Reviewer").tagName).toBe("SELECT");
    await fillReview("subject_teacher", reviewerOne.reviewerId, "certified_teacher");
    await act(async () => button("subject_teacher", "Approve").click());

    const [method, path, rawBody] = vi.mocked(bffMutate).mock.calls[0]!;
    const body = rawBody as Record<string, unknown> & { reviewedAt?: string; clientRequestId?: string };
    expect(method).toBe("POST");
    expect(path).toBe("learning/api/learning/content-reviews");
    expect(body).toMatchObject({
      contentKind: "scored_lesson_forms",
      contentKey: "pixel.debug-boundary-error.v2",
      contentVersion: 2,
      contentDigest: DIGEST,
      reviewer: {
        id: reviewerOne.reviewerId,
        name: reviewerOne.reviewerName,
        qualification: "certified_teacher",
        qualificationDetail: reviewerOne.qualificationDetail,
      },
      decision: "approved",
      notes: "Checked the server-returned lesson copy.",
    });
    expect(body.reviewedAt).toBe(new Date("2026-12-01T12:00").toISOString());
    expect(typeof body.clientRequestId).toBe("string");
  });

  it("blocks the same reviewer on a second group but allows a different reviewer", async () => {
    const item = makeReviewItem({
      latestDecisions: [{ reviewerId: reviewerOne.reviewerId, decision: "approved", reviewedAt: "2026-11-30T12:00:00.000Z" }],
      satisfiedGroups: ["subject_teacher"],
      missingGroups: ["access_specialist"],
    });
    itemsRead = [item];
    queueRead = [makeQueueItem({ item })];
    await mount();

    await changeField("access_specialist", "Reviewer", reviewerOne.reviewerId);
    await changeField("access_specialist", "Reviewer qualification", "sped_specialist");
    expect(groupElement("access_specialist").textContent).toContain("A different reviewer must give this approval.");
    expect(button("access_specialist", "Approve").disabled).toBe(true);

    await changeField("access_specialist", "Reviewer", reviewerTwo.reviewerId);
    await changeField("access_specialist", "Reviewer qualification", "sped_specialist");
    expect(groupElement("access_specialist").textContent).not.toContain("A different reviewer must give this approval.");
    expect(button("access_specialist", "Approve").disabled).toBe(false);
    await changeField("access_specialist", "Reviewed at", "2026-12-01T12:00");
    await changeField("access_specialist", "Reason / review notes", "The second reviewer completed this group.");
    await act(async () => button("access_specialist", "Approve").click());
    expect((vi.mocked(bffMutate).mock.calls[0]![2] as { reviewer: { id: string } }).reviewer.id)
      .toBe(reviewerTwo.reviewerId);
  });

  it("keeps clientRequestId stable across a failed retry and replaces it after an idempotency conflict", async () => {
    vi.mocked(bffMutate)
      .mockResolvedValueOnce({ status: "error", code: "HTTP_503", error: "HTTP_503", httpStatus: 503 } as never)
      .mockResolvedValueOnce({ status: "error", code: "idempotency_key_conflict", error: "conflict", httpStatus: 409 } as never)
      .mockResolvedValueOnce({ status: "success", data: {} } as never);
    await mount();
    await fillReview("subject_teacher", reviewerOne.reviewerId, "certified_teacher");

    await act(async () => button("subject_teacher", "Approve").click());
    const firstId = (vi.mocked(bffMutate).mock.calls[0]![2] as { clientRequestId: string }).clientRequestId;
    await act(async () => button("subject_teacher", "Approve").click());
    const retryId = (vi.mocked(bffMutate).mock.calls[1]![2] as { clientRequestId: string }).clientRequestId;
    expect(retryId).toBe(firstId);
    expect(host!.querySelector('[role="alert"]')?.textContent).toContain("A new ID is ready; submit again.");

    await act(async () => button("subject_teacher", "Approve").click());
    const conflictRecoveryId = (vi.mocked(bffMutate).mock.calls[2]![2] as { clientRequestId: string }).clientRequestId;
    expect(conflictRecoveryId).not.toBe(firstId);
  });

  it("shows the refusal's current fingerprint after reloading a changed lesson", async () => {
    vi.mocked(bffMutate).mockResolvedValue({
      status: "error",
      code: "review_digest_mismatch",
      error: "the content changed since this packet was generated",
      current: { version: 3, digest: NEW_DIGEST },
      httpStatus: 409,
    } as never);
    await mount();
    await fillReview("subject_teacher", reviewerOne.reviewerId, "certified_teacher");
    const currentItem = makeReviewItem({ version: 3, digest: NEW_DIGEST });
    queueRead = [makeQueueItem({ item: currentItem })];
    itemsRead = [currentItem];

    await act(async () => button("subject_teacher", "Approve").click());
    await flush();

    expect(host!.querySelector('[role="alert"]')?.textContent).toBe(
      "This lesson changed after it was reviewed. Review the new version.",
    );
    expect(host!.querySelector('[data-testid="lesson-review-current-fingerprint"]')?.textContent)
      .toContain(`Current version: 3 · New fingerprint: ${NEW_DIGEST}`);
    expect(vi.mocked(bffGet).mock.calls.filter(([path]) => path.includes("/queue")).length).toBeGreaterThan(1);
  });

  it("releases the selected assignment with the form reason", async () => {
    const item = makeReviewItem();
    queueRead = [makeQueueItem({ item, assigned: true })];
    await mount();
    await changeField("subject_teacher", "Reason to release", "Assignment no longer needed.");
    await act(async () => button("subject_teacher", "Release assignment").click());

    expect(vi.mocked(bffMutate).mock.calls[0]).toMatchObject([
      "POST",
      "learning/api/learning/content-reviews/assignments/assignment-1/release",
      { reason: "Assignment no longer needed." },
    ]);
  });

  it("renders the structured prompts, evidence fields, checks, cues and exact raw JSON in server order", async () => {
    await mount();
    const structured = host!.querySelector('[data-testid="lesson-review-structured-copy"]')!;
    const prompts = Array.from(structured.querySelectorAll('[data-testid="lesson-review-step-prompt"]'))
      .map((prompt) => prompt.textContent);
    expect(prompts).toEqual([
      "Prompt one stays exactly as served.\nSecond prompt line.",
      "Prompt two stays exactly as served.",
    ]);
    const copy = structured.textContent ?? "";
    for (const value of [
      "kind", "table", "Work table", "unit", "m/s", "rows", "2", "cols", "columns", "input", "output",
      "rowLabels", "first row", "second row", "options", "First option", "optional", "true",
      "exact_value", "Primary cue stays unchanged.", "First cue stays unchanged.", "Second cue stays unchanged.",
    ]) {
      expect(copy).toContain(value);
    }
    expect(host!.querySelector("details summary")?.textContent).toBe("Exact served JSON");
    expect(host!.querySelector('[data-testid="lesson-review-copy"]')?.textContent)
      .toBe(JSON.stringify(itemsRead[0]!.content, null, 2));
  });

  it("disables recording and asks for a retry when the reviewer registry is unavailable", async () => {
    reviewersRead = { status: "error", error: "NETWORK" };
    await mount();
    expect(groupElement("subject_teacher").textContent).toContain("Reviewer list unavailable. Retry.");
    expect(groupElement("subject_teacher").querySelector("fieldset")?.hasAttribute("disabled")).toBe(true);
    expect(button("subject_teacher", "Approve").disabled).toBe(true);
  });

  it("shows the content-item-not-found refusal", async () => {
    vi.mocked(bffMutate).mockResolvedValueOnce({
      status: "error",
      code: "content_item_not_found",
      error: "unknown reviewable item",
      httpStatus: 404,
    } as never);
    await mount();
    await fillReview("subject_teacher", reviewerOne.reviewerId, "certified_teacher");
    await act(async () => button("subject_teacher", "Approve").click());
    await flush();
    expect(host!.querySelector('[role="alert"]')?.textContent).toBe("This lesson is no longer in the review list. Reload.");
  });

  it("shows the reason-required refusal for a release", async () => {
    const item = makeReviewItem();
    queueRead = [makeQueueItem({ item, assigned: true })];
    vi.mocked(bffMutate).mockResolvedValueOnce({
      status: "error",
      code: "reason_required",
      error: "say why the lease is released",
      httpStatus: 400,
    } as never);
    await mount();
    await changeField("subject_teacher", "Reason to release", "Assignment no longer needed.");
    await act(async () => button("subject_teacher", "Release assignment").click());
    expect(host!.querySelector('[role="alert"]')?.textContent)
      .toBe("A reason is required before this action can be completed.");
  });

  it("renders an empty queue and retries a failed read", async () => {
    queueRead = [];
    await mount();
    expect(host!.textContent).toContain("No lessons are awaiting review.");
    vi.mocked(bffGet).mockResolvedValueOnce({ status: "error", error: "NETWORK" } as never);
    const retry = Array.from(host!.querySelectorAll("button")).find((entry) => entry.textContent?.includes("Retry / reload"));
    await act(async () => retry?.click());
    await flush();
    expect(host!.querySelector('[role="alert"]')?.textContent).toContain("service is unavailable");
  });
});
