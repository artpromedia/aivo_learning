// @vitest-environment jsdom
import * as React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { Studio, Tool } from '../core/types';
import { emptyWork } from '../core/work';
import { StudioAccessRegion } from './StudioAccessRegion';
import { StudioCommunicationContext } from './CommunicationBoard';
import { StudioWorkSurface } from './StudioWorkSurface';

afterEach(() => { cleanup(); vi.useRealTimers(); });

function Surface({ tool }: { tool: Tool }) {
  const [work, change] = React.useState(emptyWork);
  const studio: Studio = { id: 'task', grade: '2', version: '1', subject: 'math', slug: 'test', skill: 'show', title: 'Show it',
    goal: 'Construct a response', stimulus: ['Use your pieces'], label: 'Build it', options: [{ id: 'p', label: 'Piece' }],
    tool, hint: '', transfer: '', feedback: '', access: '' };
  return <StudioCommunicationContext.Provider value={{ locale: 'en', aac: true, saved: [{ id: 'custom', label: 'My turn' }] }}>
    <StudioAccessRegion scan="switch_2"><StudioWorkSurface studio={studio} work={work} onChange={change}
      inputModes={['aac', 'manipulate']} /><output data-testid="stored">{JSON.stringify(work)}</output></StudioAccessRegion>
  </StudioCommunicationContext.Provider>;
}
const select = () => fireEvent.keyDown(document.activeElement ?? window, { key: 'Enter' });
function scanTo(control: HTMLElement) {
  for (let i = 0; control.dataset.scanHighlighted !== 'true' && i < 100; i++)
    fireEvent.keyDown(window, { key: 'ArrowRight' });
  expect(control.dataset.scanHighlighted).toBe('true');
}
it('composes saved, core, and activity symbols through the actual response field', () => {
  render(<Surface tool="compose" />);
  const board = within(screen.getByRole('group', { name: 'Communication symbols' }));
  for (const label of ['My turn', 'want', 'Piece']) { scanTo(board.getByRole('button', { name: label })); select(); }
  const work = JSON.parse(screen.getByTestId('stored').textContent!);
  expect(work.fields.p).toBe('My turn want Piece');
  expect(work.aacSymbols.p.map((symbol: { id: string }) => symbol.id)).toEqual(['custom', 'want', 'p']);
  scanTo(board.getByRole('button', { name: 'Undo last symbol' })); select();
  expect(screen.getByRole('textbox')).toHaveProperty('value', 'My turn want');
});
it.each(['order', 'board'] as const)('operates the %s tool with a switch', tool => {
  render(<Surface tool={tool} />);
  const control = tool === 'board' ? screen.getByRole('button', { name: 'A1, empty square' })
    : screen.getByRole('button', { name: 'Piece' });
  scanTo(control); select();
  const stored = JSON.parse(screen.getByTestId('stored').textContent!);
  if (tool === 'board') expect(stored.cells.A1).toBe('p');
  else expect(stored.ordered).toEqual(['p']);
});
it('automatic one-switch scanning stays inside the open dialog and skips disabled controls', async () => {
  vi.useFakeTimers();
  const changed = vi.fn();
  const view = (open: boolean) => <StudioAccessRegion scan="switch_1" delay={500}>
    <button>Outside</button>{open && <div role="dialog" aria-modal="true" aria-label="Help">
      <button disabled>Unavailable</button><button>Keep going</button><button onClick={changed}>Use help</button>
    </div>}</StudioAccessRegion>;
  const result = render(view(false));
  expect(screen.getByRole('button', { name: 'Outside' }).dataset.scanHighlighted).toBe('true');
  result.rerender(view(true));
  await act(async () => {});
  expect(screen.getByRole('button', { name: 'Keep going' }).dataset.scanHighlighted).toBe('true');
  act(() => vi.advanceTimersByTime(500));
  fireEvent.keyDown(window, { key: ' ' });
  expect(changed).toHaveBeenCalledTimes(1);
});

it('keeps keyboard focus on the chosen control until scanning is resumed', () => {
  vi.useFakeTimers();
  const submit = vi.fn();
  render(<StudioAccessRegion scan="switch_1" delay={300}>
    <button>First</button><button onClick={submit}>Help</button>
  </StudioAccessRegion>);
  fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
  const help = screen.getByRole('button', { name: 'Help' });
  help.focus();
  act(() => vi.advanceTimersByTime(1200));
  expect(document.activeElement).toBe(help);
  expect(fireEvent.keyDown(help, { key: 'Enter' })).toBe(true);
  fireEvent.click(help);
  expect(submit).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(help, { key: 'ArrowRight' });
  expect(screen.getByText('First').dataset.scanHighlighted).toBe('true');
});
