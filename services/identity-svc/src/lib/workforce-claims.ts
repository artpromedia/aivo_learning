import { createHash } from "node:crypto";

export function validWorkforceClaims(claims: Record<string,unknown>, nonce: string, client: string, acr: string, now: number): boolean {
  const { auth_time: time, sub, email, aud, azp } = claims;
  return Boolean(acr && claims.acr === acr && typeof nonce === "string" && nonce.length >= 16 &&
    nonce === claims.nonce && typeof sub === "string" && sub.trim().length>0 && sub.length<=255 &&
    typeof email === "string" && email.includes("@") && claims.email_verified === true &&
    (aud === client || (Array.isArray(aud) && aud.includes(client) && azp===client)) &&
    (azp===undefined || azp===client) && typeof time==="number" && Number.isInteger(time) &&
    time<=now && now-time<300 && typeof claims.exp==="number" && claims.exp>now);
}

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value==="object") {
    return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,stable(v)]));
  }
  return value;
}
export const intentHash = (value: unknown): string =>
  createHash("sha256").update(JSON.stringify(stable(value))).digest("hex");

export function strongStepUp(proof: Record<string,unknown>, actor: string, sid: string, scope: string, now: number): boolean {
  return proof.purpose==="step-up" && proof.token_use==="step_up" && proof.factor==="webauthn" &&
    proof.sub===actor && proof.sid===sid && proof.scope===scope &&
    typeof proof.jti==="string" && proof.jti.length>0 && typeof proof.iat==="number" && proof.iat<=now &&
    now-proof.iat<300 && typeof proof.exp==="number" && proof.exp>now;
}

export class WorkforceRefusal extends Error {
  constructor(public readonly status: number, public readonly code: string) { super(code); }
}
