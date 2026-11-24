'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { authHeaders } from '@/lib/api/wire/base';
import { useClerk } from '@clerk/nextjs';
import { clearAvailabilityCache } from '@/lib/api/effective-availability';
import { clearSessionPendingLearnerCreate } from '@/lib/api/pending-learner-create';
import { purgeLessonShellClientStores } from '@/lib/lesson-shell/clientStoreScope';
import { purgeBrowserPreparationDrafts } from '@/lib/prelearner/draftStorage';
import { createJourneyPort, useAdultJourney, type AdultRole, type Route } from '@aivo/adult-journeys';
import { getEffectivePermissions, listAccessibleLearners, listMyInvitations, resolveInvitationByToken } from '@/lib/api/wire/access';
import { workspaceRequest, getGuardianRequestStatus } from './requests';
import { clearAdultSessionForAccountSwitch, signOutAction } from '@/lib/auth/actions';
import { AdultScreen } from './AdultScreen';
import { workspaceHref, originalWorkspaceHref } from './route';

export interface WebAdultSession {
  principalId: string;
  displayName: string;
  role: AdultRole;
  emailVerified: boolean;
  tenantId?: string;
  provider?: string;
  identityRole?: string;
  schoolRoleOnly?: boolean;
  schoolMembershipId?: string;
}

interface WorkspaceProps {
  initial: Route; session: WebAdultSession | null; homeHref: string; credential?: string; resolvedId?: string;
}

