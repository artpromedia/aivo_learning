import * as React from 'react';
import { HomeworkController, type HomeworkScreenProps } from './homework';
export function useHomework(props: HomeworkScreenProps) {
  const controller = React.useMemo(
    () => new HomeworkController(props),
    [props.sessionKey],
  );
  controller.ports = props.ports || {};
  controller.onSessionChange = props.onSessionChange;
  React.useEffect(() => () => controller.cancel(), [controller]);
  const view = React.useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  return { controller, view };
}
export type HomeworkPanelProps = ReturnType<typeof useHomework>;
