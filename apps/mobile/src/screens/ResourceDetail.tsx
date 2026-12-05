import * as React from "react";
import { View, Pressable, Share, StyleSheet } from "react-native";
import { Text } from "../components/ApprovedType";
import { C, FONT, RADIUS, SPACE, TARGET } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { api } from "@mobile/shared";
import type { Result } from "@mobile/shared";
import type { ResourceLibrary, ResourceLibraryItem, SavedResourceRef } from "@/lib/api";
import { apiUrl } from "@/lib/api/wire/base";
import { resolveGuide, slugifyGuideTitle, type GuideArticle } from "@/lib/parent-resource-guides";
import { useApp, useRouteIntent } from "@mobile/AppContext";
import { navIntent } from "@mobile/routeParity";
import { useData } from "@mobile/useData";
import { useTranslations, useLocale } from "@mobile/i18n";
import { RecoveryCard } from "@mobile/components/RecoveryCard";
import { MobileButton, MobileCard, MobileState } from "@mobile/components/mobile-foundation";
import { ResultState, ScreenTitle, StatusBadge } from "@mobile/components/mobile-staff-caregiver";
import { DirArrow } from "@mobile/components/DirArrow";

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
  const resourceT = useTranslations("mobileStaffCaregiver.resources");
  const td = useTranslations("mobile.pages.resourceDetail");
  const tc = useTranslations("common");

  const slug = intent?.params.slug ?? "";
  const content = useData<ResourceLibrary | undefined>(
    () => api.getResourceLibrary(locale) as Promise<Result<ResourceLibrary | undefined>>,
    [locale],
    undefined as never,
  );
  const [savedOverride, setSavedOverride] = React.useState<SavedResourceRef[] | null>(null);
  const [saveError, setSaveError] = React.useState(false);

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
    <ResultState<ResourceLibrary | undefined> r={content}>
      {(data) => {
        if (!data) return <MobileState kind="unavailable" onRetry={content.reload} />;
        if (isCaregiver) {
          const card = (data.cards ?? []).find((c) => slugifyGuideTitle(c.title) === slug);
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
                <Icon name="resources" color={C.primary} size={24} />
                <Text style={s.h1} accessibilityRole="header">{card.title}</Text>
              </View>
              <MobileCard><Text style={s.paragraph}>{body}</Text></MobileCard>
              <ShareButton label={td("share")} path={`/caregiver/resources/${slug}`} title={card.title} />
            </View>
          );
        }

        // Parent: the server library items already carry their stable keys
        // (materialized from the same catalogs the web page re-keys), so the
        // shared resolveGuide matches key-first, slugified-title second.
        const recommended = data.recommended ?? [];
        const library = data.library ?? [];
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
        const savedList = savedOverride ?? data.saved ?? [];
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
          setSaveError(false);
          try {
            const res = await api.setResourceSaved(item.key, !saved, { title: item.title, category: item.cat });
            if (res.status === "success" && res.data) setSavedOverride(res.data.saved);
            else setSaveError(true);
          } catch {
            setSaveError(true);
          }
        };

        return (
          <View style={tablet ? { maxWidth: 700 } : undefined}>
            <BackRow label={t("title")} onPress={backToLibrary} />
            <ScreenTitle title={item.title} />
            <View style={s.metaRow}>
              <StatusBadge label={category} tone="info" />
              <Pressable
                onPress={toggleSave}
                accessibilityRole="button"
                accessibilityState={{ selected: saved }}
                accessibilityLabel={`${saved ? resourceT("unsave") : resourceT("save")}: ${item.title}`}
                style={s.saveBtn}
              >
                <Icon name="resources" color={saved ? C.primary : C.muted} size={20} />
                <Text style={s.saveLabel}>{saved ? resourceT("savedTag") : resourceT("save")}</Text>
              </Pressable>
            </View>
            {saveError ? <MobileState kind="error" /> : null}
            <MobileCard style={{ marginTop: SPACE.md }}>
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
                    <Text style={s.takeawayLabel}>{resourceT("articleTakeaway")}</Text>
                    <Text style={s.takeawayText}>{article.takeaway}</Text>
                  </View>
                </>
              ) : (
                <Text style={s.paragraph}>{item.desc}</Text>
              )}
            </MobileCard>
            <ShareButton label={td("share")} path={`/parent/resources/${slug}`} title={item.title} />
            {related.length > 0 ? (
              <>
                <Text style={s.relatedHead}>{td("related")}</Text>
                <View style={{ gap: SPACE.sm }}>
                  {related.map((r) => (
                    <RelatedRow key={r.key} item={r} intentPath={`/parent/resources/${slugifyGuideTitle(r.title)}`} />
                  ))}
                </View>
              </>
            ) : null}
          </View>
        );
      }}
    </ResultState>
  );
}

function BackRow({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={s.back}>
      <Text style={s.backText}><DirArrow dir="back" />{"  "}{label}</Text>
    </Pressable>
  );
}

function ShareButton({ label, path, title }: { label: string; path: string; title: string }) {
  const share = () => {
    // The canonical web URL — the same record on either platform.
    void Share.share({ message: `${title}\n${apiUrl(path)}` }).catch(() => {});
  };
  return <MobileButton label={label} variant="outline" onPress={share} />;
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
      <Text style={s.relatedArrow}><DirArrow dir="forward" /></Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  back: { alignSelf: "flex-start", minHeight: TARGET.min, justifyContent: "center", marginBottom: SPACE.xs },
  backText: { color: C.primary, fontWeight: "800", fontSize: 14 },
  h1: { fontFamily: FONT.heading, fontWeight: "700", fontSize: 22, color: C.ink, marginTop: SPACE.xs },
  h2: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.ink },
  metaRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: SPACE.sm },
  saveBtn: { flexDirection: "row", alignItems: "center", gap: SPACE.xs, minHeight: TARGET.min, paddingHorizontal: SPACE.xs },
  saveLabel: { fontWeight: "800", fontSize: 12, color: C.ink2 },
  paragraph: { fontSize: 16, lineHeight: 22, color: C.ink2, fontFamily: FONT.adultRegular },
  takeaway: { marginTop: SPACE.lg, borderWidth: 2, borderColor: C.primaryWash3, backgroundColor: C.primaryWash, borderRadius: RADIUS.md, padding: SPACE.md },
  takeawayLabel: { fontSize: 12, fontWeight: "800", letterSpacing: 0.5, color: C.primary },
  takeawayText: { marginTop: SPACE.xs, fontSize: 16, fontWeight: "700", lineHeight: 21, color: C.ink },
  relatedHead: { fontFamily: FONT.headingMd, fontWeight: "700", fontSize: 18, color: C.ink, marginTop: SPACE.lg, marginBottom: SPACE.sm },
  relatedRow: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg, padding: SPACE.md },
  relatedTitle: { fontWeight: "800", fontSize: 14, color: C.ink },
  relatedDesc: { fontSize: 14, color: C.muted, marginTop: SPACE.xs },
  relatedArrow: { fontWeight: "800", fontSize: 16, color: C.muted },
  cgHead: { flexDirection: "row", alignItems: "center", gap: SPACE.sm, marginTop: SPACE.xs, marginBottom: SPACE.sm },
});
