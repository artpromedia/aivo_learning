// Tests only. Review the checked-in HTML as code before running these tests.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { compileFunction } from 'node:vm';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');
const scripts = [...read('Aivo-Adaptive-Explore.html').matchAll(/<script>([\s\S]*?)<\/script>/gi)];
assert.equal(scripts.length, 1, 'Expected one inline script');
const script = scripts[0][1];
const start = script.indexOf('// Offline design preview.');
const end = script.indexOf('const grades=', start);
assert.ok(start >= 0 && end > start, 'Could not locate the inline adapters');
const browser = {};
// Use the test's own realm so that the plain-object guards work as in the browser.
// Run only the two checked-in adapter blocks, with no DOM or browser initialization.
compileFunction(script.slice(start, end), ['window'])(browser);
const { samples, decode } = browser.AivoScenes;
const expectedNames = ['shells', 'weather', 'plants', 'wind', 'band', 'letter', 'shadows'].map(
  (slug, i) => 'p' + i + '-' + slug + '.json',
);
assert.deepEqual(
  readdirSync(new URL('./examples', import.meta.url))
    .filter((s) => s.endsWith('.json'))
    .sort(),
  expectedNames,
);
const fixtures = expectedNames.map((file) => JSON.parse(read('examples/' + file)));
assert.equal(samples.length, 5);
assert.equal(browser.generatedExamples.length, 2);
assert.deepEqual([...samples, ...browser.generatedExamples.map((v) => v.step)], fixtures);
let valid = 0,
  rejections = 0;
for (const [i, source] of samples.entries()) {
  const before = JSON.stringify(source);
  const view = decode(source);
  assert.ok(view);
  assert.deepEqual(view, decode(before));
  assert.deepEqual(
    Object.keys(view).sort(),
    ['subject', 'theme', 'prompt', 'greet', 'items', 'zone', 'kind', 'question', 'options'].sort(),
  );
  assert.equal(view.subject, ['Math', 'Reading', 'Science', 'Writing', 'Music'][i]);
  assert.equal(view.prompt, source.prompt);
  assert.equal(view.greet, source.greet ?? source.feedbackCue);
  assert.deepEqual(view.items, source.stimulus ?? source.sources.map((s) => s.label));
  assert.deepEqual(
    view.options,
    source.options?.map((o) => o.label) ?? source.answer.options?.map(String) ?? [],
  );
  assert.ok(Object.isFrozen(source));
  valid++;
  assert.equal(JSON.stringify(source), before);
}
function reject(input) {
  assert.equal(decode(input), null);
  rejections++;
}
function mutated(index, edit) {
  const v = structuredClone(samples[index]);
  edit(v);
  reject(v);
}
for (const x of [
  undefined,
  null,
  [],
  true,
  NaN,
  '[]',
  '{}',
  '!',
  'x'.repeat(8200),
  { foo: 1 },
  Object.create(samples[0]),
])
  reject(x);
