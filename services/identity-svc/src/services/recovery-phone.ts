/** Twilio Verify is a contact verification provider. An approval never mints a session. */
export interface RecoveryPhoneProvider {
  start(number: string): Promise<string | null>;
  check(reference: string, number: string, code: string): Promise<boolean>;
}

export function recentContactProof(ages: readonly [number, number] | undefined, requireSecond: boolean) {
  if (!ages) return false;
  const recent = (value: number) => Number.isSafeInteger(value) && value >= 0 && value < 10;
  return requireSecond ? recent(ages[1]) : recent(ages[0]) || recent(ages[1]);
}

export function recoveryPhoneProvider(env = process.env, request = fetch): RecoveryPhoneProvider | null {
  const { TWILIO_ACCOUNT_SID: account, TWILIO_AUTH_TOKEN: secret, RECOVERY_PHONE_VERIFY_SERVICE_SID: service } = env;
  if (!account || !/^AC[0-9a-f]{32}$/i.test(account) || !secret || !service || !/^VA[0-9a-f]{32}$/i.test(service)) return null;
  const endpoint = 'https://verify.twilio.com/v2/Services/' + service + '/';
  async function post(path: string, fields: Record<string, string>) {
    const reply = await request(endpoint + path, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { Authorization: 'Basic ' + Buffer.from(account + ':' + secret).toString('base64') },
      body: new URLSearchParams(fields),
    });
    if ([400, 403, 404].includes(reply.status)) return null;
    if (!reply.ok) throw new Error('recovery verification unavailable');
    return await reply.json() as { sid?: string; status?: string; to?: string };
  }
  return {
    async start(number) {
      const result = await post('Verifications', { To: number, Channel: 'sms' });
      return result?.to === number && result.status === 'pending' && /^VE[0-9a-f]{32}$/i.test(result.sid ?? '') ? result.sid! : null;
    },
    async check(reference, number, code) {
      const result = await post('VerificationCheck', { VerificationSid: reference, Code: code });
      return result?.status === 'approved' && result.sid === reference && result.to === number;
    },
  };
}
