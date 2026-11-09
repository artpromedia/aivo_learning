// @vitest-environment jsdom
/**
 * The /learner/pin route (design handoff D11, board 4f).
 *
 * This page is thin on purpose, so the things worth pinning are the route's
 * properties rather than its markup:
 *  1. IT RENDERS FOR NOBODY. The gate is the screen an anonymous visitor sees,
 *     which is why it lives OUTSIDE the (app) route group; a signed-in visitor
 *     is sent to their own home instead.
 *  2. IT SHOWS LEARNERS, NOT ADULTS. Only the device registry's id, name and
 *     initials reach the picker: no email, no adult identifier.
 *  3. NO HARDCODED ENGLISH, including the logo's alt text.
 */

import { describe, it, expect, beforeEach, vi } from "vitest";
import * as React from "react";

const redirect = vi.fn((to: string) => {
  throw new Error(`REDIRECT:${to}`);
});
vi.mock("next/navigation", () => ({ redirect: (to: string) => redirect(to) }));

const currentUser = vi.fn<() => Promise<{ role: string } | null>>();
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: () => currentUser() }));

vi.mock("@/server/db/client", () => ({ getDb: async () => ({}) }));

const deviceProfiles = vi.fn();
vi.mock("@/server/auth/device-learner-profiles", () => ({
  resolveDeviceProfiles: () => deviceProfiles(),
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async (ns?: string) => (key: string) => `${ns ? `${ns}.` : ""}${key}`,
}));
vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string) => `${ns ? `${ns}.` : ""}${key}`,
}));

// The form is a client component with its own suite; the server action it
// imports must not be pulled into this module graph.
vi.mock("@/lib/auth/actions", () => ({ signInLearner: vi.fn() }));

import { LearnerProfileForm } from "@/components/auth/LearnerProfileForm";
import { AivoLogo } from "@/components/brand/AivoLogo";
import LearnerPinPage from "../page";

interface Node {
  type: unknown;
  props: Record<string, unknown>;
}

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

beforeEach(() => {
  redirect.mockClear();
  currentUser.mockReset().mockResolvedValue(null);
  deviceProfiles.mockReset().mockResolvedValue({
    profiles: [
      { id: "learner-maya", name: "Maya", initials: "M", email: "adult@example.com" },
      { id: "learner-dev", name: "Dev", initials: "D", email: "adult@example.com" },
    ],
  });
});

describe("/learner/pin", () => {
  it("renders the gate for an anonymous visitor", async () => {
    const all = nodes(await LearnerPinPage());
    expect(redirect).not.toHaveBeenCalled();
    expect(all.some((n) => n.type === LearnerProfileForm)).toBe(true);
    expect(all.some((n) => n.type === "main")).toBe(true);
  });

  it("sends a signed-in visitor to their own home rather than the gate", async () => {
    currentUser.mockResolvedValue({ role: "parent" });
    await expect(LearnerPinPage()).rejects.toThrow(/^REDIRECT:/);
    expect(redirect).toHaveBeenCalledTimes(1);
  });

  it("passes learner names and nothing else about the adults on the device", async () => {
    const all = nodes(await LearnerPinPage());
    const form = all.find((n) => n.type === LearnerProfileForm)!;
    expect(form.props.profiles).toEqual([
      { id: "learner-maya", name: "Maya", initials: "M" },
      { id: "learner-dev", name: "Dev", initials: "D" },
    ]);
    expect(JSON.stringify(form.props.profiles)).not.toContain("@");
  });

  it("takes the logo's alt text from a key", async () => {
    expect(nodes(await LearnerPinPage()).some((n) => n.type === AivoLogo)).toBe(true);
    const img = nodes(AivoLogo({})).find((n) => n.type === "img")!;
    expect(img.props.alt).toBe("brand.logoAlt");
  });
});
