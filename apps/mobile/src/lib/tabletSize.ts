/** RT-34: tablet chrome by the SHORTER side, so a phone in landscape stays a phone.
 * 768 matches the learner stage breakpoint; an iPad mini (744) keeps phone chrome as before. */
export function isTabletSize(width: number, height: number): boolean {
  return Math.min(width, height) >= 768;
}
