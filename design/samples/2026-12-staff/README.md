# D18 staff journeys for review

Open [the width viewer](sizes.html) in a browser from a local checkout. No build, account or server is needed. Choose a width in CSS pixels or keep **Auto**. A frame wider than your screen scrolls horizontally to preserve the size of controls. You can also open [the console directly](index.html).

Use **Browse samples** or **Ctrl K** to switch views. The language link switches between English and Arabic. In **Preview settings**, choose Ready, Loading, Empty, Partial, Failed, Denied or Read only. A denied page shows no protected data. A partial page presents the confirmed details with editing paused. The staff header follows the approved D14 layout without a red internal band.

All examples use fictional data. Use only the sample details. Changing the page, language or state reloads the example. No message is sent, permission granted, account created or payment taken. Sign-in and verification screens illustrate proposed steps. The menu is a review index across roles. It does not describe production grants.

## Parent permission for Support View

Open [web](consent.html?surface=web), [mobile](consent.html?surface=mobile), [ويب الأسرة](consent.html?surface=web&lang=ar) or [تطبيق الأسرة](consent.html?surface=mobile&lang=ar). The [width viewer](sizes.html?surface=web) has the same two screens at 1440, 1024, 768 and 390 CSS pixels. Switch language on the page. These are offline design samples for both clients. The original short example in the staff tour remains available.

Case 1042 asks about two payments. Only the parent receiving the request can decide. The examples use a ten-minute deadline within proposal 12’s 30-minute limit. Approval leaves access pending until a staff member opens the view. Select **Preview session** below the card to demonstrate that transition. During a session the banner shows the local end time and a visible revoke button. Test revocation before and during viewing. Decline keeps the case open. **Preview expiry** distinguishes an unanswered request from ended permission. Changing surface or language never extends the example deadline.

Use the preview menu for loading, unavailable and wrong-account states. These omit case data and decisions. The preview controls, local clock, payment example and simulated outcomes belong only to this review. In the implementation, use the authenticated recipient, server-confirmed case, access scope, expiry, decision, active session and revocation. A failed check cannot confirm that access has ended. A device clock must never extend access. No production URL is called by the example.

Run `python3 design/samples/2026-12-staff/verify-consent.py --chromium /path/to/chromium` locally with Playwright installed.

## What to try

| Starting point | Review path |
| --- | --- |
| [Staff sign-in](index.html?page=signin) and [verification](index.html?page=mfa) | After the example Cloudflare Access check, use the sample password and simulate MFA. Both steps share the same frame. The example ends in Sales. |
| [Sales](index.html?page=sales) | Inspect the lead, add a contact, log outreach and set a reminder. Compare the activity history with the next step. Open a deal. |
| [Pipeline](index.html?page=pipeline) and [organization](index.html?page=tenant) | Switch leads and deals. Open a card’s move menu with the keyboard. Check the organization’s contacts and activity. |
| [Pilot](index.html?page=pilot), [provisioning](index.html?page=provision) and [deployment](index.html?page=deployment) | Select the payer and school contact, review the dates and verify. Check the pilot result separately from the invitation. Pick a deployment without entering IDs. |
| [Support](index.html?page=support) | Compare a customer reply with a private note. Record a call or meeting. Hand off a refund, privacy request, Focus release or correction. Open the linked record from the receipt, compare the receiving team’s view with the private follow-up and return to the case. |
| [Care](index.html?page=care) and [Engineering](index.html?page=engineering) | Claim a follow-up or a support escalation. Care has no support-view action. |
| [Content seat](index.html?page=content) | The super admin holds the seat until a content reviewer is appointed. Submit a revision or request changes. Compare [Marketing’s read-only view](index.html?page=content&viewer=marketing) across content, corrections, sufficiency, curriculum mappings and the item bank. The view switch only changes the example. |
| [Marketing](index.html?page=marketing) and [export](index.html?page=export) | Change the funnel period, prepare a price campaign and request a code. A submitted draft is locked. Marketing cannot approve it or issue codes. Review the consented audience and the export receipt. |
| [Finance](index.html?page=approval) | Review the Marketing draft as Finance. Give a reason and simulate a passkey or security key check. Compare a regular code with [a full discount](index.html?page=approval&percent=100), [a provisioning batch](index.html?page=approval&example=provision) and [a large refund](index.html?page=approval&example=refund501). |
| [Permissions](index.html?page=denied) | Compare denial with [read-only Finance access](index.html?page=denied&state=readonly). |
| [Security](index.html?page=security) | Review controls, risks, vendors and vulnerabilities. Expand a review to see the next action. |
| [DevOps](index.html?page=incident) | Edit the public update, review the preview and post locally. |
| [Super admin](index.html?page=activity) | Start with Sales events, filter for failure, then clear to see all teams. This illustrates the proposed combined log. The Phase 0 product still reads only the admin log. |
| [Contact](index.html?page=contact) and [request status](index.html?page=request) | Try a failed submission, keep the details and open the example case after success. |
| [Parent consent](index.html?page=consent) | Decline or allow a limited billing view. Revoke it from the banner or preview expiry. |
| [Plan](index.html?page=plan) and [quote email](index.html?page=quote) | Compare an invalid code with `WELCOME20` and check the first payment. Expand the quote terms. These are proposals, independent of live checkout and delivery. |

[Arabic Sales](index.html?page=sales&lang=ar) and [Arabic Support](index.html?page=support&lang=ar) open directly in right-to-left mode. All 24 views share [D14 styles](../2026-12-admin/admin.css) and the [D1 fonts](../2026-12-clean/assets/). Keep the sibling directories together. The image in `index.html` is the official small logo. The unbranded width viewer displays it inside the frame.

## When Finance needs two reviewers

A drafter cannot issue their own request. Every 100% code and every provisioning batch requires two different approvers. For refunds and code batches, compare [USD 500](index.html?page=approval&example=batch500) with [USD 501](index.html?page=approval&example=batch501). Only amounts above USD 500 require the additional reviewer. The first approval leaves a pending record. Use **Preview as second reviewer** to record a separate reason and complete the decision. A refusal closes the request. The ten-character minimum for a reason illustrates validation in this preview.

The [adopted choices](../../../docs/agent-handoff/platform-redteam-2026-12-13/DECISIONS.md) guide this review. The sign-in preview shows the target staff path. The live SSO control is coordinated separately with route retirement. The content seat is a responsibility held by the super admin, without a new role or production grant.

## Handoff and checks

Use the [staff glossary](GLOSSARY.md), [ten-locale proposal](glossary.json) and [ordered migration](MIGRATION.md) after owner review. The [brief](../../../docs/agent-handoff/platform-redteam-2026-12-13/staff-journeys/BRIEF.md) separates the sample decisions from the backend proposals and the implementation gate.

Run these commands from the repository root. Browser checks use Python Playwright and local Chromium with networking disabled. Supply `--chromium PATH` to use an existing executable. Screenshots are optional local output.

```sh
node scripts/ci/check-official-logo.mjs
node design/samples/2026-12-staff/verify-inventory.mjs
python3 design/samples/2026-12-staff/verify.py --shots /tmp/staff-review
python3 design/samples/2026-12-staff/verify-flows.py
```

The layout check covers each default view at 1440, 1024, 768 and 390 px in both languages. It also selects six alternate states at 390 px. Add `--all-widths` to check those states at every width. It checks the embedded image hash, direction, active view, overflow, controls and restricted states. The flow check uses the viewer presets and exercises the local examples at desktop and phone widths. These checks cover the design files only. Application behavior, live grants, service writes and assistive technology still need separate verification.
