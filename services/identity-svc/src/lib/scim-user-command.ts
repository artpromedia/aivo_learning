/**
 * Strict compile of an IdP's SCIM user write into a column patch (R3,
 * owner-approved; ported from 56949f94da220ec09f9db57f46b13809958a420f on
 * origin/fix/admin-saas-authority-repairs).
 *
 * The whole command is compiled before anything is read for update or
 * written. An attribute, path, verb or value this service does not support
 * is a 400 with a SCIM scimType instead of being silently ignored (which
 * answered 200 for a change that never happened):
 *
 *   invalidSyntax  the request is not a PatchOp / a user object, an
 *                  Operations entry is not an object, or the verb is not a
 *                  SCIM verb
 *   invalidPath    an attribute or path this service does not provision
 *   mutability     `remove` of a user attribute (none is removable here)
 *   invalidValue   a value of the wrong type or shape, or a role outside
 *                  the four provisionable roles
 *   noTarget (403) a platform staff role: never assignable through SCIM
 *
 * Supported user attributes (PUT body keys, pathless PATCH value keys, PATCH
 * paths): userName, emails, emails.value, emails[type eq "work"].value,
 * displayName, name (formatted, givenName, familyName, middleName,
 * honorificPrefix, honorificSuffix), name.formatted, externalId, active,
 * aivoRole, the enterprise extension object with `department`, and
 * `urn:ietf:params:scim:schemas:extension:enterprise:2.0:User:department`.
 * PUT additionally ignores the envelope keys `schemas`, `id` and `meta`.
 */
import { isPlatformRole } from "@aivo/security";
import { ScimUserWriteRefusal, type ScimUserPatch } from "./scim-user-write.js";

