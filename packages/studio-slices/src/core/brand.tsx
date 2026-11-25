import * as React from 'react';

/** Shared geometry for the supplied horizontal AIVO Learning artwork. */
export const brandArtwork = {
  uri: '/aivo-studios/aivo-logo-horizontal-purple.webp',
  alt: 'AIVO Learning',
  width: 2048,
  height: 824,
} as const;

const Provided = React.createContext(false);

export function useBrandProvided(): boolean {
  return React.useContext(Provided);
}

/** Wrap nested screens beneath an existing branded masthead. */
export function BrandProvided({ children }: { children: React.ReactNode }) {
  return <Provided.Provider value={true}>{children}</Provided.Provider>;
}
