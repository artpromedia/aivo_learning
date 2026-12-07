import * as React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { useTranslations } from "@mobile/i18n";
import { ScanModalScope, ScanTarget } from "@mobile/components/SwitchScan";
import {
  formatDeliveredToNames,
  notifyMyAdult,
  type AdultNotifyOutcome,
  type AdultNotifyRecipient,
} from "@/lib/api/learner-notify";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";

export const DEFAULT_UNRESPONSIVE_TIMEOUT_MS = 60_000;

export interface IdleCheckInPromptProps {
  open: boolean;
  learnerId: string;
  /** HM2 / AG15: when true, an unanswered check-in sends an `unresponsive` AdultAlert. */
  checkWhenUnresponsive?: boolean;
  responseTimeoutMs?: number;
  onYes: () => void;
  onBreak: () => void;
  onHelp: () => void;
  onUnresponsiveAlertSent?: (outcome: AdultNotifyOutcome) => void;
}

/**
 * Reusable mobile idle check-in prompt (AG15 / AG7 parity).
 *
 * Asks "Are you OK?" with large, switch-scannable "Yes", "I need a break", and
 * "I need help" buttons. When `checkWhenUnresponsive` is enabled and no answer
 * arrives within `responseTimeoutMs`, sends `notifyMyAdult({ learnerId, reason: "unresponsive" })`.
 */
export function IdleCheckInPrompt({
  open,
  learnerId,
  checkWhenUnresponsive = false,
  responseTimeoutMs = DEFAULT_UNRESPONSIVE_TIMEOUT_MS,
  onYes,
  onBreak,
  onHelp,
  onUnresponsiveAlertSent,
}: IdleCheckInPromptProps) {
  const t = useTranslations("learner.lesson.idleCheckIn");
  const tCalm = useTranslations("learner.calm");

  const [alertState, setAlertState] = React.useState<
    "idle" | "sending" | "sent" | "queued" | "no_adult" | "failed"
  >("idle");
  const [deliveredTo, setDeliveredTo] = React.useState<AdultNotifyRecipient[]>([]);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const sentForCycleRef = React.useRef(false);
  const onAlertRef = React.useRef(onUnresponsiveAlertSent);
  onAlertRef.current = onUnresponsiveAlertSent;

  const clearTimer = React.useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    if (!open) {
      clearTimer();
      sentForCycleRef.current = false;
      setAlertState("idle");
      setDeliveredTo([]);
      return;
    }
    if (!checkWhenUnresponsive || sentForCycleRef.current) return;

    let live = true;
    const ms = Math.max(0, responseTimeoutMs);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (!live || sentForCycleRef.current) return;
      sentForCycleRef.current = true;
      setAlertState("sending");
      void notifyMyAdult({ learnerId, reason: "unresponsive" })
        .then((outcome) => {
          if (!live) return;
          if (outcome.delivery === "sent") {
            setAlertState("sent");
            setDeliveredTo(outcome.deliveredTo ?? []);
          } else {
            setAlertState(outcome.delivery);
            setDeliveredTo([]);
          }
          onAlertRef.current?.(outcome);
        })
        .catch(() => {
          if (!live) return;
          setAlertState("failed");
          setDeliveredTo([]);
        });
    }, ms);

    return () => {
      live = false;
      clearTimer();
    };
  }, [open, checkWhenUnresponsive, learnerId, responseTimeoutMs, clearTimer]);

  if (!open) return null;

  const names =
    deliveredTo.length > 0
      ? formatDeliveredToNames(deliveredTo, (role) => tCalm(`adult.roles.${role}`))
      : "";

  const handleYes = () => {
    clearTimer();
    onYes();
  };
  const handleBreak = () => {
    clearTimer();
    onBreak();
  };
  const handleHelp = () => {
    clearTimer();
    onHelp();
  };

  return (
    <Modal visible={open} transparent animationType="none" onRequestClose={handleYes}>
      <ScanModalScope visible={open}>
      <View style={s.backdrop} testID="idle-check-in-prompt" accessibilityViewIsModal>
        <View style={s.card}>
          <Text style={s.title} accessibilityRole="header">
            {t("title")}
          </Text>
          <Text style={s.body}>{t("body")}</Text>

          <View style={s.actions}>
            <ScanTarget onActivate={handleYes} label={t("yes")} enabled={open}>
              <Pressable
                onPress={handleYes}
                accessibilityRole="button"
                accessibilityLabel={t("yes")}
                testID="idle-checkin-yes"
                style={s.primaryBtn}
              >
                <Text style={s.primaryBtnText}>{t("yes")}</Text>
              </Pressable>
            </ScanTarget>

            <ScanTarget onActivate={handleBreak} label={t("needBreak")} enabled={open}>
              <Pressable
                onPress={handleBreak}
                accessibilityRole="button"
                accessibilityLabel={t("needBreak")}
                testID="idle-checkin-break"
                style={s.secondaryBtn}
              >
                <Text style={s.secondaryBtnText}>{t("needBreak")}</Text>
              </Pressable>
            </ScanTarget>

            <ScanTarget onActivate={handleHelp} label={t("needHelp")} enabled={open}>
              <Pressable
                onPress={handleHelp}
                accessibilityRole="button"
                accessibilityLabel={t("needHelp")}
                testID="idle-checkin-help"
                style={s.secondaryBtn}
              >
                <Text style={s.secondaryBtnText}>{t("needHelp")}</Text>
              </Pressable>
            </ScanTarget>
          </View>

          {alertState !== "idle" ? (
            <Text
              style={s.statusText}
              accessibilityLiveRegion="polite"
              testID="idle-checkin-alert-status"
            >
              {alertState === "sending"
                ? t("notifyingAdult")
                : alertState === "sent"
                  ? names
                    ? t("adultNotifiedNames", { names })
                    : t("adultNotified")
                  : alertState === "queued"
                    ? tCalm("adult.queuedWaiting")
                    : alertState === "no_adult"
                      ? tCalm("adult.noAdult")
                      : tCalm("adult.failed")}
            </Text>
          ) : null}
        </View>
      </View>
      </ScanModalScope>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#fff",
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: C.border,
    padding: 22,
    gap: 12,
  },
  title: {
    fontFamily: FONT.headingMd,
    fontSize: 22,
    color: C.ink,
    textAlign: "center",
  },
  body: {
    fontFamily: FONT.body,
    fontSize: 15,
    color: C.muted,
    textAlign: "center",
  },
  actions: {
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    minHeight: Math.max(TARGET.min, 56),
    borderRadius: RADIUS.md,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  primaryBtnText: {
    fontFamily: FONT.adultBold,
    fontSize: 16,
    color: "#fff",
  },
  secondaryBtn: {
    minHeight: Math.max(TARGET.min, 56),
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: C.border,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  secondaryBtnText: {
    fontFamily: FONT.adultBold,
    fontSize: 16,
    color: C.ink,
  },
  statusText: {
    fontFamily: FONT.body,
    fontSize: 14,
    color: C.ink,
    textAlign: "center",
    marginTop: 4,
  },
});
