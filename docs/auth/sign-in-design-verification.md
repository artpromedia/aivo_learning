# AIVO sign-in design verification

The customer and staff sign-in screens retain the warm palette shared by pinned main `20433c25895a` and Claude `10d0d881dbe8`. Both use the cream `#FFFAF1` canvas, a white sign-in surface, dark green text, the existing AIVO artwork and the purple `#6836AA` primary action. Main added five evidence-related tokens and one modal backdrop token after the Claude tip. Both commits use the same sign-in colors. The approved mobile launch canvas is separately specified as `#FBFAFE`.

## What was rendered

Chromium rendered the implementation’s customer React components, including the auth layout, header, card, aside, credential fields, provider buttons and language selector. The staff render used the implementation’s auth frame, language picker and SSO-only sign-in form. Both used the project styles, generated utilities and locale catalogs. The customer render used the local production font assets. This was an isolated component harness. A full Next.js server, Clerk, SSO redirects and identity services were outside this run. Signed-out state, method availability, client navigation and a rejected password were test fixtures. Only fictitious input appears.

| Surface | Browser or native evidence |
| --- | --- |
| Customer desktop, 1440 × 900 | [Signed out](design-screens/customer-desktop.png) and [password mismatch](design-screens/customer-desktop-mismatch.png). Repository AIVO wordmark and companion artwork appear in the desktop shell. The 32px Manrope heading and DM Sans form retain the existing type hierarchy. |
| Customer phone viewport, 390 × 844 | [Signed out](design-screens/customer-phone.png), [password mismatch](design-screens/customer-phone-mismatch.png) and [Arabic RTL](design-screens/customer-rtl.png). The sign-in card occupies one column and the desktop aside drops out. Google, Apple and Microsoft appeared with the three provider capabilities enabled in the fixture. |
| Staff web | [English at 1280 × 830](design-screens/staff-en.png) and [Arabic RTL at 390 × 830](design-screens/staff-ar.png). The form identifies itself as staff sign-in and presents the work identity action. The title is 22px. The action and language control are each 48px high. |
| React Native | Source review of AccountEntry, ClerkAuth, the mobile foundation and theme confirmed 16-unit field text, 24-unit heading, 48-unit minimum field height and a two-unit border. The launch prebuild produced iOS and Android assets for AivoBody, AivoButton, AivoEyebrow, AivoHeading and AivoLabel. The fonts’ internal PostScript names match those aliases. Physical device rendering, font fallback and native assistive technology remain release checks. |

## Contrast, input and layout

| Measured pair | Ratio |
| --- | ---: |
| Customer heading #143F35 on white | 11.72:1 |
| Staff heading #203E36 on white | 11.64:1 |
| Customer and staff white primary-action text on #6836AA | 7.79:1 |
| Customer field label #3D554C on white | 8.07:1 |
| Customer secondary action #7949C4 on white | 5.89:1 |
| Customer credential error #B91C1C on #FEF2F2 | 5.91:1 |
| Customer neutral field boundary, 75% of the muted token on white | 3.93:1 |
| Customer invalid field boundary #EF4444 against white | 3.76:1 |

The original credential input occupied 24 CSS pixels inside its wrapper and the neutral boundary measured 1.49:1 on white. The revised input measures 48px inside a 50px wrapper. The primary button measures 48px. Provider buttons measure 52px with 12px between them. The password-mismatch test checks that the field exposes its invalid state and points to the visible error. The neutral mismatch message stays associated with the password while the typed email remains visible.

At a 320px viewport with root text size doubled, all four English and Arabic customer and staff pages retained a 320px document width. The customer heading grew to 64px and staff heading to 44px. These measurements cover horizontal overflow, the sampled colors and the controls shown above. They do not certify screen-reader output or every interaction in the deployed application.

The scoped regression suites passed all eight customer entry tests, all 25 staff SSO tests and all ten customer access catalog tests. The ten catalogs contain the same 61 keys and preserve each message’s interpolation variables. The locale tests ran in five pairs to limit memory use.
