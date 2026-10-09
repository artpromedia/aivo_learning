/** Sends once more when fetch throws (no HTTP response at all, e.g. a keep-alive socket the server already closed). Any HTTP response, including 4xx/5xx, is returned as-is. */
export async function fetchRetryingLostConnection(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  try {
    return await fetchImpl(url, init);
  } catch {
    return fetchImpl(url, init);
  }
}