for (const index of [0, 1, 2, 3, 4]) {
  for (const key of [
    'answerKey',
    'diagnosis',
    'level',
    'grade',
    'gradeLabel',
    'report',
    'score',
    'hints',
    'nudge',
    'correct',
    'expected',
    'rubric',
    'win',
    'misconception',
    'body',
    'personId',
    'masteryDelta',
  ]) {
    mutated(index, (v) => {
      v[key] = 'x';
    });
  }
  for (const text of [
    '',
    '<a href="example">',
    'Run javascript:alert(4)',
    'https://example.test',
    ['x', 'example.test'].join('@'),
    '\u202eright',
    'data:text/html,abc',
    'wrong',
    'Grade 4',
    'The answer is B',
    'The key is in the box.',
    'x'.repeat(111),
    '\x00',
    '1234567',
    '   ',
    'text ',
  ]) {
    mutated(index, (v) => {
      v.prompt = text;
    });
  }
  const raw = JSON.stringify(samples[index]);
  reject(raw.replace('{', '{"prompt":"extra",'));
  reject(raw.replace('{', '{"\\u0070rompt":"extra",'));
  mutated(index, (v) => {
    delete v.prompt;
  });
  mutated(index, (v) =>
    Object.defineProperty(v, 'prompt', { get: () => assert.fail('accessor reached') }),
  );
  mutated(index, (v) => {
    (v.sources ?? v.options)[0].correct = true;
  });
  mutated(index, (v) => {
    (v.sources ?? v.options)[0].label = '<style>';
  });
  mutated(index, (v) => {
    (v.sources ?? v.options)[1].label = (v.sources ?? v.options)[0].label;
  });
  mutated(index, (v) => {
    (v.sources ?? v.options).key = 'x';
  });
}
for (const i of [0, 2, 4]) {
  for (const key of [
    'target',
    'correct',
    'tolerance',
    'answer',
    'reduced',
    'solution',
    'expected',
    'missing',
    'key',
  ])
    mutated(i, (v) => {
      v.answer[key] = 1;
    });
  mutated(i, (v) => {
    v.zones[0].accepts = 'group1';
  });
  mutated(i, (v) => {
    v.zones[0].capacity = 1;
  });
  mutated(i, (v) => {
    v.zones[0].label = '<style>';
  });
  mutated(i, (v) => {
    v.sources[0].category = 'group1';
  });
  mutated(i, (v) => {
    v.band = '3-5';
  });
  mutated(i, (v) => {
    v.tutor = 'unknown';
  });
  mutated(i, (v) => {
    v.scaffolds = ['text'];
  });
  mutated(i, (v) => {
    v.answer.kind = 'range';
  });
  mutated(i, (v) => {
    v.sources.splice(1);
  });
  mutated(i, (v) => {
    v.theme = 'file:';
  });
  mutated(i, (v) => {
    v.sceneId = 'javascript:alert()';
  });
}
for (const i of [1, 3]) {
  mutated(i, (v) => {
    v.options[0].id = v.options[1].id;
  });
  mutated(i, (v) => {
    v.taskId = 'data:foo,';
  });
  mutated(i, (v) => {
    v.contract = 'aivo.studio-task.v1';
  });
  mutated(i, (v) => {
    v.action = 'compose';
  });
  mutated(i, (v) => {
    v.version = 3;
  });
  mutated(i, (v) => {
    v.feedbackCue = 'The answer is B.';
  });
  mutated(i, (v) => {
    v.subject = 'Subject<script>';
  });
  mutated(i, (v) => {
    v.stimulus[0] = 'https://example.invalid';
  });
}
for (const values of [[1, 2, 2], [1], [2, 3, 4, 5], ['A', 'B'], [-2, 3], [2.2, 1], [0, Infinity]])
  mutated(0, (v) => {
    v.answer.options = values;
  });
