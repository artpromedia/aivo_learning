import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeJwtPayload, availableRolesFromToken } from "../jwt.ts";

/** Build an unsigned JWT (header.payload.signature) for decode tests. */
function jwt(payload: Record<string, unknown>): string {
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
  return `${b64({ alg: "none", typ: "JWT" })}.${b64(payload)}.sig`;
}

test("decodeJwtPayload returns the claims object", () => {
  const p = decodeJwtPayload(jwt({ sub: "u1", role: "parent", availableRoles: ["parent", "teacher"] }));
  assert.equal(p?.sub, "u1");
  assert.equal(p?.role, "parent");
});

test("decodeJwtPayload returns null for malformed tokens", () => {
  assert.equal(decodeJwtPayload(""), null);
  assert.equal(decodeJwtPayload("not-a-jwt"), null);
  assert.equal(decodeJwtPayload("a.b"), null); // payload "b" is not valid base64 JSON
});

test("availableRolesFromToken extracts the multi-role claim", () => {
  assert.deepEqual(availableRolesFromToken(jwt({ availableRoles: ["parent", "teacher"] })), ["parent", "teacher"]);
});

test("availableRolesFromToken is empty when the claim is absent or malformed", () => {
  assert.deepEqual(availableRolesFromToken(jwt({ role: "parent" })), []);
  assert.deepEqual(availableRolesFromToken(jwt({ availableRoles: "parent" })), []); // not an array
  assert.deepEqual(availableRolesFromToken(""), []);
});

test("availableRolesFromToken drops non-string entries", () => {
  assert.deepEqual(availableRolesFromToken(jwt({ availableRoles: ["parent", 5, null, "teacher"] })), ["parent", "teacher"]);
});
