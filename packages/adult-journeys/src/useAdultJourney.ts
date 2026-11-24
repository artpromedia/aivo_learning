import * as React from 'react';
import { formValues, offers, presentScreen, routeKey } from './presenter';
import { navigate } from './ui';
import type {
  Action,
  JourneyContext,
  JourneyPort,
  Outcome,
  Route,
  ScreenModel,
  Snapshot,
  Translate,
  Values,
} from './ui';

interface Options {
  /** Message resolver for the host's `adultJourneys` catalog namespace. */
  translate: Translate;
  onNavigate?: (route: Route) => void;
  onBack?: () => void;
}
type Page = {
  key: string;
  port: JourneyPort;
  snapshot?: Snapshot;
  failure?: Extract<Outcome<never>, { ok: false }>;
};
function shell(t: Translate, route: Route, failure?: Page['failure']): ScreenModel {
  if (!failure)
    return {
      id: route.screen,
      title: t('shell.loading.title'),
      description: t('shell.loading.description'),
      panels: [],
    };
  const ended = failure.reason === 'denied',
    signedOut = failure.reason === 'signedOut';
  return {
    id: ended ? 'AC3' : route.screen,
    title: ended
      ? t('shell.accessEnded')
      : signedOut
        ? t('shell.signInToContinue')
        : failure.reason === 'expired'
          ? t('shell.invitationExpired')
          : t('shell.workspaceUnavailable'),
    description: failure.message,
    panels: [
      {
        title: t('shell.availableActions'),
        items: [
          {
            kind: 'controls',
            controls: [
              ...(ended
                ? [
                    { label: t('shell.chooseAnotherWorkspace'), action: navigate('AC1') },
                    { label: t('shell.personalSettings'), action: navigate('S1') },
                  ]
                : signedOut && route.screen !== 'A1'
                  ? [{ label: t('shell.goToAccountAccess'), action: navigate('A1') }]
                  : []),
              { label: t('common.retry'), action: { kind: 'retry' }, tone: 'primary' as const },
            ],
          },
        ],
      },
    ],
  };
}
function authorityKey(context: JourneyContext | null) {
  if (!context) return 'signed-out';
  return JSON.stringify([
    context.principalId,
    context.role,
    context.learnerId,
    context.source,
    context.verifiedParent,
    context.householdOwner,
    [...context.permissions].sort(),
  ]);
}
const unexpected = (t: Translate) => ({
  ok: false as const,
  reason: 'error' as const,
  message: t('shell.unexpectedError'),
});
export function useAdultJourney(port: JourneyPort, initial: Route, options: Options) {
  const t = options.translate;
  const [route, setRoute] = React.useState(initial);
  const [page, setPage] = React.useState<Page | null>(null);
  const [values, setValues] = React.useState<Values>({});
  const [notice, setNotice] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [version, setVersion] = React.useState(0);
  const token = React.useRef(0);
  const request = React.useRef<AbortController | null>(null);
  const polling = React.useRef<AbortController | null>(null);
  const submitting = React.useRef(false);
  const previousAuthority = React.useRef<{ port: JourneyPort; key: string } | null>(null);
  const history = React.useRef<Route[]>([]);
  const callbacks = React.useRef(options);
  callbacks.current = options;
  const initialKey = routeKey(initial);
  const lastInitial = React.useRef(initialKey);
  const key = routeKey(route);
  // An external URL change never renders the previous child's data during an effect delay.
  const external = lastInitial.current !== initialKey;
  const displayRoute = external ? initial : route;
  const valid = !external && page?.key === key && page.port === port ? page : null;
  const snapshot = valid?.snapshot;
  const model = React.useMemo(
    () =>
      snapshot
        ? presentScreen({ route: displayRoute, snapshot, values, t })
        : shell(t, displayRoute, valid?.failure),
    [snapshot, displayRoute, values, valid?.failure, t],
  );
  const shown = notice && snapshot ? { ...model, notice } : model;
  const clear = React.useCallback(() => {
    token.current++;
    request.current?.abort();
    polling.current?.abort();
    submitting.current = false;
    setSaving(false);
    setPage(null);
    setNotice('');
  }, []);
  const refresh = React.useCallback(() => {
    clear();
    setVersion((v) => v + 1);
  }, [clear]);
  React.useEffect(() => {
    if (lastInitial.current !== initialKey) {
      lastInitial.current = initialKey;
      if (routeKey(initial) !== key) {
        clear();
        setValues({});
        history.current = [];
        setRoute(initial);
      }
    }
  }, [initial, initialKey, key, clear]);
  const applyRead = React.useCallback(
    (result: Outcome<Snapshot>) => {
      if (result.ok) {
        const nextAuthority = authorityKey(result.value.context);
        if (previousAuthority.current?.port !== port || previousAuthority.current.key !== nextAuthority) {
          setValues({});
          setNotice('');
        }
        previousAuthority.current = { port, key: nextAuthority };
        setPage({ key, port, snapshot: result.value });
      } else {
        if (result.reason !== 'error' && result.reason !== 'unavailable') {
          previousAuthority.current = null;
          setValues({});
          setNotice('');
        }
        setPage({ key, port, failure: result });
      }
    },
    [key, port],
  );
  const revalidate = React.useCallback(async () => {
    if (submitting.current || polling.current || !previousAuthority.current) return;
    const id = token.current,
      controller = new AbortController();
    polling.current = controller;
    try {
      const result = await port.load(route, controller.signal);
      if (!controller.signal.aborted && id === token.current) applyRead(result);
    } catch {
      if (!controller.signal.aborted && id === token.current) applyRead(unexpected(t));
    } finally {
      if (polling.current === controller) polling.current = null;
    }
  }, [route, port, applyRead, t]);
  React.useEffect(() => {
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    const id = ++token.current;
    submitting.current = false;
    setSaving(false);
    setPage(null);
    void Promise.resolve()
      .then(() => port.load(route, controller.signal))
      .catch(() => unexpected(t))
      .then((result) => {
        if (controller.signal.aborted || id !== token.current) return;
        applyRead(result);
      });
    return () => {
      controller.abort();
      ++token.current;
      request.current?.abort();
      polling.current?.abort();
      polling.current = null;
    };
  }, [port, route, key, version, applyRead, t]);
  const go = (next: Route, remember = true) => {
    const changed = routeKey(next) !== key;
    if (changed && remember) history.current.push(route);
    clear();
    setValues({});
    if (changed) setRoute(next);
    else setVersion((v) => v + 1);
    callbacks.current.onNavigate?.(next);
  };
  const setValue = (field: string, value: string) => {
    if (!snapshot || submitting.current) return;
    if (
      model.panels.some((p) =>
        p.items.some(
          (i) => (i.kind === 'input' || i.kind === 'check' || i.kind === 'select') && i.key === field,
        ),
      )
    ) {
      setValues((old) => ({ ...old, [field]: value }));
      setNotice('');
    }
  };
  const run = async (action: Action): Promise<void> => {
    if (external || submitting.current) return;
    if (action.kind === 'back') {
      const previous = history.current.pop();
      if (previous) go(previous, false);
      else callbacks.current.onBack?.();
      return;
    }
    if (!offers(model, action)) return;
    if (action.kind === 'retry') {
      refresh();
      return;
    }
    if (action.kind === 'navigate') {
      go(action.route);
      return;
    }
    if (!snapshot) return;
    polling.current?.abort();
    submitting.current = true;
    setSaving(true);
    setNotice('');
    const id = ++token.current;
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    let result: Awaited<ReturnType<JourneyPort['execute']>>;
    try {
      result = await port.execute(route, action, formValues(model, values), controller.signal);
    } catch {
      result = unexpected(t);
    }
    if (controller.signal.aborted || id !== token.current) return;
    submitting.current = false;
    setSaving(false);
    if (!result.ok) {
      if (['denied', 'signedOut', 'expired'].includes(result.reason)) {
        previousAuthority.current = null;
        setValues({});
        setPage({ key, port, failure: result });
      } else setNotice(result.message);
      return;
    }
    if (result.value.route) {
      go(result.value.route);
      return;
    }
    setValues({});
    setPage(null);
    setNotice(result.value.message ?? '');
    setVersion((v) => v + 1);
  };
  const context = snapshot?.context;
  const sameSelection =
    context &&
    (!displayRoute.learnerId || displayRoute.learnerId === context.learnerId) &&
    (!displayRoute.source || displayRoute.source === context.source);
  return {
    route: displayRoute,
    model: shown,
    values,
    setValue,
    run,
    busy: saving || (!snapshot && !valid?.failure),
    context: sameSelection ? context : null,
    refresh,
    revalidate,
  };
}
