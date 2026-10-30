import * as React from "react";
import { View, Text, Pressable, Share, StyleSheet } from "react-native";
import { C, FONT, RADIUS, TARGET, shadow } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Result } from "@mobile/shared";
import type { ResourceLibrary, ResourceLibraryItem, SavedResourceRef } from "@/lib/api";
import { apiUrl } from "@/lib/api/wire/base";
import { resolveGuide, slugifyGuideTitle, type GuideArticle } from "@/lib/parent-resource-guides";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { useData } from "@mobile/useData";
import { useTranslations, useLocale } from "@mobile/i18n";
import { DataState } from "@mobile/components/StateKit";
import { Card, Tag } from "@mobile/components/ui";
import { RecoveryCard } from "@mobile/components/RecoveryCard";

/**
 * Exact resource article by slug (web /parent/resources/[slug] and
 * /caregiver/resources/[slug] parity, P-07).
 *
 * The slug is CONSUMED from the RouteIntent — never dropped to the library
 * root. Resolution mirrors the web pages byte-for-byte:
 *   • parent: the server library + editorial rail (getResourceLibrary), the
 *     guide resolved by the same resolveGuide/withStableKeys helpers, and the
 *     written article body from the shared message catalog (t.raw articles.*)
 *     — degrading to the one-line description when an article is missing;
 *   • caregiver: the server-provided cards matched by slugified title.
 * Save/unsave writes the durable saved_resources list (server-confirmed);
 * share hands the canonical WEB url to the OS share sheet.
 */
export function ResourceDetail({ tablet }: { tablet?: boolean }) {
  const { role, goBack, canGoBack, navigate } = useApp();
  const intent = useRouteIntent("resource-detail");
  const { locale } = useLocale();
  const isCaregiver = role === "caregiver";
  const t = useTranslations(isCaregiver ? "caregiver.resources" : "parent.resources");
  const td = useTranslations("mobile.pages.resourceDetail");
  const tc = useTranslations("common");

  const slug = intent?.params.slug ?? "";
  const content = useData<ResourceLibrary | undefined>(
    () => api.getResourceLibrary(locale) as Promise<Result<ResourceLibrary | undefined>>,
    [locale],
    undefined as never,
  );
  const [savedOverride, setSavedOverride] = React.useState<SavedResourceRef[] | null>(null);

  const backToLibrary = () => {
    if (canGoBack) goBack();
    else navigate("resources");
  };

  if (!slug) {
    // Reached without a slug (stale restore / malformed link): honest
    // missing-parameter state — never the first article.
    return (
      <RecoveryCard
        kind="not-found"
        title={td("notFoundTitle")}
        body={td("notFoundBody")}
        actions={[{ label: td("backToLibrary"), onPress: backToLibrary }]}
      />
    );
  }

  return (
    <DataState<ResourceLibrary | undefined> r={content} isEmpty={(d) => !d}>
      {(data) => {
        if (isCaregiver) {
          const card = (data!.cards ?? []).find((c) => slugifyGuideTitle(c.title) === slug);
          if (!card) {
            return (
              <RecoveryCard
                kind="not-found"
                title={td("notFoundTitle")}
                body={td("notFoundBody")}
                actions={[{ label: td("backToLibrary"), onPress: backToLibrary }]}
              />
            );
          }
          const body = card.body.replace(/\{learner\}/g, tc("aLearner"));
          return (
            <View style={tablet ? { maxWidth: 700 } : undefined}>
              <BackRow label={t("title")} onPress={backToLibrary} />
              <View style={s.cgHead}>
                <Text style={s.cgEmoji}>{card.emoji}</Text>
                <Text style={s.h1} accessibilityRole="header">{card.title}</Text>
              </View>
              <Card><Text style={s.paragraph}>{body}</Text></Card>
              <ShareButton label={td("share")} path={`/caregiver/resources/${slug}`} title={card.title} />
            </View>
          );
        }

        // Parent: the server library items already carry their stable keys
        // (materialized from the same catalogs the web page re-keys), so the
        // shared resolveGuide matches key-first, slugified-title second.
        const recommended = data!.recommended ?? [];
        const library = data!.library ?? [];
        const item = resolveGuide(slug, [...recommended, ...library]);
        if (!item) {
          return (
            <RecoveryCard
              kind="not-found"
              title={td("notFoundTitle")}
              body={td("notFoundBody")}
              actions={[{ label: td("backToLibrary"), onPress: backToLibrary }]}
            />
          );
        }
        const savedList = savedOverride ?? data!.saved ?? [];
        const saved = savedList.some((r) => r.resourceKey === item.key);
        const category = data!.categories?.[item.cat] ?? t(`categories.${item.cat}`);
        // The written guide body from the shared catalog; a missing article
        // degrades to the description, mirroring the web page.
        let article: GuideArticle | null = null;
        try {
          const raw = t.raw<GuideArticle>(`articles.${item.key}`);
          if (raw && typeof raw === "object" && Array.isArray(raw.sections)) article = raw;
        } catch {
          article = null;
        }
        const related = [...recommended, ...library]
          .filter((r) => r.key !== item.key && r.cat === item.cat)
          .slice(0, 3);

        const toggleSave = async () => {
          const res = await api.setResourceSaved(item.key, !saved, { title: item.title, category: item.cat });
          if (res.status === "success" && res.data) setSavedOverride(res.data.saved);
        };

        return (
          <View style={tablet ? { maxWidth: 700 } : undefined}>
            <BackRow label={t("title")} onPress={backToLibrary} />
            <Text style={s.h1} accessibilityRole="header">{item.title}</Text>
            <View style={s.metaRow}>
              <Tag label={category} tone="info" />
              <Pressable
                onPress={toggleSave}
                accessibilityRole="button"
                accessibilityState={{ selected: saved }}
                accessibilityLabel={`${saved ? t("unsave") : t("save")}: ${item.title}`}
                style={s.saveBtn}
              >
                <Text style={[s.saveStar, saved && { color: C.primary }]}>{saved ? "★" : "☆"}</Text>
                <Text style={s.saveLabel}>{saved ? t("savedTag") : t("save")}</Text>
              </Pressable>
            </View>
            <Card style={{ marginTop: 14 }}>
              {article ? (
                <>
                  <Text style={s.paragraph}>{article.intro}</Text>
                  {article.sections.map((sec) => (
                    <View key={sec.heading} style={{ marginTop: 16 }}>
                      <Text style={s.h2} accessibilityRole="header">{sec.heading}</Text>
                      <Text style={[s.paragraph, { marginTop: 5 }]}>{sec.body}</Text>
                    </View>
                  ))}
                  <View style={s.takeaway}>
                    <Text style={s.takeawayLabel}>{t("articleTakeaway")}</Text>
                    <Text style={s.takeawayText}>{article.takeaway}</Text>
                  </View>
                </>
              ) : (
                <Text style={s.paragraph}>{item.desc}</Text>
              )}
            </Card>
            <ShareButton label={td("share")} path={`/parent/resources/${slug}`} title={item.title} />
            {related.length > 0 ? (
              <>
                <Text style={s.relatedHead}>{td("related")}</Text>
                <View style={{ gap: 10 }}>
                  {related.map((r) => (
                    <RelatedRow key={r.key} item={r} intentPath={`/parent/resources/${slugifyGuideTitle(r.title)}`} />
                  ))}
                </View>
              </>
            ) : null}
          </View>
        );
      }}
    </DataState>
  );
}

function BackRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={s.back}>
      <Text style={s.backText}>←  {label}</Text>
    </Pressable>
  );
}

function ShareButton({ label, path, title }: { label: string; path: string; title: string }) {
  const share = () => {
    // The canonical web URL — the same record on either platform.
    void Share.share({ message: `${title}\n${apiUrl(path)}` }).catch(() => {});
  };
  return (
    <Pressable onPress={share} accessibilityRole="button" style={s.shareBtn}>
      <Text style={s.shareText}>{label}</Text>
    </Pressable>
  );
}

function RelatedRow({ item, intentPath }: { item: ResourceLibraryItem & { key: string }; intentPath: string }) {
  const { navigate, intent } = useApp();
  const open = () => {
    const slug = intentPath.split("/").pop() ?? "";
    navigate("resource-detail", {
      intent: navIntent({
        canonicalPath: intentPath,
        role: intent?.role ?? null,
        screen: "resource-detail",
        params: { slug },
        parentDestination: "resources",
      }),
    });
  };
  return (
    <Pressable onPress={open} accessibilityRole="button" style={s.relatedRow}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={s.relatedTitle} numberOfLines={1}>{item.title}</Text>
        <Text style={s.relatedDesc} numberOfLines={2}>{item.desc}</Text>
      </View>
      <Text style={s.relatedArrow}>→</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  back: { alignSelf: "flex-start", minHeight: TARGET.min, justifyContent: "center", marginBottom: 6 },
  backText: { color: C.primary, fontWeight: "800", fontSize: 13.5 },
  h1: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 24, color: C.ink, marginTop: 4 },
  h2: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16.5, color: C.ink },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 10 },
  saveBtn: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: TARGET.min, paddingHorizontal: 8 },
  saveStar: { fontSize: 20, color: C.muted },
  saveLabel: { fontWeight: "800", fontSize: 12.5, color: C.ink2 },
  paragraph: { fontSize: 14.5, lineHeight: 22, color: C.ink2, fontFamily: FONT.adultRegular },
  takeaway: { marginTop: 18, borderWidth: 2, borderColor: C.primaryWash3, backgroundColor: C.primaryWash, borderRadius: RADIUS.md, padding: 14 },
  takeawayLabel: { fontSize: 11.5, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.5, color: C.primary },
  takeawayText: { marginTop: 4, fontSize: 14, fontWeight: "700", lineHeight: 21, color: C.ink },
  shareBtn: { alignSelf: "flex-start", borderWidth: 1, borderColor: C.border, backgroundColor: C.card, borderRadius: RADIUS.md, paddingHorizontal: 16, minHeight: TARGET.min, justifyContent: "center", marginTop: 14, ...shadow(2) },
  shareText: { fontWeight: "800", fontSize: 13.5, color: C.primary },
  relatedHead: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 16, color: C.ink, marginTop: 20, marginBottom: 10 },
  relatedRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: 14 },
  relatedTitle: { fontWeight: "800", fontSize: 14, color: C.ink },
  relatedDesc: { fontSize: 12.5, color: C.muted, marginTop: 2 },
  relatedArrow: { fontWeight: "800", fontSize: 16, color: C.muted },
  cgHead: { flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4, marginBottom: 12 },
  cgEmoji: { fontSize: 26 },
});
