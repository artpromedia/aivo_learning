"use client";
import { useTranslations } from "next-intl";
import { KnowledgeCollectionSchema, type KnowledgeCollection as Collection } from "@aivo/tutor-surface-protocol";
import styles from "./KnowledgeCollection.module.css";

const cardIds = new Set(["unit-fractions", "equal-groups", "fraction-sums", "place-value", "central-idea", "claim-evidence", "narrator-voice", "context-clues"]);
const unlocks: Record<string, string> = { "explorer-hat": "explorer", "rainbow-headband": "rainbow", "star-crown": "crown" };

export function KnowledgeCollection({ collection }: { collection?: Collection }) {
  const t = useTranslations("learner.recognition");
  const parsed = KnowledgeCollectionSchema.safeParse(collection);
  if (!parsed.success) return null;
  const { cards, avatarUnlocks, stamps } = parsed.data;
  return <section data-learner-stage="" className={styles.root} aria-label={t("collection.title")}>
    <h2>{t("collection.title")}</h2>
    {!cards.length && !avatarUnlocks.length && !stamps.length && <p>{t("collection.empty")}</p>}
    <ul>{cards.filter((card) => cardIds.has(card.cardId)).map((card) => <li key={card.cardId}><h3>{t(`cards.${card.cardId}.title`)}</h3><p>{t(`cards.${card.cardId}.body`)}</p></li>)}</ul>
    <ul>{avatarUnlocks.map((unlock) => <li key={unlock.unlockId}>{unlocks[unlock.unlockId] ? t(`collection.${unlocks[unlock.unlockId]}`) : t("collection.avatar")}</li>)}</ul>
    <ul>{stamps.map((stamp) => <li key={stamp.stampId}>{t(stamp.senderRole === "family" ? "collection.family" : "collection.teacher", { preset: t(`presets.${stamp.preset}`) })}</li>)}</ul>
  </section>;
}
