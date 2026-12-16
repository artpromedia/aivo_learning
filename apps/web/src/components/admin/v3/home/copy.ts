import labels from "./copy.json";

type HomeCopy = Readonly<typeof labels.en>;
const translations: Record<keyof typeof labels, HomeCopy> = labels;

export function homeCopy(locale: string): HomeCopy {
  const code = locale.toLowerCase().split(/[-_]/)[0] ?? "";
  return Object.hasOwn(translations, code)
    ? translations[code as keyof typeof translations]
    : translations.en;
}
