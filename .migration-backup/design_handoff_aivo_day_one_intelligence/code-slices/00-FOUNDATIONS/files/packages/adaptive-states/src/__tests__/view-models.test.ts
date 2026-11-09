import { describe, expect, it } from 'vitest';
import { planProgress, outcomeForChoice } from '../view-models';
import { dataStateTone, skillStateTone, chipToneClasses, dataStateLabelKey } from '../index';

const item = (itemState: 'ready' | 'completed' | 'unavailable') => ({
  id: 'x', kind: 'review' as const, tutor: { id: 't', name: 'Spark', emoji: '🔬', color: '#F59E0B' },
  title: 't', meta: 'm', estMinutes: 3, modes: ['type' as const], required: false,
  itemState, whyThis: null, href: null,
});

describe('planProgress', () => {
  it('counts completed over total', () => {
    expect(planProgress([item('completed'), item('ready'), item('unavailable')])).toEqual({ done: 1, total: 3 });
  });
  it('handles empty plans without dividing by zero', () => {
    expect(planProgress([])).toEqual({ done: 0, total: 0 });
  });
});

describe('outcomeForChoice', () => {
  it('maps correct → remembered', () => expect(outcomeForChoice(true, false)).toBe('remembered'));
  it('maps partial → almost', () => expect(outcomeForChoice(false, true)).toBe('almost'));
  it('maps miss → restored (support), never fail', () => expect(outcomeForChoice(false, false)).toBe('restored'));
});

describe('state tones', () => {
  it('unknown-ish states never render as blocked red', () => {
    for (const s of ['not-enough-evidence', 'not-run', 'unsupported'] as const) {
      expect(dataStateTone(s)).toBe('unknown');
    }
  });
  it('fragile is checking, not blocked', () => expect(skillStateTone('fragile')).toBe('checking'));
  it('every tone has classes', () => {
    expect(chipToneClasses[dataStateTone('live')]).toContain('emerald');
  });
  it('label keys are catalog keys, not English', () => {
    expect(dataStateLabelKey('not-enough-evidence')).toBe('states.data.not-enough-evidence');
  });
});
