// @vitest-environment jsdom
/**
 * The learner exit screen (design handoff D11, board 4g).
 *
 * The locks this file holds:
 *  1. THE CTA SAYS IT ENDS THE LEARNER SESSION. A screen-reader user tabbing
 *     to the control hears the button and nothing else, so "sign out" or
 *     "switch" is not enough: the words have to name what ends.
 *  2. SESSION-ONLY CHOICES DO NOT SURVIVE THE SESSION. "Just for today" is a
 *     promise kept here, at the one screen that is both the adult release and
 *     the learner sign-out.
 *  3. NO HARDCODED ENGLISH, and no em-dash in the copy this screen ships.
 */

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

/**
 * The EN values this slice ships as its i18n fragment (d11-session.json). The
 * merge agent lands them in messages/en.json; asserting them here keeps the
 * copy rules on the words themselves, not only on the key wiring.
 */
const EN: Record<string, string> = {
  "auth.learner.adultOnly": "Grown-ups only",
  "auth.learner.exitBody":
    "This ends the learner session and returns to the adult sign-in. Learner work saves as it happens.",
  "auth.learner.exitCta": "End learner session",
  "auth.learner.exitBack": "Back to learning",
};

let translate: (full: string) => string = (full) => full;

vi.mock("next-intl/server", () => ({
  getTranslations: async (ns?: string) => (key: string) => translate(`${ns ? `${ns}.` : ""}${key}`),
}));

const signOut = vi.fn();
vi.mock("@/lib/auth/actions", () => ({
  signOutAction: () => signOut(),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { SignOutForm } from "@/components/auth/SignOutForm";
import { SessionEndCleanup } from "@/components/learner/setup/SessionEndCleanup";
import {
  SESSION_PREFS_KEY,
  SESSION_PREFS_SCHEMA_VERSION,
  localDay,
} from "@/components/learner/setup/sessionPrefs";
import LearnerExitPage from "../page";

interface Node {
  type: unknown;
  props: Record<string, unknown>;
}

/** Every element in the tree the page returns, flattened. */
function nodes(tree: React.ReactNode, out: Node[] = []): Node[] {
  if (tree == null || typeof tree === "boolean") return out;
  if (Array.isArray(tree)) {
    for (const child of tree) nodes(child, out);
    return out;
  }
  if (typeof tree === "object" && "type" in (tree as object)) {
    const el = tree as unknown as Node;
    out.push(el);
    nodes((el.props as { children?: React.ReactNode }).children, out);
  }
  return out;
}

/** Every literal string the tree renders. */
function strings(tree: React.ReactNode, out: string[] = []): string[] {
  if (tree == null || typeof tree === "boolean") return out;
  if (typeof tree === "string") {
    if (tree.trim()) out.push(tree.trim());
    return out;
  }
  if (typeof tree === "number") return out;
  if (Array.isArray(tree)) {
    for (const child of tree) strings(child, out);
    return out;
  }
  if (typeof tree === "object" && "props" in (tree as object)) {
    const props = (tree as unknown as Node).props;
    strings(props.children as React.ReactNode, out);
  }
  return out;
}

const byTag = (all: Node[], tag: string) => all.filter((n) => n.type === tag);

beforeEach(() => {
  translate = (full) => full;
  signOut.mockReset();
  window.localStorage.clear();
});

describe("learner exit screen", () => {
  it("labels the CTA as ending the learner session, not as a generic sign-out", async () => {
    translate = (full) => EN[full] ?? full;
    const all = nodes(await LearnerExitPage());

    const signOutForm = all.find((n) => n.type === SignOutForm);
    expect(signOutForm).toBeDefined();
    // The button really does end the session: the form runs the sign-out action.
    const form = SignOutForm(signOutForm!.props as Parameters<typeof SignOutForm>[0]) as unknown as Node;
    expect(form.type).toBe("form");
    expect(form.props.action).toBeTypeOf("function");

    const cta = byTag(all, "button").find((b) => b.props.type === "submit")!;
    const label = strings(cta.props.children as React.ReactNode).join(" ");
    expect(label).toBe(EN["auth.learner.exitCta"]);
    expect(label.toLowerCase()).toContain("end");
    expect(label.toLowerCase()).toContain("learner session");
    expect(label.toLowerCase()).not.toContain("sign out");

    // Both learner controls use the 64 px target (Tailwind spacing 16).
    expect(String(cta.props.className).split(/\s+/)).toContain("min-h-16");
    const back = all.find((n) => n.props.href === "/learner")!;
    expect(back).toBeDefined();
    expect(String(back.props.className).split(/\s+/)).toContain("min-h-16");
  });

  it("says what happens to the work without claiming a sync it cannot see", async () => {
    translate = (full) => EN[full] ?? full;
    const body = strings(await LearnerExitPage()).join(" ");
    expect(body).toContain(EN["auth.learner.exitBody"]);
    // No fabricated "already sent / already synced" confirmation.
    expect(body.toLowerCase()).not.toContain("synced");
    expect(body.toLowerCase()).not.toContain("already saved");
  });

  it("clears the session-only choices on arrival", async () => {
    const all = nodes(await LearnerExitPage());
    expect(all.some((n) => n.type === SessionEndCleanup)).toBe(true);
  });

  it("renders nothing but key paths and decorative glyphs", async () => {
    const literals = strings(await LearnerExitPage());
    const allowed = new Set(["🔑", "←"]);
    for (const value of literals) {
      if (allowed.has(value)) continue;
      expect(value).toMatch(/^auth\.learner\./);
    }
  });

  it("ships no em-dash in its copy", () => {
    for (const value of Object.values(EN)) expect(value).not.toContain("—");
  });
});

describe("session-only choices at session end", () => {
  let root: Root | null = null;
  let host: HTMLElement;

  afterEach(() => {
    if (root) act(() => root!.unmount());
    root = null;
    host?.remove();
  });

  it("drops the stored record so a choice cannot survive the session", () => {
    window.localStorage.setItem(
      SESSION_PREFS_KEY,
      JSON.stringify({
        schemaVersion: SESSION_PREFS_SCHEMA_VERSION,
        learnerId: "learner-maya",
        day: localDay(),
        prefs: { reducedMotion: true },
      }),
    );
    expect(window.localStorage.getItem(SESSION_PREFS_KEY)).not.toBeNull();

    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => {
      root!.render(<SessionEndCleanup />);
    });

    expect(window.localStorage.getItem(SESSION_PREFS_KEY)).toBeNull();
  });
});