export const SCIM_ENTERPRISE_USER = "urn:ietf:params:scim:schemas:extension:enterprise:2.0:User";
const DEPARTMENT_PATH = `${SCIM_ENTERPRISE_USER}:department`;
const PROVISIONABLE_ROLES = new Set(["DISTRICT_ADMIN", "TEACHER", "CAREGIVER", "THERAPIST"]);
const NAME_PARTS = ["formatted", "givenName", "familyName", "middleName", "honorificPrefix", "honorificSuffix"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Entra's default mapping for the work address. */
const WORK_EMAIL_PATH = /^emails\[type eq "work"\]\.value$/i;

function refuse(message: string, scimType: string, status = 400): never {
  throw new ScimUserWriteRefusal(status, message, scimType);
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function setOnce<K extends keyof ScimUserPatch>(patch: ScimUserPatch, key: K, value: ScimUserPatch[K], label: string): void {
  const prior = patch[key];
  const same =
    prior instanceof Date || value instanceof Date
      ? (prior === null) === (value === null) && (prior === undefined) === (value === undefined)
      : prior === value;
  if (prior !== undefined && !same) {
    refuse(`Conflicting values for ${label} in one request`, "invalidValue");
  }
  patch[key] = value;
}

/**
 * Name sources rank displayName > name.formatted > composed name parts, so
 * Okta's usual PUT (name parts plus a displayName) is not a conflict.
 */
const NAME_RANK = { displayName: 3, "name.formatted": 2, composed: 1 } as const;
const nameRanks = new WeakMap<ScimUserPatch, number>();

function setName(patch: ScimUserPatch, value: string, rank: number): void {
  const prior = nameRanks.get(patch) ?? 0;
  if (rank === prior && patch.name !== value) refuse("Conflicting values for the name in one request", "invalidValue");
  if (rank >= prior) {
    patch.name = value;
    nameRanks.set(patch, rank);
  }
}

function compileAttribute(patch: ScimUserPatch, path: string, value: unknown, composed = false): void {
  switch (path) {
    case "active": {
      const flag = typeof value === "string" ? value.toLowerCase() : value;
      if (flag !== true && flag !== false && flag !== "true" && flag !== "false") {
        refuse("active must be a boolean", "invalidValue");
      }
      setOnce(patch, "deactivatedAt", flag === true || flag === "true" ? null : new Date(), "active");
      return;
    }
    case "displayName":
    case "name.formatted": {
      if (typeof value !== "string" || !value.trim()) refuse(`${path} must be a nonempty string`, "invalidValue");
      setName(patch, value.trim(), composed ? NAME_RANK.composed : NAME_RANK[path]);
      return;
    }
    case "name": {
      if (!isPlainObject(value)) refuse("name must be an object", "invalidValue");
      const unknown = Object.keys(value).filter((k) => !NAME_PARTS.includes(k));
      if (unknown.length) refuse(`Unsupported name attribute: ${unknown[0]}`, "invalidPath");
      for (const k of Object.keys(value)) {
        if (value[k] !== null && value[k] !== undefined && typeof value[k] !== "string") {
          refuse(`name.${k} must be a string`, "invalidValue");
        }
      }
      if (typeof value.formatted === "string" && value.formatted.trim()) {
        compileAttribute(patch, "name.formatted", value.formatted);
        return;
      }
      const parts = [value.honorificPrefix, value.givenName, value.middleName, value.familyName, value.honorificSuffix]
        .filter((v): v is string => typeof v === "string" && !!v.trim())
        .join(" ");
      compileAttribute(patch, "name.formatted", parts, true);
      return;
    }
    case "userName":
    case "emails":
    case "emails.value": {
      let email: unknown = value;
      if (path === "emails") {
        if (!Array.isArray(value) || value.length === 0) refuse("emails must be a nonempty array", "invalidValue");
        const chosen = value.find((v) => isPlainObject(v) && v.primary === true) ?? value[0];
        email = isPlainObject(chosen) ? chosen.value : undefined;
      } else if (path === "emails.value" && isPlainObject(value)) {
        email = value.value;
      }
      if (typeof email !== "string" || !EMAIL_RE.test(email.trim())) {
        refuse(`${path} must carry a valid email address`, "invalidValue");
      }
      setOnce(patch, "email", email.trim().toLowerCase(), "the sign-in address");
      return;
    }
    case "externalId": {
      if (typeof value !== "string" || !value.trim()) refuse("externalId must be a nonempty string", "invalidValue");
      setOnce(patch, "externalId", value.trim(), "externalId");
      return;
    }
    case "aivoRole":
    case DEPARTMENT_PATH: {
      const role = typeof value === "string" ? value : isPlainObject(value) ? value.value : undefined;
      if (typeof role === "string" && isPlatformRole(role)) {
        refuse("Platform roles cannot be assigned via SCIM", "noTarget", 403);
      }
      if (typeof role !== "string" || !PROVISIONABLE_ROLES.has(role)) {
        refuse(`Role ${typeof role === "string" ? role : "(missing)"} is not provisionable via SCIM`, "invalidValue");
      }
      setOnce(patch, "role", role, "the role");
      return;
    }
    case SCIM_ENTERPRISE_USER: {
      if (!isPlainObject(value)) refuse("The enterprise extension must be an object", "invalidValue");
      const unknown = Object.keys(value).filter((k) => k !== "department");
      if (unknown.length) refuse(`Unsupported enterprise attribute: ${unknown[0]}`, "invalidPath");
      if ("department" in value) compileAttribute(patch, DEPARTMENT_PATH, value.department);
      return;
    }
    default:
      if (WORK_EMAIL_PATH.test(path)) {
        compileAttribute(patch, "emails.value", value);
        return;
      }
      refuse(`Unsupported user attribute: ${path}`, "invalidPath");
  }
}

/** Compile a PatchOp's Operations; every operation must be understood. */
export function compileScimUserPatch(operations: unknown): ScimUserPatch {
  if (!Array.isArray(operations) || operations.length === 0) {
    refuse("Operations must be a nonempty array", "invalidSyntax");
  }
  const patch: ScimUserPatch = {};
  for (const operation of operations) {
    if (!isPlainObject(operation)) refuse("Each operation must be an object", "invalidSyntax");
    const verb = typeof operation.op === "string" ? operation.op.toLowerCase() : "";
    if (verb === "remove") refuse("User attributes cannot be removed via SCIM", "mutability");
    if (verb !== "add" && verb !== "replace") refuse(`Unsupported PatchOp: ${String(operation.op)}`, "invalidSyntax");
    if (operation.path === undefined || operation.path === null || operation.path === "") {
      if (!isPlainObject(operation.value) || Object.keys(operation.value).length === 0) {
        refuse("A pathless operation requires an object of attributes", "invalidSyntax");
      }
      for (const [path, value] of Object.entries(operation.value)) compileAttribute(patch, path, value);
    } else {
      if (typeof operation.path !== "string") refuse("path must be a string", "invalidPath");
      compileAttribute(patch, operation.path, operation.value);
    }
  }
  return patch;
}

/** Compile a PUT body: every key outside the SCIM envelope must be supported. */
export function compileScimUserReplacement(body: unknown): ScimUserPatch {
  if (!isPlainObject(body)) refuse("The request body must be a SCIM User object", "invalidSyntax");
  const attributes: Record<string, unknown> = { ...body };
  delete attributes.schemas;
  delete attributes.id;
  delete attributes.meta;
  if (Object.keys(attributes).length === 0) refuse("A replacement must carry at least one attribute", "invalidSyntax");
  const patch: ScimUserPatch = {};
  for (const [path, value] of Object.entries(attributes)) compileAttribute(patch, path, value);
  return patch;
}
