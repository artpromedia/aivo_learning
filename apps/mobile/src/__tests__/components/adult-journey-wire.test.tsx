import { readWorkspaceWire } from '../../adultJourney/wire';

jest.mock('@/lib/api/wire/base', () => ({
  apiUrl: (path: string) => `https://api.example.test${path}`,
  authHeaders: () => ({ authorization: 'Bearer test' }),
}));

describe('readWorkspaceWire error code propagation', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('copies only a top-level string code on non-OK responses', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({
        error: 'Verify your email first',
        message: 'sensitive detail',
        code: 'policy.denied_email_unverified',
        extra: 'ignored',
      }),
    }) as unknown as typeof fetch;

    let caught: unknown;
    try {
      await readWorkspaceWire('/api/bff/family/api/family/adult-journeys/invitations/resolve', {
        method: 'POST',
        body: { token: 'example' },
      });
    } catch (err) {
      caught = err;
    }

    const record = caught as Error & Record<string, unknown>;
    expect(record).toBeInstanceOf(Error);
    expect(record.status).toBe(403);
    expect(record.code).toBe('policy.denied_email_unverified');
    expect(record.message).toBe('Workspace service unavailable.');
    expect('error' in record).toBe(false);
    expect('extra' in record).toBe(false);
  });

  it('copies a nested error.code string without copying error.message', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({
        error: { code: 'account_unavailable', message: 'internal detail' },
      }),
    }) as unknown as typeof fetch;

    let caught: unknown;
    try {
      await readWorkspaceWire('/api/bff/family/api/family/adult-journeys/invitations/resolve', {
        method: 'POST',
        body: { token: 'example' },
      });
    } catch (err) {
      caught = err;
    }

    const record = caught as Error & Record<string, unknown>;
    expect(record).toBeInstanceOf(Error);
    expect(record.status).toBe(403);
    expect(record.code).toBe('account_unavailable');
    expect(record.message).toBe('Workspace service unavailable.');
    expect('error' in record).toBe(false);
  });

  it('handles non-JSON error responses without attaching a code', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => {
        throw new SyntaxError('Unexpected token');
      },
    }) as unknown as typeof fetch;

    let caught: unknown;
    try {
      await readWorkspaceWire('/api/bff/family/api/family/adult-journeys/invitations/resolve', {
        method: 'POST',
        body: { token: 'example' },
      });
    } catch (err) {
      caught = err;
    }

    const record = caught as Error & Record<string, unknown>;
    expect(record).toBeInstanceOf(Error);
    expect(record.status).toBe(502);
    expect('code' in record).toBe(false);
  });
});
