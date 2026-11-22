/**
 * The journey design system's identity + status chips, native side.
 *
 * These are the RN twins of apps/web/src/components/journey/{RoleBadge,
 * StatusChip}.tsx. They deliberately share the *logic* rather than
 * re-implementing it: `JOURNEY_ROLES`/`ROLE_GLYPH`/`JOURNEY_STATUSES`/
 * `STATUS_GLYPH` and every server→grammar mapper come from the same
 * `@/lib/journey/*` modules the web app imports, and the colours come from
 * the same `journey` token group (through `JOURNEY` in @mobile/theme). Only
 * the rendering primitive differs, which is the one thing that legitimately
 * differs between the platforms.
 *
 * Never colour-only: the glyph is decorative and the localized word is the
 * accessible text, exactly as on web.
 */
import { StyleSheet, View } from "react-native";
import { Text } from "../ApprovedType";
import { useTranslations } from "@mobile/i18n";
import { JOURNEY, FONT, RADIUS } from "@mobile/theme";
import { ROLE_GLYPH, type JourneyRole } from "@/lib/journey/roles";
import { STATUS_GLYPH, type JourneyStatus } from "@/lib/journey/status-grammar";
import { INVITE_GLYPH, INVITE_STATUS, type InviteState } from "@/lib/journey/invite-states";

type Trio = { fg: string; bg: string; border: string };

const ROLE_COLORS: Record<JourneyRole, Trio> = {
  parent: { fg: JOURNEY.roleParentFg, bg: JOURNEY.roleParentBg, border: JOURNEY.roleParentBorder },
  teacher: { fg: JOURNEY.roleTeacherFg, bg: JOURNEY.roleTeacherBg, border: JOURNEY.roleTeacherBorder },
  caregiver: { fg: JOURNEY.roleCaregiverFg, bg: JOURNEY.roleCaregiverBg, border: JOURNEY.roleCaregiverBorder },
  therapist: { fg: JOURNEY.roleTherapistFg, bg: JOURNEY.roleTherapistBg, border: JOURNEY.roleTherapistBorder },
  learner: { fg: JOURNEY.roleLearnerFg, bg: JOURNEY.roleLearnerBg, border: JOURNEY.roleLearnerBorder },
  school: { fg: JOURNEY.roleSchoolFg, bg: JOURNEY.roleSchoolBg, border: JOURNEY.roleSchoolBorder },
};

const STATUS_COLORS: Record<JourneyStatus, Trio> = {
  complete: { fg: JOURNEY.statusCompleteFg, bg: JOURNEY.statusCompleteBg, border: JOURNEY.statusCompleteBorder },
  progress: { fg: JOURNEY.statusProgressFg, bg: JOURNEY.statusProgressBg, border: JOURNEY.statusProgressBorder },
  waiting: { fg: JOURNEY.statusWaitingFg, bg: JOURNEY.statusWaitingBg, border: JOURNEY.statusWaitingBorder },
  decision: { fg: JOURNEY.statusDecisionFg, bg: JOURNEY.statusDecisionBg, border: JOURNEY.statusDecisionBorder },
  required: { fg: JOURNEY.statusRequiredFg, bg: JOURNEY.statusRequiredBg, border: JOURNEY.statusRequiredBorder },
  optional: { fg: JOURNEY.statusOptionalFg, bg: JOURNEY.statusOptionalBg, border: JOURNEY.statusOptionalBorder },
  blocked: { fg: JOURNEY.statusBlockedFg, bg: JOURNEY.statusBlockedBg, border: JOURNEY.statusBlockedBorder },
  failure: { fg: JOURNEY.statusFailureFg, bg: JOURNEY.statusFailureBg, border: JOURNEY.statusFailureBorder },
  waived: { fg: JOURNEY.statusWaivedFg, bg: JOURNEY.statusWaivedBg, border: JOURNEY.statusWaivedBorder },
  expired: { fg: JOURNEY.statusExpiredFg, bg: JOURNEY.statusExpiredBg, border: JOURNEY.statusExpiredBorder },
};

/** Dashed outline is reserved for the two "you decide" chips, as on web. */
const DASHED: ReadonlySet<JourneyStatus> = new Set(["optional", "waived"]);

function Chip({
  glyph,
  label,
  colors,
  dashed,
}: {
  glyph: string;
  label: string;
  colors: Trio;
  dashed?: boolean;
}) {
  return (
    <View
      style={[
        s.chip,
        { backgroundColor: colors.bg, borderColor: colors.border },
        dashed && { borderStyle: "dashed" },
      ]}
    >
      {glyph ? (
        <Text style={[s.glyph, { color: colors.fg }]} accessibilityElementsHidden importantForAccessibility="no">
          {glyph}
        </Text>
      ) : null}
      <Text style={[s.label, { color: colors.fg }]}>{label}</Text>
    </View>
  );
}

export function RoleBadge({ role, label }: { role: JourneyRole; label?: string }) {
  const t = useTranslations("parent.journey.roles");
  return <Chip glyph={ROLE_GLYPH[role]} label={label ?? t(role)} colors={ROLE_COLORS[role]} />;
}

export function StatusChip({ status, label }: { status: JourneyStatus; label?: string }) {
  const t = useTranslations("parent.journey.status");
  return (
    <Chip
      glyph={STATUS_GLYPH[status]}
      label={label ?? t(status)}
      colors={STATUS_COLORS[status]}
      dashed={DASHED.has(status)}
    />
  );
}

export function RequirementChip({ required }: { required: boolean }) {
  return <StatusChip status={required ? "required" : "optional"} />;
}

export function InviteStateChip({ state, detail }: { state: InviteState; detail?: string | null }) {
  const t = useTranslations("parent.journey.invite.states");
  const status = INVITE_STATUS[state];
  return (
    <Chip
      glyph={INVITE_GLYPH[state]}
      label={detail ? `${t(state)} · ${detail}` : t(state)}
      colors={STATUS_COLORS[status]}
      dashed={DASHED.has(status)}
    />
  );
}

const s = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderWidth: 1.5,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  glyph: { fontSize: 11 },
  label: { fontFamily: FONT.adultBold, fontWeight: "800", fontSize: 12 },
});
