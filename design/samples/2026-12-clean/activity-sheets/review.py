"""Render the offline owner review with Python, Playwright and local Chromium."""
import base64
import hashlib
import os
from pathlib import Path
import re
import tempfile

from playwright.sync_api import sync_playwright


sample = Path(os.environ.get('AIVO_ACTIVITY_HTML', Path(__file__).with_name('Aivo-Activity-Sheets.html'))).resolve()
pdf = Path(tempfile.mkdtemp(prefix='aivo-activity-')) / 'Aivo-Activity-Review.pdf'
font_faces = '\n'.join(re.findall(r'@font-face\s*{[^}]+}', sample.read_text(encoding='utf-8')))
assert 'font-family:Inter' in font_faces
pages, issues = [], []
captures = 0
bands = ('Pre-K to grade 2', 'Grades 3–5', 'Grades 6–8', 'Grades 9–12')
grades = ('1', '4', '7', '11')
labels = ('prek2', 'g35', 'g68', 'g912')

sheets = [
    ('choose', 'Choose a detail',
     'The learner decides where to start. Try a different choice, then review it before finishing.',
     ('Listen and choose', 'Touch', 'Gaze preview', 'Low stimulation')),
    ('guided', 'Follow a prompt',
     'A short cue directs attention to the water. The learner can change focus while the picture stays in view.',
     ('Two choices', 'Three choices', 'Four choices', 'One hand')),
    ('check-in', 'Ask what feels comfortable',
     'Learners can name a preference, ask for a break or skip this question. The preview makes no inference about mood.',
     ('Two options', 'With a partner', 'Four options', 'Quiet view')),
    ('reflect', 'Reflect on the experience',
     'Leave room for a personal response. A learner can choose what helped, type an idea or skip the prompt.',
     ('Short prompt', 'Manual switch', 'Type an idea', 'Quiet view')),
    ('order', 'Plan a route',
     'Select places in any order. The sequence stays visible as the learner adds, removes or undoes a stop.',
     ('Two at a time', 'Three at a time', 'Four at a time', 'Quiet view')),
    ('manipulate', 'Build a collection',
     'Selecting a find moves it onto the tray. Selecting it again puts it back. Every move works without dragging.',
     ('Two at a time', 'Observation tray', 'One hand', 'Quiet view')),
    ('draw', 'Trace a path',
     'Freehand drawing and large position buttons share one canvas. The buttons let learners place marks without a precise stroke.',
     ('Place points', 'Draw a line', 'Choose a position', 'Quiet canvas')),
    ('speak', 'Invite a friend',
     'The learner can play a phrase, point or type. Speech practice uses no microphone. The AAC example uses text.',
     ('Point to a phrase', 'Speech practice', 'AAC phrases', 'Type a message')),
]


def capture(kind, grade, *, selections=(), typed=None, action='', tablet=False,
            expected_hold='', **options):
    global captures
    width, height = (834, 1112) if tablet else (390, 844)
    pg.set_viewport_size({'width': width, 'height': height})
    if kind not in ('order', 'manipulate', 'draw') and options.get('content') != 'text':
        options.setdefault('total', options.get('load', 3))
    status = pg.evaluate("""options => {
        if (modal.open) modal.close();
        currentPreset = 0;
        apply({...defaults, ...options});
        return {band:D.band, target:D.target, hold:D.hold, count:document.querySelectorAll('.tile').length};
    }""", dict(type=kind, grade=grade, **options))
    assert status['hold'] == expected_hold, (kind, options, status)
    if grade in grades:
        assert status['band'] == labels[grades.index(grade)], status
    if 'minimum' in options:
        assert status['target'] >= options['minimum']
    if 'total' in options and options['total'] == options.get('load') and not expected_hold and not options.get('cvi'):
        assert status['count'] == options['total'], status
    if options.get('cvi'):
        assert status['count'] == 1
    for i in selections:
        pg.locator('.tile').nth(i).click(timeout=2000)
    if typed:
        pg.locator('textarea').fill(typed)
    if action == 'ink':
        rect = pg.locator('.ink').bounding_box()
        for i, (x, y) in enumerate(((.1,.7),(.24,.65),(.32,.48),(.41,.4),(.54,.43),(.66,.6),(.72,.6),(.86,.38))):
            pg.mouse.move(rect['x'] + x * rect['width'], rect['y'] + y * rect['height'], steps=4)
            if i == 0:
                pg.mouse.down()
        pg.mouse.up()
        assert pg.evaluate('state.ink.length') > 0
    if action in ('help', 'review'):
        pg.evaluate("action=>action==='help' ? openSupport('help') : finish()", action)
        assert pg.locator('dialog[open]').count() == 1
        if options.get('cvi'):
            assert pg.locator('.cviCoach').count() == 1
    pg.evaluate("""async()=>{
        await document.fonts.ready;
        await Promise.all([...document.images].map(i=>i.decode()));
        document.activeElement.blur(); scrollTo(0,0); stop();
    }""")
    assert pg.evaluate("document.documentElement.scrollWidth") == width
    if action == 'review':
        assert pg.locator('dialog .confirm').count() == 1
    image = pg.screenshot(type='jpeg', quality=92, full_page=action not in ('help', 'review'))
    captures += 1
    return 'data:image/jpeg;base64,' + base64.b64encode(image).decode()


