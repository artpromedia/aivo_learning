import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import { PinPad } from "../../components/PinPad";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key, useLocale: () => ({ locale: "en", dir: "ltr" }) }));
const mockIcon = jest.fn((_props: { name: string }) => null);
jest.mock("@mobile/icons", () => ({ Icon: (props: { name: string }) => mockIcon(props) }));

beforeEach(() => { jest.useFakeTimers(); mockIcon.mockClear(); });
afterEach(() => { jest.useRealTimers(); });

const typePin = (ui: ReturnType<typeof render>, digits: string) => {
  for (const d of digits) fireEvent.press(ui.getByTestId(`auth-pin-key-${d}`));
};

test("RT-03: after a refused PIN the fixed-length pad clears and accepts a second full entry", async () => {
  const onComplete = jest.fn(async (pin: string) => pin === "2468");
  const ui = render(<PinPad onComplete={onComplete} />);
  typePin(ui, "1357");
  await act(async () => { jest.advanceTimersByTime(200); });
  await waitFor(() => expect(onComplete).toHaveBeenCalledWith("1357"));
  expect(ui.getAllByTestId("auth-pin-dot-refused").length).toBe(4);
  typePin(ui, "2468");
  await act(async () => { jest.advanceTimersByTime(200); });
  await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(2));
  expect(onComplete).toHaveBeenLastCalledWith("2468");
});

test("RT-03: a double tap past four digits never submits twice", async () => {
  const onComplete = jest.fn(async () => false);
  const ui = render(<PinPad onComplete={onComplete} />);
  typePin(ui, "12345");
  await act(async () => { jest.advanceTimersByTime(200); });
  await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
});

test("RT-03: the delete key shows a backspace glyph, not the menu glyph", () => {
  render(<PinPad onComplete={jest.fn()} />);
  const names = mockIcon.mock.calls.map(([props]) => props.name);
  expect(names).toContain("backspace");
  expect(names).not.toContain("more");
});

// Decision D1 ships account entry v2, where PinGate renders the pad in variable mode (4-6 digits and Done).
// RT-03 must hold there too.
test("RT-03 (account entry v2): after a refused PIN the variable pad clears and accepts a second entry", async () => {
  const onComplete = jest.fn(async (pin: string) => pin === "246800");
  const ui = render(<PinPad variable onComplete={onComplete} />);
  typePin(ui, "13579");
  await act(async () => { fireEvent.press(ui.getByTestId("auth-pin-done")); });
  await waitFor(() => expect(onComplete).toHaveBeenCalledWith("13579"));
  expect(ui.getAllByTestId("auth-pin-dot-refused").length).toBe(6);
  typePin(ui, "246800");
  await act(async () => { fireEvent.press(ui.getByTestId("auth-pin-done")); });
  await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(2));
  expect(onComplete).toHaveBeenLastCalledWith("246800");
});
