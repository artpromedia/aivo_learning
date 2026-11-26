# Release-device launch journeys

Run these three flows against a disposable device and a synthetic test tenant. The flows clear local application data. Use a clean simulator/device profile, including empty iOS Keychain for signed-out entry. On a shared test phone, collect any retained-session recordings before running the clean-state flows.

The build must enable the new auth entry with `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2=true`, a Clerk test instance and an AIVO test backend connected to the same account. The account flow requires a verified parent whose real Clerk password works and who has a learner with a four-digit PIN. Use an English test profile for the two English-labeled setup controls. The family-device step explicitly pairs the device while the parent is authenticated. An unauthenticated setup shortcut cannot satisfy the flow.

Provide fixture values as environment variables. Keep passwords, invitation tokens and request tokens out of logs and recording titles.

| Variable | Fixture |
|---|---|
| MAESTRO_APP_ID | Installed release application ID, e.g. com.aivolearning.aivo on iOS or com.aivo.mobile on Android |
| MAESTRO_PARENT_EMAIL, MAESTRO_PARENT_PASSWORD | Seeded Clerk test parent already linked to AIVO |
| MAESTRO_LEARNER_ID | The learner UUID in that parent's device roster |
| MAESTRO_LEARNER_PIN_D1 through MAESTRO_LEARNER_PIN_D4 | Actual four-digit PIN as separate test variables |
| MAESTRO_COLLAB_INVITE_TOKEN, MAESTRO_COLLAB_EMAIL | A fresh recipient-bound invitation and its verified recipient email |
| MAESTRO_PREPARATION_REQUEST_TOKEN | Live, synthetic preparation request, 43 base64url characters |

From apps/mobile run `maestro test .maestro/launch/account-and-learner.yaml`, `maestro test .maestro/launch/cold-invitation.yaml` and `maestro test .maestro/launch/cold-request.yaml`. The account flow checks cold public entry, restored parent, paired family chooser and restored learner. The link flows start from a stopped process and open the link through the native URL handler. The request must reach its server-inspected state. These assertions check visible terminal states and real routing. They do not measure frame duration or replace a visual trace of the first frame.

For release sign-off record cold, retained background return, freshly installed launch and invitation-link launch on Dynamic Island iPhone, iPad, Android 12+ phone, older Android phone and Android tablet. Inspect the first visible frame, time to an accepted usable action, wrong-person content, blank frames and status bar frame-by-frame. Run device accessibility checks for native focus announcements, VoiceOver/TalkBack, 200% type, Arabic direction and reduced motion. A passing native component test checks intent and semantics only.