export function AdultWorkspace(props: WorkspaceProps) {
  return props.session?.provider === 'clerk' ? <ClerkWorkspace {...props}/> : <ConnectedWorkspace {...props}/>;
}
function ClerkWorkspace(props: WorkspaceProps) {
  const clerk = useClerk();
  const leaveProvider = React.useCallback(async () => { await clerk.signOut(); }, [clerk]);
  return <ConnectedWorkspace {...props} leaveProvider={leaveProvider}/>;
}
function ConnectedWorkspace({ initial, session, homeHref, credential, resolvedId, leaveProvider }: WorkspaceProps & {leaveProvider?: () => Promise<void>}) {
  const router = useRouter();
  const tJourneys = useTranslations('adultJourneys');
  // Stable identity: the port memo and the journey hook hold this in their
  // dependency lists, and next-intl does not guarantee a stable `t` between
  // renders. The ref keeps the current resolver without churning those deps.
  const tRef = React.useRef(tJourneys);
  tRef.current = tJourneys;
  const translate = React.useCallback(
    (key: string, values?: Record<string, string | number>) => tRef.current(key, values),
    [],
  );
  const port = React.useMemo(() => createJourneyPort({
    t: translate,
    getSession: async () => {
      if (!session) return null;
      const response = await fetch('/api/bff/identity/api/users/me/profile', {
        credentials: 'same-origin', headers: authHeaders(), cache: 'no-store',
      });
      if (response.status === 401 || response.status === 403) return null;
      if (!response.ok) throw new Error('The current identity could not be confirmed.');
      const { profile } = await response.json();
      if (!profile || profile.id !== session.principalId || String(profile.role).toLowerCase() !== (session.identityRole ?? session.role).toLowerCase()
        || (profile.tenantId ?? undefined) !== session.tenantId) return null;
      return { ...session, displayName: typeof profile.name === 'string' && profile.name.trim() ? profile.name : session.displayName,
        emailVerified: profile.emailVerified === true };
    },
    getInvitationToken: route => credential && resolvedId && route.recordId === resolvedId ? credential : undefined,
    resolveInvitationByToken,
    listAccessibleLearners,
    listMyInvitations,
    getEffectivePermissions,
    getParentActivityFeed: (principalId, signal) => workspaceRequest('/api/bff/family/api/family/activity-feed/' + encodeURIComponent(principalId), { method: 'GET', signal }),
    getHouseholdSummary: signal => workspaceRequest('/api/bff/billing/api/billing/households/mine/summary', { method: 'GET', signal }),
    getGuardianRequestStatus,
    workspaceRequest,
    listTeacherRoster: signal => workspaceRequest('/api/bff/family/api/teacher/roster', { method: 'GET', signal }),
    hostAction: async (name, route, _signal, context) => {
      const authReturn = credential && resolvedId
        ? '/accept-invite?' + new URLSearchParams({token:credential,...(initial.revision?{revision:initial.revision}:{})})
        : workspaceHref(route.screen === 'A1' ? { screen: 'AC1' } : route);
      if (name === 'auth.signOut') {
        await signOutAction();
        return { ok: true, value: {} };
      }
      if (name === 'invitations.switchAccount') {
        await clearAdultSessionForAccountSwitch();
        clearAvailabilityCache();
        clearSessionPendingLearnerCreate();
        await Promise.all([
          purgeLessonShellClientStores(),
          purgeBrowserPreparationDrafts(),
          leaveProvider?.(),
        ]);
        // Only the original first-party invite gate receives the credential after authentication.
        // No child/role/scope values are carried across account switching.
        const query = new URLSearchParams({ returnTo: authReturn });
        window.location.replace('/signin?' + query);
        return { ok: true, value: {} };
      }
      if (['auth.signIn', 'auth.signUpFamily', 'invitations.startSignIn', 'invitations.startSignup', 'invitations.verifyEmail'].includes(name)) {
        const signup = name === 'auth.signUpFamily' || name === 'invitations.startSignup';
        const query = new URLSearchParams({ returnTo: authReturn });
        router.push((signup ? '/signup?' : '/signin?') + query.toString());
        return { ok: true, value: {} };
      }
      if (name === 'workspace.openOriginal' && session && context && context.principalId === session.principalId) {
        const href = originalWorkspaceHref(route, context);
        if (href) { router.push(href); return { ok: true, value: {} }; }
      }
      if ((name === 'billing.open' || name === 'privacy.open') && session?.role === 'parent') {
        router.push(name === 'billing.open' ? '/parent/billing' : '/parent/privacy');
        return { ok: true, value: {} };
      }
      return { ok: false, reason: 'unavailable', message: translate('transport.noHostDestination') };
    },
  }), [router, session, credential, resolvedId, leaveProvider, initial.revision, translate]);
  const navigate = React.useCallback((route: Route) => {
    // Keep a cold-link credential in this mount until its exact pending record has finished.
    // It is never carried into the workspace URL, history state, storage or telemetry.
    if (credential && route.recordId === resolvedId && route.screen.startsWith('INV')) return;
    router.push(workspaceHref(route) + (session?.schoolMembershipId ? '&schoolMembership=' + encodeURIComponent(session.schoolMembershipId) : ''), { scroll: false });
  }, [router, credential, resolvedId, session?.schoolMembershipId]);
  const back = React.useCallback(() => {
    if (window.history.length > 1 && document.referrer && new URL(document.referrer).origin === window.location.origin) router.back();
    else router.replace(homeHref);
  }, [router, homeHref]);
  const journey = useAdultJourney(port, initial, { translate, onNavigate: navigate, onBack: back });
  const [suspended, setSuspended] = React.useState(false);
  const callbacks = React.useRef(journey);
  callbacks.current = journey;
  React.useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === 'hidden') { setSuspended(true); return; }
      // Drop stale content before revealing a restored tab; the hook retains a
      // same-authority draft while obtaining the current server-owned context.
      callbacks.current.refresh();
      setSuspended(false);
    }
    function recheck() { if (document.visibilityState === 'visible') void callbacks.current.revalidate(); }
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', recheck);
    const timer = window.setInterval(recheck, 30_000);
    return () => { document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('focus', recheck); window.clearInterval(timer); };
  }, []);
  if (suspended) return <main role="status" aria-live="polite">Workspace paused. Access is checked when you return.</main>;
  return <AdultScreen {...journey} homeHref={homeHref} onBack={back} schoolMembershipId={session?.schoolMembershipId}/>;
}
