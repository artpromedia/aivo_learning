import { useState } from 'react';
import type {
  LessonPresentation,
  ResponseMode,
  ServedLessonHost,
  ServedLessonRequest,
} from './servedLesson';
import type { ScreenProps, Studio, Tool } from './types';

export interface ServedLessonScreenProps
  extends Pick<ScreenProps, 'ports' | 'speak' | 'playAudio' | 'stopAudio'> {
  request: ServedLessonRequest | null;
  host: ServedLessonHost;
  canObserve?: boolean;
  onBack?: () => void;
  backLabel?: string;
  onStepState?: (state: import('./lessonSequence').StepState) => void;
}
export function writingAllowed(modes?: readonly ResponseMode[]) {
  return (
    !modes || modes.some((m) => m === 'type' || m === 'aac' || m === 'dictate')
  );
}
export function manipulatingAllowed(modes?: readonly ResponseMode[]) {
  return (
    !modes ||
    modes.some((m) => m === 'manipulate' || m === 'partner' || m === 'aac')
  );
}
export function inkAllowed(modes?: readonly ResponseMode[]) {
  return !modes || modes.includes('ink') || modes.includes('partner');
}
export function responseFits(studio: Studio, modes: readonly ResponseMode[]) {
  switch (studio.tool) {
    case 'compose':
    case 'observe':
      return writingAllowed(modes) || modes.includes('partner');
    case 'sketch':
      return (
        inkAllowed(modes) ||
        writingAllowed(modes) ||
        (studio.options.length > 0 && manipulatingAllowed(modes))
      );
    case 'board':
      return writingAllowed(modes) || manipulatingAllowed(modes);
    default:
      return manipulatingAllowed(modes);
  }
}
export type FreshMode = 'text' | 'sketch' | 'observe' | 'manipulate';
export function freshModes(presentation?: LessonPresentation): FreshMode[] {
  if (!presentation) return ['text', 'sketch', 'observe'];
  const modes = presentation.inputModes;
  const out: FreshMode[] = [];
  if (writingAllowed(modes)) out.push('text');
  if (modes.includes('ink')) out.push('sketch');
  if (modes.includes('manipulate')) out.push('manipulate');
  if (modes.includes('partner')) out.push('observe');
  return out;
}
export const freshNames: Record<FreshMode, string> = {
  text: 'Symbol board or keyboard',
  sketch: 'Draw',
  observe: 'Perform or direct',
  manipulate: 'Use the pieces',
};
export function freshManipulation(
  studio: Studio,
): Pick<Studio, 'tool' | 'options' | 'label'> {
  if ((['board', 'model', 'order', 'mark'] as Tool[]).includes(studio.tool))
    return {
      tool: studio.tool,
      options: studio.options,
      label: 'Use the pieces for your fresh response.',
    };
  return {
    tool: 'board',
    options: studio.options.length
      ? studio.options
      : [{ id: 'piece', label: 'Marker' }],
    label: 'Place pieces to show your fresh response.',
  };
}
/** Slice complete source blocks. The underlying source and evidence offsets stay unchanged. */
export function useMaterialPages(
  studio: Studio,
  presentation?: LessonPresentation,
) {
  const [index, setIndex] = useState(0);
  const [workOpen, openWork] = useState(false);
  const size = presentation?.chunkSize || Math.max(1, studio.stimulus.length);
  const count = Math.max(1, Math.ceil(studio.stimulus.length / size));
  const page = Math.max(0, Math.min(index, count - 1));
  const focus = presentation?.focusMode === true;
  return {
    page,
    count,
    lines: studio.stimulus.slice(page * size, (page + 1) * size),
    focus,
    materialsVisible: !focus || !workOpen,
    workVisible: !focus || workOpen,
    openWork,
    next: () => setIndex(Math.min(count - 1, page + 1)),
    previous: () => setIndex(Math.max(0, page - 1)),
  };
}
export function responseCue(tool: Tool, modes: readonly ResponseMode[]) {
  if (tool === 'compose' && modes.includes('dictate'))
    return 'You can enter your response with your keyboard’s dictation tool if it is available.';
  if (
    modes.includes('aac') &&
    writingAllowed(modes) &&
    (tool === 'compose' || tool === 'observe')
  )
    return 'You can use your symbol board, or type with your keyboard.';
  if (modes.includes('partner'))
    return 'You can direct a partner to make the moves you choose.';
  return '';
}

export function freshLabel(mode: FreshMode, p?: LessonPresentation) {
  if (!p || mode !== 'text') return freshNames[mode];
  if (p.inputModes.includes('aac'))
    return p.inputModes.includes('type') ? 'Symbol board or keyboard' : 'Symbol board';
  return p.inputModes.includes('type')
    ? 'Type a response'
    : 'Use keyboard dictation';
}
