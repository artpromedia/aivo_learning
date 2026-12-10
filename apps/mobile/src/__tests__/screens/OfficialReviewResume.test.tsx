import * as React from "react";
import { fireEvent, render, waitFor } from "@testing-library/react-native";
import { OfficialRecordPanel } from "@mobile/components/onboarding/OfficialRecordPanel";
import { api } from "@mobile/shared";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";

const mockAccount = { userId: "adult", tenantId: "district", role: "parent" };
jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ currentUser: mockAccount, role: mockAccount.role }) }));
jest.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "sha256" },
  digestStringAsync: async (name: string, value: string) => require("node:crypto").createHash(name).update(value).digest("hex"),
}));
jest.mock("@mobile/lib/secureStorage", () => {
  const values = new Map<string, string>();
  return { secureKeyValueStore: {
    getItem: jest.fn(async (key: string) => values.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => { values.set(key, value); }),
    removeItem: jest.fn(async (key: string) => { values.delete(key); }),
  } };
});
jest.mock("@mobile/lib/api/iepCanonical", () => ({}));
jest.mock("@mobile/lib/iepCanonicalAuthoring", () => ({}));
jest.mock("@mobile/shared", () => ({ api: {
  createIepIngestion: jest.fn(), resumeOfficialIepReview: jest.fn(), finalizeIepIngestionOfficialRecord: jest.fn(),
} }));
jest.mock("@mobile/i18n", () => ({ useLocale: () => "en", useTranslations: (ns: string) => (key: string) => ns + "." + key }));
jest.mock("@mobile/lib/useErrorText", () => ({ useErrorText: () => (_: unknown, fallback: string) => fallback }));

const id = "ada35c5c-99a9-4fc7-9339-575247267b73";
const approved = { id: "claim", text: "Extra time", kind: "accommodation", confidence: "high", decision: "accepted" };
const review = {
  id, learnerId: "child", fileName: "private-name.pdf", status: "review", sourceText: "", reviewToken: "b".repeat(64),
  counts: { accepted: 1, pending: 0, rejected: 0 }, items: [approved],
};
const mockApi = api as unknown as Record<string, jest.Mock>;
const open = "onboarding.officialRecord.title";
const resume = /parent.journey.checklist.actions.resume/;

test("a parent can resume only their own learner and role, then finish from the latest server version", async () => {
  mockApi.createIepIngestion.mockResolvedValueOnce({ status: "success", data: {
    document: { scanStatus: "clean" }, ingestion: { ...review, sourceText: "Source", reviewToken: "a".repeat(64) },
  } });
  const view = () => <OfficialRecordPanel learnerId="child" />;
  const screen = render(view());
  fireEvent.press(screen.getByText(open));
  fireEvent.changeText(screen.getByLabelText("iep.ingestion.upload.pastePlaceholder"), "Source");
  fireEvent.press(screen.getByText("iep.ingestion.upload.extract"));
  await screen.findByText(approved.text);
  expect(secureKeyValueStore.setItem).toHaveBeenCalledWith(expect.stringMatching(/^aivo\.official-review\.[0-9a-f]{64}$/), id);
  expect(secureKeyValueStore.setItem).toHaveBeenCalledTimes(1);
  for (const replacement of [{ role: "teacher" }, { userId: "other" }, { tenantId: "school" }]) {
    const original = { ...mockAccount };
    Object.assign(mockAccount, replacement);
    screen.rerender(view());
    expect(screen.queryByText(approved.text)).toBeNull();
    fireEvent.press(screen.getByText(open));
    await screen.findByText("iep.ingestion.upload.choose");
    expect(screen.queryByText(resume)).toBeNull();
    Object.assign(mockAccount, original);
  }
  expect(mockApi.resumeOfficialIepReview).not.toHaveBeenCalled();
  screen.unmount();
  const reopened = render(view());
  fireEvent.press(reopened.getByText(open));
  mockApi.resumeOfficialIepReview.mockResolvedValueOnce({ status: "success", data: { ...review, resumeVerified: true } });
  fireEvent.press(await reopened.findByText(resume));
  await reopened.findByText(approved.text);
  expect(mockApi.resumeOfficialIepReview).toHaveBeenCalledWith(id, expect.stringMatching(/^[a-f0-9]{64}$/));
  expect(mockApi.finalizeIepIngestionOfficialRecord).not.toHaveBeenCalled();
  mockApi.finalizeIepIngestionOfficialRecord.mockResolvedValueOnce({ status: "success", data: {
    learnerId: "child", acceptedItems: [approved],
    officialEvidence: { inserted: 1, replayed: 0, superseded: 0, rejected: 0, bundleSnapshotId: "snapshot" },
  } });
  fireEvent.press(reopened.getByText(open));
  await waitFor(() => expect(secureKeyValueStore.removeItem).toHaveBeenCalledTimes(1));
  expect(mockApi.finalizeIepIngestionOfficialRecord).toHaveBeenCalledWith(id, review.reviewToken);
  await reopened.findByText("onboarding.officialRecord.receiptEvidence");
});
