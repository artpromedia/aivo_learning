// @vitest-environment jsdom
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import {
  ACTIVITY_TEMPLATES, ACTIVITY_TEMPLATES_V2, activityTemplateTag,
  type ClientStep, type LearnerWorkPart,
} from "@aivo/lesson-shell/client";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { loadCatalog } from "@/i18n/catalog";
import { GeneratedActivityWorkspace } from "./GeneratedActivityWorkspace";

let messages: Awaited<ReturnType<typeof loadCatalog>>;
beforeAll(async () => { messages = await loadCatalog("en"); });
afterEach(cleanup);

const planned = [...ACTIVITY_TEMPLATES, ...ACTIVITY_TEMPLATES_V2.filter(template => template.plannerEnabled)];
const bank = [{ t: "North" }, { t: "West" }];
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>("button", { name });

// Drive the *served carrier*, independently of the web registry. A missing component, a
// display-only placeholder, or a renderer returning a label instead of an ID must fail.
it.each(planned.map(template => [activityTemplateTag(template), template] as const))(
  "%s accepts work and submits the original binding",
  async (_tag, template) => {
    const { carrier, partKinds, scoring } = template;
    const surfaceId = "s5:work";
    const text = carrier === "ink" || carrier === "speak";
    const modes = [text ? "type" : "tap"];
    const starter: LearnerWorkPart = text
      ? { kind: "typed_step", id: carrier === "ink" ? "caption" : "frame-1", text: "" }
      : carrier === "manipulate" || carrier === "order"
        ? { kind: "placement", id: "place", surfaceId, operations: [] }
        : { kind: "selection", id: "pick", surfaceId, ids: [] };
    expect(partKinds).toContain(starter.kind);
    const step = {
      id: "s5", kind: carrier, prompt: "What comes next?",
      ...(starter.kind === "selection" && { choices: bank }),
      ...(carrier === "order" && { items: bank }),
      ...(carrier === "manipulate" && {
        scene: { sources: [{ label: "Marker" }], zones: bank.map(({ t }) => ({ label: t })) },
      }),
      activity: {
        contractVersion: "generated-activity/v1", template: { id: template.id, version: template.version },
        starter: { contractVersion: "learner-work/v1", parts: [starter] },
        accessibleEquivalent: { form: template.equivalent, modes, prompt: null },
        responseBinding: { surfaceId, carrier, modes, partKinds, scoring, keyboardOperable: true, skip: false },
      },
    } as unknown as ClientStep;
    const save = vi.fn(async () => ({ kind: "saved" as const, revision: 3 }));
    const answer = vi.fn(async (..._args: unknown[]) => null);
    render(<NextIntlClientProvider locale="en" messages={messages} timeZone="UTC">
      <GeneratedActivityWorkspace step={step} revision={2} planVersion={8} onExit={vi.fn()}
        saveDraft={save} onAnswer={answer} awaitingNext={false} />
    </NextIntlClientProvider>);

    expect(button("Send").disabled).toBe(true);
    expect(!!screen.queryByText(/does not change your score/)).toBe(scoring === "unscored");
    let expected: LearnerWorkPart;
    if (starter.kind === "typed_step") {
      fireEvent.change(screen.getByRole("textbox"), { target: { value: "My response" } });
      expected = { ...starter, text: "My response" };
    } else if (starter.kind === "selection") {
      fireEvent.click(button("West"));
      expected = { ...starter, ids: ["option:1"] };
    } else if (carrier === "order") {
      const legacyOrder = template.id === "put-in-order";
      fireEvent.click(button("West"));
      if (!legacyOrder) fireEvent.click(button(/^Step 1 of 2/));
      fireEvent.click(button("North"));
      if (!legacyOrder) fireEvent.click(button(/^Step 2 of 2/));
      expected = { ...starter, operations: [{ kind: "order", objectIds: ["item:1", "item:0"] }] };
    } else {
      if (template.id === "sort-into-groups" || template.id === "build-the-model") {
        fireEvent.click(within(screen.getByRole("radiogroup", { name: "Marker" })).getByRole("radio", { name: "West" }));
      } else {
        fireEvent.click(button("Marker"));
        fireEvent.click(button("West"));
      }
      expected = { ...starter, operations: [{ kind: "place", objectId: "source:0", targetId: "zone:1" }] };
    }
    expect(button("Send").disabled).toBe(false);
    await act(async () => { button("Send").click(); });
    expect(save).toHaveBeenCalledWith(expect.objectContaining({ stepId: "s5", baseRevision: 2 }));
    expect(answer).toHaveBeenCalledWith(expect.anything(), modes[0], {
      work: { baseRevision: 3, binding: { planVersion: 8 }, value: expect.objectContaining({ parts: [expected] }) },
    });
  },
);
