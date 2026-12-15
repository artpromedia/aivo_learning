// Repository-only check. Run "node verify-contract.mjs" next to the sheets after building packages.
// Set AIVO_REPO_ROOT to the built checkout if running outside the sample's usual directory.
// Reads only local, synthetic design metadata. The page is never executed here.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = process.env.AIVO_REPO_ROOT || fileURLToPath(new URL('../../../../', import.meta.url));
const built = file => import(pathToFileURL(resolve(repo, 'packages', file)));
const html = readFileSync(new URL('Aivo-Activity-Sheets.html', import.meta.url), 'utf8');
const matches = [...html.matchAll(/<script id="contract" type="application\/json">([\s\S]*?)<\/script>/g)];
assert.equal(matches.length, 1, 'Exactly one embedded presentation contract is required');
const design = JSON.parse(matches[0][1]);

const { CHOICE_LOADS, READING_LOADS, SUPPORT_RESPONSE_MODES, LEARNER_PRESENTATION_KEYS, presentationFor } =
  await built('aivo-intelligence-contracts/dist/learner-support.js');
const { REGISTER_PROFILES, ageBandFromGrade, resolveRegister } =
  await built('learner-ui/dist/presentation/safeUnknown.js');
const { STEP_KINDS } = await built('lesson-shell/dist/types.js');
const { ACTIVITY_CARRIER_CAPABILITIES, ACTIVITY_ACCESS_CLASSES, planLessonActivities } =
  await built('lesson-shell/dist/generated-activity.js');

assert.deepEqual(design.choiceLoad, [2, 3, 4, 6]);
assert.deepEqual(design.readingLoad, ['none', 'symbols', 'short', 'grade']);
assert.deepEqual(design.responseModes, ['typing', 'speech', 'touch', 'switch', 'eye_gaze', 'aac', 'partner_assisted']);
assert.deepEqual(design.choiceLoad, CHOICE_LOADS);
assert.deepEqual(design.readingLoad, READING_LOADS);
assert.deepEqual(design.responseModes, SUPPORT_RESPONSE_MODES);
assert.deepEqual(LEARNER_PRESENTATION_KEYS, [
  'choiceLoad', 'readingLoad', 'responseModes', 'speechRequired', 'pacing', 'stimulation',
  'cviPresentation', 'captionsRequired', 'audioRequired', 'confirmBeforeSubmit',
]);

// Sheet titles are presentation labels. This verifies carrier identity, not device support.
const carriers = {
  choose: 'mcq', guided: 'guided', 'check-in': 'checkin', reflect: 'reflect',
  order: 'order', manipulate: 'manipulate', draw: 'ink', speak: 'speak',
};
assert.deepEqual(design.types, Object.keys(carriers));
assert.deepEqual(Object.values(carriers).sort(), Object.keys(ACTIVITY_CARRIER_CAPABILITIES).sort());
for (const carrier of Object.values(carriers)) {
  assert.ok(STEP_KINDS.includes(carrier), carrier);
  assert.equal(ACTIVITY_CARRIER_CAPABILITIES[carrier].carrier, carrier);
}

// Synthetic inputs to the pure presentation function. No service, records or grading.
const access = {
  primary: 'touch', inputs: ['touch', 'keyboard', 'switch_1', 'eye_gaze', 'partner_assisted'],
  minTargetPx: 88, oneHanded: true, confirmBeforeSubmit: true,
};
const projected = presentationFor({
  access, communication: { primary: 'gesture', expressive: ['speech', 'aac_text'], speechOptional: true },
  energy: {}, sensory: {},
}, 'reading', {
  accommodations: ['extended_time', 'low_stimulation', 'captions', 'read_aloud', 'cvi_presentation'],
});
assert.deepEqual(Object.keys(projected).sort(), [...LEARNER_PRESENTATION_KEYS].sort());
assert.deepEqual([...projected.responseModes].sort(), [...design.responseModes].sort());
assert.deepEqual({ ...projected, responseModes: undefined }, {
  choiceLoad: 6, readingLoad: 'grade', responseModes: undefined, speechRequired: false,
  pacing: 'extended', stimulation: 'low', cviPresentation: true, captionsRequired: true,
  audioRequired: true, confirmBeforeSubmit: true,
});

const gradeGroups = {
  prek2: ['PRE_K', 'K', '1', '2'], g35: ['3', '4', '5'], g68: ['6', '7', '8'], g912: ['9', '10', '11', '12'],
};
assert.deepEqual(design.registers, { prek2: 72, g35: 64, g68: 48, g912: 44 });
assert.deepEqual(Object.keys(REGISTER_PROFILES).sort(), Object.keys(gradeGroups).sort());
const registerCap = { prek2: 4, g35: 6, g68: 8, g912: 10 };
const plannedMax = { 2: 2, 3: 3, 4: 4, 6: 4 };
assert.deepEqual(ACTIVITY_ACCESS_CLASSES, ['standard', 'reduced_choices', 'aac_first']);
let grades = 0, gradeContentPairs = 0, targetCases = 0, plans = 0, sixToFour = 0;
for (const [band, enrolled] of Object.entries(gradeGroups)) {
  const profile = REGISTER_PROFILES[band];
  assert.equal(profile.minTargetPx, design.registers[band], band);
  assert.equal(profile.maxChoices, registerCap[band], band);
  for (const grade of enrolled) {
    grades++;
    const learnerAge = ageBandFromGrade(grade);
    assert.equal(learnerAge, band, grade);
    for (const contentBand of ['k5', '6-8', '9-12']) {
      assert.deepEqual(resolveRegister({ learnerAge, contentBand }), {
        register: band, content: contentBand, source: 'learner_age',
      });
      gradeContentPairs++;
    }
    for (const minimum of [null, 44, 48, 64, 72, access.minTargetPx, 96]) {
      const effective = Math.max(design.registers[learnerAge], minimum ?? 0);
      assert.equal(effective, minimum > profile.minTargetPx ? minimum : profile.minTargetPx);
      targetCases++;
    }
    // PRE_K is the UI label. The lesson planner expects PK for this grade.
    const gradeTarget = grade === 'PRE_K' ? 'PK' : grade;
    for (const accessClass of ACTIVITY_ACCESS_CLASSES) for (const choiceCount of CHOICE_LOADS) {
      const plan = planLessonActivities({
        tutorSlug: 'sage', gradeTarget, deliveryLevel: gradeTarget, accessClass,
        choiceCount, objectiveTexts: ['Compare details in a story.'], seed: 3, accessibleActions: true,
      });
      assert.equal(plan.gradeGoal.gradeTarget, gradeTarget);
      assert.equal(plan.accessClass, accessClass);
      assert.equal(plan.limits.maxChoices, plannedMax[choiceCount]);
      if (choiceCount === 6 && plan.limits.maxChoices === 4) sixToFour++;
      plans++;
    }
  }
}
assert.deepEqual([grades, gradeContentPairs, targetCases, plans, sixToFour], [14, 42, 98, 168, 42]);
console.log(JSON.stringify({
  status: 'passed', carriers, grades, gradeContentPairs, targetCases, floors: design.registers,
  registerCap, choiceLoad: CHOICE_LOADS, readingLoad: READING_LOADS, responseModes: SUPPORT_RESPONSE_MODES,
  plans, plannerMaximumByRequestedLoad: plannedMax, sixToFour,
}));
