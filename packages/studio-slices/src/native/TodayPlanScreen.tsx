import { ScreenBrand } from './AivoBrand';
import * as React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  assignmentContext,
  milestonesForAssignment,
  otherTodayAssignments,
  todayPlanLabels,
} from '../core/todayPlan';
import type {
  TodayPlan,
  TodayPlanAssignment,
  TodayPlanScreenProps,
} from '../core/todayPlan';

function Assignment({
  item,
  plan,
  primary,
  onOpen,
}: {
  item: TodayPlanAssignment;
  plan: TodayPlan;
  primary: boolean;
  onOpen: TodayPlanScreenProps['onOpenAssignment'];
}) {
  const blocked = item.status === 'unavailable',
    state = todayPlanLabels[item.status],
    milestones = milestonesForAssignment(plan, item.id);
  return (
    <View style={s.card}>
      <View style={primary ? s.banner : s.compact}>
        <Text style={primary ? s.bannerContext : s.quiet}>
          {assignmentContext(item)}
        </Text>
        <Text
          accessibilityRole="header"
          style={primary ? s.bannerTitle : s.subtitle}
        >
          {item.title}
        </Text>
      </View>
      <View style={s.body}>
        <Text style={s.text}>{item.goal}</Text>
        <Text style={s.quiet}>
          {state.status}
          {item.progress ? ' · ' + item.progress : ''}
        </Text>
        {!!item.workPreview && (
          <View style={s.preview}>
            <Text style={s.label}>Your work</Text>
            <Text style={s.text}>{item.workPreview}</Text>
          </View>
        )}
        {!!item.supports?.length && (
          <Text style={s.text}>
            <Text style={s.label}>Available supports</Text> ·{' '}
            {item.supports.join(' · ')}
          </Text>
        )}
        {milestones.length > 0 && (
          <View style={s.revisions}>
            <Text style={s.label}>Revisions you made</Text>
            {milestones.map((m) => (
              <Text key={m.receiptId} style={s.text}>
                • {m.text}
              </Text>
            ))}
          </View>
        )}
        {blocked && !!item.unavailableReason && (
          <Text style={s.quiet}>{item.unavailableReason}</Text>
        )}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={state.action + ' · ' + item.title}
          accessibilityState={{ disabled: blocked }}
          disabled={blocked}
          onPress={() => onOpen(item)}
          style={({ pressed }) => [
            s.button,
            primary && s.primary,
            pressed && s.pressed,
            blocked && s.disabled,
          ]}
        >
          <Text style={primary ? s.onPrimary : s.buttonText}>
            {state.action}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
export function TodayPlanScreen({
  plan,
  onOpenAssignment,
}: TodayPlanScreenProps) {
  const others = otherTodayAssignments(plan);
  return (
    <ScrollView contentContainerStyle={s.page}>
      <ScreenBrand />
      <Text accessibilityRole="header" style={s.title}>
        Today
      </Text>
      {!!plan.dayLabel && <Text style={s.quiet}>{plan.dayLabel}</Text>}
      {plan.primary ? (
        <Assignment
          item={plan.primary}
          plan={plan}
          primary
          onOpen={onOpenAssignment}
        />
      ) : (
        <Text accessibilityLiveRegion="polite" style={s.text}>
          {plan.emptyMessage || 'No activity is scheduled today.'}
        </Text>
      )}
      {others.length > 0 && (
        <>
          <Text accessibilityRole="header" style={s.subtitle}>
            Other activities
          </Text>
          {others.map((item) => (
            <Assignment
              key={item.id}
              item={item}
              plan={plan}
              primary={false}
              onOpen={onOpenAssignment}
            />
          ))}
        </>
      )}
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
    backgroundColor: '#f8f8f5',
    flexGrow: 1,
  },
  title: { fontSize: 30, color: '#262638', fontWeight: '700' },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#d8d9d4',
    backgroundColor: '#fff',
    overflow: 'hidden',
  },
  banner: { padding: 19, backgroundColor: '#193f38', gap: 5 },
  bannerContext: { color: '#e4f2e8', fontWeight: '600', fontSize: 14 },
  bannerTitle: { color: '#fff', fontSize: 25, fontWeight: '700' },
  compact: { paddingHorizontal: 16, paddingTop: 14, gap: 4 },
  subtitle: { color: '#272635', fontWeight: '700', fontSize: 20 },
  body: { padding: 16, gap: 8 },
  quiet: { color: '#535c57', fontSize: 14 },
  text: { color: '#29322e', fontSize: 16 },
  label: { color: '#29332f', fontWeight: '700', fontSize: 16 },
  preview: { borderRadius: 8, padding: 10, gap: 4, backgroundColor: '#eff5ef' },
  revisions: {
    borderRadius: 8,
    padding: 10,
    gap: 4,
    backgroundColor: '#f2edf6',
  },
  button: {
    borderRadius: 9,
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#998da6',
    paddingHorizontal: 13,
    paddingVertical: 9,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  primary: { backgroundColor: '#5b419b', borderColor: '#5b419b' },
  buttonText: { color: '#433357', fontSize: 16, fontWeight: '600' },
  onPrimary: { color: '#fff', fontSize: 16, fontWeight: '600' },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.55 },
});
