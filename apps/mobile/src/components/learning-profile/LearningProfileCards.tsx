/**
 * Native twins of the four-area learning-profile cards (D01 16). They render
 * the SAME honest states the web cards do, through the SAME shared model
 * (lib/family/learning-profile-model) and copy (parent.learningProfile.*):
 *   - a band level is a working range and NEVER exactGradeEquivalent; a point
 *     renders only under a valid artifact, else it degrades;
 *   - a missing ELA subdomain reads "not yet measured", never its sibling's;
 *   - Speech/SEL carry no academic field and render the typed pending body
 *     until a governed producer exists;
 *   - every string is an i18n key (audit:copy), every colour a token
 *     (audit:design), and targets are 48dp (24-ACCESSIBILITY).
 */
import * as React from "react";
import { View, Pressable, StyleSheet } from "react-native";
import { Text } from "../ApprovedType";
import type {
  CommunicationProfile,
  CoverageState,
  DiscoveryAreaKey,
  ElaSubdomainKey,
  SelProfile,
} from "@aivo/aivo-intelligence-contracts";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import type { FamilyAcademicPlacement } from "@/lib/api/family-learning-profile";
import { profileGradeText } from "@/components/parent/learning-profile/grade-label";
import {
  coverageChipFor,
  precisionLabelFor,
  type DiscoveryAreaRow,
  type PrecisionLabel,
  type SubdomainRow,
} from "@/lib/family/learning-profile-model";
import {
  AREA_COLOR,
  COVERAGE_TONE,
  F,
  GOVERNANCE_TONE,
  OFFLINE_TONE,
  PRECISION_TONE,
  R,
  T,
} from "./theme-bridge";

const CONDITION_LEAVES: Record<string, string> = {
  hint_given: "hint_given",
  visual_model_shown: "visual_model_shown",
  worked_example_shown: "worked_example_shown",
};

const SPEECH_PENDING: Record<string, "not_started" | "assessing" | "inaccessible" | "unsupported" | "deferred"> = {
  not_started: "not_started",
  assessing: "assessing",
  insufficient: "assessing",
  inaccessible: "inaccessible",
  unsupported: "unsupported",
  deferred: "deferred",
  sufficient: "not_started",
  provisional: "not_started",
};

const SEL_PENDING: Record<string, "not_started" | "assessing" | "unsupported" | "provisional"> = {
  not_started: "not_started",
  assessing: "assessing",
  insufficient: "assessing",
  provisional: "provisional",
  unsupported: "unsupported",
  inaccessible: "unsupported",
  deferred: "unsupported",
  sufficient: "not_started",
};

export function CoverageChipRN({
  state,
  subdomains,
  stale,
}: {
  state: CoverageState | null;
  subdomains?: readonly { key: ElaSubdomainKey; state: CoverageState | null }[] | null;
  stale?: boolean;
}) {
  const t = useTranslations("parent.learningProfile.fourAreas");
  const chip = coverageChipFor({ state, subdomains }, { stale });
  const tone = COVERAGE_TONE[chip.tone];
  const label = chip.parts
    ? t("coverageElaParts", { reading: t(`coverage.${chip.parts.reading}`), writing: t(`coverage.${chip.parts.writing}`) })
    : t(`coverage.${chip.labelKey}`);
  return (
    <View style={[s.chip, { backgroundColor: tone.bg }]}>
      <Text style={[s.chipText, { color: tone.fg }]}>{label}</Text>
    </View>
  );
}

export function PlacementPrecisionLabelRN({ precision }: { precision: PrecisionLabel }) {
  const t = useTranslations("parent.learningProfile");
  const tone = PRECISION_TONE[precision.labelKey];
  let label: string;
  switch (precision.labelKey) {
    case "point":
      label = t("fourAreas.precision.point");
      break;
    case "pointTestOnly":
      label = t("fourAreas.precision.pointTestOnly");
      break;
    case "band":
      label = t("fourAreas.precision.band");
      break;
    default:
      label = t("levelUnknown");
  }
  return (
    <View style={[s.chip, { backgroundColor: tone.bg }]}>
      <Text style={[s.chipText, { color: tone.fg }]}>{label}</Text>
    </View>
  );
}

