import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { DomainTaskPanel } from "@mobile/components/lessonShellDomain";
import type { ClientStep } from "@aivo/lesson-shell";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";
import { View } from "react-native";
import { SurfaceReceiptReview } from "@mobile/components/SurfaceReceiptReview";
import { useSurfaceSubmission } from "@/lib/tutor-stage/useSurfaceSubmission";
import { domainResponseArtifact, scoringTarget, surfaceScopeKey } from "@/lib/tutor-stage/surfaceScoring";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
const mockMetadata = new Map<string, string>();
jest.mock("@mobile/lib/secureStorage", () => ({ secureKeyValueStore: {
  getItem: jest.fn(async (key: string) => mockMetadata.get(key) ?? null),
  setItem: jest.fn(async (key: string, value: string) => { mockMetadata.set(key, value); }),
  removeItem: jest.fn(async (key: string) => { mockMetadata.delete(key); }),
} }));
const servedSurfaceId = "b886a0a0-0000-4000-8000-000000000001";
const scope = { actorId: "actor", actorRole: "parent", tenantId: "tenant", learnerId: "learner", sessionId: "session", stepId: "step", planVersion: 1, contentVersion: "pack@1:digest" };
const step = { id: "step", stage: "practice", kind: "speak", prompt: "Respond", servedSurfaceId, surfaceId: "surface", domainTask: { schema: "LING-S@v1", payload: { prompt: "Say or type", rubricNote: "server rubric required" } } } as ClientStep;
const receipt = { servedSurfaceId, operationId: "op-1", surfaceId: "surface", learnerId: "learner", sessionId: "session", tutorKey: "lingua", receiptId: "r1", correct: null, score: 0, feedback: "Confirm reading", misconceptions: [], mode: "process", verdict: "needs_confirmation" };
const onRespond = jest.fn();
const fetchMock = jest.fn();
const originalFetch = global.fetch;
const reply = (raw: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => raw });
beforeEach(() => { jest.clearAllMocks(); mockMetadata.clear(); global.fetch = fetchMock; });
afterEach(() => { global.fetch = originalFetch; });

