import { afterNativeAuthentication, incomingInvitation, nativeWorkspaceQuery } from '../../adultJourney/links';
import { parseDeepLink } from '../../linking';
import { parseInviteHold } from '../../pendingLinkContract';

const origin = 'https://app.aivolearning.com';
const recordId = 'f05de4b7-01f4-45ed-b161-78d57142ff87';
const token = 'tok-123';

test.each([origin + '/invite/', '/invite/', 'aivo://invite/'])(
  '%s keeps the path credential through sign-in and ignores competing query credentials',
  (prefix) => {
    const href = prefix + token + '?revision=7&token=other&invite=' + recordId;
    expect(parseDeepLink(href)).toEqual({ kind: 'accept-invite', token });
    const incoming = incomingInvitation(href);
    expect(incoming).toEqual({
      kind: 'token', value: token, revision: '7',
      webHref: origin + '/accept-invite?token=tok-123&revision=7',
    });
    const receivedAt = '2026-01-01T00:00:00.000Z';
    const hold = JSON.stringify({ token: incoming?.value, revision: incoming?.revision, receivedAt });
    expect(parseInviteHold(hold, Date.parse(receivedAt))).toEqual({ token, revision: '7', receivedAt });
    expect(incomingInvitation(incoming!.webHref)).toEqual(incoming);
  },
);

test('a path token is decoded once and never substituted from the query', () => {
  const link = incomingInvitation(origin + '/invite/key%2D42_value?token=other');
  expect(link).toMatchObject({ kind: 'token', value: 'key-42_value' });
});

test.each([origin + '/invite/' + recordId + '?token=other', '/accept-invite?invite=' + recordId])(
  'a recipient record stays bound to its own ID until server review',
  (href) => {
    const incoming = incomingInvitation(href + '&revision=4');
    expect(incoming).toEqual({
      kind: 'record', value: recordId, revision: '4',
      webHref: origin + '/accept-invite?invite=' + recordId + '&revision=4',
    });
    const held = { screen: 'INV3' as const, recordId: incoming!.value, revision: incoming!.revision };
    expect(nativeWorkspaceQuery(held)).toEqual(held);
    expect(afterNativeAuthentication({ screen: 'A1' }, held)).toEqual({ ...held, screen: 'INV5' });
  },
);

test('the browser access placeholder and recipient-only nudges never enter the token hold', () => {
  for (const path of ['/invite/access?token=other', '/invite/key%2Fextra', '/invite/key%00', 'invite/relative']) {
    expect(incomingInvitation(path)?.kind).not.toBe('token');
  }
  expect(incomingInvitation('/accept-invite?invite=fixture-row')?.kind).toBe('record');
  expect(incomingInvitation('/accept-invite?email=adult%40example.test')?.kind).toBe('message');
});

test.each([
  'https://foreign.example.test/invite/tok-123',
  'https://app.aivolearning.com.example.test/invite/tok-123',
  'https://user@app.aivolearning.com/invite/tok-123',
  'http://app.aivolearning.com/invite/tok-123',
  '//app.aivolearning.com/invite/tok-123',
  '/invite/a/b',
  '/invite/%ZZ',
])('rejects an untrusted or malformed invitation %s', (href) => {
  expect(incomingInvitation(href)).toBeNull();
});
