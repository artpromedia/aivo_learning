import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../ApprovedType";
import { MobileButton, MobileCard, MobileState } from "@mobile/components/mobile-foundation";
import { useLocale, useTranslations } from "@mobile/i18n";
import {
  getCurriculumObjectiveSource,
  NO_SOURCE_ANCHOR,
  type ObjectiveSource,
  type SourceAnchor,
  type SourceInfo,
} from "@mobile/lib/api/curriculumRevision";
import type { HandoffCounts } from "./reviewModel";
import { Chip, rs, type Tone } from "./ui";

type TFn = (key: string, vals?: Record<string, string | number>) => string;

type Read =
  | { status: "loading" }
  | { status: "none" }
  | { status: "error" }
  | { status: "success"; data: ObjectiveSource };

function extractionChip(status: string, tm: TFn): { tone: Tone; label: string } {
  if (status === "full") return { tone: "success", label: tm("extractionFull") };
  if (status === "partial") return { tone: "warning", label: tm("extractionPartial") };
  if (status === "unreadable") return { tone: "error", label: tm("extractionUnreadable") };
  return { tone: "neutral", label: tm("extractionUnknown") };
}

/** "{source kind} · {read} of {total} pages read · {n} sections left out" — only the parts the server stated. */
function coverageLine(source: SourceInfo, tm: TFn): string {
  const parts: string[] = [];
  const { origin, coverage, omitted } = source.extraction;
  if (origin === "text") parts.push(tm("sourceOriginText"));
  else if (origin === "ocr") parts.push(tm("sourceOriginScan"));
  if (coverage && coverage.unitsRead !== null && coverage.unitsTotal !== null) {
    if (coverage.unit === "page") parts.push(tm("sourcePagesRead", { read: coverage.unitsRead, total: coverage.unitsTotal }));
    else if (coverage.unit === "sheet") parts.push(tm("sourceSheetsRead", { read: coverage.unitsRead, total: coverage.unitsTotal }));
  }
  if (omitted.length > 0) parts.push(tm("sourceOmitted", { count: omitted.length }));
  return parts.join(" · ");
}

/**
 * The passage a goal was read from. The excerpt is untrusted plain text from
 * the teacher's file: it is rendered as one inert Text node — never parsed,
 * linkified or interpreted.
 */
export function SourceExcerptCard({
  versionId,
  objectiveId,
  anchor,
  goalText,
  fallbackSource,
  highlighted = false,
}: {
  versionId: string;
  objectiveId: string;
  anchor: SourceAnchor;
  goalText: string;
  /** Source block from the version detail, shown when the excerpt read carries none. */
  fallbackSource: SourceInfo | null;
  highlighted?: boolean;
}) {
  const tm = useTranslations("mobile.pages.teacherSyllabus");
  const [read, setRead] = React.useState<Read>({ status: "loading" });
  const [attempt, setAttempt] = React.useState(0);

  React.useEffect(() => {
    let live = true;
    setRead({ status: "loading" });
    void getCurriculumObjectiveSource(versionId, objectiveId).then((r) => {
      if (!live) return;
      if (r.status === "success" && r.data) setRead({ status: "success", data: r.data });
      else if (r.error?.code === NO_SOURCE_ANCHOR) setRead({ status: "none" });
      else setRead({ status: "error" });
    });
    return () => {
      live = false;
    };
  }, [versionId, objectiveId, attempt]);

  const shownAnchor = read.status === "success" ? read.data.anchor : anchor;
  const source = read.status === "success" ? (read.data.source ?? fallbackSource) : fallbackSource;
  const meta = source ? coverageLine(source, tm) : "";
  const chip = source ? extractionChip(source.extraction.status, tm) : null;
  const omitted = source ? source.extraction.omitted.filter((o) => o.label).slice(0, 5) : [];

  return (
    <MobileCard testID="source-excerpt">
      <Text style={rs.kicker}>
        {tm("sourceKicker")} · <Text style={rs.mono}>{shownAnchor.label}</Text>
      </Text>
      {goalText ? <Text style={rs.body}>{goalText}</Text> : null}
      {read.status === "loading" ? <MobileState kind="loading" /> : null}
      {read.status === "error" ? <MobileState kind="unavailable" onRetry={() => setAttempt((n) => n + 1)} /> : null}
      {read.status === "none" ? <Text style={rs.meta}>{tm("sourceNone")}</Text> : null}
      {read.status === "success" ? (
        <View style={[rs.quote, highlighted && rs.quoteHighlight]} testID="source-excerpt-quote">
          <Text style={rs.quoteText}>{read.data.excerpt}</Text>
        </View>
      ) : null}
      {chip ? (
        <View style={rs.chipRow}>
          <Chip tone={chip.tone} label={chip.label} />
        </View>
      ) : null}
      {meta ? <Text style={rs.meta}>{meta}</Text> : null}
      {omitted.length > 0 ? (
        <Text style={rs.meta}>{tm("sourceOmittedList", { list: omitted.map((o) => o.label).join(", ") })}</Text>
      ) : null}
    </MobileCard>
  );
}

