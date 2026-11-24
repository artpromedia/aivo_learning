import * as React from 'react';
import { ScrollView, View, StyleSheet } from 'react-native';
import { Text } from '../components/ApprovedType';
import { AivoWordmark } from '../components/AivoWordmark';
import { MobileButton } from '../components/mobile-foundation';
import { C, FONT } from '../theme';
import { useTranslations } from '../i18n';
import { readWorkspaceWire } from './wire';

export type SchoolSeatRole = 'aide' | 'therapist' | 'intervention';
export interface SchoolSeat {
  id: string;
  learnerId: string;
  learnerName: string;
  schoolId: string;
  schoolName?: string;
  role: SchoolSeatRole;
  revision: string;
}
export function schoolSeats(raw: unknown, principalId: string): SchoolSeat[] {
  const result = raw as { principalId?: unknown; memberships?: unknown } | null;
  if (result?.principalId !== principalId || !Array.isArray(result.memberships))
    throw new Error('School access unavailable.');
  return result.memberships.filter(
    (row): row is SchoolSeat =>
      row?.status === 'active' &&
      [row.id, row.learnerId, row.learnerName, row.schoolId, row.revision].every(
        (x) => typeof x === 'string' && x.trim(),
      ) &&
      Array.isArray(row.permissions) &&
      row.permissions.includes('School support work') &&
      ['aide', 'therapist', 'intervention'].includes(row.role),
  );
}
interface Choice {
  id: string;
  label: string;
  detail?: string;
  seat?: SchoolSeat;
}
export function teacherRosterChoices(result: unknown): Choice[] {
  if (!Array.isArray(result)) throw new Error('Roster unavailable.');
  return [
    ...new Map(
      result
        .filter(
          (r) =>
            ['classroom', 'both'].includes(r?.source) &&
            typeof r.learnerId === 'string' &&
            typeof r.learnerName === 'string' &&
            r.learnerName.trim(),
        )
        .map((r) => [
          r.learnerId,
          {
            id: r.learnerId,
            label: r.learnerName,
            detail: typeof r.classroomName === 'string' ? r.classroomName : undefined,
          },
        ]),
    ).values(),
  ];
}
export function SchoolSelections({
  mode,
  principalId,
  onSelect,
  onBack,
  learnerId,
  backLabel = 'Back',
}: {
  mode: 'school-support' | 'guardian-contact' | 'school-seat';
  principalId: string;
  onSelect: (learnerId: string, seat?: SchoolSeat) => void;
  onBack: () => void;
  learnerId?: string;
  backLabel?: string;
}) {
  const t = useTranslations('mobileAdultJourney');
  const tActions = useTranslations('common.actions');
  const [rows, setRows] = React.useState<Choice[] | null>(null),
    [error, setError] = React.useState(false),
    [retry, setRetry] = React.useState(0);
  React.useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const result = await readWorkspaceWire(
          mode === 'school-seat'
            ? '/api/bff/family/api/family/school-support/mine'
            : '/api/bff/family/api/teacher/roster',
          { method: 'GET', signal: controller.signal },
        );
        let choices: Choice[];
        if (mode === 'school-seat') {
          choices = schoolSeats(result, principalId)
            .filter((r) => !learnerId || r.learnerId === learnerId)
            .map((r) => ({
              id: r.learnerId,
              label: r.learnerName,
              detail: [
                r.schoolName,
                (
                  {
                    aide: 'School aide',
                    therapist: 'School therapist',
                    intervention: 'School intervention support',
                  } as const
                )[r.role],
              ]
                .filter(Boolean)
                .join(' · '),
              seat: r,
            }));
        } else {
          choices = teacherRosterChoices(result);
        }
        if (alive) {
          setRows(choices);
          setError(false);
        }
      } catch {
        if (alive) {
          setRows(null);
          setError(true);
        }
      }
    };
    setRows(null);
    setError(false);
    void refresh();
    const timer = setInterval(() => {
      void refresh();
    }, 30000);
    return () => {
      alive = false;
      controller.abort();
      clearInterval(timer);
    };
  }, [mode, principalId, retry, learnerId]);
  const heading =
    mode === 'school-seat'
      ? 'My school assignments'
      : mode === 'school-support'
        ? 'School support team'
        : 'Request guardian contact';
  return (
    <ScrollView contentContainerStyle={s.page}>
      <AivoWordmark />
      <Text accessibilityRole="header" style={s.title}>
        {heading}
      </Text>
      <Text style={s.copy}>
        {mode === 'school-seat' ? t('chooseSchoolAssignment') : t('chooseRosterStudent')}
      </Text>
      {error ? (
        <>
          <Text accessibilityRole="alert" style={s.copy}>
            {t('assignmentsUnverified')}
          </Text>
          <MobileButton label={tActions('tryAgain')} onPress={() => setRetry((n) => n + 1)} />
        </>
      ) : rows === null ? (
        <Text accessibilityLiveRegion="polite" style={s.copy}>
          {t('checkingAssignments')}
        </Text>
      ) : rows.length === 0 ? (
        <Text accessibilityLiveRegion="polite" style={s.copy}>
          {t('noAssignments')}
        </Text>
      ) : (
        rows.map((row) => (
          <View key={row.seat?.id ?? row.id} style={s.row}>
            <MobileButton label={row.label} variant="outline" onPress={() => onSelect(row.id, row.seat)} />
            {row.detail && <Text style={s.copy}>{row.detail}</Text>}
          </View>
        ))
      )}
      <MobileButton variant="outline" label={backLabel} onPress={onBack} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { padding: 20, gap: 14, maxWidth: 760, width: '100%', alignSelf: 'center' },
  title: { fontSize: 27, fontFamily: FONT.heading, color: C.slateInk },
  copy: { fontSize: 16, fontFamily: FONT.adultRegular, color: C.slateMuted },
  row: { gap: 5, paddingVertical: 4 },
});
