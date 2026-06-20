"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@/lib/contracts/types";
import { MOCK_USERS, ROLE_DEFAULT_USER } from "./users";
import { roleHome } from "./roles";
import { SESSION_COOKIE } from "./session";

const VALID_ROLES = new Set<Role>([
  "parent",
  "caregiver",
  "teacher",
  "therapist",
  "learner",
  "platform_admin",
  "district_admin",
  "school_admin",
]);

async function setSession(userId: string, role: Role) {
  const store = await cookies();
  const value = Buffer.from(JSON.stringify({ userId, role })).toString("base64");
  store.set(SESSION_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

/** Sign in as a role (adult grid + admin) → that role's app. */
export async function signInWithRole(formData: FormData) {
  const requested = String(formData.get("role") ?? "") as Role;
  const role: Role = VALID_ROLES.has(requested) ? requested : "parent";
  await setSession(ROLE_DEFAULT_USER[role], role);
  redirect(roleHome(role));
}

/** Learner profile + PIN sign-in → the learner stage. */
export async function signInLearner(formData: FormData) {
  const profileId = String(formData.get("profileId") ?? "noah");
  const userId = MOCK_USERS[profileId] ? profileId : "noah";
  await setSession(userId, "learner");
  redirect("/learner");
}

export async function signOutAction() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/signin");
}
