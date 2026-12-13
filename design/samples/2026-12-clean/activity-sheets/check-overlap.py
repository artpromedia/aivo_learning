"""Run beside activity-matrix.csv. Print the D11 design witnesses for each overlapping D13 key."""
import csv
import os
from collections import defaultdict
from pathlib import Path

from playwright.sync_api import sync_playwright

base = Path(__file__).resolve().parent
source = base.parent / "adaptive-explore" / "Aivo-Adaptive-Explore.html"
with (base / "activity-matrix.csv").open() as stream:
    rows = list(csv.DictReader(stream))
matrix = {row["variant"]: row for row in rows}
assert len(matrix) == len(rows) == 3584

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    page = browser.new_page(offline=True, service_workers="block", viewport=dict(width=390, height=844))
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.goto(source.as_uri())
    page.evaluate("document.fonts.ready")
    witnesses = page.evaluate("""() => {
      const results = [];
      const check = (ok, why) => { if (!ok) throw Error(active + ' ' + why) };
      function test(ids, activity, selector, count) {
        for (const id of ids.split(' ')) {
          const task = tasks[id];
          const projected = task.source == null ? null : sampleFor(samples[task.source]);
          for (const grade of ['1','4','7','11']) for (const brief of [false,true]) {
            for (const scan of [false,true]) {
              if (id === 'p6' && scan) continue;
              cfg = {grade, mode:'standard', brief, scan, speed:5000};
              drafts.clear();
              check(render(id) && active === id, id);
              check(view.phase === (['p1','p3'].includes(id) ? 'check' : 'explore'), 'phase');
              const nodes = [...root.querySelectorAll(selector)];
              check(nodes.length === count, selector);
              if (id === 'sel0') check(root.querySelector('.hrm-option:last-child').innerText === 'Skip','skip');
              const isShort = p.brief && (!projected || !!projected.simplePrompt);
              const expected = isShort ? (projected?.simplePrompt ?? short[task.key][task.level]) : projected?.prompt;
              check(view.prompt && (!expected || view.prompt === expected), 'direction');
              if (p.band === 'prek2' && count > 4) continue;
              for (const b of nodes) {
                check(b.offsetWidth >= p.target && b.offsetHeight >= p.target && !b.disabled, 'control');
                if (scan) {
                  const steps = root.querySelectorAll('button,textarea').length;
                  for (let i=0; i<steps && mark !== b; i++) advance();
                  check(mark === b, 'scan');
                }
              }
              const item = nodes.find(b=>b.getAttribute('aria-pressed') === 'false') || nodes[0];
              if (id === 'p6') {
                const draft = root.querySelector('textarea#draft');
                draft.value = 'An observation';
                draft.dispatchEvent(new Event('input'));
                check(view.state.text === draft.value, 'typed draft');
              } else {
                if (scan) {
                  if (mark !== item) {
                    const steps = root.querySelectorAll('button,textarea').length;
                    for (let i=0; i<steps && mark !== item; i++) advance();
                  }
                  check(mark === item, 'scan focus');
                  document.body.dispatchEvent(new KeyboardEvent('keydown', {bubbles:true,code:'Space',key:' '}));
                } else item.click();
                check(item.getAttribute('aria-pressed') === 'true', selector+' activation');
              }
              const route = id==='p6' ? 'typing' : scan ? 'switch' : 'touch';
              results.push([[activity,p.band,'c'+count,isShort?'short':'grade',route].join('/'), id]);
            }
          }
        }
      }
      test('math0 math1 math2 reading2 p1 p3','choose','.answer-buttons button',3);
      test('sel0','check-in','.hrm-option[aria-pressed]',3);
      test('sel1','manipulate','.hrm-option',3);
      test('p0 p2 p4','manipulate','.card-tile',3);
      test('math0 math1 math2','manipulate','.math-scout',4);
      test('music0','manipulate','.music-pad',4);
      test('music1','manipulate','.music-pad',6);
      test('p5','order','.order-tile',3);
      test('speech3','speak','.ech-pick',3);
      test('p6','speak','.starter',2);
      stopScan();
      return results;
    }""")
    browser.close()
    assert not errors, errors

by_key = defaultdict(set)
for key, sample in witnesses:
    assert matrix[key]["state"] == "ready", key
    by_key[key].add(sample)
for key, samples in sorted(by_key.items()):
    print(key, *sorted(samples))
expected = set()
for key in matrix:
    activity, register, load, reading, route = key.split("/")
    family = (activity, load)
    if family not in {("choose","c3"), ("check-in","c3"), ("order","c3"), ("speak","c3"),
                      ("speak","c2"), ("manipulate","c3"), ("manipulate","c4"), ("manipulate","c6")}:
        continue
    if route not in ({"typing"} if load == "c2" else {"touch", "switch"}):
        continue
    if register == "prek2" and (load == "c6" or (reading == "grade" and
                                                family not in {("choose","c3"), ("manipulate","c3")})):
        continue
    if reading in {"grade", "short"}:
        expected.add(key)
assert set(by_key) == expected and len(expected) == 107, set(by_key) ^ expected
print(f"{len(by_key)} visual overlaps, {len(matrix) - len(by_key)} other keys")
