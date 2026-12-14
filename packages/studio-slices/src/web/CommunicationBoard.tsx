'use client';
import * as React from 'react';
import './StudioAccess.css';
import { studioCommunicationSymbols, type StudioCommunicationSymbol } from '@aivo/aac-bridge/studio-symbols';
import type { Work } from '../core/types';

export type CommunicationBoardSymbol = StudioCommunicationSymbol & {
  /** Separate gloss shown alongside unsigned safety words (never composed into spoken output). */
  safetyGloss?: string;
  /** Optional variant forms a learner can compose directly (e.g. ["pequeño", "pequeña"]). */
  compositionLabels?: readonly string[];
};

export type StudioChoiceProps = React.ComponentPropsWithoutRef<'input'> & {
  /** Visible choice label rendered inside the wrapping `<label className="aivo-choice">`. */
  children?: React.ReactNode;
};

type Access = {
  saved: CommunicationBoardSymbol[];
  locale: string;
  aac: boolean;
  /** Optional host controls register the existing tiles and sequence controls with a switch scanner. */
  Button?: React.ComponentType<React.ComponentPropsWithRef<'button'>>;
  Choice?: React.ComponentType<StudioChoiceProps>;
};
export const StudioCommunicationContext = React.createContext<Access>({ saved: [], locale: 'en', aac: false });

function compositionChoices(symbol: CommunicationBoardSymbol): string[] {
  const choices = (symbol.compositionLabels ?? [])
    .map((choice) => choice.trim())
    .filter((choice, idx, all) => choice.length > 0 && all.indexOf(choice) === idx);
  return choices.length > 0 ? choices : [symbol.label];
}

export function CommunicationBoard({ fringe, sequence, onChange }: {
  fringe: readonly CommunicationBoardSymbol[];
  sequence: readonly { id: string; label: string }[];
  onChange: (sequence: { id: string; label: string }[]) => void;
}) {
  const { saved, locale, Button = 'button' } = React.useContext(StudioCommunicationContext);
  const symbols = React.useMemo(
    () => studioCommunicationSymbols(saved, fringe, locale) as CommunicationBoardSymbol[],
    [saved, fringe, locale],
  );
  return <div role="group" aria-label="Communication symbols" lang={locale} data-aac-board-locale={locale} className="aivo-communication-board">
    <output aria-label="Symbol sequence" aria-live="polite">{sequence.map(item => item.label).join(' ')}</output>
    <div className="aivo-communication-tiles">
      {symbols.map((symbol) => {
        const { id, label, imageUrl, glyph } = symbol;
        const safetyGloss = symbol.safetyGloss?.trim() || undefined;
        const choices = compositionChoices(symbol);
        const renderTile = (choice: string, isVariant: boolean) => (
          <Button
            key={isVariant ? `${id}:${choice}` : id}
            type="button"
            data-aac-symbol-id={id}
            data-aac-spoken-label={choice}
            data-aac-composition-choice={isVariant ? choice : undefined}
            aria-label={choice}
            disabled={sequence.length >= 64 || choice.length > 128}
            onClick={() => onChange([...sequence, { id, label: choice }])}
          >
            {imageUrl ? <img src={imageUrl} alt="" width={36} height={36} /> : glyph ? <span className="aivo-aac-glyph" aria-hidden="true">{glyph}</span> : null}
            <span className="aivo-aac-symbol-label">{choice}</span>
            {safetyGloss && safetyGloss.toLowerCase() !== choice.toLowerCase() ? (
              <span className="aivo-aac-safety-gloss" data-aac-safety-gloss={safetyGloss}>
                {safetyGloss}
              </span>
            ) : null}
          </Button>
        );
        if (choices.length > 1) {
          return (
            <span
              key={id}
              role="group"
              aria-label={label}
              className="aivo-aac-composition-group"
              data-aac-composition-group={id}
            >
              {choices.map((choice) => renderTile(choice, true))}
            </span>
          );
        }
        return renderTile(choices[0]!, false);
      })}
    </div>
    <Button type="button" disabled={!sequence.length} onClick={() => onChange(sequence.slice(0, -1))}>Undo last symbol</Button>
    <Button type="button" disabled={!sequence.length} onClick={() => onChange([])}>Clear symbols</Button>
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
