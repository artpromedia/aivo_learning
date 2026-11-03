import { LOCALE_NATIVE_NAMES } from "@aivo/i18n-contract";
import en from "../../../../../../messages-fragments/en.json";
import es from "../../../../../../messages-fragments/es.json";
import fr from "../../../../../../messages-fragments/fr.json";
import de from "../../../../../../messages-fragments/de.json";
import pt from "../../../../../../messages-fragments/pt.json";
import zh from "../../../../../../messages-fragments/zh.json";
import ja from "../../../../../../messages-fragments/ja.json";
import ko from "../../../../../../messages-fragments/ko.json";
import ar from "../../../../../../messages-fragments/ar.json";
import hi from "../../../../../../messages-fragments/hi.json";

export const catalogs = { en, es, fr, de, pt, zh, ja, ko, ar, hi };
export type GalleryLocale = keyof typeof catalogs;
export const localeNames: Record<GalleryLocale, string> = LOCALE_NATIVE_NAMES;
