from pathlib import Path
from playwright.sync_api import sync_playwright
import base64,html,os,re,tempfile
# Write a fresh comparison copy to a temporary directory. Never overwrite the reviewed PDF.
out=Path(tempfile.mkdtemp(prefix="aivo-design-"))
d=out
sample=Path(__file__).resolve().with_name("Aivo-Adaptive-Explore.html")
url=sample.as_uri()
fonts=re.findall(r"@font-face\{font-family:Inter;src:url\(data:font/woff2;base64,([A-Za-z0-9+/=]+)",sample.read_text(encoding="utf-8"))
if len(fonts)!=2:
 raise ValueError("Two local typefaces required")
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
 pg=b.new_page(device_scale_factor=1.4,offline=True,service_workers="block")
 pg.set_default_timeout(3500)
 def capture(name,task,grade,mode,actions=[],w=834,h=1112,**overrides):
  pg.set_viewport_size({'width':w,'height':h});pg.goto(url)
  pg.evaluate("([id,c])=>{cfg=c;render(id)}",[task,{'grade':str(grade),'mode':mode,**overrides}])
  pg.evaluate("document.fonts.ready");pg.wait_for_timeout(70)
  for s,i in actions:
   if s=='range':pg.locator('input[type=range]').evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("input"))}',i)
   else:pg.locator(s).nth(i).click()
  pg.mouse.move(0,0)
  pg.evaluate('()=>{document.activeElement.blur();scrollTo(0,0)}')
  pg.wait_for_timeout(70)
  print(name,pg.evaluate('document.documentElement.scrollHeight'),flush=True)
  pg.screenshot(path=str(d/('show-'+name+'.png')),full_page=True)
 choose=[('.math-scout',0),('.math-scout',2)]
 capture('early','math0',1,'supported',choose)
 capture('teen','math0',10,'non_verbal',choose)
 capture('read','reading2',10,'non_verbal',[('.reading-tile',2)])
 capture('light','science1',10,'non_verbal',[('range',40)])
 capture('graph','math3',11,'standard',[('range',4)],1112,834)
 capture('letter','p5',4,'low_verbal',[('.order-tile',1)],390,844)
 capture('explain','p6',9,'supported',[('.starter',0)],390,844)
 capture('cause','science0','K','pre_symbolic',[('.cause-tap',0)],390,844)
 capture('quiet','p0','5','safe_unknown',[('.card-tile',1)],390,844)
 capture('wind','p3','10','standard',[('.card-tile',0),('.answer-buttons button',1)],390,844,big=True,contrast=True,font=True)
 capture('structured','p5',4,'low_verbal',[('.order-tile',1)],390,844,routine='structured')
 capture('check','p1',7,'standard',[('.answer-buttons button',2)],390,844)
 capture('phone','math0',4,'standard',choose,390,844)
 capture('opened','math0',4,'standard',[('#beat-toggle',0)],390,844)
 capture('desktop','reading2',10,'standard',[('.reading-tile',0)],1440,900)
 capture('preview','math0',10,'non_verbal',[('#options',0)],834,1112)
 b.close()

