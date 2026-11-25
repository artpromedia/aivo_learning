'use client';
import * as React from 'react';
import { ServedLessonScreen } from '@aivo/studio-slices/web/served';
import { LessonSequenceScreen } from '@aivo/studio-slices/web/sequence';
import type { ComponentProps } from 'react';

export type StudioSliceWebProps = ComponentProps<typeof ServedLessonScreen>;
/** Construct the authenticated resolve and draft/scoring ports in a client container. */
export function StudioSliceWeb(props: StudioSliceWebProps) {
  return <ServedLessonScreen {...props} />;
}

/** A production sequence must use the server-authoritative cursor and checked completion receipt. */
type SequenceProps = ComponentProps<typeof LessonSequenceScreen>;
export function StudioSliceWebSequence(props: SequenceProps & {journey: NonNullable<SequenceProps['journey']>}) {
  if (!props.journey) throw new Error('Assigned sequence requires a journey authority.');
  return <LessonSequenceScreen {...props} />;
}
