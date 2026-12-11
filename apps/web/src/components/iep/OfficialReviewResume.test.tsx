// @vitest-environment jsdom
import * as React from "react";
import { createHash, webcrypto } from "node:crypto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { IepIngestionFlow } from "./IepIngestionFlow";
import { ReviewOwnerBoundary } from "./OfficialReviewOwner";

vi.mock("@/components/primitives/Toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("next-intl", () => ({
  useTranslations: (ns: string) => (key: string) => ns + "." + key,
  useLocale: () => "en",
}));
vi.mock("@/lib/errors/useErrorText", () => ({ useErrorText: () => (_: unknown, fallback: string) => fallback }));

const owner = { userId: "adult", tenantId: "district", role: "teacher" };
const digest = createHash("sha256").update(JSON.stringify(["official-review-v1", "district", "adult", "TEACHER", "child"])).digest("hex");
const key = "aivo.official-review." + digest;
const review = {
  id: "d0431154-a655-4e35-b6fe-25a26bc3f36b", learnerId: "child", fileName: "private-name.pdf",
  status: "review", sourceText: "", reviewToken: "f".repeat(64), counts: { accepted: 1, rejected: 0, pending: 0 },
  items: [{ id: "a", kind: "accommodation", decision: "accepted", confidence: "high", text: "Reviewed statement" }],
};
const view = (done = vi.fn()) => <ReviewOwnerBoundary owner={owner}>
  <IepIngestionFlow learnerId="child" backHref="/" variant="embedded" finalizeVia="officialRecord" onFinalized={done} />
</ReviewOwnerBoundary>;
const resume = /parent.journey.checklist.actions.resume/;
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
beforeEach(() => { vi.stubGlobal("crypto", webcrypto); });
afterEach(() => { cleanup(); sessionStorage.clear(); vi.unstubAllGlobals(); });

it("keeps only the opaque ID in this tab, rechecks the owner and current decisions, and clears the completed review", async () => {
  const done = vi.fn();
  const fetcher = vi.fn()
    .mockResolvedValueOnce(response({ document: { scanStatus: "clean" }, ingestion: { ...review, sourceText: "File contents" } }))
    .mockResolvedValueOnce(response({ ...review, resumeVerified: true }))
    .mockResolvedValueOnce(response({ learnerId: "child", acceptedItems: review.items,
      officialEvidence: { inserted: 1, superseded: 0, replayed: 0, rejected: 0, bundleSnapshotId: "pin" } }));
  vi.stubGlobal("fetch", fetcher);
  const first = render(view(done));
  fireEvent.change(screen.getByLabelText("iep.ingestion.upload.choose"), {
    target: { files: [new File(["test"], review.fileName, { type: "application/pdf" })] },
  });
  await screen.findByText("File contents");
  expect(sessionStorage.length).toBe(1);
  expect(sessionStorage.getItem(key)).toBe(review.id);
  first.unmount();
  render(view(done));
  fireEvent.click(await screen.findByText(resume));
  await screen.findByText("Reviewed statement");
  expect(fetcher.mock.calls[1]![0]).toContain(`/ingestions/${review.id}?resumeScope=${digest}`);
  expect(fetcher.mock.calls[1]![1].cache).toBe("no-store");
  expect(screen.queryByText("File contents")).toBeNull();
  expect(done).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText("onboarding.officialRecord.title"));
  await waitFor(() => expect(done).toHaveBeenCalledTimes(1));
  expect(sessionStorage.getItem(key)).toBeNull();
});

it("keeps the pointer after an outage, then clears it on definitive denial", async () => {
  sessionStorage.setItem(key, review.id);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(response({}, 404)));
  render(view());
  fireEvent.click(await screen.findByText(resume));
  await screen.findByRole("alert");
  expect(sessionStorage.getItem(key)).toBe(review.id);
  fireEvent.click(screen.getByText(resume));
  await waitFor(() => expect(sessionStorage.getItem(key)).toBeNull());
  expect(screen.queryByText("Reviewed statement")).toBeNull();
});

it.each([{ ...review }, { ...review, status: "done", resumeVerified: true }, { ...review, learnerId: "sibling", resumeVerified: true }])(
  "does not display data from a stale or unverified response", async (data) => {
    sessionStorage.setItem(key, review.id);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response(data)));
    render(view());
    fireEvent.click(await screen.findByText(resume));
    await screen.findByRole("alert");
    expect(sessionStorage.getItem(key)).toBeNull();
    expect(screen.queryByText("Reviewed statement")).toBeNull();
  },
);
