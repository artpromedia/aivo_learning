import * as React from 'react';
import { randomUUID } from 'expo-crypto';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  caregiverOriginalDestination,
  createJourneyPort,
  useAdultJourney,
  type AdultRole,
  type Route,
  type JourneyBindings,
} from '@aivo/adult-journeys';
import { readWorkspaceWire, guardianStatus } from './wire';
import {
  getEffectivePermissions,
  listAccessibleLearners,
  listMyInvitations,
  resolveInvitationByToken,
  type ResolvedInvitation,
} from '@/lib/api/wire/access';
import { useApp } from '../AppContext';
import { ensureFreshToken } from '../auth';
import { Text } from '../components/ApprovedType';
import { useTranslations } from '../i18n';
import { AivoWordmark } from '../components/AivoWordmark';
import { C, FONT } from '../theme';
import { navIntent, resolveDeepRoute } from '../routeParity';
import { SchoolSelections, type SchoolSeat } from './SchoolSelections';
import { NativeJourneyView } from './NativeJourneyView';
import { nativeRoleHome, nativeWorkspaceQuery, originalWorkspaceRoute } from './links';

const adultRoles = new Set(['parent', 'teacher', 'therapist', 'caregiver']);
export function useOpenAdultJourney() {
  const { role, navigate } = useApp();
  return React.useCallback(
    (route: Route) => {
      const result = resolveDeepRoute(role, ['adult-workspace'], {
        query: nativeWorkspaceQuery(route),
        source: 'nav',
      });
      if (result?.status === 'match') navigate(result.intent.screen, { intent: result.intent });
    },
    [role, navigate],
  );
}

