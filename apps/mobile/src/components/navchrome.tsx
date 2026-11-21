import * as React from "react";
import { View, Text, Pressable, Modal, ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { nativeDestinations } from "@aivo/nav-registry";
import { C, FONT, TYPE_MIN, TARGET, RADIUS, WARM_CHROME } from "@mobile/theme";
import type { Role } from "@mobile/shared";
import { Icon } from "@mobile/icons";
import { useTranslations } from "@mobile/i18n";
import { useApp, type Scenario } from "@mobile/AppContext";
import { moreFor, tabsFor, type NavItem } from "@mobile/nav";
import { shellIdentity } from "@mobile/identity";
import { Avatar } from "@mobile/components/ui";
import { useNavBadge } from "@mobile/navigation/navBadges";

/**
 * Bottom tab bar: the role's four primary destinations plus More.
 *
 * Tabs carry VISIBLE LABELS. The previous bar rendered the first four nav
 * entries as bare icons, which left a caregiver guessing what each glyph meant
 * — the labels are the navigation, not decoration. Targets are 48dp and the bar
 * respects the device's bottom safe area.
 */
export function BottomTabs({ role, onMore }: { role: Role; onMore: () => void }) {
  // `activeTab` — not `screen`. A learner drilled into a tutor stage is still
  // "in" the Stages tab; highlighting the raw screen id left every contextual
  // screen with no tab selected at all.
  const { activeTab, navigate } = useApp();
  const t = useTranslations();
  const insets = useSafeAreaInsets();
  const tabs = tabsFor(role);

  return (
    <View style={[s.tabbar, WARM_CHROME && role !== "learner" && s.inFlowTabbar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
      {tabs.map((it) => (
        <TabButton key={it.id} item={it} active={activeTab === it.id} onPress={() => navigate(it.id)} label={t(it.labelKey)} learner={role === "learner"} />
      ))}
      <TabButton
        item={{ id: "__more", labelKey: "mobile.nav.more", icon: "more" }}
        active={false}
        onPress={onMore}
        label={t("mobile.nav.more")}
        learner={role === "learner"}
      />
    </View>
  );
}

/**
 * Learner bottom tab bar — Aivo redesign W1 §6. The four labeled tabs come
 * straight from the registry (phoneTabs → Home/Learn/Homework/Rewards after
 * the W1 tab swap); Calm renders as the PINNED trailing regulation control
 * from its own registry row (id "calm", phoneTab null) — one registry, no
 * second nav table. The caller gates rendering on the shared presentation
 * contract (Pre-Symbolic / Non-Verbal profiles show no nav at all).
 */
export function LearnerTabBar() {
  const { activeTab, navigate } = useApp();
  const t = useTranslations();
  const insets = useSafeAreaInsets();
  const tabs = tabsFor("learner");
  const calm = nativeDestinations("learner").find((d) => d.id === "calm");
  const calmActive = calm ? activeTab === calm.mobileScreen : false;
  const [calmFocused, setCalmFocused] = React.useState(false);

  return (
    <View style={[s.tabbar, { paddingBottom: Math.max(insets.bottom, 8) }]} testID="learner-tabbar">
      {tabs.map((it) => (
        <TabButton key={it.id} item={it} active={activeTab === it.id} onPress={() => navigate(it.id)} label={t(it.labelKey)} learner />
      ))}
      {calm ? (
        <Pressable
          onPress={() => navigate(calm.mobileScreen)}
          testID="learner-tab-calm"
          accessibilityRole="tab"
          accessibilityState={{ selected: calmActive }}
          accessibilityLabel={t("learner.home.calmCorner")}
          onFocus={() => setCalmFocused(true)}
          onBlur={() => setCalmFocused(false)}
          style={[s.calmPin, calmActive && { borderColor: C.calmFg }, calmFocused && s.focus]}
        >
          <Icon name="calm" color={C.calmFg} strokeWidth={1.75} />
        </Pressable>
      ) : null}
    </View>
  );
}

function TabButton({
  item,
  active,
  onPress,
  label,
  learner = false,
}: {
  item: NavItem;
  active: boolean;
  onPress: () => void;
  label: string;
  learner?: boolean;
}) {
  const t = useTranslations();
  const [focused, setFocused] = React.useState(false);
  const activeColor = learner ? C.primary : C.actionBg;
  const badge = useNavBadge(item.badgeSource);
  return (
    <Pressable
      onPress={onPress}
      // Stable E2E anchor per destination (nav-tab-home, nav-tab-learners, …):
      // flows return to a tab by id, never by its localized label (§04).
      testID={`nav-tab-${item.id.replace(/^__/, "")}`}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      // The count belongs in the accessible NAME: a screen-reader user gets
      // "Messages, 3 unread" from the tab itself rather than a stray "3" that
      // reads out with no idea what it counts.
      accessibilityLabel={badge == null ? label : t("mobile.nav.badgeLabel", { label, count: badge })}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[s.tabBtn, active && { backgroundColor: learner ? C.primaryWash : WARM_CHROME?.lavenderBand ?? C.warmSoftBg }, focused && s.focus]}
    >
      <View>
        <Icon name={item.icon} size={20} color={active ? activeColor : C.muted} strokeWidth={1.75} />
        <Badge count={badge} />
      </View>
      <Text
        style={[s.tabLabel, !learner && WARM_CHROME && { fontFamily: WARM_CHROME.navFont }, { color: active ? activeColor : C.muted }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/**
 * The count pip. Rendered only for a real, positive, server-returned number
 * (see navBadges) and hidden from assistive tech because the count is already
 * in the control's accessible name — announcing it twice is noise. Counts above
 * 99 cap so a long number can't blow out the tab's layout.
 */
function Badge({ count, inline = false }: { count: number | null; inline?: boolean }) {
  if (count == null) return null;
  return (
    <View style={[s.badge, inline && s.badgeInline]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text style={s.badgeText} numberOfLines={1}>{count > 99 ? "99+" : String(count)}</Text>
    </View>
  );
}

export function ScenarioToggle() {
  const { scenario, setScenario } = useApp();
  const t = useTranslations("mobile.scenario");
  const opts: Scenario[] = ["populated", "empty", "error"];
  // Dev-only harness: the empty/error scenarios replace every read with mock
  // states (useData), so this must never reach a signed-in user in a release
  // build — a parent flipping it would see fabricated 5XX errors as real.
  if (!__DEV__) return null;
  return (
    <View style={{ marginTop: 14 }}>
      <Text style={s.scenarioLabel}>{t("label")}</Text>
      <View style={s.segment}>
        {opts.map((o) => {
          const active = scenario === o;
          return (
            <Pressable key={o} onPress={() => setScenario(o)} style={[s.segBtn, active && { backgroundColor: C.primary }]}>
              <Text style={{ fontWeight: "800", fontSize: 12, color: active ? "#fff" : C.muted2 }}>{t(o)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * The More sheet: the full destination list for the role, headed by the
 * AUTHENTICATED user — their name, their generated initials, their active role.
 */
export function NavSheet({ role, open, onClose }: { role: Role; open: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { activeTab, navigate, currentUser } = useApp();
  const t = useTranslations();
  const identity = shellIdentity(currentUser, role);
  const { top, utility } = moreFor(role);
  const select = (id: string) => { navigate(id); onClose(); };

  const group = (items: NavItem[]) => (
    <View style={s.grid}>
      {items.map((it) => (
        <MoreRow key={it.id} item={it} active={activeTab === it.id} onPress={() => select(it.id)} learner={role === "learner"} />
      ))}
    </View>
  );

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel={t("mobile.actions.close")} />
      <View style={[s.sheet, { paddingBottom: Math.max(insets.bottom, 18) }]}>
        <View style={s.grabber} />
        <ScrollView showsVerticalScrollIndicator={false}>
          <View style={s.sheetHead}>
            <Avatar text={identity.initials} bg={identity.background} size={44} radius={22} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: "800", fontSize: 15, color: C.ink }} numberOfLines={1}>
                {identity.name ?? t("mobile.identity.unnamed")}
              </Text>
              <Text style={{ fontSize: 12.5, color: C.muted }}>{t(`mobile.roleName.${role}`)}</Text>
            </View>
          </View>

          {group(top)}
          {utility.length > 0 ? (
            <>
              <Text style={s.groupHeading}>{t("mobile.nav.sectionUtility")}</Text>
              {group(utility)}
            </>
          ) : null}

          <ScenarioToggle />
          <Pressable onPress={onClose} style={s.closeBtn} accessibilityRole="button">
            <Text style={{ fontWeight: "800", fontSize: 14, color: C.primary }}>{t("mobile.actions.close")}</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

/** One More-menu row, with its live badge. */
function MoreRow({ item, active, onPress, learner }: { item: NavItem; active: boolean; onPress: () => void; learner: boolean }) {
  const t = useTranslations();
  const [focused, setFocused] = React.useState(false);
  const action = learner ? C.primary : C.actionBg;
  const badge = useNavBadge(item.badgeSource);
  const label = t(item.labelKey);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={badge == null ? label : t("mobile.nav.badgeLabel", { label, count: badge })}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[s.gridBtn, active ? { borderColor: action, backgroundColor: C.warmSoftBg } : null, focused && s.focus]}
      // Contract id per destination (more-item-settings, more-item-learners, …):
      // the label is localized, so a flow — or a restore-on-exit hook running
      // under an Arabic/Spanish shell — needs a language-independent handle.
      testID={`more-item-${item.id}`}
    >
      <View style={[s.icoWrap, { backgroundColor: active ? action : C.warmSoftBg }]}>
        <Icon name={item.icon} size={20} color={active ? C.actionFg : action} strokeWidth={1.75} />
      </View>
      <Text style={{ fontWeight: "800", fontSize: 13, color: C.ink, flexShrink: 1 }}>{label}</Text>
      <View style={{ marginLeft: "auto" }}><Badge count={badge} inline /></View>
    </Pressable>
  );
}

/**
 * Tablet left nav rail (88px, icon + label). Labels render at the 11sp floor
 * from the type scale — they used to be 9px, which is below every platform
 * minimum and unreadable at arm's length.
 */
export function NavRail({
  role,
  tier,
}: {
  role: Role;
  tier?: { card: string; cardBorder: string; text: string; textMuted: string; accent: string; dark: boolean };
}) {
  const { activeTab, navigate, currentUser } = useApp();
  const identity = shellIdentity(currentUser, role);
  const { top, utility } = moreFor(role);
  const items = [...tabsFor(role), ...top, ...utility];
  const bg = tier?.card ?? C.card;
  const border = tier?.cardBorder ?? C.border;
  const idle = tier?.textMuted ?? C.muted;
  const activeColor = tier?.accent ?? (role === "learner" ? C.primary : C.actionBg);
  const activeBg = tier?.dark ? "rgba(255,255,255,0.10)" : C.primaryWash3;

  return (
    <View style={[s.rail, { backgroundColor: bg, borderRightColor: border }]}>
      <ScrollView contentContainerStyle={{ alignItems: "center", paddingVertical: 18, gap: 4 }} showsVerticalScrollIndicator={false}>
        {items.map((it) => (
          <RailButton
            key={it.id}
            item={it}
            active={activeTab === it.id}
            onPress={() => navigate(it.id)}
            activeColor={activeColor}
            idle={idle}
            activeBg={activeBg}
          />
        ))}
        <View style={{ marginTop: 10 }}>
          <Avatar text={identity.initials} bg={identity.background} size={42} radius={21} />
        </View>
      </ScrollView>
    </View>
  );
}

/** One rail item, with its live badge. */
function RailButton({
  item, active, onPress, activeColor, idle, activeBg,
}: {
  item: NavItem; active: boolean; onPress: () => void;
  activeColor: string; idle: string; activeBg: string;
}) {
  const t = useTranslations();
  const [focused, setFocused] = React.useState(false);
  const badge = useNavBadge(item.badgeSource);
  const label = t(item.labelKey);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={badge == null ? label : t("mobile.nav.badgeLabel", { label, count: badge })}
      // The SAME contract id the phone tab bar carries (nav-tab-<id>): a flow
      // that reaches a destination by id must not care which chrome renders
      // it — the tablet lane (nightly 34434510318) lost parent-learner-switch
      // to a rail that answered to no id at all.
      testID={`nav-tab-${item.id.replace(/^__/, "")}`}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={[s.railBtn, active && { backgroundColor: activeBg }, focused && s.focus]}
    >
      <View>
        <Icon name={item.icon} size={20} color={active ? activeColor : idle} />
        <Badge count={badge} />
      </View>
      <Text
        numberOfLines={2}
        style={{ fontSize: Math.max(12, TYPE_MIN.navLabelMin), fontFamily: FONT.bodyBold, color: active ? activeColor : idle, textAlign: "center" }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  tabbar: {
    position: "absolute", left: 0, right: 0, bottom: 0, flexDirection: "row",
    backgroundColor: C.card, borderTopWidth: 1, borderTopColor: C.border, paddingTop: 6, paddingHorizontal: 4,
  },
  inFlowTabbar: { position: "relative" },
  tabBtn: { flex: 1, minHeight: TARGET.tab, borderWidth: 2, borderColor: "transparent", borderRadius: RADIUS.action, alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 2, paddingVertical: 6 },
  tabLabel: { fontSize: Math.max(12, TYPE_MIN.navLabelMin), fontFamily: FONT.bodyBold, textAlign: "center" },
  focus: { borderColor: C.ink, borderWidth: 2, outlineColor: C.ink, outlineWidth: 2, outlineOffset: 2 },
  scrim: { flex: 1, backgroundColor: "rgba(28,23,51,0.4)" },
  sheet: { position: "absolute", left: 0, right: 0, bottom: 0, maxHeight: "80%", backgroundColor: C.card, borderTopLeftRadius: RADIUS.panel, borderTopRightRadius: RADIUS.panel, padding: 18, paddingBottom: 30 },
  grabber: { width: 42, height: 5, borderRadius: 9999, backgroundColor: C.primaryBorderSoft, alignSelf: "center", marginBottom: 16 },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16, paddingHorizontal: 6 },
  groupHeading: { marginTop: 14, marginBottom: 6, paddingHorizontal: 6, fontSize: 12, fontFamily: FONT.bodyBold, color: C.muted, textTransform: "uppercase", letterSpacing: 0.4 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  gridBtn: { width: "48%", flexGrow: 1, minHeight: TARGET.min, flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 2, borderColor: C.border, borderRadius: RADIUS.row, padding: 12, backgroundColor: C.card },
  icoWrap: { width: 30, height: 30, borderRadius: 9, alignItems: "center", justifyContent: "center" },
  closeBtn: { marginTop: 14, backgroundColor: C.primaryWash2, borderRadius: 14, padding: 14, alignItems: "center" },
  scenarioLabel: { fontSize: 12, fontFamily: FONT.bodyBold, color: C.muted, marginBottom: 6, textTransform: "uppercase", letterSpacing: 0.4 },
  segment: { flexDirection: "row", backgroundColor: C.primaryWash2, borderRadius: 12, padding: 4, gap: 4 },
  segBtn: { flex: 1, alignItems: "center", paddingVertical: 9, borderRadius: 9 },
  // Geometry follows the type: the count is rendered at the same 11sp floor
  // the nav labels use, because a badge nobody can read is the same defect as
  // a label nobody can read. The pip is sized from that, not the reverse.
  badge: {
    position: "absolute", top: -7, left: 12, minWidth: 19, minHeight: 19, borderRadius: 10,
    paddingHorizontal: 4.5, backgroundColor: C.badge, alignItems: "center", justifyContent: "center",
    borderWidth: 1.5, borderColor: C.white,
  },
  // In a list row the pip sits in the flow at the trailing edge rather than
  // clipped over the icon.
  badgeInline: { position: "relative", top: 0, left: 0, borderWidth: 0, height: 20, minWidth: 20, borderRadius: 10 },
  badgeText: { color: C.badgeInk, fontSize: Math.max(12, TYPE_MIN.navLabelMin), fontFamily: FONT.bodyBold },
  // W1 §6: the pinned Calm regulation control — a 52×52 trailing circle on
  // the learner bar, always one tap away without costing a labeled tab slot.
  calmPin: {
    width: 52, height: 52, borderRadius: 16, alignSelf: "center", marginHorizontal: 2,
    borderWidth: 1.5, borderColor: C.calmBorder, backgroundColor: C.calmBg,
    alignItems: "center", justifyContent: "center",
  },
  rail: { width: 88, backgroundColor: C.card, borderRightWidth: 1, borderRightColor: C.border },
  railBtn: { width: 76, minHeight: TARGET.min, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 14, alignItems: "center", justifyContent: "center", gap: 4 },
});
