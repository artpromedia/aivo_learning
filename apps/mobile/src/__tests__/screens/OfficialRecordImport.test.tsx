import * as React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { OfficialRecordStep } from "@mobile/components/onboarding/OfficialRecordStep";
import { OfficialRecordPanel } from "@mobile/components/onboarding/OfficialRecordPanel";
import { api } from "@mobile/shared";
import { getDocumentAsync } from "expo-document-picker";

jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ role: "parent", detail: { kind: "learner", id: "sibling" } }),
  useSessionUserId: () => "adult",
}));
jest.mock("@mobile/lib/api/iepCanonical", () => ({ importPrivateFamilyDraft: jest.fn() }));
jest.mock("@mobile/lib/iepCanonicalAuthoring", () => ({ importReviewToCanonical: jest.fn() }));
jest.mock("@mobile/shared", () => ({
  api: {
    createIepIngestion: jest.fn(),
    decideIngestionItem: jest.fn(),
    finalizeIepIngestionOfficialRecord: jest.fn(),
  },
  useResult: () => ({ status: "success", data: { importedOfficialRecord: { status: "none" } }, reload: jest.fn() }),
}));
jest.mock("@mobile/i18n", () => ({
  useLocale: () => "en",
  useTranslations: (namespace: string) => (key: string) => namespace + "." + key,
}));
jest.mock("@mobile/lib/useErrorText", () => ({ useErrorText: () => (_: unknown, fallback: string) => fallback }));
const file = { name: "504.pdf", uri: "file:///local/504.pdf", mimeType: "application/pdf" };
const claim = { id: "item", kind: "accommodation", confidence: "high", text: "Extra time", decision: "pending" };
const review = {
  id: "r", learnerId: "child", fileName: file.name, status: "review", sourceText: "Support plan",
  items: [claim], counts: { accepted: 0, rejected: 0, pending: 1 }, reviewToken: "a".repeat(64),
};
const open = "onboarding.officialRecord.title";
const choose = "iep.ingestion.upload.choose";
const success = (data: unknown) => ({ status: "success", data });
const mocks = api as unknown as Record<string, jest.Mock>;

beforeEach(() => {
  jest.clearAllMocks();
  (getDocumentAsync as jest.Mock).mockResolvedValue({ canceled: false, assets: [file] });
});

test("onboarding lets a guardian skip without a document", () => {
  const next = jest.fn();
  const screen = render(<OfficialRecordStep learnerId="child" who="Test" onContinue={next} />);
  fireEvent.press(screen.getByText("mobile.pages.onboarding.officialRecord.skip"));
  expect(next).toHaveBeenCalledTimes(1);
  expect(mocks.createIepIngestion).not.toHaveBeenCalled();
});

test("a scanned file can be retried after rejection and yields one receipt only after explicit review", async () => {
  const recorded = jest.fn();
  mocks.createIepIngestion.mockResolvedValueOnce({ status: "error", error: { code: "AV_INFECTED" } })
    .mockResolvedValueOnce(success({ document: { scanStatus: "clean" }, ingestion: review }));
  const approved = { ...claim, decision: "accepted" };
  mocks.decideIngestionItem.mockResolvedValue(success({
    ...review, sourceText: "", items: [approved], counts: { accepted: 1, rejected: 0, pending: 0 }, reviewToken: "b".repeat(64),
  }));
  mocks.finalizeIepIngestionOfficialRecord.mockResolvedValue(success({
    learnerId: "child", acceptedItems: [approved],
    officialEvidence: { inserted: 1, replayed: 0, superseded: 0, rejected: 0, bundleSnapshotId: "snapshot" },
  }));
  const screen = render(<OfficialRecordPanel learnerId="child" onRecorded={recorded} />);
  fireEvent.press(screen.getByText(open));
  fireEvent.press(screen.getByText(choose));
  await screen.findByText("iep.ingestion.reject.avInfected");
  fireEvent.press(screen.getByText(choose));
  await screen.findByText(claim.text);
  expect(mocks.createIepIngestion).toHaveBeenLastCalledWith("child", file.name, {
    file: { name: file.name, uri: file.uri, type: file.mimeType },
  }, { privateFamily: false });
  fireEvent.press(screen.getByText(open));
  expect(mocks.finalizeIepIngestionOfficialRecord).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText("iep.ingestion.item.accept: Extra time"));
  await screen.findByText("iep.ingestion.badge.accepted");
  expect(screen.getByText(review.sourceText)).toBeTruthy();
  fireEvent.press(screen.getByText(open));
  await waitFor(() => expect(recorded).toHaveBeenCalledTimes(1));
  expect(mocks.finalizeIepIngestionOfficialRecord).toHaveBeenCalledWith("r", "b".repeat(64));
  expect(screen.getAllByText("onboarding.officialRecord.receiptEvidence")).toHaveLength(1);
});

test("a review for another learner is never rendered", async () => {
  mocks.createIepIngestion.mockResolvedValueOnce(success({ document: { scanStatus: "clean" }, ingestion: { ...review, learnerId: "other" } }));
  const screen = render(<OfficialRecordPanel learnerId="child" />);
  fireEvent.press(screen.getByText(open));
  fireEvent.press(screen.getByText(choose));
  await screen.findByText("iep.ingestion.errors.extract");
  expect(screen.queryByText(claim.text)).toBeNull();
});

test("a pending scan cannot open a review or create a receipt", async () => {
  mocks.createIepIngestion.mockResolvedValueOnce(success({ document: { scanStatus: "pending_scan" }, ingestion: review }));
  const screen = render(<OfficialRecordPanel learnerId="child" />);
  fireEvent.press(screen.getByText(open));
  fireEvent.press(screen.getByText(choose));
  await screen.findByText("iep.ingestion.errors.save");
  expect(screen.queryByText(claim.text)).toBeNull();
  expect(mocks.finalizeIepIngestionOfficialRecord).not.toHaveBeenCalled();
});