export function AdultJourneyEntry() {
  const { role } = useApp();
  const open = useOpenAdultJourney();
  const choices: Array<[string, Route]> = [
    ['Open adult workspace', nativeRoleHome(role)],
    ['My school assignments', { screen: 'AC1', subview: 'school-assignments' }],
  ];
  if (role === 'teacher')
    choices.push(
      ['School support team', { screen: 'ST1' }],
      ['Request guardian contact', { screen: 'INV1', subview: 'guardian-contact' }],
    );
  return (
    <View style={s.nav}>
      {choices.map(([label, target]) => (
        <Pressable key={label} style={s.entry} accessibilityRole="button" onPress={() => open(target)}>
          <Text style={s.entryLabel}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
interface Props {
  initial: Route;
  secret?: { recordId: string; token: string };
  resolvedInvitation?: ResolvedInvitation;
  onExit?: () => void;
  onSwitchAccount?: () => void;
}
export function AdultJourneyWorkspace(props: Props) {
  const { authRole, currentUser, authorityUnverified, signingOut, goBack, canGoBack, setScreen, logout } =
    useApp();
  const t = useTranslations('mobileAdultJourney');
  const tInvite = useTranslations('mobile.pages.acceptInvite');
  const open = useOpenAdultJourney();
  const [schoolSeat, setSchoolSeat] = React.useState<SchoolSeat | null>(null);
  const [foreground, setForeground] = React.useState(
    AppState.currentState !== 'background' && AppState.currentState !== 'inactive',
  );
  React.useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => setForeground(next === 'active'));
    return () => sub.remove();
  }, []);
  if (
    !foreground ||
    signingOut ||
    !authRole ||
    authRole === 'learner' ||
    !currentUser ||
    authorityUnverified
  ) {
    return (
      <Text accessibilityLiveRegion="polite" style={s.note}>
        {t('checkingAccess')}
      </Text>
    );
  }
  if (props.secret && !adultRoles.has(authRole))
    return (
      <View>
        <Text accessibilityRole="alert" style={s.note}>
          {t('openWithInvitedAccount')}
        </Text>
        {props.onSwitchAccount && (
          <Pressable accessibilityRole="button" onPress={props.onSwitchAccount} style={s.entry}>
            <Text style={s.entryLabel}>{tInvite('switchAccount')}</Text>
          </Pressable>
        )}
      </View>
    );
  const back = () => {
    if (canGoBack) goBack();
    else setScreen('home');
  };
  if (
    !adultRoles.has(authRole) ||
    schoolSeat ||
    (props.initial.screen === 'AC1' && props.initial.subview === 'school-assignments')
  ) {
    if (props.initial.source === 'family')
      return (
        <Text accessibilityRole="alert" style={s.note}>
          {t('schoolAssignmentNoFamily')}
        </Text>
      );
    if (!schoolSeat || (props.initial.learnerId && props.initial.learnerId !== schoolSeat.learnerId))
      return (
        <SchoolSelections
          mode="school-seat"
          principalId={currentUser.userId}
          learnerId={props.initial.learnerId}
          onBack={canGoBack || adultRoles.has(authRole) ? back : logout}
          backLabel={canGoBack || adultRoles.has(authRole) ? 'Back' : 'Sign out'}
          onSelect={(_learner, seat) => setSchoolSeat(seat ?? null)}
        />
      );
    const projection = ({ aide: 'caregiver', therapist: 'therapist', intervention: 'teacher' } as const)[
      schoolSeat.role
    ];
    const target = { ...props.initial, source: 'district' as const, learnerId: schoolSeat.learnerId };
    if (target.screen === 'AC1') {
      target.screen = nativeRoleHome(projection).screen;
      delete target.subview;
    }
    return (
      <BoundWorkspace
        key={currentUser.userId + '|' + schoolSeat.id}
        {...props}
        initial={target}
        role={projection}
        principalId={currentUser.userId}
        schoolSeat={schoolSeat}
        onExit={() => setSchoolSeat(null)}
      />
    );
  }
  const chooseTeacher =
    authRole === 'teacher' &&
    !props.initial.learnerId &&
    (props.initial.screen === 'ST1' ||
      (props.initial.screen === 'TM1' && props.initial.subview === 'school-support') ||
      (props.initial.screen === 'INV1' && props.initial.subview === 'guardian-contact'));
  if (chooseTeacher)
    return (
      <SchoolSelections
        mode={props.initial.screen === 'INV1' ? 'guardian-contact' : 'school-support'}
        principalId={currentUser.userId}
        onSelect={(learnerId) =>
          open(
            props.initial.screen === 'INV1'
              ? { ...props.initial, source: 'district', learnerId }
              : { screen: 'ST1', source: 'district', learnerId },
          )
        }
        onBack={back}
      />
    );
  return (
    <BoundWorkspace
      key={currentUser.userId + '|' + authRole + '|' + (props.secret?.recordId ?? '')}
      {...props}
      principalId={currentUser.userId}
      role={authRole as AdultRole}
    />
  );
}

function BoundWorkspace({
  initial,
  secret,
  resolvedInvitation,
  onExit,
  onSwitchAccount,
  principalId,
  role,
  schoolSeat,
}: Props & { principalId: string; role: AdultRole; schoolSeat?: SchoolSeat }) {
  const { navigate, goBack, canGoBack, setScreen, logout, setPendingDeepLink } = useApp();
  const t = useTranslations('mobileAdultJourney');
  const tActions = useTranslations('common.actions');
  const tJourneys = useTranslations('adultJourneys');
  const open = useOpenAdultJourney();
  const initialInvitation = React.useRef(
    secret && resolvedInvitation ? { token: secret.token, value: resolvedInvitation } : null,
  );
  const port = React.useMemo(
    () =>
      createJourneyPort({
        t: tJourneys,
        async getSession() {
          const freshness = await ensureFreshToken();
          if (freshness !== 'fresh' && freshness !== 'refreshed') return null;
          const result = (await readWorkspaceWire('/api/bff/identity/api/users/me/profile')) as {
            profile?: { id?: string; name?: string; emailVerified?: boolean; tenantId?: string };
          };
          const profile = result?.profile;
          if (!profile || profile.id !== principalId) return null;
          return {
            principalId,
            role,
            displayName: profile.name?.trim() || tJourneys('account.welcome.yourAccount'),
            emailVerified: profile.emailVerified === true,
            tenantId: profile.tenantId,
            ...(schoolSeat ? { schoolRoleOnly: true, schoolMembershipId: schoolSeat.id } : {}),
          };
        },
        createOperationId: randomUUID,
        listAccessibleLearners,
        getEffectivePermissions,
        listMyInvitations,
        resolveInvitationByToken: async (token) => {
          const first = initialInvitation.current;
          if (first && first.token === token) {
            initialInvitation.current = null;
            return first.value;
          }
          return resolveInvitationByToken(token);
        },
        workspaceRequest: readWorkspaceWire,
        getGuardianRequestStatus: guardianStatus,
        getParentActivityFeed: (parentId, signal) => {
          if (parentId !== principalId) throw new Error('Account changed.');
          return readWorkspaceWire(
            '/api/bff/family/api/family/activity-feed/' + encodeURIComponent(parentId),
            { method: 'GET', signal },
          );
        },
        getHouseholdSummary: (signal) =>
          readWorkspaceWire('/api/bff/billing/api/billing/households/mine/summary', {
            method: 'GET',
            signal,
          }),
        getInvitationToken: (route) =>
          secret &&
          route.recordId === secret.recordId &&
          ['INV3', 'INV4', 'INV5', 'INV6'].includes(route.screen)
            ? secret.token
            : undefined,
        listTeacherRoster: async (signal) => {
          const rows = await readWorkspaceWire('/api/bff/family/api/teacher/roster', {
            method: 'GET',
            signal,
          });
          if (!Array.isArray(rows)) throw new Error('Roster unavailable.');
          return rows;
        },
        async hostAction(name, route, _signal, context) {
          if (name === 'workspace.openOriginal') {
            if (schoolSeat)
              return {
                ok: false,
                reason: 'unavailable',
                message: 'Continue within this school assignment.',
              };
            if (context?.role === 'caregiver' && role === 'caregiver') {
              const target = caregiverOriginalDestination(route, context);
              if (!target || (route.recordId && !Object.values(target.params).includes(route.recordId))) {
                return {
                  ok: false,
                  reason: 'unavailable',
                  message: 'The original screen cannot isolate this specific record.',
                };
              }
              const params: Record<string, string> = {};
              for (const [key, value] of Object.entries(target.params))
                if (typeof value === 'string') params[key] = value;
              navigate(target.nativeScreen, {
                intent: navIntent({
                  role: 'caregiver',
                  screen: target.nativeScreen,
                  params,
                  learnerContext: route.learnerId,
                  canonicalPath: target.webPath,
                }),
              });
              return { ok: true, value: {} };
            }
            if (
              !context?.learnerId ||
              context.learnerId !== route.learnerId ||
              context.source !== route.source ||
              context.role !== role
            ) {
              return { ok: false, reason: 'denied', message: 'Select a current verified workspace.' };
            }
            const target = originalWorkspaceRoute(role, route);
            if (!target)
              return {
                ok: false,
                reason: 'unavailable',
                message: 'The original native screen cannot open this exact learner and record.',
              };
            navigate(target.screen, { intent: navIntent(target) });
            return { ok: true, value: {} };
          }
          if (name === 'auth.signOut') {
            logout();
            return { ok: true, value: {} };
          }
          if (
            name === 'invitations.switchAccount' ||
            name === 'invitations.startSignIn' ||
            name === 'auth.signIn'
          ) {
            if (onSwitchAccount) {
              onSwitchAccount();
              return { ok: true, value: {} };
            }
            if (route.recordId && ['INV3', 'INV4', 'INV5'].includes(route.screen)) {
              logout();
              setPendingDeepLink({
                segments: ['adult-workspace'],
                query: nativeWorkspaceQuery({ ...route, screen: 'INV4' }),
                fragment: null,
                source: 'nav',
                receivedAt: new Date().toISOString(),
                heldWhileRole: null,
              });
              return { ok: true, value: {} };
            }
            return {
              ok: false,
              reason: 'unavailable',
              message: 'Sign out, then reopen the original invitation for the invited account.',
            };
          }
          if (name === 'billing.open') {
            navigate('billing');
            return { ok: true, value: {} };
          }
          if (name === 'privacy.open' && role === 'parent') {
            navigate('privacy');
            return { ok: true, value: {} };
          }
          return {
            ok: false,
            reason: 'unavailable',
            message:
              name === 'invitations.verifyEmail'
                ? 'Open the verification message for the invited account, then return here.'
                : name === 'auth.signUpFamily' || name === 'invitations.startSignup'
                  ? 'Use Create account on the sign-in screen. Reopen the original invitation after verification.'
                  : 'This account action is unavailable in this workspace.',
          };
        },
      } satisfies JourneyBindings),
    [logout, navigate, onSwitchAccount, principalId, role, secret, schoolSeat, setPendingDeepLink, tJourneys],
  );
  const close = () => {
    if (onExit) onExit();
    else if (canGoBack) goBack();
    else setScreen('home');
  };
  const journey = useAdultJourney(port, initial, { translate: tJourneys, onNavigate: secret ? undefined : open, onBack: close });
  const revalidate = journey.revalidate;
  React.useEffect(() => {
    const timer = setInterval(revalidate, 30000);
    return () => clearInterval(timer);
  }, [revalidate]);
  if (secret) return <NativeJourneyView {...journey} />;
  const context = journey.context;
  const active =
    context?.learnerId &&
    context.source &&
    !['A1', 'AC3', 'SYS1', 'INV3', 'INV4', 'INV5', 'INV6'].includes(journey.model.id);
  const shortLinks: Array<[string, Route]> =
    active && context
      ? [
          [
            'Overview',
            { ...nativeRoleHome(context.role), learnerId: context.learnerId, source: context.source },
          ],
          ...(context.permissions.includes('Messages')
            ? [
                ['Messages', { screen: 'M1', learnerId: context.learnerId, source: context.source }] as [
                  string,
                  Route,
                ],
              ]
            : []),
          ['Switch workspace', { screen: 'AC1' }],
        ]
      : [];
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.stage}>
      <View style={s.top}>
        <AivoWordmark />
        <Pressable accessibilityRole="button" style={s.entry} onPress={close}>
          <Text style={s.entryLabel}>
            {schoolSeat ? t('mySchoolAssignments') : canGoBack ? tActions('back') : t('myHome')}
          </Text>
        </Pressable>
      </View>
      {active && context && (
        <View style={s.identity}>
          <Text style={s.entryLabel}>{context.displayName}</Text>
          <Text style={s.note}>
            {[context.learnerName, context.sourceName].filter(Boolean).join(' · ')}
          </Text>
        </View>
      )}
      {shortLinks.length > 0 && (
        <View style={s.nav}>
          {shortLinks.map(([label, route]) => (
            <Pressable
              key={label}
              accessibilityRole="button"
              style={s.tab}
              onPress={() => (schoolSeat && route.screen === 'AC1' ? onExit?.() : open(route))}
            >
              <Text style={s.entryLabel}>{label}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <NativeJourneyView {...journey} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  stage: { padding: 18, gap: 14, alignSelf: 'center', width: '100%', maxWidth: 1080, paddingBottom: 44 },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  nav: { gap: 7, flexDirection: 'row', flexWrap: 'wrap' },
  tab: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: C.slateBorder,
    borderRadius: 9,
    backgroundColor: C.card,
  },
  identity: { gap: 3 },
  entry: {
    alignSelf: 'flex-start',
    minHeight: 48,
    paddingVertical: 11,
    paddingHorizontal: 15,
    justifyContent: 'center',
    marginBottom: 16,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: C.primary,
    backgroundColor: C.card,
  },
  entryLabel: { color: C.primary, fontSize: 16, fontFamily: FONT.adultBold },
  note: { color: C.slateMuted, fontSize: 16, fontFamily: FONT.adultRegular, padding: 16 },
});
