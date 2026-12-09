import * as React from "react";
import { Text, View } from "react-native";
import type { ClientStep, LearnerWork } from "@aivo/lesson-shell/client";
import { Action } from "../../../../packages/studio-slices/src/native/StudioUI";
import { StudioSymbolField } from "../../../../packages/studio-slices/src/native/StudioSymbolField";

type Part = LearnerWork["parts"][number];
type Mode = NonNullable<LearnerWork["responseMode"]>;

/** The equivalent contributes only methods the server actually offered for this task. */
export function generatedModes(step: ClientStep): Mode[] {
  const activity = step.activity;
  if (!activity) return [];
  return [...new Set([...activity.responseBinding.modes, ...activity.accessibleEquivalent.modes])];
}

export function textEquivalent(step: ClientStep) {
  const form = step.activity?.accessibleEquivalent.form;
  return form === "describe" || form === "complete_frame";
}

export function responseStarter(step: ClientStep): Part[] {
  const activity = step.activity!;
  // The authored order lists the tiles available to place. It is not a learner response.
  return activity.starter.parts.map((part) =>
    step.kind === "order" && part.kind === "placement" && activity.accessibleEquivalent.form === "choose_per_item"
      ? { ...part, operations: [] } : part);
}

interface Pick {
  id: string;
  label: string;
  selected: boolean;
  next: Part;
}
interface Group { title?: string; picks: Pick[] }
interface StructuredResponse {
  groups: Group[];
  answer: Record<string, unknown> | null;
}

/** The draft and answer share indices in the served order. Labels never identify a solution. */
export function structuredResponse(step: ClientStep, part: Part): StructuredResponse | null {
  const activity = step.activity!;
  const form = activity.accessibleEquivalent.form;
  if (!activity.responseBinding.partKinds.includes(part.kind)) return null;
  if (part.kind === "selection" && form === "same_controls" && step.choices?.length) {
    const index = step.choices.findIndex((_, i) => part.ids[0] === `option:${i}`);
    return {
      groups: [{ picks: step.choices.map((option, i) => ({
        id: `activity-choice-${i}`, label: option.t, selected: index === i,
        next: { ...part, ids: [`option:${i}`] },
      })) }],
      answer: index >= 0 && part.ids.length === 1 ? { choiceIndex: index } : null,
    };
  }
  if (form !== "choose_per_item" || part.kind !== "placement") return null;
  if (step.kind === "order" && step.items?.length) {
    const items = step.items;
    const operation = part.operations[0];
    const ids = operation?.kind === "order" ? operation.objectIds : [];
    const order = ids.map((id) => items.findIndex((_, i) => id === `item:${i}`));
    const complete = order.length === items.length && !order.includes(-1) && new Set(order).size === items.length;
    return {
      groups: [{ picks: items.map((item, i) => {
        const position = order.indexOf(i);
        const objectIds = position < 0 ? [...ids, `item:${i}`] : ids.filter((_, at) => at !== position);
        return {
          id: `activity-order-${i}`, label: position < 0 ? item.t : `${position + 1}. ${item.t}`, selected: position >= 0,
          next: { ...part, operations: [{ kind: "order", objectIds }] },
        };
      }) }],
      answer: complete ? { order } : null,
    };
  }
  const scene = step.scene;
  if (step.kind !== "manipulate" || scene?.primitive !== "manipulate" || scene.answer.kind !== "placement" ||
      !scene.sources?.length || !scene.zones?.length || !scene.zones.every((zone) => zone.label?.trim())) return null;
  const { sources, zones } = scene;
  const placements = sources.map(() => -1);
  for (const op of part.operations) {
    if (op.kind !== "place") continue;
    const source = sources.findIndex((_, i) => op.objectId === `source:${i}`);
    if (source >= 0) placements[source] = zones.findIndex((_, i) => op.targetId === `zone:${i}`);
  }
  return {
    groups: sources.map((source, i) => ({
      title: source.label,
      picks: zones.map((zone, z) => {
        const updated = [...placements];
        updated[i] = z;
        return {
          id: `activity-place-${i}-${z}`, label: zone.label!, selected: placements[i] === z,
          next: {
            ...part,
            operations: updated.flatMap((target, index) => target < 0 ? [] : [{
              kind: "place" as const, objectId: `source:${index}`, targetId: `zone:${target}`,
            }]),
          },
        };
      }),
    })),
    answer: placements.includes(-1) ? null : { sceneResponse: { placements } },
  };
}

export function GeneratedPicks({ groups, disabled, onChange }: {
  groups: Group[]; disabled: boolean; onChange: (part: Part) => void;
}) {
  return <View style={{ gap: 12 }}>
    {groups.map(({ title, picks }, index) => <View key={index} style={{ gap: 6 }}>
      {title ? <Text accessibilityRole="header">{title}</Text> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {picks.map((pick) => <Action key={pick.id} testID={pick.id} disabled={disabled}
          selected={pick.selected} label={title ? `${title}: ${pick.label}` : pick.label}
          onPress={() => onChange(pick.next)}>{pick.label}</Action>)}
      </View>
    </View>)}
  </View>;
}

/** A non-Studio text part stores the resulting text only, never the private vocabulary. */
export function GeneratedSymbolAnswer({ label, value, limit, onChange }: {
  label: string; value: string; limit: number; onChange: (text: string) => void;
}) {
  const [selected, setSelected] = React.useState<Array<{ id: string; label: string }>>([]);
  return <StudioSymbolField label={label} value={value} selected={selected} allowTyping={false}
    options={[]} maxLength={limit} onChange={(text, symbols) => { setSelected(symbols); onChange(text); }} />;
}
