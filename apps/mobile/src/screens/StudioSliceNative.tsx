import * as React from 'react';
import { ServedLessonScreen } from '../../../../packages/studio-slices/src/native/ServedLessonScreen';
import { LessonSequenceScreen } from '../../../../packages/studio-slices/src/native/LessonSequenceScreen';
import type { ComponentProps } from 'react';

export type StudioSliceNativeProps = ComponentProps<typeof ServedLessonScreen>;
/** Mount under the existing learner profile, consent, navigation and session providers. */
export function StudioSliceNative(props: StudioSliceNativeProps) {
  return <ServedLessonScreen {...props} />;
}

/** A production sequence must use the server-authoritative cursor and checked completion receipt. */
type SequenceProps = ComponentProps<typeof LessonSequenceScreen>;
export function StudioSliceNativeSequence(props: SequenceProps & {journey: NonNullable<SequenceProps['journey']>}) {
  if (!props.journey) throw new Error('Assigned sequence requires a journey authority.');
  return <LessonSequenceScreen {...props} />;
}
