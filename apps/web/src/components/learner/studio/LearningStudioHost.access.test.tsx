// @vitest-environment jsdom
import * as React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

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

function choiceEnvelope(kind: 'story' | 'game' | 'mark'): LessonEnvelope {
  const item = envelope();
  item.steps[0] = {
    ...item.steps[0]!,
    kind,
    choices: [
      { id: 'first', label: 'First move' },
      { id: 'second', label: 'Second move' },
      { id: 'third', label: 'Third move' },
    ],
  };
  return item;
}

it.each(['story', 'game', 'mark'] as const)('supports keyboard and pointer selection in the %s choice group', async (kind) => {
  const user = userEvent.setup();
  const onSelectChoice = vi.fn();
  const onStepSubmit = vi.fn();
  render(<LearningStudioHost envelope={choiceEnvelope(kind)} onSelectChoice={onSelectChoice} onStepSubmit={onStepSubmit} />);
  const [first, second, third] = screen.getAllByRole('radio') as HTMLButtonElement[];
  const submit = screen.getByTestId('studio-submit-step-button');
  expect([first!.tabIndex, second!.tabIndex, third!.tabIndex]).toEqual([0, -1, -1]);
  expect(screen.queryByRole('radio', { checked: true })).toBeNull();

  first!.focus();
  await user.keyboard(' ');
  expect(screen.getByRole('radio', { checked: true })).toBe(first);
  await user.keyboard('{ArrowLeft}');
  expect(document.activeElement).toBe(third);
  expect(screen.getByRole('radio', { checked: true })).toBe(third);
  await user.keyboard('{ArrowDown}{ArrowRight}');
  expect(document.activeElement).toBe(second);
  expect(screen.getByRole('radio', { checked: true })).toBe(second);
  expect(onSelectChoice.mock.calls).toEqual([
    ['request', 'first'], ['request', 'third'], ['request', 'first'], ['request', 'second'],
  ]);
  expect(onStepSubmit).not.toHaveBeenCalled();

  await user.tab();
  expect(document.activeElement).toBe(submit);
  await user.tab({ shift: true });
  expect(document.activeElement).toBe(second);
  await user.keyboard('{ArrowUp}');
  expect(document.activeElement).toBe(first);
  await user.click(third!);
  expect(screen.getByRole('radio', { checked: true })).toBe(third);
  expect([first!.tabIndex, second!.tabIndex, third!.tabIndex]).toEqual([-1, -1, 0]);
});

it('lets one-switch scanning reach and select a radio outside the group tab stop', async () => {
  vi.useFakeTimers();
  const item = choiceEnvelope('mark');
  item.accommodationsApplied.push({ token: 'single_switch', verified: true, propertyChecked: 'inputModes' });
  const onSelectChoice = vi.fn();
  render(<LearningStudioHost envelope={item} onSelectChoice={onSelectChoice} />);

  const radio = screen.getByRole('radio', { name: 'Second move' });
  expect(radio.tabIndex).toBe(-1);
  await act(async () => {});
  for (let index = 0; index < 100 && !radio.dataset.scanHighlighted; index++) {
    act(() => vi.advanceTimersByTime(1000));
  }
  expect(document.activeElement).toBe(radio);
  expect(radio.dataset.scanHighlighted).toBe('true');
  fireEvent.keyDown(radio, { key: ' ' });
  expect(screen.getByRole('radio', { checked: true })).toBe(radio);
  expect(onSelectChoice.mock.calls).toEqual([['request', 'second']]);
});

it('records a skip using only the one-switch scanner and a preset reason', async () => {
  vi.useFakeTimers();
  const item = envelope();
  item.steps[0]!.metadata = { allowSkip: true };
  item.accommodationsApplied.push({ token: 'single_switch', verified: true, propertyChecked: 'inputModes' });
  const onSkipStep = vi.fn();
  const onStepSubmit = vi.fn();
  render(<LearningStudioHost envelope={item} onSkipStep={onSkipStep} onStepSubmit={onStepSubmit} />);

  async function activateWithSwitch(target: HTMLElement) {
    await act(async () => {});
    for (let i = 0; i < 100 && !target.dataset.scanHighlighted; i++) {
      act(() => vi.advanceTimersByTime(1000));
    }
    expect(target.dataset.scanHighlighted).toBe('true');
    expect(document.activeElement).toBe(target);
    // Hardware switches dispatch Space to the automatically focused button.
    fireEvent.keyDown(target, { key: ' ' });
  }

  const next = screen.getByTestId('studio-next-step-button') as HTMLButtonElement;
  expect(next.disabled).toBe(true);
  await activateWithSwitch(screen.getByTestId('studio-skip-step-button'));
  const confirm = screen.getByTestId('studio-confirm-skip-button') as HTMLButtonElement;
  expect(confirm.disabled).toBe(true);
  const preset = screen.getByTestId('studio-skip-reason-another_way');
  await activateWithSwitch(preset);
  expect(preset.getAttribute('aria-pressed')).toBe('true');
  expect((screen.getByTestId('studio-skip-reason-input') as HTMLInputElement).value).toBe('');
  expect(onSkipStep).not.toHaveBeenCalled();
  await activateWithSwitch(confirm);

  expect(onSkipStep.mock.calls).toEqual([['request', 'another_way']]);
  expect(onStepSubmit).not.toHaveBeenCalled();
  expect(screen.getByTestId('studio-step-skipped-banner')).toBeTruthy();
  expect(next.disabled).toBe(false);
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
