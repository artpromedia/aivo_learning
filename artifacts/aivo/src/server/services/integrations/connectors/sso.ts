/**
 * SSO connector helpers (PROMPT 3) — SAML 2.0 SP metadata + OIDC discovery URL shaping, ported
 * from packages/sso. The IdP-side crypto/redirects are transport; the metadata/endpoint shaping is
 * what we keep deterministic + unit-testable.
 */
export const ISSUER = "https://aivolearning.com";

/** OIDC discovery document URL for a provider issuer (RFC 8414). */
export function oidcDiscoveryUrl(issuer: string): string {
  return `${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`;
}

/** Minimal SAML 2.0 SP metadata XML (EntityDescriptor + ACS) for the district IdP to consume. */
export function buildSpMetadata(opts: { entityId?: string; acsUrl: string }): string {
  const entityId = opts.entityId ?? `${ISSUER}/saml/metadata`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${entityId}">`,
    '  <SPSSODescriptor AuthnRequestsSigned="true" WantAssertionsSigned="true" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">',
    `    <NameIDFormat>urn:oasis:names:tc:SAML:2.0:nameid-format:persistent</NameIDFormat>`,
    `    <AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${opts.acsUrl}" index="0" isDefault="true"/>`,
    "  </SPSSODescriptor>",
    "</EntityDescriptor>",
  ].join("\n");
}

/** The set of standard SCIM 2.0 endpoints we expose for IdP-driven provisioning. */
export function scimEndpoints(base = `${ISSUER}/scim/v2`): { users: string; groups: string; serviceProviderConfig: string } {
  return { users: `${base}/Users`, groups: `${base}/Groups`, serviceProviderConfig: `${base}/ServiceProviderConfig` };
}
