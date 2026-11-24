// Regenerates reference-messages.json, the pinned reference for
// tests/test_lesson_studio_v1.py. Run from the repository root:
//
//   node services/ai-svc/tests/fixtures/lesson_studio_v1/regenerate.mjs
//
// It needs Node 22.13+ and nothing else: no package install, no model call.
//
// What is pinned, and where each value comes from:
//
//   system, user.<stem>   the output of the kit's reference CLI,
//                         `node packages/lesson-studio/kit/aivo-lesson.cjs
//                         messages <request>`, for each kit example request.
//                         The CLI embeds the kit's generate.ts, so this is
//                         what its buildPublicMessages produces.
//   repair.<name>.user    the user message of a repair attempt. The CLI has no
//                         repair command, so the expression is the one in
//                         generate.ts `messages(context, issues)`, applied to
//                         the context the CLI itself emitted:
//                         JSON.stringify({context, repair: {issues: [...new Set(issues)]}}).
//   canonicalContentSha256.<stem>
//                         SHA-256 of generate.ts `canonical(lesson)` for each
//                         kit example response: the digest the runtime stores
//                         as contentSha256.
//
// Rerun it whenever packages/lesson-studio/kit is replaced, in the same change
// that updates the vendored copy and the digests in
// src/ai_svc/services/lesson_studio_protocol.py.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const kit = path.resolve(here, '../../../../../packages/lesson-studio/kit');
const cli = path.join(kit, 'aivo-lesson.cjs');
const examples = path.join(kit, 'examples');
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

// generate.ts `canonical`, unchanged.
const obj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (obj(value))
    return (
      '{' +
      Object.keys(value)
        .filter((k) => value[k] !== undefined)
        .sort()
        .map((k) => JSON.stringify(k) + ':' + canonical(value[k]))
        .join(',') +
      '}'
    );
  return JSON.stringify(value);
}

const stems = readdirSync(examples)
  .filter((name) => name.endsWith('.request.json'))
  .map((name) => name.slice(0, -'.request.json'.length))
  .sort();

let system;
const user = {};
const canonicalContentSha256 = {};
for (const stem of stems) {
  const messages = JSON.parse(
    execFileSync(process.execPath, [cli, 'messages', path.join(examples, stem + '.request.json')], {
      encoding: 'utf8',
    }),
  );
  if (system !== undefined && system !== messages[0].content)
    throw new Error('the system message differs between requests');
  system = messages[0].content;
  user[stem] = messages[1].content;
  const lesson = JSON.parse(readFileSync(path.join(examples, stem + '.lesson.json'), 'utf8'));
  canonicalContentSha256[stem] = sha256(canonical(lesson));
}

const repairCases = {
  'growth-table/invalid_json': { stem: 'growth-table', issues: ['invalid_json'] },
  'lever-trial/duplicate-codes': {
    stem: 'lever-trial',
    issues: ['step_count', 'disallowed_tool', 'step_count'],
  },
  'rhythm-listen/all-codes': {
    stem: 'rhythm-listen',
    issues: [
      'invalid_json',
      'invalid_payload',
      'step_count',
      'choice_limit',
      'disallowed_tool',
      'unsupported_response',
      'asset_unavailable',
      'review_rejected',
    ],
  },
};
const repair = {};
for (const [name, { stem, issues }] of Object.entries(repairCases)) {
  const { context } = JSON.parse(user[stem]);
  repair[name] = {
    stem,
    issues,
    user: JSON.stringify({ context, repair: { issues: [...new Set(issues)] } }),
  };
}

const reference = {
  generatedBy: 'node services/ai-svc/tests/fixtures/lesson_studio_v1/regenerate.mjs',
  source: 'packages/lesson-studio/kit/aivo-lesson.cjs messages <request>',
  cliSha256: sha256(readFileSync(cli)),
  systemSha256: sha256(system),
  system,
  user,
  repair,
  canonicalContentSha256,
};
writeFileSync(path.join(here, 'reference-messages.json'), JSON.stringify(reference, null, 2) + '\n');
process.stdout.write(stems.length + ' requests pinned; system message ' + reference.systemSha256 + '\n');
