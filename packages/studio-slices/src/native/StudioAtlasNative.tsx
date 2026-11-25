import React, { useState } from 'react';
import { SafeAreaView } from 'react-native';
import { draftKey } from '../core/work';
import { type Grade, type ScreenProps, type Studio } from '../core/types';
import { StudioLibraryScreen } from './StudioLibraryScreen';
import { LessonWorkspaceScreen } from './LessonWorkspaceScreen';
import { ui } from './StudioUI';
export { StudioLibraryScreen } from './StudioLibraryScreen';
export { LessonWorkspaceScreen } from './LessonWorkspaceScreen';
export { StudioWorkSurface } from './StudioWorkSurface';

export type StudioAtlasNativeProps = ScreenProps & {
  canObserve?: boolean;
  onOpenToday?: (grade: Grade) => void;
  onOpenPersonalized?: () => void;
  initialStudio?: Pick<Studio, 'id' | 'version' | 'instanceKey'>;
  onOpenFieldNotes?: () => void;
  onOpenHomework?: () => void;
};
export function StudioAtlasNative(props: StudioAtlasNativeProps) {
  const target = props.initialStudio;
  return (
    <AtlasForLearner
      key={JSON.stringify([
        props.learnerKey,
        target?.id,
        target?.version,
        target?.instanceKey,
      ])}
      {...props}
    />
  );
}
function AtlasForLearner({
  catalog,
  learnerKey,
  ports,
  initialGrade = '3',
  initialStudio,
  onOpenToday,
  onOpenPersonalized,
  canObserve = false,
  speak,
  playAudio,
  stopAudio,
  onOpenFieldNotes,
  onOpenHomework,
}: StudioAtlasNativeProps) {
  const [grade, setGrade] = useState<Grade>(
    () =>
      catalog.find(
        (item) =>
          initialStudio &&
          item.id === initialStudio.id &&
          item.version === initialStudio.version &&
          item.instanceKey === initialStudio.instanceKey,
      )?.grade ?? initialGrade,
  );
  const [choice, setChoice] = useState<Pick<
    Studio,
    'id' | 'version' | 'instanceKey'
  > | null>(initialStudio ?? null);
  const active =
    choice &&
    catalog.find(
      (x) =>
        x.id === choice.id &&
        x.version === choice.version &&
        x.instanceKey === choice.instanceKey,
    );
  const open = (s: Studio) =>
    setChoice({ id: s.id, version: s.version, instanceKey: s.instanceKey });
  return (
    <SafeAreaView style={ui.page}>
      {active ? (
        <LessonWorkspaceScreen
          key={draftKey(learnerKey, active)}
          studio={active}
          learnerKey={learnerKey}
          ports={ports}
          canObserve={canObserve}
          speak={speak}
          playAudio={playAudio}
          stopAudio={stopAudio}
          onBack={() => {
            setGrade(active.grade);
            setChoice(null);
          }}
        />
      ) : (
        <StudioLibraryScreen
          catalog={catalog}
          grade={grade}
          onGradeChange={setGrade}
          onOpen={open}
          onOpenToday={onOpenToday}
          onOpenPersonalized={onOpenPersonalized}
          onOpenFieldNotes={onOpenFieldNotes}
          onOpenHomework={onOpenHomework}
        />
      )}
    </SafeAreaView>
  );
}
export default StudioAtlasNative;
