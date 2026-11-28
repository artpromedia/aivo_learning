// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE, type LessonEnvelope } from '@aivo/lesson-studio/client';
import { LearningStudioHost, type LearningStudioStepRenderContext } from './LearningStudioHost';
import { speakThroughStageOwner } from '../stage/webMediaPort';
import { BreakOverlay } from '../lesson-shell/BreakOverlay';

vi.mock('../stage/webMediaPort', () => ({ speakThroughStageOwner: vi.fn(() => true) }));
vi.mock('../media/ContentPackMediaActivity', () => ({ ContentPackMediaActivity: () => null }));
vi.mock('@/hooks/useLearnerReadingPrefs', () => ({ useLearnerAccessibilityProfile: () => null }));
vi.mock('@/lib/api/wire/base', () => ({ apiUrl: (url: string) => url, authHeaders: () => ({}) }));
vi.mock('next-intl', () => ({ useLocale: () => 'en', useTranslations: () => (key: string) => key }));
vi.mock('@/components/primitives/Button', () => ({ Button: ({ children, onClick, disabled }: React.ComponentProps<'button'>) =>
  <button onClick={onClick} disabled={disabled}>{children}</button> }));

afterEach(cleanup);

function envelope(): LessonEnvelope {
  return { contract: 'aivo.lesson-envelope.v1', envelopeId: 'fixture', pipeline: 'lesson_studio', theme: 'standard',
    objective: { skillCode: 'communicate', title: 'My request', targetGrade: '3' }, deliveryLevel: '2', bridgeSkills: [], media: [],
    steps: [{ id: 'request', stage: 'practice', kind: 'compose', prompt: 'Ask for something.', timerPolicy: { timed: true, seconds: 3 } }],
    learnerContextDigest: 'fixture-digest', renderProfile: { ...DEFAULT_LESSON_ENVELOPE_RENDER_PROFILE },
    accommodationsApplied: [{ token: 'aac', verified: true, propertyChecked: 'inputModes' }, { token: 'extended_time', verified: true, propertyChecked: 'timerPolicy' }],
    gateReceipts: { runnerVersion: 'test', evaluatedAt: '2026-11-27', allPassed: true, checks: [{ gateId: 'participation', status: 'passed', note: '' }],
      reviewVerdict: { verdictId: 'v', reviewerModelId: 'reviewer', reviewerModelFamily: 'independent', generatorModelFamily: 'generator', passed: true } } };
}
it('reads the prompt on demand and delivers ordered symbol responses on a verified envelope', () => {
  const change = vi.fn();
  render(<LearningStudioHost envelope={envelope()} onSymbolResponse={change} />);
  fireEvent.click(screen.getByTestId('studio-read-aloud-button'));
  expect(speakThroughStageOwner).toHaveBeenCalledWith('Ask for something.', 'en');
  fireEvent.click(screen.getByRole('button', { name: 'want' }));
  fireEvent.click(screen.getByRole('button', { name: 'more' }));
  expect(change).toHaveBeenLastCalledWith('request', { symbols: [{id: 'want', label: 'want'}, {id:'more', label:'more'}], text:'want more' });
  expect(screen.getByTestId('studio-envelope-host').dataset.participationStatus).toBe('passed');
});
it('passes an untimed step to a custom renderer and refuses a failed envelope before rendering', () => {
  const item = envelope();
  const draw = vi.fn((_context: LearningStudioStepRenderContext) => <p>Activity</p>);
  const view = render(<LearningStudioHost envelope={item} renderStep={draw} />);
  expect(draw.mock.calls[0]?.[0]).toMatchObject({ step: { timerPolicy: { timed: false, disabled: true } } });
  expect(item.steps[0].timerPolicy?.seconds).toBe(3);
  draw.mockClear();
  view.rerender(<LearningStudioHost envelope={{ ...item, gateReceipts: { ...item.gateReceipts, allPassed: false } }} renderStep={draw} />);
  expect(screen.getByTestId('studio-envelope-refused')).toBeTruthy();
  expect(draw).not.toHaveBeenCalled();
});
it('shows current step accessibility without duplicating delegated navigation', () => {
  const item = envelope();
  item.steps.push({
    ...item.steps[0]!, id: 'next', prompt: 'Assessed text must stay silent.',
    metadata: { readAloudScope: 'directions_only', chunks: ['A chunk the read policy should not speak'] },
    readAloud: { enabled: true, text: 'Read these second-step directions.', audioSrc: '/full-script.mp3' },
  });
  const read = vi.fn();
  const draw = (ctx: LearningStudioStepRenderContext) => <p>{ctx.descriptor.prompt}</p>;
  const renderStep = (index: number | null) => <LearningStudioHost envelope={item} delegateNavigation
    delegateStepIndex={index} renderStep={draw} onReadAloud={read} />;
  const view = render(renderStep(null));
  expect(screen.queryByTestId('studio-read-aloud-button')).toBeNull();

  view.rerender(renderStep(0));
  expect(screen.getByTestId('studio-extra-wait-time')).toBeTruthy();
  expect(screen.queryByTestId('studio-step-sequence')).toBeNull();
  expect(screen.queryByTestId('studio-next-step-button')).toBeNull();
  fireEvent.click(screen.getByTestId('studio-read-aloud-button'));
  expect(read).toHaveBeenLastCalledWith('Ask for something.', undefined);

  view.rerender(renderStep(1));
  expect(screen.getByTestId('studio-step-next')).toBeTruthy();
  fireEvent.click(screen.getByTestId('studio-read-aloud-button'));
  expect(read).toHaveBeenLastCalledWith('Read these second-step directions.', undefined);
  expect(screen.queryByTestId('studio-read-choices-button')).toBeNull();

  view.rerender(renderStep(null));
  expect(screen.queryByTestId('studio-step-accessibility')).toBeNull();
});
it('limits custom renderers to the permitted directions and hides a prohibited read action', () => {
  const item = envelope();
  const read = vi.fn();
  const draw = vi.fn((ctx: LearningStudioStepRenderContext) =>
    <button onClick={() => ctx.onReadAloud?.('Answer text')}>Listen</button>);
  item.steps[0] = { ...item.steps[0]!, readAloud: 'Directions only.', metadata: { readAloudScope: 'directions_only' } };
  const view = render(<LearningStudioHost envelope={item} renderStep={draw} onReadAloud={read} />);
  fireEvent.click(screen.getByRole('button', { name: 'Listen' }));
  expect(read).toHaveBeenCalledWith('Directions only.', undefined);
  const missingScript = { ...item, steps: [{ ...item.steps[0], readAloud: undefined }] };
  view.rerender(<LearningStudioHost envelope={missingScript} renderStep={draw} onReadAloud={read} />);
  expect(screen.queryByTestId('studio-read-aloud-button')).toBeNull();
  expect(draw.mock.lastCall?.[0].onReadAloud).toBeUndefined();
  const muted = { ...item, steps: [{ ...item.steps[0], readAloud: false }] };
  view.rerender(<LearningStudioHost envelope={muted} renderStep={draw} onReadAloud={read} />);
  expect(draw.mock.lastCall?.[0].onReadAloud).toBeUndefined();
  view.rerender(<LearningStudioHost envelope={muted} onReadAloud={read} />);
  expect(screen.queryByTestId('studio-read-aloud-button')).toBeNull();
});
it('contains keyboard focus, resumes on Escape, and restores the invoking control', () => {
  function TestBreak() {
    const [open, show] = React.useState(false);
    return <><button onClick={() => show(true)}>Take a break</button>{open && <BreakOverlay onResume={() => show(false)} onEndSave={() => {}} />}</>;
  }
  render(<TestBreak />);
  // jsdom has no layout; the trap checks client rects to avoid hidden controls.
  const rects = vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([new DOMRect(0, 0, 80, 44)] as unknown as DOMRectList);
  const trigger = screen.getByRole('button', { name: 'Take a break' });
  trigger.focus(); fireEvent.click(trigger);
  const dialog = screen.getByRole('dialog');
  const buttons = Array.from(dialog.querySelectorAll('button'));
  buttons.at(-1)!.focus();
  fireEvent.keyDown(buttons.at(-1)!, { key: 'Tab' });
  expect(document.activeElement).toBe(buttons[0]);
  fireEvent.keyDown(buttons[0], { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(buttons.at(-1));
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(document.activeElement).toBe(trigger);
  rects.mockRestore();
});