function IndependentValueText({ precision }: { precision: PrecisionLabel }) {
  const t = useTranslations("parent.learningProfile");
  if (precision.kind === "point" && precision.value !== null) {
    return <Text style={s.value}>{String(precision.value)}</Text>;
  }
  if (precision.kind === "band" && precision.bandLabel) {
    return <Text style={s.value}>{t("bandLevel", { band: precision.bandLabel })}</Text>;
  }
  return <Text style={s.value}>{t("levelUnknown")}</Text>;
}

/** Math / ELA academic card, collapsible (chevron rotates; accessibilityState expanded). */
export function SubjectPlacementCardRN({
  area,
  placement,
  subdomains,
  coverage,
  stale,
  expanded,
  onToggle,
}: {
  area: DiscoveryAreaKey;
  placement: FamilyAcademicPlacement | null;
  subdomains?: SubdomainRow[];
  coverage: Pick<DiscoveryAreaRow, "state" | "subdomains">;
  stale?: boolean;
  expanded: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations("parent.learningProfile");
  const tf = useTranslations("parent.learningProfile.fourAreas");
  const tMeta = useTranslations("mobile.components.learnerMeta");
  const precision = precisionLabelFor(placement);
  const conditions = placement?.supportedEvidence?.conditionKeys ?? null;
  const supportedLevel = conditions && placement?.currentSupportedLevel ? placement.currentSupportedLevel : null;
  const conditionLabels = (conditions ?? [])
    .map((k) => CONDITION_LEAVES[k])
    .filter((leaf): leaf is string => Boolean(leaf))
    .map((leaf) => tf(`conditions.${leaf}`));

  return (
    <View style={s.card} testID={`area-${area}`}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={s.cardHeader}
      >
        <View style={s.rowCenter}>
          <View style={[s.dot, { backgroundColor: AREA_COLOR[area] }]} />
          <Text style={s.cardTitle}>{t(`subjects.${area}`)}</Text>
        </View>
        <View style={s.rowCenter}>
          <CoverageChipRN
            state={coverage.state}
            subdomains={coverage.subdomains?.map((sd) => ({ key: sd.key, state: sd.state }))}
            stale={stale}
          />
          <View style={{ transform: [{ rotate: expanded ? "90deg" : "0deg" }], marginLeft: 6 }}>
            <Icon name="chevron" size={16} color={T.muted} />
          </View>
        </View>
      </Pressable>

      {expanded && (
        <View style={s.cardBody}>
          {area === "ela" && subdomains ? (
            <>
              <Text style={s.sectionLabel}>{tf("insideEla")}</Text>
              {subdomains.map((row) => (
                <View key={row.key} style={s.subRow} testID={`subdomain-${row.key}`}>
                  <View style={s.rowBetween}>
                    <Text style={s.factLabel}>{t(`subjects.${row.key}`)}</Text>
                    <PlacementPrecisionLabelRN precision={row.precision} />
                  </View>
                  {row.placement ? <IndependentValueText precision={row.precision} /> : <Text style={s.value}>{t("levelUnknown")}</Text>}
                </View>
              ))}
              <Text style={s.note}>{tf("precision.elaNote")}</Text>
            </>
          ) : (
            <>
              <View style={s.rowBetween}>
                <Text style={s.factLabel}>{tf("independent")}</Text>
                <PlacementPrecisionLabelRN precision={precision} />
              </View>
              <IndependentValueText precision={precision} />
              <View style={[s.rowBetween, { marginTop: 8 }]}>
                <Text style={s.factLabel}>{tf("curriculumTarget")}</Text>
                <Text style={s.value}>{profileGradeText(tMeta, placement?.targetGrade, t("notSet"))}</Text>
              </View>
              <View style={[s.rowBetween, { marginTop: 8 }]}>
                <Text style={s.factLabel}>{tf("supported")}</Text>
                {supportedLevel ? (
                  <Text style={s.value}>{t("bandLevel", { band: supportedLevel })}</Text>
                ) : (
                  <Text style={s.muted}>{tf("supportedNone")}</Text>
                )}
              </View>
              {conditionLabels.length > 0 && <Text style={s.note}>{conditionLabels.join(" · ")}</Text>}
              {precision.kind === "band" && <Text style={s.note}>{tf("precision.bandNote")}</Text>}
            </>
          )}
        </View>
      )}
    </View>
  );
}

export function CommunicationProfileCardRN({
  profile,
  coverage,
  learnerName,
}: {
  profile: CommunicationProfile | null;
  coverage: CoverageState | null;
  learnerName: string;
}) {
  const t = useTranslations("parent.learningProfile.speech");
  if (!profile) {
    const pendingKey = SPEECH_PENDING[coverage ?? "not_started"] ?? "not_started";
    return (
      <View style={s.card} testID="area-speech">
        <View style={s.rowCenter}>
          <View style={[s.dot, { backgroundColor: AREA_COLOR.speech }]} />
          <Text style={s.cardTitle}>{t("title")}</Text>
        </View>
        <Text style={s.badge}>{t("badge")}</Text>
        <View style={s.pending}>
          <Text style={s.pendingTitle}>{t(`pending.${pendingKey}.title`)}</Text>
          <Text style={s.note}>{t(`pending.${pendingKey}.body`, { name: learnerName })}</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={s.card} testID="area-speech">
      <View style={s.rowCenter}>
        <View style={[s.dot, { backgroundColor: AREA_COLOR.speech }]} />
        <Text style={s.cardTitle}>{t("title")}</Text>
      </View>
      {profile.dimensions.map((d) => {
        const dimKey = d.key;
        return (
          <View key={d.key} style={[s.rowBetween, { marginTop: 6 }]}>
            <Text style={s.factLabel}>{t(`dimensions.${dimKey}`)}</Text>
            <Text style={s.value}>{d.level}</Text>
          </View>
        );
      })}
      <View style={[s.rowBetween, { marginTop: 8 }]}>
        <Text style={s.factLabel}>{t("accessMode")}</Text>
        <Text style={s.value}>{profile.accessMode}</Text>
      </View>
    </View>
  );
}

export function SELProfileCardRN({ profile, coverage }: { profile: SelProfile | null; coverage: CoverageState | null }) {
  const t = useTranslations("parent.learningProfile.sel");
  if (!profile) {
    const pendingKey = SEL_PENDING[coverage ?? "not_started"] ?? "not_started";
    return (
      <View style={s.card} testID="area-sel">
        <View style={s.rowCenter}>
          <View style={[s.dot, { backgroundColor: AREA_COLOR.sel }]} />
          <Text style={s.cardTitle}>{t("title")}</Text>
        </View>
        <Text style={s.badge}>{t("badge")}</Text>
        <View style={s.pending}>
          <Text style={s.pendingTitle}>{t(`pending.${pendingKey}.title`)}</Text>
          <Text style={s.note}>{t(`pending.${pendingKey}.body`)}</Text>
        </View>
      </View>
    );
  }
  return (
    <View style={s.card} testID="area-sel">
      <View style={s.rowCenter}>
        <View style={[s.dot, { backgroundColor: AREA_COLOR.sel }]} />
        <Text style={s.cardTitle}>{t("title")}</Text>
      </View>
      {profile.skills.map((skill) => {
        const skillKey = skill.key;
        return (
        <View key={skill.key} style={{ marginTop: 6 }} testID={`sel-skill-${skill.key}`}>
          <Text style={s.factLabel}>{t(`skillLabels.${skillKey}`)}</Text>
          {skill.conflict ? (
            <>
              <Text style={[s.note, { fontFamily: F.bold }]}>{t("conflictNote")}</Text>
              {skill.conflict.entries.map((e, i) => (
                <Text key={i} style={s.note}>
                  {t(`roleLabels.${e.role}`)} · {t(`settingLabels.${e.setting}`)}: {e.description}
                </Text>
              ))}
            </>
          ) : (
            <Text style={s.value}>{skill.description ?? t("notDescribed")}</Text>
          )}
        </View>
        );
      })}
      <Text style={[s.note, { marginTop: 8 }]}>{t("note")}</Text>
    </View>
  );
}

export function DiscoveryBundleProgressRN({
  areas,
  count,
}: {
  areas: DiscoveryAreaRow[];
  count: number | null;
}) {
  const t = useTranslations("parent.learningProfile");
  const td = useTranslations("parent.learningProfile.discovery");
  return (
    <View style={s.card} testID="discovery-bundle">
      <Text style={s.cardTitle}>{td("title")}</Text>
      <View style={s.bundleGrid}>
        {areas.map((row) => (
          <View key={row.key} style={[s.bundleTile, { borderTopColor: AREA_COLOR[row.key] }]} testID={`bundle-${row.key}`}>
            <Text style={s.tileLabel}>{t(`subjects.${row.key}`)}</Text>
            <CoverageChipRN
              state={row.state}
              subdomains={row.subdomains?.map((sd) => ({ key: sd.key, state: sd.state }))}
            />
          </View>
        ))}
      </View>
      {count !== null && (
        <Text style={s.note}>{td("status.complete", { count })}</Text>
      )}
    </View>
  );
}

export type RevisionBannerKind = "newerPending" | "superseded" | "changesRequested" | "offline";

export function ProfileRevisionBannerRN({
  kind,
  version,
  syncedAt,
}: {
  kind: RevisionBannerKind;
  version?: number;
  syncedAt?: string;
}) {
  const t = useTranslations("parent.learningProfile");
  const tone = kind === "offline" ? OFFLINE_TONE : GOVERNANCE_TONE;
  let message: string;
  if (kind === "newerPending") message = t("newerPendingBanner", { version: version ?? 0 });
  else if (kind === "superseded") message = t("ackSuperseded");
  else if (kind === "changesRequested") message = t("banners.changesRequested");
  else message = syncedAt ? t("states.offline", { time: syncedAt, version: version ?? 0 }) : t("banners.degraded");
  return (
    <View style={[s.banner, { backgroundColor: tone.bg, borderColor: tone.border }]} accessibilityLiveRegion="polite" accessibilityRole="alert">
      <Icon name={kind === "offline" ? "refresh" : "shield"} size={15} color={tone.fg} />
      <Text style={[s.bannerText, { color: tone.fg }]}>{message}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: T.card, borderRadius: R.card, borderWidth: 1, borderColor: T.border, padding: 14, marginBottom: 10 },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48 },
  cardBody: { marginTop: 8 },
  rowCenter: { flexDirection: "row", alignItems: "center", gap: 8 },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  cardTitle: { fontFamily: F.bold, fontSize: 15, color: T.ink },
  badge: { fontFamily: F.body, fontSize: 12, color: T.muted, marginTop: 2 },
  sectionLabel: { fontFamily: F.bold, fontSize: 11, color: T.muted, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 },
  factLabel: { fontFamily: F.body, fontSize: 13, color: T.muted },
  value: { fontFamily: F.bold, fontSize: 14, color: T.ink },
  muted: { fontFamily: F.body, fontSize: 12, color: T.muted },
  note: { fontFamily: F.body, fontSize: 12, color: T.muted, marginTop: 4, lineHeight: 17 },
  subRow: { backgroundColor: T.surface, borderRadius: R.tile, padding: 10, marginBottom: 6 },
  chip: { alignSelf: "flex-start", borderRadius: R.pill, paddingHorizontal: 9, paddingVertical: 3 },
  chipText: { fontFamily: F.bold, fontSize: 11 },
  pending: { backgroundColor: T.surface, borderRadius: R.tile, padding: 12, marginTop: 8 },
  pendingTitle: { fontFamily: F.bold, fontSize: 13, color: T.ink },
  bundleGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  bundleTile: { flexGrow: 1, minWidth: "44%", backgroundColor: T.surface, borderRadius: R.tile, borderTopWidth: 3, padding: 10, gap: 6 },
  tileLabel: { fontFamily: F.bold, fontSize: 13, color: T.ink },
  banner: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderRadius: R.tile, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 10 },
  bannerText: { flex: 1, fontFamily: F.body, fontSize: 13, lineHeight: 18 },
});
