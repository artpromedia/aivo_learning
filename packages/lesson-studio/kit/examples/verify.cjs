'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');

const here = __dirname;
const kit = path.resolve(here, '..');
const standaloneCli = path.join(kit, 'aivo-lesson.cjs');
const cli = process.argv[2] || (existsSync(standaloneCli)
  ? standaloneCli
  : path.resolve(kit, '..', 'model-tools', 'aivo-lesson.cjs'));
const read = (file) => readFileSync(file, 'utf8');
const json = (file) => JSON.parse(read(file));
const stems = readdirSync(here)
  .filter((name) => name.endsWith('.request.json'))
  .map((name) => name.slice(0, -'.request.json'.length))
  .sort();
const tools = new Set();
const systemText = read(path.join(kit, 'docs', 'system-prompt.txt'));
const schema = json(path.join(kit, 'schema', 'lesson-v1.json'));
const template = read(path.join(kit, 'docs', 'user-invocation.txt')).trim();

function run(args) {
  const result = spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout || String(result.error));
  return JSON.parse(result.stdout);
}

for (const stem of stems) {
  const requestPath = path.join(here, stem + '.request.json');
  const lessonPath = path.join(here, stem + '.lesson.json');
  const request = json(requestPath);
  const lesson = json(lessonPath);
  const messages = run(['messages', requestPath]);
  assert.deepEqual(messages.map((m) => m.role), ['system', 'user']);
  assert.equal(messages[0].content, systemText + '\n\nJSON Schema (Draft 7)\n' + JSON.stringify(schema));
  assert.deepEqual(JSON.parse(messages[1].content), request);
  assert.deepEqual(JSON.parse(template.replace('{{REDACTED_CONTEXT_JSON}}', () => JSON.stringify(request.context))), request);
  const checked = run(['validate', lessonPath, '--against', requestPath]);
  assert.equal(checked.ok, true, stem);
  assert.equal(checked.steps, request.context.stepCount);
  for (const step of lesson.steps) {
    tools.add(step.tool);
    if (step.tool === 'mark' && request.context.maxChoices !== undefined)
      assert.ok(step.options.length <= request.context.maxChoices, stem + ' exceeds the mark choice limit');
  }
  process.stdout.write(stem + '   verified\n');
}

const leverContext = json(path.join(here, 'lever-trial.request.json')).context;
const leverTable = json(path.join(here, 'lever-trial.lesson.json')).steps[0].table;
const leverSource = leverContext.sourceMaterials[0];
const sourcePairs = Array.from(leverSource.text.matchAll(/(\d+) cm, (\d+) N/g), (match) => match.slice(1, 3));
assert.equal(leverTable.caption, leverSource.label);
assert.deepEqual(leverTable.rows.slice(1), sourcePairs, 'The response must preserve every approved distance–force pair');

const a = json(path.join(here, 'growth-table.request.json')).context;
const b = json(path.join(here, 'growth-pieces.request.json')).context;
for (const field of ['subject', 'targetGrade', 'objective', 'rubricCriteria', 'language', 'stepCount'])
  assert.deepEqual(a[field], b[field], 'The paired grade 4 examples must preserve ' + field);
assert.notDeepEqual(a.supports, b.supports);
assert.deepEqual([...tools].sort(), ['board', 'compose', 'mark', 'model', 'observe', 'order', 'sketch']);
process.stdout.write(stems.length + ' paired examples; all seven work surfaces verified.\n');
