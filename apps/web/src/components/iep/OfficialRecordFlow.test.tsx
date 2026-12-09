// @vitest-environment jsdom
import * as React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { IepIngestionFlow } from "./IepIngestionFlow";
import { OfficialRecordPanel } from "../prelearner/OfficialRecordPanel";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("next-intl", () => ({
  useTranslations: (ns: string) => (key: string) => ns + "." + key,
  useLocale: () => "en",
}));
vi.mock("@/lib/errors/useErrorText", () => ({ useErrorText: () => (_: unknown, fallback: string) => fallback }));
vi.mock("../prelearner/UI", () => ({
  Button: (props: React.ComponentProps<"button">) => <button {...props} />,
  Card: ({ children }: { children: React.ReactNode }) => <section>{children}</section>,
}));

const item = { id: "i", text: "Allow extra time", kind: "accommodation", decision: "pending", confidence: "high" };
const review = { id: "review", learnerId: "child", fileName: "support.pdf", status: "review",
  sourceText: "504 plan", items: [item], counts: { pending: 1, accepted: 0, rejected: 0 }, reviewToken: "a".repeat(64) };
const approved = { ...review, reviewToken: "b".repeat(64), items: [{ ...item, decision: "accepted" }],
  counts: { pending: 0, accepted: 1, rejected: 0 } };
const receipt = { learnerId: "child", acceptedItems: approved.items,
  officialEvidence: { inserted: 1, replayed: 0, rejected: 0, superseded: 0, bundleSnapshotId: "snapshot" } };
const record = "onboarding.officialRecord.title";
const choose = () => fireEvent.change(screen.getByLabelText("iep.ingestion.upload.choose"), {
  target: { files: [new File(["Test"], review.fileName, { type: "application/pdf" })] },
});
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("submits only the displayed review version and requires an explicit retry after a correction", async () => {
  const latest = { ...approved, reviewToken: "c".repeat(64), items: [{ ...item, decision: "amended", text: "Quiet room" }] };
  const request = vi.fn()
    .mockResolvedValueOnce(response({ document: { scanStatus: "clean" }, ingestion: review }))
    .mockResolvedValueOnce(response(approved))
    .mockResolvedValueOnce(response({ code: "review_changed" }, 409))
    .mockResolvedValueOnce(response(latest))
    .mockResolvedValueOnce(response({ ...receipt, acceptedItems: latest.items }));
  vi.stubGlobal("fetch", request);
  render(<OfficialRecordPanel learnerId="child" name="Test" homeHref="/" />);
  fireEvent.click(screen.getByText(record));
  choose();
  const accept = await screen.findByText("iep.ingestion.item.accept");
  expect(request.mock.calls[0]![1].body.get("learnerId")).toBe("child");
  expect(request.mock.calls[0]![1].body.has("purpose")).toBe(false);
  expect((screen.getByText(record) as HTMLButtonElement).disabled).toBe(true);
  fireEvent.click(accept);
  await screen.findByText("iep.ingestion.badge.accepted");
  fireEvent.click(screen.getByText(record));
  await screen.findByText("Quiet room");
  expect(request).toHaveBeenCalledTimes(4);
  expect(request.mock.calls[2]![0]).toContain("/api/bff/assessment/api/iep/ingestions/review/finalize");
  expect(JSON.parse(request.mock.calls[2]![1].body)).toEqual({ expectedReview: approved.reviewToken });
  expect(toast).toHaveBeenCalledWith("d1Routes.submission.refreshRequired", { tone: "error" });
  fireEvent.click(screen.getByText(record));
  await screen.findByText("onboarding.officialRecord.receiptEvidence");
  expect(JSON.parse(request.mock.calls[4]![1].body)).toEqual({ expectedReview: latest.reviewToken });
  expect(request).toHaveBeenCalledTimes(5);
});

it.each([
  { ...receipt, learnerId: "different" },
  { ...receipt, acceptedItems: [] },
  { ...receipt, officialEvidence: { ...receipt.officialEvidence, inserted: 0 } },
])("refuses receipts that do not match the learner or accepted claims", async (invalid) => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response({ document: { scanStatus: "clean" }, ingestion: approved })).mockResolvedValueOnce(response(invalid)));
  const done = vi.fn();
  render(<IepIngestionFlow learnerId="child" backHref="/" variant="embedded" finalizeVia="officialRecord" onFinalized={done} />);
  choose();
  fireEvent.click(await screen.findByText(record));
  await waitFor(() => expect(toast).toHaveBeenCalled());
  expect(done).not.toHaveBeenCalled();
});

it("does not expose extracted claims from a pending scan, even if an ingestion was returned", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response({
    document: { scanStatus: "pending_scan" }, ingestion: review,
  })));
  render(<OfficialRecordPanel learnerId="child" name="Test" homeHref="/" />);
  fireEvent.click(screen.getByText(record));
  choose();
  await screen.findByRole("alert");
  expect(screen.queryByText(item.text)).toBeNull();
  expect(screen.queryByText("onboarding.officialRecord.receiptEvidence")).toBeNull();
});
