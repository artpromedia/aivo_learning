/**
 * Guardian learner selection — shared by every parent/guardian surface that
 * shows PER-LEARNER data (Sessions, Calendar, Reports, Progress,
 * Notifications, Work). Multi-learner families previously had every one of
 * those screens silently pinned to the FIRST roster entry with no way to see
 * a sibling; the selection now lives in AppContext so it follows the parent
 * across screens, and each surface renders the same switcher chips.
 *
 * The roster is the parent's real server-scoped list; per-learner reads stay
 * re-authorized server-side, so switching is purely which learner is in view.
 */
import * as React from "react";
import { View, Text, Pressable, StyleSheet } from "react-native";
import { C } from "@mobile/theme";
import { api } from "@mobile/shared";
import type { Learner } from "@mobile/shared";
import { useApp, useSessionUserId } from "@mobile/AppContext";
import { useData } from "@mobile/useData";

export function useGuardianLearners() {
  const parentId = useSessionUserId();
  const { activeLearnerId, setActiveLearnerId } = useApp();
  const roster = useData<Learner[]>(() => api.listLearnersForParent(parentId), [parentId], []);
  const list = roster.data ?? [];
  // Explicit selection wins; otherwise the first learner. A selection that no
  // longer exists (learner removed) falls back rather than 404ing every read.
  const active = list.find((l) => l.id === activeLearnerId) ?? list[0];
  return { roster, list, active, setActiveLearnerId };
}

/** The switcher chip row — rendered by each surface when there is a choice. */
export function LearnerSwitcher({ list, activeId, onPick }: {
  list: Learner[];
  activeId: string | undefined;
  onPick: (id: string) => void;
}) {
  if (list.length <= 1) return null;
  return (
    <View style={s.row} accessibilityRole="tablist">
      {list.map((l) => {
        const selected = l.id === activeId;
        return (
          <Pressable
            key={l.id}
            onPress={() => onPick(l.id)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[s.chip, selected && s.chipActive]}
          >
            <Text style={[s.chipText, selected && s.chipTextActive]}>{l.firstName}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  chip: { borderWidth: 1, borderColor: C.border, backgroundColor: "#fff", borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  chipActive: { borderColor: C.primary, backgroundColor: C.primaryWash2 },
  chipText: { fontWeight: "800", fontSize: 12.5, color: C.muted },
  chipTextActive: { color: C.primary },
});
