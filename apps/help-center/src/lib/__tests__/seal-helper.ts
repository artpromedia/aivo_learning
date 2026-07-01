import * as jose from "jose";

/** Produce an `aivo_session`-shaped HS256 JWS for tests (payload nested under `s`). */
export async function sealForTest(data: unknown, secret: string): Promise<string> {
  const key = new TextEncoder().encode(secret);
  return new jose.SignJWT({ s: data as jose.JWTPayload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .sign(key);
}
