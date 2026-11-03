// @vitest-environment jsdom
/**
 * The "Jump to…" trigger is icon-only below md, so its accessible name must
 * come from the catalog (`admin.jump.triggerLabel`), never from the visually
 * hidden label. The name starts with the visible md+ label (WCAG 2.5.3 label in
 * name) in every shipped locale.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import ar from "../../../messages/ar.json";
import de from "../../../messages/de.json";
import en from "../../../messages/en.json";
import es from "../../../messages/es.json";
import fr from "../../../messages/fr.json";
import hi from "../../../messages/hi.json";
import ja from "../../../messages/ja.json";
import ko from "../../../messages/ko.json";
import pt from "../../../messages/pt.json";
import zh from "../../../messages/zh.json";

const CATALOGS = { ar, de, en, es, fr, hi, ja, ko, pt, zh } as Record<string, Record<string, unknown>>;
const LOCALE = { value: "en" };

const lookup = (path: string): unknown =>
  path
    .split(".")
    .reduce<unknown>(
      (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
      CATALOGS[LOCALE.value],
    );

vi.mock("next-intl", () => ({
  useLocale: () => LOCALE.value,
  useTranslations: (ns?: string) => (key: string) => {
    const full = ns ? `${ns}.${key}` : key;
    const raw = lookup(full);
    if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full} (${LOCALE.value})`);
    return raw;
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/api", () => ({}));
vi.mock("@/lib/api/school-learners", () => ({ listSchoolLearners: vi.fn(), EMPTY_LEARNER_QUERY: {} }));

import { AdminJumpPalette } from "./AdminJumpPalette";

const jump = (locale: string) => (CATALOGS[locale].admin as { jump: Record<string, string> }).jump;

afterEach(() => {
  cleanup();
  LOCALE.value = "en";
});

describe("AdminJumpPalette trigger", () => {
  it("is named by admin.jump.triggerLabel, not by the label hidden below md", () => {
    render(<AdminJumpPalette role="school_admin" schoolId="sch-1" />);
    const trigger = screen.getByRole("button", { name: "Jump to… (open search)" });
    expect(trigger.getAttribute("aria-label")).toBe(jump("en").triggerLabel);
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("is icon-only with a fixed 44px target below md and keeps the labelled pill from md", () => {
    render(<AdminJumpPalette role="district_admin" />);
    const trigger = screen.getByRole("button", { name: jump("en").triggerLabel });
    const classes = trigger.className.split(/\s+/);
    expect(classes).toEqual(
      expect.arrayContaining(["size-11", "shrink-0", "md:size-auto", "md:shrink"]),
    );
    expect(classes).not.toContain("shrink");
    expect(classes.some((c) => c.includes("ring-primary"))).toBe(false);
    expect(classes).toEqual(
      expect.arrayContaining(["focus-visible:outline-2", "focus-visible:outline-action"]),
    );
    const icon = trigger.querySelector("svg");
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    expect(icon?.getAttribute("class")).toContain("lucide-search");
    const label = [...trigger.querySelectorAll("span")].find((el) => el.textContent === jump("en").trigger);
    expect(label?.className.split(/\s+/)).toEqual(["hidden", "md:inline"]);
  });

  it.each(Object.keys(CATALOGS))("%s: the accessible name is translated and starts with the visible label", (locale) => {
    LOCALE.value = locale;
    const { trigger, triggerLabel } = jump(locale);
    expect(triggerLabel, `${locale} admin.jump.triggerLabel`).toBeTruthy();
    expect(triggerLabel.startsWith(trigger)).toBe(true);
    if (locale !== "en") expect(triggerLabel).not.toBe(jump("en").triggerLabel);
    render(<AdminJumpPalette role="sped_lead" />);
    expect(screen.getByRole("button", { name: triggerLabel })).toBeTruthy();
  });
});
