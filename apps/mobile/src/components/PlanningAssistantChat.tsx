/**
 * Planning Assistant — native assistant surface (WS14), shared by the
 * teacher syllabus and parent holiday modes.
 *
 * Same family-svc session routes as the web surfaces, same authority
 * vocabulary (dot+text chips, never color-only), same non-negotiables:
 * every applied change shows the SERVER's receipt, MODEL_UNAVAILABLE
 * degrades to a labeled banner with the manual path still working, and a
 * 409 feature_disabled answer renders the labeled disabled state — the
 * mobile client never invents availability. Approval/publication stay on
 * their manual surfaces; nothing here can perform them.
 */
import * as React from "react";
import { View, Pressable, ScrollView, StyleSheet } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { C, FONT, RADIUS } from "@mobile/theme";
import type { Result } from "@/lib/contracts/types";
import type {
  AssistantProposalWire,
  AssistantSessionWire,
  AssistantTurnOutcome,
} from "@/lib/api/planning-assistant";

export interface AssistantChatApi {
  create: () => Promise<Result<AssistantSessionWire>>;
  get: (sessionId: string) => Promise<Result<AssistantSessionWire>>;
  turn: (
    sessionId: string,
    body: { message?: string; clientEventId?: string },
  ) => Promise<Result<AssistantTurnOutcome>>;
  apply: (
    sessionId: string,
    proposalId: string,
  ) => Promise<Result<{ receipt: { appliedAt: string; proposalHash: string } }>>;
}

type Degraded = "MODEL_UNAVAILABLE" | "SERVICE_UNAVAILABLE" | "FEATURE_DISABLED" | null;

