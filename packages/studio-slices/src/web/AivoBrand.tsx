'use client';

import * as React from 'react';
import { AivoLogo } from '../../../../apps/web/src/components/brand/AivoLogo';
import { useBrandProvided } from '../core/brand';
import './Brand.css';

export { BrandProvided, useBrandProvided } from '../core/brand';

export function AivoBrand() {
  return <AivoLogo className="aivo-wordmark" />;
}

export function ScreenBrand() {
  return useBrandProvided() ? null : (
    <div className="aivo-screen-brand">
      <AivoBrand />
    </div>
  );
}
