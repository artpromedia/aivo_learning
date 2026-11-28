/**
 * AIVO Pad product configuration — the single source of truth for the hardware
 * waitlist/reservation experience (design_handoff_aivo_pad). Pricing states,
 * deposit policy, and the five launch variants (swatches sampled from the
 * official renders) live here; components render ONLY what this config
 * confirms and never invent prices, dates, specs, or regions.
 *
 * Pure data + helpers — safe to import from client and server code alike.
 */

import { isFocusGloballyKilled, resolveEnterpriseFlags } from "@aivo/feature-flags";

export type PadPricingStatus = "unannounced" | "estimated" | "confirmed";

/**
 * Real commerce state for the device itself. "waitlist" means NO purchase or
 * preorder flow exists anywhere (the free waitlist and the refundable deposit
 * are not device purchases), so no purchasable offer may be published — in
 * structured data or otherwise. Set "preorder"/"order" only once customers can
 * genuinely place a device (pre)order at the confirmed price.
 */
export type PadOrderChannel = "waitlist" | "preorder" | "order";

export interface AivoPadVariant {
  id: string;
  /** Brand color name (product identity — not translated). */
  name: string;
  swatch: string;
  accentSwatch?: string;
  images: {
    /** Web-sized hero render (1200px), served from /assets/pad/. */
    hero: string;
  };
  availability: "waitlist";
}

export interface AivoPadConfig {
  id: "aivo-pad";
  name: "Aivo Pad";
  tagline: string;
  pricingStatus: PadPricingStatus;
  /** Display only when pricingStatus !== 'unannounced'. */
  basePrice: number | null;
  currency: "USD";
  waitlistEnabled: boolean;
  /** Offers the optional refundable-deposit plan on the reserve flow. */
  depositEnabled: boolean;
  /** Minimum refundable deposit in USD; the UI quick-picks 75/100/150. */
  minDeposit: number;
  /** See PadOrderChannel — gates any purchasable offer, independent of pricingStatus. */
  orderChannel: PadOrderChannel;
  availabilityLabel: "Waitlist open";
  variants: AivoPadVariant[];
}

export const AIVO_PAD_VARIANTS: AivoPadVariant[] = [
  { id: "aivo-violet", name: "Aivo Violet", swatch: "#8D74D1", accentSwatch: "#28B5BC", images: { hero: "/assets/pad/hero-web-violet.png" }, availability: "waitlist" },
  { id: "aivo-aqua", name: "Aivo Aqua", swatch: "#28B5BC", images: { hero: "/assets/pad/hero-web-aqua.png" }, availability: "waitlist" },
  { id: "midnight-navy", name: "Midnight Navy", swatch: "#313952", accentSwatch: "#28B5BC", images: { hero: "/assets/pad/hero-web-navy.png" }, availability: "waitlist" },
  { id: "lavender-teal", name: "Lavender + Teal", swatch: "#886FC7", accentSwatch: "#1FB6AD", images: { hero: "/assets/pad/hero-web-lavender-teal.png" }, availability: "waitlist" },
  { id: "orchid-purple", name: "Orchid Purple", swatch: "#8250B4", accentSwatch: "#C255AE", images: { hero: "/assets/pad/hero-web-orchid.png" }, availability: "waitlist" },
];

export const AIVO_PAD_CONFIG: AivoPadConfig = {
  id: "aivo-pad",
  name: "Aivo Pad",
  tagline: "A calmer, more personal way to learn.",
  // Launch pricing is not announced — never render a number until this changes.
  pricingStatus: "unannounced",
  basePrice: null,
  currency: "USD",
  waitlistEnabled: true,
  // B2 / PR1: Never accept refundable Aivo Pad deposits while Focus / managed
  // Android flags are off in production. Existing deposits (if any) are
  // untouched and escalated to the owner rather than mutating billing data.
  get depositEnabled() {
    const rollout = resolveEnterpriseFlags();
    return (
      !isFocusGloballyKilled() && rollout.focusSessions && rollout.focusManagedAndroid &&
      process.env.NEXT_PUBLIC_AIVO_PAD_DEPOSITS_ENABLED === "true"
    );
  },
  minDeposit: 75,
  // No device purchase or preorder flow exists yet — only the waitlist/deposit.
  orderChannel: "waitlist",
  availabilityLabel: "Waitlist open",
  variants: AIVO_PAD_VARIANTS,
};

