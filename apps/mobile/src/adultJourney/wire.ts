import { apiUrl, authHeaders } from '@/lib/api/wire/base';

const services = new Set([
  'identity',
  'family',
  'billing',
  'teacher',
  'assessment',
  'iep',
  'analytics',
  'content',
  'notification',
  'session',
  'learner-model',
  'practice',
  'comms',
  'learning',
  'tutor',
]);
type WireRequest = {
  method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
};
async function readErrorCode(response: Response): Promise<string | undefined> {
  if (typeof response.json !== 'function') return undefined;
  const body: unknown = await response.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined;
  const record = body as Record<string, unknown>;
  if (typeof record.code === 'string' && record.code.trim().length > 0) return record.code;
  const nested = record.error;
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    const nestedCode = (nested as Record<string, unknown>).code;
    if (typeof nestedCode === 'string' && nestedCode.trim().length > 0) return nestedCode;
  }
  return undefined;
}

export async function readWorkspaceWire(
  path: string,
  init: WireRequest = { method: 'GET' },
): Promise<unknown> {
  if (
    !services.has(path.split('/')[3]) ||
    !/^\/api\/bff\/[a-z][a-z0-9-]*\/api\//.test(path) ||
    path.includes('\\') ||
    path
      .split('?')[0]
      .split('/')
      .some((part) => ['.', '..'].includes(decodeURIComponent(part)))
  ) {
    throw new Error('Unsupported workspace resource.');
  }
  const response = await fetch(apiUrl(path), {
    method: init.method,
    headers: {
      ...authHeaders(),
      accept: 'application/json',
      ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    cache: 'no-store',
    signal: init.signal,
    ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
  });
  if (!response.ok) {
    const code = await readErrorCode(response);
    const error = new Error('Workspace service unavailable.');
    throw Object.assign(error, { status: response.status, ...(code ? { code } : {}) });
  }
  if (response.status === 204) return null;
  return response.json();
}
export function guardianStatus(token: string, signal?: AbortSignal) {
  return readWorkspaceWire('/api/bff/family/api/family/collaboration/guardian-request-status', {
    method: 'POST',
    body: { token },
    signal,
  });
}