export type HandoffState = "idle" | "opening" | "opened" | "failed" | "saveFailed";

/**
 * "Finish these on the web". A row whose count is 0 is not rendered, and the
 * whole card is absent when nothing needs the web.
 */
export function WebHandoffCard({
  counts,
  state,
  onOpen,
  skillsOnly = false,
}: {
  counts: HandoffCounts;
  state: HandoffState;
  onOpen: () => void;
  /** Tablet: source review happens in the side panel, so only skill matches hand off. */
  skillsOnly?: boolean;
}) {
  const tm = useTranslations("mobile.pages.teacherSyllabus");
  const tw = useTranslations("mobile.pages.webHandoff");
  const omitted = skillsOnly ? 0 : counts.omittedSections;
  if (counts.skillsToConfirm === 0 && omitted === 0) return null;
  return (
    <MobileCard testID="web-handoff-card">
      <Text style={rs.cardHead} accessibilityRole="header">{tm("handoffTitle")}</Text>
      <Text style={rs.body}>{tm("handoffBody")}</Text>
      {counts.skillsToConfirm > 0 ? (
        <View style={rs.countRow} accessible accessibilityLabel={tm("handoffSkillsA11y", { count: counts.skillsToConfirm })}>
          <Text style={rs.countLabel}>{tm("handoffSkills")}</Text>
          <Chip tone="warning" label={String(counts.skillsToConfirm)} testID="handoff-skill-count" />
        </View>
      ) : null}
      {omitted > 0 ? (
        <View style={rs.countRow} accessible accessibilityLabel={tm("handoffOmittedA11y", { count: omitted })}>
          <Text style={rs.countLabel}>{tm("handoffOmitted")}</Text>
          <Chip tone="warning" label={String(omitted)} testID="handoff-omitted-count" />
        </View>
      ) : null}
      {state === "saveFailed" ? (
        <View style={[rs.banner, rs.bannerWarn]} accessibilityRole="alert">
          <Text style={[rs.bannerText, rs.bannerWarnText]}>{tm("handoffSaveFailed")}</Text>
        </View>
      ) : null}
      {state === "failed" ? (
        <View style={[rs.banner, rs.bannerWarn]} accessibilityRole="alert">
          <Text style={[rs.bannerText, rs.bannerWarnText]}>{tw("launchFailed")}</Text>
        </View>
      ) : null}
      {state === "opened" ? <Text style={rs.meta} accessibilityLiveRegion="polite">{tw("opened")}</Text> : null}
      <MobileButton
        label={tm("handoffOpen")}
        loading={state === "opening"}
        onPress={onOpen}
        testID="web-handoff-open"
      />
      <Text style={rs.meta}>{tm("handoffSavedFirst")}</Text>
    </MobileCard>
  );
}

/** 5c on a phone: back link, source card, web handoff, footnote. */
export function SourceView({
  versionId,
  objectiveId,
  anchor,
  goalText,
  source,
  counts,
  handoffState,
  onBack,
  onOpenWeb,
}: {
  versionId: string;
  objectiveId: string;
  anchor: SourceAnchor;
  goalText: string;
  source: SourceInfo | null;
  counts: HandoffCounts;
  handoffState: HandoffState;
  onBack: () => void;
  onOpenWeb: () => void;
}) {
  const tm = useTranslations("mobile.pages.teacherSyllabus");
  const { layoutDirection } = useLocale();
  return (
    <View style={{ gap: 14 }} testID="source-view">
      <Pressable onPress={onBack} accessibilityRole="button" style={rs.backLink} testID="source-back">
        <Text style={rs.backText}>
          {layoutDirection === "rtl" ? "→" : "←"} {tm("sourceBack")}
        </Text>
      </Pressable>
      <SourceExcerptCard
        versionId={versionId}
        objectiveId={objectiveId}
        anchor={anchor}
        goalText={goalText}
        fallbackSource={source}
      />
      <WebHandoffCard counts={counts} state={handoffState} onOpen={onOpenWeb} />
      <Text style={rs.meta}>{tm("handoffFootnote")}</Text>
    </View>
  );
}