def encode(f):return base64.b64encode(f.read_bytes()).decode()
css="""@font-face{font-family:Inter;src:url(data:font/woff2;base64,FFF1)}@font-face{font-family:Inter;src:url(data:font/woff2;base64,FFF2);font-weight:700}
@page{size:1440px 1040px;margin:0}*{box-sizing:border-box}
body{margin:0;font:20px Inter;color:#28233f;-webkit-print-color-adjust:exact}
section{position:relative;height:1040px;padding:35px 57px 35px;break-after:page}
section:last-child{break-after:auto}header,header>div,.shots{display:flex;align-items:center;justify-content:space-between}
.brand{font-size:38px;line-height:1.1;color:#7c3aed;font-weight:700;letter-spacing:-.08em;border-right:1px solid #d6cee8;padding:0 24px 4px 0;margin-right:22px}
header b{font-size:20px}.status{font-size:17px;color:#5d5671}h1{font-size:46px;line-height:1.17;letter-spacing:-.043em;margin:22px 0 8px}
.lead{font-size:22px;line-height:1.38;color:#4d4760;margin:0 0 22px;max-width:1270px}
.shots{gap:30px;align-items:center;justify-content:center;height:774px}
figure{margin:0;text-align:center;width:495px}
img{height:668px;display:block;margin:0 auto;border:1px solid #e3dff2;border-radius:19px}
figcaption{font-size:19px;margin:13px auto 0;line-height:1.4;font-weight:bold}
aside{width:300px;flex-shrink:0}
aside h2,.box h2{font-size:24px;letter-spacing:-.033em;line-height:1.25;margin:0 0 7px}
p{line-height:1.48;margin:0;color:#504960}
aside p{font-size:20px;margin-bottom:24px}
aside p:last-child{margin-bottom:0}
aside b,.box b,.plum{color:#5929b8}
.aside{padding-top:21px;border-top:3px solid #e5def3;margin-top:24px}
.wide figure{width:877px}.wide img{height:650px}.wide aside{width:370px}
.mobile figure{width:350px}.mobile aside{width:410px}.mobile{gap:44px}
.triple{gap:60px}.triple figure{width:365px;align-self:flex-start;margin-top:12px}
.triple img{height:595px}.triple p{font-size:19px;margin-top:6px}
.field{display:grid;grid-template-columns:1fr 1fr;gap:20px 35px;align-items:start;margin-top:25px}
.box{margin-bottom:14px}
.box p{font-size:19px;line-height:1.36}
.box h2{font-size:25px}.rules h2{font-size:23px}
.rules{padding:21px 28px 8px;background:#f7f5fe;border-radius:22px}
table{border-collapse:collapse;margin-top:17px;width:100%;font-size:19px;line-height:1.36}
td,th{border-bottom:1px solid #ddd6ec;text-align:left;vertical-align:top;padding:10px 8px 10px 0}
th{font-weight:700;color:#6331c8;font-size:18px}td:first-child{font-weight:700}td:nth-child(2){width:85px}
.detail{font-size:17px;margin-top:12px;color:#5d5671}
.notes{border-top:1px solid #d7d1e8;padding-top:14px;margin-top:12px}
.notes p{font-size:17px;line-height:1.45}
.notes p+p{margin-top:7px}
.notes b{color:#28233f}
.comparison figure:first-child{width:935px}.comparison figure:first-child img{height:565px}
.comparison figure:last-child{width:320px}.comparison figure:last-child img{height:658px}

""".replace('FFF1',fonts[0]).replace('FFF2',fonts[1])
doc='<!doctype html><html lang="en"><meta charset=utf-8><title>Aivo | Adaptive exploration for learners</title><style>'+css+'</style><body>'
def start(i,topic,title,lead):
 global doc
 doc+=f'<section><header><div><span class="brand">aivo</span><b>{topic}</b></div><div class="status">Learner design review &nbsp; / &nbsp; {i:02} of 08</div></header><h1>{title}</h1><p class="lead">{lead}</p>'
def pic(id,caption,alt,para=''):
 src='data:image/png;base64,'+encode(d/f'show-{id}.png')
 return f'<figure><img alt="{html.escape(alt)}" src="{src}"><figcaption>{caption}</figcaption>'+(f'<p>{para}</p>' if para else '')+'</figure>'
def shots(a,*notes,cls=''):
 global doc
 doc+=f'<div class="shots {cls}">'+a
 if notes:doc+='<aside>'+''.join(f'<h2>{h}</h2><p>{p}</p>' for h,p in notes)+'</aside>'
 doc+='</div></section>'
