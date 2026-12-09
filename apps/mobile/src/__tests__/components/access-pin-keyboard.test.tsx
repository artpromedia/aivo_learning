import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { PinPad } from "../../components/PinPad";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
jest.mock("@mobile/icons", () => ({ Icon: () => null }));

test("a hardware keyboard can enter a PIN, reveal it and submit it once", async () => {
  const submit = jest.fn(async () => true);
  const ui = render(<PinPad variable onComplete={submit} />);
  const field = ui.getByLabelText("learnerPin");
  expect(field.props.secureTextEntry).toBe(true);
  fireEvent.changeText(field, "24 68");
  expect(submit).not.toHaveBeenCalled();
  fireEvent.press(ui.getByLabelText("showPin"));
  expect(field.props.secureTextEntry).toBe(false);
  await act(async () => { fireEvent(field, "submitEditing"); });
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledWith("2468");
  expect(field.props.secureTextEntry).toBe(true);
  expect(field.props.value).toBe("");
});

test("a partial PIN cannot submit and the onscreen keypad can finish it", async () => {
  const submit = jest.fn(async () => false);
  const ui = render(<PinPad variable onComplete={submit} />);
  const field = ui.getByLabelText("learnerPin");
  fireEvent.changeText(field, "123");
  fireEvent(field, "submitEditing");
  expect(submit).not.toHaveBeenCalled();
  fireEvent.press(ui.getByTestId("auth-pin-key-4"));
  fireEvent.press(ui.getByTestId("auth-pin-done"));
  await waitFor(() => expect(field.props.value).toBe(""));
  expect(submit).toHaveBeenCalledWith("1234");
  expect(ui.getAllByTestId("auth-pin-dot-refused")).toHaveLength(6);
});
