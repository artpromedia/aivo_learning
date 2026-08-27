import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { TodayPlanCard } from '../TodayPlanCard';
import type { TodayPlanItemVM } from '@aivo/adaptive-states/src/view-models';
import messages from '../../../../../messages/adaptive.en.json';

const base: TodayPlanItemVM = {
  id: 'i1', kind: 'review', tutor: { id: 'spark', name: 'Spark', emoji: '🔬', color: '#F59E0B' },
  title: 'Water cycle quick check', meta: 'Spark · Science · 3 min', estMinutes: 3, modes: ['type'],
  required: false, itemState: 'ready', href: '/learner/review/rc1',
  whyThis: { sections: [], evidence: [], choices: [], footer: '', ctaLabelKey: 'startNow' },
};

const wrap = (ui: React.ReactElement) => render(
  <NextIntlClientProvider locale="en" messages={messages}>{ui}</NextIntlClientProvider>
);

describe('TodayPlanCard', () => {
  it('renders kind eyebrow, title, and CTA', () => {
    wrap(<TodayPlanCard item={base} onStart={vi.fn()} onWhyThis={vi.fn()} />);
    expect(screen.getByText('Water cycle quick check')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });
  it('exposes why-this with an accessible name and fires the handler', () => {
    const onWhy = vi.fn();
    wrap(<TodayPlanCard item={base} onStart={vi.fn()} onWhyThis={onWhy} />);
    fireEvent.click(screen.getByRole('button', { name: 'Why this next?' }));
    expect(onWhy).toHaveBeenCalledWith(base);
  });
  it('required items show the Required chip', () => {
    wrap(<TodayPlanCard item={{ ...base, required: true }} onStart={vi.fn()} onWhyThis={vi.fn()} />);
    expect(screen.getByText('Required')).toBeInTheDocument();
  });
  it('unavailable items render honest preparing state, never an error', () => {
    wrap(<TodayPlanCard item={{ ...base, itemState: 'unavailable', href: null }} onStart={vi.fn()} onWhyThis={vi.fn()} />);
    expect(screen.getByText('Preparing')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'See options' })).toBeInTheDocument();
  });
  it('completed items downgrade to ghost Revisit', () => {
    wrap(<TodayPlanCard item={{ ...base, itemState: 'completed' }} onStart={vi.fn()} onWhyThis={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Revisit' })).toBeInTheDocument();
  });
});
