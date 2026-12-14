# D18 staff journeys for review

Open [the width viewer](sizes.html) in a browser from a local checkout. No build, account or server is needed. Choose a width in CSS pixels or keep **Auto**. A frame wider than your screen scrolls horizontally to preserve the size of controls. You can also open [the console directly](index.html).

Use **Browse samples** or **Ctrl K** to switch views. The language link switches between English and Arabic. In **Preview settings**, choose Ready, Loading, Empty, Partial, Failed, Denied or Read only. A denied page shows no protected data. A partial page presents the confirmed details with editing paused. To review **choice 14**, compare [the D14 layout](index.html?page=sales) with [the internal notice](index.html?page=sales&band=1). The notice is absent from customer views.

All examples use fictional data. Use only the sample details. Changing the page, language or state reloads the example. No message is sent, permission granted, account created or payment taken. Sign-in and verification screens illustrate proposed steps. The menu is a review index across roles. It does not describe production grants.

## What to try

| Starting point | Review path |
| --- | --- |
| [Staff sign-in](index.html?page=signin) and [verification](index.html?page=mfa) | Choose the example password or Okta path. Both arrive in the same Sales workspace. |
| [Sales](index.html?page=sales) | Inspect the lead, add a contact, log outreach and set a reminder. Compare the activity history with the next step. Open a deal. |
| [Pipeline](index.html?page=pipeline) and [organization](index.html?page=tenant) | Switch leads and deals. Open a card’s move menu with the keyboard. Check the organization’s contacts and activity. |
| [Pilot](index.html?page=pilot), [provisioning](index.html?page=provision) and [deployment](index.html?page=deployment) | Select the payer and school contact, review the dates and verify. Check the pilot result separately from the invitation. Pick a deployment without entering IDs. |
| [Support](index.html?page=support) | Compare a customer reply with a private note. Record a call or meeting. Hand the case to Finance. Check the internal follow-up, then resolve the example. |
| [Care](index.html?page=care) and [Engineering](index.html?page=engineering) | Claim a follow-up or a support escalation. Care has no support-view action. |
| [Marketing](index.html?page=marketing) and [export](index.html?page=export) | Change the funnel period, prepare a price campaign and request a code. Review the consented audience and the export receipt. |
| [Finance](index.html?page=approval) | Review the drafter and first approval. Enter a reason as the second reviewer, cancel or complete verification and inspect the receipt. The example illustrates one approval policy pending an owner decision. |
| [Permissions](index.html?page=denied) | Compare denial with [read-only Finance access](index.html?page=denied&state=readonly). |
| [Security](index.html?page=security) | Review controls, risks, vendors and vulnerabilities. Expand a review to see the next action. |
| [DevOps](index.html?page=incident) | Edit the public update, review the preview and post locally. |
| [Super admin](index.html?page=activity) | Start with Sales events, filter for failure, then clear to see all teams. This illustrates the proposed combined log. The Phase 0 product still reads only the admin log. |
| [Contact](index.html?page=contact) and [request status](index.html?page=request) | Try a failed submission, keep the details and open the example case after success. |
| [Parent consent](index.html?page=consent) | Decline or allow a limited billing view. Revoke it from the banner or preview expiry. |
| [Plan](index.html?page=plan) and [quote email](index.html?page=quote) | Compare an invalid code with `WELCOME20` and check the first payment. Expand the quote terms. These are proposals, independent of live checkout and delivery. |

[Arabic Sales](index.html?page=sales&lang=ar) and [Arabic Support](index.html?page=support&lang=ar) open directly in right-to-left mode. All 23 views share [D14 styles](../2026-12-admin/admin.css) and the [D1 fonts](../2026-12-clean/assets/). Keep the sibling directories together. The image in `index.html` is the official small logo. The unbranded width viewer displays it inside the frame.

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
