import { ScreenBrand } from './AivoBrand';
import React from 'react';
import { View, Text } from 'react-native';
import { useServedLesson } from '../core/servedLesson';
import {
  responseFits,
  type ServedLessonScreenProps,
} from '../core/servedPresentation';
import { LessonWorkspaceScreen } from './LessonWorkspaceScreen';
import { Action, ui } from './StudioUI';
export type { ServedLessonScreenProps } from '../core/servedPresentation';

export function ServedLessonScreen({
  request,
  host,
  onBack,
  backLabel = 'Back to Today',
  ...ports
}: ServedLessonScreenProps) {
  const view = useServedLesson(request, host);
  if (
    view.status === 'ready' &&
    responseFits(view.lesson.studio, view.lesson.presentation.inputModes)
  ) {
    const { studio, identity, presentation } = view.lesson;
    return (
      <LessonWorkspaceScreen
        {...ports}
        key={studio.instanceKey}
        studio={studio}
        learnerKey={identity.learnerKey}
        presentation={presentation}
        backLabel={backLabel}
        onBack={onBack}
      />
    );
  }
  const failed = view.status === 'error' || view.status === 'ready';
  return (
    <View style={[ui.wrap, ui.stack]}>
      <ScreenBrand />
      <Text accessibilityRole="header" style={ui.title}>
        {view.status === 'idle'
          ? 'Pick an assignment on Today to start.'
          : failed
            ? "Let's get this ready"
            : 'Opening your lesson'}
      </Text>
      <Text accessibilityLiveRegion="polite" style={ui.body}>
        {failed
          ? 'Your work is saved. Try again, or go back to Today.'
          : view.status === 'idle'
            ? ''
            : 'Getting the materials for this assignment…'}
      </Text>
      {view.status === 'error' && view.retryable && <Action onPress={view.retry}>Try again</Action>}
      {onBack && <Action onPress={onBack}>{backLabel}</Action>}
    </View>
  );
}
