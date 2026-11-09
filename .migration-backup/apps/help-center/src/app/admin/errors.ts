/**
 * Admin error / status codes carried through redirect query params.
 *
 * Server actions never put English prose in a URL: they redirect with a STABLE CODE
 * (`?error=publishNeedsApproval`, `?error=perm:help.article.publish`, `?msg=submit`) and the
 * receiving page renders it localized from the admin.* catalogs at request time — so the
 * message is always in the viewer's current interface language, not the language that
 * happened to be active when the action ran.
 */
import { HELP_WORKFLOW_ERROR_CODES, HelpPermissionError, HelpWorkflowError } from "@/lib/admin/content-service";

const PERM_PREFIX = "perm:";
/** Permission ids look like "help.article.publish" — anything else is treated as generic. */
const PERM_ID = /^[a-z][a-z0-9_.-]*$/i;

/** Map a thrown server-action error to the stable code its redirect carries. */
export function errorCode(e: unknown): string {
  if (e instanceof HelpPermissionError) return `${PERM_PREFIX}${e.permission}`;
  if (e instanceof HelpWorkflowError) return e.code;
  return "generic";
}

type ErrorsTranslator = (
  key:
    | "sessionExpired"
    | "notAllowed"
    | "generic"
    | "draftNotFound"
    | "archivedLocked"
    | "submitOnlyDraft"
    | "approveOnlyInReview"
    | "alreadyPublished"
    | "publishNeedsApproval"
    | "versionNotFound",
  values?: Record<string, string>,
) => string;

/**
 * Render a redirect error code as a localized sentence (t = translator for "admin.errors").
 * Unknown or malformed codes — including any legacy free-text URL — collapse to the generic
 * message; raw query text is never echoed back to the page.
 */
export function adminErrorText(t: ErrorsTranslator, code: string | undefined): string | null {
  if (!code) return null;
  if (code === "auth") return t("sessionExpired");
  if (code.startsWith(PERM_PREFIX)) {
    const permission = code.slice(PERM_PREFIX.length);
    return PERM_ID.test(permission) ? t("notAllowed", { permission }) : t("generic");
  }
  if ((HELP_WORKFLOW_ERROR_CODES as readonly string[]).includes(code) ) {
    return t(code as (typeof HELP_WORKFLOW_ERROR_CODES)[number]);
  }
  return t("generic");
}