function eventId(): string {
  return `evt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function degradedFrom(error?: { code: string; details?: Record<string, unknown> }): Degraded {
  const server = String(error?.details?.code ?? error?.details?.error ?? "");
  if (server === "MODEL_UNAVAILABLE") return "MODEL_UNAVAILABLE";
  if (server === "feature_disabled") return "FEATURE_DISABLED";
  if (error?.code === "SERVICE_UNREACHABLE" || error?.code === "FAMILY_SERVICE_UNAVAILABLE") {
    return "SERVICE_UNAVAILABLE";
  }
  return null;
}

const AUTHORITY_STYLE = {
  ai: { bg: C.assistantWash, border: C.primaryBorderLight, fg: C.primaryDeep, symbol: "✦" },
  verified: { bg: C.calmBgCyan, border: C.calmBorderCyan, fg: C.calmFg, symbol: "●" },
  human: { bg: C.successWash, border: C.successBorderMint, fg: C.successInkDeep, symbol: "✓" },
  // Not-fully-confirmed context (web authority palette parity).
  inferred: { bg: C.warnWashCream, border: C.warnBorder, fg: C.warnInkDeep, symbol: "◐" },
} as const;

export function AuthorityChip({ authority }: { authority: keyof typeof AUTHORITY_STYLE }) {
  const t = useTranslations("assistant.shared.authority");
  const style = AUTHORITY_STYLE[authority];
  return (
    <View
      testID={`authority-${authority}`}
      style={[chip.base, { backgroundColor: style.bg, borderColor: style.border }]}
    >
      <Text style={[chip.text, { color: style.fg }]}>
        {style.symbol} {t(authority)}
      </Text>
    </View>
  );
}

export function PlanningAssistantChat({
  api,
  manualLabel,
  onManual,
  onUpdateContext,
}: {
  api: AssistantChatApi;
  manualLabel: string;
  onManual: () => void;
  /** Opens the canonical learning-context editor (parent surfaces only) —
   *  the assistant itself never asks for or edits foundational context. */
  onUpdateContext?: () => void;
}) {
  const t = useTranslations("assistant.shared");
  const [session, setSession] = React.useState<AssistantSessionWire | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [sending, setSending] = React.useState(false);
  const [degraded, setDegraded] = React.useState<Degraded>(null);
  const [text, setText] = React.useState("");
  const [applyingId, setApplyingId] = React.useState<string | null>(null);
  const [receipt, setReceipt] = React.useState<{ appliedAt: string; proposalHash: string } | null>(null);
  const [applyError, setApplyError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    (async () => {
      const r = await api.create();
      if (!alive) return;
      if (r.status === "success" && r.data) setSession(r.data);
      else setDegraded(degradedFrom(r.error) ?? "SERVICE_UNAVAILABLE");
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [api]);

  const refresh = async (sessionId: string) => {
    const r = await api.get(sessionId);
    if (r.status === "success" && r.data) setSession(r.data);
  };

  const send = async (message: string) => {
    if (!session || sending || !message.trim()) return;
    setSending(true);
    setText("");
    const r = await api.turn(session.id, { message: message.trim(), clientEventId: eventId() });
    if (r.status === "success") {
      setDegraded(null);
      await refresh(session.id);
    } else {
      const deg = degradedFrom(r.error);
      setDegraded(deg ?? "SERVICE_UNAVAILABLE");
      // MODEL_UNAVAILABLE keeps the session + transcript alive server-side.
      if (deg === "MODEL_UNAVAILABLE") await refresh(session.id);
    }
    setSending(false);
  };

  const apply = async (proposal: AssistantProposalWire) => {
    if (!session || applyingId) return;
    setApplyingId(proposal.id);
    setApplyError(null);
    const r = await api.apply(session.id, proposal.id);
    if (r.status === "success" && r.data) {
      setReceipt(r.data.receipt);
      await refresh(session.id);
    } else {
      const code = String(r.error?.details?.code ?? "");
      setApplyError(
        code === "stale_proposal" ? t("proposal.nothingUntilApply") : (r.error?.message ?? "not applied"),
      );
      await refresh(session.id);
    }
    setApplyingId(null);
  };

  if (loading) {
    return (
      <Text style={s.muted} accessibilityRole="text">
        {t("conversation.thinking")}
      </Text>
    );
  }

  if (degraded === "FEATURE_DISABLED" && !session) {
    // Server said the feature is off — labeled disabled state, hub honest.
    return (
      <View style={s.noticeCard} testID="assistant-disabled">
        <Text style={s.noticeTitle}>{t("fallback.FEATURE_DISABLED.title")}</Text>
        <Text style={s.noticeBody}>{t("fallback.FEATURE_DISABLED.body")}</Text>
      </View>
    );
  }

  const messages = (session?.turns ?? []).filter((turn) => turn.visibleContent);
  const lastAction = [...(session?.turns ?? [])].reverse().find((turn) => turn.structuredAction)
    ?.structuredAction as Record<string, unknown> | undefined;
  const options: string[] =
    lastAction && Array.isArray(lastAction.options)
      ? (lastAction.options as Array<Record<string, unknown>>).map((o) => String(o.label ?? o.value ?? ""))
      : [];
  const drafts = (session?.proposals ?? []).filter((p) => p.status === "DRAFT");
  const eduCtx = session?.educationContext ?? null;
  const KNOWN_FACTS = new Set([
    "schooling_mode",
    "affiliation",
    "subject_sources",
    "academic_year",
    "curriculum_framework",
    "schedule_rhythm",
  ]);

  return (
    <View style={{ gap: 10 }} testID="planning-assistant-chat">
      {/* Pinned canonical learning context (CTX): the confirmed summary, and
          an honest needs-confirmation note — the assistant never re-asks. */}
      {eduCtx ? (
        <View style={s.contextStrip} testID="assistant-education-context">
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <AuthorityChip authority={eduCtx.complete ? "verified" : "inferred"} />
            <Text style={s.contextTitle}>{t("educationContext.title")}</Text>
          </View>
          <Text style={s.contextLine}>{eduCtx.summaryLine}</Text>
          {!eduCtx.complete ? (
            <View style={s.contextIncomplete}>
              <Text style={s.contextIncompleteText}>
                {t("educationContext.incomplete", {
                  facts: eduCtx.missing
                    .map((f) =>
                      KNOWN_FACTS.has(f) ? t(`educationContext.facts.${f}`) : f.replace(/_/g, " "),
                    )
                    .join(", "),
                })}
              </Text>
              {onUpdateContext ? (
                <Pressable accessibilityRole="button" onPress={onUpdateContext}>
                  <Text style={s.contextEditCta}>{t("educationContext.editorCta")}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}
      {degraded ? (
        <View style={s.fallback} testID="assistant-fallback">
          <Text style={s.noticeTitle}>{t(`fallback.${degraded}.title`)}</Text>
          <Text style={s.noticeBody}>{t(`fallback.${degraded}.body`)}</Text>
          <Pressable accessibilityRole="button" onPress={onManual} style={s.manualBtn}>
            <Text style={s.manualBtnText}>{manualLabel}</Text>
          </Pressable>
        </View>
      ) : null}

      <ScrollView style={s.history} contentContainerStyle={{ gap: 8, padding: 10 }}>
        {messages.map((turn) => (
          <View
            key={turn.seq}
            style={[s.bubble, turn.actorType === "user" ? s.bubbleMine : s.bubbleTheirs]}
          >
            {turn.actorType === "assistant" ? <AuthorityChip authority="ai" /> : null}
            <Text style={turn.actorType === "user" ? s.bubbleMineText : s.bubbleTheirsText}>
              {turn.visibleContent}
            </Text>
          </View>
        ))}
        {sending ? <Text style={s.muted}>{t("conversation.thinking")}</Text> : null}
      </ScrollView>

      {options.length > 0 ? (
        <View style={s.optionRow}>
          {options.filter(Boolean).map((option) => (
            <Pressable
              key={option}
              accessibilityRole="button"
              onPress={() => void send(option)}
              style={s.optionChip}
            >
              <Text style={s.optionChipText}>{option}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      {drafts.map((p) => (
        <View key={p.id} style={s.proposalCard} testID="assistant-proposal">
          <AuthorityChip authority="ai" />
          <Text style={s.noticeBody}>{t("proposal.title")}</Text>
          <Text style={s.mutedSmall}>{t("proposal.nothingUntilApply")}</Text>
          <Pressable
            accessibilityRole="button"
            disabled={applyingId === p.id}
            onPress={() => void apply(p)}
            style={s.applyBtn}
          >
            <Text style={s.applyBtnText}>
              {applyingId === p.id ? t("proposal.applying") : t("proposal.apply")}
            </Text>
          </Pressable>
        </View>
      ))}

      {receipt ? (
        <View style={s.receipt} testID="persisted-receipt" accessibilityRole="text">
          <AuthorityChip authority="human" />
          <Text style={s.receiptText}>
            {t("receipt.saved")} · {t("receipt.version", { version: receipt.proposalHash.slice(0, 8) })} ·{" "}
            {new Date(receipt.appliedAt).toLocaleString()}
          </Text>
        </View>
      ) : null}
      {applyError ? (
        <Text style={s.errorText} accessibilityRole="alert">
          {applyError}
        </Text>
      ) : null}

      <View style={s.composer}>
        <TextInput
          value={text}
          onChangeText={setText}
          editable={!sending && degraded !== "MODEL_UNAVAILABLE"}
          placeholder={t("conversation.placeholder")}
          accessibilityLabel={t("conversation.inputLabel")}
          style={s.input}
        />
        <Pressable
          accessibilityRole="button"
          disabled={sending || !text.trim()}
          onPress={() => void send(text)}
          style={[s.sendBtn, (sending || !text.trim()) && { opacity: 0.5 }]}
        >
          <Text style={s.sendBtnText}>{t("conversation.send")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const chip = StyleSheet.create({
  base: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  text: { fontFamily: FONT.adultBold, fontSize: 11 },
});

const s = StyleSheet.create({
  contextStrip: { borderWidth: 1, borderColor: C.slateBorder, backgroundColor: C.slateSurface, borderRadius: RADIUS.md, padding: 11, gap: 6 },
  contextTitle: { fontWeight: "800", fontSize: 12.5, color: C.slateInk },
  contextLine: { fontSize: 12.5, color: C.slateInk2, fontWeight: "600", lineHeight: 18 },
  contextIncomplete: { backgroundColor: C.warnWash, borderWidth: 1, borderColor: C.warnBorderSand, borderRadius: RADIUS.md, padding: 9, gap: 5 },
  contextIncompleteText: { fontSize: 11.5, color: C.warnInk, fontWeight: "600", lineHeight: 16 },
  contextEditCta: { fontSize: 12, color: C.primary, fontWeight: "800" },
  muted: { color: C.muted, fontFamily: FONT.adult, fontSize: 13 },
  mutedSmall: { color: C.muted, fontFamily: FONT.adult, fontSize: 11 },
  noticeCard: {
    backgroundColor: C.warnWashCream,
    borderColor: C.warnBorder,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 12,
    gap: 4,
  },
  fallback: {
    backgroundColor: C.warnWashCream,
    borderColor: C.warnBorder,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 12,
    gap: 6,
  },
  noticeTitle: { color: C.warnInkDeep, fontFamily: FONT.adultBold, fontSize: 13.5 },
  noticeBody: { color: C.warnInkDeep, fontFamily: FONT.adult, fontSize: 12.5 },
  manualBtn: {
    alignSelf: "flex-start",
    backgroundColor: C.warnInkDeep,
    borderRadius: 999,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  manualBtnText: { color: C.warnWashCream, fontFamily: FONT.adultBold, fontSize: 13 },
  history: { maxHeight: 320, borderWidth: 1, borderColor: C.border, borderRadius: RADIUS.lg },
  bubble: { borderRadius: 16, padding: 10, maxWidth: "88%", gap: 4 },
  bubbleMine: { alignSelf: "flex-end", backgroundColor: C.primary },
  bubbleTheirs: { alignSelf: "flex-start", backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  bubbleMineText: { color: C.white, fontFamily: FONT.adult, fontSize: 13.5 },
  bubbleTheirsText: { color: C.ink, fontFamily: FONT.adult, fontSize: 13.5 },
  optionRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  optionChip: {
    borderWidth: 1,
    borderColor: C.primaryBorderLight,
    backgroundColor: C.assistantWash,
    borderRadius: 999,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  optionChipText: { color: C.primaryDeep, fontFamily: FONT.adultBold, fontSize: 13 },
  proposalCard: {
    borderWidth: 1,
    borderColor: C.primaryBorderLight,
    borderRadius: RADIUS.lg,
    padding: 12,
    gap: 6,
    backgroundColor: C.assistantCard,
  },
  applyBtn: {
    alignSelf: "flex-start",
    backgroundColor: C.primary,
    borderRadius: 999,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  applyBtnText: { color: C.white, fontFamily: FONT.adultBold, fontSize: 13 },
  receipt: {
    borderWidth: 1,
    borderColor: C.successBorderMint,
    backgroundColor: C.successWash,
    borderRadius: RADIUS.lg,
    padding: 10,
    gap: 4,
  },
  receiptText: { color: C.successInkDeep, fontFamily: FONT.adultBold, fontSize: 12.5 },
  errorText: { color: C.dangerInkDeep, fontFamily: FONT.adult, fontSize: 12.5 },
  composer: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    paddingHorizontal: 10,
    fontFamily: FONT.adult,
    fontSize: 13.5,
    color: C.ink,
  },
  sendBtn: {
    backgroundColor: C.primary,
    borderRadius: 999,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  sendBtnText: { color: C.white, fontFamily: FONT.adultBold, fontSize: 13.5 },
});
