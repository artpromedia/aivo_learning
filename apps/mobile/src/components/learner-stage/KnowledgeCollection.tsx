import * as React from "react";
import { View } from "react-native";
import { Text } from "../ApprovedType";
import { KnowledgeCollectionSchema, type KnowledgeCollection as Collection } from "@aivo/tutor-surface-protocol";
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { C, FONT, RADIUS } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";

const cardIds = new Set(["unit-fractions", "equal-groups", "fraction-sums", "place-value", "central-idea", "claim-evidence", "narrator-voice", "context-clues"]);
const unlocks: Record<string, string> = { "explorer-hat": "explorer", "rainbow-headband": "rainbow", "star-crown": "crown" };
const text = { color: C.ink, fontFamily: FONT.body, fontSize: T.type.control, lineHeight: T.type.controlLine };
const card = { backgroundColor: C.card, borderColor: C.border, borderWidth: 1, borderRadius: RADIUS.card, padding: T.geometry.compactInset, gap: T.geometry.gap };

export function KnowledgeCollection({ collection }: { collection?: Collection }) {
  const t = useTranslations("learner.recognition");
  const parsed = KnowledgeCollectionSchema.safeParse(collection);
  if (!parsed.success) return null;
  const { cards, avatarUnlocks, stamps } = parsed.data;
  return <View testID="knowledge-collection" style={{ gap: T.geometry.gap }}>
    <Text accessibilityRole="header" style={text}>{t("collection.title")}</Text>
    {!cards.length && !avatarUnlocks.length && !stamps.length && <Text style={text}>{t("collection.empty")}</Text>}
    {cards.filter((item) => cardIds.has(item.cardId)).map((item) => <View key={item.cardId} style={card}><Text accessibilityRole="header" style={text}>{t(`cards.${item.cardId}.title`)}</Text><Text style={text}>{t(`cards.${item.cardId}.body`)}</Text></View>)}
    {avatarUnlocks.map((item) => <Text key={item.unlockId} style={text}>{unlocks[item.unlockId] ? t(`collection.${unlocks[item.unlockId]}`) : t("collection.avatar")}</Text>)}
    {stamps.map((stamp) => <Text key={stamp.stampId} style={text}>{t(stamp.senderRole === "family" ? "collection.family" : "collection.teacher", { preset: t(`presets.${stamp.preset}`) })}</Text>)}
  </View>;
}
