import * as React from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Text, TextInput } from "./ApprovedType";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import { useTranslations } from "@mobile/i18n";
import { ScanModalScope, ScanTarget } from "@mobile/components/SwitchScan";

export interface ParentalChallenge {
  a: number;
  b: number;
}

const CHALLENGE_POOL: readonly ParentalChallenge[] = [
  { a: 7, b: 6 },
  { a: 8, b: 4 },
  { a: 9, b: 6 },
  { a: 7, b: 8 },
  { a: 6, b: 8 },
  { a: 9, b: 7 },
  { a: 8, b: 9 },
  { a: 7, b: 9 },
];

function pickChallenge(exclude?: ParentalChallenge): ParentalChallenge {
  const candidates = exclude
    ? CHALLENGE_POOL.filter((c) => c.a !== exclude.a || c.b !== exclude.b)
    : CHALLENGE_POOL;
  const idx = Math.floor(Math.random() * candidates.length);
  return candidates[idx] ?? CHALLENGE_POOL[0];
}

export interface ParentalGateProps {
  visible: boolean;
  onPass: () => void;
  onCancel: () => void;
  /** Optional fixed challenge for deterministic tests. */
  challenge?: ParentalChallenge;
}

/**
 * Adult-only multiplication gate protecting external web links from
 * learner-role surfaces (App Store Kids Category / Google Designed for
 * Families compliance).
 */
export function ParentalGate({ visible, onPass, onCancel, challenge: fixedChallenge }: ParentalGateProps) {
  const t = useTranslations("mobile.parentalGate");
  const [challenge, setChallenge] = React.useState<ParentalChallenge>(
    () => fixedChallenge ?? pickChallenge(),
  );
  const [answer, setAnswer] = React.useState("");
  const [wrong, setWrong] = React.useState(false);

  React.useEffect(() => {
    if (visible) {
      setChallenge(fixedChallenge ?? pickChallenge());
      setAnswer("");
      setWrong(false);
    }
  }, [visible, fixedChallenge]);

  const submit = () => {
    const parsed = Number.parseInt(answer.trim(), 10);
    if (Number.isFinite(parsed) && parsed === challenge.a * challenge.b) {
      setAnswer("");
      setWrong(false);
      onPass();
      return;
    }
    setWrong(true);
    setAnswer("");
    if (!fixedChallenge) {
      setChallenge((prev) => pickChallenge(prev));
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      accessibilityViewIsModal
    >
      <ScanModalScope visible={visible}>
        <View style={s.backdrop} testID="parental-gate-modal">
          <View style={s.sheet}>
            <Text accessibilityRole="header" style={s.title}>
              {t("title")}
            </Text>
            <Text style={s.subtitle}>{t("subtitle")}</Text>
            <Text style={s.question} testID="parental-gate-question">
              {t("question", { a: challenge.a, b: challenge.b })}
            </Text>
            <TextInput
              value={answer}
              onChangeText={(text) => {
                setAnswer(text);
                if (wrong) setWrong(false);
              }}
              keyboardType="number-pad"
              returnKeyType="done"
              onSubmitEditing={submit}
              placeholder={t("inputPlaceholder")}
              placeholderTextColor={C.muted}
              accessibilityLabel={t("inputLabel")}
              testID="parental-gate-input"
              style={s.input}
            />
            {wrong ? (
              <Text accessibilityRole="alert" style={s.error} testID="parental-gate-error">
                {t("wrongAnswer")}
              </Text>
            ) : null}
            <View style={s.actions}>
              <ScanTarget id="parental-gate-cancel" label={t("cancel")} onSelect={onCancel}>
                <Pressable
                  onPress={onCancel}
                  accessibilityRole="button"
                  testID="parental-gate-cancel"
                  style={s.cancelBtn}
                >
                  <Text style={s.cancelText}>{t("cancel")}</Text>
                </Pressable>
              </ScanTarget>
              <ScanTarget id="parental-gate-submit" label={t("continue")} onSelect={submit}>
                <Pressable
                  onPress={submit}
                  accessibilityRole="button"
                  testID="parental-gate-submit"
                  style={s.submitBtn}
                >
                  <Text style={s.submitText}>{t("continue")}</Text>
                </Pressable>
              </ScanTarget>
            </View>
          </View>
        </View>
      </ScanModalScope>
    </Modal>
  );
}

/**
 * Convenience hook: gates an external action behind ParentalGate when `enabled`
 * is true (learner role), and runs it immediately when `enabled` is false
 * (adult roles).
 */
export function useParentalGate(enabled: boolean) {
  const [pendingAction, setPendingAction] = React.useState<(() => void) | null>(null);

  const runGated = React.useCallback(
    (action: () => void) => {
      if (!enabled) {
        action();
        return;
      }
      setPendingAction(() => action);
    },
    [enabled],
  );

  const handlePass = React.useCallback(() => {
    const fn = pendingAction;
    setPendingAction(null);
    fn?.();
  }, [pendingAction]);

  const handleCancel = React.useCallback(() => {
    setPendingAction(null);
  }, []);

  const gateElement = (
    <ParentalGate
      visible={pendingAction !== null}
      onPass={handlePass}
      onCancel={handleCancel}
    />
  );

  return { runGated, gateElement };
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: C.modalBackdrop,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  sheet: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: C.card,
    borderRadius: RADIUS.card,
    padding: 22,
    borderWidth: 1,
    borderColor: C.border,
    gap: 10,
  },
  title: {
    fontFamily: FONT.heading,
    fontSize: 20,
    fontWeight: "700",
    color: C.ink,
  },
  subtitle: {
    fontFamily: FONT.body,
    fontSize: 14.5,
    lineHeight: 20,
    color: C.muted,
  },
  question: {
    fontFamily: FONT.headingMd,
    fontSize: 22,
    fontWeight: "700",
    color: C.ink,
    marginTop: 4,
  },
  input: {
    minHeight: TARGET.min,
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    fontFamily: FONT.bodyBold,
    fontSize: 18,
    color: C.ink,
    backgroundColor: C.bg,
  },
  error: {
    fontFamily: FONT.body,
    fontSize: 13.5,
    color: C.dangerInk,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 8,
  },
  cancelBtn: {
    minHeight: TARGET.min,
    minWidth: 96,
    paddingHorizontal: 16,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    fontFamily: FONT.bodyBold,
    fontSize: 15,
    color: C.ink,
  },
  submitBtn: {
    minHeight: TARGET.min,
    minWidth: 110,
    paddingHorizontal: 18,
    borderRadius: RADIUS.md,
    backgroundColor: C.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  submitText: {
    fontFamily: FONT.bodyBold,
    fontSize: 15,
    color: C.white,
  },
});
