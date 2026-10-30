import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { DomainTaskPanel } from "@mobile/components/lessonShellDomain";
import type { ClientStep } from "@aivo/lesson-shell";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
const servedSurfaceId = "b886a0a0-0000-4000-8000-000000000001";
const scope = { learnerId: "learner", sessionId: "session", stepId: "step", planVersion: 1, contentVersion: "pack@1:digest" };
const step = { id: "step", stage: "practice", kind: "speak", prompt: "Respond", servedSurfaceId, surfaceId: "surface", domainTask: { schema: "LING-S@v1", payload: { prompt: "Say or type", rubricNote: "server rubric required" } } } as ClientStep;
const receipt = { surfaceId: "surface", learnerId: "learner", sessionId: "session", tutorKey: "lingua", receiptId: "r1", correct: null, score: 0, feedback: "Confirm reading", misconceptions: [], mode: "process", verdict: "needs_confirmation" };
const onRespond = jest.fn();
const fetchMock = jest.fn();
const originalFetch = global.fetch;
const reply = (raw: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => raw });
beforeEach(() => { jest.clearAllMocks(); global.fetch = fetchMock; });
afterEach(() => { global.fetch = originalFetch; });

test("live native domain panel uses canonical scoring, retains work and offers receipt-bound correction without double-writing answer", async () => {
  fetchMock.mockResolvedValueOnce(reply(receipt)).mockResolvedValueOnce(reply({ error: "not implemented" }, 501));
  render(<DomainTaskPanel step={step} surfaceScope={scope} onRespond={onRespond} t={(key) => key} />);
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
  expect(confirmation.originalReceiptId).toBe("r1");
  expect(confirmation.interpretation).toEqual({ text: "corrected reading" });
  expect(confirmation.servedSurfaceId).toEqual(servedSurfaceId);
});

test("server refusal of cross-learner pin never scores or awards and retains work", async () => {
  fetchMock.mockResolvedValueOnce(reply({ error: "forbidden" }, 403));
  render(<DomainTaskPanel step={step} surfaceScope={{ ...scope, learnerId: "other" }} onRespond={onRespond} t={(key) => key} />);
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "retained locally");
  await act(async () => { fireEvent.press(screen.getByText("lingua.check")); });
  expect(screen.getByText("unauthorized")).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(1); expect(onRespond).not.toHaveBeenCalled();
  expect(screen.getByTestId("lingua-answer").props.value).toBe("retained locally");
});

test("late results from an old native step revision cannot appear on a new one", async () => {
  let finish!: (value: unknown) => void;
  fetchMock.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
  const view = render(<DomainTaskPanel step={step} surfaceScope={scope} onRespond={onRespond} t={(key) => key} />);
  fireEvent.changeText(screen.getByTestId("lingua-answer"), "old private work");
  act(() => { fireEvent.press(screen.getByText("lingua.check")); });
  const revised = { ...step, servedSurfaceId: "b886a0a0-0000-4000-8000-000000000002" };
  view.rerender(<DomainTaskPanel step={revised} surfaceScope={{ ...scope, planVersion: 2 }} onRespond={onRespond} t={(key) => key} />);
  await act(async () => { finish(reply(receipt)); });
  expect(screen.queryByText("needs_confirmation")).toBeNull();
  expect(screen.queryByText("old private work")).toBeNull();
});
