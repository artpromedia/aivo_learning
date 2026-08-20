/**
 * profileFromClerkUser — verified-only projection of the Clerk Backend API
 * user object (src/lib/clerk/client.ts). This is the contract the account
 * resolution hierarchy stands on: an identifier that is merely PRESENT on a
 * Clerk account (unverified, or missing its verification object entirely)
 * must never enter verifiedEmails/verifiedPhones.
 *
 * Pure unit tests: no DB, no network, no env.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { User } from "@clerk/backend";
import { profileFromClerkUser } from "../src/lib/clerk/client.js";

/** Minimal Clerk User shape — only the fields profileFromClerkUser reads. */
function clerkUser(over: Record<string, unknown> = {}): User {
  return {
    id: "user_2xclientfixture01",
    emailAddresses: [],
    phoneNumbers: [],
    primaryEmailAddressId: null,
    primaryPhoneNumberId: null,
    firstName: null,
    lastName: null,
    imageUrl: null,
    externalId: null,
    ...over,
  } as unknown as User;
}

const email = (id: string, emailAddress: string, verification: unknown) => ({
  id,
  emailAddress,
  verification,
});
const phone = (id: string, phoneNumber: string, verification: unknown) => ({
  id,
  phoneNumber,
  verification,
});

test("emails: only verification.status 'verified' survives; values are normalized", () => {
  const profile = profileFromClerkUser(
    clerkUser({
      emailAddresses: [
        email("idn_em_ver", "  Casey.Parent@Example.COM ", { status: "verified" }),
        email("idn_em_unv", "unverified@example.com", { status: "unverified" }),
        email("idn_em_none", "no-verification@example.com", undefined),
        email("idn_em_null", "null-verification@example.com", null),
      ],
    }),
  );
  // Trimmed + lowercased, and ONLY the verified address.
  assert.deepEqual(profile.verifiedEmails, ["casey.parent@example.com"]);
  // No primaryEmailAddressId → first verified address stands in.
  assert.equal(profile.primaryEmail, "casey.parent@example.com");
  // identifierIds carries verified identifiers only.
  assert.deepEqual(profile.identifierIds, { "casey.parent@example.com": "idn_em_ver" });
});

test("phones: only verified numbers survive; unverified/missing verification never appear", () => {
  const profile = profileFromClerkUser(
    clerkUser({
      phoneNumbers: [
        phone("idn_ph_ver", "+15550001111", { status: "verified" }),
        phone("idn_ph_unv", "+15550002222", { status: "unverified" }),
        phone("idn_ph_none", "+15550003333", undefined),
      ],
    }),
  );
  assert.deepEqual(profile.verifiedPhones, ["+15550001111"]);
  assert.equal(profile.primaryPhone, "+15550001111");
  assert.deepEqual(profile.identifierIds, { "+15550001111": "idn_ph_ver" });
});

test("primaryEmail: verified primary wins and sorts first; unverified primary falls back; none → null", () => {
  // Primary id points at a VERIFIED address → chosen, and ordered first.
  const chosen = profileFromClerkUser(
    clerkUser({
      emailAddresses: [
        email("idn_a", "a@example.com", { status: "verified" }),
        email("idn_b", "b@example.com", { status: "verified" }),
      ],
      primaryEmailAddressId: "idn_b",
    }),
  );
  assert.equal(chosen.primaryEmail, "b@example.com");
  assert.deepEqual(chosen.verifiedEmails, ["b@example.com", "a@example.com"], "primary-first");

  // Primary id points at an UNVERIFIED address → never selected; the first
  // verified address stands in and the unverified one stays invisible.
  const fallback = profileFromClerkUser(
    clerkUser({
      emailAddresses: [
        email("idn_unv", "unverified-primary@example.com", { status: "unverified" }),
        email("idn_ver", "verified@example.com", { status: "verified" }),
      ],
      primaryEmailAddressId: "idn_unv",
    }),
  );
  assert.equal(fallback.primaryEmail, "verified@example.com");
  assert.deepEqual(fallback.verifiedEmails, ["verified@example.com"]);

  // No addresses at all → null, empty sets.
  const none = profileFromClerkUser(clerkUser());
  assert.equal(none.primaryEmail, null);
  assert.deepEqual(none.verifiedEmails, []);
  assert.deepEqual(none.identifierIds, {});
});

test("primaryPhone: verified primary wins and sorts first", () => {
  const profile = profileFromClerkUser(
    clerkUser({
      phoneNumbers: [
        phone("idn_p1", "+15550001111", { status: "verified" }),
        phone("idn_p2", "+15550002222", { status: "verified" }),
      ],
      primaryPhoneNumberId: "idn_p2",
    }),
  );
  assert.equal(profile.primaryPhone, "+15550002222");
  assert.deepEqual(profile.verifiedPhones, ["+15550002222", "+15550001111"], "primary-first");
});

test("externalId passes through untouched; absent → null; clerkUserId mirrors u.id", () => {
  const withExternal = profileFromClerkUser(
    clerkUser({ externalId: "3f6f0f64-9a5e-4d7e-8a53-0a4f3e2d1c0b" }),
  );
  assert.equal(withExternal.externalId, "3f6f0f64-9a5e-4d7e-8a53-0a4f3e2d1c0b");
  assert.equal(withExternal.clerkUserId, "user_2xclientfixture01");

  const without = profileFromClerkUser(clerkUser({ externalId: undefined }));
  assert.equal(without.externalId, null);
});
