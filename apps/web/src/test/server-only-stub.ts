/**
 * vitest stand-in for the `server-only` marker package, which throws under
 * every non-react-server import condition (vitest's node environment
 * included). The real Next.js build keeps enforcing the boundary; tests
 * import server modules deliberately.
 */
export {};
