import type { CanonicalSubject } from "./domain-capabilities.js";

export const LANGUAGE_SERVICE_STATES = [
  "AVAILABLE_LOCAL",
  "AVAILABLE_OFFLINE",
  "UNAVAILABLE",
  "CONSENT_REQUIRED",
] as const;
export type LanguageServiceState = (typeof LANGUAGE_SERVICE_STATES)[number];

export interface LocaleCertification {
  locale: string;
  subject: CanonicalSubject;
  interfaceTranslated: boolean;
  contentState: "CERTIFIED" | "REVIEW_REQUIRED" | "UNAVAILABLE";
  modelLanguageState: "CERTIFIED" | "UNAVAILABLE";
  direction: "ltr" | "rtl";
  tts: LanguageServiceState;
  asr: LanguageServiceState;
  certificationRef?: string;
}

export type LocaleGateDecision =
  | {
      status: "AVAILABLE";
      locale: string;
      direction: "ltr" | "rtl";
      contentLanguageDisclosure: string;
      tts: LanguageServiceState;
      asr: LanguageServiceState;
    }
  | {
      status: "UNAVAILABLE";
      reason: "CONTENT_UNCERTIFIED" | "MODEL_LANGUAGE_UNAVAILABLE";
      locale: string;
      direction: "ltr" | "rtl";
      contentLanguageDisclosure: string;
    };

/**
 * Gates instructional content independently from translated interface copy.
 * A translated UI can never upgrade content/model readiness.
 */
export function gateInstructionalLocale(
  record: LocaleCertification,
): LocaleGateDecision {
  const disclosure = record.interfaceTranslated
    ? `The interface is translated for ${record.locale}; instructional content certification is ${record.contentState}.`
    : `The interface and instructional content availability for ${record.locale} are evaluated separately; content certification is ${record.contentState}.`;

  if (record.contentState !== "CERTIFIED" || !record.certificationRef?.trim()) {
    return {
      status: "UNAVAILABLE",
      reason: "CONTENT_UNCERTIFIED",
      locale: record.locale,
      direction: record.direction,
      contentLanguageDisclosure: disclosure,
    };
  }
  if (record.modelLanguageState !== "CERTIFIED") {
    return {
      status: "UNAVAILABLE",
      reason: "MODEL_LANGUAGE_UNAVAILABLE",
      locale: record.locale,
      direction: record.direction,
      contentLanguageDisclosure: disclosure,
    };
  }
  return {
    status: "AVAILABLE",
    locale: record.locale,
    direction: record.direction,
    contentLanguageDisclosure: disclosure,
    tts: record.tts,
    asr: record.asr,
  };
}
