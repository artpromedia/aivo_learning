/**
 * Strict semver helpers for pack versions.
 *
 * Pack versions must be `x.y.z` with an optional `-prerelease` suffix
 * (no build metadata) — the CMS immutability rule compares versions, so the
 * format is validated up front by `validateContentPack`.
 */

export const SEMVER_RE =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?$/;

export function isValidSemver(version: string): boolean {
  return typeof version === "string" && SEMVER_RE.test(version);
}

interface Parsed {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
}

function parse(version: string): Parsed | null {
  const m = SEMVER_RE.exec(version);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    prerelease: m[4] ? m[4].split(".") : [],
  };
}

/**
 * Standard semver ordering: returns negative when a < b, 0 when equal,
 * positive when a > b. A prerelease sorts BELOW its release (`1.2.0-rc.1`
 * < `1.2.0`); prerelease identifiers compare per semver §11 (numeric
 * identifiers numerically and below alphanumeric ones). Throws on a
 * non-semver input — validate first.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) throw new Error(`compareSemver: invalid semver "${!pa ? a : b}"`);
  if (pa.major !== pb.major) return pa.major - pb.major;
  if (pa.minor !== pb.minor) return pa.minor - pb.minor;
  if (pa.patch !== pb.patch) return pa.patch - pb.patch;
  if (pa.prerelease.length === 0 && pb.prerelease.length === 0) return 0;
  if (pa.prerelease.length === 0) return 1; // release > prerelease
  if (pb.prerelease.length === 0) return -1;
  const len = Math.max(pa.prerelease.length, pb.prerelease.length);
  for (let i = 0; i < len; i++) {
    const ia = pa.prerelease[i];
    const ib = pb.prerelease[i];
    if (ia === undefined) return -1; // shorter prerelease sorts first
    if (ib === undefined) return 1;
    const na = /^\d+$/.test(ia) ? Number(ia) : null;
    const nb = /^\d+$/.test(ib) ? Number(ib) : null;
    if (na !== null && nb !== null) {
      if (na !== nb) return na - nb;
    } else if (na !== null) {
      return -1; // numeric < alphanumeric
    } else if (nb !== null) {
      return 1;
    } else if (ia !== ib) {
      return ia < ib ? -1 : 1;
    }
  }
  return 0;
}

/** True iff `candidate` is a strictly greater semver than `current`. */
export function isSemverGreater(candidate: string, current: string): boolean {
  return compareSemver(candidate, current) > 0;
}
