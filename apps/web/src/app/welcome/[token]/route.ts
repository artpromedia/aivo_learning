/** Uninstalled-app fallback for an addressed invitation. The separate static /welcome route still handles family bootstrap. */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const from = new URL(request.url).searchParams;
  const headers = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };
  if (!token || from.getAll('revision').length > 1) return new Response('Invalid invitation link.', { status: 400, headers });
  const next = new URLSearchParams({ token });
  const revision = from.get('revision');
  if (revision) next.set('revision', revision);
  return new Response(null, { status: 307, headers: { ...headers, Location: '/accept-invite?' + next } });
}
