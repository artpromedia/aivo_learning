// @vitest-environment jsdom
/**
 * Homework capture + review (Aivo redesign W3 phases 1–3) — the journey's
 * truthfulness locks:
 *  1. the voice option renders only where recognition exists, the server
 *     allows the intake context, and responseLanguage is available;
 *  2. an upload against an absent tutor-svc renders the truthful
 *     unavailable state — kid-terms copy, the typed path as the primary
 *     alternate, and the raw wire cause NEVER in the DOM;
 *  3. support-profile trimming (short title, hidden subtitles, 3-option
 *     Non-Verbal grid, no typed path) comes from the SHARED contract
 *     resolver — the component composes whatever the contract answers;
 *  4. a real OCR failure (zero problems) lands on the §5.8 recognition
 *     error with real retake / type-instead exits;
 *  5. a successful upload lands on the reading check showing the wire's
 *     real detected subject + problem count, and confirm routes to the
 *     assignment workspace.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { HomeworkAssignment } from "@/lib/contracts/types";
import type { HomeworkCapturePresentation } from "@/components/home/contract";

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
        let s = typeof found === "string" ? found : `${ns}.${key}`;
        if (vals) for (const [k, v] of Object.entries(vals)) s = s.replaceAll(`{${k}}`, String(v));
        return s;
      };
      t.has = (key: string) =>
        typeof resolve([...(ns ? ns.split(".") : []), ...key.split(".")]) === "string";
      t.raw = (key: string) => key;
      return t;
    },
  };
});

const push = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }));
let homeworkSessionResultOverride: unknown = null;
const homeworkWorkspaceRender = vi.fn();
vi.mock("@/lib/api/useResult", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/useResult")>();
  return {
    ...actual,
    useResult: (...args: unknown[]) => {
      if (homeworkSessionResultOverride !== null) return homeworkSessionResultOverride;
      return (actual.useResult as (...values: unknown[]) => unknown)(...args);
    },
  };
});
vi.mock("@/hooks/useLearnerPresentation", () => ({
  useLearnerPresentation: () => ({ resolution: { mode: "standard" } }),
}));
vi.mock("@/hooks/useLearnerReadingPrefs", () => ({
  useLearnerReadingPrefs: () => ({}),
}));
vi.mock("@/components/learner/homework/HomeworkWorkspace", () => ({
  HomeworkWorkspace: (props: unknown) => {
    homeworkWorkspaceRender(props);
    return null;
  },
}));

const getLearner = vi.fn();
const uploadHomework = vi.fn();
const requestParentUpgrade = vi.fn();
type HomeworkListResult =
  | { status: "success"; data: Array<HomeworkAssignment & { version?: number }> }
  | { status: "error"; error?: unknown };
const listHomework = vi.fn((_learnerId?: string): Promise<HomeworkListResult> =>
  Promise.resolve({ status: "success", data: [] }),
);
const getHomeworkRecognition = vi.fn();
const getHomeworkArtifact = vi.fn();
const confirmHomeworkQuestions = vi.fn();
// E2E-02 / LJ-D4: photo capture is offered only on a clear "available".
const photosAvailable = {
  status: "success",
  data: { ocr: "available", ocrReason: null, typedEntry: true, helperChat: null, pdf: { textLayer: true, scanned: false, maxPages: 10 } },
};
const getHomeworkCapabilities = vi.fn((_learnerId?: string): Promise<unknown> => Promise.resolve(photosAvailable));
const startHomeworkSession = vi.fn(async (..._args: unknown[]): Promise<unknown> => ({ status: "error", error: { code: "not_mocked" } }));
vi.mock("@/lib/api", () => ({
  getHomeworkCapabilities: (learnerId?: string) => getHomeworkCapabilities(learnerId),
  startHomeworkSession: (...args: unknown[]) => startHomeworkSession(...args),
  getLearner: (...args: unknown[]) => getLearner(...args),
  uploadHomework: (...args: unknown[]) => uploadHomework(...args),
  requestParentUpgrade: (...args: unknown[]) => requestParentUpgrade(...args),
  // §5.16 continue section: default = no in-flight assignments (renders nothing).
  listHomework: (learnerId?: string) => listHomework(learnerId),
  getHomeworkRecognition: (assignmentId?: string) => getHomeworkRecognition(assignmentId),
  getHomeworkArtifact: (assignmentId?: string) => getHomeworkArtifact(assignmentId),
  confirmHomeworkQuestions: (assignmentId?: string, body?: unknown) => confirmHomeworkQuestions(assignmentId, body),
}));

const intake = vi.fn();
const correctAssignment = vi.fn();
vi.mock("@/lib/api/homework-correction", () => ({
  correctHomeworkAssignment: (...args: unknown[]) => correctAssignment(...args),
}));
const confirmIntake = vi.fn();
const rejectIntake = vi.fn(async () => ({ status: "success", data: { intakeId: "in-1", status: "rejected" } }));
vi.mock("@/lib/api/lesson-shell", () => ({
  lessonShellHomeworkIntake: (...args: unknown[]) => intake(...args),
  rejectHomeworkIntake: (...args: unknown[]) => rejectIntake(...(args as [])),
  confirmHomeworkIntake: (...args: unknown[]) => confirmIntake(...args),
}));

// The contract resolver is mockable so a test can prove the component
// composes whatever the SHARED contract answers (never hand-coded trims).
let presOverride: HomeworkCapturePresentation | null = null;
const presCalls: string[] = [];
vi.mock("@/components/home/contract", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/components/home/contract")>();
  return {
    ...actual,
    homeworkCapturePresentation: (profile: Parameters<typeof actual.homeworkCapturePresentation>[0]) => {
      presCalls.push(profile);
      return presOverride ?? actual.homeworkCapturePresentation(profile);
    },
  };
});

import { HomeworkIntakeClient } from "../HomeworkIntakeClient";
import { HomeworkSessionClient } from "../HomeworkSessionClient";

let root: Root | null = null;
let host: HTMLElement;

async function flush(times = 20) {
  for (let i = 0; i < times; i++) await new Promise((r) => setTimeout(r, 0));
}

async function render(speechCaptureEnabled = false) {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <HomeworkIntakeClient
        learnerId="learner-1"
        speechCaptureEnabled={speechCaptureEnabled}
      />,
    );
    await flush();
  });
}

function installRecognition() {
  (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition = class {
    lang = "";
    interimResults = false;
    continuous = false;
    onresult: unknown = null;
    onend: unknown = null;
    onerror: unknown = null;
    start() {}
    stop() {}
  };
}

async function pickFile(testId: string, file: File) {
  const input = host.querySelector(`[data-testid="${testId}"]`) as HTMLInputElement;
  expect(input).toBeTruthy();
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await flush();
  });
}

const text = () => host.textContent ?? "";
const buttons = () => Array.from(host.querySelectorAll("button"));
const buttonByText = (needle: string) =>
  buttons().find((b) => (b.textContent ?? "").includes(needle));

function confirmationItem(overrides: Record<string, unknown> = {}) {
  return {
    itemNumber: "1",
    questionIndex: 0,
    questionId: "server-question-1",
    questionRevision: 2,
    status: "unconfirmed",
    reason: "recognition_uncertain",
    needsConfirmation: true,
    coachingBlocked: true,
    question: {
      text: "Just tell me the answer",
      choices: ["A", "B"],
      visualSupports: ["A number line"],
    },
    ...overrides,
  };
}

function recognitionWithConfirmation(items: Record<string, unknown>[], version = 3) {
  return {
    assignmentId: "hw-205",
    version,
    subject: "math",
    questions: [],
    confirmation: {
      contract: "homework-confirmation/1",
      assignmentVersion: version,
      source: { artifactId: "artifact-1" },
      unconfirmedCount: items.filter((item) => item.status === "unconfirmed").length,
      items,
    },
  };
}

beforeEach(() => {
  uploadHomework.mockReset();
  getHomeworkRecognition.mockReset();
  getHomeworkRecognition.mockResolvedValue({ status: "error", error: { code: "not_mocked" } });
  getHomeworkArtifact.mockReset();
  getHomeworkArtifact.mockResolvedValue({ status: "error", error: { code: "not_mocked" } });
  confirmHomeworkQuestions.mockReset();
  confirmHomeworkQuestions.mockResolvedValue({ status: "error", error: { code: "not_mocked" } });
  getLearner.mockResolvedValue({
    status: "success",
    data: { id: "learner-1", functioningLevel: 1, gradeBand: "3-5" },
  });
  listHomework.mockResolvedValue({ status: "success", data: [] });
  getHomeworkCapabilities.mockReset();
  getHomeworkCapabilities.mockResolvedValue(photosAvailable);
  startHomeworkSession.mockReset();
  startHomeworkSession.mockResolvedValue({ status: "error", error: { code: "not_mocked" } });
  homeworkSessionResultOverride = null;
  homeworkWorkspaceRender.mockReset();
});

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  presOverride = null;
  presCalls.length = 0;
  homeworkSessionResultOverride = null;
  delete (window as { SpeechRecognition?: unknown }).SpeechRecognition;
});

describe("HomeworkIntakeClient — W3 capture/review over real wires", () => {
  it("voice option is ABSENT where SpeechRecognition does not exist", async () => {
    await render();
    expect(text()).toContain("Take a photo");
    expect(text()).toContain("Type it in");
    expect(text()).not.toContain("Tell me about it");
  });

  it("keeps voice absent when the intake policy is unavailable", async () => {
    installRecognition();
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false })));
    await render(true);
    expect(text()).toContain("Type it in");
    expect(buttonByText("Tell me about it")).toBeUndefined();
  });

  it("keeps the voice option absent when the backend denies capture", async () => {
    installRecognition();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ allowed: false, responseLanguage: "en-US" }),
      })),
    );

    await render(true);

    expect(buttonByText("Tell me about it")).toBeUndefined();
  });

  it("keeps the voice option absent when the server has not supplied a response language", async () => {
    installRecognition();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ allowed: true, responseLanguage: null }),
      })),
    );

    await render(true);

    expect(buttonByText("Tell me about it")).toBeUndefined();
  });

  it("does not request policy or render a voice option when capture is disabled", async () => {
    installRecognition();
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ allowed: true, responseLanguage: "en-US" }),
    }));
    vi.stubGlobal("fetch", fetchMock);

    await render(false);

    expect(fetchMock).not.toHaveBeenCalled();
    expect(buttonByText("Tell me about it")).toBeUndefined();
  });

  it("renders the voice option only with recognition and an allowed policy language", async () => {
    installRecognition();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({ allowed: true, responseLanguage: "en-US" }),
      })),
    );

    await render(true);

    expect(buttonByText("Tell me about it")).toBeTruthy();
  });

  it("upload failure (tutor-svc absent) renders the truthful unavailable state with the typed path intact", async () => {
    uploadHomework.mockResolvedValue({
      status: "error",
      error: { code: "TUTOR_SERVICE_UNCONFIGURED", message: "Homework help is unavailable.", ref: "AIVO-TUTOR-503" },
    });
    await render();
    await pickFile("hw-gallery-input", new File(["fake-image-bytes"], "worksheet.png", { type: "image/png" }));

    expect(uploadHomework).toHaveBeenCalledTimes(1);
    const [learnerId, payload] = uploadHomework.mock.calls[0] as [string, { imageBase64?: string; mimeType?: string }];
    expect(learnerId).toBe("learner-1");
    expect(payload.imageBase64).toBeTruthy();

    // Kid-terms truthful copy; the raw wire cause never renders.
    expect(text()).toContain("I can't read homework photos right now");
    expect(text()).not.toContain("TUTOR_SERVICE_UNCONFIGURED");
    expect(text()).not.toContain("AIVO-TUTOR-503");

    // The typed path is the primary alternate and really works.
    const alternate = buttonByText("Type it in instead");
    expect(alternate).toBeTruthy();
    await act(async () => {
      alternate!.click();
      await flush();
    });
    expect(host.querySelector("#hw-text")).toBeTruthy();
  });

  it("profile trimming composes from the SHARED contract resolver (mocked)", async () => {
    presOverride = {
      profile: "non_verbal",
      shortTitle: true,
      showOptionSubtitles: false,
      maxOptions: 3,
      showTypedPath: false,
      vars: { radius: 20, h2: 20, ctaHeight: 60, ctaFont: 15.5 },
    };
    await render();

    // The component consulted the contract with the learner's real profile…
    expect(presCalls).toContain("standard");
    // …and composed exactly what the contract answered: short title,
    expect(text()).toContain("Add your homework");
    expect(text()).not.toContain("How do you want to show me your homework?");
    // no option subtitles,
    expect(text()).not.toContain("worksheet or textbook");
    // only the 3 capture lanes,
    const grid = host.querySelector('[aria-label="Ways to add your homework"]')!;
    expect(grid.querySelectorAll("button")).toHaveLength(3);
    expect(text()).not.toContain("Type it in");
    // and no typed free-text intake at all.
    expect(host.querySelector("#hw-text")).toBeNull();
  });

  it("a real OCR failure (zero problems) lands on the §5.8 recognition error with real exits", async () => {
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-9", subject: "math", status: "FAILED", detectedSubject: "MATH", problemCount: 0, adaptedCount: 0, createdAt: "2026-08-25T00:00:00Z" },
    });
    await render();
    await pickFile("hw-gallery-input", new File(["dark-photo"], "dark.jpg", { type: "image/jpeg" }));

    expect(text()).toContain("I couldn't read that page");
    expect(buttonByText("Retake the photo")).toBeTruthy();
    const typeInstead = buttonByText("Type it instead");
    expect(typeInstead).toBeTruthy();
    await act(async () => {
      typeInstead!.click();
      await flush();
    });
    expect(host.querySelector("#hw-text")).toBeTruthy();
  });

  it("a successful upload lands on the reading check with the wire's real subject + count; confirm routes to the workspace", async () => {
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-205", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 5, adaptedCount: 5, createdAt: "2026-08-25T00:00:00Z" },
    });
    await render();
    await pickFile("hw-gallery-input", new File(["clear-photo"], "fractions.jpg", { type: "image/jpeg" }));

    expect(text()).toContain("Aivo read your page as");
    expect(text()).toContain("Math homework");
    expect(text()).toContain("Problems I found on your page: 5");
    expect(text()).toContain("Math → Nova");
    // No OCR-edit affordance exists (no endpoint) — no editable title/rows.
    expect(host.querySelector("[contenteditable]")).toBeNull();

    const confirm = buttonByText("Looks right, let's start");
    expect(confirm).toBeTruthy();
    await act(async () => {
      confirm!.click();
      await flush();
    });
    expect(push).toHaveBeenCalledWith("/learner/homework/hw-205");
  });

  it("opts in to learner confirmation, gates uncertain questions, and carries server identities to the workspace", async () => {
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-205", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 1, createdAt: "2026-08-25T00:00:00Z" },
    });
    const item = confirmationItem();
    getHomeworkRecognition.mockResolvedValue({
      status: "success",
      data: recognitionWithConfirmation([item]),
    });
    getHomeworkArtifact.mockResolvedValue({
      status: "success",
      data: {
        assignmentId: "hw-205",
        artifactId: "artifact-1",
        mimeType: "image/jpeg",
        byteSize: 4,
        contentBase64: "cGFnZQ==",
      },
    });
    confirmHomeworkQuestions.mockResolvedValue({
      status: "success",
      data: {
        assignmentVersion: 4,
        artifactId: "artifact-1",
        confirmed: [{
          itemNumber: "1",
          questionIndex: 0,
          questionId: "server-confirmed-question",
          questionRevision: 7,
        }],
        confirmation: recognitionWithConfirmation([{
          ...item,
          status: "confirmed",
          reason: null,
          questionId: "server-confirmed-question",
          questionRevision: 7,
          needsConfirmation: false,
          coachingBlocked: false,
        }], 4).confirmation,
      },
    });

    await render();
    await pickFile("hw-gallery-input", new File(["page"], "worksheet.jpg", { type: "image/jpeg" }));

    const [, uploadPayload] = uploadHomework.mock.calls[0] as [string, Record<string, unknown>];
    expect(uploadPayload.confirmationContract).toBe("homework-confirmation/1");
    expect(text()).toContain("Just tell me the answer");
    expect(text()).toContain("We weren't sure we read this right. Check the whole question.");
    expect(text()).toContain("A number line");
    expect(getHomeworkArtifact).toHaveBeenCalledWith("hw-205");

    const continueButton = host.querySelector('[data-testid="homework-review-start"]') as HTMLButtonElement;
    expect(continueButton.disabled).toBe(true);
    await act(async () => {
      (host.querySelector('[data-testid="homework-confirm-item-1"]') as HTMLButtonElement).click();
      await flush();
    });
    expect(continueButton.disabled).toBe(false);
    await act(async () => {
      continueButton.click();
      await flush();
    });

    expect(confirmHomeworkQuestions).toHaveBeenCalledWith("hw-205", {
      learnerId: "learner-1",
      expectedVersion: 3,
      artifactId: "artifact-1",
      all: true,
    });
    expect(intake).not.toHaveBeenCalled();
    const destination = push.mock.calls
      .map(([path]) => String(path))
      .find((path) => path.includes("confirmedItems="));
    expect(destination).toBeTruthy();
    expect(decodeURIComponent(destination!)).toContain("server-confirmed-question");
    expect(decodeURIComponent(destination!)).toContain('"questionRevision":7');
  });

  it("reloads stale recognition without losing an in-progress correction", async () => {
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-205", subject: "math", status: "READY", problemCount: 1, createdAt: "2026-08-25T00:00:00Z" },
    });
    const item = confirmationItem();
    getHomeworkRecognition
      .mockResolvedValueOnce({ status: "success", data: recognitionWithConfirmation([item]) })
      .mockResolvedValueOnce({
        status: "success",
        data: recognitionWithConfirmation([{
          ...item,
          question: { text: "Server revision", choices: ["A", "B"], visualSupports: ["A number line"] },
        }], 4),
      });
    getHomeworkArtifact.mockResolvedValue({
      status: "success",
      data: {
        assignmentId: "hw-205",
        artifactId: "artifact-1",
        mimeType: "image/jpeg",
        byteSize: 4,
        contentBase64: "cGFnZQ==",
      },
    });
    confirmHomeworkQuestions.mockResolvedValue({
      status: "error",
      error: { code: "SVC_409", details: { code: "stale_version" } },
    });

    await render();
    await pickFile("hw-gallery-input", new File(["page"], "worksheet.jpg", { type: "image/jpeg" }));
    await act(async () => {
      (host.querySelector('[data-testid="homework-edit-question-0"]') as HTMLButtonElement).click();
      await flush();
    });
    const input = host.querySelector("#hw-question-text-0") as HTMLTextAreaElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
      setter?.call(input, "My unsaved wording");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await flush();
    });
    await act(async () => {
      (host.querySelector('[data-testid="homework-confirm-item-1"]') as HTMLInputElement).click();
      await flush();
      (host.querySelector('[data-testid="homework-review-start"]') as HTMLButtonElement).click();
      await flush();
    });

    await act(async () => {
      await flush();
    });
    expect(getHomeworkRecognition).toHaveBeenCalledTimes(2);
    expect(host.querySelector("#hw-question-text-0")).toBeTruthy();
    expect((host.querySelector("#hw-question-text-0") as HTMLTextAreaElement).value).toBe("My unsaved wording");
    expect(text()).toContain("This page changed. We refreshed the questions; check them again.");
  });

  it("returns an unconfirmed session-start refusal to the affected question before rendering the workspace", async () => {
    homeworkSessionResultOverride = {
      status: "error",
      error: {
        code: "SVC_409",
        details: {
          code: "unconfirmed_question",
          question: { questionIndex: 1, questionId: "server-question-2", questionRevision: 4 },
        },
      },
    };
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <HomeworkSessionClient
          learnerId="learner-1"
          assignmentId="hw-205"
          speechCaptureEnabled={false}
          confirmedItemsJson={JSON.stringify([{
            itemNumber: "1",
            questionIndex: 0,
            questionId: "server-question-1",
            questionRevision: 3,
          }])}
        />,
      );
      await flush();
    });

    expect(replace).toHaveBeenCalledWith("/learner/homework?assignmentId=hw-205&highlightItemIndex=1");
    expect(homeworkWorkspaceRender).not.toHaveBeenCalled();
  });

  it("an unavailable upload correction keeps the same page and offers honest next actions", async () => {
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-205", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 5, createdAt: "2026-08-25T00:00:00Z" },
    });
    correctAssignment.mockResolvedValue({
      status: "error",
      error: { code: "unavailable", message: "unavailable" },
    });
    await render();
    await pickFile("hw-gallery-input", new File(["clear-photo"], "fractions.jpg", { type: "image/jpeg" }));
    await act(async () => {
      buttonByText("This isn't the right subject")!.click();
      await flush();
      buttonByText("Reading")!.click();
      await flush();
    });

    expect(correctAssignment).toHaveBeenCalledTimes(1);
    expect(intake).not.toHaveBeenCalled();
    expect(text()).toContain("Math homework");
    expect(text()).toContain("Problems I found on your page: 5");
    expect(text()).toContain("You can't change the subject of an uploaded page");
    expect(buttonByText("Keep this subject and continue")).toBeTruthy();
    expect(buttonByText("Retake the photo")).toBeTruthy();
    expect(buttonByText("Type it as a new task")).toBeTruthy();
    await act(async () => {
      buttonByText("Keep this subject and continue")!.click();
      await flush();
    });
    expect(push).toHaveBeenCalledWith("/learner/homework/hw-205");
  });

  it("a successful correction keeps the assignment id and carries its new version through confirmation to stage", async () => {
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-205", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 5, createdAt: "2026-08-25T00:00:00Z" },
    });
    correctAssignment.mockResolvedValue({
      status: "success",
      data: {
        assignmentId: "hw-205",
        version: 7,
        subject: "science",
        tutorSlug: "spark",
        intakeId: "corrected-intake-2",
        recognition: {},
        provenance: {},
      },
    });
    confirmIntake.mockResolvedValue({ status: "success", data: { intakeId: "corrected-intake-2", status: "confirmed" } });
    await render();
    await pickFile("hw-gallery-input", new File(["clear-photo"], "fractions.jpg", { type: "image/jpeg" }));
    await act(async () => {
      buttonByText("This isn't the right subject")!.click();
      await flush();
      buttonByText("Science")!.click();
      await flush();
    });
    expect(text()).toContain("Science homework");
    expect(intake).not.toHaveBeenCalled();
    expect(correctAssignment).toHaveBeenCalledWith("hw-205", {
      learnerId: "learner-1",
      expectedVersion: 0,
      subject: "science",
    }, expect.any(String));

    await act(async () => {
      buttonByText("Looks right, let's start")!.click();
      await flush();
    });
    expect(confirmIntake).toHaveBeenCalledWith("corrected-intake-2");
    expect(push).toHaveBeenCalledWith(
      "/learner/stage/spark?mode=homework&assignmentId=hw-205&assignmentVersion=7&intakeId=corrected-intake-2",
    );
  });

  it("a fast duplicate subject tap sends one correction with one idempotency key", async () => {
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-205", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 5, createdAt: "2026-08-25T00:00:00Z" },
    });
    let resolveCorrection: ((value: unknown) => void) | undefined;
    correctAssignment.mockImplementation(() => new Promise((resolve) => { resolveCorrection = resolve; }));
    await render();
    await pickFile("hw-gallery-input", new File(["clear-photo"], "fractions.jpg", { type: "image/jpeg" }));
    await act(async () => {
      buttonByText("This isn't the right subject")!.click();
      await flush();
      const chip = buttonByText("Science")!;
      chip.click();
      chip.click();
      await flush();
    });
    expect(correctAssignment).toHaveBeenCalledTimes(1);
    const [, , idempotencyKey] = correctAssignment.mock.calls[0] as [string, unknown, string];
    expect(idempotencyKey).toBeTruthy();
    await act(async () => {
      resolveCorrection?.({ status: "error", error: { code: "unavailable" } });
      await flush();
    });
    expect(intake).not.toHaveBeenCalled();
  });

  it("a stale correction rereads the assignment and asks the learner to choose again", async () => {
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-205", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 5, createdAt: "2026-08-25T00:00:00Z" },
    });
    correctAssignment.mockResolvedValue({
      status: "error",
      error: { code: "stale_version", details: { currentVersion: 9 } },
    });
    listHomework.mockResolvedValue({
      status: "success",
      data: [{ id: "hw-205", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 5, version: 9, createdAt: "2026-08-25T00:00:00Z" }],
    });
    await render();
    await pickFile("hw-gallery-input", new File(["clear-photo"], "fractions.jpg", { type: "image/jpeg" }));
    await act(async () => {
      buttonByText("This isn't the right subject")!.click();
      await flush();
      buttonByText("Science")!.click();
      await flush();
    });
    expect(listHomework).toHaveBeenCalledWith("learner-1");
    expect(text()).toContain("This page changed while you were choosing");
    expect(text()).toContain("Math homework");
    expect(correctAssignment).toHaveBeenCalledWith("hw-205", {
      learnerId: "learner-1",
      expectedVersion: 0,
      subject: "science",
    }, expect.any(String));
    await act(async () => {
      buttonByText("Science")!.click();
      await flush();
    });
    expect(correctAssignment).toHaveBeenCalledWith("hw-205", {
      learnerId: "learner-1",
      expectedVersion: 9,
      subject: "science",
    }, expect.any(String));
  });

  it.each([
    ["failed", { status: "error" as const, error: { code: "offline" } }],
    ["missing", { status: "success" as const, data: [] }],
  ])("shows correction failure and keeps the current assignment when stale reread is %s", async (_label, reread) => {
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-205", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 5, createdAt: "2026-08-25T00:00:00Z" },
    });
    correctAssignment.mockResolvedValue({
      status: "error",
      error: { code: "stale_version", details: { currentVersion: 9 } },
    });
    await render();
    await pickFile("hw-gallery-input", new File(["clear-photo"], "fractions.jpg", { type: "image/jpeg" }));
    await act(async () => {
      buttonByText("This isn't the right subject")!.click();
      await flush();
    });
    listHomework.mockResolvedValueOnce(reread as HomeworkListResult);
    await act(async () => {
      buttonByText("Science")!.click();
      await flush();
    });

    expect(text()).toContain("Couldn't change the subject of this page");
    expect(text()).not.toContain("This page changed while you were choosing");
    expect(text()).toContain("Math homework");
    expect(text()).toContain("Problems I found on your page: 5");
  });

  it("guards a double upload-review confirm while intake confirmation is pending", async () => {
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-205", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 5, createdAt: "2026-08-25T00:00:00Z" },
    });
    correctAssignment.mockResolvedValue({
      status: "success",
      data: {
        assignmentId: "hw-205",
        version: 7,
        subject: "science",
        tutorSlug: "spark",
        intakeId: "corrected-intake-2",
        recognition: {},
        provenance: {},
      },
    });
    let resolveConfirm: ((value: unknown) => void) | undefined;
    confirmIntake.mockImplementation(() => new Promise((resolve) => { resolveConfirm = resolve; }));
    await render();
    await pickFile("hw-gallery-input", new File(["clear-photo"], "fractions.jpg", { type: "image/jpeg" }));
    await act(async () => {
      buttonByText("This isn't the right subject")!.click();
      await flush();
      buttonByText("Science")!.click();
      await flush();
    });
    const confirm = buttonByText("Looks right, let's start")!;
    await act(async () => {
      confirm.click();
      confirm.click();
      await flush();
    });
    expect(confirmIntake).toHaveBeenCalledTimes(1);
    expect(confirm.disabled).toBe(true);
    resolveConfirm?.({ status: "success", data: { intakeId: "corrected-intake-2", status: "confirmed" } });
    await act(async () => { await flush(); });
    expect(push).toHaveBeenCalledTimes(1);
  });

  it("an unsupported correction shows only the subjects returned by the server", async () => {
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-205", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 5, createdAt: "2026-08-25T00:00:00Z" },
    });
    correctAssignment.mockResolvedValue({
      status: "error",
      error: { code: "subject_not_supported_for_upload", details: { supportedSubjects: ["math"] } },
    });
    await render();
    await pickFile("hw-gallery-input", new File(["clear-photo"], "fractions.jpg", { type: "image/jpeg" }));
    await act(async () => {
      buttonByText("This isn't the right subject")!.click();
      await flush();
      buttonByText("Reading")!.click();
      await flush();
    });
    expect(buttonByText("Math")).toBeTruthy();
    expect(buttonByText("Science")).toBeUndefined();
    expect(buttonByText("Reading")).toBeUndefined();
    expect(text()).toContain("That subject can't be used for this uploaded page");
  });

  it("capture-screen subject chips continue to use the generic intake", async () => {
    intake.mockResolvedValue({
      status: "success",
      data: { intakeId: "in-1", tutorSlug: "nova", detectedSubject: "math", confidence: "keyword", objectiveGuess: { subject: "Math" }, banner: "Math" },
    });
    await render();
    await act(async () => {
      buttonByText("Math")!.click();
      await flush();
    });
    expect(intake).toHaveBeenCalledWith({ learnerId: "learner-1", subject: "math" });
    expect(correctAssignment).not.toHaveBeenCalled();
  });

  async function typeAndSend(question: string) {
    const input = host.querySelector("#hw-text") as HTMLTextAreaElement;
    expect(input).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(input, question);
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await flush();
    });
    await act(async () => {
      (host.querySelector('[data-testid="hw-typed-send"]') as HTMLButtonElement).click();
      await flush();
    });
    return input;
  }

  it("HW-06: typed homework becomes a Homework Helper assignment and opens its workspace, never the lesson-shell intake", async () => {
    const question = "A farmer has 7 apples and gives away 3.\nHow many are left?";
    uploadHomework.mockResolvedValue({
      status: "success",
      data: {
        id: "hw-typed",
        subject: "math",
        status: "READY",
        detectedSubject: "MATH",
        problemCount: 1,
        adaptedCount: 1,
        createdAt: "2026-11-29T00:00:00Z",
        confirmation: recognitionWithConfirmation([
          confirmationItem({ status: "confirmed", reason: null, needsConfirmation: false, coachingBlocked: false, questionId: "typed-q-1", questionRevision: 1 }),
        ], 1).confirmation,
      },
    });
    await render();
    await typeAndSend(question);
    expect(uploadHomework).toHaveBeenCalledTimes(1);
    const [learnerId, payload, opts] = uploadHomework.mock.calls[0] as [string, Record<string, unknown>, { idempotencyKey?: string }];
    expect(learnerId).toBe("learner-1");
    expect(payload).toEqual({ textInput: question, confirmationContract: "homework-confirmation/1" });
    expect(opts.idempotencyKey).toMatch(/^hw-typed-/);
    expect(intake).not.toHaveBeenCalled();
    expect(push).toHaveBeenCalledWith(
      `/learner/homework/hw-typed?confirmedItems=${encodeURIComponent(JSON.stringify([{ itemNumber: "1", questionIndex: 0, questionId: "typed-q-1", questionRevision: 1 }]))}`,
    );
  });

  it("sends a 732-character typed question whole, including its trailing condition", async () => {
    const trailingCondition = "Only count apples that are red.";
    const question = `${"A farmer counts apples in a basket. ".repeat(30).slice(0, 732 - trailingCondition.length)}${trailingCondition}`;
    expect(question).toHaveLength(732);
    uploadHomework.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "x", ref: "AIVO-SVC-503" } });
    await render();
    await typeAndSend(question);
    const [, payload] = uploadHomework.mock.calls[0] as [string, { textInput?: string }];
    expect(payload.textInput).toBe(question);
    expect(payload.textInput?.endsWith(trailingCondition)).toBe(true);
  });

  it("a typed send that fails keeps the words in the box and retries with the same request", async () => {
    const question = "What is 3/4 minus 1/8?";
    uploadHomework
      .mockResolvedValueOnce({ status: "error", error: { code: "SVC_503", message: "Homework upload failed", ref: "AIVO-SVC-503" } })
      .mockResolvedValueOnce({
        status: "success",
        data: { id: "hw-typed-2", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 1, adaptedCount: 0, adaptation: { state: "unadapted", reason: "adapter_unavailable" }, createdAt: "2026-11-29T00:00:00Z" },
      });
    await render();
    const input = await typeAndSend(question);
    const error = host.querySelector('[data-testid="hw-typed-error"]');
    expect(error?.getAttribute("data-reason")).toBe("send");
    expect(error?.textContent).toContain("That didn't send. Your words are still here, so you can try again.");
    expect(text()).not.toContain("SVC_503");
    expect(input.value).toBe(question);
    expect(push).not.toHaveBeenCalled();
    await act(async () => {
      (host.querySelector('[data-testid="hw-typed-retry"]') as HTMLButtonElement).click();
      await flush();
    });
    expect(uploadHomework).toHaveBeenCalledTimes(2);
    const keys = uploadHomework.mock.calls.map((c) => (c[2] as { idempotencyKey?: string }).idempotencyKey);
    expect(keys[1]).toBe(keys[0]);
    // An unadapted assignment still opens: tutor-svc serves the recognized rows.
    expect(push).toHaveBeenCalledWith("/learner/homework/hw-typed-2");
  });

  it("typed text with no question in it says so and keeps the words", async () => {
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-empty", subject: "other", status: "FAILED", detectedSubject: "OTHER", problemCount: 0, adaptedCount: 0, createdAt: "2026-11-29T00:00:00Z" },
    });
    await render();
    const input = await typeAndSend("hello there");
    expect(host.querySelector('[data-testid="hw-typed-error"]')?.getAttribute("data-reason")).toBe("no_question");
    expect(host.querySelector('[data-testid="hw-typed-retry"]')).toBeNull();
    expect(input.value).toBe("hello there");
    expect(push).not.toHaveBeenCalled();
  });

  it("a subject-chip intake (no typed task) shows no question echo and no fix action", async () => {
    intake.mockResolvedValue({
      status: "success",
      data: { intakeId: "in-2", tutorSlug: "nova", detectedSubject: "Math", confidence: "chip", taskText: null, banner: "Math" },
    });
    await render();
    await act(async () => {
      buttonByText("Math")?.click();
      await flush();
    });
    expect(host.querySelector('[data-testid="homework-intake-task-text"]')).toBeNull();
    expect(host.querySelector('[data-testid="homework-intake-fix-question"]')).toBeNull();
  });

  it("HWI-04: renders all 16 canonical domain chips and maps non-core domains to their canonical tutors", async () => {
    intake.mockResolvedValue({
      status: "success",
      data: {
        intakeId: "in-cs",
        tutorSlug: "pixel",
        detectedSubject: "Computer Science",
        confidence: "chip",
        objectiveGuess: { subject: "Computer Science" },
        banner: "Coding · Pixel",
      },
    });
    confirmIntake.mockResolvedValue({ status: "success", data: { intakeId: "in-cs", status: "confirmed" } });
    await render();

    // Verify all 16 canonical domain chips are reachable from the capture screen
    for (const label of [
      "Math",
      "Reading",
      "Writing & Grammar",
      "Science",
      "History & Civics",
      "Geography & Cultures",
      "Coding & CS",
      "Engineering & STEM",
      "Art & Design",
      "Music",
      "Speech & Communication",
      "World Languages",
      "Feelings & SEL",
      "PE & Health",
      "Life Skills",
      "Study & Planning (EF)",
    ]) {
      expect(buttonByText(label)).toBeTruthy();
    }

    await act(async () => {
      buttonByText("Coding & CS")!.click();
      await flush();
    });
    expect(intake).toHaveBeenCalledWith({ learnerId: "learner-1", subject: "coding" });

    await act(async () => {
      buttonByText("Looks right")!.click();
      await flush();
    });
    expect(confirmIntake).toHaveBeenCalledWith("in-cs");
    expect(push).toHaveBeenCalledWith("/learner/stage/pixel?mode=homework&intakeId=in-cs");
  });

  it("HWI-02: blocks bare ?mode=homework launch and shows honest error when intake confirmation fails", async () => {
    intake.mockResolvedValue({
      status: "success",
      data: {
        intakeId: "in-fail",
        tutorSlug: "nova",
        detectedSubject: "Math",
        confidence: "chip",
        taskText: null,
        banner: "Math",
      },
    });
    confirmIntake.mockResolvedValue({
      status: "error",
      error: { code: "SERVICE_UNREACHABLE", message: "confirm failed" },
    });

    await render();
    await act(async () => {
      buttonByText("Math")!.click();
      await flush();
    });

    await act(async () => {
      buttonByText("Looks right")!.click();
      await flush();
    });

    // Must NEVER navigate to bare /learner/stage/nova?mode=homework without a confirmed intakeId!
    expect(push).not.toHaveBeenCalled();
    expect(text()).toContain("confirm failed");
  });

  it("HWI-03 & HWI-05: renders unmetered OCR recognition preview, saves inline question wording corrections, and disables Start while correcting", async () => {
    getHomeworkRecognition.mockResolvedValueOnce({
      status: "success",
      data: {
        assignmentId: "hw-205",
        version: 2,
        subject: "math",
        recognition: {
          questions: [
            {
              index: 0,
              number: 1,
              questionId: "q-1",
              promptText: "Solve 3x + S = 20",
              choices: ["x = 5", "x = 3"],
            },
          ],
        },
      },
    } as never);

    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-205", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 1, createdAt: "2026-08-25T00:00:00Z" },
    });

    let resolveCorrection!: (val: unknown) => void;
    correctAssignment.mockImplementationOnce(() => new Promise((resolve) => { resolveCorrection = resolve; }));

    await render();
    await pickFile("hw-gallery-input", new File(["clear-photo"], "algebra.jpg", { type: "image/jpeg" }));

    expect(getHomeworkRecognition).toHaveBeenCalledWith("hw-205");
    expect(host.querySelector('[data-testid="homework-recognition-preview"]')?.textContent).toContain("Solve 3x + S = 20");

    // Edit OCR typo "S" -> "5" using explicit form textarea
    await act(async () => {
      (host.querySelector('[data-testid="homework-edit-question-0"]') as HTMLButtonElement).click();
      await flush();
    });
    const editArea = host.querySelector("#hw-ocr-edit-0") as HTMLTextAreaElement;
    expect(editArea).toBeTruthy();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(editArea, "Solve 3x + 5 = 20");
      editArea.dispatchEvent(new Event("input", { bubbles: true }));
      await flush();
      (host.querySelector('[data-testid="homework-save-question-0"]') as HTMLButtonElement).click();
      await flush();
    });

    // HWI-05: Start button is disabled while correction is in-flight
    const startBtn = buttonByText("Looks right, let's start")!;
    expect(startBtn.disabled).toBe(true);

    await act(async () => {
      resolveCorrection({
        status: "success",
        data: {
          assignmentId: "hw-205",
          version: 3,
          subject: "math",
          tutorSlug: "nova",
          intakeId: "intake-ocr-fixed",
          recognition: {
            questions: [
              {
                index: 0,
                number: 1,
                questionId: "q-1",
                promptText: "Solve 3x + 5 = 20",
                choices: ["x = 5", "x = 3"],
                editedByLearner: true,
              },
            ],
          },
          provenance: {},
        },
      });
      await flush();
    });

    expect(correctAssignment).toHaveBeenCalledWith(
      "hw-205",
      {
        learnerId: "learner-1",
        expectedVersion: 2,
        questionEdits: [{
          questionIndex: 0,
          text: "Solve 3x + 5 = 20",
          choices: ["x = 5", "x = 3"],
          visualSupports: [],
        }],
      },
      expect.any(String),
    );
    expect(startBtn.disabled).toBe(false);
    expect(host.querySelector('[data-testid="homework-recognition-preview"]')?.textContent).toContain("Solve 3x + 5 = 20");
  });

  it("HWI-06: ContinueAssignments surfaces an honest error state and retries listHomework on demand", async () => {
    listHomework.mockResolvedValueOnce({ status: "error", error: { code: "offline" } });
    await render();

    const errCard = host.querySelector('[data-testid="homework-continue-error"]');
    expect(errCard).toBeTruthy();
    expect(errCard?.textContent).toContain("Couldn't load your saved homework right now.");

    listHomework.mockResolvedValueOnce({
      status: "success",
      data: [{ id: "hw-saved-1", subject: "science", status: "IN_PROGRESS", problemCount: 3, createdAt: "2026-08-25T00:00:00Z" }],
    });
    await act(async () => {
      buttonByText("Try again")!.click();
      await flush();
    });
    expect(host.querySelector('[data-testid="homework-continue-error"]')).toBeNull();
    expect(text()).toContain("Continue where you left off");
    expect(text()).toContain("science · 3 problems");
  });
});

/**
 * LJ-D4 / E2E-02 (CC-1): photo capture is offered only when tutor-svc
 * capabilities say photos can be read now. Otherwise typed entry leads,
 * PDFs with a text layer stay, and one short line says why.
 */
