import { LOCALE_NATIVE_NAMES } from "@aivo/i18n-contract";
import en from "../../../../messages/en.json";
import es from "../../../../messages/es.json";
import fr from "../../../../messages/fr.json";
import de from "../../../../messages/de.json";
import pt from "../../../../messages/pt.json";
import zh from "../../../../messages/zh.json";
import ja from "../../../../messages/ja.json";
import ko from "../../../../messages/ko.json";
import ar from "../../../../messages/ar.json";
import hi from "../../../../messages/hi.json";

export const catalogs = { en, es, fr, de, pt, zh, ja, ko, ar, hi };
export type GalleryLocale = keyof typeof catalogs;
export const localeNames: Record<GalleryLocale, string> = LOCALE_NATIVE_NAMES;
