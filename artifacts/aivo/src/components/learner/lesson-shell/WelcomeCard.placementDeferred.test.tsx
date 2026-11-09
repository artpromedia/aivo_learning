// @vitest-environment jsdom
/**
 * Onboarding decision 5 (docs/onboarding/dob-grade-wire-contract.md): a
 * placement-deferred prepare serves the lesson, and the welcome card shows a
 * light note with NO grade label. Absent the flag, nothing renders.
 */
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { renderWithIntl, messagesFor, WEB_LOCALES, type IntlRender } from "@/test/render-with-intl";
import type { ClientLesson, TutorShellIdentity } from "@aivo/lesson-shell";

import { WelcomeCard } from "./WelcomeCard";

const lesson = {
  title: "Counting on",
  objective: "Count up from a number.",
  already: [],
  byEnd: "Count on from any number.",
  why: "It makes adding faster.",
} as unknown as ClientLesson;

const tutor = {
  slug: "math",
  name: "Nova",
  emoji: "✨",
  subject: "math",
  color: "#7C3AED",
  tint: "#F3E8FF",
  border: "#DDD6FE",
} as unknown as TutorShellIdentity;

let view: IntlRender | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

const props = {
  lesson,
  renderProfile: null,
  tutor,
  busy: false,
  onStart: () => {},
  onNotToday: () => {},
};

describe("WelcomeCard — placement deferred note", () => {
  it("shows the light note, with no grade label anywhere", async () => {
    view = await renderWithIntl(<WelcomeCard {...props} placementDeferred />);
    const note = view.container.querySelector('[data-testid="placement-deferred-note"]');
    expect(note).not.toBeNull();
    expect(note!.textContent).toContain("just-right level");
    expect(view.container.textContent).not.toMatch(/Grade \d/);
    expect(view.intlErrors).toEqual([]);
  });

  it("renders nothing extra when placement was not deferred", async () => {
    view = await renderWithIntl(<WelcomeCard {...props} />);
    expect(view.container.querySelector('[data-testid="placement-deferred-note"]')).toBeNull();
  });

  it.each(WEB_LOCALES)("renders the note with no missing copy in %s", async (locale) => {
    view = await renderWithIntl(<WelcomeCard {...props} placementDeferred />, {
      locale,
      messages: await messagesFor(locale),
    });
    expect(view.intlErrors).toEqual([]);
  });
});
