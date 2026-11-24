import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import {
  useLessonSequence,
  type LessonSequenceScreenProps,
} from '../core/lessonSequence';
import { LessonWorkspaceScreen } from './LessonWorkspaceScreen';
import { ScreenBrand, BrandProvided } from './AivoBrand';
import { Action, Notice, ui } from './StudioUI';
export type {
  LessonSequenceScreenProps,
  LessonSequence,
  LessonJourneyHost,
} from '../core/lessonSequence';
export function LessonSequenceScreen(props: LessonSequenceScreenProps) {
  const {
    sequence,
    host,
    journey,
    onBack,
    backLabel = 'Back to Today',
    ...workspace
  } = props;
  const {
    panel,
    update,
    canNext,
    canPrevious,
    navigate,
    retry,
    revisit,
    trace,
  } = useLessonSequence(props);
  const count = Array.isArray(sequence?.steps) ? sequence.steps.length : 0,
    number = panel.stepIndex + 1;
  if (panel.status === 'working' && panel.lesson)
    return (
      <View style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <ScreenBrand />
          <Text style={ui.small}>{sequence?.title}</Text>
          <Text style={ui.label}>
            Step {number} of {count}
          </Text>
        </View>
        <BrandProvided>
          <LessonWorkspaceScreen
            {...workspace}
            key={panel.lesson.studio.instanceKey}
            studio={panel.lesson.studio}
            learnerKey={panel.lesson.identity.learnerKey}
            presentation={panel.lesson.presentation}
            onStepState={update}
            onBack={onBack}
            backLabel={backLabel}
          />
          <View
            style={{
              padding: 12,
              backgroundColor: '#fff',
              borderTopWidth: 1,
              borderTopColor: '#d6ded7',
            }}
          >
            <Notice>
              {panel.notice ||
                (!canNext
                  ? panel.lesson.studio.tool === 'observe'
                    ? 'Record what you tried or what your partner observed, then check your work.'
                    : 'Check and save your work to continue.'
                  : 'Your checked work is saved.')}
            </Notice>
            <View style={ui.row}>
              {number > 1 && (
                <Action
                  disabled={!canPrevious}
                  onPress={() => void navigate(-1)}
                >
                  Previous step
                </Action>
              )}
              <Action
                primary
                disabled={!canNext}
                onPress={() => void navigate(1)}
              >
                {number === count ? 'Finish lesson' : 'Next step'}
              </Action>
            </View>
          </View>
        </BrandProvided>
      </View>
    );
  return (
    <ScrollView style={ui.page}>
      <View style={[ui.wrap, ui.stack]}>
        <ScreenBrand />
        {panel.status === 'complete' ? (
          <>
            <Text accessibilityRole="header" style={ui.title}>
              Lesson work recorded
            </Text>
            <Text style={ui.body}>{sequence?.title}</Text>
            {[...trace]
              .sort(([a], [b]) => a - b)
              .map(([i, status]) => (
                <Text key={i} style={ui.small}>
                  Step {i + 1} ·{' '}
                  {status === 'review'
                    ? 'Ready for review'
                    : 'Matched the activity check'}
                </Text>
              ))}
            <Action onPress={revisit}>Review last step</Action>
          </>
        ) : (
          <>
            <Text accessibilityRole="header" style={ui.title}>
              {panel.status === 'idle'
                ? ''
                : panel.status === 'error'
                  ? "Let's get this ready"
                  : panel.status === 'advancing'
                    ? 'Saving your place'
                    : 'Opening your lesson'}
            </Text>
            <Notice>
              {panel.status === 'idle'
                ? 'Pick an assignment on Today to start.'
                : panel.status === 'error'
                  ? 'Your work is saved. Try again, or go back to Today.'
                  : panel.status === 'advancing'
                    ? 'Confirming your checked work…'
                    : 'Getting your materials…'}
            </Notice>
            {panel.status === 'error' && panel.retryable && (
              <Action onPress={retry}>Try again</Action>
            )}
          </>
        )}
        {onBack && <Action onPress={onBack}>{backLabel}</Action>}
      </View>
    </ScrollView>
  );
}
