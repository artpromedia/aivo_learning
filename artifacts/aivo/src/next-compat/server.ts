/** `next/server` is server-only; minimal shapes so shared modules still load in the browser. */
export class NextResponse extends Response {
  static json(body: unknown, init?: ResponseInit) {
    return new Response(JSON.stringify(body), { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  }
  static redirect(url: string | URL, status = 307) {
    return new Response(null, { status, headers: { location: String(url) } });
  }
  static next() {
    return new Response(null);
  }
}
export type NextRequest = Request & { nextUrl: URL; cookies: { get(name: string): { value: string } | undefined } };
export function after(fn: () => unknown) {
  void Promise.resolve().then(fn);
}
