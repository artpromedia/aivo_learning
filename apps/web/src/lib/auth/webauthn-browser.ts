/**
 * Dependency-free browser helpers for the WebAuthn (passkey) login ceremony.
 *
 * Wire-format contract (identity-svc uses @simplewebauthn/server v11):
 *  - The OPTIONS payload from POST /api/auth/mfa/webauthn/login/options is a
 *    `PublicKeyCredentialRequestOptionsJSON`: `challenge` and every
 *    `allowCredentials[].id` are base64url STRINGS, but the browser's
 *    `navigator.credentials.get()` wants raw `ArrayBuffer`s — that decoding is
 *    `prepareRequestOptions`.
 *  - The VERIFY payload for POST /api/auth/mfa/webauthn/login/verify must be
 *    the `AuthenticationResponseJSON` shape `verifyAuthenticationResponse`
 *    expects: `{ id, rawId, type, response: { clientDataJSON,
 *    authenticatorData, signature, userHandle }, clientExtensionResults,
 *    authenticatorAttachment }` with every binary field re-encoded as a
 *    base64url string (`userHandle` may be null) — that encoding is
 *    `serializeAssertion`.
 *
 * No npm deps: base64url is done with atob/btoa so this stays a tiny client
 * chunk and unit-tests in plain Node (≥16 ships both globals).
 */

/** Decode a base64url string (no padding required) into an ArrayBuffer. */
export function base64urlToBuffer(base64url: string): ArrayBuffer {
  const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

/** Encode an ArrayBuffer (or view) as an unpadded base64url string. */
export function bufferToBase64url(buffer: ArrayBuffer | ArrayBufferView): string {
  const bytes =
    buffer instanceof ArrayBuffer
      ? new Uint8Array(buffer)
      : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * The JSON options identity-svc returns (simplewebauthn
 * `PublicKeyCredentialRequestOptionsJSON`) — binary fields as base64url strings.
 */
export interface WebauthnRequestOptionsJSON {
  challenge: string;
  timeout?: number;
  rpId?: string;
  allowCredentials?: Array<{ id: string; type?: string; transports?: string[] }>;
  userVerification?: UserVerificationRequirement;
  extensions?: Record<string, unknown>;
}

/**
 * Convert the server's JSON request options into the binary
 * `PublicKeyCredentialRequestOptions` that `navigator.credentials.get({
 * publicKey })` requires: `challenge` and each `allowCredentials[].id` become
 * ArrayBuffers; everything else passes through untouched.
 */
export function prepareRequestOptions(
  optionsJSON: WebauthnRequestOptionsJSON,
): PublicKeyCredentialRequestOptions {
  const { challenge, allowCredentials, extensions, ...rest } = optionsJSON;
  return {
    ...rest,
    challenge: base64urlToBuffer(challenge),
    ...(allowCredentials
      ? {
          allowCredentials: allowCredentials.map(
            (cred): PublicKeyCredentialDescriptor => ({
              id: base64urlToBuffer(cred.id),
              type: (cred.type as PublicKeyCredentialType) ?? "public-key",
              ...(cred.transports
                ? { transports: cred.transports as AuthenticatorTransport[] }
                : {}),
            }),
          ),
        }
      : {}),
    ...(extensions ? { extensions: extensions as AuthenticationExtensionsClientInputs } : {}),
  };
}

/**
 * The exact assertion JSON @simplewebauthn/server v11
 * `verifyAuthenticationResponse` consumes (`AuthenticationResponseJSON`).
 */
export interface WebauthnAssertionJSON {
  id: string;
  rawId: string;
  type: string;
  response: {
    clientDataJSON: string;
    authenticatorData: string;
    signature: string;
    userHandle: string | null;
  };
  clientExtensionResults: Record<string, unknown>;
  authenticatorAttachment?: string;
}

/**
 * Serialize the browser's `PublicKeyCredential` (an authentication assertion)
 * into the base64url JSON identity-svc verifies. Binary fields are re-encoded
 * with `bufferToBase64url`; `userHandle` stays `null` when the authenticator
 * omitted it; `authenticatorAttachment` is omitted when unknown.
 */
export function serializeAssertion(cred: PublicKeyCredential): WebauthnAssertionJSON {
  const response = cred.response as AuthenticatorAssertionResponse;
  return {
    id: cred.id,
    rawId: bufferToBase64url(cred.rawId),
    type: cred.type,
    response: {
      clientDataJSON: bufferToBase64url(response.clientDataJSON),
      authenticatorData: bufferToBase64url(response.authenticatorData),
      signature: bufferToBase64url(response.signature),
      userHandle: response.userHandle ? bufferToBase64url(response.userHandle) : null,
    },
    clientExtensionResults:
      (cred.getClientExtensionResults?.() as Record<string, unknown> | undefined) ?? {},
    ...(cred.authenticatorAttachment != null
      ? { authenticatorAttachment: cred.authenticatorAttachment }
      : {}),
  };
}
