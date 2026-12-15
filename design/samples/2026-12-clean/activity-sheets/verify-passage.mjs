// Run with an existing build of packages/lesson-shell. No server or learner data.
// Only the title and sentence array leave this local generator inspection.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

const root = process.env.AIVO_REPO_ROOT || fileURLToPath(new URL('../../../../', import.meta.url));
const domain = name => import(pathToFileURL(resolve(root, 'packages/lesson-shell/dist/teaching/domains', name + '.js')));
const { SAGE_TOPIC_MAP } = await domain('sage-topic-map');
const { generateSageReadingSegment } = await domain('sage-reading-generators');
const { SAGE_READING_MODES } = await domain('sage-reading-engine');
const { SAGE_READING_TEXTS, SAGE_MEANING_TEXTS } = await domain('sage-content-reading');
const high = item => item.band === '9-12';
const catalog = [...SAGE_READING_TEXTS, ...SAGE_MEANING_TEXTS].filter(high);
const sourcePassages = catalog.flatMap(({passage, second, fable}) => [passage, second, fable].filter(Boolean));
const grades = ['9', '10', '11', '12'];
const topics = SAGE_TOPIC_MAP.filter(t => grades.includes(t.grade) && Object.hasOwn(SAGE_READING_MODES, t.spec.kind));
const byGrade = Object.fromEntries(grades.map(g => [g, topics.filter(t => t.grade === g).length]));
const inputs = new Map();
let segments = 0;
for (const topic of topics) {
  assert.equal(topic.spec.grade, topic.grade);
  const candidates = topic.spec.kind === 'word_meaning'
    ? SAGE_MEANING_TEXTS.filter(high)
    : SAGE_READING_TEXTS.filter(t => high(t) && t.genre === (topic.spec.genre ?? (topic.spec.family === 'READ-09' ? 'informational' : 'literary')));
  for (let variant = 0; variant < candidates.length; variant++) {
    const segment = generateSageReadingSegment({...topic.spec, variant}, {segmentId: 'cx14-reading-layout'});
    assert.ok(segment && segment.domain === 'reading', topic.skillId);
    segments++;
    // Inspect only the passage shown before any explanation or response.
    const state = segment.model.beats[0].state;
    assert.equal(state.reveal, false);
    for (const {title, sentences} of state.passages) {
      const body = sentences.join(' ');
      inputs.set(body, {title, sentences});
    }
  }
}
const words = s => s.trim().split(/\s+/u).length;
const chars = s => Array.from(s).length;
const lengthOrder = (a,b) => chars(b) - chars(a) || words(b) - words(a);
const body = [...inputs.keys()].sort(lengthOrder)[0];
assert.equal(body, sourcePassages.map(p => p.sentences.join(' ')).sort(lengthOrder)[0]);
assert.equal(words(body), Math.max(...[...inputs.keys()].map(words)));
const passage = inputs.get(body);
const summary = {
  band: '9-12', sources: sourcePassages.length, byGrade, topics: topics.length, segments,
  uniqueGeneratedBodies: inputs.size, words: words(body), characters: chars(body), sentences: passage.sentences.length
};
if (process.argv.includes('--emit')) {
  console.log(JSON.stringify(passage, null, 2));
} else {
  assert.deepEqual(passage, JSON.parse(readFileSync(new URL('passage.json', import.meta.url), 'utf8')));
  console.log(JSON.stringify(summary));
}
