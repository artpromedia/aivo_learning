import type { Studio, Tool, Work, Session } from './types';
export function emptyWork(): Work {
  return {
    selected: [],
    ordered: [],
    quantities: {},
    recordedCounts: false,
    fields: {},
    strokes: [],
    cells: {},
    description: '',
    observation: '',
    support: '',
  };
}
export function emptySession(): Session {
  return {
    work: emptyWork(),
    hintUsed: false,
    transferOpen: false,
    transferText: '',
    transferSaved: false,
  };
}
export function hasWork(tool: Tool, w: Work): boolean {
  switch (tool) {
    case 'mark':
      return w.selected.length > 0;
    case 'order':
      return w.ordered.length > 0;
    case 'model':
      return w.recordedCounts;
    case 'compose':
      return Object.values(w.fields).some((s) => s.trim().length > 0);
    case 'sketch':
      return (
        w.strokes.some((s) => s.length > 0) ||
        Object.keys(w.cells).length > 0 ||
        !!w.description.trim()
      );
    case 'board':
      return Object.keys(w.cells).length > 0 || !!w.description.trim();
    case 'observe':
      return !!(
        w.fields.learnerReport?.trim() ||
        w.observation ||
        w.description.trim() ||
        w.support
      );
  }
}
export function hasAnyWork(w: Work): boolean {
  return (
    ['mark', 'order', 'model', 'compose', 'sketch', 'board', 'observe'] as const
  ).some((tool) => hasWork(tool, w));
}
export function draftKey(
  learnerKey: string,
  item: Pick<Studio, 'id' | 'version' | 'instanceKey'>,
): string {
  if (!learnerKey.trim() || !item.id.trim() || !item.version.trim())
    throw new Error('A learner scope, item ID and version are required.');
  return [
    'aivo-studio',
    '1',
    learnerKey,
    item.id,
    item.version,
    item.instanceKey ?? 'practice',
  ]
    .map(encodeURIComponent)
    .join('/');
}
export function cloneWork(w: Work): Work {
  return JSON.parse(JSON.stringify(w)) as Work;
}