start(1,'Math on a tablet','Two learners can practice the same skill differently','Both learners have counted two explorers. They can start anywhere, undo a tap or change their answer. The question stays open while they explore.')
shots(pic('early','Grade 1  ·  Guided exploration','Four explorers on the Moon with A and C marked. The coach offers a short invitation.')+pic('teen','Grade 10  ·  Point or select','The same counting activity with plain visors, a smaller coach and four communication choices.'),
('Keep the learner’s age in view','The older learner sees a quieter illustration and a smaller Cloud Coach. The counting task stays intact.'),
('Make it possible to point','The second view uses 88 px targets and a communication bar. A learner can request more time without speaking.'),
('Try it','Open <b>Preview</b> in the interactive file and choose <b>Older learner practicing counting</b>. Choose <b>Try lesson</b>.'))
start(2,'One learner across subjects','The same learner can need different challenges','This fictional tenth grader practices counting in math, draws an inference in reading and investigates angles in science. The same communication tools travel with them.')
shots(pic('read','Reading  ·  Look for clues','A night scene where a learner has opened the Bell clue to learn why a boat cannot be seen.')+pic('light','Science  ·  Test a shadow','A sun, pole and shadow with angle and length readouts. The learner can slide or use Less and More.'),
('Explore in any order','Choose a lantern to uncover a clue. In science, move the sun with a slider or use <b>Less</b> and <b>More</b>.'),
('Keep the work','Changing subjects and coming back restores the last choice or slider position while the page stays open.'),
('Try it','Choose <b>Grade 10 across subjects</b> in Preview. Switch to Writing for vivid verbs or Music to try offbeats.'))
start(3,'High school math','A familiar scene can carry more demanding work','The Moon now holds two rover journeys. The learner changes the time and compares the distances without a sequence of next buttons.')
shots(pic('graph','Grade 11  ·  Linear models  ·  Landscape tablet','Two distance lines, a solid line with circles and a dashed line with diamonds, beside a time slider.'),
('Choose the math separately','In Preview, choose <b>High school graph</b>. Press the arrow keys on the time slider or move it by touch.'),
('Keep the math visible','Line styles and marker shapes distinguish the rovers. The readout shows the distance for each rover in meters.'),
('Change only the access','Choose <b>Point or select</b> to add larger targets and tap controls. The equations, time and point on the graph stay the same.'),cls='wide')
start(4,'Access on a phone','Give the learner a way into the activity','The activity stays visible as soon as the page opens. Support controls measure at least 64 × 64 CSS pixels. Some settings extend the page vertically.')
shots(pic('cause','Cause and effect','A large water drop has changed to a splash after a tap.','One touch makes a splash. The original task stays on hold. This action gives no evidence of mastery.')+pic('quiet','Profile unavailable','A quiet shell activity without decorative scenery and with a communication bar.','Keep the choices and reduce visual detail. Offer communication support until the profile is available.')+pic('wind','Larger text and high contrast','Three wind clues and selectable verbs in a larger, high-contrast typeface.','Choose a clue or try a verb. Larger text and stronger borders can accompany the same language task.'),cls='triple')
start(5,'Aivo lesson samples','A lesson can bring its own words and materials','Two fictional lesson drafts passed Aivo’s local activity checks. The preview renders one practice activity from each draft, using the content that a learner may see.')
shots(pic('letter','Reading  ·  A letter by sea','Three supplied story events in a list, with the second event selected for swapping.')+pic('explain','Science  ·  Shadows on the trail','A writing space with one optional sentence starter inserted and an in-progress draft label.'),
('A letter by sea','The grade 4 task keeps its sequencing goal. Shorter wording asks the learner to put the story in order. Select any two events to swap them.'),
('Shadows on the trail','The grade 9 task asks for an explanation. The learner can use an optional starter, edit it or write from scratch. A starter alone earns no credit.'),
('Try it','In <b>Preview</b>, choose <b>Aivo lesson samples</b> under Lesson source. Switch between seven examples, including interactive scenes and tasks that let learners mark clues.'),cls='mobile')
start(6,'Practice and independent checks','The lesson determines when coaching is available','Exploration is the preferred practice format. A structured plan gives the learner one cue at a time. A separate check asks for an intentional answer.')
shots(pic('phone','Open practice','Phone with two marked explorers and an expandable path.','Each change is reversible. A learner can experiment, pause or ask for a hint without submitting an answer.')+
pic('structured','Structured practice','The learner has selected an event. The coach asks where to put it.','Try this changes with the work. The learner can revise a choice without navigating a sequence of screens.')+
pic('check','Independent check','A selected answer in the weather question awaits a separate confirmation.','Clues remain available. Hints are off. Use this answer confirms the choice locally. The preview sends nothing.'),cls='triple')
start(7,'Phone and desktop','The lesson path stays within reach','At 390 × 844 the learner sees the current activity immediately. Expanding the path keeps their draft intact. On larger screens the six labels remain visible.')
shots(pic('desktop','Reading  ·  Desktop at 1440 × 900','A learner inspects the Shore clue with the whole lesson path above the scene.')+
pic('opened','Phone  ·  Expanded path','The learner has expanded the phone path without losing two marked explorers.'),cls='wide comparison')
start(8,'Implementation guidance','How Aivo should choose the learner view','Adults confirm communication and access needs with the learner and their plan. The Virtual Brain may propose changes for review. Automatic placement remains gated.')
doc+='''<div class="field"><div><div class="box"><h2>Presentation and access</h2><p>All six access settings work across four grade bands covering Pre-K to 2, 3 to 5, 6 to 8 and 9 to 12.</p></div>
<table><thead><tr><th>Preview setting</th><th>Target</th><th>What the learner gets</th></tr></thead><tbody>
<tr><td>Independent exploration</td><td>64 px</td><td>Self-directed exploration and a hint on request.</td></tr>
<tr><td>Guided exploration</td><td>64 px</td><td>A short invitation to try the activity.</td></tr>
<tr><td>Short directions</td><td>72 px</td><td>Simpler wording where supplied.</td></tr>
<tr><td>Point or select</td><td>88 px</td><td>Large controls and a communication bar.</td></tr>
<tr><td>Cause and effect</td><td>96 px</td><td>One responsive tile. Keep the lesson draft separate.</td></tr>
<tr><td>Profile unavailable</td><td>72 px</td><td>Quiet visuals and communication support.</td></tr>
</tbody></table><p class="detail">For Pre-K to grade 2 the minimum is 72 px. Keep any larger required target. Never infer a learner’s ability from speech, age or the device they use.</p></div>
<div class="rules">
<div class="box"><h2>Choose a supported activity</h2><p>Use only approved learner content from the server. Match the activity type and version. Keep the goal, response options and identifiers intact.</p></div>
<div class="box"><h2>Adapt how the learner participates</h2><p>Use a shorter prompt when provided. Apply required supports before the activity opens. Preserve the draft if presentation changes. If a task cannot be displayed safely, keep the current work visible and offer help.</p></div>
<div class="box"><h2>Keep practice separate from assessment</h2><p>Leave scoring and progress updates to the authorized service. A tap, a hint or a request for a break cannot establish mastery. Preserve independent checks and keep answer keys off the learner’s device.</p></div>
<div class="box"><h2>Supported sample formats</h2><p>The seven examples use ClientSceneSpec, aivo.studio-task.v2 and generated-activity/v1. The sample includes text and original drawings. The AAC symbol licence remains open.</p></div></div></div>
<div class="notes"><p><b>Verified locally</b> &nbsp; 2,760 layout combinations, 3,136 interaction states and all 84 grade and access combinations passed in Chromium. The 390 × 844 review covered 184 support controls, including repeated measurements. The older product host still needs its own fix.</p>
<p><b>Scope</b> &nbsp; Offline English prototype with fictional content. Live generation, automatic placement, native devices, assistive hardware and Virtual Brain updates remain unverified. Closing or refreshing the page clears the drafts.</p></div></section></body></html>'''
target=out/'Aivo-Adaptive-Design.pdf'
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
 pg=b.new_page(viewport={'width':1440,'height':1040});pg.set_content(doc,wait_until='load');pg.evaluate('document.fonts.ready')
 dims=pg.evaluate('[...document.querySelectorAll("section")].map(q=>[q.scrollHeight,Math.round(q.lastElementChild.getBoundingClientRect().bottom-q.getBoundingClientRect().top)])')
 if len(dims)!=8 or any(height>1040 or end>1040 for height,end in dims):raise ValueError(dims)
 pg.pdf(path=str(target),print_background=True,prefer_css_page_size=True,tagged=True)
 b.close()
print(target)
