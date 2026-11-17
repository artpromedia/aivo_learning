/**
 * /signin/learner session guard. The context chooser's learner tile
 * ("Continue to the learner sign-in") sends a signed-in parent here to hand
 * the device to a learner at the tile + PIN gate, so an adult session must be
 * served the page. Only a signed-in learner is redirected forward.
 */
import { describe, it, expect, beforeEach, vi } from "vitest";

const session = vi.hoisted(() => ({ user: null as { role: string } | null }));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    const e = new Error("NEXT_REDIRECT") as Error & { digest?: string };
    e.digest = `NEXT_REDIRECT;replace;${url}`;
    throw e;
  },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: async () => session.user,
}));
vi.mock("@/server/db/client", () => ({ getDb: async () => ({}) }));
vi.mock("@/server/auth/device-learner-profiles", () => ({
  resolveDeviceProfiles: async () => ({ profiles: [] }),
}));
vi.mock("@/components/auth/AuthShell", () => ({ AuthAside: () => null }));
vi.mock("@/components/auth/InnerAuthShell", () => ({
  InnerAuthShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/components/auth/AuthAdultLearnerToggle", () => ({ AuthAdultLearnerToggle: () => null }));
vi.mock("@/components/auth/LearnerProfileForm", () => ({ LearnerProfileForm: () => null }));
vi.mock("@/components/brand/AivoLogo", () => ({ AivoLogo: () => null }));

import LearnerSigninPage from "../page";

async function redirectTargetOf(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (e) {
    const digest = (e as { digest?: string }).digest ?? "";
    if (!digest.startsWith("NEXT_REDIRECT")) throw e;
    return digest.split(";")[2] ?? "";
  }
}

beforeEach(() => {
  session.user = null;
});

describe("/signin/learner session guard", () => {
  it("renders for a signed-out visitor", async () => {
    expect(await redirectTargetOf(() => LearnerSigninPage())).toBeNull();
  });

  it.each(["parent", "caregiver", "teacher", "therapist", "school_admin"])(
    "renders for a signed-in %s (the chooser hands the device to a learner here)",
    async (role) => {
      session.user = { role };
      expect(await redirectTargetOf(() => LearnerSigninPage())).toBeNull();
    },
  );

  it("redirects a signed-in learner to the learner home", async () => {
    session.user = { role: "learner" };
    expect(await redirectTargetOf(() => LearnerSigninPage())).toBe("/learner");
  });
});