test("live native domain panel uses canonical scoring, retains work and offers receipt-bound correction without double-writing answer", async () => {
  fetchMock.mockImplementationOnce((_url, init) => Promise.resolve(reply({ ...receipt, operationId: JSON.parse(init.body).operationId }))).mockResolvedValueOnce(reply({ error: "not implemented" }, 501));
  render(<ServedHarness step={step} surfaceScope={scope} onRespond={onRespond} t={(key) => key} />);
  await waitFor(() => expect(screen.getByText("idle")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "captured raw work");
  await act(async () => { fireEvent.press(screen.getByText("lingua.check")); });
  await waitFor(() => expect(screen.getByText("needs_confirmation")).toBeTruthy());
  expect(screen.getByText("captured raw work")).toBeTruthy();
  expect(screen.getByTestId("lingua-answer").props.editable).not.toBe(false);
  expect(onRespond).not.toHaveBeenCalled();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(fetchMock.mock.calls[0][0]).toContain("/api/bff/tutor/api/tutor/surface-submit");
  const body = JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(body.response).toEqual({ surfaceId: "surface", answer: "captured raw work" });
  expect(body.surface.scoring).toEqual({ mode: "process" });
  expect(body.correct).toBeUndefined(); expect(body.rubricScores).toBeUndefined();
  fireEvent.changeText(screen.getByLabelText("interpretation"), "corrected reading");
  await act(async () => { fireEvent.press(screen.getByText("confirm")); });
  await waitFor(() => expect(screen.getByText("unavailable")).toBeTruthy());
  expect(screen.getByText("captured raw work")).toBeTruthy();
  expect(screen.getByText("recover")).toBeTruthy();
  const confirmation = JSON.parse(fetchMock.mock.calls[1][1].body);
  expect(confirmation.originalReceiptId).toBeUndefined(); expect(confirmation.contractVersion).toBeUndefined();
  expect(confirmation.interpretation).toEqual({ text: "corrected reading" });
  expect(confirmation.servedSurfaceId).toBeUndefined();
});
test.each([undefined, "learner", "service"])("native %s cannot self-confirm or see the adult amendment input", async (actorRole) => {
  fetchMock.mockImplementationOnce((_url, init) => Promise.resolve(reply({ ...receipt, operationId: JSON.parse(init.body).operationId })));
  render(<ServedHarness step={step} surfaceScope={{ ...scope, actorRole }} onRespond={onRespond} t={(key) => key} />);
  await waitFor(() => expect(screen.getByText("idle")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "original learner work");
  await act(async () => { fireEvent.press(screen.getByText("lingua.check")); });
  expect(screen.getByText("adult_required")).toBeTruthy(); expect(screen.queryByLabelText("interpretation")).toBeNull(); expect(screen.queryByText("confirm")).toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(1); expect(onRespond).not.toHaveBeenCalled();
});
test("native adult amendment resolves as participation and never advances the lesson", async () => {
  fetchMock.mockImplementationOnce((_url, init) => Promise.resolve(reply({ ...receipt, operationId: JSON.parse(init.body).operationId })))
    .mockImplementationOnce((_url, init) => Promise.resolve(reply({ ...receipt, originalReceiptId: "r1", receiptId: "adult-confirmation", operationId: JSON.parse(init.body).operationId, verdict: "confirmed", correct: true, supportEvidence: { state: "independent", ledgerVersion: 1 } })));
  render(<ServedHarness step={step} surfaceScope={scope} onRespond={onRespond} t={(key) => key} />);
  await waitFor(() => expect(screen.getByText("idle")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "immutable original");
  await act(async () => { fireEvent.press(screen.getByText("lingua.check")); });
  fireEvent.changeText(screen.getByLabelText("interpretation"), "adult interpretation");
  await act(async () => { fireEvent.press(screen.getByText("confirm")); });
  expect(screen.getByText("participation")).toBeTruthy(); expect(screen.getByText("immutable original")).toBeTruthy();
  expect(screen.queryByText("independent")).toBeNull(); expect(onRespond).not.toHaveBeenCalled();
});
test.each(["rubric", "hybrid"])("native adult %s requires authorized criteria instead of a zero-score text amendment", async (mode) => {
  fetchMock.mockImplementationOnce((_url, init) => Promise.resolve(reply({ ...receipt, mode, operationId: JSON.parse(init.body).operationId })));
  render(<ServedHarness step={step} surfaceScope={scope} onRespond={onRespond} t={(key) => key} />);
  await waitFor(() => expect(screen.getByText("idle")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "original");
  await act(async () => { fireEvent.press(screen.getByText("lingua.check")); });
  expect(screen.getByText("rubric_review_required")).toBeTruthy(); expect(screen.queryByLabelText("interpretation")).toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(1); expect(onRespond).not.toHaveBeenCalled();
});

test("server refusal of cross-learner pin never scores or awards and retains work", async () => {
  fetchMock.mockResolvedValueOnce(reply({ error: "forbidden" }, 403));
  render(<ServedHarness step={step} surfaceScope={{ ...scope, learnerId: "other" }} onRespond={onRespond} t={(key) => key} />);
  await waitFor(() => expect(screen.getByText("idle")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "retained locally");
  await act(async () => { fireEvent.press(screen.getByText("lingua.check")); });
  expect(screen.getByText("unauthorized")).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(1); expect(onRespond).not.toHaveBeenCalled();
  expect(screen.getByTestId("lingua-answer").props.value).toBe("retained locally");
});

test("late results from an old native step revision cannot appear on a new one", async () => {
  let finish!: (value: unknown) => void;
  fetchMock.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const view = render(<ServedHarness step={step} surfaceScope={scope} onRespond={onRespond} t={(key) => key} />);
  await waitFor(() => expect(screen.getByText("idle")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "old private work");
  await act(async () => { fireEvent.press(screen.getByText("lingua.check")); });
  const revised = { ...step, servedSurfaceId: "b886a0a0-0000-4000-8000-000000000002" };
  view.rerender(<ServedHarness step={revised} surfaceScope={{ ...scope, planVersion: 2 }} onRespond={onRespond} t={(key) => key} />);
  await act(async () => { finish(reply(receipt)); });
  expect(screen.queryByText("needs_confirmation")).toBeNull();
  expect(screen.queryByText("old private work")).toBeNull();
});

test("simulated native restart recovers the exact durable request without storing or resending raw work", async () => {
  fetchMock.mockRejectedValueOnce(new Error("lost response"));
  const view = render(<ServedHarness step={step} surfaceScope={scope} onRespond={onRespond} t={(key) => key} />);
  await waitFor(() => expect(screen.getByText("idle")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "private original artifact");
  await act(async () => { fireEvent.press(screen.getByText("lingua.check")); });
  await waitFor(() => expect(screen.getByText("unknown")).toBeTruthy());
  const body = JSON.parse(fetchMock.mock.calls[0][1].body);
  const marker = [...mockMetadata.values()][0];
  expect(marker).toContain(body.operationId); expect(marker).toContain(servedSurfaceId);
  expect(marker).not.toMatch(/private original|Authorization|response|body|feedback/);
  view.unmount();
  render(<ServedHarness step={step} surfaceScope={scope} onRespond={onRespond} t={(key) => key} />);
  await waitFor(() => expect(screen.getByText("unknown")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "do not create a new attempt");
  await act(async () => { fireEvent.press(screen.getByText("lingua.check")); });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  fetchMock.mockResolvedValueOnce(reply({ contractVersion: "surface-operation.v1", operationId: body.operationId, status: "confirmed", receipt: { ...receipt, operationId: body.operationId } }));
  await act(async () => { fireEvent.press(screen.getByText("recover")); });
  await waitFor(() => expect(screen.getByText("needs_confirmation")).toBeTruthy());
  expect(fetchMock.mock.calls[1][1].method).toBe("GET"); expect(onRespond).not.toHaveBeenCalled();
});

test.each(["read_failure", "corrupt", "write_failure"])("native %s blocks POST instead of bypassing durable metadata", async (failure) => {
  if (failure === "read_failure") jest.mocked(secureKeyValueStore.getItem).mockRejectedValueOnce(new Error("secure store unavailable"));
  if (failure === "write_failure") jest.mocked(secureKeyValueStore.setItem).mockRejectedValueOnce(new Error("secure store full"));
  if (failure === "corrupt") mockMetadata.set(`aivo:surface-operation:${surfaceScopeKey({ ...scope, surfaceId: "surface", servedSurfaceId, scoringMode: "process" })}`, "not-json");
  render(<ServedHarness step={step} surfaceScope={scope} onRespond={onRespond} t={(key) => key} />);
  await waitFor(() => expect(screen.getByText(failure === "write_failure" ? "idle" : "unknown")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "work stays editable");
  await act(async () => { fireEvent.press(screen.getByText("lingua.check")); });
  expect(fetchMock).not.toHaveBeenCalled(); expect(onRespond).not.toHaveBeenCalled();
  expect(screen.getByTestId("lingua-answer").props.value).toBe("work stays editable");
  expect(screen.getByText("unknown")).toBeTruthy();
});

function ServedHarness(props: React.ComponentProps<typeof DomainTaskPanel>) {
  const review = useSurfaceSubmission(scoringTarget(props.step.servedSurfaceId, props.step.surfaceId), props.surfaceScope, undefined, secureKeyValueStore);
  return <View>
    <DomainTaskPanel {...props} step={{ ...props.step, servedSurfaceId: undefined }} onRespond={async (value) => { await review.submit(domainResponseArtifact(value)); return null; }} />
    <SurfaceReceiptReview review={review} lessonApplyUnavailable />
  </View>;
}

test("the lesson-shell panel ignores a served pin: one canonical answer, no receipt POST", async () => {
  const onRespond = jest.fn(async () => undefined);
  render(<DomainTaskPanel step={step} surfaceScope={scope} onRespond={onRespond} t={(key) => key} />);
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "captured raw work");
  await act(async () => { fireEvent.press(screen.getByText("lingua.check")); });
  expect(onRespond).toHaveBeenCalledTimes(1);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("native surface handles confirmed correct:null participation receipt with receiptId:null on submit and confirmation", async () => {
  fetchMock
    .mockImplementationOnce((_url, init) =>
      Promise.resolve(
        reply({
          ...receipt,
          operationId: JSON.parse(init.body).operationId,
          verdict: "confirmed",
          correct: null,
          receiptId: null,
          outcome: "participation",
          participation: "engaged",
          feedback: "Engagement recorded",
        }),
      ),
    );
  render(<ServedHarness step={step} surfaceScope={scope} onRespond={onRespond} t={(key) => key} />);
  await waitFor(() => expect(screen.getByText("idle")).toBeTruthy());
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "engaged work");
  await act(async () => { fireEvent.press(screen.getByText("lingua.check")); });
  await waitFor(() => expect(screen.getByText("participation")).toBeTruthy());
  expect(screen.getByText("Engagement recorded")).toBeTruthy();
  expect(screen.queryByText("unknown")).toBeNull();
});
