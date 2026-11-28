// @vitest-environment jsdom
import * as React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { acknowledgeFamilyNotice, type FamilyOverviewNoticeWire } from "@/lib/api/iepCanonical";
import { NoticeReceipt } from "./NoticeReceipt";

vi.mock("@/lib/api/iepCanonical", () => ({ acknowledgeFamilyNotice: vi.fn() }));
vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const rights: FamilyOverviewNoticeWire = {
  id: "rights-id", noticeType: "procedural_safeguards", deliveryState: "delivered", issuedAt: "2026-10-12T00:00:00Z", canAcknowledgeReceipt: true,
};
const pwn: FamilyOverviewNoticeWire = { ...rights, id: "pwn-id", noticeType: "prior_written_notice" };

it("records only the selected document and waits for its own confirmed receipt", async () => {
  const refresh = vi.fn();
  vi.mocked(acknowledgeFamilyNotice)
    .mockResolvedValueOnce({ status: "error", error: { code: "SVC_503", message: "Offline", ref: "offline" } })
    .mockResolvedValueOnce({ status: "success", data: { noticeId: rights.id, noticeType: rights.noticeType, acknowledgedAt: "2026-10-14T00:00:00Z" } });
  render(<><NoticeReceipt learnerId="learner" notice={rights} refresh={refresh} />
    <NoticeReceipt learnerId="learner" notice={pwn} refresh={refresh} /></>);
  fireEvent.click(screen.getByRole("button", { name: "rights" }));
  await screen.findByRole("alert");
  expect(refresh).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "rights" }));
  await screen.findByRole("status");
  expect(screen.getByRole("button", { name: "pwn" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "rights" })).toBeNull();
  expect(acknowledgeFamilyNotice).toHaveBeenCalledTimes(2);
  expect(acknowledgeFamilyNotice).toHaveBeenLastCalledWith("learner", rights.id, rights.noticeType);
  expect(refresh).toHaveBeenCalledOnce();
});

it("shows an existing personal receipt and withholds actions the service has not authorized", () => {
  render(<><NoticeReceipt learnerId="learner" notice={{ ...rights, acknowledgedByMeAt: "2026-10-12T00:00:00Z" }} refresh={vi.fn()} />
    <NoticeReceipt learnerId="learner" notice={{ ...pwn, canAcknowledgeReceipt: false }} refresh={vi.fn()} /></>);
  expect(screen.queryAllByRole("button")).toHaveLength(0);
  expect(screen.getByRole("status").textContent).toBe("recorded");
});
