/**
 * webauthn-browser.ts — the dependency-free base64url ⇄ ArrayBuffer codecs and
 * the two wire adapters around navigator.credentials.get:
 *  - prepareRequestOptions: server JSON (base64url strings) → binary request
 *  - serializeAssertion: browser PublicKeyCredential → the exact
 *    AuthenticationResponseJSON @simplewebauthn/server v11 verifies.
 * Runs in plain Node with synthetic ArrayBuffers — no jsdom/credentials API.
 */
import { describe, it, expect } from "vitest";
import {
  base64urlToBuffer,
  bufferToBase64url,
  prepareRequestOptions,
  serializeAssertion,
  type WebauthnRequestOptionsJSON,
} from "../webauthn-browser";

const bytes = (...values: number[]) => new Uint8Array(values);

describe("base64url ⇄ ArrayBuffer", () => {
  it("round-trips arbitrary bytes (including lengths needing 0/1/2 pad chars)", () => {
    for (const input of [bytes(), bytes(0), bytes(1, 2), bytes(251, 239, 190), bytes(255, 0, 128, 63, 7)]) {
      const encoded = bufferToBase64url(input.buffer);
      expect(encoded).not.toMatch(/[+/=]/); // base64url, unpadded
      expect(new Uint8Array(base64urlToBuffer(encoded))).toEqual(input);
    }
  });

  it("decodes the url-safe alphabet (- and _) that standard atob would reject", () => {
    // 0xfb 0xef 0xbe → base64 "++++" family; url-safe form uses - and _.
    const buf = base64urlToBuffer("-_-_");
    expect(new Uint8Array(buf)).toEqual(bytes(251, 255, 191));
    expect(bufferToBase64url(buf)).toBe("-_-_");
  });

  it("matches Node's own base64url codec", () => {
    const raw = bytes(...Array.from({ length: 33 }, (_, i) => (i * 37) % 256));
    expect(bufferToBase64url(raw.buffer)).toBe(Buffer.from(raw).toString("base64url"));
    expect(new Uint8Array(base64urlToBuffer(Buffer.from(raw).toString("base64url")))).toEqual(raw);
  });

  it("accepts ArrayBuffer views (offset subarrays), not just whole buffers", () => {
    const backing = bytes(9, 9, 1, 2, 3, 9);
    const view = backing.subarray(2, 5);
    expect(bufferToBase64url(view)).toBe(Buffer.from(bytes(1, 2, 3)).toString("base64url"));
  });
});

describe("prepareRequestOptions", () => {
  it("decodes challenge and allowCredentials[].id to ArrayBuffers, passing the rest through", () => {
    const challenge = bytes(1, 2, 3, 4);
    const credId = bytes(9, 8, 7);
    const json: WebauthnRequestOptionsJSON = {
      challenge: bufferToBase64url(challenge.buffer),
      timeout: 60000,
      rpId: "app.dev.local",
      userVerification: "preferred",
      allowCredentials: [
        { id: bufferToBase64url(credId.buffer), type: "public-key", transports: ["internal", "hybrid"] },
      ],
    };
    const options = prepareRequestOptions(json);
    expect(new Uint8Array(options.challenge as ArrayBuffer)).toEqual(challenge);
    expect(options.timeout).toBe(60000);
    expect(options.rpId).toBe("app.dev.local");
    expect(options.userVerification).toBe("preferred");
    expect(options.allowCredentials).toHaveLength(1);
    const cred = options.allowCredentials![0]!;
    expect(new Uint8Array(cred.id as ArrayBuffer)).toEqual(credId);
    expect(cred.type).toBe("public-key");
    expect(cred.transports).toEqual(["internal", "hybrid"]);
  });

  it("defaults a missing descriptor type to public-key and tolerates absent allowCredentials", () => {
    const withUntyped = prepareRequestOptions({ challenge: "AQID", allowCredentials: [{ id: "AQID" }] });
    expect(withUntyped.allowCredentials![0]!.type).toBe("public-key");
    const discoverable = prepareRequestOptions({ challenge: "AQID" });
    expect(discoverable.allowCredentials).toBeUndefined();
    expect(new Uint8Array(discoverable.challenge as ArrayBuffer)).toEqual(bytes(1, 2, 3));
  });
});

describe("serializeAssertion", () => {
  /** Synthetic stand-in for the browser's PublicKeyCredential assertion result. */
  function syntheticCredential(overrides?: {
    userHandle?: ArrayBuffer | null;
    authenticatorAttachment?: string | null;
    withExtensions?: boolean;
  }) {
    return {
      id: bufferToBase64url(bytes(9, 8, 7).buffer),
      rawId: bytes(9, 8, 7).buffer,
      type: "public-key",
      authenticatorAttachment: overrides?.authenticatorAttachment ?? null,
      response: {
        clientDataJSON: bytes(123, 125).buffer, // "{}"
        authenticatorData: bytes(65).buffer,
        signature: bytes(83, 83).buffer,
        userHandle: overrides?.userHandle ?? null,
      },
      getClientExtensionResults: overrides?.withExtensions ? () => ({ appid: true }) : undefined,
    } as unknown as PublicKeyCredential;
  }

  it("produces exactly the AuthenticationResponseJSON shape simplewebauthn v11 verifies", () => {
    const out = serializeAssertion(
      syntheticCredential({ userHandle: bytes(1, 2).buffer, authenticatorAttachment: "platform", withExtensions: true }),
    );
    expect(out).toEqual({
      id: Buffer.from(bytes(9, 8, 7)).toString("base64url"),
      rawId: Buffer.from(bytes(9, 8, 7)).toString("base64url"),
      type: "public-key",
      response: {
        clientDataJSON: Buffer.from("{}").toString("base64url"),
        authenticatorData: Buffer.from(bytes(65)).toString("base64url"),
        signature: Buffer.from("SS").toString("base64url"),
        userHandle: Buffer.from(bytes(1, 2)).toString("base64url"),
      },
      clientExtensionResults: { appid: true },
      authenticatorAttachment: "platform",
    });
    // id must equal rawId's base64url — identity-svc looks the credential up by it.
    expect(out.id).toBe(out.rawId);
  });

  it("keeps userHandle null, omits unknown attachment, defaults extensions to {}", () => {
    const out = serializeAssertion(syntheticCredential());
    expect(out.response.userHandle).toBeNull();
    expect("authenticatorAttachment" in out).toBe(false);
    expect(out.clientExtensionResults).toEqual({});
    // JSON round-trip is what actually crosses the wire — no undefineds sneak in.
    expect(JSON.parse(JSON.stringify(out))).toEqual(out);
  });
});
