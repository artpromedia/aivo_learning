import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { FamilyNoticeReceipt } from "@mobile/components/FamilyNoticeReceipt";
import { acknowledgeFamilyNotice, type FamilyOverviewNoticeWire } from "@/lib/api/iepCanonical";

jest.mock("@/lib/api/iepCanonical", () => ({ acknowledgeFamilyNotice: jest.fn() }));
const notice: FamilyOverviewNoticeWire = {
  id: "notice", noticeType: "prior_written_notice", issuedAt: "2026-10-14T00:00:00Z", deliveryState: "delivered", canAcknowledgeReceipt: true,
};

it("requires a live connection and submits only the selected prior written notice", async () => {
  const reload = jest.fn();
  jest.mocked(acknowledgeFamilyNotice).mockResolvedValue({ status: "success", data: {
    noticeId: notice.id, noticeType: notice.noticeType, acknowledgedAt: "2026-10-16T00:00:00Z",
  } });
  const view = render(<FamilyNoticeReceipt notice={notice} learnerId="child" offline reload={reload} />);
  const button = () => screen.getByRole("button", { name: "I received this prior written notice." });
  fireEvent.press(button());
  expect(acknowledgeFamilyNotice).not.toHaveBeenCalled();
  view.rerender(<FamilyNoticeReceipt notice={notice} learnerId="child" offline={false} reload={reload} />);
  fireEvent.press(button());
  await waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
  expect(acknowledgeFamilyNotice).toHaveBeenCalledWith("child", notice.id, "prior_written_notice");
  expect(screen.getByText("Your receipt is recorded.")).toBeTruthy();
});
