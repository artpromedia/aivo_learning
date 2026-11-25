import { describe, it, expect } from "vitest";
import { districtInvitePath, districtInviteReturn, knownDistrictReturn } from "../district-invite-link";
import { APP_LINK_PATH_PREFIXES } from "../../../app/.well-known/app-links";

const token = "a-Z_09" + "x".repeat(37);
const invite = "/district-access?token=" + token;
describe("district administrator browser invitation", () => {
  it("uses a route outside the native app link list", () => {
    expect(districtInvitePath(token)).toBe(invite);
    expect(APP_LINK_PATH_PREFIXES.some(prefix => invite.startsWith(prefix))).toBe(false);
    expect(APP_LINK_PATH_PREFIXES).toContain("/accept-invite");
  });
  it("rejects malformed, repeated, or external district invite return destinations", () => {
    expect(districtInviteReturn(invite)).toBe(invite);
    for (const candidate of [null, [], "/district-access", "https://www.example.org" + invite,
      "/" + invite, invite + "&token=" + token, invite + "&next=/parent", invite + "#test",
      invite.slice(0, -1) + "\n", invite.slice(0, -1) + "%", invite.slice(0, -2)]) {
      expect(districtInviteReturn(candidate)).toBeNull();
    }
  });
  it("recognizes only browser-only district returns for the auth store prompt", () => {
    for (const path of [invite, "/admin/district", "/admin/district/launch/da2"]) {
      expect(knownDistrictReturn(path)).toBe(true);
    }
    for (const path of ["/admin/school", "/teacher", "/accept-invite?token=" + token,
      "/admin/districts", "/admin/district/../school", "/admin/district/\n", null]) {
      expect(knownDistrictReturn(path)).toBe(false);
    }
  });
});
