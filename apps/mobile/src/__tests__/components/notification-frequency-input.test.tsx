import { fireEvent, render } from "@testing-library/react-native";
import { NotificationLimitInput } from "../../components/NotificationLimitInput";

describe("NotificationLimitInput", () => {
  it("keeps keystrokes locally and commits one validated value on end editing", () => {
    const onCommit = jest.fn().mockResolvedValue(true);
    const view = render(
      <NotificationLimitInput
        accessibilityLabel="Push max per day"
        keyboardType="number-pad"
        value={12}
        editable
        onCommit={onCommit}
      />,
    );
    const input = view.getByLabelText("Push max per day");

    fireEvent.changeText(input, "1");
    fireEvent.changeText(input, "12");
    fireEvent.changeText(input, "120");
    expect(view.getByLabelText("Push max per day").props.value).toBe("120");

    fireEvent(input, "endEditing", { nativeEvent: { text: "120" } });

    expect(onCommit).toHaveBeenCalledTimes(1);
    expect(onCommit).toHaveBeenCalledWith(120);
  });

  it("reverts invalid values without committing", () => {
    const onCommit = jest.fn().mockResolvedValue(true);
    const view = render(
      <NotificationLimitInput
        accessibilityLabel="Push max per day"
        keyboardType="number-pad"
        value={12}
        editable
        onCommit={onCommit}
      />,
    );
    const input = view.getByLabelText("Push max per day");

    fireEvent.changeText(input, "1441");
    fireEvent(input, "endEditing", { nativeEvent: { text: "1441" } });

    expect(view.getByLabelText("Push max per day").props.value).toBe("12");
    expect(onCommit).not.toHaveBeenCalled();
  });
});
