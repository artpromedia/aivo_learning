/** Incoming invitation coordinates stay separate from public workspace navigation. */
import { APP_LINK_HOSTS } from '../linking';
import type { Route, ScreenId } from '@aivo/adult-journeys';
import { readWorkspaceRoute, workspaceHref } from '@/components/adult-workspace/route';

const origin = 'https://app.aivolearning.com';
// The shared adult-journey transport binds real recipient records by UUID.
const invitationRecordId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const home: Record<string, ScreenId> = {
  parent: 'P1',
  second: 'P2',
  teacher: 'T1',
  therapist: 'TH1',
  caregiver: 'C1',
};
export function nativeRoleHome(role: string): Route {
  return { screen: home[role] ?? 'AC1' };
}

export function nativeWorkspaceQuery(route: Route): Record<string, string> {
  return Object.fromEntries(new URL(workspaceHref(route), origin).searchParams.entries());
}
export function nativeWorkspaceRoute(query: Record<string, string>): Route {
  return readWorkspaceRoute(query);
}
/** The public account entry can be an intermediate step in a private record link. */
export function afterNativeAuthentication(current: Route, held?: Route): Route {
  const requested = current.screen === 'A1' && held ? held : current;
  if (requested.screen === 'A1') return { screen: 'AC1' };
  if (requested.recordId && ['INV3', 'INV4', 'INV5'].includes(requested.screen))
    return { ...requested, screen: 'INV5' };
  return requested;
}
export type IncomingInvitation = {
  kind: 'token' | 'record' | 'message';
  value: string;
  webHref: string;
  revision?: string;
};
export function incomingInvitation(raw: string | null): IncomingInvitation | null {
  if (!raw || raw.startsWith('//')) return null;
  let url: URL;
  try {
    url = new URL(raw, origin);
  } catch {
    return null;
  }
  const custom = url.protocol === 'aivo:';
  if (!custom && (url.protocol !== 'https:' || !APP_LINK_HOSTS.has(url.host))) return null;
  if (url.username || url.password) return null;
  const parts = (custom ? '/' + url.host + url.pathname : url.pathname).split('/').filter(Boolean);
  const path = parts[0];
  if (!['accept-invite', 'welcome', 'invite'].includes(path)) return null;
  let segment = '';
  try {
    segment = parts[1] ? decodeURIComponent(parts[1]) : '';
  } catch {
    return null;
  }
  if (parts.length > 2 || (path === 'accept-invite' && parts.length !== 1)) return null;
  // /invite/[token] is the same private credential on app links and push
  // paths as on aivo://invite. Preserve legacy UUID record links and never
  // treat the browser's /invite/access placeholder as a bearer credential.
  const invitePath = path === 'invite' && !!segment;
  const webToken = (raw.startsWith('/') || /^https:\/\//i.test(raw)) &&
    /^[a-z0-9._~-]+$/i.test(segment) && !invitationRecordId.test(segment) && segment !== 'access';
  const pathRecord = invitePath && !custom && !webToken;
  // The path always wins over an unrelated token or record in the query.
  const pathToken = !!segment && (path === 'welcome' || (invitePath && !pathRecord));
  const token = pathRecord ? '' : pathToken ? segment : url.searchParams.get('token') || '';
  const record = pathRecord ? segment : url.searchParams.get('invite') || '';
  const revision = url.searchParams.get('revision') || undefined;
  const hasRecipient = Boolean(token || record || url.searchParams.get('email')?.trim());
  if (path === 'accept-invite' && !hasRecipient) return null;
  if (path === 'welcome' && !token) return null; // ordinary signup/plan URL
  const web = new URL('/accept-invite', origin);
  if (token) web.searchParams.set('token', token);
  else if (record) web.searchParams.set('invite', record);
  for (const key of ['email', 'revision']) {
    const value = url.searchParams.get(key);
    if (value) web.searchParams.set(key, value);
  }
  return {
    kind: token ? 'token' : record ? 'record' : 'message',
    value: token || record || '',
    webHref: web.href,
    revision,
  };
}

// These native destinations consume explicit learner and resource IDs from RouteIntent.params.
// Omit destinations that would silently open an unfiltered list or lose the requested record.
export function originalWorkspaceRoute(role: string, route: Route) {
  const learnerId = route.learnerId;
  const target = route.subview?.split('/');
  if (!learnerId || !route.source || !target || target.length > 2) return null;
  const [kind, legacyId] = target;
  const id = route.recordId ?? legacyId;
  if (!id || (legacyId && id !== legacyId)) return null;
  const query = { learner: learnerId, source: route.source };
  const params: Record<string, string> = { learnerId };
  if (role === 'therapist' && route.screen === 'TH2' && (kind === 'session' || kind === 'goal')) {
    const screen = kind === 'session' ? 'sessions' : 'goals';
    params[kind === 'session' ? 'sessionId' : 'goalId'] = id;
    return {
      role: 'therapist' as const,
      screen,
      canonicalPath: '/therapist/' + screen + '?' + new URLSearchParams({ ...query, [kind]: id }),
      params,
      query,
    };
  }
  return null;
}
