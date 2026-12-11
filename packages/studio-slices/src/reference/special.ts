import * as React from 'react';
import type { Grade, ScreenProps, SurfaceProps, Work, WorkspaceStudio } from '../core/types';

import type { Instrument } from '../core/instrument';
export type { Instrument } from '../core/instrument';

const evidenceGrades: Record<string, string[]> = {
  reading: '3 4 6 7 8 9 10 11 12'.split(' '),
  writing: '3 4 5 7 8 9 10 11 12'.split(' '),
  'social-studies': '5 6 8 9 11'.split(' '),
  science: '4 6 7 8 12'.split(' '),
};
export interface InstrumentProps
  extends SurfaceProps,
    Pick<ScreenProps, 'playAudio' | 'stopAudio'> {}

/** The descriptor may come from a generated lesson. Sample defaults are scoped to their version. */
export function instrumentFor(
  studio: WorkspaceStudio & { grade?: Grade },
): Instrument | undefined {
  if (studio.instrument) return studio.instrument;
  if (studio.served || studio.version !== 'atlas-1') return;
  if (
    studio.tool === 'compose' &&
    studio.grade !== undefined &&
    evidenceGrades[studio.slug]?.includes(studio.grade)
  ) {
    const excluded =
      studio.id === 'science-7'
        ? 3
        : studio.id === 'social-studies-11'
          ? 2
          : -1;
    return {
      kind: 'evidence',
      sources: studio.stimulus.map((_, i) => i).filter((i) => i !== excluded),
    };
  }
  switch (studio.id) {
    case 'math-4':
      return { kind: 'protractor', outerDegrees: 118 };
    case 'science-3':
      return {
        kind: 'rainfall',
        columns: ['Winter', 'Spring', 'Summer', 'Fall'].map((season, i) => ({
          id: studio.options[i].id,
          season,
        })),
      };
    case 'music-5':
      return {
        kind: 'melody',
        mode: 'names',
        prefix: 'C D E C G A G F'.split(' '),
        parts: [{ field: 'p1', label: 'my revised phrase' }],
      };
    case 'music-11':
      return {
        kind: 'melody',
        mode: 'degrees',
        prefix: [],
        parts: [
          { field: 'p1', label: 'my sequence' },
          { field: 'p2', label: 'my inversion' },
        ],
      };
  }
}
export type AngleScale = 'outer' | 'inner';
export function probePosition(value: number, scale: AngleScale) {
  return scale === 'outer' ? value : 180 - value;
}
export function probeSummary(value: number, scale: AngleScale, target: number) {
  const pos = probePosition(value, scale);
  const relation =
    pos === target
      ? 'meets'
      : pos < target
        ? 'is to the left of'
        : 'is to the right of';
  return (
    value +
    '° on the ' +
    scale +
    ' scale. The probe ' +
    relation +
    ' the second ray.'
  );
}
export function point(degrees: number, radius: number) {
  const radians = (degrees * Math.PI) / 180;
  return {
    x: 160 - radius * Math.cos(radians),
    y: 141 - radius * Math.sin(radians),
  };
}
export const ticks = Array.from({ length: 181 }, (_, d) => ({
  d,
  start: point(d, 130),
  end: point(d, d % 10 === 0 ? 118 : d % 5 === 0 ? 123 : 127),
  outer: point(d, 110),
  inner: point(d, 91),
}));
export function rainfallView(
  spec: Extract<Instrument, { kind: 'rainfall' }>,
  work: Work,
) {
  const bars = spec.columns.map(({ id, season }) => ({
    season,
    value: Math.max(0, work.quantities[id] || 0),
  }));
  const high = Math.max(0, ...bars.map((b) => b.value)),
    step = high <= 25 ? 5 : high <= 50 ? 10 : Math.max(20, Math.ceil(high / 5));
  return {
    bars,
    maximum: step * 5,
    summary:
      bars.map((b) => b.season + ' ' + b.value + ' inches').join(', ') + '.',
  };
}
const names = 'CDEFGAB';
const tones = [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 493.88];
export function parsePhrase(
  input: string,
  mode: 'degrees' | 'names',
): number[] | null {
  const text = input.trim().toUpperCase().replace(/−/g, '-');
  const tokens =
    mode === 'names' || /^\d+(?:-\d+){3}$/.test(text)
      ? text.split(/[\s,;|–—-]+/u)
      : text.split(/[\s,;|–—]+/u);
  if (tokens.length !== 4) return null;
  if (mode === 'names')
    return tokens.every((t) => t.length === 1 && names.includes(t))
      ? tokens.map((t) => tones[names.indexOf(t)])
      : null;
  if (
    !tokens.every(
      (t) => /^[+-]?\d+$/.test(t) && Number(t) >= -7 && Number(t) <= 15,
    )
  )
    return null;
  return tokens.map((t) => {
    const index = Number(t) - 1;
    return tones[((index % 7) + 7) % 7] * 2 ** Math.floor(index / 7);
  });
}
export function renderLearnerPhrase(
  spec: Extract<Instrument, { kind: 'melody' }>,
  work: Work,
  field: string,
) {
  const notes = parsePhrase(work.fields[field] || '', spec.mode);
  if (!notes) return null;
  const prefix = spec.prefix.map((name) => tones[names.indexOf(name)]);
  if (prefix.some((n) => !n) || prefix.length > 16) return null;
  return makeWav([...prefix, ...notes]);
}
function asBase64(bytes: Uint8Array) {
  const alphabet =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let encoded = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const block =
      (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    encoded +=
      alphabet[block >> 18] +
      alphabet[(block >> 12) & 63] +
      (i + 1 < bytes.length ? alphabet[(block >> 6) & 63] : '=') +
      (i + 2 < bytes.length ? alphabet[block & 63] : '=');
  }
  return encoded;
}
// Local, explicit playback. No audio recording and no network request.
function makeWav(notes: number[]) {
  const rate = 11025,
    beat = Math.round(rate * 0.45),
    duration = Math.round(beat * 0.82),
    samples = beat * notes.length;
  const out = new Uint8Array(44 + samples * 2),
    data = new DataView(out.buffer);
  function text(start: number, s: string) {
    for (let i = 0; i < s.length; i++) out[start + i] = s.charCodeAt(i);
  }
  text(0, 'RIFF');
  data.setUint32(4, out.length - 8, true);
  text(8, 'WAVE');
  text(12, 'fmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 2, true);
  data.setUint16(32, 2, true);
  data.setUint16(34, 16, true);
  text(36, 'data');
  data.setUint32(40, samples * 2, true);
  notes.forEach((hz, index) => {
    for (let n = 0; n < duration; n++) {
      const envelope = Math.min(1, n / 120, (duration - n) / 260);
      const signal = 4400 * envelope * Math.sin((2 * Math.PI * hz * n) / rate);
      data.setInt16(44 + 2 * (index * beat + n), Math.round(signal), true);
    }
  });
  return 'data:audio/wav;base64,' + asBase64(out);
}
export function useLearnerMelody(
  spec: Extract<Instrument, { kind: 'melody' }>,
  work: Work,
  play?: ScreenProps['playAudio'],
  stop?: ScreenProps['stopAudio'],
) {
  const [message, setMessage] = React.useState(''),
    ticket = React.useRef(0);
  const stopRef = React.useRef(stop);
  React.useEffect(() => {
    stopRef.current = stop;
  }, [stop]);
  const halt = React.useCallback(() => {
    ticket.current++;
    stopRef.current?.();
  }, []);
  React.useEffect(() => () => halt(), [halt]);
  async function audition(part: { field: string; label: string }) {
    halt();
    const request = ticket.current,
      uri = renderLearnerPhrase(spec, work, part.field);
    if (!uri) {
      setMessage(
        spec.mode === 'names'
          ? 'Enter four note names from C through B in the revision field.'
          : 'Enter four scale degrees from −7 to 15 in the matching field. Separate signed degrees with spaces or commas.',
      );
      return;
    }
    try {
      if (!play) throw new Error('Audio unavailable');
      setMessage('Playing ' + part.label.replace(/^my /, 'your ') + '.');
      await play(uri);
    } catch {
      if (request === ticket.current)
        setMessage(
          'Audio is unavailable. Read your notes as a score or ask a partner to play them.',
        );
    }
  }
  return {
    audition,
    message,
    halt,
    stop() {
      halt();
      setMessage('Playback stopped.');
    },
  };
}

export interface SourceLine {
  sourceIndex: number;
  start: number;
  end: number;
  text: string;
}
export interface SourceMark {
  sourceIndex: number;
  start: number;
  end: number;
  quote: string;
  note: string;
}
export function sourceLines(studio: WorkspaceStudio, sourceIndices: number[]) {
  const lines: SourceLine[] = [];
  for (const sourceIndex of sourceIndices) {
    const src = studio.stimulus[sourceIndex];
    if (!src) continue;
    const stops = /[.!?]+(?:[”’"'\u0029\u005d]+)?(?=\s+|$)/gu;
    let last = 0;
    function append(end: number) {
      const chunk = src.slice(last, end);
      const trimmed = chunk.trim();
      if (trimmed) {
        const start = last + chunk.indexOf(trimmed);
        lines.push({
          sourceIndex,
          start,
          end: start + trimmed.length,
          text: trimmed,
        });
      }
      last = end;
    }
    for (const match of src.matchAll(stops))
      append(match.index + match[0].length);
    append(src.length);
  }
  return lines;
}
export function useSourceEvidence(
  studio: WorkspaceStudio,
  spec: Extract<Instrument, { kind: 'evidence' }>,
  work: Work,
  onChange: InstrumentProps['onChange'],
) {
  const lines = sourceLines(studio, spec.sources);
  const marks: SourceMark[] = work.sourceMarks || [];
  const [index, select] = React.useState(-1),
    [phrase, edit] = React.useState(''),
    [at, setAt] = React.useState(-1),
    [status, setStatus] = React.useState('');
  const line = lines[index];
  function store(next: SourceMark[]) {
    onChange({ ...work, sourceMarks: next });
  }
  function add() {
    if (!line) return;
    const quote = phrase.trim() || line.text;
    const offset =
      at >= 0 && line.text.slice(at, at + quote.length) === quote
        ? at
        : line.text.indexOf(quote);
    if (offset < 0) {
      setStatus(
        'Those words do not match this line. Keep its original spelling, or leave the phrase blank.',
      );
      return;
    }
    const start = line.start + offset,
      end = start + quote.length;
    if (
      marks.some(
        (m) =>
          m.sourceIndex === line.sourceIndex &&
          m.start === start &&
          m.end === end,
      )
    ) {
      setStatus('You already marked that passage.');
      return;
    }
    store([
      ...marks,
      { sourceIndex: line.sourceIndex, start, end, quote, note: '' },
    ]);
    setStatus('Passage added to your evidence.');
  }
  const occurrences: number[] = [];
  if (line && phrase.trim())
    for (
      let pos = line.text.indexOf(phrase.trim());
      pos >= 0;
      pos = line.text.indexOf(phrase.trim(), pos + 1)
    )
      occurrences.push(pos);
  return {
    lines,
    line,
    index,
    phrase,
    status,
    marks,
    occurrences,
    at,
    add,
    selectLine(i: number) {
      select(i);
      edit('');
      setAt(-1);
      setStatus('');
    },
    setPhrase(s: string, offset = -1) {
      edit(s);
      setAt(offset);
      setStatus('');
    },
    note(i: number, text: string) {
      store(marks.map((m, j) => (i === j ? { ...m, note: text } : m)));
    },
    remove(i: number) {
      store(marks.filter((_, j) => i !== j));
      setStatus('Passage removed.');
    },
    lineNumber(m: SourceMark) {
      return (
        lines.findIndex(
          (l) =>
            l.sourceIndex === m.sourceIndex &&
            l.start <= m.start &&
            l.end >= m.end,
        ) + 1
      );
    },
  };
}
