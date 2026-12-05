/** RT-34: tablet chrome by the SHORTER side, so a phone in landscape stays a phone. */
export function isTabletSize(width: number, height: number): boolean {
  return Math.min(width, height) >= 600;
}
