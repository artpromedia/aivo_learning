# Lead integration plan (Claude Code)

Claude Code is the lead. Devin and Antigravity write code on their own branches and stop. They never open a pull request, dispatch or re-run a workflow, or run EAS. The lead merges both branches into `ccr-20a508a2-wsuxzw`, does its own items, verifies, and opens one pull request to `main` only when the exit criteria below are met. That pull request is the first point where CI runs.

## 0. Before the agents start

1. Commit this folder on `ccr-20a508a2-wsuxzw` and push. Give both agents the resulting SHA as their base.
2. Give Devin `SHARED-BRIEF.md` and `handoff-devin.md`. Give Antigravity `SHARED-BRIEF.md` and `handoff-antigravity.md`. Each also needs `README.md` for evidence.
3. Ask a human for decisions D1, D2, D7 and D9 (`README.md`) now; D3 is decided (keep Special Needs and fix it). Neither agent is blocked on them, but the lead needs them before merge.

## 1. Lead-owned work (start while the agents run)

| ID | Work | Files |
|---|---|---|
| RT-45 | Make OTA bundles carry the production `EXPO_PUBLIC_*` values. Either pass `--environment production` to `eas update` (needs an EAS environment on expo.dev that matches `eas.json`, D7) or export `eas.json` `build.production.env` into the publish step's environment with a short `node` step. Do the same for the `validate` job's Metro export so CI checks the real payload. Add a guard that fails the publish if the exported bundle lacks the expected `EXPO_PUBLIC_AUTH_PROVIDER` value. | `.github/workflows/mobile.yml`, `scripts/ci/` |
| RT-25 | Run `npx expo prebuild -p android --no-install` in a scratch copy, read the merged manifest, and record the permissions, services and receivers. Do not commit `android/`. Propose `blockedPermissions` or a config plugin to the human (D8); it is a native change and needs a store build. | report only |
| RT-35 | After both merges, replace text arrows in learner JSX with a mirrored icon helper and add a lint rule that flags `←`, `→`, `‹`, `›` in JSX text. | files listed in RT-35 |
| RT-32 | Apply Antigravity's `accentInk` in `Calm.tsx` and `Quizzes.tsx` after merge. | Devin's files |
| RT-44 | Make release-critical tests assert what the learner reads: completion name and lesson wording, no "Jordan", PIN retry, profile tile after relaunch. Devin adds most of the flows; the lead checks they assert copy, not just testIDs. | `.maestro/flows/**`, jest |
| RT-64, RT-63 | Extend `audit-hardcoded-copy.mjs` to `.ts` files, object-literal `title/body/message/label` and accessibility props; add a check for unused demo catalog keys. Run after both merges, since it will flag strings in both lanes. | `apps/mobile/scripts/` |
| RT-24 | Switch `TeacherSyllabus.tsx` to Antigravity's `openExternal` helper. | `TeacherSyllabus.tsx` |
| RT-04 | After Devin confirms the engagement-svc check-in read route, add the learner's recent Feelings check-ins to the therapist's learner view (care-team scope only). Get the D9 specialist sign-off on the Reading sequence and Speech targets before the pull request. | therapist screens, `README.md` D9 |
| RT-43 | With a human, sign up a new email and phone parent on a production-like build and confirm Clerk bot protection does not hand off to the web. | device |

## 2. Intake of each agent branch

For each of `devin/mobile-launch-rt-learner-loop` and `antigravity/mobile-launch-rt-store-design`:

1. `git fetch origin <branch>` and read `report-<agent>.md` first.
2. Confirm the rules held: no pull request exists for the branch (`gh api "repos/artpromedia/aivo_learning/pulls?head=artpromedia:<branch>&state=all"`), no workflow run was dispatched from it, and every commit touches only its lane plus tests, catalogs and flows. If a rule was broken, stop and tell the user before merging anything.
3. For each finding marked closed, check the claimed test fails on base: copy the new test files onto a worktree at the base SHA and run them there. A test that passes on base does not prove the fix.
4. Read every hunk in the shared files the report quotes: `apps/web/messages/*.json`, `App.tsx`, `AppContext.tsx`, `packages/**`, `.maestro/**`.

## 3. Merge order and conflict hotspots

Merge Devin first, then Antigravity, then the lead items. Devin's `confirmLeave` helper (RT-12) is what makes Antigravity's staff guards (RT-41) fire on tabs and sign-out, and Devin changes the most shared state.

