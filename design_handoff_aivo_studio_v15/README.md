# Aivo Studio | Design handoff v15

Extract the full ZIP first. Open **START-HERE.html** for the visual guide, links to each original review and the implementation plan. The published [Studio](https://aivo-studio-design-review.iamofem1.chatgpt.site/) is the fastest way to try the interaction. Use fictional information only.

## Run the editable copy

For the full review, use Python 3.9 or later from this extracted folder. Some pages load JSON and browsers can block that from a double-clicked file.

- Windows PowerShell or Command Prompt, run `py -3 Preview.py`.
- macOS or Linux, run `python3 Preview.py`.
- A local page opens in your browser. Keep the terminal open. Press Ctrl+C to stop. For a manual launch, add `--no-browser` and open the printed address.
- No package installation, sign-in or service connection is required for the local preview. Some links open the published review or GitHub. Use the named local links on the guide for the bundled edition. If a demo resumes in an unexpected state, start a fresh private window.

## Choose your starting point

| You need | Open |
| --- | --- |
| Design review and navigation | [START-HERE.html](START-HERE.html) |
| Approved Studio look and interaction | [Original home](Prototype/index.html) and [screenshot](Reference/Studio-home.jpg) |
| Rules, dimensions and tokens | [Redlines](Prototype/gate3/redlines.html), [tokens](Reference/Visual/design-tokens.json) and [components](Reference/Visual/components.csv) |
| Engineering sequence and pilot | [Implementation.md](Integration/Implementation.md) and [original learner brief](Prototype/gate3b/Aivo-Learner-Master-Brief.txt) |
| What exists on main and what passed | [Evidence.md](Integration/Evidence.md) |
| Screen-by-screen mapping | [33 learner states](Integration/learner-integration.csv) |
| Contracts and content | [Template crosswalk](Integration/Template-crosswalk.csv) and [example dependencies](Integration/Example-dependencies.csv) |
| Release testing | [Acceptance matrix](Integration/Acceptance.csv) and [planner replay](Integration/Planner-replay.csv) |
| Original review files | [Source guide](Reference/README.md) and the eight ZIPs embedded in Prototype |
| Integrity | SHA256SUMS.txt lists each uncompressed file except the manifest itself. |

The review uses scripted interactions, sample profiles and illustrative lessons. Use the artwork, spacing, navigation and intended behavior as design references. Build within Aivo's web and native apps. Keep the production identity, access, progress, assessment and lesson services authoritative. No application changes, production release, approval or new certificate are included in this handoff.
