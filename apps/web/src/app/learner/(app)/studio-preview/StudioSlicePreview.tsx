'use client';
import * as React from 'react';
import { catalog } from '@aivo/studio-slices/reference';
import { createDraftPorts, memoryTextStore } from '@aivo/studio-slices/core';
import { StudioAtlasWeb } from '@aivo/studio-slices/web';

/** Only a synthetic in-memory preview. It sends no requests and issues no verified attempt. */
export default function StudioSlicePreview() {
  const ports = React.useMemo(() => createDraftPorts(memoryTextStore(), async () => ({
    status: 'review', message: 'Your work is ready for review in this preview.'
  })), []);
  return <StudioAtlasWeb catalog={catalog} learnerKey="local-preview" ports={ports} />;
}
