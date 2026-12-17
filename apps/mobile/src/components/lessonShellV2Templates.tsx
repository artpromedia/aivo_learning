import * as React from "react";
import { Pressable, Text, View } from "react-native";
import {
  ACTIVITY_TEMPLATES,
  ACTIVITY_TEMPLATES_V2,
  activityTemplateTag,
  type ActivityTemplateRef,
  type ClientStep,
  type LearnerWork,
} from "@aivo/lesson-shell/client";
import { ScanTarget } from "@mobile/components/SwitchScan";
import { useTranslations } from "@mobile/i18n";

export interface NativeV2TemplateRendererEntry {
  kind: "native-widget" | "reused-surface";
  rendererName: string;
  carrier: string;
}

/**
 * Exhaustive native renderer map for every template the V2 planner can serve:
 *   - 15 planner-enabled new V2 templates (@1)
 *   - 5 planner-enabled retained V2 templates (@2)
 *   - 11 V1 templates (@1) the V2 planner can still emit
 */
export const NATIVE_V2_TEMPLATE_RENDERERS: Record<string, NativeV2TemplateRendererEntry> = {
  // 9 new V2 native carrier widgets
  "place-on-a-line@1": { kind: "native-widget", rendererName: "PlaceOnLineNative", carrier: "manipulate" },
  "highlight-in-passage@1": { kind: "native-widget", rendererName: "HighlightInPassageNative", carrier: "manipulate" },
  "find-on-map@1": { kind: "native-widget", rendererName: "FindOnMapNative", carrier: "manipulate" },
  "echo-the-rhythm@1": { kind: "native-widget", rendererName: "EchoRhythmNative", carrier: "order" },
  "run-the-steps@1": { kind: "native-widget", rendererName: "RunTheStepsNative", carrier: "order" },
  "fix-the-bug@1": { kind: "native-widget", rendererName: "FixTheBugNative", carrier: "manipulate" },
  "test-and-improve@1": { kind: "native-widget", rendererName: "TestAndImproveNative", carrier: "manipulate" },
  "share-out@1": { kind: "native-widget", rendererName: "ShareOutNative", carrier: "manipulate" },
  "split-into-parts@1": { kind: "native-widget", rendererName: "SplitIntoPartsNative", carrier: "manipulate" },

  // 6 additional planner-enabled new V2 templates (@1) reusing existing native surfaces
  "plan-a-route@1": { kind: "native-widget", rendererName: "RunTheStepsNative", carrier: "order" },
  "act-in-scene@1": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "reflect" },
  "move-along@1": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "reflect" },
  "listen-and-say@1": { kind: "reused-surface", rendererName: "GeneratedActivityWorkspaceNative", carrier: "speak" },
  "make-and-describe@1": { kind: "reused-surface", rendererName: "GeneratedActivityWorkspaceNative", carrier: "ink" },
  "teach-it-back@1": { kind: "reused-surface", rendererName: "GeneratedActivityWorkspaceNative", carrier: "speak" },

  // 5 planner-enabled retained @2 templates
  "sort-into-groups@2": { kind: "reused-surface", rendererName: "GroupedBoardNative", carrier: "manipulate" },
  "put-in-order@2": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "order" },
  "predict-first@2": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "checkin" },
  "read-the-results@2": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "mcq" },
  "look-back@2": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "reflect" },

  // 11 V1 @1 templates still servable by the planner
  "choose-answer@1": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "mcq" },
  "work-it-together@1": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "guided" },
  "sort-into-groups@1": { kind: "reused-surface", rendererName: "GroupedBoardNative", carrier: "manipulate" },
  "put-in-order@1": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "order" },
  "draw-to-show@1": { kind: "reused-surface", rendererName: "GeneratedStudioWorkspaceNative", carrier: "ink" },
  "find-the-evidence@1": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "mcq" },
  "predict-first@1": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "checkin" },
  "read-the-results@1": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "mcq" },
  "explain-your-thinking@1": { kind: "reused-surface", rendererName: "GeneratedActivityWorkspaceNative", carrier: "speak" },
  "build-the-model@1": { kind: "reused-surface", rendererName: "GroupedBoardNative", carrier: "manipulate" },
  "look-back@1": { kind: "reused-surface", rendererName: "GeneratedPicks", carrier: "reflect" },
};

