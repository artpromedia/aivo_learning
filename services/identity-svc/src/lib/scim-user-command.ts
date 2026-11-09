import { ScimUserWriteError } from "./scim-user-write.js";

const ENTERPRISE = "urn:ietf:params:scim:schemas:extension:enterprise:2.0:User";
const ROLES = new Set(["DISTRICT_ADMIN", "TEACHER", "CAREGIVER", "THERAPIST"]);

function invalid(message: string, type = "invalidValue"): never {
  throw new ScimUserWriteError(400, message, type);
}

/** Compile the complete command before writing; unknown operations never succeed silently. */
export function scimUserPatch(operations: unknown): Record<string, any> {
  if (!Array.isArray(operations) || !operations.length) invalid("Operations must not be empty");
  const patch: Record<string, any> = {};
  function field(path: string, value: any): void {
    switch (path) {
      case "active": {
        const bool = typeof value === "string" ? value.toLowerCase() : value;
        if (bool !== true && bool !== false && bool !== "true" && bool !== "false") {
          invalid("active must be a boolean");
        }
        patch.deactivatedAt = bool === true || bool === "true" ? null : new Date();
        break;
      }
      case "displayName":
      case "name.formatted":
        if (typeof value !== "string" || !value.trim()) invalid("A nonempty name is required");
        patch.name = value.trim();
        break;
      case "name":
        if (!value || typeof value !== "object") invalid("A name object is required");
        if (Object.keys(value).some(key => !["formatted", "givenName", "familyName", "middleName", "honorificPrefix", "honorificSuffix"].includes(key))) {
          invalid("Unsupported name attribute", "invalidPath");
        }
        field("name.formatted", value.formatted ??
          [value.honorificPrefix, value.givenName, value.middleName, value.familyName, value.honorificSuffix]
            .filter(v => typeof v === "string" && v.trim()).join(" "));
        break;
      case "userName":
      case "emails":
      case "emails.value": {
        const email = typeof value === "string" ? value
          : Array.isArray(value) ? (value.find(v => v?.primary) ?? value[0])?.value : value?.value;
        if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
          invalid("A valid email is required");
        }
        patch.email = email.trim().toLowerCase();
        break;
      }
      case "externalId":
        if (typeof value !== "string" || !value.trim()) invalid("externalId must not be empty");
        patch.externalId = value.trim();
        break;
      case "aivoRole":
      case `${ENTERPRISE}:department`: {
        const role = typeof value === "string" ? value : value?.value;
        if (typeof role !== "string" || !ROLES.has(role)) invalid("Role is not provisionable via SCIM");
        patch.role = role;
        break;
      }
      case ENTERPRISE:
        if (!value || Object.keys(value).some(key => key !== "department")) {
          invalid("Unsupported enterprise attribute", "invalidPath");
        }
        field(`${ENTERPRISE}:department`, value.department);
        break;
      default:
        invalid(`Unsupported user attribute: ${path}`, "invalidPath");
    }
  }
  for (const operation of operations) {
    if (!operation || typeof operation !== "object") invalid("Invalid PatchOp");
    const verb = String(operation.op ?? "").toLowerCase();
    if (verb !== "add" && verb !== "replace") invalid("Unsupported user PatchOp", "mutability");
    if (operation.path === undefined) {
      if (!operation.value || typeof operation.value !== "object" || Array.isArray(operation.value) ||
          !Object.keys(operation.value).length) invalid("Pathless PatchOp requires attributes");
      for (const [path, value] of Object.entries(operation.value)) field(path, value);
    } else {
      if (typeof operation.path !== "string") invalid("Invalid user attribute", "invalidPath");
      field(operation.path, operation.value);
    }
  }
  return patch;
}

/** PUT accepts the same supported attributes and does not silently discard a role extension. */
export function scimUserReplacement(body: Record<string, any>): Record<string, any> {
  const attributes = { ...body };
  delete attributes.schemas;
  delete attributes.id;
  delete attributes.meta;
  return scimUserPatch([{ op: "replace", value: attributes }]);
}
