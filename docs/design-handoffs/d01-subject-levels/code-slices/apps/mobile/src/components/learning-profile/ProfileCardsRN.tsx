import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { AREA_COLOR, F, R, T, TARGET, TONE } from "./theme-bridge";
import { Chip, CoverageChipRN, type CoverageState } from "./Chips";
import { s } from "./strings";

/* ---------- Discovery bundle (four rows) ---------- */
export interface DiscoveryRow { key: "math" | "ela" | "speech" | "sel"; state: CoverageState; label?: string }
export function DiscoveryBundleProgressRN({ rows, status, pausedAfter, footer, resumable, online, onResume }: {
  rows: DiscoveryRow[]; status: "not_started" | "in_progress" | "paused" | "complete"; pausedAfter?: number; footer?: string; resumable: boolean; online: boolean; onResume?: () => void;
}) {
  const statusTone = status === "complete" ? TONE.emerald : status === "paused" ? TONE.orange : status === "in_progress" ? TONE.violet : TONE.slate;
  return (
    <View style={st.card}>
      <View style={st.between}>
        <Text style={st.eyebrow}>{s("discovery.title")}</Text>
        <Chip label={s(`discovery.status.${status}` as never, { n: pausedAfter ?? 0 })} tone={statusTone} />
      </View>
      <Text style={st.note}>{footer ?? s("discovery.body")}</Text>
      {rows.map((r) => (
        <View key={r.key} style={st.discoveryRow}>
          <Text style={st.rowTitle}>{s(`subjects.${r.key}` as never)}</Text>
          <CoverageChipRN state={r.state} label={r.label} />
        </View>
      ))}
      {resumable && onResume ? (
        <Pressable onPress={online ? onResume : undefined} disabled={!online} accessibilityRole="button" accessibilityState={{ disabled: !online }} style={[st.ghost, !online && { opacity: 0.6 }]}>
          <Text style={st.ghostText}>{online ? s("discovery.resume") : s("discovery.resumeOffline")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/* ---------- Speech & language ---------- */
export interface CommunicationModel { dims: Array<{ label: string; value: string }>; accessMode: string; assessed: boolean; learnerName: string; deferredBody?: string }
export function CommunicationProfileCardRN({ model, coverage }: { model: CommunicationModel; coverage: CoverageState }) {
  return (
    <View style={st.card}>
      <View style={st.between}>
        <View style={st.titleRow}><View style={[st.dot, { backgroundColor: AREA_COLOR.speech }]} /><Text style={st.title}>{s("subjects.speech")}</Text></View>
        <CoverageChipRN state={coverage} />
      </View>
      <Chip label={s("speech.badge")} tone={TONE.pink} />
      {model.assessed ? (
        <>
          {model.dims.map((d) => (
            <View key={d.label} style={st.between}><Text style={st.rowLabel}>{d.label}</Text><Text style={st.rowValue}>{d.value}</Text></View>
          ))}
          <View style={st.between}><Text style={st.rowLabel}>{s("speech.accessMode")}</Text><Text style={st.rowValue}>{model.accessMode}</Text></View>
        </>
      ) : (
        <Text style={st.body}>{model.deferredBody ?? s("speech.deferred", { name: model.learnerName })}</Text>
      )}
    </View>
  );
}

/* ---------- SEL ---------- */
export interface SELModel { strengths: string[]; skills: Array<{ label: string; value: string | null; conflict?: boolean }>; sourcesLine: string | null }
export function SELProfileCardRN({ model, coverage }: { model: SELModel; coverage: CoverageState }) {
  return (
    <View style={st.card}>
      <View style={st.between}>
        <View style={st.titleRow}><View style={[st.dot, { backgroundColor: AREA_COLOR.sel }]} /><Text style={st.title}>{s("subjects.sel")}</Text></View>
        <CoverageChipRN state={coverage} />
      </View>
      <Chip label={s("sel.badge")} tone={TONE.violet} />
      {model.strengths.length ? (
        <View style={st.wrap}>{model.strengths.map((x) => <Chip key={x} label={x} tone={TONE.emerald} />)}</View>
      ) : null}
      {model.skills.map((k) => (
        <View key={k.label} style={st.between}>
          <Text style={st.rowLabel}>{k.label}</Text>
          <View style={{ alignItems: "flex-end", gap: 2, flexShrink: 1 }}>
            {k.conflict ? <Chip label={s("sel.sourcesDiffer")} tone={TONE.orange} small /> : null}
            <Text style={[st.rowValue, !k.value && { color: T.muted }]}>{k.value ?? s("sel.notDescribed")}</Text>
          </View>
        </View>
      ))}
      {model.sourcesLine ? <Text style={st.note}>{model.sourcesLine}</Text> : null}
    </View>
  );
}

/* ---------- Banner ---------- */
export function ProfileRevisionBannerRN({ kind, version, syncedAt }: { kind: "offline" | "newerPending"; version?: number; syncedAt?: string }) {
  const tone = kind === "offline" ? TONE.offline : { bg: TONE.amber.bg, fg: "#78350F", border: "#FDE68A" };
  return (
    <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={[st.banner, { backgroundColor: tone.bg, borderColor: tone.border }]}>
      <Text style={[st.bannerText, { color: tone.fg }]}>{s(`banner.${kind}`, { version: version ?? "", syncedAt: syncedAt ?? "" })}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: T.card, borderRadius: R.card, borderWidth: 1, borderColor: T.border, padding: 14, gap: 8 },
  between: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 8 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  title: { fontFamily: F.bold, fontSize: 14, color: T.ink },
  eyebrow: { fontFamily: F.bold, fontSize: 13, color: T.muted, textTransform: "uppercase", letterSpacing: 0.4 },
  discoveryRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", borderTopWidth: 1, borderTopColor: T.border, paddingTop: 10, minHeight: 36 },
  rowTitle: { fontFamily: F.bold, fontSize: 13.5, color: T.ink },
  rowLabel: { fontFamily: F.body, fontSize: 12.5, color: T.muted },
  rowValue: { fontFamily: F.bold, fontSize: 12.5, color: T.ink, textAlign: "right", flexShrink: 1 },
  body: { fontFamily: F.body, fontSize: 12.5, lineHeight: 18, color: T.muted },
  note: { fontFamily: F.body, fontSize: 11.5, lineHeight: 17, color: T.muted },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  ghost: { minHeight: TARGET - 4, alignItems: "center", justifyContent: "center", borderRadius: R.pill, borderWidth: 1, borderColor: T.border, backgroundColor: T.card },
  ghostText: { fontFamily: F.bold, fontSize: 13, color: T.ink },
  banner: { flexDirection: "row", gap: 10, borderRadius: 14, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  bannerText: { fontFamily: F.body, fontSize: 12.5, lineHeight: 17, flexShrink: 1 },
});