def panel(title, detail, source):
    return f'''<figure><h2>{title}</h2><div class="detail">{detail}</div>
      <div class="shot"><img alt="{title}, {detail}" src="{source}"></div></figure>'''


def sheet(section, title, summary, items):
    pages.append((section, f'''<h1>{title}</h1><p>{summary}</p>
        <div class="grid">{''.join(items)}</div>'''))


def register_view(kind, i):
    opts = dict(load=(2, 3, 4, 3)[i], reading='short' if i == 0 else 'grade', calm=i == 3)
    if kind in ('order', 'manipulate', 'draw'):
        opts.update(total=6, selections=(1, 0) if i < 2 else (0, 2))
    else:
        opts.update(selections=(i % opts['load'],))
    overrides = {
        ('choose', 0): dict(reading='none'),
        ('choose', 2): dict(route='eye_gaze'),
        ('guided', 3): dict(hand='right', calm=False),
        ('check-in', 1): dict(route='partner_assisted'),
        ('reflect', 1): dict(route='switch', scan=0),
        ('reflect', 2): dict(route='typing', selections=(), typed='I noticed the ripples when I stopped to listen.'),
        ('manipulate', 2): dict(hand='left'),
        ('draw', 1): dict(selections=(), action='ink'),
        ('speak', 1): dict(route='speech'),
        ('speak', 2): dict(route='aac', load=2, selections=(1,)),
        ('speak', 3): dict(route='typing', selections=(), typed='Want to look for shells with me?'),
    }
    opts.update(overrides.get((kind, i), {}))
    return capture(kind, grades[i], **opts)


def monitor(page):
    page.on('pageerror', lambda exc: issues.append(str(exc)))
    page.on('request', lambda req: None if req.url == sample.as_uri() or req.url.startswith('data:') else issues.append('External request'))


css = '''
@page{size:1600px 1410px;margin:0}
*{box-sizing:border-box}
body,figure,h1,h2,p{margin:0}
body{font:22px/1.4 Inter,sans-serif;color:#28233f;-webkit-print-color-adjust:exact}
section{height:1410px;break-after:page;padding:40px 52px 34px;display:flex;flex-direction:column}
section:last-child{break-after:auto}
header,footer{display:flex;align-items:center;justify-content:space-between}
header{height:76px;padding-bottom:19px;border-bottom:2px solid #e3dfed}
header img{height:55px}
header strong,.detail{color:#6331c8}
header strong{font-size:20px;letter-spacing:.04em}
h1{font-size:52px;letter-spacing:-.045em;margin:23px 0 4px;line-height:1.14}
p,.detail,footer{color:#5d5671}
.grid{margin:30px 0;display:grid;grid-template-columns:repeat(4,1fr);gap:22px;flex:1;min-height:0}
figure{display:flex;flex-direction:column;min-width:0}
h2{font-size:24px;letter-spacing:-.025em}
.detail{margin:2px 0 14px;font-size:19px}
.shot{display:flex;flex:1;align-items:start;justify-content:center;position:relative;min-height:0}
.shot img{max-width:100%;max-height:100%;position:absolute;border:1px solid #dcd7eb;border-radius:17px}
footer{font-size:18px;border-top:2px solid #e3dfed;padding-top:16px;margin-top:auto}
.cover{display:grid;grid-template-columns:1fr 820px;gap:70px;align-items:center;flex:1}
.cover h1{font-size:84px;line-height:1.04;letter-spacing:-.055em;margin:30px 0}
.cover .intro{font-size:29px;line-height:1.42}
.cover h2{margin:28px 0 6px;border-top:2px solid #e3dfed;padding-top:22px}
.cover .shot{height:1112px}
.cover b{color:#6331c8}
'''


