import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { fail, getActor, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { savedResources } from "@/server/db/schema";
import { loadMessages } from "@/i18n/request";
import { defaultLocale, isValidLocale, type Locale } from "@/i18n/config";
import {
  LIBRARY_GUIDE_KEYS,
  RECOMMENDED_GUIDE_KEYS,
  withStableKeys,
} from "@/lib/parent-resource-guides";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface LibraryItem {
  key: string;
  title: string;
  desc: string;
  cat: string;
}
interface CaregiverCard {
  emoji: string;
  title: string;
  body: string;
  cta: string;
}

function toLibraryItems(raw: unknown, keys: readonly string[]): LibraryItem[] {
  if (!Array.isArray(raw)) return [];
  return withStableKeys(
    raw
      .filter((r): r is Record<string, string> => !!r && typeof r === "object")
      .map((r, i) => ({ title: r.title ?? String(i), desc: r.desc ?? "", cat: r.cat ?? "" })),
    keys,
  ).filter((r) => r.title.length > 0);
}

/**
 * Guardian resource library — SERVER-provided content + the user's real saved
 * list. The editorial copy lives in the i18n catalogs (one source of truth
 * for translators); this route materializes the active locale's content so
 * clients (mobile especially) render server-driven data instead of bundling
 * content decisions, and joins the caller's durable saved resources.
 */
export async function GET(req: Request): Promise<NextResponse> {
  const actor = await getActor();
  if (!actor) return fail("UNAUTHENTICATED", "Sign in to load resources.", 401);

  const url = new URL(req.url);
  const rawLocale = url.searchParams.get("locale") ?? defaultLocale;
  const locale: Locale = isValidLocale(rawLocale) ? rawLocale : defaultLocale;
  const messages = (await loadMessages(locale)) as Record<string, any>;

  const parentNs = messages?.parent?.resources ?? {};
  const caregiverNs = messages?.caregiver?.resources ?? {};

  const db = await getDb();
  const saved = await db
    .select({
      resourceKey: savedResources.resourceKey,
      title: savedResources.title,
      category: savedResources.category,
    })
    .from(savedResources)
    .where(eq(savedResources.userId, actor.id));

  return ok({
    locale,
    recommended: toLibraryItems(parentNs.recommended, RECOMMENDED_GUIDE_KEYS),
    library: toLibraryItems(parentNs.list, LIBRARY_GUIDE_KEYS),
    categories: (parentNs.categories ?? {}) as Record<string, string>,
    cards: (Array.isArray(caregiverNs.cards) ? caregiverNs.cards : []) as CaregiverCard[],
    saved,
  });
}
