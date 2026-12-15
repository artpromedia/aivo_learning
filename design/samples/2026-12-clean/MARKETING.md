# Aivo public pages

> The [current public site samples](../2026-12-one-product/marketing/index.html) supersede this review. The earlier layouts and typed wordmarks below are historical references only.

## What to review

The [home page](marketing.html) opens with a lesson you can try. Choose a mark, review it, change it and choose again. Open the Talk board, then close it with Escape. The [families page](families.html) pairs the learner profile and adaptation explanations with consent, access and accessibility questions. The [pricing page](pricing.html) keeps the unit price, trial eligibility, payment requirement and outcome at the end of the trial visible together.

The home page embeds the same [lesson](lesson.html?embed=1) that opens from [learner Home](home.html). The embedded view omits the exit link and sample controls. The number line, prompt, six beats, review step and help controls all come from the same HTML, CSS and behavior. “Open full page” opens the complete activity. The other public pages link directly to that file. The preview adds no scoring, storage, session, payment or sign-up service.

R06 remains a release condition. Keep the preview label until the signed-in experience matches the public demonstration. In Wave 3, share the approved lesson presentation and a learner-safe fixture between the public demo and the eligible signed-in route. Keep server progress, identity checks and eligibility inside the signed-in route. Recheck the production flags and the approved beat names at that point. Do not embed this static prototype in the application.

## Evidence for public copy

The snapshot of `packages/public-claims-registry/src/records.json` at Aivo revision `8771b9f1` supplied the following English content. The registry version is `2026-08-15.1`. The contract in `packages/public-claims-contract/src/index.ts` permits verified, unexpired records on eligible surfaces. The samples use the approved sentences and identify them with `data-claim-id`.

| Page | Records |
| --- | --- |
| Home | `tutor-count`, `subject-count`, `no-emotion-inference`, `rbac` |
| Families | `virtual-brain-governance`, `no-emotion-inference`, `coppa-practices`, `rbac`, `wcag-target` |
| Pricing | `pricing-trial` |

The pricing tiles separate the registered plan names, amounts and units for comparison. The eligibility and billing sentences are on the page. “Full rates and pricing source” includes the complete approved paragraph and its catalog disclosure. The accessibility answer includes its required audit caveat. The registry has no approved plan-by-plan entitlement table, customer logo permission or testimonial for these samples. The buttons open the relevant previews.

Several verified records have a November 15, 2026 review date and no expiry. The registry still permits them. Ask the content owners to reconfirm `coppa-practices`, `rbac`, `wcag-target`, `no-emotion-inference` and `virtual-brain-governance` before any public rollout. Recheck the current catalog and English disclosures on every later release.

## Performance budget

Target a mobile 75th-percentile largest contentful paint (LCP) below 2.5 seconds and cumulative layout shift below 0.10. Limit each public HTML file to 20,000 bytes, all unique resources needed on initial load to 250,000 bytes uncompressed and unique external JavaScript files to two per page. Allow zero third-party requests. Use these limits again when integrating the approved design in Next.js.

| Page | HTML bytes | Unique resource bytes | Top-frame LCP, five cold runs in ms | LCP p75 | Load event p75 |
| --- | ---: | ---: | --- | ---: | ---: |
| Home with lesson | 12,552 | 220,622 | 908, 880, 1000, 896, 884 | 908 ms | 1,497 ms |
| Families | 13,618 | 141,221 | 684, 628, 612, 644, 640 | 644 ms | 1,213 ms |
| Pricing | 10,327 | 137,930 | 628, 620, 636, 632, 620 | 632 ms | 1,206 ms |

