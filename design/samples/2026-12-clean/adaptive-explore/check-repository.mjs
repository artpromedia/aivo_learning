// Optional repository-only tests. These synthetic authoring inputs never travel to the page.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.env.AIVO_REPO_ROOT
  ? pathToFileURL(resolve(process.env.AIVO_REPO_ROOT) + '/')
  : new URL('../../../../', import.meta.url);
const built = (path) => import(new URL('packages/' + path, root));
const {
  planLessonActivities,
  realizeGeneratedLesson,
  checkGeneratedActivities,
  activityTemplateTag,
  projectActivityForClient,
  learnerStudioTask,
  deriveStepActivity,
  stepActivitySchema,
  deriveStudioTasks,
  studioTaskV1Schema,
  studioTaskProblems,
} = await built('lesson-shell/dist/generated-activity.js');
const { stepSchema } = await built('lesson-shell/dist/types.js');
const { validateSceneSpec } = await built('content-pack/dist/scene-spec.js');
const { projectSceneForClient } = await built('content-pack/dist/scene-client.js');
const {
  initScene,
  toInstruction,
  toWorking,
  selectItem,
  tapZone,
  returnHome,
  placedCount,
  snapshotAnswer,
  padInput,
} = await built('stage-engine/dist/scene-engine.js');
const { ALL_16_SUBJECT_CHECK_ROUTING: routes } = await built('lesson-shell/dist/renderable-lesson-contract.js');
const { domainLevelForMode } = await built('lesson-shell/dist/workbench/domain-variant.js');
const preview = readFileSync(new URL('Aivo-Adaptive-Explore.html', import.meta.url), 'utf8');
const roster = JSON.parse(preview.match(/const tutors=([\s\S]+?);/)[1]);
const assigned = Object.values(roster).map(([name, , subject]) => [subject, name.toLowerCase()]);
assert.equal(assigned.length, 16);
assert.equal(new Set(assigned.map(([, slug]) => slug)).size, 14);
assert.deepEqual(Object.fromEntries(assigned),
  Object.fromEntries(Object.values(routes).map(({subject,tutorSlug}) => [subject,tutorSlug])));
const access = ['standard','supported','low_verbal','non_verbal','pre_symbolic','safe_unknown'];
assert.deepEqual(access.map(domainLevelForMode), ['STANDARD','SUPPORTED','LOW_VERBAL','NON_VERBAL','PRE_SYMBOLIC','SUPPORTED']);
// Probe planner compatibility, separately from the two full exercise fixtures.
// UI access settings are not interchangeable with planner access classes.
const { ACTIVITY_ACCESS_CLASSES, activityGradeNumber } = await built('lesson-shell/dist/generated-activity.js');
assert.deepEqual([...ACTIVITY_ACCESS_CLASSES], ['standard', 'reduced_choices', 'aac_first']);
const plannerGrades=['PK','K',...Array.from({length:12},(_,i)=>String(i+1))];
let plannerCases=0;
for(const [subject,tutorSlug] of assigned) {
  for(const [i,gradeTarget] of plannerGrades.entries()) for(const accessClass of ACTIVITY_ACCESS_CLASSES) {
    assert.equal(activityGradeNumber(gradeTarget),i-1);
    const plan=planLessonActivities({
      tutorSlug,gradeTarget,deliveryLevel:gradeTarget,accessClass,accessibleActions:true,
      seed:3,objectiveTexts:[subject.replaceAll('_',' ')],
    });
    assert.equal(plan.band,i<7?'k5':i<10?'6-8':'9-12');
    assert.equal(plan.gradeGoal.gradeTarget,gradeTarget);
    assert.equal(plan.accessClass,accessClass);
    assert.equal(plan.slots.length,8);
    const checks=plan.slots.filter(s=>s.role==='independent_check');
    assert.equal(checks.length,1);
    assert.equal(checks[0].id,plan.checkSlotId);
    assert.equal(checks[0].stage,'show');
    const practice=plan.slots.filter(s=>s.role==='practice');
    assert.equal(practice.length,2);
    for(const s of practice) {
      assert.notEqual(s.id,plan.checkSlotId);
      assert.equal(s.stage,'practice');
    }
    plannerCases++;
  }
}
assert.equal(plannerCases,672);
const dir = new URL('./examples/', import.meta.url);
const fixtures = readdirSync(dir)
  .filter((n) => n.endsWith('.json'))
  .sort()
  .map((n) => JSON.parse(readFileSync(new URL(n, dir), 'utf8')));