with sync_playwright() as pl:
    browser = pl.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
    context = browser.new_context(offline=True, service_workers='block', device_scale_factor=1)
    pg = context.new_page()
    monitor(pg)
    pg.goto(sample.as_uri())
    logo = pg.locator('#logo').get_attribute('src')
    image = base64.b64decode(logo.split(',', 1)[1])
    assert hashlib.sha1(b'blob '+str(len(image)).encode()+b'\0'+image).hexdigest() == '1c1c13199ebf8c9240888e23f54384d86eda5a62'
    tablet = capture('manipulate', '4', tablet=True, selections=(0, 2))
    pages.append(('Learner experience  /  D11', f'''<div class="cover"><div>
      <b>Activity design review</b><h1>Exploring<br>the shore</h1>
      <p class="intro">Eight activities show how a familiar setting can adapt to the learner’s age and access needs.</p>
      <h2>Start with the learner</h2>
      <p>Age or enrolled grade guides the presentation. Placement guides the content. Each target uses the larger of the grade floor and the learner’s minimum.</p>
      <h2>Compare the same task</h2>
      <p>The tablet shows a collection in progress at 834 px. Each following activity shows four 390 px phone views, using grades 1, 4, 7 and 11 as examples.</p>
      <h2>What this preview demonstrates</h2>
      <p>Local examples show how controls respond. Switch and gaze use simulated input. No learner data is sent, scored or saved.</p>
      </div><div class="shot"><img alt="Grade 4 tablet with a collection of two finds" src="{tablet}"></div></div>'''))
    for number, (kind, title, summary, settings) in enumerate(sheets, 1):
        sheet(f'Activity {number:02}  /  {kind.capitalize()}', title, summary,
              [panel(bands[i], settings[i], register_view(kind, i)) for i in range(4)])
    sheet('Access review  /  Layout', 'Fit the task to the screen',
          'These complete phone pages include the content below the fold. The long passage comes from the generated grades 9–12 sample set.', [
        panel('Two options', '72 px minimum', capture('choose', '4', load=2, total=2, minimum=72)),
        panel('Six options', '390 px phone', capture('choose', '7', load=6, total=6)),
        panel('Arabic', 'Right-to-left controls', capture('guided', '4', locale='ar', load=3)),
        panel('Longest passage', 'Grade 11 reading', capture('choose', '11', content='text', load=3)),
    ])
    sheet('Access review  /  Support', 'Let the learner call for help',
          'The CVI view keeps one option in focus. Cloud Coach appears on request. When a required resource is unavailable, the activity waits.', [
        panel('CVI lesson', 'Single focus', capture('choose', '4', cvi=True, load=2, minimum=72)),
        panel('CVI help', 'Coach on request', capture('choose', '4', cvi=True, load=2, minimum=72, action='help')),
        panel('Missing picture', 'Picture required', capture('guided', '4', media='missing', expected_hold='picture')),
        panel('Symbols required', 'Accessible version needed', capture('choose', '1', reading='symbols', expected_hold='symbols')),
    ])
    sheet('Access review  /  Learner choice', 'Keep the decision with the learner',
          'A partner can relay the response. The learner reviews it before confirming. Independent reading keeps the passage separate from coaching.', [
        panel('Partner support', 'Select an option', capture('choose', '4', route='partner_assisted', selections=(1,))),
        panel('Confirmation', 'Change or confirm', capture('choose', '4', route='partner_assisted', selections=(1,), action='review')),
        panel('Independent check', 'Reading without coaching', capture('choose', '11', content='text', independent=True, load=2)),
        panel('Mixed direction', 'English text in Arabic layout', capture('choose', '11', content='text', locale='ar', load=2)),
    ])
    sheet('Access review  /  Listening', 'Choose without reading a prompt',
          'English audio names each option. A number key or touch makes a draft. Review lets the learner hear it again. A required audio track must be available.', [
        panel('Listen first', 'Two objects', capture('choose', '1', total=2, load=2, reading='none', audio=True)),
        panel('Number keys', 'Spoken labels', capture('check-in','11',route='typing',reading='none',total=3,load=3,audio=True)),
        panel('Listen again', 'Choice under review', capture('check-in','11',route='typing',reading='none',load=3,total=3,audio=True,selections=(1,),action='review')),
        panel('Audio missing', 'Response paused', capture('choose','7',audio=True,media='audio',expected_hold='audio')),
    ])
    sheet('Access review  /  Languages', 'Keep the activity readable',
          'The reviewer controls stay in English. Each learner page uses the selected language, with labels that wrap at the learner’s target size.', [
        panel('Deutsch', 'Order', capture('order','7',locale='de',load=2,hand='left')),
        panel('Français', 'Speak', capture('speak','4',locale='fr',load=3,route='aac')),
        panel('Español', 'Choose', capture('choose','1',locale='es',load=2)),
        panel('Português', 'Reflect', capture('reflect','11',locale='pt',calm=True,load=4)),
    ])
    sheet('Access review  /  Languages', 'Compare scripts on a phone',
          'The same controls fit the selected script. The English and Arabic examples appear on the earlier activity and access sheets.', [
        panel('Hindi', 'Check-in', capture('check-in','7',locale='hi',load=2,minimum=72)),
        panel('Japanese', 'Choose', capture('choose','4',locale='ja',load=3)),
        panel('Korean', 'Manipulate', capture('manipulate','7',locale='ko',load=3,selections=(1,))),
        panel('Simplified Chinese', 'Draw', capture('draw','11',locale='zh',load=4,selections=(0,2))),
    ])
    coach = sample.parent.parent / 'cloud-coach' / 'character-sheet.html'
    page = context.new_page()
    page.on('pageerror', lambda exc: issues.append(str(exc)))
    page.on('request', lambda req: None if req.url.startswith((coach.parent.as_uri()+'/', 'data:')) else issues.append('External request'))
    page.set_viewport_size({'width':390,'height':844})
    page.goto(coach.as_uri()+'#cvi')
    page.locator('.try-focus').click()
    def coach_capture():
        global captures
        captures+=1
        return 'data:image/jpeg;base64,'+base64.b64encode(page.screenshot(type='jpeg',quality=92)).decode()
    first=coach_capture()
    page.locator('.trial-response input').click()
    second=coach_capture()
    page.locator('.trial-bed summary').click()
    third=coach_capture()
    page.locator('.trial-bed summary').click()
    assert page.locator('.trial-response input').is_checked()
    fourth=coach_capture()
    sheet('Cloud Coach  /  CVI', 'One object at a time',
          'The character appears when invited. Help replaces the activity, and returning preserves the learner’s choice. The learner controls the pace.', [
        panel('Explore', 'A single object', first),
        panel('Choose', 'The dot becomes a ring', second),
        panel('Ask for help', 'One still figure', third),
        panel('Return', 'The ring is still selected', fourth),
    ])
    page.close()

    pg.close()
    print_page = context.new_page()
    monitor(print_page)
    print_page.emulate_media(media='print')
    markup = ''.join(f'''<section><header><img src="{logo}" alt="Aivo Learning"><strong>{section}</strong></header>{content}
      <footer><span>Aivo Learning &nbsp; / &nbsp; Design review &nbsp; / &nbsp; 13 December 2026</span>
      <b>{index:02} &nbsp; / &nbsp; {len(pages):02}</b></footer></section>'''
      for index, (section, content) in enumerate(pages, 1))
    print_page.set_viewport_size({'width': 1600, 'height': 1410})
    print_page.set_content(f'<!doctype html><html lang="en"><meta charset="utf-8"><title>Aivo Activity Review</title><style>{font_faces}{css}</style><body>{markup}</body></html>')
    print_page.evaluate('async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))}')
    assert print_page.locator('header img').count() == len(pages)
    assert print_page.locator('.shot img').count() == captures
    assert not print_page.evaluate("""()=>[...document.querySelectorAll('section,figure,.shot')].some(x=>x.scrollHeight>x.clientHeight+1||x.scrollWidth>x.clientWidth+1)""")
    assert not issues, issues
    print_page.pdf(path=str(pdf), print_background=True, prefer_css_page_size=True, tagged=True, outline=True)
    browser.close()
print(f'{len(pages)} pages, {captures} captures')
print(pdf)
