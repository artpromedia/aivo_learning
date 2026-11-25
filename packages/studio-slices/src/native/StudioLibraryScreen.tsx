import { ScreenBrand } from './AivoBrand';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { grades, type Grade, type Studio } from '../core/types';
import { studioAppearance, gradeLabel } from '../core/appearance';
import { Action, ink, muted, rule, ui } from './StudioUI';
import { StudioHero } from './StudioHero';

export interface NativeLibraryProps {
  catalog: Studio[];
  grade: Grade;
  onGradeChange: (g: Grade) => void;
  onOpen: (s: Studio) => void;
  onOpenToday?: (grade: Grade) => void;
  onOpenPersonalized?: () => void;
  onOpenFieldNotes?: () => void;
  onOpenHomework?: () => void;
}
export function StudioGlyph({ slug }: { slug: string }) {
  const theme = studioAppearance(slug);
  return (
    <View
      style={[s.glyph, { backgroundColor: theme.tint }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={23} height={23} viewBox="0 0 24 24">
        <Path
          d={theme.path}
          fill="none"
          stroke={theme.accent}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
export function StudioLibraryScreen({
  catalog,
  grade,
  onGradeChange,
  onOpen,
  onOpenToday,
  onOpenPersonalized,
  onOpenFieldNotes,
  onOpenHomework,
}: NativeLibraryProps) {
  const [query, setQuery] = useState('');
  const { width, fontScale } = useWindowDimensions();
  const cols =
    width > 880 && fontScale < 1.6 ? 3 : width > 575 && fontScale < 1.6 ? 2 : 1;
  const inner = Math.min(1192, width) - 36;
  const cardWidth = Math.max(1, (inner - 12 * (cols - 1)) / cols - 0.5);
  const forGrade = useMemo(
    () => catalog.filter((x) => x.grade === grade),
    [grade, catalog],
  );
  const needle = query.trim().toLocaleLowerCase();
  const shown = forGrade.filter((x) =>
    [x.subject, x.title, x.course || ''].some((x) =>
      x.toLocaleLowerCase().includes(needle),
    ),
  );
  const hero = '/aivo-studios/studio-table.webp';
  return (
    <ScrollView
      style={ui.page}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="automatic"
    >
      <View style={ui.wrap}>
        <View style={ui.spread}>
          <ScreenBrand />
          <View style={ui.row}>
            {onOpenPersonalized && (
              <Action onPress={onOpenPersonalized}>Personalized lessons</Action>
            )}
            {onOpenToday && (
              <Action
                label={'Today for ' + gradeLabel(grade)}
                onPress={() => onOpenToday(grade)}
              >
                Today
              </Action>
            )}
            {onOpenFieldNotes && (
              <Action onPress={onOpenFieldNotes}>Field Notes</Action>
            )}
            {onOpenHomework && (
              <Action onPress={onOpenHomework}>Homework</Action>
            )}
          </View>
        </View>
        <StudioHero
          title="Learning studios"
          subtitle="Choose a grade and a subject to begin."
          heroSrc={hero}
        />
        <View style={ui.stack}>
          <Text accessibilityRole="header" style={ui.label}>
            Grade
          </Text>
          <View style={ui.row}>
            {grades.map((g) => (
              <Action
                key={g}
                selected={grade === g}
                label={gradeLabel(g)}
                onPress={() => {
                  if (grade !== g) {
                    setQuery('');
                    onGradeChange(g);
                  }
                }}
              >
                {g}
              </Action>
            ))}
          </View>
        </View>
        <View style={ui.spread}>
          <Text accessibilityRole="header" style={ui.h2}>
            {gradeLabel(grade)} studios
          </Text>
          <TextInput
            accessibilityLabel="Find a studio in this grade"
            placeholder="Find a studio"
            placeholderTextColor={muted}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            returnKeyType="search"
            style={s.search}
          />
        </View>
        <View style={s.grid}>
          {shown.map((studio) => (
            <Pressable
              key={JSON.stringify([
                studio.id,
                studio.version,
                studio.instanceKey,
              ])}
              accessibilityRole="button"
              accessibilityLabel={studio.subject + ', ' + studio.title}
              testID={'studio-' + studio.id}
              onPress={() => onOpen(studio)}
              style={({ pressed }) => [
                s.card,
                { width: cardWidth },
                pressed && s.pressed,
              ]}
            >
              <StudioGlyph slug={studio.slug} />
              <View style={s.cardWords}>
                <Text style={s.subject}>{studio.subject}</Text>
                <Text style={s.cardTitle}>{studio.title}</Text>
              </View>
              <Text accessible={false} style={s.chevron}>
                ›
              </Text>
            </Pressable>
          ))}
        </View>
        {!shown.length && (
          <View style={ui.card}>
            <Text style={ui.body}>
              {forGrade.length
                ? 'No studios match your search.'
                : 'No studios are available for this grade.'}
            </Text>
            {!!query && (
              <Action onPress={() => setQuery('')}>Clear search</Action>
            )}
          </View>
        )}
        <Text accessibilityLiveRegion="polite" style={ui.small}>
          {shown.length} of {forGrade.length} studios
        </Text>
      </View>
    </ScrollView>
  );
}
const s = StyleSheet.create({
  search: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#aabbb0',
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 8,
    minHeight: 44,
    minWidth: 155,
    fontSize: 16,
    color: ink,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: {
    borderWidth: 1,
    borderColor: rule,
    borderRadius: 16,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'white',
    minHeight: 95,
  },
  pressed: { backgroundColor: '#edf2eb' },
  cardWords: { flex: 1, minWidth: 0, gap: 3 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: ink },
  subject: { color: muted, fontSize: 13, fontWeight: '600' },
  chevron: { fontSize: 24, color: muted },
  glyph: {
    width: 39,
    height: 39,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
