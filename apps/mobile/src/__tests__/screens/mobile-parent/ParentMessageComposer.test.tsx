import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ParentMessageComposer } from "@mobile/components/ParentMessageComposer";
import { listParentMessageRecipients, startParentMessage } from "@/lib/api/parent-messages";

jest.mock("@/lib/api/parent-messages", () => ({ listParentMessageRecipients: jest.fn(), startParentMessage: jest.fn() }));

it("pins a new care-team message to the parent's selected learner", async () => {
  jest.mocked(listParentMessageRecipients).mockResolvedValue({ status: "success", data: [{ userId: "teacher", name: "Ms. Cole", role: "teacher" }] });
  jest.mocked(startParentMessage).mockResolvedValue({ status: "success", data: "thread" });
  const sent = jest.fn();
  render(<ParentMessageComposer learners={[{ id: "a", firstName: "Mia" }, { id: "b", firstName: "Theo" }]} onSent={sent} />);
  fireEvent.press(screen.getByRole("button", { name: "New message" }));
  fireEvent.press(screen.getByRole("button", { name: "Theo" }));
  fireEvent.press(await screen.findByRole("button", { name: "Ms. Cole (teacher)" }));
  fireEvent.changeText(screen.getByLabelText("Subject"), "Reading");
  fireEvent.changeText(screen.getByLabelText("Message"), "Can we meet?");
  fireEvent.press(screen.getByRole("button", { name: "Send" }));
  await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
  expect(startParentMessage).toHaveBeenCalledWith("b", "teacher", "Reading", "Can we meet?", expect.any(String));
});
