import { screenIds, type Route, type ScreenId, type JourneyContext, caregiverOriginalDestination } from '@aivo/adult-journeys';

export const workspacePath = '/adult-workspace';
type Search = Readonly<Record<string, string | string[] | undefined>>;
const names = ['learnerId', 'recordId', 'subview', 'revision'] as const;

export function workspaceHref(route: Route): string {
  const query = new URLSearchParams({ screen: route.screen });
  for (const key of [...names, 'source'] as const) {
    if (route[key]) query.set(key, route[key]!);
  }
  return workspacePath + '?' + query;
}

/** Query values locate server records. They never supply permissions or an identity. */
export function readWorkspaceRoute(params: Search, defaultScreen: ScreenId = 'AC1'): Route {
  if (params.screen !== undefined && !screenIds.some(screen => screen === params.screen)) return { screen: 'SYS1' };
  const route: Route = { screen: (params.screen as ScreenId | undefined) ?? defaultScreen };
  if (params.source !== undefined) {
    if (params.source !== 'family' && params.source !== 'district') return { screen: 'SYS1' };
    route.source = params.source;
  }
  for (const key of names) {
    const value = params[key];
    if (value === undefined) continue;
    if (typeof value !== 'string' || !value || value.length > 256 || /[\u0000-\u001f\u007f]/.test(value)) return { screen: 'SYS1' };
    route[key] = value;
  }
  return route;
}

/** Registered first-party workflows that recheck the current session on entry. */
export function originalWorkspaceHref(route: Route, context: JourneyContext): string | null {
  if (route.learnerId !== context.learnerId || route.source !== context.source) return null;
  if (context.role === 'caregiver' && route.screen === 'C1') return caregiverOriginalDestination(route, context)?.webPath ?? null;
  const role = context.role;
  const learner = route.learnerId && encodeURIComponent(route.learnerId);
  const record = route.recordId && encodeURIComponent(route.recordId);
  if (!learner) return null;
  if (role === 'teacher' && route.screen === 'W1') return '/teacher/students/' + learner + '/work';
  if (role === 'teacher' && route.screen === 'T1' && route.source === 'district') {
    if (route.subview?.includes('review')) return '/teacher/review-queue?learner=' + learner;
    if (route.subview?.includes('assignment')) return '/teacher/assignments';
  }
  if (role === 'therapist' && route.screen === 'TH2') {
    if (route.subview?.includes('goal')) return '/therapist/goals?learner=' + learner + (record ? '&goal=' + record : '');
    if (record && route.subview?.includes('session')) return '/therapist/notes?learner=' + learner + '&session=' + record;
    if (route.subview?.includes('session')) return '/therapist/sessions?learner=' + learner;
  }
  return null;
}
