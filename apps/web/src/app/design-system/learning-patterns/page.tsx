import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { notFound } from "next/navigation";
import { NextIntlClientProvider } from "next-intl";
import { locales, type Locale } from "@/i18n/config";
import { designSystemVisible } from "../visibility";
import LearningPatternsGallery from "./LearningPatternsGallery";
import NovaGallery from "./NovaGallery";
import OrderPracticeGallery from "./OrderPracticeGallery";

export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function LearningPatternsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!designSystemVisible()) notFound();
  const query = await searchParams;
  const candidate = typeof query.locale === "string" ? query.locale : "en";
  const locale = (locales.includes(candidate as Locale) ? candidate : "en") as Locale;
  const messageDirectory =
    path.basename(process.cwd()) === "web"
      ? path.join(process.cwd(), "messages")
      : path.join(process.cwd(), "apps/web/messages");
  const messages = JSON.parse(await readFile(path.join(messageDirectory, `${locale}.json`), "utf8"));
  const initialState = Object.fromEntries(
    ["pattern", "register", "level", "rm", "ls", "locale", "nova"].flatMap((key) =>
      typeof query[key] === "string" ? [[key, query[key] as string]] : [],
    ),
  );
  return (
    <div dir={locale === "ar" ? "rtl" : "ltr"}>
      <NextIntlClientProvider locale={locale} messages={messages}>
        {query.practice === "order" ? (
          <OrderPracticeGallery initialState={initialState} />
        ) : query.nova ? (
          <NovaGallery initialState={initialState} />
        ) : (
          <LearningPatternsGallery initialState={initialState} />
        )}
      </NextIntlClientProvider>
    </div>
  );
}
