/** No Studio renderer has a negotiated implementation in both stage hosts yet. */
export const REGISTERED_STUDIO_RENDERERS: Readonly<Record<string, readonly number[]>> = Object.freeze({});

export function registeredStudioSupported(key: string, version: number): boolean {
  return Object.hasOwn(REGISTERED_STUDIO_RENDERERS, key) && REGISTERED_STUDIO_RENDERERS[key].includes(version);
}