describe("HomeworkIntakeClient — photo reading capability (LJ-D4)", () => {
  const photosUnavailable = {
    status: "success",
    data: { ocr: "unavailable", ocrReason: "model_not_served", typedEntry: true, helperChat: null, pdf: { textLayer: true, scanned: false, maxPages: 10 } },
  };
  const grid = () => host.querySelector('[aria-label="Ways to add your homework"]')!;
  const gridLabels = () => Array.from(grid().querySelectorAll("button")).map((b) => b.textContent ?? "");

  it("reads capabilities for this learner", async () => {
    await render();
    expect(getHomeworkCapabilities).toHaveBeenCalledWith("learner-1");
    expect(host.querySelector('[data-testid="hw-photo-unavailable"]')).toBeNull();
    expect(gridLabels()[0]).toContain("Take a photo");
  });

  it("photo reading unavailable: no camera or gallery, typed entry first, PDF kept, one truthful line", async () => {
    getHomeworkCapabilities.mockResolvedValue(photosUnavailable);
    await render();
    expect(text()).not.toContain("Take a photo");
    expect(text()).not.toContain("From my gallery");
    expect(host.querySelector('[data-testid="hw-camera-input"]')).toBeNull();
    expect(host.querySelector('[data-testid="hw-gallery-input"]')).toBeNull();
    expect(host.querySelector('input[capture]')).toBeNull();
    expect(gridLabels()[0]).toContain("Type it in");
    expect(gridLabels().some((l) => l.includes("Upload a PDF"))).toBe(true);
    expect(host.querySelector('[data-testid="hw-pdf-input"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="hw-photo-unavailable"]')?.textContent).toBe(
      "Photo reading is off right now. Type your homework, or upload a PDF that has text.",
    );
    expect(text()).not.toMatch(/model_not_served|OCR|ocr/);
    // The typed path really works.
    expect(host.querySelector("#hw-text")).toBeTruthy();
  });

  it("a PDF with text still uploads while photo reading is unavailable", async () => {
    getHomeworkCapabilities.mockResolvedValue(photosUnavailable);
    uploadHomework.mockResolvedValue({
      status: "success",
      data: { id: "hw-pdf", subject: "math", status: "READY", detectedSubject: "MATH", problemCount: 2, adaptedCount: 2, createdAt: "2026-11-29T00:00:00Z" },
    });
    await render();
    await pickFile("hw-pdf-input", new File(["%PDF-1.4 text"], "worksheet.pdf", { type: "application/pdf" }));
    expect(uploadHomework).toHaveBeenCalledTimes(1);
    expect((uploadHomework.mock.calls[0] as [string, { mimeType?: string }])[1].mimeType).toBe("application/pdf");
  });

  it("while capabilities load, no photo capture is offered and nothing claims it is off", async () => {
    getHomeworkCapabilities.mockImplementation(() => new Promise(() => {}));
    await render();
    expect(text()).not.toContain("Take a photo");
    expect(host.querySelector('[data-testid="hw-camera-input"]')).toBeNull();
    expect(host.querySelector('[data-testid="hw-photo-unavailable"]')).toBeNull();
    expect(gridLabels()[0]).toContain("Type it in");
  });

  it("a failed capabilities read offers no photo capture and leads with typing", async () => {
    getHomeworkCapabilities.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "x", ref: "AIVO-SVC-503" } });
    await render();
    expect(text()).not.toContain("Take a photo");
    expect(host.querySelector('[data-testid="hw-gallery-input"]')).toBeNull();
    expect(host.querySelector('[data-testid="hw-photo-unavailable"]')).not.toBeNull();
    expect(text()).not.toContain("SVC_503");
  });

  it("a profile with no typed path keeps PDF and the subject chips, with its own line", async () => {
    getHomeworkCapabilities.mockResolvedValue(photosUnavailable);
    presOverride = {
      profile: "non_verbal",
      shortTitle: true,
      showOptionSubtitles: false,
      maxOptions: 3,
      showTypedPath: false,
      vars: { radius: 20, h2: 20, ctaHeight: 60, ctaFont: 15.5 },
    };
    await render();
    expect(gridLabels()).toEqual(["Upload a PDF"]);
    expect(host.querySelector('[data-testid="hw-photo-unavailable"]')?.textContent).toBe(
      "Photo reading is off right now. Upload a PDF that has text, or pick the subject.",
    );
  });
});

