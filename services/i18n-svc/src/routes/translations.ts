import { FastifyInstance } from "fastify";
import { en } from "../translations/en.js";
import { es } from "../translations/es.js";
import { fr } from "../translations/fr.js";
import { de } from "../translations/de.js";
import { pt } from "../translations/pt.js";
import { zh } from "../translations/zh.js";
import { ja } from "../translations/ja.js";
import { ko } from "../translations/ko.js";
import { ar } from "../translations/ar.js";
import { hi } from "../translations/hi.js";
import {
  listLocalesSchema,
  getTranslationsSchema,
  getNamespaceTranslationsSchema,
  detectLocaleSchema,
  getLocalizedContentSchema,
} from "./schemas.js";
import { SUPPORTED_LOCALES as CONTRACT_LOCALES, LOCALE_NATIVE_NAMES } from "@aivo/i18n-contract";

// The supported-locale list is the canonical one from @aivo/i18n-contract (copied into a
// mutable string[] so `.includes(rawParam)` type-checks against arbitrary input).
const SUPPORTED_LOCALES: string[] = [...CONTRACT_LOCALES];

// All 10 supported locales ship server-side translation maps. The non-en/es files are
// en-seeded (each `translations/<locale>.ts` re-exports `{ ...en }`) — the platform i18n
// audit (`pnpm i18n:audit`) tracks that untranslated backlog and the human-review queue
// drains it. Frontends localize via their own message bundles (apps/web/messages,
// apps/help-center/messages, apps/mobile); this service is for shared/backend-rendered
// strings (emails, push, reports) that are not produced inside a client.
const TRANSLATIONS: Record<string, Record<string, string>> = {
  en,
  es,
  fr,
  de,
  pt,
  zh,
  ja,
  ko,
  ar,
  hi,
};

export function registerTranslationRoutes(app: FastifyInstance, db: any) {
  app.get("/api/i18n/locales", { schema: listLocalesSchema }, async () => {
    return {
      locales: SUPPORTED_LOCALES,
      default: "en",
      available: SUPPORTED_LOCALES,
      serverTranslations: Object.keys(TRANSLATIONS),
      note:
        "All 10 locales are available via frontend JSON files and " +
        "server-side translation maps (non-en/es seeded from en; see " +
        "translations/<locale>.ts headers). Server translations: " +
        Object.keys(TRANSLATIONS).join(", "),
      names: LOCALE_NATIVE_NAMES,
    };
  });

  app.get(
    "/api/i18n/translations/:locale",
    { schema: getTranslationsSchema },
    async (request, reply) => {
      const { locale } = request.params as any;
      if (!SUPPORTED_LOCALES.includes(locale)) {
        return reply
          .code(404)
          .send({ error: "Locale not supported", supported: SUPPORTED_LOCALES });
      }
      return {
        locale,
        translations: TRANSLATIONS[locale] || TRANSLATIONS.en,
        fallback: !TRANSLATIONS[locale],
      };
    },
  );

  app.get(
    "/api/i18n/translations/:locale/:namespace",
    { schema: getNamespaceTranslationsSchema },
    async (request, reply) => {
      const { locale, namespace } = request.params as any;
      const all = TRANSLATIONS[locale] || TRANSLATIONS.en;
      const filtered: Record<string, string> = {};
      for (const [key, val] of Object.entries(all)) {
        if (key.startsWith(namespace + ".")) filtered[key] = val;
      }
      return { locale, namespace, translations: filtered };
    },
  );

  app.get("/api/i18n/detect", { schema: detectLocaleSchema }, async (request) => {
    const acceptLang = (request.headers["accept-language"] || "en") as string;
    const parsed = acceptLang
      .split(",")
      .map((part) => {
        const [lang, q] = part.trim().split(";q=");
        return { locale: lang.split("-")[0].toLowerCase(), quality: q ? parseFloat(q) : 1.0 };
      })
      .sort((a, b) => b.quality - a.quality);

    const detected = parsed.find((p) => SUPPORTED_LOCALES.includes(p.locale));
    return {
      detected: detected?.locale || "en",
      confidence: detected ? detected.quality : 0.5,
      source: "accept-language",
      alternatives: parsed
        .filter((p) => SUPPORTED_LOCALES.includes(p.locale) && p.locale !== detected?.locale)
        .slice(0, 3)
        .map((p) => ({ locale: p.locale, confidence: p.quality })),
    };
  });

  app.get(
    "/api/i18n/content/:contentId/:locale",
    { schema: getLocalizedContentSchema },
    async (request, reply) => {
      const { contentId, locale } = request.params as any;
      return { contentId, locale, status: "original", content: null };
    },
  );
}
