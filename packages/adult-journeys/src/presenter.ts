import { accountScreen } from './accounts';
import { invitationScreen } from './invitations';
import { workspaceScreen } from './workspaces';
import { navigate } from './ui';
import type { Action, PresenterInput, Route, ScreenModel, Values } from './ui';

export function routeKey(r: Route): string {
  return JSON.stringify([
    r.screen,
    r.learnerId ?? '',
    r.source ?? '',
    r.recordId ?? '',
    r.subview ?? '',
    r.revision ?? '',
  ]);
}
export function presentScreen(input: PresenterInput): ScreenModel {
  const { route, snapshot, t } = input;
  // The protected UI can only consume this session's selected learner.
  // Guest receipt/claim views validate their own transaction; they may precede a learner context.
  const subjectScreen = [
    'S1',
    'P1',
    'P2',
    'T1',
    'T2',
    'C1',
    'TH1',
    'TH2',
    'W1',
    'W2',
    'M1',
    'N1',
    'B1',
    'TM1',
    'ST1',
    'AC2',
  ].includes(route.screen);
  if (
    subjectScreen &&
    ((route.learnerId && snapshot.context?.learnerId !== route.learnerId) ||
      (route.source && snapshot.context?.source !== route.source))
  )
    return {
      id: route.screen,
      title: t('presenter.accessChanged.title'),
      panels: [
        {
          title: t('presenter.accessChanged.panel'),
          items: [
            {
              kind: 'controls',
              controls: [{ label: t('common.reviewMyAccess'), action: navigate('AC1'), tone: 'primary' }],
            },
          ],
        },
      ],
    };
  switch (route.screen) {
    case 'A1':
    case 'A2':
    case 'B1':
    case 'S1':
    case 'AC1':
    case 'AC3':
    case 'SYS1':
      return accountScreen(input);
    case 'ST1':
    case 'TM1':
    case 'AC2':
    case 'INV1':
    case 'INV2':
    case 'INV3':
    case 'INV4':
    case 'INV5':
    case 'INV6':
      return invitationScreen(input);
    default:
      return workspaceScreen(input);
  }
}
/** Values used by an untouched checkbox/select must equal the values shown to the adult. */
export function formValues(model: ScreenModel, edits: Values): Values {
  const result: Record<string, string> = {};
  for (const panel of model.panels)
    for (const item of panel.items) {
      if (item.kind === 'check') result[item.key] = edits[item.key] ?? String(item.checked ?? false);
      if (item.kind === 'input' || item.kind === 'select')
        result[item.key] = edits[item.key] ?? item.value ?? '';
    }
  return result;
}
function sameAction(a: Action, b: Action) {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'navigate' && b.kind === 'navigate') return routeKey(a.route) === routeKey(b.route);
  if (a.kind === 'command' && b.kind === 'command') {
    const x = a.params ?? {},
      y = b.params ?? {};
    return (
      a.name === b.name &&
      Object.keys(x).length === Object.keys(y).length &&
      Object.entries(x).every(([k, v]) => y[k] === v)
    );
  }
  return true;
}
export function offers(model: ScreenModel, action: Action): boolean {
  return model.panels.some((p) =>
    p.items.some((item) => {
      const controls =
        item.kind === 'controls' ? item.controls : item.kind === 'row' && item.control ? [item.control] : [];
      return controls.some((c) => !c.disabled && sameAction(c.action, action));
    }),
  );
}
