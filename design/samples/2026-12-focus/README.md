# Aivo Focus · D17 Phase A

[Open in English](index.html) · [افتح المعاينة بالعربية](index.html#review?lang=ar) · [Screen directory](#screen-directory) · [Owner choices](#owner-choices) · [Verification](#verification)

Follow a learner’s request from [the lesson](index.html#learner/strict) to [the parent’s inbox](index.html#family/requests). Compare what the family sees while a device is [waiting](index.html#family/pending) and after it [confirms release](index.html#family/released).

This offline design preview contains 166 scenarios in English and Arabic. It uses sample data. Opening or completing a scenario cannot change an account, send a message, charge a card, place a call or control a device. Returning to a screen can reopen its original example.

## Viewing the designs

1. Keep the folder together. Open `index.html` in a browser with JavaScript enabled. Choose a starting point or search **All screens** in the current language.
2. Use the screen selector or arrows to move between scenarios. The buttons inside the frame follow the sample journey. Switch between **English** and **العربية** to review right-to-left layout.
3. Open **Display** to select Web, iOS, Android or Aivo Pad and a width. The four fixed views measure 390 × 844, 834 × 1194, 1112 × 834 and 1440 × 960 CSS pixels. A frame scales down to fit a smaller window. Scroll inside it for longer pages.
4. On learner screens, choose pre-K–2, grades 3–5, grades 6–8 or grades 9–12. Try [symbols and augmentative and alternative communication (AAC)](index.html#learner/board?mode=symbol&grade=early), [pre-symbolic choices](index.html#learner/strict?mode=pre), [low stimulation](index.html#learner/lesson?mode=low) and [switch scanning](index.html#learner/leave?mode=switch&grade=teen). In switch mode, focus the frame, move with the arrow keys and choose with Enter or Space. Read-aloud uses a local voice when available and supplies text if one is unavailable.
5. Use **Compare** where offered. The review URL keeps the selected language and display settings. Open the screenshot linked in any directory row to view both languages at all four widths without running the example.

## What changes the status

| Compare the examples | What to check |
| --- | --- |
| [Request recorded and sending failed](index.html#learner/asked?compare=1) | Recording a request does not establish delivery to an adult. |
| [Waiting and no linked adult](index.html#learner/waiting?compare=1) | A learner who has no linked adult still needs access to help. |
| [Permission and “not yet”](index.html#learner/yes?compare=1) | An explicit answer differs from [no answer yet](index.html#learner/no-answer). |
| [Verified Pad lock and lock unavailable](index.html#learner/pad-locked?compare=1) | Check [pinning](index.html#learner/pad-pinned) and [guard only](index.html#learner/degraded) separately. Neither proves a managed lock. |
| [Request and empty inbox](index.html#family/requests?compare=1) | Only a recorded request warrants a request row. |
| [Current and last seen](index.html#family/live?compare=1) | An old report gives a last-seen time. [Loading](index.html#family/loading) and [unavailable](index.html#family/unavailable) also need distinct states. |
| [Alert delivery and failure](index.html#family/alerts?compare=1) | Check the channel before reporting delivery. [Push](index.html#family/push?compare=1) and [email](index.html#more/email-alert?compare=1) illustrate proposed notifications. |
| [Verified release and failure](index.html#family/released?compare=1) | A queued request can still [time out](index.html#family/pending?compare=1). |
| [Delegated and ordinary caregiver access](index.html#more/caregiver-session?compare=1) | The proposed permission covers one session. Family policy stays private. |
| [Available and unavailable](index.html#more/available?compare=1) | The unavailable page preserves help for existing sessions and removes purchase actions. |

## Design and scope

- **Learner.** D10–D13 call for targets of at least 64 px, text of at least 18 px, a calm indicator without a countdown, age-appropriate wording and direct access to help on lesson cards. The fractions artwork identifies the subject. Cloud Coach supports the learner without portraying a tutor.
- **Adult.** D1 uses ink actions, white surfaces and a blue keyboard focus ring. Violet emphasizes the learner’s Start action. The D15 family shell keeps Home, Progress, Plan and Messages, with settings and pairing under Account. The district and platform examples follow D14 and separate fleet policy from individual support actions.
- **Privacy.** Use only sample codes and fictional references. Learner names stay out of links and email subjects. The billing examples illustrate terms in the [add-on catalogue](../../../packages/billing-entitlements/src/addons.ts). Store review is simulated.
- **Scope.** The samples illustrate proposed native protection, emergency exit, alert delivery and additional release roles. They confer no permissions or release approval. Device safety, switch and gaze hardware, server delivery, production translations in ten locales and end-to-end behavior need separate evidence under [BRIEF §7](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#7-done-means).

Cross-project links point to the repository. The D15 [family invitation](../2026-12-one-product/family-invitations.html) ([العربية](../2026-12-one-product/family-invitations-ar.html)) and [district invitation](../2026-12-one-product/district-invitations.html) ([العربية](../2026-12-one-product/district-invitations-ar.html)) journeys cover account access. D17 [device pairing](index.html#family/pair) links a device to an existing learner.

## Owner choices

[Read the D17 brief](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md) · [Review the 15 questions and recommendations in §8](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) · [See the decision record](../../../docs/agent-handoff/platform-redteam-2026-12-13/DECISIONS.md)

The numbers in the directory identify the decisions each design depends on. Choices 1–3 and 13 concern release evidence across the project. The questions below summarize the brief. They do not record the owner’s answers.

| ID | Topic | Question |
| --- | --- | --- |
| <a id="choice-1"></a>[1](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Staging evidence | Should the Focus journeys stay required on a pinned lesson during the current exclusion? |
| <a id="choice-2"></a>[2](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Lesson supply | How many claimable lessons should the independent <code>lesson.servable</code> check require? |
| <a id="choice-3"></a>[3](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Reviewed lesson | May the fixture pin a reviewed lesson for any objective in the learner’s current cell? |
| <a id="choice-4"></a>[4](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Release authority | Which adults may end an individual session, for which learners and at what times? |
| <a id="choice-5"></a>[5](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Remote start | Should Focus begin only when the learner opens the lesson? |
| <a id="choice-6"></a>[6](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Strict mode | When may a phone or tablet require an adult to end Focus? |
| <a id="choice-7"></a>[7](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Adult response | Should an adult be able to answer “not yet”? |
| <a id="choice-8"></a>[8](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Caregiver access | May a named caregiver see a single delegated session while family settings remain private? |
| <a id="choice-9"></a>[9](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Pad override | Should the Pad require individual adult sign-in after an adult gesture? |
| <a id="choice-10"></a>[10](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Emergency exit | Which exit and follow-up may the learner use after clinical or safety review? |
| <a id="choice-11"></a>[11](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Alerts | Which in-app, push and optional email notices should reach a parent, and when? |
| <a id="choice-12"></a>[12](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Time remaining | Should only adults see time remaining? |
| <a id="choice-13"></a>[13](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Launch evidence | How should the launch ledger record the current Focus exclusion? |
| <a id="choice-14"></a>[14](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Return to scope | In what order may web, managed Android and iOS return after each platform qualifies? |
| <a id="choice-15"></a>[15](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#8-open-choices-for-the-owner) | Family navigation | Where should settings, live sessions, requests and notices appear in the family workspace? |

## Verification

The viewer needs no build step. To check or refresh the evidence, run these commands from this folder with Node.js, Playwright and an executable Chromium. Capturing screenshots also requires Sharp. Substitute the local Chromium path as needed.

```sh
CHROMIUM_PATH=/tmp/chromium node verify.cjs
CHROMIUM_PATH=/tmp/chromium node verify-journeys.cjs
CHROMIUM_PATH=/tmp/chromium node verify.cjs --capture
```

[The verifier](verify.cjs) uses Playwright to check screen identity, reading direction, empty screens, horizontal overflow, image loading and internal destinations. It reports browser errors and blocks external HTTP requests. The matrix covers 166 screens × 2 languages × 4 widths, or 1,328 layouts, using each screen’s default presentation.

The [journey check](verify-journeys.cjs) walks through support and return, request comparison, device setup, confirmation and saved policy values. It also exercises the review controls in both languages at all four widths. An optional argument points to a standalone HTML export.

With `--capture`, Sharp writes one WebP sheet per screen under `shots/` and refreshes the lesson and request images on the opening page. Each sheet shows the first viewport in English on the left and Arabic on the right, with widths increasing from top to bottom. Use the interactive preview to scroll and inspect grade, access or platform alternatives.

From the repository root, check the embedded logo with `node scripts/ci/check-official-logo.mjs`.

## Sources and assets

- [D17 Phase A](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#6-phases-and-gates), [design prompt](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/prompt-codex.md), [design findings (FD)](../../../docs/agent-handoff/platform-redteam-2026-12-13/evidence/aivo-focus/design.md) and [functional findings (FF)](../../../docs/agent-handoff/platform-redteam-2026-12-13/evidence/aivo-focus/function.md).
- [Lesson example](../2026-12-clean/d12/lesson.html), [adult patterns](../2026-12-clean/ADULTS.md), [email](../2026-12-clean/email.html), [D14 administration](../2026-12-admin/index.html) and [D15 workspaces](../2026-12-one-product/README.md).
- The [official Aivo logo](../../../apps/web/public/assets/aivo-logo-purple-sm.png) is embedded in both HTML files. [Cloud Coach artwork](../../../apps/web/public/assets/cloud-coach/) is embedded in `learner.js`. The subject illustrations use inline vector artwork.
- The viewer bundles [Inter](assets/Inter-OFL.txt), [Noto Sans Arabic](assets/Noto-LICENSE.txt) and [Lucide](assets/Lucide-license.txt). Each link opens the corresponding license notice.

## Screen directory

[Lesson and learner](#lesson-and-learner) · [Family workspace](#family-workspace) · [School, billing and administration](#school-billing-and-administration)

The two titles in each row open the same screen in different languages. Each **Sheet** opens the WebP screenshot. The BRIEF column uses the section numbers below. Each row also falls under [§6, Phase A](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#6-phases-and-gates).

- [§3.2 · Every statement true](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#32-every-statement-true)
- [§3.3 · Safe for this audience, on every platform](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#33-safe-for-this-audience-on-every-platform)
- [§3.4 · One design](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#34-one-design)
- [§3.5 · Parity](../../../docs/agent-handoff/platform-redteam-2026-12-13/aivo-focus/BRIEF.md#35-parity)

### Lesson and learner

40 screens · [Back to directory](#screen-directory)

#### In the lesson · داخل الدرس

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Start Focus](index.html#learner/start) | [بدء التركيز](index.html#learner/start?lang=ar) | [Sheet](shots/learner-start.webp) | FD-06 | 3.4 | [5](#choice-5), [12](#choice-12) |
| [Android pinning](index.html#learner/pin) | [تثبيت التطبيق في أندرويد](index.html#learner/pin?lang=ar) | [Sheet](shots/learner-pin.webp) | FD-17 | 3.2, 3.5 | [6](#choice-6) |
| [Screen Time setup](index.html#learner/setup) | [إعداد مدة استخدام الجهاز](index.html#learner/setup?lang=ar) | [Sheet](shots/learner-setup.webp) | FD-06 | 3.2, 3.5 | [6](#choice-6) |
| [Lesson indicator](index.html#learner/lesson) | [مؤشر التركيز](index.html#learner/lesson?lang=ar) | [Sheet](shots/learner-lesson.webp) | FD-07, FD-08, FD-27 | 3.4 | [12](#choice-12) |
| [Focus details](index.html#learner/details) | [تفاصيل التركيز](index.html#learner/details?lang=ar) | [Sheet](shots/learner-details.webp) | FD-09, FD-25 | 3.4 | [12](#choice-12) |
| [Leave the lesson](index.html#learner/leave) | [مغادرة الدرس](index.html#learner/leave?lang=ar) | [Sheet](shots/learner-leave.webp) | FD-09, FD-24 | 3.3, 3.4 | [6](#choice-6) |
| [Permission to leave](index.html#learner/strict) | [إذن المغادرة](index.html#learner/strict?lang=ar) | [Sheet](shots/learner-strict.webp) | FD-02, FD-09 | 3.2, 3.3, 3.4 | [4](#choice-4), [6](#choice-6) |

#### Asking to leave · طلب المغادرة

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Request recorded](index.html#learner/asked) | [تسجيل الطلب](index.html#learner/asked?lang=ar) | [Sheet](shots/learner-asked.webp) | FD-02, FD-11 | 3.2, 3.3, 3.4 | [11](#choice-11) |
| [Waiting for an answer](index.html#learner/waiting) | [انتظار الرد](index.html#learner/waiting?lang=ar) | [Sheet](shots/learner-waiting.webp) | FD-11 | 3.3, 3.4 | [7](#choice-7), [11](#choice-11) |
| [No linked adult](index.html#learner/no-adult) | [لا يوجد شخص بالغ مرتبط](index.html#learner/no-adult?lang=ar) | [Sheet](shots/learner-no-adult.webp) | FD-11 | 3.3, 3.4 | [4](#choice-4), [8](#choice-8) |
| [Request failed](index.html#learner/send-failed) | [تعذر إرسال الطلب](index.html#learner/send-failed?lang=ar) | [Sheet](shots/learner-send-failed.webp) | FD-02, FD-11 | 3.2, 3.3, 3.4 | [11](#choice-11) |
| [Already asked](index.html#learner/already) | [سبق تقديم الطلب](index.html#learner/already?lang=ar) | [Sheet](shots/learner-already.webp) | FD-11 | 3.2, 3.4 | [11](#choice-11) |
| [Permission granted](index.html#learner/yes) | [السماح بالمغادرة](index.html#learner/yes?lang=ar) | [Sheet](shots/learner-yes.webp) | FD-11 | 3.2, 3.4 | [4](#choice-4) |
| [Not yet](index.html#learner/not-yet) | [ليس بعد](index.html#learner/not-yet?lang=ar) | [Sheet](shots/learner-not-yet.webp) | FD-11, FD-15 | 3.3, 3.4 | [7](#choice-7) |
| [No answer yet](index.html#learner/no-answer) | [لم يصل رد بعد](index.html#learner/no-answer?lang=ar) | [Sheet](shots/learner-no-answer.webp) | FD-11 | 3.3, 3.4 | [7](#choice-7) |

#### How Focus ends · نهاية التركيز

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Focus time ended](index.html#learner/time-up) | [انتهى وقت التركيز](index.html#learner/time-up?lang=ar) | [Sheet](shots/learner-time-up.webp) | FD-11 | 3.3, 3.4 | [12](#choice-12) |
| [Lesson completed](index.html#learner/done) | [اكتمل الدرس](index.html#learner/done?lang=ar) | [Sheet](shots/learner-done.webp) | FD-11 | 3.3, 3.4 | [12](#choice-12) |
| [An adult ended Focus](index.html#learner/ended) | [أنهى شخص بالغ التركيز](index.html#learner/ended?lang=ar) | [Sheet](shots/learner-ended.webp) | FD-11 | 3.3, 3.4 | [4](#choice-4) |
| [Saved and left](index.html#learner/saved) | [تم الحفظ والمغادرة](index.html#learner/saved?lang=ar) | [Sheet](shots/learner-saved.webp) | FD-11 | 3.3, 3.4 | [6](#choice-6) |
| [Back to Today](index.html#learner/home) | [العودة إلى اليوم](index.html#learner/home?lang=ar) | [Sheet](shots/learner-home.webp) | FD-11 | 3.3, 3.4 | [5](#choice-5) |

#### Connection and recovery · الاتصال والاستعادة

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Offline](index.html#learner/offline) | [غير متصل](index.html#learner/offline?lang=ar) | [Sheet](shots/learner-offline.webp) | FD-11 | 3.2, 3.3 | [12](#choice-12) |
| [Reconnecting](index.html#learner/reconnecting) | [إعادة الاتصال](index.html#learner/reconnecting?lang=ar) | [Sheet](shots/learner-reconnecting.webp) | FD-11 | 3.2, 3.3 | [12](#choice-12) |
| [Could not check](index.html#learner/unknown) | [تعذر التحقق](index.html#learner/unknown?lang=ar) | [Sheet](shots/learner-unknown.webp) | FD-11, FD-17 | 3.2, 3.3 | [12](#choice-12) |
| [In-app guard only](index.html#learner/degraded) | [الحماية داخل التطبيق فقط](index.html#learner/degraded?lang=ar) | [Sheet](shots/learner-degraded.webp) | FD-17 | 3.2, 3.3 | [6](#choice-6) |
| [Offline adult recovery](index.html#learner/recovery) | [استعادة البالغ دون اتصال](index.html#learner/recovery?lang=ar) | [Sheet](shots/learner-recovery.webp) | FD-05 | 3.2, 3.3 | [9](#choice-9), [10](#choice-10) |
| [Recovery refused](index.html#learner/recover-failed) | [رفض الاستعادة](index.html#learner/recover-failed?lang=ar) | [Sheet](shots/learner-recover-failed.webp) | FD-05 | 3.2, 3.3 | [9](#choice-9), [10](#choice-10) |
| [Cannot use Focus](index.html#learner/unsupported) | [التركيز غير متاح](index.html#learner/unsupported?lang=ar) | [Sheet](shots/learner-unsupported.webp) | FD-17 | 3.2, 3.3 | [6](#choice-6) |

#### Device protection · حماية الجهاز

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [iOS app shield](index.html#learner/shield) | [حماية التطبيقات في iOS](index.html#learner/shield?lang=ar) | [Sheet](shots/learner-shield.webp) | FD-20 | 3.2, 3.4, 3.5 | [6](#choice-6) |
| [Emergency exit](index.html#learner/emergency) | [الخروج في حالة طارئة](index.html#learner/emergency?lang=ar) | [Sheet](shots/learner-emergency.webp) | FD-05 | 3.2, 3.3 | [10](#choice-10) |
| [Emergency exit confirmed](index.html#learner/emergency-off) | [تأكيد الخروج الطارئ](index.html#learner/emergency-off?lang=ar) | [Sheet](shots/learner-emergency-off.webp) | FD-05 | 3.2, 3.3 | [10](#choice-10), [11](#choice-11) |
| [Exit unconfirmed](index.html#learner/emergency-failed) | [تعذر تأكيد الخروج](index.html#learner/emergency-failed?lang=ar) | [Sheet](shots/learner-emergency-failed.webp) | FD-05 | 3.2, 3.3 | [10](#choice-10) |
| [Pad • verified lock](index.html#learner/pad-locked) | [الجهاز اللوحي • تأكيد القفل](index.html#learner/pad-locked?lang=ar) | [Sheet](shots/learner-pad-locked.webp) | FD-04 | 3.2, 3.3 | [9](#choice-9) |
| [Pad • pinned](index.html#learner/pad-pinned) | [الجهاز اللوحي • مثبّت](index.html#learner/pad-pinned?lang=ar) | [Sheet](shots/learner-pad-pinned.webp) | FD-04, FD-17 | 3.2, 3.3 | [9](#choice-9) |
| [Pad • lock unavailable](index.html#learner/pad-failed) | [الجهاز اللوحي • تعذر القفل](index.html#learner/pad-failed?lang=ar) | [Sheet](shots/learner-pad-failed.webp) | FD-04 | 3.2, 3.3 | [9](#choice-9) |
| [Pad • adult override](index.html#learner/pad-access) | [الجهاز اللوحي • دخول البالغ](index.html#learner/pad-access?lang=ar) | [Sheet](shots/learner-pad-access.webp) | FD-04 | 3.2, 3.3 | [9](#choice-9) |

#### Here if you need it · نحن هنا لمساعدتك

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Calm corner](index.html#learner/calm) | [ركن الهدوء](index.html#learner/calm?lang=ar) | [Sheet](shots/learner-calm.webp) | FD-09, FD-13 | 3.3, 3.4 | [10](#choice-10) |
| [Ask for help](index.html#learner/adult) | [طلب المساعدة](index.html#learner/adult?lang=ar) | [Sheet](shots/learner-adult.webp) | FD-09, FD-24 | 3.2, 3.3, 3.4 | [11](#choice-11) |
| [Help request failed](index.html#learner/adult-failed) | [تعذر طلب المساعدة](index.html#learner/adult-failed?lang=ar) | [Sheet](shots/learner-adult-failed.webp) | FD-02, FD-24 | 3.2, 3.3, 3.4 | [11](#choice-11) |
| [Talk board](index.html#learner/board) | [لوحة التواصل](index.html#learner/board?lang=ar) | [Sheet](shots/learner-board.webp) | FD-03, FD-12 | 3.3, 3.4 | [12](#choice-12) |
| [Take a break](index.html#learner/break) | [استراحة](index.html#learner/break?lang=ar) | [Sheet](shots/learner-break.webp) | FD-09, FD-13 | 3.3, 3.4 | [12](#choice-12) |

### Family workspace

78 screens · [Back to directory](#screen-directory)

#### Family · الأسرة

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Family home](index.html#family/home) | [الرئيسية للأسرة](index.html#family/home?lang=ar) | [Sheet](shots/family-home.webp) | FD-01, FD-15, FD-16 | 3.4 | [15](#choice-15) |
| [Progress](index.html#family/progress) | [التقدّم](index.html#family/progress?lang=ar) | [Sheet](shots/family-progress.webp) | FD-01, FD-15, FD-16 | 3.4 | [15](#choice-15) |
| [Learning plan](index.html#family/plan) | [خطة التعلّم](index.html#family/plan?lang=ar) | [Sheet](shots/family-plan.webp) | FD-01, FD-15, FD-16 | 3.4 | [15](#choice-15) |
| [Account menu](index.html#family/account) | [قائمة الحساب](index.html#family/account?lang=ar) | [Sheet](shots/family-account.webp) | FD-01, FD-15, FD-16 | 3.4 | [15](#choice-15) |
| [Focus Center](index.html#family/settings) | [مركز التركيز](index.html#family/settings?lang=ar) | [Sheet](shots/family-settings.webp) | FD-01, FD-15, FD-16 | 3.2, 3.4 | [15](#choice-15) |

#### Requests · الطلبات

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Open request](index.html#family/requests) | [طلب مفتوح](index.html#family/requests?lang=ar) | [Sheet](shots/family-requests.webp) | FD-01, FD-02, FD-15 | 3.2, 3.4 | [4](#choice-4), [7](#choice-7), [11](#choice-11), [15](#choice-15) |
| [Confirm browser unlock](index.html#family/confirm) | [تأكيد فتح الدرس](index.html#family/confirm?lang=ar) | [Sheet](shots/family-confirm.webp) | FD-01, FD-02, FD-15 | 3.2, 3.4 | [4](#choice-4), [7](#choice-7), [11](#choice-11), [15](#choice-15) |
| [Browser released](index.html#family/approved) | [تم فتح الدرس](index.html#family/approved?lang=ar) | [Sheet](shots/family-approved.webp) | FD-01, FD-02, FD-15 | 3.2, 3.4 | [4](#choice-4), [7](#choice-7), [11](#choice-11), [15](#choice-15) |
| [Not yet](index.html#family/later) | [ليس الآن](index.html#family/later?lang=ar) | [Sheet](shots/family-later.webp) | FD-01, FD-02, FD-15 | 3.2, 3.4 | [4](#choice-4), [7](#choice-7), [11](#choice-11), [15](#choice-15) |
| [Request timed out](index.html#family/timed-out) | [انتهت مهلة الطلب](index.html#family/timed-out?lang=ar) | [Sheet](shots/family-timed-out.webp) | FD-01, FD-02, FD-15 | 3.2, 3.4 | [4](#choice-4), [7](#choice-7), [11](#choice-11), [15](#choice-15) |
| [Messages and alerts](index.html#family/messages) | [الرسائل والتنبيهات](index.html#family/messages?lang=ar) | [Sheet](shots/family-messages.webp) | FD-01, FD-02, FD-15 | 3.2, 3.4 | [4](#choice-4), [7](#choice-7), [11](#choice-11), [15](#choice-15) |
| [Push preview](index.html#family/push) | [معاينة الإشعار](index.html#family/push?lang=ar) | [Sheet](shots/family-push.webp) | FD-01, FD-02, FD-15 | 3.2, 3.4 | [4](#choice-4), [7](#choice-7), [11](#choice-11), [15](#choice-15) |
| [Delivery status](index.html#family/alerts) | [حالة التسليم](index.html#family/alerts?lang=ar) | [Sheet](shots/family-alerts.webp) | FD-01, FD-02, FD-15 | 3.2, 3.4 | [4](#choice-4), [7](#choice-7), [11](#choice-11), [15](#choice-15) |
| [Alert delivery failed](index.html#family/undelivered) | [تعذّر تسليم التنبيه](index.html#family/undelivered?lang=ar) | [Sheet](shots/family-undelivered.webp) | FD-01, FD-02, FD-15 | 3.2, 3.4 | [4](#choice-4), [7](#choice-7), [11](#choice-11), [15](#choice-15) |

#### Sessions · الجلسات

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Current sessions](index.html#family/live) | [الجلسات الحالية](index.html#family/live?lang=ar) | [Sheet](shots/family-live.webp) | FD-01, FD-14, FD-16, FD-17, FD-28 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6), [12](#choice-12), [15](#choice-15) |
| [Checking sessions](index.html#family/loading) | [جارٍ التحقق من الجلسات](index.html#family/loading?lang=ar) | [Sheet](shots/family-loading.webp) | FD-01, FD-14, FD-16, FD-17, FD-28 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6), [12](#choice-12), [15](#choice-15) |
| [Last seen](index.html#family/stale) | [آخر ظهور](index.html#family/stale?lang=ar) | [Sheet](shots/family-stale.webp) | FD-01, FD-14, FD-16, FD-17, FD-28 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6), [12](#choice-12), [15](#choice-15) |
| [Status unavailable](index.html#family/unavailable) | [الحالة غير متاحة](index.html#family/unavailable?lang=ar) | [Sheet](shots/family-unavailable.webp) | FD-01, FD-14, FD-16, FD-17, FD-28 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6), [12](#choice-12), [15](#choice-15) |
| [No active sessions](index.html#family/empty) | [لا توجد جلسات نشطة](index.html#family/empty?lang=ar) | [Sheet](shots/family-empty.webp) | FD-01, FD-14, FD-16, FD-17, FD-28 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6), [12](#choice-12), [15](#choice-15) |
| [Focus paused](index.html#family/paused) | [توقّف التركيز مؤقتًا](index.html#family/paused?lang=ar) | [Sheet](shots/family-paused.webp) | FD-01, FD-14, FD-16, FD-17, FD-28 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6), [12](#choice-12), [15](#choice-15) |
| [Session history](index.html#family/history) | [سجل الجلسات](index.html#family/history?lang=ar) | [Sheet](shots/family-history.webp) | FD-01, FD-14, FD-16, FD-17, FD-28 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6), [12](#choice-12), [15](#choice-15) |
| [History unavailable](index.html#family/history-error) | [السجل غير متاح](index.html#family/history-error?lang=ar) | [Sheet](shots/family-history-error.webp) | FD-01, FD-14, FD-16, FD-17, FD-28 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6), [12](#choice-12), [15](#choice-15) |

#### Device release · رفع القفل

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Confirm device release](index.html#family/release) | [تأكيد رفع القفل عن الجهاز](index.html#family/release?lang=ar) | [Sheet](shots/family-release.webp) | FD-14, FD-17 | 3.3, 3.4 | [4](#choice-4), [9](#choice-9), [10](#choice-10) |
| [Waiting for device](index.html#family/pending) | [بانتظار الجهاز](index.html#family/pending?lang=ar) | [Sheet](shots/family-pending.webp) | FD-14, FD-17 | 3.2, 3.4 | [4](#choice-4), [9](#choice-9), [10](#choice-10) |
| [Release failed](index.html#family/failed) | [تعذّر رفع القفل](index.html#family/failed?lang=ar) | [Sheet](shots/family-failed.webp) | FD-14, FD-17 | 3.2, 3.4 | [4](#choice-4), [9](#choice-9), [10](#choice-10) |
| [Release timed out](index.html#family/no-reply) | [انتهت مهلة رفع القفل](index.html#family/no-reply?lang=ar) | [Sheet](shots/family-no-reply.webp) | FD-14, FD-17 | 3.2, 3.4 | [4](#choice-4), [9](#choice-9), [10](#choice-10) |
| [Verified release](index.html#family/released) | [تأكيد رفع القفل](index.html#family/released?lang=ar) | [Sheet](shots/family-released.webp) | FD-14, FD-17 | 3.2, 3.4 | [4](#choice-4), [9](#choice-9), [10](#choice-10) |
| [Recovery code](index.html#family/recovery) | [رمز الاسترداد](index.html#family/recovery?lang=ar) | [Sheet](shots/family-recovery.webp) | FD-14, FD-17 | 3.3, 3.4 | [4](#choice-4), [9](#choice-9), [10](#choice-10) |
| [Recovery unavailable](index.html#family/recovery-failed) | [الاسترداد غير متاح](index.html#family/recovery-failed?lang=ar) | [Sheet](shots/family-recovery-failed.webp) | FD-14, FD-17 | 3.3, 3.4 | [4](#choice-4), [9](#choice-9), [10](#choice-10) |

#### Rules · القواعد

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Protection by platform](index.html#family/platforms) | [الحماية حسب المنصة](index.html#family/platforms?lang=ar) | [Sheet](shots/family-platforms.webp) | FD-04, FD-05, FD-17, FD-19 | 3.2, 3.5 | [4](#choice-4), [6](#choice-6), [8](#choice-8), [9](#choice-9), [15](#choice-15) |
| [Privacy](index.html#family/privacy) | [الخصوصية](index.html#family/privacy?lang=ar) | [Sheet](shots/family-privacy.webp) | FD-04, FD-05, FD-17, FD-19 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6), [8](#choice-8), [9](#choice-9), [15](#choice-15) |
| [Schedule and limits](index.html#family/policy) | [الجدول والحدود](index.html#family/policy?lang=ar) | [Sheet](shots/family-policy.webp) | FD-04, FD-05, FD-17, FD-19 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6), [8](#choice-8), [9](#choice-9), [15](#choice-15) |
| [Rules saved](index.html#family/saved) | [تم حفظ القواعد](index.html#family/saved?lang=ar) | [Sheet](shots/family-saved.webp) | FD-04, FD-05, FD-17, FD-19 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6), [8](#choice-8), [9](#choice-9), [15](#choice-15) |
| [Rules not saved](index.html#family/save-failed) | [تعذّر حفظ القواعد](index.html#family/save-failed?lang=ar) | [Sheet](shots/family-save-failed.webp) | FD-04, FD-05, FD-17, FD-19 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6), [8](#choice-8), [9](#choice-9), [15](#choice-15) |

#### Devices · الأجهزة

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Linked devices](index.html#family/devices) | [الأجهزة المرتبطة](index.html#family/devices?lang=ar) | [Sheet](shots/family-devices.webp) | FD-14, FD-16, FD-17 | 3.4, 3.5 | [6](#choice-6), [15](#choice-15) |
| [Confirm removal](index.html#family/remove) | [تأكيد إزالة الجهاز](index.html#family/remove?lang=ar) | [Sheet](shots/family-remove.webp) | FD-14, FD-16, FD-17 | 3.4, 3.5 | [6](#choice-6), [15](#choice-15) |
| [Device removed](index.html#family/removed) | [تمت إزالة الجهاز](index.html#family/removed?lang=ar) | [Sheet](shots/family-removed.webp) | FD-14, FD-16, FD-17 | 3.4, 3.5 | [6](#choice-6), [15](#choice-15) |
| [Link a device](index.html#family/pair) | [ربط جهاز](index.html#family/pair?lang=ar) | [Sheet](shots/family-pair.webp) | FD-14, FD-16, FD-17 | 3.4, 3.5 | [6](#choice-6), [15](#choice-15) |
| [One-time pairing code](index.html#family/code) | [رمز ربط لمرة واحدة](index.html#family/code?lang=ar) | [Sheet](shots/family-code.webp) | FD-14, FD-16, FD-17 | 3.4, 3.5 | [6](#choice-6), [15](#choice-15) |
| [Enter code on learner device](index.html#family/enter) | [إدخال الرمز على جهاز المتعلّم](index.html#family/enter?lang=ar) | [Sheet](shots/family-enter.webp) | FD-14, FD-16, FD-17 | 3.4, 3.5 | [6](#choice-6), [15](#choice-15) |
| [Awaiting approval](index.html#family/waiting) | [بانتظار الموافقة](index.html#family/waiting?lang=ar) | [Sheet](shots/family-waiting.webp) | FD-14, FD-16, FD-17 | 3.4, 3.5 | [6](#choice-6), [15](#choice-15) |
| [Parent confirmation](index.html#family/connect) | [تأكيد ولي الأمر](index.html#family/connect?lang=ar) | [Sheet](shots/family-connect.webp) | FD-14, FD-16, FD-17 | 3.4, 3.5 | [6](#choice-6), [15](#choice-15) |
| [Confirm reassignment](index.html#family/reassign) | [تأكيد نقل الجهاز](index.html#family/reassign?lang=ar) | [Sheet](shots/family-reassign.webp) | FD-14, FD-16, FD-17 | 3.4, 3.5 | [6](#choice-6), [15](#choice-15) |
| [Link confirmed](index.html#family/linked) | [تم تأكيد الربط](index.html#family/linked?lang=ar) | [Sheet](shots/family-linked.webp) | FD-14, FD-16, FD-17 | 3.4, 3.5 | [6](#choice-6), [15](#choice-15) |
| [Choose protection](index.html#family/setup) | [اختيار الحماية](index.html#family/setup?lang=ar) | [Sheet](shots/family-setup.webp) | FD-14, FD-16, FD-17 | 3.4, 3.5 | [6](#choice-6), [15](#choice-15) |
| [Enrolled Pad](index.html#family/pad) | [جهاز مسجّل](index.html#family/pad?lang=ar) | [Sheet](shots/family-pad.webp) | FD-14, FD-16, FD-17 | 3.4, 3.5 | [6](#choice-6), [15](#choice-15) |

#### Protection test · اختبار الحماية

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Screen Time permission](index.html#family/ios) | [إذن مدة استخدام الجهاز](index.html#family/ios?lang=ar) | [Sheet](shots/family-ios.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14) |
| [Choose shields](index.html#family/ios-select) | [اختيار ما سيُحجب](index.html#family/ios-select?lang=ar) | [Sheet](shots/family-ios-select.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14) |
| [Check shields](index.html#family/ios-check) | [اختبار الحجب](index.html#family/ios-check?lang=ar) | [Sheet](shots/family-ios-check.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14) |
| [Check pinning](index.html#family/android) | [اختبار تثبيت الشاشة](index.html#family/android?lang=ar) | [Sheet](shots/family-android.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14) |
| [Check managed mode](index.html#family/managed) | [اختبار الجهاز المُدار](index.html#family/managed?lang=ar) | [Sheet](shots/family-managed.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14) |
| [Setup complete](index.html#family/ready) | [اكتمل الإعداد](index.html#family/ready?lang=ar) | [Sheet](shots/family-ready.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14) |
| [Guard only](index.html#family/guard) | [حماية داخل التطبيق فقط](index.html#family/guard?lang=ar) | [Sheet](shots/family-guard.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14) |

#### Setup issues · مشكلات الإعداد

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Couldn’t remove device](index.html#family/remove-failed) | [تعذّرت إزالة الجهاز](index.html#family/remove-failed?lang=ar) | [Sheet](shots/family-remove-failed.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Couldn’t create a code](index.html#family/pair-failed) | [تعذّر إنشاء رمز](index.html#family/pair-failed?lang=ar) | [Sheet](shots/family-pair-failed.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Check the code](index.html#family/invalid) | [تحقّق من الرمز](index.html#family/invalid?lang=ar) | [Sheet](shots/family-invalid.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Can’t reach the service](index.html#family/offline) | [تعذّر الاتصال بالخدمة](index.html#family/offline?lang=ar) | [Sheet](shots/family-offline.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Code expired](index.html#family/expired) | [انتهت صلاحية الرمز](index.html#family/expired?lang=ar) | [Sheet](shots/family-expired.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Couldn’t link this device](index.html#family/denied) | [تعذّر ربط هذا الجهاز](index.html#family/denied?lang=ar) | [Sheet](shots/family-denied.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Link declined](index.html#family/declined) | [رُفض الربط](index.html#family/declined?lang=ar) | [Sheet](shots/family-declined.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Code cancelled](index.html#family/revoked) | [أُلغي الرمز](index.html#family/revoked?lang=ar) | [Sheet](shots/family-revoked.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Already linked](index.html#family/already) | [الجهاز مرتبط بالفعل](index.html#family/already?lang=ar) | [Sheet](shots/family-already.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Device already enrolled](index.html#family/duplicate) | [الجهاز مسجّل بالفعل](index.html#family/duplicate?lang=ar) | [Sheet](shots/family-duplicate.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Link not confirmed](index.html#family/link-failed) | [لم يتأكد الربط](index.html#family/link-failed?lang=ar) | [Sheet](shots/family-link-failed.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Can’t check Focus access](index.html#family/entitlement-failed) | [تعذّر التحقق من الاشتراك](index.html#family/entitlement-failed?lang=ar) | [Sheet](shots/family-entitlement-failed.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Device protection unavailable](index.html#family/missing) | [حماية الجهاز غير متاحة](index.html#family/missing?lang=ar) | [Sheet](shots/family-missing.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Permission declined](index.html#family/ios-denied) | [رُفض الإذن](index.html#family/ios-denied?lang=ar) | [Sheet](shots/family-ios-denied.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Screen Time restricted](index.html#family/ios-restricted) | [مدة استخدام الجهاز مقيّدة](index.html#family/ios-restricted?lang=ar) | [Sheet](shots/family-ios-restricted.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Permission check interrupted](index.html#family/ios-auth-failed) | [توقّف التحقّق من الإذن](index.html#family/ios-auth-failed?lang=ar) | [Sheet](shots/family-ios-auth-failed.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Nothing selected](index.html#family/ios-none) | [لم يتم اختيار شيء](index.html#family/ios-none?lang=ar) | [Sheet](shots/family-ios-none.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Shield not verified](index.html#family/ios-readback) | [لم يتأكد الحجب](index.html#family/ios-readback?lang=ar) | [Sheet](shots/family-ios-readback.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [End time not scheduled](index.html#family/ios-schedule) | [تعذّر جدولة وقت الانتهاء](index.html#family/ios-schedule?lang=ar) | [Sheet](shots/family-ios-schedule.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [No background response](index.html#family/ios-extension) | [لا استجابة من خدمة الخلفية](index.html#family/ios-extension?lang=ar) | [Sheet](shots/family-ios-extension.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Shield removal unverified](index.html#family/ios-clear) | [لم تتأكد إزالة الحجب](index.html#family/ios-clear?lang=ar) | [Sheet](shots/family-ios-clear.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Shield check incomplete](index.html#family/ios-unknown) | [لم يكتمل اختبار الحجب](index.html#family/ios-unknown?lang=ar) | [Sheet](shots/family-ios-unknown.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Pinning postponed](index.html#family/android-cancel) | [أُجّل التثبيت](index.html#family/android-cancel?lang=ar) | [Sheet](shots/family-android-cancel.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Couldn’t start protection](index.html#family/android-engage) | [تعذّر تشغيل الحماية](index.html#family/android-engage?lang=ar) | [Sheet](shots/family-android-engage.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |
| [Unlock not verified](index.html#family/android-release) | [لم يتأكد رفع القفل](index.html#family/android-release?lang=ar) | [Sheet](shots/family-android-release.webp) | FD-16, FD-17 | 3.2, 3.5 | [6](#choice-6), [14](#choice-14), [15](#choice-15) |

### School, billing and administration

48 screens · [Back to directory](#screen-directory)

#### School and care · المدرسة والرعاية

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [My class](index.html#more/class) | [صفّي](index.html#more/class?lang=ar) | [Sheet](shots/more-class.webp) | FD-15, FD-23, FF-04 | 3.2, 3.4 | [4](#choice-4), [5](#choice-5) |
| [Class release review](index.html#more/teacher-confirm) | [مراجعة إنهاء الجلسة في الصف](index.html#more/teacher-confirm?lang=ar) | [Sheet](shots/more-teacher-confirm.webp) | FD-15, FD-23, FF-04 | 3.2, 3.4 | [4](#choice-4), [5](#choice-5) |
| [Class release status](index.html#more/teacher-answer) | [حالة إنهاء جلسة الصف](index.html#more/teacher-answer?lang=ar) | [Sheet](shots/more-teacher-answer.webp) | FD-15, FD-23, FF-04 | 3.2, 3.4 | [4](#choice-4), [5](#choice-5) |
| [Caregiver home](index.html#more/caregiver) | [الرئيسية لمقدّم الرعاية](index.html#more/caregiver?lang=ar) | [Sheet](shots/more-caregiver.webp) | FD-15, FD-23, FF-04 | 3.2, 3.4 | [8](#choice-8) |
| [One delegated session](index.html#more/caregiver-session) | [جلسة واحدة بتفويض](index.html#more/caregiver-session?lang=ar) | [Sheet](shots/more-caregiver-session.webp) | FD-15, FD-23, FF-04 | 3.2, 3.4 | [4](#choice-4), [8](#choice-8) |
| [Caregiver review](index.html#more/caregiver-confirm) | [مراجعة مقدّم الرعاية](index.html#more/caregiver-confirm?lang=ar) | [Sheet](shots/more-caregiver-confirm.webp) | FD-15, FD-23, FF-04 | 3.2, 3.4 | [4](#choice-4), [8](#choice-8) |
| [Caregiver response](index.html#more/caregiver-answer) | [ردّ مقدّم الرعاية](index.html#more/caregiver-answer?lang=ar) | [Sheet](shots/more-caregiver-answer.webp) | FD-15, FD-23, FF-04 | 3.2, 3.4 | [4](#choice-4), [8](#choice-8) |

#### Billing · الفوترة

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Focus add-on](index.html#more/billing) | [إضافة التركيز](index.html#more/billing?lang=ar) | [Sheet](shots/more-billing.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [Review purchase](index.html#more/purchase) | [مراجعة الشراء](index.html#more/purchase?lang=ar) | [Sheet](shots/more-purchase.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [Buy in the store](index.html#more/store) | [الشراء من المتجر](index.html#more/store?lang=ar) | [Sheet](shots/more-store.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [Store confirmation pending](index.html#more/store-pending) | [بانتظار تأكيد المتجر](index.html#more/store-pending?lang=ar) | [Sheet](shots/more-store-pending.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [Managed by the store](index.html#more/store-active) | [يديره المتجر](index.html#more/store-active?lang=ar) | [Sheet](shots/more-store-active.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [No purchase to restore](index.html#more/store-empty) | [لا مشتريات لاستعادتها](index.html#more/store-empty?lang=ar) | [Sheet](shots/more-store-empty.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [Payment pending](index.html#more/pending) | [الدفعة معلّقة](index.html#more/pending?lang=ar) | [Sheet](shots/more-pending.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [Checkout unavailable](index.html#more/failure) | [تعذّر إتمام الدفع](index.html#more/failure?lang=ar) | [Sheet](shots/more-failure.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [Subscription active](index.html#more/active) | [اشتراك نشط](index.html#more/active?lang=ar) | [Sheet](shots/more-active.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [Confirm cancellation](index.html#more/cancel) | [تأكيد الإلغاء](index.html#more/cancel?lang=ar) | [Sheet](shots/more-cancel.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [Scheduled to end](index.html#more/cancelled) | [تم تحديد موعد الانتهاء](index.html#more/cancelled?lang=ar) | [Sheet](shots/more-cancelled.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [Payment retry](index.html#more/payment) | [إعادة محاولة الدفع](index.html#more/payment?lang=ar) | [Sheet](shots/more-payment.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [Included on the Pad](index.html#more/included) | [مضمّن على جهاز باد](index.html#more/included?lang=ar) | [Sheet](shots/more-included.webp) | FD-16, FD-30 | 3.4, 3.5 | [14](#choice-14), [15](#choice-15) |
| [Billing status unavailable](index.html#more/billing-unavailable) | [حالة الفوترة غير متاحة](index.html#more/billing-unavailable?lang=ar) | [Sheet](shots/more-billing-unavailable.webp) | FD-16, FD-30 | 3.2, 3.4 | [14](#choice-14), [15](#choice-15) |

#### Email · البريد الإلكتروني

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Release request](index.html#more/email-alert) | [طلب إنهاء الجلسة](index.html#more/email-alert?lang=ar) | [Sheet](shots/more-email-alert.webp) | FD-02, FD-22 | 3.2, 3.4 | [11](#choice-11), [14](#choice-14) |
| [Purchase receipt](index.html#more/email-billing) | [إيصال الشراء](index.html#more/email-billing?lang=ar) | [Sheet](shots/more-email-billing.webp) | FD-02, FD-22 | 3.2, 3.4 | [11](#choice-11), [14](#choice-14) |
| [Cancellation receipt](index.html#more/email-cancel) | [إشعار الإلغاء](index.html#more/email-cancel?lang=ar) | [Sheet](shots/more-email-cancel.webp) | FD-02, FD-22 | 3.2, 3.4 | [11](#choice-11), [14](#choice-14) |
| [Payment reminder](index.html#more/email-payment) | [تذكير بالدفع](index.html#more/email-payment?lang=ar) | [Sheet](shots/more-email-payment.webp) | FD-02, FD-22 | 3.2, 3.4 | [11](#choice-11), [14](#choice-14) |

#### District · المنطقة التعليمية

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [District fleet](index.html#more/fleet) | [أجهزة المنطقة التعليمية](index.html#more/fleet?lang=ar) | [Sheet](shots/more-fleet.webp) | FD-19, FD-21 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6) |
| [District policy](index.html#more/policy) | [سياسة المنطقة](index.html#more/policy?lang=ar) | [Sheet](shots/more-policy.webp) | FD-19, FD-21 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6) |
| [Review changes](index.html#more/policy-review) | [مراجعة التعديلات](index.html#more/policy-review?lang=ar) | [Sheet](shots/more-policy-review.webp) | FD-19, FD-21 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6) |
| [Saved district policy](index.html#more/policy-saved) | [سياسة المنطقة المحفوظة](index.html#more/policy-saved?lang=ar) | [Sheet](shots/more-policy-saved.webp) | FD-19, FD-21 | 3.2, 3.4 | [4](#choice-4), [6](#choice-6) |

#### Platform · المنصة

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Focus Ops](index.html#more/ops) | [عمليات التركيز](index.html#more/ops?lang=ar) | [Sheet](shots/more-ops.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |
| [Browser sessions](index.html#more/browsers) | [جلسات المتصفّح](index.html#more/browsers?lang=ar) | [Sheet](shots/more-browsers.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |
| [Registered devices](index.html#more/devices) | [الأجهزة المسجّلة](index.html#more/devices?lang=ar) | [Sheet](shots/more-devices.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |
| [Release history](index.html#more/releases) | [سجلّ الإنهاء](index.html#more/releases?lang=ar) | [Sheet](shots/more-releases.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |
| [Access records](index.html#more/subscriptions) | [سجلّات الوصول](index.html#more/subscriptions?lang=ar) | [Sheet](shots/more-subscriptions.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |
| [Release confirmation](index.html#more/ops-confirm) | [تأكيد إنهاء الجلسة](index.html#more/ops-confirm?lang=ar) | [Sheet](shots/more-ops-confirm.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |
| [Verify identity](index.html#more/step-up) | [التحقّق من الهوية](index.html#more/step-up?lang=ar) | [Sheet](shots/more-step-up.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |
| [Awaiting a device](index.html#more/ops-queued) | [بانتظار ردّ الجهاز](index.html#more/ops-queued?lang=ar) | [Sheet](shots/more-ops-queued.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |
| [Restrict a device](index.html#more/quarantine) | [تقييد جهاز](index.html#more/quarantine?lang=ar) | [Sheet](shots/more-quarantine.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |
| [Verify restriction](index.html#more/verify-quarantine) | [التحقّق قبل التقييد](index.html#more/verify-quarantine?lang=ar) | [Sheet](shots/more-verify-quarantine.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |
| [Device restricted](index.html#more/isolated) | [تم تقييد الجهاز](index.html#more/isolated?lang=ar) | [Sheet](shots/more-isolated.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |
| [Verification failed](index.html#more/ops-refused) | [تعذّر التحقّق](index.html#more/ops-refused?lang=ar) | [Sheet](shots/more-ops-refused.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |
| [Missing service data](index.html#more/ops-unavailable) | [بيانات الخدمة غير متاحة](index.html#more/ops-unavailable?lang=ar) | [Sheet](shots/more-ops-unavailable.webp) | FD-21, FF-12 | 3.2, 3.4 | [4](#choice-4), [11](#choice-11) |

#### Public site · الموقع العام

| English | العربية | Screenshot | Findings | BRIEF | Choices |
| --- | --- | --- | --- | --- | --- |
| [Focus available](index.html#more/available) | [التركيز متاح](index.html#more/available?lang=ar) | [Sheet](shots/more-available.webp) | FD-05, FD-17, FD-18, FD-29 | 3.2, 3.4 | [6](#choice-6), [10](#choice-10), [14](#choice-14) |
| [Focus unavailable](index.html#more/unavailable) | [التركيز غير متاح](index.html#more/unavailable?lang=ar) | [Sheet](shots/more-unavailable.webp) | FD-05, FD-17, FD-18, FD-29 | 3.2, 3.4 | [6](#choice-6), [10](#choice-10), [14](#choice-14) |
| [Pricing card](index.html#more/pricing) | [بطاقة السعر](index.html#more/pricing?lang=ar) | [Sheet](shots/more-pricing.webp) | FD-05, FD-17, FD-18, FD-29 | 3.2, 3.4 | [6](#choice-6), [10](#choice-10), [14](#choice-14) |
| [Help centre](index.html#more/help) | [مركز المساعدة](index.html#more/help?lang=ar) | [Sheet](shots/more-help.webp) | FD-05, FD-17, FD-18, FD-29 | 3.2, 3.4 | [6](#choice-6), [10](#choice-10), [14](#choice-14) |
| [Set up Focus](index.html#more/help-setup) | [إعداد التركيز](index.html#more/help-setup?lang=ar) | [Sheet](shots/more-help-setup.webp) | FD-05, FD-17, FD-18, FD-29 | 3.2, 3.4 | [6](#choice-6), [10](#choice-10), [14](#choice-14) |
| [Help someone leave](index.html#more/help-release) | [المساعدة على الخروج](index.html#more/help-release?lang=ar) | [Sheet](shots/more-help-release.webp) | FD-05, FD-17, FD-18, FD-29 | 3.2, 3.3, 3.4 | [6](#choice-6), [10](#choice-10), [14](#choice-14) |

[Back to screen directory](#screen-directory) · [Open the preview](index.html)
