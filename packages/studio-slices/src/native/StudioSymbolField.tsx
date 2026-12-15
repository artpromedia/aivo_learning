import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { studioCommunicationSymbols, type StudioCommunicationSymbol } from '@aivo/aac-bridge/studio-symbols';
import type { LessonPresentation } from '../core/servedLesson';
import type { Option } from '../core/types';
import { Action, Field, StudioActionScanContext, ui } from './StudioUI';

export type NativeCommunicationSymbol = StudioCommunicationSymbol & {
  safetyGloss?: string;
  compositionLabels?: readonly string[];
};

function compositionChoices(symbol: NativeCommunicationSymbol): string[] {
  const choices = (symbol.compositionLabels ?? [])
    .map((choice) => choice.trim())
    .filter((choice, idx, all) => choice.length > 0 && all.indexOf(choice) === idx);
  return choices.length > 0 ? choices : [symbol.label];
}

export const StudioPresentationObserver = React.createContext<React.ComponentType<React.PropsWithChildren<{ presentation?: LessonPresentation }>> | null>(null);
export const StudioVocabularyContext = React.createContext<{ symbols: NativeCommunicationSymbol[]; locale: string }>({ symbols: [], locale: 'en' });

export function StudioSymbolField({ label, value, selected = [], options, allowTyping, onChange, maxLength = 4000, testID }: {
  label: string; value: string; selected?: Option[]; options: Option[]; allowTyping: boolean;
  onChange(text: string, symbols: Option[]): void; maxLength?: number; testID?: string;
}) {
  const vocabulary = React.useContext(StudioVocabularyContext);
  const scan = React.useContext(StudioActionScanContext);
  const board = studioCommunicationSymbols(vocabulary.symbols, options, vocabulary.locale) as NativeCommunicationSymbol[];
  const previous = selected[selected.length - 1];
  return <View style={ui.stack} testID="studio-aac-board">
    <Text accessibilityRole="header" style={ui.label}>{label}</Text>
    <Text accessibilityLiveRegion="polite" testID="studio-aac-message" style={ui.body}>{value}</Text>
    <View style={ui.row}>{board.flatMap((symbol) => {
      const safetyGloss = symbol.safetyGloss?.trim() || undefined;
      const choices = compositionChoices(symbol);
      return choices.map((choice, idx) => {
        const next = (value.trimEnd() + ' ' + choice).trimStart();
        const enabled = selected.length < 64 && next.length <= maxLength;
        const add = () => onChange(next, [...selected, { id: symbol.id, label: choice }]);
        const key = choices.length > 1 ? `${symbol.id}:${choice}` : symbol.id;
        const symbolTestID = choices.length > 1 ? `studio-symbol-${symbol.id}-${idx}` : `studio-symbol-${symbol.id}`;
        const tile = <Pressable testID={symbolTestID} accessibilityRole="button"
          accessibilityLabel={choice} disabled={!enabled} accessibilityState={{ disabled: !enabled }}
          onPress={add} style={[ui.action, !enabled && ui.disabled]}>
          {symbol.imageUrl ? <Image accessible={false} source={{ uri: symbol.imageUrl }} style={{ width: 44, height: 44 }} /> :
            symbol.glyph ? <Text accessible={false} style={ui.h2}>{symbol.glyph}</Text> : null}
          <Text style={ui.actionText}>{choice}</Text>
          {safetyGloss && safetyGloss.toLowerCase() !== choice.toLowerCase() ? (
            <Text style={ui.body}>{safetyGloss}</Text>
          ) : null}
        </Pressable>;
        return <React.Fragment key={key}>{scan ? scan(tile, choice, enabled) : tile}</React.Fragment>;
      });
    })}</View>
    <Action testID="studio-aac-remove" disabled={!previous} onPress={() => {
      if (previous && value.endsWith(previous.label)) onChange(value.slice(0, -previous.label.length).trimEnd(), selected.slice(0, -1));
    }}>Remove last symbol</Action>
    {allowTyping && <Field testID={testID} label={label} value={value} onChange={text => onChange(text, [])} />}
  </View>;
}
