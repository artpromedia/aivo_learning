// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import Pilot from './Pilot';
import { reports } from './pilotData';
import messages from './pilotMessages.json';

afterEach(cleanup);

function press(name: string) {
  const control = screen.getByRole('button', { name });
  fireEvent.click(control);
  expect(control.getAttribute('aria-pressed')).toBe('true');
}

function metrics() {
  return Array.from(document.querySelectorAll('article dd'), (cell) => cell.textContent);
}

describe('Pilot', () => {
  it('preserves the reported averages and four milestone rows separately from simulated areas', () => {
    render(<Pilot />);
    expect(metrics()).toEqual(['45.3', '63.1', '−2.05', '−0.78', '50.6%', '88.9%', '−1.72', '−0.58']);
    const rows = document.querySelectorAll('#pilot-weeks tbody tr');
    expect(Array.from(rows, (row) => Array.from(row.children, (cell) => cell.textContent))).toEqual([
      ['1', '45.3', '−1.72'],
      ['4', '49.2', '−1.48'],
      ['8', '56.6', '−0.98'],
      ['12', '63.1', '−0.58'],
    ]);
    expect(screen.getByText(messages.en.comparison)).toBeTruthy();
    expect(screen.getByText(messages.en.english)).toBeTruthy();
    expect(screen.getByText(messages.en.explain)).toBeTruthy();
    press('Level of support');
    press('Mastery');
    press('Bars');
    press('Radar');
  });

  it('keeps six cases labeled and the accessible area tables in sync with the selection', () => {
    render(<Pilot />);
    press('Featured examples (6)');
    expect(reports).toHaveLength(6);
    for (const [i, report] of reports.entries()) {
      const item = messages.en.examples[i];
      if (!item) throw new Error('Missing case description');
      press(item.name);
      expect(screen.getByRole('heading', { name: item.name })).toBeTruthy();
      expect(screen.getAllByText(messages.en.explain).length).toBeGreaterThan(0);
      expect(screen.queryByText(messages.en.measured)).toBeNull();
      const cells = document.querySelectorAll('details tbody td');
      expect(Array.from(cells, (cell) => Number(cell.textContent))).toEqual(report.areas.flat());
    }
    press('Cohort overview');
    expect(metrics().slice(0, 2)).toEqual(['45.3', '63.1']);
  });

  it('renders measured evidence without a second main heading or simulated figures in Trust', () => {
    render(<Pilot evidenceOnly />);
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(screen.queryByText(messages.en.example)).toBeNull();
    expect(metrics()).toHaveLength(8);
    expect(screen.getByText(messages.en.comparison)).toBeTruthy();
  });

  it('isolates decimal values in right-to-left text and falls back safely for unknown locales', () => {
    const { container, rerender } = render(<Pilot locale="ar-SA" />);
    expect(container.firstElementChild?.getAttribute('dir')).toBe('rtl');
    expect(container.querySelectorAll('dd bdi[dir="ltr"]')).toHaveLength(8);
    rerender(<Pilot locale="unknown" />);
    expect(screen.getByRole('heading', { name: messages.en.inside })).toBeTruthy();
  });
});
