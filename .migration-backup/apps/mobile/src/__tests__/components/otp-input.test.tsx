import * as React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { OtpInput } from "@mobile/components/auth/OtpInput";

/**
 * OtpInput (Clerk auth, design contract §4/§6): ONE real input drives six
 * decorative cells — paste/autofill funnels through it, non-digits are
 * stripped, and onComplete fires exactly once per distinct full code.
 */

function Harness({
  onComplete,
  disabled = false,
}: {
  onComplete: (code: string) => void;
  disabled?: boolean;
}) {
  const [value, setValue] = React.useState("");
  return (
    <OtpInput
      value={value}
      onChange={setValue}
      onComplete={onComplete}
      disabled={disabled}
      accessibilityLabel="6-digit adult verification code"
      autoFocus={false}
    />
  );
}

test("typing six digits fills the cells and fires onComplete once with the code", () => {
  const onComplete = jest.fn();
  render(<Harness onComplete={onComplete} />);
  const input = screen.getByLabelText("6-digit adult verification code");
  fireEvent.changeText(input, "123456");
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect(onComplete).toHaveBeenCalledWith("123456");
  // The cells echo the digits — visual-only, deliberately HIDDEN from
  // assistive tech (§6: the single input is the one accessibility surface).
  for (const d of ["1", "2", "3", "4", "5", "6"]) {
    expect(screen.getByText(d, { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText(d)).toBeNull(); // invisible to a11y queries
  }
});

test("a paste with separators is digit-filtered and length-capped", () => {
  const onComplete = jest.fn();
  render(<Harness onComplete={onComplete} />);
  const input = screen.getByLabelText("6-digit adult verification code");
  fireEvent.changeText(input, "12-34 567"); // OS paste artifacts + an extra digit
  expect(onComplete).toHaveBeenCalledTimes(1);
  expect(onComplete).toHaveBeenCalledWith("123456"); // first 6 digits only
});

test("re-entering the SAME full code does not re-submit; a new code does", () => {
  const onComplete = jest.fn();
  render(<Harness onComplete={onComplete} />);
  const input = screen.getByLabelText("6-digit adult verification code");
  fireEvent.changeText(input, "123456");
  fireEvent.changeText(input, "123456"); // duplicate event (autofill echo)
  expect(onComplete).toHaveBeenCalledTimes(1);
  fireEvent.changeText(input, "12345"); // backspace…
  fireEvent.changeText(input, "123457"); // …then a corrected code
  expect(onComplete).toHaveBeenCalledTimes(2);
  expect(onComplete).toHaveBeenLastCalledWith("123457");
});

test("disabled input ignores changes entirely", () => {
  const onComplete = jest.fn();
  render(<Harness onComplete={onComplete} disabled />);
  const input = screen.getByLabelText("6-digit adult verification code");
  fireEvent.changeText(input, "123456");
  expect(onComplete).not.toHaveBeenCalled();
  expect(screen.queryByText("1")).toBeNull();
});

test("the single input carries the OS autofill contract (one-time-code)", () => {
  render(<Harness onComplete={jest.fn()} />);
  const input = screen.getByLabelText("6-digit adult verification code");
  expect(input.props.textContentType).toBe("oneTimeCode");
  // jest-expo runs as iOS by default; Android maps to "sms-otp" via Platform.
  expect(["one-time-code", "sms-otp"]).toContain(input.props.autoComplete);
});