| Hotspot | Who touches it | How to resolve |
|---|---|---|
| `apps/web/messages/*.json` (10 files) | Both | Never resolve by hand. Run a key-wise three-way merge (snippet below), then `npm run audit:copy` and a missing-key check across all 10 files. |
| `apps/mobile/App.tsx` | Devin: `LearnerApp`, `Shell`. Antigravity: root `App` render | Disjoint regions; a textual conflict means one agent left its region. |
| `src/components/lessonShell.tsx` | Devin: `CompleteCard`. Antigravity: feedback banners | Disjoint; check both still render in `Complete.test.tsx` and the lesson shell tests. |
| `src/components/NavChromeBits.tsx` and `AppContext.tsx` | Antigravity: `NavGuardDialog` scan scope. Devin: guard loop | Run the guard tests from both branches after merge. |
| `scripts/audit-design-tokens.mjs` | Antigravity adds a target-size rule | It may flag Devin's files after merge; fix those in the lead commit. |
| `TutorStage.tsx`, `LearnerHeader.tsx`, `Quizzes.tsx`, `Calm.tsx` | Devin; Antigravity may request changes | Apply the requests in the lead commit. |

Catalog merge (run from the repo root after `git merge` stops on the JSON files):

```bash
node -e '
const {execSync}=require("child_process");const fs=require("fs");
const show=(ref,f)=>JSON.parse(execSync(`git show ${ref}:${f}`,{maxBuffer:1<<28}));
const merge=(b,o,t,p="")=>{const out={};for(const k of new Set([...Object.keys(o??{}),...Object.keys(t??{})])){
  const [bv,ov,tv]=[b?.[k],o?.[k],t?.[k]];
  if(ov&&tv&&typeof ov==="object"&&typeof tv==="object"&&!Array.isArray(ov))out[k]=merge(bv,ov,tv,p+k+".");
  else if(JSON.stringify(ov)===JSON.stringify(tv))out[k]=ov;
  else if(JSON.stringify(ov)===JSON.stringify(bv))out[k]=tv; else if(JSON.stringify(tv)===JSON.stringify(bv))out[k]=ov;
  else throw new Error("real conflict at "+p+k);}
 return out;};
for(const l of ["ar","de","en","es","fr","hi","ja","ko","pt","zh"]){const f=`apps/web/messages/${l}.json`;
  const m=merge(show("MERGE_BASE",f),show("HEAD",f),show("MERGE_HEAD",f));
  fs.writeFileSync(f,JSON.stringify(m,null,2)+"\n");}'
```

Set `MERGE_BASE` first with `git update-ref MERGE_BASE $(git merge-base HEAD MERGE_HEAD)`. Keys deleted on one side and unchanged on the other stay deleted. A "real conflict" error means both agents changed the same key differently; decide it by hand. Check the output's indentation matches the existing files before committing.

## 4. Verification gates on the merged branch

All must pass locally before the pull request:

1. The full block in `SHARED-BRIEF.md`: typecheck, lint (0 errors, no new warnings), `npm test`, `npm run test:components`, `audit:copy`, `audit:design`, `audit:e2e`, `npx expo export --platform all`.
2. Web tests for the shared code the agents changed: `cd apps/web && npx vitest run src/lib/api/wire src/server/services/special-needs`.
3. `pnpm --filter @aivo/nav-registry test` (RT-38 registry assertion).
4. `maestro check-syntax` on every new or changed flow, if the Maestro CLI is available.
5. A missing-key check: every key in `en.json` exists in the other nine catalogs.
6. A grep that the merged bundle has no "Jordan", "money word problem", "/api/learn/surfaces/" or "Speech trial saved" in learner-reachable copy.

## 5. Device checks (a human with devices, before submission)

- iPhone and iPad (≥ 820 pt wide), Android phone and tablet, on a production-profile build:
  - first-run parent: create a child, set a PIN, hand the device over, the child signs in;
  - wrong PIN, then the right one;
  - kill the app while signed out, relaunch, the child's tile is there;
  - finish a lesson: real name, real recap, "Back to Today", Back does not start a new lesson;
  - hardware Back mid-lesson asks first (Android);
  - learner sign-out on the iPad;
  - Special Needs: each tab opens; Reading reads the word aloud; Speech shows no Record button and no "saved"; Focus shows no invented plan; "Worried" offers a calm break; the parent sees the check-in on the learner's page;
  - Billing on iOS and Android: renewal statement, Terms and Privacy links, store price, no voucher or Google Play link on iOS;
  - VoiceOver: correct and try-again are spoken; Arabic: arrows point the right way, read-aloud uses an Arabic voice or says none is available;
  - tutor chat input stays above the keyboard on iPhone;
  - landscape phone shows phone chrome.
- One production-like OTA to an internal channel, after RT-45, to confirm sign-in still offers Clerk.

## 6. Pull request decision

Open one pull request from `ccr-20a508a2-wsuxzw` to `main` when:

- every P0 (RT-01 to RT-09 and RT-45) is closed with a test that fails on base, or a human has explicitly accepted it as open;
- every gate in section 4 passes locally;
- decisions D1, D2 and D7 are recorded in the PR description.

Follow the repository's pull request template. Link `README.md` and both agent reports, list what was verified on devices and what was not, and list P1 items deferred with an owner. If the P0s are not all closed, do not open the pull request; report the remaining items to the user instead. Do not dispatch `mobile.yml` with `publish_ota` or `build`; that stays with the release operator.