export function servableV2PlannerTemplateTags(): string[] {
  const v2Enabled = ACTIVITY_TEMPLATES_V2.filter((t) => t.plannerEnabled).map((t) => activityTemplateTag(t));
  const v1All = ACTIVITY_TEMPLATES.map((t) => activityTemplateTag(t));
  return [...new Set([...v2Enabled, ...v1All])];
}

export function missingNativeV2Templates(
  registry: Record<string, NativeV2TemplateRendererEntry> = NATIVE_V2_TEMPLATE_RENDERERS,
): string[] {
  return servableV2PlannerTemplateTags().filter((tag) => !registry[tag]);
}

export function getNativeV2TemplateRenderer(
  ref: ActivityTemplateRef | null | undefined,
): NativeV2TemplateRendererEntry | null {
  if (!ref) return null;
  return NATIVE_V2_TEMPLATE_RENDERERS[activityTemplateTag(ref)] ?? null;
}

interface LabeledItem {
  id: string;
  label: string;
}

const TOUCH_TARGET_STYLE = {
  minHeight: 56,
  minWidth: 56,
  paddingHorizontal: 14,
  paddingVertical: 10,
  borderRadius: 10,
  justifyContent: "center" as const,
};

function NativeScanChip({
  testID,
  label,
  accessibilityLabel,
  selected,
  disabled,
  role = "button",
  onPress,
}: {
  testID: string;
  label: string;
  accessibilityLabel: string;
  selected: boolean;
  disabled: boolean;
  role?: "button" | "radio" | "checkbox";
  onPress: () => void;
}) {
  return (
    <ScanTarget asChild onActivate={onPress} label={accessibilityLabel} enabled={!disabled}>
      <Pressable
        testID={testID}
        accessibilityRole={role}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={
          role === "radio" || role === "checkbox"
            ? { checked: selected, disabled }
            : { selected, disabled }
        }
        disabled={disabled}
        onPress={onPress}
        style={{
          ...TOUCH_TARGET_STYLE,
          borderWidth: selected ? 2 : 1,
        }}
      >
        <Text style={{ fontWeight: selected ? "700" : "400" }}>{label}</Text>
      </Pressable>
    </ScanTarget>
  );
}

