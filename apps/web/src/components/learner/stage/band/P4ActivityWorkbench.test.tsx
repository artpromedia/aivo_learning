// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { afterEach, describe, expect, it, vi } from "vitest";
import { P4_PATTERN_GALLERY_FIXTURES } from "@aivo/content-pack/gallery";
import { projectSceneForClient } from "@aivo/content-pack/scene-client";
import messages from "../../../../../messages/en.json";
import { BandActivity } from "./index";

afterEach(cleanup);

describe("P4 band activities", () => {
  it.each(P4_PATTERN_GALLERY_FIXTURES.map(({ kind, scenes }) => [kind, scenes[0]?.scene] as const))(
    "%s is keyboard operable and submits its scene-derived response",
    async (_kind, scene) => {
      const user = userEvent.setup();
      const onSubmit = vi.fn().mockResolvedValue(null);
      const { container } = render(
        <NextIntlClientProvider locale="en" messages={messages as unknown as AbstractIntlMessages}>
          <BandActivity
            scene={projectSceneForClient(scene)}
            learnerAgeBand="g68"
            prefersReducedMotion
            tutor={"spark" as unknown as import("@aivo/lesson-shell").TutorShellIdentity}
            awaitingNext={false}
            sound={{ cue: () => undefined, count: () => undefined, note: () => undefined }}
            onSubmit={onSubmit}
          />
        </NextIntlClientProvider>,
      );
      const actionButtons = screen.getAllByRole("button");
      const modelControl = actionButtons.find((button) =>
        !(button as HTMLButtonElement).disabled && !/^(check|hint|reset|play|pause|step)$/i.test(button.textContent?.trim() ?? ""),
      );
      if (modelControl) {
        modelControl.focus();
        expect(document.activeElement).toBe(modelControl);
        await user.keyboard("{Enter}");
      }
      const check = screen.getByRole("button", { name: /check/i });
      check.focus();
      await user.keyboard("{Enter}");
      await waitFor(() => expect(onSubmit).toHaveBeenCalled());
      const response = onSubmit.mock.calls[0]?.[0]?.sceneResponse;
      expect(response).toBeDefined();
      expect(response.bandConfig).toBeDefined();
      expect(response.values).toBeDefined();
      const summary = screen.getAllByRole("status")[0]?.textContent ?? "";
      expect(summary).not.toMatch(/\b(fair|meets|best|filled)\b/i);
      const play = screen.queryByRole("button", { name: /play/i });
      if (play) expect((play as HTMLButtonElement).disabled).toBe(true);
      expect(container.innerHTML).not.toMatch(/transition:|animation:/i);
      const activity = scene.bandActivity;
      const authoredLabel = activity
        ? "variables" in activity ? activity.variables[0]?.label
          : "nodes" in activity ? activity.nodes[0]?.label
            : "parts" in activity ? activity.parts[0]?.hint ?? activity.parts[0]?.id
              : "choices" in activity ? activity.choices[0]?.label
              : "labels" in activity ? (Array.isArray(activity.labels) ? activity.labels.map((label) => typeof label === "string" ? label : label.text).find(Boolean) : undefined)
                  : "parentA" in activity ? activity.parentA[0]
                    : "palette" in activity ? activity.palette[0]
                      : "reactants" in activity ? Object.keys(activity.reactants[0]?.atoms ?? {})[0]
                        : undefined
        : undefined;
      if (authoredLabel) {
        expect(container.textContent?.toLocaleLowerCase()).toContain(authoredLabel.toLocaleLowerCase());
      }
    },
  );
});
