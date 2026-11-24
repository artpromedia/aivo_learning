import * as React from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { createJourneyPort, useAdultJourney, type Route } from '@aivo/adult-journeys';
import { AivoWordmark } from '../components/AivoWordmark';
import { NativeJourneyView } from './NativeJourneyView';
export function GuestAdultWorkspace({
  initial,
  onAuthenticate,
}: {
  initial: Route;
  onAuthenticate: (route: Route, mode: 'signin' | 'signup') => void;
}) {
  const port = React.useMemo(
    () =>
      createJourneyPort({
        getSession: async () => null,
        async hostAction(action, route) {
          if (
            [
              'auth.signIn',
              'auth.signUpFamily',
              'invitations.startSignIn',
              'invitations.startSignup',
            ].includes(action)
          ) {
            onAuthenticate(
              route,
              action === 'auth.signUpFamily' || action === 'invitations.startSignup' ? 'signup' : 'signin',
            );
            return { ok: true, value: {} };
          }
          return {
            ok: false,
            reason: 'unavailable',
            message: 'Open the original invitation and verify the invited account.',
          };
        },
      }),
    [onAuthenticate],
  );
  const journey = useAdultJourney(port, initial);
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.page}>
      <AivoWordmark />
      <NativeJourneyView {...journey} />
    </ScrollView>
  );
}
const s = StyleSheet.create({
  page: { flexGrow: 1, padding: 18, gap: 20, width: '100%', maxWidth: 760, alignSelf: 'center' },
});
