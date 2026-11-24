import * as React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { catalog } from '../../../../packages/studio-slices/src/reference/catalog';
import { createDraftPorts } from '../../../../packages/studio-slices/src/core/storage';
import { StudioAtlasNative } from '../../../../packages/studio-slices/src/native/StudioAtlasNative';
import { useStudioAudio } from '../screens/useStudioAudio';

/** Use on a local QA device with synthetic work; device storage is not a production evidence service. */
export default function StudioSlicesPreview({ learnerKey }: { learnerKey: string }) {
  const audio = useStudioAudio();
  const ports = React.useMemo(() => createDraftPorts({
    getItem: key => AsyncStorage.getItem('aivo-local-qa/' + key),
    setItem: (key, value) => AsyncStorage.setItem('aivo-local-qa/' + key, value)
  }, async () => ({ status: 'review', message: 'Your work is ready for review in this preview.' })), []);
  return <StudioAtlasNative catalog={catalog} learnerKey={learnerKey} ports={ports} {...audio} />;
}
