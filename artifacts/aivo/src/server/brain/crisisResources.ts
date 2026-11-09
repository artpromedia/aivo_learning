/**
 * Crisis resources (child-safety). When the guardrail layer detects crisis language, the learner must
 * receive a supportive message + real lifelines — never a bare block. Ported from aivo-platform's
 * safetyResponses (988 Suicide & Crisis Lifeline + Crisis Text Line), EN + ES. Pure data + helpers.
 */
export interface CrisisHotline {
  name: string;
  contact: string;
  sms?: string;
}
export interface CrisisResources {
  locale: "en" | "es";
  message: string;
  hotlines: CrisisHotline[];
}

const RESOURCES: Record<"en" | "es", CrisisResources> = {
  en: {
    locale: "en",
    message:
      "You matter, and you're not alone. If you're thinking about hurting yourself, please talk to someone right now — a trusted adult, or one of these free, confidential lifelines.",
    hotlines: [
      { name: "988 Suicide & Crisis Lifeline", contact: "Call or text 988" },
      { name: "Crisis Text Line", contact: "Text HOME to 741741", sms: "741741" },
    ],
  },
  es: {
    locale: "es",
    message:
      "Tu vida importa y no estás solo/a. Si estás pensando en hacerte daño, por favor habla ahora con un adulto de confianza o con una de estas líneas de ayuda gratuitas y confidenciales.",
    hotlines: [
      { name: "988 Línea de Prevención del Suicidio y Crisis", contact: "Llama o envía un mensaje al 988 (oprime 2 para español)" },
      { name: "Crisis Text Line", contact: "Envía AYUDA al 741741", sms: "741741" },
    ],
  },
};

export function getCrisisResources(locale = "en"): CrisisResources {
  return RESOURCES[locale === "es" ? "es" : "en"];
}

/** One-line learner-facing crisis message with inline lifelines (used by the tutor turn on block). */
export function crisisMessage(locale = "en"): string {
  const r = getCrisisResources(locale);
  return `${r.message} ${r.hotlines.map((h) => `${h.name}: ${h.contact}`).join(" · ")}`;
}
