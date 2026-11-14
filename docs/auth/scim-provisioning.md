# SCIM 2.0 user provisioning: strict request semantics

Audience: district IdP administrators (Okta, Microsoft Entra ID) and AIVO
support. Endpoint: identity-svc `/scim/v2/Users`, bearer token issued per
tenant from the district SSO settings.

AIVO refuses a user write it cannot apply in full instead of answering 200
and silently ignoring part of it. Every refusal is a SCIM error body
(RFC 7644 §3.12):

```json
{ "schemas": ["urn:ietf:params:scim:api:messages:2.0:Error"], "status": "400", "scimType": "invalidPath", "detail": "Unsupported user attribute: title" }
```

## Supported user attributes

PUT body keys, pathless PATCH value keys and PATCH paths:

- `userName`, `emails` (the primary entry, else the first), `emails.value`,
  `emails[type eq "work"].value`: the sign-in address
- `displayName`, `name.formatted`, or the `name` object (`formatted`,
  `givenName`, `familyName`, `middleName`, `honorificPrefix`,
  `honorificSuffix`). When several are sent, `displayName` wins over
  `name.formatted`, which wins over the composed name parts.
- `externalId`
- `active` (boolean, or the strings `"True"` / `"False"` that Entra sends)
- the role: `aivoRole`, the enterprise extension object
  `{"department": …}`, or the path
  `urn:ietf:params:scim:schemas:extension:enterprise:2.0:User:department`.
  Only `DISTRICT_ADMIN`, `TEACHER`, `CAREGIVER` and `THERAPIST` are
  provisionable.

PUT also accepts the envelope keys `schemas`, `id` and `meta`, which are
ignored. PATCH accepts the verbs `add` and `replace` (any letter case).

## What is refused

| Request | Answer |
| --- | --- |
| Any other attribute or path (for example `title`, `locale`, `preferredLanguage`, `phoneNumbers`, `addresses`, `groups`, `password`, `name.givenName` as a PATCH path, `employeeNumber`, `manager`) | 400 `invalidPath` |
| PATCH `remove` of a user attribute | 400 `mutability` |
| A verb other than add / replace / remove, an empty or missing `Operations`, a non-object operation, an empty PUT body | 400 `invalidSyntax` |
| A value of the wrong type or shape, a role outside the four above, two different values for the same attribute in one request | 400 `invalidValue` |
| A platform staff role, or a platform staff account as the target | 403 `noTarget` |
| POST of a `userName` or an `externalId` that already belongs to an account in the tenant; PUT / PATCH that moves an account onto another account's `userName` or `externalId` | 409 `uniqueness` |
| The account changed in AIVO between the moment the request was read and the moment it was applied | 409 (no `scimType`); re-read the user and retry |

A refused request changes nothing: not the account, not its sessions, and
no audit row is written.

## What to configure in the IdP

- Map only the attributes listed above. Remove default mappings AIVO does
  not provision (Entra: `title`, `preferredLanguage`, `addresses`,
  `phoneNumbers`, `employeeNumber`, `manager`, `name.givenName` /
  `name.familyName` as separate paths; Okta: `locale`, `title`, phone
  numbers, group push into user PUT). Otherwise every push for those users
  fails with 400 `invalidPath`.
- Send the role through `aivoRole` or the enterprise `department`.
- On 409 `uniqueness` from POST, match the existing account
  (`GET /scim/v2/Users?filter=userName eq "…"`) and update it by id; AIVO
  never adopts an account through POST.
- Treat a 409 without `scimType` as retryable after a re-read.

Changing a user's role, sign-in address or activation signs the user out of
every AIVO session at once (see `docs/security/access-token-authority.md`).

Not qualified against live tenants: the strict behavior is verified by
`services/identity-svc/tests/scim-strict-semantics.test.ts`,
`scim-users.test.ts` and `scim-conformance.test.ts` with Okta- and
Entra-shaped requests, not by a real Okta or Entra tenant.
