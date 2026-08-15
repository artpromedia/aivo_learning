/**
 * Mobile app store listings for the AIVO Learning app (apps/mobile, id: com.aivo.mobile).
 *
 * Availability is a governed public claim (claim id "app-availability",
 * currently evidence_pending): a store badge must never render as a dead link.
 * The URLs are therefore env-only — null until an operator configures the real,
 * live listing URL for the environment — and AppStoreBadges renders nothing
 * while they are null. Do not add hardcoded fallbacks: the Apple URL needs the
 * numeric app id assigned at App Store Connect submission, and a guessed URL
 * 404s.
 */
export const PLAY_STORE_URL: string | null = process.env.NEXT_PUBLIC_PLAY_STORE_URL ?? null;

export const APP_STORE_URL: string | null = process.env.NEXT_PUBLIC_APP_STORE_URL ?? null;
