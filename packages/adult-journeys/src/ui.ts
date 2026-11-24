import type { AccountData } from './accounts';
import type { InvitationData } from './invitations';
import type { WorkspaceData } from './workspaces';

export const screenIds = [
  'A1',
  'A2',
  'P1',
  'P2',
  'T1',
  'T2',
  'TH1',
  'TH2',
  'C1',
  'W1',
  'W2',
  'M1',
  'N1',
  'S1',
  'B1',
  'TM1',
  'ST1',
  'INV1',
  'INV2',
  'INV3',
  'INV4',
  'INV5',
  'INV6',
  'AC1',
  'AC2',
  'AC3',
  'SYS1',
] as const;
export type ScreenId = (typeof screenIds)[number];
export type AdultRole = 'parent' | 'second' | 'caregiver' | 'therapist' | 'teacher';
export type Source = 'family' | 'district';
export interface Route {
  screen: ScreenId;
  learnerId?: string;
  source?: Source;
  recordId?: string;
  subview?: string;
  revision?: string;
}
export interface JourneyContext {
  principalId: string;
  role: AdultRole;
  displayName: string;
  learnerId?: string;
  learnerName?: string;
  source?: Source;
  sourceName?: string;
  verifiedParent: boolean;
  householdOwner: boolean;
  permissions: readonly string[];
}
export interface Snapshot {
  context: JourneyContext | null;
  account?: AccountData;
  invitations?: InvitationData;
  work?: WorkspaceData;
}
export type Values = Readonly<Record<string, string>>;
/**
 * Host-supplied message resolver. Keys are relative to the host's
 * `adultJourneys` catalog namespace (apps/web/messages/en.json), so the same
 * presenter output is localized by next-intl on the web and by the mobile
 * i18n shim natively. Every screen title, panel, label, notice and outcome
 * message in this package goes through it — hardcoded English here used to be
 * invisible to both apps' copy audits, which only scan their own sources.
 */
export type Translate = (key: string, values?: Record<string, string | number>) => string;
export type Action =
  | { kind: 'navigate'; route: Route }
  | { kind: 'command'; name: string; params?: Readonly<Record<string, string>> }
  | { kind: 'retry' }
  | { kind: 'back' };
export interface Control {
  label: string;
  action: Action;
  tone?: 'primary' | 'secondary' | 'danger' | 'link';
  disabled?: boolean;
}
export interface Option {
  value: string;
  label: string;
}
export type Item =
  | { kind: 'text'; text: string; muted?: boolean }
  | { kind: 'row'; label: string; value: string; control?: Control }
  | { kind: 'badge'; text: string; tone?: 'ok' | 'warning' | 'error' }
  | {
      kind: 'input';
      key: string;
      label: string;
      value?: string;
      inputType?: 'text' | 'email' | 'multiline' | 'number';
      maxLength?: number;
      required?: boolean;
      hint?: string;
    }
  | {
      kind: 'select';
      key: string;
      label: string;
      options: readonly Option[];
      value?: string;
      required?: boolean;
    }
  | { kind: 'check'; key: string; label: string; checked?: boolean }
  | { kind: 'controls'; controls: readonly Control[] };
export interface Panel {
  title: string;
  items: readonly Item[];
  variant?: 'card' | 'hero';
}
export interface ScreenModel {
  id: ScreenId;
  title: string;
  description?: string;
  panels: readonly Panel[];
  notice?: string;
}
export interface PresenterInput {
  route: Route;
  snapshot: Snapshot;
  values: Values;
  t: Translate;
}
export type Outcome<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      reason: 'unavailable' | 'denied' | 'signedOut' | 'expired' | 'conflict' | 'invalid' | 'error';
      message: string;
      dependency?: string;
    };
export interface JourneyPort {
  load(route: Route, signal?: AbortSignal): Promise<Outcome<Snapshot>>;
  execute(
    route: Route,
    action: Extract<Action, { kind: 'command' }>,
    values: Values,
    signal?: AbortSignal,
  ): Promise<Outcome<{ route?: Route; message?: string }>>;
}
export function navigate(screen: ScreenId, context: Partial<Omit<Route, 'screen'>> = {}): Action {
  return { kind: 'navigate', route: { ...context, screen } };
}
export function command(name: string, params?: Readonly<Record<string, string>>): Action {
  return { kind: 'command', name, params };
}
export function unavailableView(t: Translate, id: ScreenId, title: string, message: string): ScreenModel {
  return {
    id,
    title,
    panels: [
      {
        title: t('common.unavailable'),
        items: [
          { kind: 'text', text: message },
          { kind: 'controls', controls: [{ label: t('common.retry'), action: { kind: 'retry' } }] },
        ],
      },
    ],
  };
}
