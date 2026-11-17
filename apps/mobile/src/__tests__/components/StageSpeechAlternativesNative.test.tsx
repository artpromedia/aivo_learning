import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { StageSpeechAlternativesNative } from "@mobile/components/learner-stage/StageSpeechAlternativesNative";

const preferences = { theme: "light" as const, band: "early" as const, reducedMotion: true, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: "ltr" as const };
test("typed and self-attested alternatives stay available; in-app talk to type is honestly unavailable", () => {
  const onDraft = jest.fn();
  const ui = render(<StageSpeechAlternativesNative surfaceId="say:speech" locale="es-ES" draft={null} preferences={preferences} style={{}} onDraft={onDraft} />);
  fireEvent.changeText(ui.getByLabelText("Type what you said"), "hola");
  expect(onDraft).toHaveBeenLastCalledWith({ kind: "text", surfaceId: "say:speech", value: "hola" });
  fireEvent.press(ui.getByRole("button", { name: "I said it out loud" }));
  expect(onDraft).toHaveBeenLastCalledWith({ kind: "selection", surfaceId: "say:speech", ids: ["said-aloud"] });
  expect(ui.getByText("Talk to type isn't available here. You can type or tap instead.")).toBeTruthy();
  expect(ui.queryByRole("button", { name: "Talk to type" })).toBeNull();
});
test("an attested draft is announced and never presented as a recording", () => {
  const ui = render(<StageSpeechAlternativesNative surfaceId="say:speech" locale="es-ES" draft={{ kind: "selection", surfaceId: "say:speech", ids: ["said-aloud"] }} preferences={preferences} style={{}} onDraft={jest.fn()} />);
  expect(ui.getByText("You said it out loud. Tap Submit when you're ready.")).toBeTruthy();
  expect(ui.queryByText(/Recording/)).toBeNull();
});
