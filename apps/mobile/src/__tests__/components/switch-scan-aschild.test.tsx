import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import { ScanTarget, SwitchScanProvider } from "../../components/SwitchScan";

jest.mock("@mobile/learnerProfile", () => ({ useLearnerProfile: () => ({ scanning: true, audioFirst: false, scanDelayMs: 5000 }) }));
jest.mock("@mobile/speak", () => ({ speak: jest.fn() }));
jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string, values?: { total?: number }) => key === "scanning" ? `scanning:${values?.total}` : key }));

it("cannot preserve direct press by replacing a child Pressable with View using the existing props", () => {
  const activate = jest.fn();
  const screen = render(<ScanTarget label="Action" onActivate={activate}><View testID="non-pressable"><Text>Action</Text></View></ScanTarget>);
  fireEvent.press(screen.getByTestId("non-pressable"));
  expect(activate).not.toHaveBeenCalled();
  const wrapper = screen.getByRole("button");
  expect(wrapper.props.onPress).toBeUndefined();
  fireEvent(wrapper, "accessibilityTap");
  expect(activate).toHaveBeenCalledTimes(1);
});

it("keeps the default wrapper, platform actions and scan registration unchanged", () => {
  const activate = jest.fn();
  const screen = render(<ScanTarget label="Default" onActivate={activate}><Text>Default</Text></ScanTarget>);
  const target = screen.getByRole("button");
  expect(target.props.accessibilityLabel).toBe("Default");
  expect(target.props.accessibilityActions).toEqual([{ name: "activate" }]);
  fireEvent(target, "accessibilityAction", { nativeEvent: { actionName: "activate" } });
  expect(activate).toHaveBeenCalledTimes(1);
  screen.rerender(<ScanTarget enabled={false} label="Default" onActivate={activate}><Text>Default</Text></ScanTarget>);
  expect(screen.queryByRole("button")).toBeNull();
});

it("uses one child control, preserves press/choice semantics and removes disabled scan targets", () => {
  const activate = jest.fn();
  const press = jest.fn();
  function Tree({ disabled = false }) {
    return <SwitchScanProvider><ScanTarget asChild onActivate={activate} label="Choice">
      <Pressable testID="choice" accessibilityRole="radio" accessibilityState={{ checked: true, selected: true }} disabled={disabled} onPress={press}><Text>Choice</Text></Pressable>
    </ScanTarget></SwitchScanProvider>;
  }
  const screen = render(<Tree />);
  const child = screen.getByTestId("choice");
  expect(screen.getAllByRole("radio")).toHaveLength(1);
  expect(child.props.accessibilityState).toMatchObject({ checked: true, selected: true, disabled: false });
  expect(child.props.style).toEqual(expect.arrayContaining([expect.objectContaining({ borderWidth: 3 })]));
  fireEvent.press(child);
  expect(press).toHaveBeenCalledTimes(1);
  fireEvent(child, "accessibilityTap");
  fireEvent(child, "accessibilityAction", { nativeEvent: { actionName: "activate" } });
  expect(activate).toHaveBeenCalledTimes(2);
  expect(screen.getByText("scanning:1")).toBeTruthy();
  fireEvent.press(screen.getByRole("button", { name: "selectA11y" }));
  expect(activate).toHaveBeenCalledTimes(3);
  screen.rerender(<Tree disabled />);
  expect(screen.queryByText("scanning:1")).toBeNull();
  expect(screen.getByTestId("choice").props.accessibilityState.disabled).toBe(true);
});
