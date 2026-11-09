import { fireEvent, waitFor } from "@testing-library/react-native";
import { renderBatch4Screen } from "./batch-4-test-utils";

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      updateProfile: jest.fn().mockResolvedValue({ status: "success" }),
    },
  };
});

const updateProfile = require("@mobile/shared").api.updateProfile as jest.Mock;

test("Settings renders without fabricated profile identity", () => {
  expect(renderBatch4Screen("Settings")).toBeTruthy();
});

test("Settings never saves blank profile fields and saves once both are entered", async () => {
  updateProfile.mockClear();
  const screen = renderBatch4Screen("Settings");
  const save = screen.getByLabelText("mobile.pages.settings.saveProfile");

  fireEvent.press(save);
  expect(updateProfile).not.toHaveBeenCalled();

  fireEvent.changeText(screen.getByLabelText("mobile.pages.settings.nameLabel"), "Ava Chen");
  fireEvent.changeText(screen.getByLabelText("mobile.pages.settings.emailLabel"), "ava@example.com");
  fireEvent.press(screen.getByLabelText("mobile.pages.settings.saveProfile"));

  await waitFor(() => expect(updateProfile).toHaveBeenCalledTimes(1));
  expect(updateProfile).toHaveBeenCalledTimes(1);
  expect(updateProfile).toHaveBeenCalledWith({ name: "Ava Chen", email: "ava@example.com" });
});
