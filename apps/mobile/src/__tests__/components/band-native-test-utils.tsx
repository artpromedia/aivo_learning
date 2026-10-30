import * as React from "react";
import { act, fireEvent, render, waitFor } from "@testing-library/react-native";
import type { ClientSceneSpec } from "@aivo/content-pack";
import type { AnswerResponse, TutorShellIdentity } from "@aivo/lesson-shell";
import { BandActivityNative } from "../../components/stage/band/BandActivityNative";

export const tutor: TutorShellIdentity = {
  slug: "nova", name: "Nova", emoji: "🚀", subject: "Math", color: "#7C3AED",
  tint: "#F5F3FF", border: "#DDD6FE", promise: "We figure it out together", shell: "default",
};

export function bandScene(kind: string, bandActivity: unknown): ClientSceneSpec {
  return {
    sceneId: `band-${kind}-test`, prompt: `Practice ${kind}`, greet: `Start ${kind}`,
    answer: { kind: "range", target: 1, tolerance: 0 },
    bandActivity,
  } as unknown as ClientSceneSpec;
}

export function renderBand(scene: ClientSceneSpec, onAnswer = jest.fn(async () => ({ result: "correct", feedback: "Server says correct" } as unknown as AnswerResponse)), extra: Record<string, unknown> = {}) {
  const result = render(
    <BandActivityNative
      scene={scene}
      tutor={tutor}
      awaitingNext={false}
      onAnswer={onAnswer as never}
      {...extra as object}
    />,
  );
  return { ...result, onAnswer };
}

export function commonBandRendererTests({
  name,
  scene,
  control,
  prepare,
  expected,
  adjuster,
  max,
  increments = 30,
}: {
  name: string;
  scene: ClientSceneSpec;
  control: string;
  prepare: (api: ReturnType<typeof renderBand>) => void;
  expected: Record<string, unknown>;
  adjuster: string;
  max: number;
  increments?: number;
}) {
  describe(`${name} native contract`, () => {
    it("uses accessible non-drag input and submits the exact raw response", async () => {
      const api = renderBand(scene);
      prepare(api);
      fireEvent.press(api.getByTestId("band-check"));
      await waitFor(() => expect(api.onAnswer).toHaveBeenCalledTimes(1));
      expect(api.onAnswer).toHaveBeenCalledWith({ sceneResponse: expected }, "tap", { hintsUsed: 0 });
      expect(api.getAllByText("Server says correct").length).toBeGreaterThan(0);
      expect(api.getByTestId(control)).toBeTruthy();
    });

    it("sends only once for rapid double-checks", async () => {
      const api = renderBand(scene, jest.fn(async () => new Promise((resolve) => setTimeout(() => resolve(null), 15)) as never));
      prepare(api);
      fireEvent.press(api.getByTestId("band-check"));
      fireEvent.press(api.getByTestId("band-check"));
      expect(api.onAnswer).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(api.getAllByText(/Not checked yet/).length).toBeGreaterThan(0));
    });

    it("keeps work after a wrong server verdict and allows retry", async () => {
      const api = renderBand(scene, jest.fn()
        .mockResolvedValueOnce({ result: "incorrect", feedback: "Server miss", revealHint: "Try this clue" } as never)
        .mockResolvedValueOnce({ result: "correct", feedback: "Server retry win" } as never));
      prepare(api);
      const valueBefore = api.getByTestId(adjuster).props.accessibilityValue.now;
      fireEvent.press(api.getByTestId("band-check"));
      await waitFor(() => expect(api.getByTestId("band-feedback")).toBeTruthy());
      expect(api.getByTestId(control)).toBeTruthy();
      expect(api.getByTestId(adjuster).props.accessibilityValue.now).toBe(valueBefore);
      expect(api.getByTestId("band-check").props.accessibilityState.disabled).toBe(false);
      fireEvent.press(api.getByTestId("band-check"));
      await waitFor(() => expect(api.getAllByText("Server retry win").length).toBeGreaterThan(0));
      expect(api.onAnswer).toHaveBeenCalledTimes(2);
    });

    it("shows awaiting verification when no verdict lands", async () => {
      const api = renderBand(scene, jest.fn(async () => null));
      prepare(api);
      fireEvent.press(api.getByTestId("band-check"));
      await waitFor(() => expect(api.getAllByText(/Not checked yet/).length).toBeGreaterThan(0));
      expect(api.queryByText("Server says correct")).toBeNull();
    });

    it("clamps at the activity maximum and updates the adjustable value", () => {
      const api = renderBand(scene);
      const button = api.getByTestId(`${adjuster}-increment`);
      for (let i = 0; i < increments; i++) fireEvent.press(button);
      const value = api.getByTestId(adjuster).props.accessibilityValue;
      expect(value.max).toBe(max);
      expect(value.now).toBe(max);
      expect(value.text).toBeTruthy();
    });
  });
}
