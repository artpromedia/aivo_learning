'use client';
import * as React from 'react';
import './StudioAccess.css';
import { studioCommunicationSymbols, type StudioCommunicationSymbol } from '@aivo/aac-bridge/studio-symbols';
import type { Work } from '../core/types';

type Access = { saved: StudioCommunicationSymbol[]; locale: string; aac: boolean };
export const StudioCommunicationContext = React.createContext<Access>({ saved: [], locale: 'en', aac: false });

export function CommunicationBoard({ fringe, sequence, onChange }: {
  fringe: readonly StudioCommunicationSymbol[];
  sequence: readonly { id: string; label: string }[];
  onChange: (sequence: { id: string; label: string }[]) => void;
}) {
  const { saved, locale } = React.useContext(StudioCommunicationContext);
  const symbols = React.useMemo(() => studioCommunicationSymbols(saved, fringe, locale), [saved, fringe, locale]);
  return <div role="group" aria-label="Communication symbols" className="aivo-communication-board">
    <output aria-label="Symbol sequence" aria-live="polite">{sequence.map(item => item.label).join(' ')}</output>
    <div className="aivo-communication-tiles">
      {symbols.map(({ id, label, imageUrl, glyph }) => <button key={id} type="button" data-aac-symbol-id={id} disabled={sequence.length >= 64 || label.length > 128}
        onClick={() => onChange([...sequence, { id, label }])}>
        {imageUrl ? <img src={imageUrl} alt="" width={36} height={36} /> : glyph ? <span aria-hidden="true">{glyph}</span> : null}
        {label}
      </button>)}
    </div>
    <button type="button" disabled={!sequence.length} onClick={() => onChange(sequence.slice(0, -1))}>Undo last symbol</button>
    <button type="button" disabled={!sequence.length} onClick={() => onChange([])}>Clear symbols</button>
  </div>;
}

/** Keep text entered via other input methods when the learner starts adding symbols. */
export function symbolWork(work: Work, field: string, sequence: { id: string; label: string }[]) {
  const oldText = (work.aacSymbols?.[field] ?? []).map(item => item.label).join(' ');
  const text = work.fields[field] ?? '';
  const prefix = oldText && text.endsWith(oldText) ? text.slice(0, -oldText.length).trimEnd() : text;
  return { ...work, aacSymbols: { ...work.aacSymbols, [field]: sequence },
    fields: { ...work.fields, [field]: [prefix, ...sequence.map(item => item.label)].filter(Boolean).join(' ') } };
}
