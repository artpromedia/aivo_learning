/**
 * Mobile app store listings for the AIVO Learning app (apps/mobile, id: com.aivo.mobile).
 *
 * The Play URL is deterministic from the Android package name and goes live the moment the
 * Play listing is published. The App Store URL needs the numeric Apple app id assigned at
 * App Store Connect submission — override both per environment once the listings are live.
 */
export const PLAY_STORE_URL =
  process.env.NEXT_PUBLIC_PLAY_STORE_URL ??
  "https://play.google.com/store/apps/details?id=com.aivo.mobile";

export const APP_STORE_URL =
  process.env.NEXT_PUBLIC_APP_STORE_URL ??
  "https://apps.apple.com/app/aivo-learning";
