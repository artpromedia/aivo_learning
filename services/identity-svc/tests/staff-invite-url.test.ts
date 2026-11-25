import assert from "node:assert/strict";
import test from "node:test";
import { staffInviteUrl } from "../src/lib/staff-invite-url.js";

test("new and reissued district administrator mail stays on web; other roles keep their invite route", () => {
  const previous = process.env.WEB_BASE_URL;
  try {
    process.env.WEB_BASE_URL = "https://schools.example.invalid/";
    for (const role of ["DISTRICT_ADMIN", "district_admin", "SCHOOL_ADMIN", "TEACHER", "THERAPIST", "PARENT", "CAREGIVER", "SPED_LEAD", "NGO_ADMIN"]) {
      const link = new URL(staffInviteUrl(role, "aToken+with/special?characters"));
      assert.equal(link.origin, "https://schools.example.invalid");
      assert.equal(link.pathname, role.toUpperCase() === "DISTRICT_ADMIN" ? "/district-access" : "/accept-invite");
      assert.equal(link.searchParams.get("token"), "aToken+with/special?characters");
      assert.equal(link.searchParams.size, 1);
    }
  } finally {
    if (previous === undefined) delete process.env.WEB_BASE_URL;
    else process.env.WEB_BASE_URL = previous;
  }
});
