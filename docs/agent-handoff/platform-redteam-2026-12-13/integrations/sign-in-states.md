# D20 school sign-in states

Design only. The [approved sign-in preview](../../../../design/samples/2026-12-integrations/index.html) shows the adult, learner and youngest layouts. Its controls are local. Keep the four provider routes out of the proxy, keep instant login closed and leave the current sign-in page unchanged until the lead clears the routes.

## Entry

Use the [existing provider artwork](../../../../design/samples/2026-12-integrations/assets/) at its original proportions. Mirror the layout in Arabic and keep the marks and labels intact. Use the visible provider label as its accessible name. Keep the learner targets at least 64 px and adult targets at least 48 px.

| Person | What they can choose once enabled | First line |
| --- | --- | --- |
| Teacher | Existing email-first entry. Offer Clever only for a participating school. Any existing adult Google option continues on the adult flow. | Use your email or your school account. |
| Learner | Clever for a participating school. Offer Google only when the district enables student sign-in. | Choose the account you use at school. |
| Youngest learner | One large Clever control when available. Badge selection and any camera access happen on Clever’s screen. | Have a Clever Badge? Choose Clever, then Badge. |

Use the verified school context. Never ask a child to enter a tenant identifier. When the school cannot be established, keep the existing entry options. On a provider choice announce “Opening Clever…” or “Opening Google…” in a polite status and disable the provider controls until navigation or an error. A canceled sign-in restores focus to the original choice. A retry always requires a new press. No prefetch, automatic retry or sign-in attempt on page load.

## Return and recovery

Move focus to the message heading. Give a learner one action, “Go back” or “رجوع”. Adults may also return to email. Keep account state, technical codes, provider response text and personal details out of the explanation.

| Outcome | Learner | Learner in Arabic | Teacher |
| --- | --- | --- | --- |
| User canceled | You can try again when you’re ready. | يمكنك المحاولة مرة أخرى عندما تكون مستعدًا. | Sign-in canceled. Choose a sign-in method. |
| `invalid_state` | Start again in this browser. | ابدأ من جديد في هذا المتصفح. | Start a new sign-in in this browser. |
| `district_mismatch` | Ask your teacher which school account to use. | اسأل معلمك عن الحساب المدرسي الذي تستخدمه. | Choose the account for this school. |
| `account_not_rostered` | We couldn’t find your class account. Ask your teacher for help. | لم نجد حساب صفّك. اطلب المساعدة من معلمك. | Ask your school office to check the class list. |
| `provider_not_enabled`, `provider_not_configured`, `tenant_id_required`, `tenant_not_found` | School sign-in is unavailable. Ask your teacher for help. | تسجيل الدخول المدرسي غير متاح. اطلب المساعدة من معلمك. | School sign-in is unavailable. Use email or contact your school office. |
| `user_suspended`, `consent_missing`, `token_exchange_failed`, `identity_verification_failed`, unexpected response | We couldn’t sign you in. Ask your teacher for help. | تعذّر تسجيل دخولك. اطلب المساعدة من معلمك. | We couldn’t verify the account. Try again or contact your school office. |
| Connection lost | Check your connection, then try again. | تحقّق من الاتصال ثم حاول مرة أخرى. | Check your connection and start again. |

## Service handoff

The [verified sign-in handlers](../../../../services/identity-svc/src/routes/verified-provider-sso.ts) at `f57d95d5` supersede the start path in the [interaction spec](interaction-spec.md). The browser starts and completes sign-in on the same public HTTPS host. The start response sets a per-transaction HttpOnly cookie. A server-side request in place of the browser would lose that binding.

| Provider | Browser start after clearance | Registered return |
| --- | --- | --- |
| Clever | `GET /api/auth/sso/clever/start` with the resolved school’s tenant ID and `redirect=1` for top-level navigation | `GET /api/auth/sso/clever/callback` |
| Google student | `GET /api/auth/sso/google/student/start` with the resolved school’s tenant ID, using a credentialed browser request. The response supplies `authorizationUrl`. There is no redirect form today. | `GET /api/auth/sso/google/student/callback` |

Both callbacks currently return JSON on success. Before wiring, the lead and service owner need to confirm the same-host return that establishes the web session and sends the person to the verified role’s destination. Never show a raw session response, store it in browser storage or put it in a redirect URL. Complete any required verification or MFA before opening a workspace. No account creation, consent bypass or Classroom permission follows from this sign-in.

Check each outcome with keyboard and screen reader, in English and Arabic, on a phone and desktop. Also test returning without the cookie, concurrent tabs, a disabled district, a canceled provider window and a closed browser. No provider was contacted for this design.
