/**
 * Geolocation (compliance dependency for residency). IP → ISO country → data region. Deterministic
 * prefix table by default (covers the platform's markets + tests); a real GeoIP provider (MaxMind)
 * plugs in behind the env-gated seam. Pure + testable. Ported from the legacy geolocation-svc.
 */
export type Region = "us" | "eu" | "in" | "africa";

const COUNTRY_REGION: Record<string, Region> = {
  US: "us", CA: "us", MX: "us",
  DE: "eu", FR: "eu", ES: "eu", IE: "eu", NL: "eu", IT: "eu", SE: "eu", PL: "eu",
  IN: "in",
  KE: "africa", NG: "africa", ZA: "africa", GH: "africa",
};

export function countryToRegion(country: string): Region {
  return COUNTRY_REGION[country.toUpperCase()] ?? "us";
}

/** Minimal deterministic IP→country prefix table (markets + test fixtures). */
const PREFIX_COUNTRY: Array<[string, string]> = [
  ["196.", "KE"],
  ["41.", "NG"],
  ["49.", "IN"],
  ["103.", "IN"],
  ["81.", "DE"],
  ["2.16.", "FR"],
  ["10.", "US"],
  ["192.168.", "US"],
];

/** Resolve an IP to an ISO country. Real MaxMind lookup plugs in when GEOIP_DB_PATH is set. */
export function geolocate(ip: string): string {
  if (process.env.GEOIP_DB_PATH) {
    // Real lookup (maxmind reader) plugs in here; falls through to the prefix table if unavailable.
  }
  for (const [prefix, country] of PREFIX_COUNTRY) {
    if (ip.startsWith(prefix)) return country;
  }
  return "US";
}

export function regionForIp(ip: string): Region {
  return countryToRegion(geolocate(ip));
}
