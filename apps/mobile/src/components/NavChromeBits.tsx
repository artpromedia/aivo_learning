/**
 * The two pieces of chrome the navigation stack needs on screen.
 *
 *   • BackButton      — the visible, reachable half of history. Android has a
 *                       hardware back; iOS does not, so without this an iPhone
 *                       user who opened a learner from a push notification had
 *                       no way back at all.
 *   • NavGuardDialog  — what a blocked back looks like. A screen with unsaved
 *                       work registers a guard (see `useUnsavedChanges`) and
 *                       this asks before the edit is discarded, rather than the
 *                       old behaviour of losing it silently.
 */
import * as React from "react";
import { View, Pressable, Modal, StyleSheet } from "react-native";
import { Text } from "./ApprovedType";
import { C, FONT, RADIUS, TARGET } from "@mobile/theme";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { useApp } from "@mobile/AppContext";
import { ScanControlBar, ScanModalScope, ScanTarget } from "@mobile/components/SwitchScan";

/** Back affordance. Renders nothing at the root of the trail, so it never
 *  offers a dead control. */
export function BackButton({ tint }: { tint?: string }) {
  const { canGoBack, goBack } = useApp();
  const t = useTranslations("mobile.actions");
  if (!canGoBack) return null;
  return (
    <Pressable
      onPress={() => { goBack(); }}
      accessibilityRole="button"
      accessibilityLabel={t("back")}
      hitSlop={8}
      style={s.back}
      // Contract id: Maestro's `back` is an empty method on iOS, so the flows
      // unwind the trail through this control there (helpers/nav-back.yaml).
      testID="nav-back"
    >
      <Icon name="chevronLeft" size={18} color={tint ?? C.primary} />
    </Pressable>
  );
}

/**
 * Mounts the confirm handler the navigation layer calls when a guard blocks a
 * back press. One instance lives in each authenticated shell.
 */
export function NavGuardDialog() {
  const { setNavConfirm } = useApp();
  const t = useTranslations("mobile.actions");
  const [pending, setPending] = React.useState<{ message: string; proceed: () => void } | null>(null);

  React.useEffect(() => {
    setNavConfirm((message, proceed) => setPending({ message, proceed }));
    return () => setNavConfirm(null);
  }, [setNavConfirm]);

  const close = () => setPending(null);
  const confirm = () => {
    const p = pending;
    setPending(null);
    p?.proceed();
  };

  return (
    <Modal visible={pending !== null} transparent animationType="fade" onRequestClose={close}>
      <ScanModalScope>
        <View style={s.scrim}>
          <View style={s.dialog} accessibilityViewIsModal accessibilityRole="alert">
            <Text style={s.title}>{t("discardTitle")}</Text>
            {/* The guard's own message when it supplied one, otherwise the
                generic warning — a screen can say exactly what would be lost. */}
            <Text style={s.body}>{pending?.message || t("discardBody")}</Text>
            <View style={s.row}>
              <ScanTarget onActivate={close} label={t("discardCancel")} radius={RADIUS.md}>
                <Pressable onPress={close} accessibilityRole="button" style={[s.btn, s.btnGhost]}>
                  <Text style={s.btnGhostText}>{t("discardCancel")}</Text>
                </Pressable>
              </ScanTarget>
              <ScanTarget onActivate={confirm} label={t("discardConfirm")} radius={RADIUS.md}>
                <Pressable
                  onPress={confirm}
                  accessibilityRole="button"
                  style={[s.btn, s.btnDanger]}
                >
                  <Text style={s.btnDangerText}>{t("discardConfirm")}</Text>
                </Pressable>
              </ScanTarget>
            </View>
            <ScanControlBar inline />
          </View>
        </View>
      </ScanModalScope>
    </Modal>
  );
}

/**
 * Register unsaved work on the current screen.
 *
 * `message` is what the confirm dialog shows, so a screen can name what is at
 * risk ("Your SOAP note draft hasn't been saved."). The guard is torn down on
 * unmount, so a screen that leaves cleanly never blocks a later back press.
 */
export function useUnsavedChanges(id: string, dirty: boolean, message: string): void {
  const { registerNavGuard } = useApp();
  const state = React.useRef({ dirty, message });
  state.current = { dirty, message };
  React.useEffect(
    () => registerNavGuard(id, () => (state.current.dirty ? state.current.message : null)),
    [id, registerNavGuard],
  );
}

const s = StyleSheet.create({
  back: {
    width: TARGET.min, height: TARGET.min, borderRadius: RADIUS.md,
    alignItems: "center", justifyContent: "center", marginLeft: -10,
  },
  scrim: { flex: 1, backgroundColor: "rgba(28,23,51,0.45)", alignItems: "center", justifyContent: "center", padding: 24 },
  dialog: { width: "100%", maxWidth: 380, backgroundColor: C.card, borderRadius: RADIUS.card, padding: 20 },
  title: { fontFamily: FONT.adultBold, fontWeight: "800", fontSize: 17, color: C.ink, marginBottom: 6 },
  body: { fontFamily: FONT.adultRegular, fontSize: 14, lineHeight: 20, color: C.muted2, marginBottom: 18 },
  row: { flexDirection: "row", gap: 10, justifyContent: "flex-end" },
  btn: { minHeight: TARGET.min, justifyContent: "center", paddingHorizontal: 16, borderRadius: RADIUS.md },
  btnGhost: { borderWidth: 1, borderColor: C.slateBorder },
  btnGhostText: { fontFamily: FONT.adultBold, fontWeight: "800", fontSize: 14, color: C.slateMuted },
  btnDanger: { backgroundColor: C.badge },
  btnDangerText: { fontFamily: FONT.adultBold, fontWeight: "800", fontSize: 14, color: C.badgeInk },
});
