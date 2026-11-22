import * as React from "react";
import { Pressable, View } from "react-native";
import { Text } from "../ApprovedType";
import { MobileCard } from "@mobile/components/mobile-foundation";
import { useTranslations } from "@mobile/i18n";
import type { FieldDiff } from "@mobile/lib/api/curriculumRevision";
import { rs } from "./ui";

/**
 * 5b — "Which version do you want?". Renders the server's own message, a
 * field-by-field comparison and the two explicit choices. Nothing here
 * resolves by itself: until the teacher presses one of the two buttons the
 * caller keeps Save, check and Publish off and applies no server content.
 */
export function RevisionConflictCard({
  message,
  revisionNumber,
  rows,
  busy,
  onKeepMine,
  onTakeTheirs,
}: {
  message: string;
  revisionNumber: number;
  rows: FieldDiff[];
  busy: boolean;
  onKeepMine: () => void;
  onTakeTheirs: () => void;
}) {
  const tm = useTranslations("mobile.pages.teacherSyllabus");
  const none = tm("conflictNothing");
  return (
    <View style={{ gap: 8 }} testID="revision-conflict">
      <View style={[rs.banner, rs.bannerWarn]} accessibilityRole="alert">
        <Text style={[rs.bannerText, rs.bannerWarnText]}>{message || tm("conflictFallback", { revision: revisionNumber })}</Text>
      </View>
      <MobileCard>
        <Text style={rs.cardHead} accessibilityRole="header">{tm("conflictTitle")}</Text>
        {rows.length > 0 ? (
          <View style={rs.compareList}>
            {rows.map((row, i) => {
              const mine = row.mine ?? none;
              const theirs = row.theirs ?? none;
              return (
                <View
                  key={`${row.path}:${i}`}
                  style={[rs.compareRow, i > 0 && rs.compareDivider]}
                  accessible
                  accessibilityLabel={`${row.label}. ${tm("conflictHereA11y", { text: mine })} ${tm("conflictRevisionA11y", { revision: revisionNumber, text: theirs })}`}
                  testID="revision-conflict-row"
                >
                  <Text style={rs.compareTitle}>{row.label}</Text>
                  <View style={rs.compareLine}>
                    <Text style={rs.compareWho}>{tm("conflictHere")}</Text>
                    <Text style={rs.compareValue}>{mine}</Text>
                  </View>
                  <View style={rs.compareLine}>
                    <Text style={rs.compareWho}>{tm("conflictRevision", { revision: revisionNumber })}</Text>
                    <Text style={rs.compareValue}>{theirs}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <Text style={rs.meta}>{tm("conflictNoDiff", { revision: revisionNumber })}</Text>
        )}
        <View style={rs.actionRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={onKeepMine}
            style={[rs.smallBtn, busy && rs.btnDisabled]}
          >
            <Text style={rs.smallBtnText}>{tm("conflictKeepMine", { revision: revisionNumber })}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: busy, busy }}
            disabled={busy}
            onPress={onTakeTheirs}
            style={[rs.smallBtnGhost, busy && rs.btnDisabled]}
          >
            <Text style={rs.smallBtnGhostText}>{tm("conflictTakeTheirs", { revision: revisionNumber })}</Text>
          </Pressable>
        </View>
        <Text style={rs.meta}>{tm("conflictLocked")}</Text>
      </MobileCard>
    </View>
  );
}
