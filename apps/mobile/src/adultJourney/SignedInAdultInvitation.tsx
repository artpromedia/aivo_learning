import * as React from 'react';
import { ActivityIndicator, BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { openBrowserAsync } from 'expo-web-browser';
import { resolveInvitationByToken } from '@/lib/api/wire/access';
import { useApp } from '../AppContext';
import { previewInvite } from '../auth';
import { AivoWordmark } from '../components/AivoWordmark';
import { MobileButton } from '../components/mobile-foundation';
import { Text } from '../components/ApprovedType';
import { C, FONT } from '../theme';
import { AdultJourneyWorkspace } from './AdultJourneyWorkspace';
import { guardianStatus } from './wire';

type Decision =
  | { kind: 'checking' | 'identity' | 'unavailable' | 'retry' }
  | { kind: 'workspace'; id: string; revision?: string };
export function SignedInAdultInvitation({
  token,
  webHref,
  revision,
  onClose,
}: {
  token: string;
  webHref: string;
  revision?: string;
  onClose: () => void;
}) {
  const { logout, setPendingInviteToken } = useApp();
  const [state, setState] = React.useState<Decision>({ kind: 'checking' }),
    [reload, setReload] = React.useState(0);
  const [browserFailed, setBrowserFailed] = React.useState(false);
  const switchAccount = React.useCallback(() => {
    logout();
    setPendingInviteToken(token);
  }, [logout, setPendingInviteToken, token]);
  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);
  React.useEffect(() => {
    const controller = new AbortController();
    let alive = true;
    const decide = async (): Promise<Decision> => {
      const identity = await previewInvite(token);
      if (identity.ok) return { kind: 'identity' };
      if (['offline', 'rate_limited', 'server_error'].includes(identity.reason)) return { kind: 'retry' };
      if (['consumed', 'revoked', 'expired'].includes(identity.reason)) return { kind: 'unavailable' };
      const family = await resolveInvitationByToken(token);
      if (family?.invitation?.id) return { kind: 'workspace', id: family.invitation.id, revision };
      try {
        const status = (await guardianStatus(token, controller.signal)) as {
          requestId?: unknown;
          revision?: unknown;
          recipientVerified?: boolean;
        };
        if (
          status.recipientVerified === true &&
          typeof status.requestId === 'string' &&
          typeof status.revision === 'string'
        ) {
          if (revision && revision !== status.revision) return { kind: 'unavailable' };
          return { kind: 'workspace', id: status.requestId, revision: status.revision };
        }
      } catch (error) {
        if ((error as { status?: number })?.status !== 404) throw error;
      }
      return { kind: 'unavailable' };
    };
    setState({ kind: 'checking' });
    void decide().then(
      (result) => {
        if (alive) setState(result);
      },
      () => {
        if (alive) setState({ kind: 'retry' });
      },
    );
    return () => {
      alive = false;
      controller.abort();
    };
  }, [token, revision, reload]);
  const secret = React.useMemo(
    () => (state.kind === 'workspace' ? { recordId: state.id, token } : undefined),
    [state, token],
  );
  return (
    <ScrollView contentContainerStyle={s.page} keyboardShouldPersistTaps="handled">
      <AivoWordmark />
      {state.kind === 'workspace' && secret ? (
        <AdultJourneyWorkspace
          initial={{ screen: 'INV5', recordId: secret.recordId, revision: state.revision }}
          secret={secret}
          onExit={onClose}
          onSwitchAccount={switchAccount}
        />
      ) : (
        <View style={s.card}>
          <Text accessibilityRole="header" style={s.title}>
            {state.kind === 'checking'
              ? 'Checking invitation'
              : state.kind === 'identity'
                ? 'Continue with the invited account'
                : state.kind === 'retry'
                  ? 'Invitation service unavailable'
                  : 'Invitation unavailable for this account'}
          </Text>
          {state.kind === 'checking' ? (
            <ActivityIndicator
              color={C.primary}
              accessibilityRole="progressbar"
              accessibilityLabel="Checking invitation"
            />
          ) : (
            <Text style={s.copy}>
              {state.kind === 'identity'
                ? 'Sign out to complete the account setup in the original invitation.'
                : state.kind === 'retry'
                  ? 'Your invitation has not changed. Try again when connected.'
                  : 'Open the original message with the invited account or ask the sender to check its status.'}
            </Text>
          )}
          {state.kind === 'retry' && (
            <MobileButton label="Try again" onPress={() => setReload((n) => n + 1)} />
          )}
          {state.kind === 'identity' || state.kind === 'retry' || state.kind === 'unavailable' ? (
            <MobileButton label="Switch account" onPress={switchAccount} />
          ) : null}
        </View>
      )}
      <MobileButton
        label="Continue in browser"
        variant="outline"
        onPress={() => {
          setBrowserFailed(false);
          void openBrowserAsync(webHref).catch(() => setBrowserFailed(true));
        }}
      />
      {browserFailed && (
        <Text accessibilityRole="alert" style={s.copy}>
          The browser did not open. Reopen the original email on this device.
        </Text>
      )}
      <MobileButton label="Back to my workspace" variant="outline" onPress={onClose} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flexGrow: 1, gap: 18, padding: 20, backgroundColor: C.slateSurface },
  card: { gap: 14, padding: 18, backgroundColor: C.card, borderRadius: 12 },
  title: { fontSize: 24, fontFamily: FONT.heading, color: C.slateInk },
  copy: { fontSize: 16, fontFamily: FONT.adultRegular, color: C.slateMuted },
});