The [full observations](performance.json) are local lab measurements at the time of review. To repeat, serve the static sample folder over loopback HTTP with no compression. Use Chromium 141 with an empty context for each navigation, a 390 × 844 mobile viewport, device scale 2, 4× CPU slowdown, 150 ms latency, 1.6 Mbps download and 0.75 Mbps upload. Install buffered PerformanceObservers for largest-contentful-paint and layout-shift before navigation. Read the top document after the load event, font readiness and 650 ms of settling. Sort the five values and take the fourth for p75. Top-frame layout shift stayed below 0.004 in these runs. The home document's LCP excludes content inside the embedded lesson. Its load event includes the initial frame load. This setup cannot establish field performance, device behavior or the production server response time.

Count the local files Chromium requested once per unique path, including the iframe, shared assets, styles and scripts. The home sample has one deferred review script and the lesson loads it again alongside the activity script. The other pages use only the review script. Native disclosures require no additional JavaScript. The two shared Inter files are local. Explicit frame dimensions reserve the lesson area, and the decorative tiles use CSS and small inline paths.

The earlier F01 audit recorded a saved staging HTML response of 346,843 bytes and 42 script tags. It did not measure LCP. The static preview and a running application have different costs. Re-test a production build with its framework assets, locale routing and cache policy before closing F01.

## Repeatable checks

The public-page walkthrough passed offline in Chromium at 390, 834 and 1440 px. It exercised number-line selection, changing and keeping a mark, Talk board dismissal, all three navigation links, keyboard disclosure expansion and collapse, and opening the standalone lesson from Pricing. The shared [verification script](verify.py) checks the visible frame, viewports, states, focus targets, color pairs, forced colors and reduced motion.

To check the approved wording and demo source against an Aivo checkout, run the following with Python 3.11 or later at its root. It uses the standard library and reads files only. It fails on a base checkout without these samples and checks ten page-to-record mappings in the completed set.

```python
from html.parser import HTMLParser
from pathlib import Path
from datetime import datetime, timezone
import json

samples = Path('design/samples/2026-12-clean')
registry = Path('packages/public-claims-registry/src/records.json')
records = {row['claimId']:row for row in json.loads(registry.read_text())['records']}
expect = {
 'marketing': {'tutor-count','subject-count','no-emotion-inference','rbac'},
 'families': {'virtual-brain-governance','no-emotion-inference',
              'coppa-practices','rbac','wcag-target'},
 'pricing': {'pricing-trial'}
}
class Tags(HTMLParser):
 def __init__(self):
  super().__init__()
  self.ids, self.words, self.frames, self.scripts = set(), [], [], []
 def handle_starttag(self, tag, attrs):
  attrs = dict(attrs)
  if 'data-claim-id' in attrs:
   self.ids.add(attrs['data-claim-id'])
  if tag == 'iframe':
   self.frames.append(attrs.get('src'))
  if tag == 'script':
   self.scripts.append(attrs.get('src'))
 def handle_data(self, text):
  self.words.append(text)

now = datetime.now(timezone.utc)
for slug,required in expect.items():
 raw = (samples/(slug+'.html')).read_bytes()
 assert len(raw)<=20000
 tags = Tags()
 tags.feed(raw.decode())
 assert tags.ids==required and tags.scripts==['review.js']
 assert tags.frames==(['lesson.html?embed=1'] if slug=='marketing' else [])
 text = ' '.join(' '.join(tags.words).split())
 for claim in tags.ids:
  row = records[claim]
  assert row['status'] in ('verified','independently_verified')
  assert 'marketing_web' in row['surfaces'] and 'en' in row['localizedText']
  assert not row['expiresAt'] or now<datetime.fromisoformat(row['expiresAt'].replace('Z','+00:00'))
  assert row['effectiveAt']<=now.date().isoformat()
  assert row['publicText'] and row['publicText'] in text
  assert not row['disclosure'] or row['disclosure'] in text
  assert all(term.casefold() not in text.casefold() for term in row['prohibitedAlternatives'])
 if slug=='pricing':
  for value in ('Free $0 forever with no card','Pro $119 per learner per month',
                'Premium $149.99 per learner per month'):
   assert value in text and value.split(' ')[1] in records['pricing-trial']['publicText']
 print(slug, 'pass', len(required), 'claims')
```