/** 1. place-on-a-line@1 — places each marker onto a labelled tick on the line. */
export function PlaceOnLineNative({
  markers,
  ticks,
  placements,
  disabled,
  onChange,
}: {
  markers: readonly LabeledItem[];
  ticks: readonly LabeledItem[];
  placements: Record<string, string>;
  disabled: boolean;
  onChange: (next: Record<string, string>) => void;
}) {
  return (
    <View testID="v2-widget-place-on-a-line" style={{ gap: 10 }}>
      {markers.map((marker) => (
        <View
          key={marker.id}
          accessibilityRole="radiogroup"
          accessibilityLabel={marker.label}
          style={{ gap: 6 }}
        >
          <Text accessibilityRole="header">{marker.label}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {ticks.map((tick) => {
              const selected = placements[marker.id] === tick.id;
              return (
                <NativeScanChip
                  key={tick.id}
                  testID={`v2-line-${marker.id}-${tick.id}`}
                  role="radio"
                  label={tick.label}
                  accessibilityLabel={`${marker.label}: ${tick.label}`}
                  selected={selected}
                  disabled={disabled}
                  onPress={() => onChange({ ...placements, [marker.id]: tick.id })}
                />
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

/** 2. highlight-in-passage@1 — selects supporting phrase spans in a passage. */
export function HighlightInPassageNative({
  phrases,
  selectedIds,
  disabled,
  onChange,
}: {
  phrases: readonly LabeledItem[];
  selectedIds: readonly string[];
  disabled: boolean;
  onChange: (next: string[]) => void;
}) {
  const toggle = (id: string) => {
    const next = selectedIds.includes(id)
      ? selectedIds.filter((item) => item !== id)
      : [...selectedIds, id];
    onChange(next);
  };
  return (
    <View testID="v2-widget-highlight-in-passage" style={{ gap: 8 }}>
      {phrases.map((phrase) => {
        const selected = selectedIds.includes(phrase.id);
        return (
          <NativeScanChip
            key={phrase.id}
            testID={`v2-highlight-${phrase.id}`}
            role="checkbox"
            label={phrase.label}
            accessibilityLabel={phrase.label}
            selected={selected}
            disabled={disabled}
            onPress={() => toggle(phrase.id)}
          />
        );
      })}
    </View>
  );
}

/** 3. find-on-map@1 — places pins onto labelled map rows and cells. */
export function FindOnMapNative({
  pins,
  cells,
  placements,
  disabled,
  onChange,
}: {
  pins: readonly LabeledItem[];
  cells: readonly LabeledItem[];
  placements: Record<string, string>;
  disabled: boolean;
  onChange: (next: Record<string, string>) => void;
}) {
  return (
    <View testID="v2-widget-find-on-map" style={{ gap: 10 }}>
      {pins.map((pin) => (
        <View
          key={pin.id}
          accessibilityRole="radiogroup"
          accessibilityLabel={pin.label}
          style={{ gap: 6 }}
        >
          <Text accessibilityRole="header">{pin.label}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {cells.map((cell) => {
              const selected = placements[pin.id] === cell.id;
              return (
                <NativeScanChip
                  key={cell.id}
                  testID={`v2-map-${pin.id}-${cell.id}`}
                  role="radio"
                  label={cell.label}
                  accessibilityLabel={`${pin.label}: ${cell.label}`}
                  selected={selected}
                  disabled={disabled}
                  onPress={() => onChange({ ...placements, [pin.id]: cell.id })}
                />
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

/** 4. echo-the-rhythm@1 — builds a rhythmic sequence with non-audio cues & replay. */
export function EchoRhythmNative({
  pads,
  sequence,
  slots,
  disabled,
  onChange,
}: {
  pads: readonly LabeledItem[];
  sequence: readonly string[];
  slots: number;
  disabled: boolean;
  onChange: (next: string[]) => void;
}) {
  const t = useTranslations("generatedLessonWorkspace.v2Controls");
  const [replayed, setReplayed] = React.useState(false);
  const append = (padId: string) => {
    if (sequence.length >= slots) return;
    onChange([...sequence, padId]);
  };
  return (
    <View testID="v2-widget-echo-the-rhythm" style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {pads.map((pad) => (
          <NativeScanChip
            key={pad.id}
            testID={`v2-rhythm-pad-${pad.id}`}
            label={pad.label}
            accessibilityLabel={pad.label}
            selected={sequence.includes(pad.id)}
            disabled={disabled || sequence.length >= slots}
            onPress={() => append(pad.id)}
          />
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <NativeScanChip
          testID="v2-rhythm-undo"
          label={t("undo")}
          accessibilityLabel={t("undoBeat")}
          selected={false}
          disabled={disabled || sequence.length === 0}
          onPress={() => onChange(sequence.slice(0, -1))}
        />
        <NativeScanChip
          testID="v2-rhythm-replay"
          label={t("replay")}
          accessibilityLabel={t("replayRhythm")}
          selected={replayed}
          disabled={disabled || sequence.length === 0}
          onPress={() => setReplayed((prev) => !prev)}
        />
      </View>
      <Text accessibilityLiveRegion="polite" testID="v2-rhythm-status">
        {sequence.length} / {slots}
      </Text>
    </View>
  );
}

/** 5. run-the-steps@1 (and plan-a-route@1) — orders blocks and runs the sequence. */
export function RunTheStepsNative({
  blocks,
  orderedIds,
  disabled,
  onChange,
}: {
  blocks: readonly LabeledItem[];
  orderedIds: readonly string[];
  disabled: boolean;
  onChange: (next: string[]) => void;
}) {
  const t = useTranslations("generatedLessonWorkspace.v2Controls");
  const [ranCount, setRanCount] = React.useState(0);
  const toggleBlock = (id: string) => {
    const pos = orderedIds.indexOf(id);
    const next = pos < 0 ? [...orderedIds, id] : orderedIds.filter((item) => item !== id);
    onChange(next);
  };
  return (
    <View testID="v2-widget-run-the-steps" style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {blocks.map((block) => {
          const pos = orderedIds.indexOf(block.id);
          const display = pos < 0 ? block.label : `${pos + 1}. ${block.label}`;
          return (
            <NativeScanChip
              key={block.id}
              testID={`v2-steps-block-${block.id}`}
              label={display}
              accessibilityLabel={display}
              selected={pos >= 0}
              disabled={disabled}
              onPress={() => toggleBlock(block.id)}
            />
          );
        })}
      </View>
      <NativeScanChip
        testID="v2-steps-run"
        label={t("run")}
        accessibilityLabel={t("runSteps")}
        selected={ranCount > 0}
        disabled={disabled || orderedIds.length === 0}
        onPress={() => setRanCount((c) => c + 1)}
      />
      {ranCount > 0 ? (
        <Text accessibilityLiveRegion="polite" testID="v2-steps-run-status">
          {orderedIds.length}
        </Text>
      ) : null}
    </View>
  );
}

/** 6. fix-the-bug@1 — chooses one faulty instruction (a zone) for the replacement block (the single source). */
export function FixTheBugNative({
  program,
  replacements,
  selectedIndex,
  replacementId,
  disabled,
  onChange,
}: {
  program: readonly LabeledItem[];
  replacements: readonly LabeledItem[];
  selectedIndex: number;
  replacementId: string | null;
  disabled: boolean;
  onChange: (next: { selectedIndex: number; replacementId: string | null }) => void;
}) {
  const t = useTranslations("generatedLessonWorkspace.v2Controls");
  return (
    <View testID="v2-widget-fix-the-bug" style={{ gap: 10 }}>
      <View accessibilityRole="radiogroup" accessibilityLabel={t("programSteps")} style={{ gap: 6 }}>
        {program.map((line, index) => (
          <NativeScanChip
            key={line.id}
            testID={`v2-bug-line-${line.id}`}
            role="radio"
            label={line.label}
            accessibilityLabel={line.label}
            selected={selectedIndex === index}
            disabled={disabled}
            onPress={() => onChange({ selectedIndex: index, replacementId })}
          />
        ))}
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={t("replacementBlocks")} style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {replacements.map((rep) => (
          <NativeScanChip
            key={rep.id}
            testID={`v2-bug-replace-${rep.id}`}
            role="radio"
            label={rep.label}
            accessibilityLabel={rep.label}
            selected={replacementId === rep.id}
            disabled={disabled}
            onPress={() => onChange({ selectedIndex, replacementId: rep.id })}
          />
        ))}
      </View>
    </View>
  );
}

/** 7. test-and-improve@1 — fits components onto mounts and tests the build. */
export function TestAndImproveNative({
  components,
  mounts,
  fitted,
  disabled,
  onChange,
}: {
  components: readonly LabeledItem[];
  mounts: readonly LabeledItem[];
  fitted: Record<string, string>;
  disabled: boolean;
  onChange: (next: { fitted: Record<string, string>; testedCount: number }) => void;
}) {
  const t = useTranslations("generatedLessonWorkspace.v2Controls");
  const [testedCount, setTestedCount] = React.useState(0);
  return (
    <View testID="v2-widget-test-and-improve" style={{ gap: 10 }}>
      {components.map((comp) => (
        <View
          key={comp.id}
          accessibilityRole="radiogroup"
          accessibilityLabel={comp.label}
          style={{ gap: 6 }}
        >
          <Text accessibilityRole="header">{comp.label}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {mounts.map((mount) => {
              const selected = fitted[comp.id] === mount.id;
              return (
                <NativeScanChip
                  key={mount.id}
                  testID={`v2-test-fit-${comp.id}-${mount.id}`}
                  role="radio"
                  label={mount.label}
                  accessibilityLabel={`${comp.label}: ${mount.label}`}
                  selected={selected}
                  disabled={disabled}
                  onPress={() => onChange({ fitted: { ...fitted, [comp.id]: mount.id }, testedCount })}
                />
              );
            })}
          </View>
        </View>
      ))}
      <NativeScanChip
        testID="v2-test-run"
        label={t("test")}
        accessibilityLabel={t("testBuild")}
        selected={testedCount > 0}
        disabled={disabled}
        onPress={() => {
          const nextCount = testedCount + 1;
          setTestedCount(nextCount);
          onChange({ fitted, testedCount: nextCount });
        }}
      />
    </View>
  );
}

/** 8. share-out@1 — distributes units into equal recipient containers. */
export function ShareOutNative({
  units,
  recipients,
  assignments,
  disabled,
  onChange,
}: {
  units: readonly LabeledItem[];
  recipients: readonly LabeledItem[];
  assignments: Record<string, string>;
  disabled: boolean;
  onChange: (next: Record<string, string>) => void;
}) {
  return (
    <View testID="v2-widget-share-out" style={{ gap: 10 }}>
      {units.map((unit) => (
        <View
          key={unit.id}
          accessibilityRole="radiogroup"
          accessibilityLabel={unit.label}
          style={{ gap: 6 }}
        >
          <Text accessibilityRole="header">{unit.label}</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {recipients.map((rec) => {
              const selected = assignments[unit.id] === rec.id;
              return (
                <NativeScanChip
                  key={rec.id}
                  testID={`v2-share-${unit.id}-${rec.id}`}
                  role="radio"
                  label={rec.label}
                  accessibilityLabel={`${unit.label}: ${rec.label}`}
                  selected={selected}
                  disabled={disabled}
                  onPress={() => onChange({ ...assignments, [unit.id]: rec.id })}
                />
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

/** 9. split-into-parts@1 — toggles cut boundaries to partition a whole into equal parts. */
export function SplitIntoPartsNative({
  boundaries,
  selectedCuts,
  disabled,
  onChange,
}: {
  boundaries: readonly LabeledItem[];
  selectedCuts: readonly string[];
  disabled: boolean;
  onChange: (next: string[]) => void;
}) {
  const toggleCut = (id: string) => {
    const next = selectedCuts.includes(id)
      ? selectedCuts.filter((item) => item !== id)
      : [...selectedCuts, id];
    onChange(next);
  };
  return (
    <View testID="v2-widget-split-into-parts" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {boundaries.map((boundary) => {
        const selected = selectedCuts.includes(boundary.id);
        return (
          <NativeScanChip
            key={boundary.id}
            testID={`v2-split-${boundary.id}`}
            role="checkbox"
            label={boundary.label}
            accessibilityLabel={boundary.label}
            selected={selected}
            disabled={disabled}
            onPress={() => toggleCut(boundary.id)}
          />
        );
      })}
    </View>
  );
}

type PlacementPart = Extract<LearnerWork["parts"][number], { kind: "placement" }>;

/**
 * Mounts a dedicated V2 native carrier widget inside GeneratedActivityWorkspaceNative
 * when the step carries one of the new V2 placement/order templates. Returns null so
 * reused templates continue through GeneratedPicks / StudioWorkSurface unchanged.
 */
export function V2PlacementCarrierAdapter({
  step,
  part,
  disabled,
  onChange,
  fallback = null,
}: {
  step: ClientStep;
  part: PlacementPart;
  disabled: boolean;
  onChange: (next: PlacementPart) => void;
  fallback?: React.ReactNode;
}): React.ReactElement | null {
  const ref = step.activity?.template;
  if (!ref) return <>{fallback}</>;
  const tag = activityTemplateTag(ref);
  const scene = step.scene?.primitive === "manipulate" ? step.scene : null;
  const sources: LabeledItem[] = (scene?.sources ?? []).map((s, i) => ({
    id: `source:${i}`,
    label: s.label,
  }));
  const zones: LabeledItem[] = (scene?.zones ?? []).map((z, i) => ({
    id: `zone:${i}`,
    label: z.label ?? `Zone ${i + 1}`,
  }));
  const items: LabeledItem[] = (step.items ?? []).map((item, i) => ({
    id: `item:${i}`,
    label: item.t,
  }));

  const currentMap: Record<string, string> = {};
  for (const op of part.operations) {
    if (op.kind === "place") currentMap[op.objectId] = op.targetId;
  }
  const emitMap = (next: Record<string, string>) => {
    onChange({
      ...part,
      operations: Object.entries(next).map(([objectId, targetId]) => ({
        kind: "place" as const,
        objectId,
        targetId,
      })),
    });
  };
  const currentOrder =
    part.operations[0]?.kind === "order" ? part.operations[0].objectIds : [];
  const emitOrder = (objectIds: string[]) => {
    onChange({
      ...part,
      operations: [{ kind: "order" as const, objectIds }],
    });
  };

  switch (tag) {
    case "place-on-a-line@1":
      if (!sources.length || !zones.length) return <>{fallback}</>;
      return (
        <PlaceOnLineNative
          markers={sources}
          ticks={zones}
          placements={currentMap}
          disabled={disabled}
          onChange={emitMap}
        />
      );
    case "find-on-map@1":
      if (!sources.length || !zones.length) return <>{fallback}</>;
      return (
        <FindOnMapNative
          pins={sources}
          cells={zones}
          placements={currentMap}
          disabled={disabled}
          onChange={emitMap}
        />
      );
    case "share-out@1":
      if (!sources.length || !zones.length) return <>{fallback}</>;
      return (
        <ShareOutNative
          units={sources}
          recipients={zones}
          assignments={currentMap}
          disabled={disabled}
          onChange={emitMap}
        />
      );
    case "test-and-improve@1":
      if (!sources.length || !zones.length) return <>{fallback}</>;
      return (
        <TestAndImproveNative
          components={sources}
          mounts={zones}
          fitted={currentMap}
          disabled={disabled}
          onChange={({ fitted }) => emitMap(fitted)}
        />
      );
    case "highlight-in-passage@1":
      if (!zones.length) return <>{fallback}</>;
      return (
        <HighlightInPassageNative
          phrases={zones}
          selectedIds={Object.values(currentMap)}
          disabled={disabled}
          onChange={(ids) => {
            const mapped: Record<string, string> = {};
            ids.forEach((zoneId, idx) => {
              mapped[`source:${idx}`] = zoneId;
            });
            emitMap(mapped);
          }}
        />
      );
    case "split-into-parts@1":
      if (!zones.length) return <>{fallback}</>;
      return (
        <SplitIntoPartsNative
          boundaries={zones}
          selectedCuts={Object.values(currentMap)}
          disabled={disabled}
          onChange={(cuts) => {
            const mapped: Record<string, string> = {};
            cuts.forEach((cutId, idx) => {
              mapped[`source:${idx}`] = cutId;
            });
            emitMap(mapped);
          }}
        />
      );
    case "fix-the-bug@1": {
      // As on web: each source is a replacement block and each zone is a
      // program instruction. The widget places one block, so a scene with
      // more than one source (each of which must be placed) keeps the
      // per-item picks, which keep every placement.
      const block = sources.length === 1 ? sources[0] : undefined;
      if (!block || !zones.length) return <>{fallback}</>;
      return (
        <FixTheBugNative
          program={zones}
          replacements={sources}
          selectedIndex={zones.findIndex((z) => z.id === currentMap[block.id])}
          replacementId={block.id}
          disabled={disabled}
          onChange={({ selectedIndex }) => {
            const target = zones[selectedIndex];
            if (!target) return;
            emitMap({ [block.id]: target.id });
          }}
        />
      );
    }
    case "echo-the-rhythm@1":
      if (!items.length) return <>{fallback}</>;
      return (
        <EchoRhythmNative
          pads={items}
          sequence={currentOrder}
          slots={items.length}
          disabled={disabled}
          onChange={emitOrder}
        />
      );
    case "run-the-steps@1":
    case "plan-a-route@1":
      if (!items.length) return <>{fallback}</>;
      return (
        <RunTheStepsNative
          blocks={items}
          orderedIds={currentOrder}
          disabled={disabled}
          onChange={emitOrder}
        />
      );
    default:
      return <>{fallback}</>;
  }
}
