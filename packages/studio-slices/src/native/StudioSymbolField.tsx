import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { studioCommunicationSymbols, type StudioCommunicationSymbol } from '@aivo/aac-bridge/studio-symbols';
import type { LessonPresentation } from '../core/servedLesson';
import type { Option } from '../core/types';
import { Action, Field, StudioActionScanContext, ui } from './StudioUI';

export const StudioPresentationObserver = React.createContext<React.ComponentType<React.PropsWithChildren<{ presentation?: LessonPresentation }>> | null>(null);
export const StudioVocabularyContext = React.createContext<{ symbols: StudioCommunicationSymbol[]; locale: string }>({ symbols: [], locale: 'en' });

export function StudioSymbolField({ label, value, selected = [], options, allowTyping, onChange, maxLength = 4000 }: {
  label: string; value: string; selected?: Option[]; options: Option[]; allowTyping: boolean;
  onChange(text: string, symbols: Option[]): void; maxLength?: number;
}) {
  const vocabulary = React.useContext(StudioVocabularyContext);
  const scan = React.useContext(StudioActionScanContext);
  const board = studioCommunicationSymbols(vocabulary.symbols, options, vocabulary.locale);
  const previous = selected[selected.length - 1];
  return <View style={ui.stack} testID="studio-aac-board">
    <Text accessibilityRole="header" style={ui.label}>{label}</Text>
    <Text accessibilityLiveRegion="polite" testID="studio-aac-message" style={ui.body}>{value}</Text>
    <View style={ui.row}>{board.map(symbol => {
      const next = (value.trimEnd() + ' ' + symbol.label).trimStart();
      const enabled = selected.length < 64 && next.length <= maxLength;
      const add = () => onChange(next, [...selected, { id: symbol.id, label: symbol.label }]);
      const tile = <Pressable testID={'studio-symbol-' + symbol.id} accessibilityRole="button"
        accessibilityLabel={symbol.label} disabled={!enabled} accessibilityState={{ disabled: !enabled }}
        onPress={add} style={[ui.action, !enabled && ui.disabled]}>
        {symbol.imageUrl ? <Image accessible={false} source={{ uri: symbol.imageUrl }} style={{ width: 44, height: 44 }} /> :
          symbol.glyph ? <Text accessible={false} style={ui.h2}>{symbol.glyph}</Text> : null}
        <Text style={ui.actionText}>{symbol.label}</Text>
      </Pressable>;
      return <React.Fragment key={symbol.id}>{scan ? scan(tile, symbol.label, enabled) : tile}</React.Fragment>;
    })}</View>
    <Action disabled={!previous} onPress={() => {
      if (previous && value.endsWith(previous.label)) onChange(value.slice(0, -previous.label.length).trimEnd(), selected.slice(0, -1));
    }}>Remove last symbol</Action>
    {allowTyping && <Field label={label} value={value} onChange={text => onChange(text, [])} />}
  </View>;
}
