import { authHeaders } from '@/lib/api/wire/base';

const permittedServices = new Set(['family', 'comms', 'learning', 'homework', 'billing', 'tutor']);

export async function workspaceRequest(path: string, init: { method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'; body?: unknown; signal?: AbortSignal }): Promise<unknown> {
  const url = new URL(path, window.location.origin);
  const parts = url.pathname.split('/');
  if (!path.startsWith('/api/bff/') || parts[1] !== 'api' || parts[2] !== 'bff' || !permittedServices.has(parts[3])
    || url.origin !== window.location.origin || !['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].includes(init.method)) throw new Error('Invalid workspace service request.');
  const response = await fetch(url.pathname + url.search, {
    method: init.method, headers: { ...authHeaders(), ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    credentials: 'same-origin', cache: 'no-store', signal: init.signal,
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  if (!response.ok) throw Object.assign(new Error('The workspace service could not complete the request.'), { status: response.status });
  return response.status === 204 ? null : response.json();
}

export function getGuardianRequestStatus(token: string, signal?: AbortSignal) {
  return workspaceRequest('/api/bff/family/api/family/collaboration/guardian-request-status', { method: 'POST', body: { token }, signal });
}
