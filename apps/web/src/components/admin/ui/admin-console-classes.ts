/**
 * Shared class strings for customer-admin console controls (R4, warm system).
 * Focus uses an outline, never a ring: the warm `.action-primary` rule drops
 * box-shadow, which would hide a Tailwind ring.
 */
const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

export const ADMIN_PRIMARY_BUTTON = `action-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-sm bg-primary px-4 text-sm font-bold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`;

export const ADMIN_SECONDARY_BUTTON = `inline-flex min-h-[44px] items-center justify-center gap-2 rounded-sm border border-default bg-card px-4 text-sm font-bold text-ink transition hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS}`;

export const ADMIN_TEXT_LINK = `font-semibold text-ink underline underline-offset-2 hover:no-underline ${FOCUS}`;

export const ADMIN_PANEL = "admin-panel rounded-lg border border-default bg-card p-4 min-[834px]:p-5";

export const ADMIN_PANEL_TITLE = "font-heading text-lg font-bold text-ink";

export const ADMIN_INPUT = `min-h-[44px] rounded-sm border border-default bg-card px-3 text-sm text-ink ${FOCUS}`;

export const ADMIN_FIELD_LABEL = "text-xs font-bold text-ink-2";
