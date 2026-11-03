import { fireEvent, render } from "@testing-library/react-native";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { EvidenceHighlighterNative } from "@mobile/components/stage/band/EvidenceHighlighterNative";
import { bandScene, tutor } from "./band-native-test-utils";

it("selects evidence with register-sized controls and exposes the support ladder", () => {
  const scene = bandScene("evidence", {
    kind: "evidence",
    claim: "The trail is wet.",
    sentences: ["It rained overnight.", "The path is beside a pond."],
  });
  const ladder = {
    hostLanding: null,
    pending: false,
    resolved: false,
    unverifiedMessage: "Not verified yet.",
    landed: jest.fn(async () => "wrong" as const),
    serverFeedback: jest.fn(() => null),
    stuck: jest.fn(async () => null),
  };
  const { getByTestId } = render(
    <EvidenceHighlighterNative
      scene={scene}
      register="prek2"
      tutor={tutor}
      awaitingNext={false}
      ladder={ladder as never}
      sound={{ cue: jest.fn() }}
    />,
  );
  const option = getByTestId("band-evidence-option-0");
  expect(option.props.style.minHeight).toBe(NATIVE_TOKENS.register.prek2.target);
  fireEvent.press(option);
  expect(getByTestId("band-evidence-option-0").props.accessibilityState.checked).toBe(true);
  expect(getByTestId("band-check").props.accessibilityState.disabled).toBe(false);
  fireEvent.press(getByTestId("band-evidence-hint"));
  expect(ladder.stuck).toHaveBeenCalled();
  expect(getByTestId("band-evidence-status").props.children).toBeTruthy();
});