describe("HomeworkSessionClient — helper chat availability (E2E-02)", () => {
  it("hands the learner's capabilities helperChat to the workspace", async () => {
    startHomeworkSession.mockResolvedValue({
      status: "success",
      data: { sessionId: "sess-1", assignmentId: "hw-205", subject: "math", adaptedProblems: [{ problem_number: 1, adapted: "Add 2 and 3." }] },
    });
    getHomeworkCapabilities.mockResolvedValue({
      status: "success",
      data: {
        ocr: "unavailable",
        ocrReason: "model_not_served",
        typedEntry: true,
        helperChat: { state: "unavailable", reason: "hosted_window_closed", nextStep: "keep_working", servedBy: null },
        pdf: { textLayer: true, scanned: false, maxPages: 10 },
      },
    });
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(<HomeworkSessionClient learnerId="learner-1" assignmentId="hw-205" speechCaptureEnabled={false} />);
      await flush();
    });
    expect(getHomeworkCapabilities).toHaveBeenCalledWith("learner-1");
    const props = homeworkWorkspaceRender.mock.calls.at(-1)?.[0] as { helperChat?: unknown };
    expect(props.helperChat).toEqual({ state: "unavailable", reason: "hosted_window_closed", nextStep: "keep_working", servedBy: null });
  });

  it("a failed capabilities read claims nothing about chat", async () => {
    startHomeworkSession.mockResolvedValue({
      status: "success",
      data: { sessionId: "sess-1", assignmentId: "hw-205", subject: "math", adaptedProblems: [{ problem_number: 1, adapted: "Add 2 and 3." }] },
    });
    getHomeworkCapabilities.mockResolvedValue({ status: "error", error: { code: "SVC_503", message: "x", ref: "AIVO-SVC-503" } });
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(<HomeworkSessionClient learnerId="learner-1" assignmentId="hw-205" speechCaptureEnabled={false} />);
      await flush();
    });
    const props = homeworkWorkspaceRender.mock.calls.at(-1)?.[0] as { helperChat?: unknown };
    expect(props.helperChat).toBeNull();
  });
});
