/**
 * Vitest setup: connector URL checks resolve DNS. Suites use fictional hosts
 * (`*.district.org`, `*.test`), so resolution is faked here: names under
 * `.private-dns.test` resolve to an RFC 1918 address (for rejection tests),
 * every other name to a public one. Literal IPs and internal names are
 * still judged by the real guard without a lookup.
 */
import { setConnectorLookupForTests } from "../lib/outbound-guard.js";

setConnectorLookupForTests(async (hostname) =>
  hostname.endsWith(".private-dns.test")
    ? [{ address: "10.20.30.40", family: 4 }]
    : [{ address: "93.184.216.34", family: 4 }],
);
