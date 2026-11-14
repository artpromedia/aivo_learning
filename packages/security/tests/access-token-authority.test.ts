/**
 * R7: verifyJWT consults the installed access-token authority check.
 *
 *  - only for access-token verification (never for `tokenUse: "exchange"`),
 *  - only after the signature, issuer and token-family checks (a refused
 *    family never reaches the store),
 *  - a throw from the check refuses the token,
 *  - in-place claim narrowing (availableRoles) is what the caller receives,
 *  - the restore function returned by the install puts the previous check
 *    back, so installations can be scoped.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  signJWT,
  verifyJWT,
  installAccessTokenAuthority,
  accessTokenAuthorityInstalled,
} from "../src/index.js";

test("no installed check: signature-only behavior", async () => {
  assert.equal(accessTokenAuthorityInstalled(), false);
  const token = await signJWT({ sub: "u1", role: "PARENT", token_use: "access" } as never);
  const claims = await verifyJWT<{ sub: string }>(token);
  assert.equal(claims.sub, "u1");
});

test("the installed check sees every access token and a throw refuses it", async () => {
  const seen: unknown[] = [];
  const restore = installAccessTokenAuthority(async (payload) => {
    seen.push(payload.sub);
    if (payload.sub === "revoked") throw new Error("revoked");
  });
  try {
    assert.equal(accessTokenAuthorityInstalled(), true);
    const ok = await signJWT({ sub: "live", role: "PARENT", token_use: "access" } as never);
    assert.equal((await verifyJWT<{ sub: string }>(ok)).sub, "live");
    const bad = await signJWT({ sub: "revoked", role: "PARENT", token_use: "access" } as never);
    await assert.rejects(verifyJWT(bad), /revoked/);
    assert.deepEqual(seen, ["live", "revoked"]);
  } finally {
    restore();
  }
  assert.equal(accessTokenAuthorityInstalled(), false);
});

test("exchange verifications and refused token families never reach the check", async () => {
  let calls = 0;
  const restore = installAccessTokenAuthority(async () => {
    calls += 1;
  });
  try {
    const stepUp = await signJWT({ sub: "u1", purpose: "step-up", token_use: "step_up" } as never);
    await verifyJWT(stepUp, { tokenUse: "exchange" });
    await assert.rejects(verifyJWT(stepUp), /not an access token/);
    const refresh = await signJWT({ sub: "u1", token_use: "refresh" } as never);
    await assert.rejects(verifyJWT(refresh), /not an access token/);
    assert.equal(calls, 0);
  } finally {
    restore();
  }
});

test("claims the check narrows in place are what the caller receives", async () => {
  const restore = installAccessTokenAuthority(async (payload) => {
    payload.availableRoles = (payload.availableRoles as string[]).filter((r) => r !== "TEACHER");
  });
  try {
    const token = await signJWT({
      sub: "u1",
      role: "PARENT",
      availableRoles: ["PARENT", "TEACHER"],
      token_use: "access",
    } as never);
    const claims = await verifyJWT<{ availableRoles: string[] }>(token);
    assert.deepEqual(claims.availableRoles, ["PARENT"]);
  } finally {
    restore();
  }
});

test("a store outage inside the check fails the verification closed", async () => {
  const restore = installAccessTokenAuthority(async () => {
    throw new Error("connect ECONNREFUSED");
  });
  try {
    const token = await signJWT({ sub: "u1", role: "PARENT", token_use: "access" } as never);
    await assert.rejects(verifyJWT(token), /ECONNREFUSED/);
  } finally {
    restore();
  }
});

test("restore puts the previously installed check back", async () => {
  const outer = async () => {
    throw new Error("outer");
  };
  const restoreOuter = installAccessTokenAuthority(outer);
  const restoreInner = installAccessTokenAuthority(async () => {});
  try {
    const token = await signJWT({ sub: "u1", role: "PARENT", token_use: "access" } as never);
    await verifyJWT(token);
    restoreInner();
    await assert.rejects(verifyJWT(token), /outer/);
  } finally {
    restoreOuter();
  }
  assert.equal(accessTokenAuthorityInstalled(), false);
});