assert.equal(fixtures.length, 7);
function mark(subject, band, gradeLabel, title, goal, prompt, cue, stimulus, options) {
  const step = {
    id: 's7',
    kind: 'mcq',
    stage: 'show',
    prompt,
    simplePrompt: cue,
    visual: { type: 'passage', sentences: stimulus },
    choices: options.map((t) => ({ t })),
  };
  const slot = {
    id: step.id,
    stage: 'show',
    role: 'independent_check',
    kind: step.kind,
    template: { id: 'choose-answer', version: 1 },
  };
  const plan = { band, profile: { responseMode: 'tap' }, slots: [slot], checkSlotId: step.id };
  step.activity = stepActivitySchema.parse(deriveStepActivity(step, slot, {}, plan));
  const header = { subject, title, goal, gradeLabel };
  const stored = studioTaskV1Schema.parse(deriveStudioTasks([step], plan, header).get(step.id));
  for (const option of options) {
    const possibleChoices = step.choices.map(({ t }) => ({ t, correct: t === option }));
    assert.deepEqual(studioTaskProblems(stored, { choices: possibleChoices }), []);
    assert.deepEqual(
      deriveStudioTasks([{ ...step, choices: possibleChoices }], plan, header).get(step.id),
      stored,
    );
  }
  return learnerStudioTask(stored);
}
function scene(sceneId, tutor, band, theme, skill, prompt, greet, labels, zone, options, question) {
  const shape = {
    sceneId,
    tutor,
    band,
    theme,
    skill,
    primitive: 'manipulate',
    variant: 'bin',
    prompt,
    greet,
    sources: labels.map((label) => ({ label, category: 'item', text: true })),
    zones: [{ label: zone, accepts: '*', capacity: labels.length, bin: true }],
    scaffolds: [],
  };
  const stimuli = (options || [null]).map((candidate) => {
    const answer = options
      ? { kind: 'choice', options, question, correct: candidate }
      : { kind: 'placement' };
    const stored = validateSceneSpec({ ...shape, answer });
    assert.ok(stored.ok, stored.issues.join(' '));
    return projectSceneForClient(stored.scene);
  });
  for (const stimulus of stimuli) assert.deepEqual(stimulus, stimuli[0]);
  return stimuli[0];
}
const projections = [
  scene(
    'shore-shells',
    'nova',
    'k5',
    'ocean',
    'group-counting',
    'How many shells are on the beach?',
    'Tap a shell to put it in your basket. Tap again to take it out.',
    ['Clam', 'Conch', 'Whelk'],
    'Basket',
    [2, 3, 4],
    'How many shells?',
  ),
  mark(
    'Reading',
    '6-8',
    'Grade 7',
    'Offshore weather',
    'Use clues to make an inference.',
    'What is approaching the beach?',
    'Read the clues. Imagine what you might see next.',
    ['Dark sky.', 'Tall waves.', 'Thunder.'],
    ['Fog', 'A storm', 'Frost'],
  ),
  scene(
    'greenhouse',
    'spark',
    '6-8',
    'dinosaurs',
    'growth-data',
    'Each plant started at 2 cm. Which one grew the most?',
    'Tap a height to keep it for comparison. Tap it again to put it back.',
    ['A · 4 cm', 'B · 8 cm', 'C · 6 cm'],
    'Heights',
    [4, 6, 8],
    'Its height in cm?',
  ),
  mark(
    'Writing',
    '9-12',
    'Grade 10',
    'Sound and motion',
    'Choose a verb that fits the force of the scene.',
    'Which verb makes the wind feel most powerful?',
    'Try each verb in the blank. How does the scene sound?',
    ['Trees bent.', 'Tiles flew.', 'Wind ___.'],
    ['roared', 'sighed', 'hummed'],
  ),
  scene(
    'stage-mix',
    'cadence',
    'k5',
    'space',
    'instrument-families',
    'Build a band. Try the instruments in any order.',
    'Tap an instrument to add it to the stage. Tap it again to take it off.',
    ['Drum', 'Flute', 'Cello'],
    'Stage',
  ),
];
assert.deepEqual(projections, fixtures.slice(0, 5));
let boards = 0;
for (const source of projections) {
  if (source.sceneId) {
    const fresh = toWorking(toInstruction(initScene(source)));
    assert.equal(fresh.themeKey, source.theme);
    assert.deepEqual(
      fresh.items.map((o) => o.label),
      source.sources.map((v) => v.label),
    );
    assert.equal(fresh.zones[0].label, source.zones[0].label);
    for (let mask = 0; mask < 2 ** source.sources.length; mask++) {
      let state = fresh;
      const ids = state.items.map((o) => o.id).filter((id, k) => mask & (1 << k));
      for (const id of ids) {
        const result = tapZone(selectItem(state, id), 0);
        assert.ok(result.ok);
        state = result.state;
      }
      assert.equal(placedCount(state), ids.length);
      assert.equal(state.zones[0].filled, ids.length);
      if (source.answer.kind === 'choice') {
        assert.equal(snapshotAnswer(state).kind, 'needs_input');
        for (const x of source.answer.options.map(String)) {
          const snap = snapshotAnswer(Array.from(x).reduce(padInput, state));
          assert.equal(snap.kind, 'submit');
          assert.equal(snap.state.phase, 'awaiting');
          assert.equal(snap.response.value, Number(x));
        }
      } else {
        assert.deepEqual(
          snapshotAnswer(state).response.placements,
          state.items.map((it) => (ids.includes(it.id) ? 0 : -1)),
        );
      }
      for (const id of ids) state = returnHome(state, id);
      assert.equal(placedCount(state), 0);
      assert.equal(state.zones[0].filled, 0);
      boards++;
    }
  }
}
assert.equal(boards, 24);
const choice = (prompt, simplePrompt, hint, options, correct) => ({
  prompt,
  simplePrompt,
  hints: [hint],
  masteryDelta: 6,
  choices: options.map((t, i) => ({ t, correct: i === correct })),
});
const order = (prompt, simplePrompt, hint, labels, answer) => ({
  prompt,
  simplePrompt,
  hints: [hint],
  masteryDelta: 6,
  items: labels.map((t) => ({ t })),
  answer,
});
const explain = (prompt, simplePrompt, hint, frames, lookFor) => ({
  prompt,
  simplePrompt,
  hints: [hint],
  activity: { frames, lookFor },
});
const reflect = {
  prompt: 'What would you like to do next?',
  choices: [{ t: 'Try another example' }, { t: 'Take a break' }],
};
const drafts = [
  {
    subject: 'Reading',
    title: 'A letter by sea',
    tutorSlug: 'sage',
    gradeTarget: '4',
    deliveryLevel: '2',
    goal: 'Sequence events in a story about a letter.',
    parts: [
      { prompt: 'A letter is about to cross the sea.' },
      choice(
        'Which word tells you when an event begins?',
        'Find a beginning word.',
        'Think about how you would start a list.',
        ['Finally', 'First', 'Later'],
        1,
      ),
      { prompt: 'Look for the action that makes the next event possible.' },
      choice(
        'What must happen before a boat leaves the dock?',
        'What happens before leaving?',
        'What holds a boat in place?',
        ['Untie the rope', 'Return home', 'Finish the trip'],
        0,
      ),
      order(
        'Arrange the events to tell the story of a letter.',
        'Put the story in order.',
        'Think about what must happen before a letter can travel.',
        ['A letter arrives.', 'A writer seals a letter.', 'A ship carries it.'],
        [1, 2, 0],
      ),
      explain(
        'Why does the order of the story matter?',
        'Why does the order matter?',
        'Think about one event that depends on another.',
        ['The order matters because', 'An event depends on'],
        ['Connect two story events.'],
      ),
      order(
        'Put the stages of a visit in order.',
        'Order the visit.',
        'Think about arriving and leaving.',
        ['The guests say goodbye.', 'The guests arrive.', 'The guests share a meal.'],
        [1, 2, 0],
      ),
      reflect,
    ],
  },
  {
    subject: 'Science',
    title: 'Shadows on the trail',
    tutorSlug: 'spark',
    gradeTarget: '9',
    deliveryLevel: '4',
    goal: 'Explain the link between light angle and shadow length.',
    parts: [
      { prompt: 'Explore a shadow on a trail.' },
      choice(
        'Which object can block a ray of sunlight?',
        'What blocks light?',
        'Think of a solid object.',
        ['Clear air', 'Wooden post', 'Empty space'],
        1,
      ),
      { prompt: 'Imagine drawing a line from the sun past the top of a pole to the ground.' },
      choice(
        'What can you measure on the ground?',
        'What do you measure?',
        'Look for the dark shape.',
        ['Size of the sun', 'Height of the sky', 'Length of the shadow'],
        2,
      ),
      explain(
        'Why does the same pole cast different shadows as the sun moves?',
        'Why does the shadow change as the sun moves?',
        'Picture a ray of light just touching the top of the pole.',
        ['As the sun moves,', 'The light hits the pole at'],
        ['Connect light direction with the change in shadow length.'],
      ),
      order(
        'Order the actions in a shadow measurement.',
        'Order the actions.',
        'Think about what needs to be in place before measuring.',
        ['Write down the reading.', 'Stand a pole upright.', 'Measure its shadow.'],
        [1, 2, 0],
      ),
      choice(
        'A lamp moves higher above a fixed block. What changes on the floor?',
        'What changes when the lamp rises?',
        'Think about the angle of a ray passing the block.',
        ['The block disappears', 'The shadow gets shorter', 'The floor gets wider'],
        1,
      ),
      reflect,
    ],
  },
];
const examples = drafts.map((d) => {
  const { subject, title, tutorSlug, gradeTarget, deliveryLevel, goal } = d;
  const ctx = { tutorSlug, subject, skillCode: 'illustrative' };
  const plan = planLessonActivities({
    tutorSlug,
    gradeTarget,
    deliveryLevel,
    accessClass: 'standard',
    objectiveTexts: [goal],
    accessibleActions: true,
    seed: 3,
    profile: { responseMode: 'type' },
  });
  assert.equal(plan.gradeGoal.instructionsSimplified, true);
  const steps = plan.slots.map(({ id, kind, stage, template, role, tier }, i) => {
    const part = d.parts[i];
    return {
      id,
      kind,
      stage,
      ...part,
      ...(template
        ? { activity: { template: activityTemplateTag(template), ...part.activity } }
        : {}),
      ...(tier === 'challenge' ? { difficultyTier: tier } : {}),
      ...(role === 'independent_check' ? { isCheck: true } : {}),
    };
  });
  const result = realizeGeneratedLesson({ title, byEnd: goal, steps }, plan, ctx);
  assert.deepEqual(result.problems, []);
  assert.equal(result.lesson.steps.length, 8);
  const lesson = {
    ...result.lesson,
    steps: result.lesson.steps.map((input) => stepSchema.parse(input)),
  };
  assert.deepEqual(checkGeneratedActivities(lesson, plan, ctx), []);
  const practice = lesson.steps.find((s) => s.id === plan.slots[4].id);
  const { id, kind, stage, prompt, simplePrompt, items, activity, studioTask, hints } = practice;
  // Explicit top-level ClientStep allowlist. The complete server projection isn't imported by the offline rig.
  const step = {
    id,
    kind,
    stage,
    prompt,
    simplePrompt,
    ...(items ? { items } : {}),
    activity: projectActivityForClient(activity),
    studioTask: learnerStudioTask(studioTask),
    hintCount: hints.length,
    hasAnotherWay: false,
  };
  return { name: title, subject, step };
});
assert.deepEqual(
  examples.map((item) => item.step),
  fixtures.slice(5),
);
console.log(
  JSON.stringify({
    plannerCases, subjectRoutes: assigned.length, tutors: 14, accessModes: access.length,
    fixtureMatches: fixtures.length,
    sceneConfigurations: boards,
    activityPlans: examples.length,
    parsedSteps: 8 * examples.length,
  }),
);
