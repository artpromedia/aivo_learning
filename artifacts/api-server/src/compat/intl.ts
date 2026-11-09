import { cookies, headers } from "./request-context";
import { createTranslator } from "use-intl/core";
import en from "../../messages/en.json";
export const getRequestConfig = (fn: unknown) => fn;
export async function getLocale() {
  const preferred = (await cookies()).get("aivo_locale")?.value;
  return preferred ?? (await headers()).get("accept-language")?.split(",")[0]?.split("-")[0] ?? "en";
}
export async function getMessages() {
  const locale = await getLocale();
  if (locale === "en") return en;
  try {
    const { readFile } = await import("node:fs/promises");
    const parsed = JSON.parse(await readFile(new URL(`../../messages/${locale.replace(/[^a-z]/g,"")}.json`,import.meta.url),"utf8"));
    return {...en,...parsed};
  } catch { return en; }
}
export async function getTranslations(namespace?: string) {
  return createTranslator({locale:await getLocale(),messages:await getMessages(),namespace});
}
