"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Role } from "@/lib/contracts/types";
import { MOCK_USERS, ROLE_DEFAULT_USER } from "./users";
import { roleHome } from "./roles";
import { SESSION_COOKIE } from "./session";

const IMPERSONATOR_COOKIE = "aivo_impersonator";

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
  store.delete(IMPERSONATOR_COOKIE);
  redirect("/signin");
}

/** Admin "Login as" — become the target user, remembering the admin session so it can be restored. */
export async function impersonateAction(formData: FormData) {
  const targetId = String(formData.get("userId") ?? "");
  const target = MOCK_USERS[targetId];
  if (!target) return;
  const store = await cookies();
  const current = store.get(SESSION_COOKIE)?.value;
  if (current) {
    store.set(IMPERSONATOR_COOKIE, current, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 });
  }
  await setSession(target.id, target.role);
  redirect(roleHome(target.role));
}

/** Return to the original admin session after impersonating. */
export async function stopImpersonationAction() {
  const store = await cookies();
  const original = store.get(IMPERSONATOR_COOKIE)?.value;
  store.delete(IMPERSONATOR_COOKIE);
  if (original) {
    store.set(SESSION_COOKIE, original, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  }
  redirect(roleHome("platform_admin"));
}
