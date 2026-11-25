import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { sql } from "drizzle-orm";
import type { WorkforceContext } from "@aivo/security";
import { digest, first, reject, uuid, type Tx } from "./workforce-lifecycle.js";
import { validWorkforceClaims } from "./workforce-claims.js";

function endpoint(value: string | undefined) {
  if (!value) return reject(503, "action_verification_unconfigured");
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.hash)
    return reject(503, "action_verification_unconfigured");
  return url;
}

function settings() {
  const client = process.env.PLATFORM_SSO_CLIENT_ID;
  const acr = process.env.WORKFORCE_PHISHING_RESISTANT_ACR;
  if (!client || !acr) return reject(503, "action_verification_unconfigured");
  return {
    client,
    acr,
    issuer: process.env.PLATFORM_SSO_ISSUER,
    redirect: endpoint(process.env.WORKFORCE_ACTION_REDIRECT_URI).href,
    authorize: endpoint(process.env.PLATFORM_SSO_AUTHORIZE_URL),
  };
}

export async function beginActionVerification(
  tx: Tx,
  c: WorkforceContext,
  actionHash: unknown,
) {
  const hash = digest(actionHash);
  const { client, acr, authorize, redirect } = settings();
  const verifier = randomBytes(32).toString("base64url");
  const nonce = randomBytes(32).toString("base64url");
  await tx.execute(
    sql`DELETE FROM workforce_action_challenges WHERE expires_at <= clock_timestamp()`,
  );
  const open = await first(
    tx,
    sql`SELECT count(*) AS n FROM workforce_action_challenges WHERE session_id=${c.principal.sessionId}`,
  );
  if (Number(open.n) >= 8)
    return reject(429, "finish_or_expire_open_challenge");
  const row = await first(
    tx,
    sql`INSERT INTO workforce_action_challenges(session_id,assignment_id,epoch,action_hash,verifier,nonce)
    VALUES(${c.principal.sessionId},${c.assignment.id},${c.principal.epoch},${hash},${verifier},${nonce}) RETURNING state`,
  );
  for (const [key, value] of Object.entries({
    client_id: client,
    redirect_uri: redirect,
    response_type: "code",
    scope: "openid email",
    prompt: "login",
    max_age: "0",
    acr_values: acr,
    state: row.state,
    nonce,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  }))
    authorize.searchParams.set(key, value);
  return { state: row.state, authorizationUrl: authorize.href };
}

export async function finishActionVerification(
  tx: Tx,
  c: WorkforceContext,
  state: unknown,
  code: unknown,
) {
  const { client, acr, issuer, redirect } = settings();
  if (!issuer) return reject(503, "action_verification_unconfigured");
  endpoint(issuer);
  if (typeof code !== "string" || !code.length || code.length > 4096)
    return reject(422, "invalid_authorization_code");
  const challenge = await first(
    tx,
    sql`SELECT a.*,i.subject FROM workforce_action_challenges a
    JOIN workforce_identities i ON i.staff_id=${c.principal.staffId} AND i.enabled AND i.issuer=${issuer}
    WHERE a.state=${uuid(state)} AND a.session_id=${c.principal.sessionId} AND a.assignment_id=${c.assignment.id}
    AND a.epoch=${c.principal.epoch} AND a.expires_at>clock_timestamp() FOR UPDATE OF a`,
  );
  if (!challenge) return reject(403, "challenge_expired_or_changed");
  const body = new URLSearchParams({
    client_id: client,
    grant_type: "authorization_code",
    code,
    redirect_uri: redirect,
    code_verifier: challenge.verifier,
  });
  const headers = new Headers({ accept: "application/json" });
  const secret = process.env.PLATFORM_SSO_CLIENT_SECRET;
  if (secret && process.env.PLATFORM_SSO_CLIENT_AUTH === "client_secret_post")
    body.set("client_secret", secret);
  else if (secret)
    headers.set(
      "authorization",
      "Basic " + Buffer.from(client + ":" + secret).toString("base64"),
    );
  const token = await fetch(endpoint(process.env.PLATFORM_SSO_TOKEN_URL), {
    method: "POST",
    body,
    headers,
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!token.ok) return reject(403, "action_verification_failed");
  const { id_token } = await token.json();
  if (typeof id_token !== "string" || id_token.length > 32768)
    return reject(403, "action_verification_failed");
  const jwks = createRemoteJWKSet(endpoint(process.env.PLATFORM_SSO_JWKS_URL));
  const signed = await jwtVerify(id_token, jwks, {
    issuer,
    audience: client,
    algorithms: ["RS256", "ES256", "PS256"],
  }).catch(() => null);
  const now = Math.floor(Date.now() / 1000);
  if (
    !signed ||
    !validWorkforceClaims(signed.payload, challenge.nonce, client, acr, now) ||
    signed.payload.sub !== challenge.subject ||
    Number(signed.payload.auth_time) <
      Math.floor(new Date(challenge.issued_at).getTime() / 1000)
  )
    return reject(403, "fresh_workforce_factor_required");
  const receipt = await first(
    tx,
    sql`INSERT INTO workforce_stepups(staff_id,session_id,epoch,bound_hash,expires_at)
    SELECT ${c.principal.staffId},session_id,epoch,action_hash,least(expires_at,to_timestamp(${Number(signed.payload.exp)}))
    FROM workforce_action_challenges WHERE state=${challenge.state} AND expires_at>clock_timestamp() RETURNING id,expires_at`,
  );
  if (!receipt) return reject(410, "challenge_expired_or_changed");
  await tx.execute(
    sql`DELETE FROM workforce_action_challenges WHERE state=${challenge.state}`,
  );
  await tx.execute(
    sql`UPDATE workforce_sessions s SET mfa_at=greatest(b.authenticated_at,to_timestamp(${Number(signed.payload.auth_time)})) FROM sessions b WHERE s.id=${c.principal.sessionId} AND b.id=s.id`,
  );
  return {
    stepUpHandle: receipt.id,
    boundActionHash: challenge.action_hash,
    expiresAt: receipt.expires_at,
  };
}
