import * as React from "react";
import { View, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { getTutorShell } from "@aivo/lesson-shell/client";
import { C, shadow } from "@mobile/theme";
import { Icon } from "@mobile/icons";

/**
 * Tutor identity tile (Aivo redesign W1 §5.2): a rounded-square tint swatch
 * carrying the tutor's emoji glyph. Identity (emoji, tint, accent) comes from
 * the CANONICAL @aivo/lesson-shell registry — never a hand-written map — so a
 * tutor added or re-skinned in the registry shows up here without edits.
 *
 * `locked` renders the entitlement state honestly: dimmed art + a lock badge
 * (native has no CSS grayscale filter; reduced opacity is the platform
 * equivalent of the web's grayscale treatment).
 */
export function TutorTile({
  tutorId,
  size,
  locked,
  tintOverride,
}: {
  tutorId: string;
  size: number;
  locked?: boolean;
  tintOverride?: string;
}) {
  const shell = getTutorShell(tutorId);
  const radius = Math.round(size * 0.24);
  return (
    <View style={{ width: size, height: size }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          s.tile,
          {
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: tintOverride ?? shell?.tint ?? C.primaryWash,
          },
          locked && { opacity: 0.55 },
        ]}
      >
        <Text style={{ fontSize: Math.round(size * 0.5) }}>{shell?.emoji ?? "✨"}</Text>
      </View>
      {locked ? (
        <View style={[s.lockBadge, { width: Math.max(22, size * 0.3), height: Math.max(22, size * 0.3), borderRadius: Math.max(11, size * 0.15) }]}>
          <Icon name="lock" size={Math.max(11, Math.round(size * 0.14))} color={C.warmInkSoft} />
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  tile: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  lockBadge: {
    position: "absolute",
    right: -4,
    bottom: -4,
    backgroundColor: "#fff",
    borderWidth: 1.5,
    borderColor: C.warmControlBorder,
    alignItems: "center",
    justifyContent: "center",
    ...shadow(2),
  },
});

import { TUTOR_TILES } from "@aivo/lesson-shell/client";
import type { TutorKey } from "@aivo/billing-entitlements";
import { Image, Pressable } from "react-native";
import { useTranslations } from "@mobile/i18n";

/**
 * D07 — the manifest-driven tutor tile card: reserved 52px art box (art is
 * null everywhere today → the initial-on-tint fallback paints; an art error
 * falls back the same way), name + subject text and the colour bar always.
 * Emoji stays decorative elsewhere — here identity is name/subject/colour.
 */
export function TutorTileCard({
  tutorKey,
  selected = false,
  onSelect,
  compact = false,
}: {
  tutorKey: TutorKey | string;
  selected?: boolean;
  onSelect?: () => void;
  compact?: boolean;
}) {
  const t = useTranslations("tutorTile");
  const tile = TUTOR_TILES[tutorKey as TutorKey];
  const name = tile?.name ?? getTutorShell(tutorKey)?.name ?? String(tutorKey);
  const subject = tile?.subject ?? "";
  const color = tile?.color ?? getTutorShell(tutorKey)?.color ?? C.primary;
  const [artFailed, setArtFailed] = React.useState(false);
  const showArt = !!tile?.art && !artFailed;
  const accessibleName = t("accessibleName", { name, subject });

  const box = (
    <View
      style={[
        tc.artBox,
        { backgroundColor: showArt ? "transparent" : `${color}22`, borderColor: `${color}55` },
      ]}
    >
      {showArt ? (
        <Image
          source={{ uri: tile!.art! }}
          style={{ width: 52, height: 52 }}
          accessibilityElementsHidden
          importantForAccessibility="no"
          onError={() => setArtFailed(true)}
        />
      ) : (
        <Text style={[tc.initial, { color }]} importantForAccessibility="no">{name.slice(0, 1).toUpperCase()}</Text>
      )}
    </View>
  );

  const body = (
    <View style={tc.inner}>
      {box}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={tc.name} numberOfLines={1}>{name}</Text>
        {!compact ? <Text style={tc.subject} numberOfLines={1}>{subject}</Text> : null}
      </View>
      <View style={[tc.bar, { backgroundColor: color }]} />
    </View>
  );

  if (onSelect) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibleName}
        accessibilityState={{ selected }}
        onPress={onSelect}
        testID={`tutor-tile-${tutorKey}`}
        style={[tc.card, selected && tc.cardSelected]}
      >
        {body}
      </Pressable>
    );
  }
  return (
    <View accessibilityLabel={accessibleName} testID={`tutor-tile-${tutorKey}`} style={tc.card}>
      {body}
    </View>
  );
}

const tc = StyleSheet.create({
  card: { borderWidth: 1, borderColor: C.border, borderRadius: 16, backgroundColor: C.card, paddingHorizontal: 12, paddingVertical: 8 },
  cardSelected: { borderColor: C.primary, borderWidth: 2 },
  inner: { flexDirection: "row", alignItems: "center", gap: 10 },
  artBox: { width: 52, height: 52, borderRadius: 14, borderWidth: 1.5, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  initial: { fontSize: 22, fontWeight: "800" },
  name: { fontSize: 14, fontWeight: "800", color: C.ink },
  subject: { fontSize: 12, fontWeight: "600", color: C.muted },
  bar: { width: 6, height: 32, borderRadius: 3 },
});

/**
 * The manifest's reserved art box alone — decorative; the parent surface
 * supplies name/subject text. art → initial-on-tint fallback, art load error
 * falls back the same way. `locked` dims the box (entitlement state stays
 * with the surrounding card).
 */
export function TutorTileBox({ tutorKey, size = 52, locked = false }: { tutorKey: string; size?: number; locked?: boolean }) {
  const tile = TUTOR_TILES[tutorKey as TutorKey];
  const name = tile?.name ?? getTutorShell(tutorKey)?.name ?? tutorKey;
  const color = tile?.color ?? getTutorShell(tutorKey)?.color ?? C.primary;
  const [artFailed, setArtFailed] = React.useState(false);
  const showArt = !!tile?.art && !artFailed;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        tb.box,
        { width: size, height: size, borderRadius: Math.round(size * 0.27), borderColor: `${color}55` },
        showArt ? { backgroundColor: "transparent" } : { backgroundColor: `${color}22` },
        locked && { opacity: 0.55 },
      ]}
    >
      {showArt ? (
        <Image source={{ uri: tile!.art! }} style={{ width: size, height: size }} onError={() => setArtFailed(true)} />
      ) : (
        <Text style={{ fontSize: Math.round(size * 0.42), fontWeight: "800", color }}>{name.slice(0, 1).toUpperCase()}</Text>
      )}
    </View>
  );
}

const tb = StyleSheet.create({
  box: { borderWidth: 1.5, alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