const next = structuredClone(samples[0]);
next.prompt = 'How many crabs?';
next.sources = [
  { label: 'Red', category: 'item', text: true },
  { label: 'Blue', category: 'item', text: true },
];
next.zones[0].capacity = 2;
next.answer.options = [1, 2];
assert.deepEqual(decode(next).items, ['Red', 'Blue']);
assert.equal(decode(next).prompt, next.prompt);
assert.deepEqual(decode(next).options, ['1', '2']);
assert.equal(valid, 5);
assert.equal(rejections, 299);
function checkGenerated() {
  const { generatedExamples: examples, decodeGenerated: decode } = browser;
  let checks = 0;
  function check(value, name) {
    assert.ok(value, name);
    checks++;
  }
  const invalid = [null, undefined, '', [], {}, 15, false];
  for (const bad of invalid) check(decode(bad) === null, 'reject invalid root');
  const held = [
    'answer',
    'key',
    'grade',
    'gradeLabel',
    'rubric',
    'correct',
    'content',
    'score',
    'masteryDelta',
    'diagnosis',
    'anotherWay',
    'feedbackRight',
  ];
  for (const [idx, record] of examples.entries()) {
    const { step } = record,
      decoded = decode(step);
    check(decoded.kind === (idx === 0 ? 'order' : 'explain'), 'right control');
    check(
      decoded.prompt === step.prompt && decoded.simplePrompt === step.simplePrompt,
      'full and simplified directions',
    );
    check(
      decoded.ids.join('|') === step.studioTask.options.map((o) => o.id).join('|'),
      'stable labels',
    );
    check(
      decoded.items.join('|') === step.studioTask.options.map((o) => o.label).join('|'),
      'stable order',
    );
    check(decoded.maxResponseChars === (idx === 0 ? 0 : 1200), 'response limits');
    check(
      !/grade|score|correct|rubric|mastery|diagnosis|transfer|content|checkSlot|answer|placement|tier/i.test(
        JSON.stringify(decoded),
      ),
      'no private fields',
    );
    check(
      JSON.stringify(decode(JSON.parse(JSON.stringify(step)))) === JSON.stringify(decoded),
      'wire roundtrip',
    );
    const mutate = (fn, what) => {
      const copy = structuredClone(step);
      fn(copy);
      check(decode(copy) === null, what);
    };
    for (const fn of [
      (x) => (x.activity.contractVersion = 'generated-activity/v2'),
      (x) => (x.activity.template.version = 999),
      (x) => (x.studioTask.contract = 'aivo.studio-task.v1'),
      (x) => (x.studioTask.title = '<img>'),
      (x) => (x.studioTask.subject = 'javascript:alert(0)'),
      (x) => (x.studioTask.transfer.prompt = '<script>'),
      (x) => (x.studioTask.action = 'sketch'),
      (x) => (x.activity.role = 'independent_check'),
      (x) => (x.activity.responseBinding.preferredMode = 'partner'),
      (x) => (x.activity.responseBinding.surfaceId = 'other:response'),
      (x) => (x.activity.task.maxResponseChars = -1),
      (x) => (x.studioTask.options[0].id = 'unrecognized'),
      (x) => (x.studioTask.options[0].label = x.studioTask.options[1].label),
      (x) => x.studioTask.options.pop(),
      (x) => (x.studioTask.taskId = 'untrusted'),
      (x) => (x.hintCount = '1'),
      (x) => (x.hasAnotherWay = true),
      (x) => (x.activity.starter.parts = []),
      (x) => delete x.activity.accessibleEquivalent,
      (x) => delete x.activity.independentCheck,
      (x) => delete x.studioTask.transfer,
      (x) => (x.prompt = x.activity.task.goal = x.studioTask.prompt = 'Grade 4'),
      (x) => (x.prompt = x.activity.task.goal = x.studioTask.prompt = 'A'.repeat(151)),
      (x) => (x.prompt = x.activity.task.goal = x.studioTask.prompt = '<b>text</b>'),
      (x) => (x.prompt = x.activity.task.goal = x.studioTask.prompt = 'https://example.invalid'),
      (x) => (x.prompt = x.activity.task.goal = x.studioTask.prompt = '\u202ehello'),
      (x) => (x.studioTask.stimulus = ['unhandled passage']),
      (x) => (x.activity.starter.parts[0].instructions = 'hello'),
      (x) => (x.studioTask.hints = ['<b>hold</b>']),
      (x) => (x.studioTask.model = {}),
      (x) => (x.simplePrompt = x.studioTask.feedbackCue = 'Score: 3'),
    ])
      mutate(fn, fn.toString());
    for (const field of held)
      for (const target of [
        (x) => x,
        (x) => x.activity,
        (x) => x.activity.template,
        (x) => x.activity.responseBinding,
        (x) => x.activity.starter.parts[0],
        (x) => x.studioTask,
        (x) => x.studioTask.options[0],
        (x) => x.studioTask.transfer,
      ])
        mutate((x) => (target(x)[field] = 'private'), field);
    if (idx === 0) {
      mutate((x) => (x.studioTask.hints = ['hint copied into graded work']), 'held hints');
      mutate((x) => (x.items[1].t = 'changed carrier'), 'carrier consistency');
      mutate(
        (x) => x.activity.starter.parts[0].operations[0].objectIds.reverse(),
        'starter consistency',
      );
    } else {
      mutate((x) => (x.activity.starter.parts[1].text = 'different'), 'frame consistency');
      mutate((x) => (x.studioTask.hints = ['']), 'empty hint');
    }
  }
  assert.equal(checks, 280);
  return checks;
}
// The optional repository check verifies source hashes. Here, check the visible
// field relationships independently from response verification or grading.
const generatedChecks = checkGenerated();
for (const [i, input] of fixtures.entries()) {
  const foreign = i < 5 ? browser.decodeGenerated : decode;
  assert.equal(foreign(input), null, 'An adapter accepted a different contract');
  const altered = structuredClone(input);
  if (i < 5) {
    if (input.sceneId) {
      altered.sources[0].privateNotes = 'private';
    } else {
      altered.options[0].privateNotes = 'private';
    }
    assert.equal(decode(altered), null);
  } else {
    altered.studioTask.transfer.privateNotes = 'private';
    assert.equal(browser.decodeGenerated(altered), null);
  }
}
console.log(
  JSON.stringify({
    fixtureMatches: fixtures.length,
    sceneAndMarkExamples: valid,
    sceneAndMarkRejected: rejections,
    novelScene: 1,
    generatedChecks,
    foreignContractRejected: fixtures.length,
    nestedPrivateFieldRejected: fixtures.length,
  }),
);
