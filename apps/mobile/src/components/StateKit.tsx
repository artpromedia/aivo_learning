import * as React from "react";
import { View, Text, ActivityIndicator, Pressable, StyleSheet } from "react-native";
import { C } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";

/** Result-shaped object from useData/useResult. */
export interface Res<T> {
  status: "loading" | "error" | "success";
  data?: T;
  reload: () => void;
}

export function Loading() {
  const t = useTranslations("mobile.states");
  return (
    <View style={s.wrap}>
      <ActivityIndicator color={C.primary} />
      <Text style={s.sub}>{t("loading")}</Text>
    </View>
  );
}

export function EmptyState({ title, body }: { title?: string; body?: string }) {
  const t = useTranslations("mobile.states");
  return (
    <View style={s.wrap}>
      <Text style={s.emoji}>🌱</Text>
      <Text style={s.title}>{title ?? t("emptyTitle")}</Text>
      <Text style={s.body}>{body ?? t("emptyBody")}</Text>
    </View>
  );
}

export function ErrorState({ onRetry }: { onRetry?: () => void }) {
  const t = useTranslations("mobile.states");
  return (
    <View style={s.wrap}>
      <Text style={s.emoji}>😕</Text>
      <Text style={s.title}>{t("errorTitle")}</Text>
      <Text style={s.body}>{t("errorBody")}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} style={s.retry} accessibilityRole="button">
          <Icon name="refresh" size={15} color="#fff" />
          <Text style={s.retryText}>{t("retry")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function PermissionDenied({ title, body }: { title?: string; body?: string }) {
  const t = useTranslations("mobile.states");
  return (
    <View style={s.wrap}>
      <View style={s.lockBubble}>
        <Icon name="lock" size={22} color="#8A8378" />
      </View>
      <Text style={s.title}>{title ?? t("permTitle")}</Text>
      <Text style={s.body}>{body ?? t("permBody")}</Text>
    </View>
  );
}

export function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <View style={s.fieldErr}>
      <Icon name="shield" size={13} color="#DC2626" />
      <Text style={s.fieldErrText}>{children}</Text>
    </View>
  );
}

/** Render-prop wrapper: loading / error / empty / success for any list surface. */
export function DataState<T>({
  r,
  isEmpty,
  children,
}: {
  r: Res<T>;
  isEmpty?: (d: T) => boolean;
  children: (d: T) => React.ReactNode;
}) {
  if (r.status === "loading") return <Loading />;
  if (r.status === "error") return <ErrorState onRetry={r.reload} />;
  const d = r.data as T;
  const empty = isEmpty ? isEmpty(d) : Array.isArray(d) && d.length === 0;
  if (empty) return <EmptyState />;
  return <>{children(d)}</>;
}

const s = StyleSheet.create({
  wrap: { padding: 34, alignItems: "center", justifyContent: "center" },
  emoji: { fontSize: 34, marginBottom: 8 },
  title: { fontWeight: "800", fontSize: 16, color: C.ink, marginBottom: 4, textAlign: "center" },
  body: { fontSize: 13.5, color: C.muted, textAlign: "center", lineHeight: 19, maxWidth: 280 },
  sub: { marginTop: 10, color: C.muted, fontWeight: "700" },
  retry: { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: C.primary, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10, marginTop: 14 },
  retryText: { color: "#fff", fontWeight: "800", fontSize: 13 },
  lockBubble: { width: 56, height: 56, borderRadius: 28, backgroundColor: "#F1ECE2", alignItems: "center", justifyContent: "center", marginBottom: 10 },
  fieldErr: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 },
  fieldErrText: { color: "#DC2626", fontWeight: "700", fontSize: 12.5 },
});