export const DEFAULT_PAD_VARIANT_ID = AIVO_PAD_VARIANTS[0].id;

/** Deposit quick-pick amounts (USD). First entry always equals minDeposit. */
export const PAD_DEPOSIT_PRESETS = [AIVO_PAD_CONFIG.minDeposit, 100, 150];

export function padVariantById(id: string | null | undefined): AivoPadVariant | undefined {
  return AIVO_PAD_VARIANTS.find((v) => v.id === id);
}

export function isPadVariantId(id: string | null | undefined): id is string {
  return AIVO_PAD_VARIANTS.some((v) => v.id === id);
}

const USD = (n: number) => `$${n.toLocaleString("en-US")}`;

/**
 * Pricing display resolved from config alone.
 *   unannounced → "Pricing will be announced soon."
 *   estimated   → "Expected from $X" + disclaimer
 *   confirmed   → "$X"
 */
export function padPriceDisplay(config: AivoPadConfig = AIVO_PAD_CONFIG): {
  status: PadPricingStatus;
  /** Headline price line. */
  line: string;
  /** Supporting sub-line under the price. */
  sub: string;
  /** Whether the estimated-pricing legal disclaimer must render. */
  showEstimateDisclaimer: boolean;
} {
  const priced = config.basePrice != null && config.basePrice > 0;
  if (priced && config.pricingStatus === "confirmed") {
    return { status: "confirmed", line: USD(config.basePrice as number), sub: "Launch timing to be announced.", showEstimateDisclaimer: false };
  }
  if (priced && config.pricingStatus === "estimated") {
    return {
      status: "estimated",
      line: `Expected from ${USD(config.basePrice as number)}`,
      sub: "Estimated pricing — final pricing confirmed before launch.",
      showEstimateDisclaimer: true,
    };
  }
  return {
    status: "unannounced",
    line: "Pricing will be announced soon.",
    sub: "Waitlist members hear first — no payment required.",
    showEstimateDisclaimer: false,
  };
}

/** Countries offered on the reserve form (gateway-aware: IN → Razorpay, KE → M-Pesa, else Stripe). */
export const PAD_COUNTRIES: { code: string; name: string }[] = [
  { code: "US", name: "United States" },
  { code: "CA", name: "Canada" },
  { code: "GB", name: "United Kingdom" },
  { code: "IE", name: "Ireland" },
  { code: "AU", name: "Australia" },
  { code: "NZ", name: "New Zealand" },
  { code: "IN", name: "India" },
  { code: "KE", name: "Kenya" },
  { code: "NG", name: "Nigeria" },
  { code: "ZA", name: "South Africa" },
  { code: "AE", name: "United Arab Emirates" },
  { code: "SG", name: "Singapore" },
  { code: "DE", name: "Germany" },
  { code: "FR", name: "France" },
  { code: "OTHER", name: "Other" },
];

export type PadRelationship = "parent" | "educator" | "school-admin" | "therapist" | "organization" | "other";
export const PAD_RELATIONSHIPS: PadRelationship[] = ["parent", "educator", "school-admin", "therapist", "organization", "other"];

/** Relationships that reveal the optional organization block on the reserve form. */
export const PAD_ORG_RELATIONSHIPS: PadRelationship[] = ["educator", "school-admin", "therapist", "organization"];

/** Country-aware deposit gateway descriptor (mirrors the billing service's country→gateway factory). */
export function padGatewayForCountry(country: string): {
  id: "stripe" | "razorpay" | "mpesa";
  name: string;
  mark: string;
  markBg: string;
  detail: string;
} {
  if (country === "IN") return { id: "razorpay", name: "Razorpay", mark: "R", markBg: "#0D2366", detail: "UPI · NetBanking · Cards" };
  if (country === "KE") return { id: "mpesa", name: "M-Pesa", mark: "M", markBg: "#46A302", detail: "STK push to your phone" };
  return { id: "stripe", name: "Stripe", mark: "PAY", markBg: "#635BFF", detail: "Card · Apple Pay · Google Pay" };
}
