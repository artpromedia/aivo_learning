"""Reproduce the design review offline from the HTML. Output goes into a temporary directory."""
from pathlib import Path
import base64, hashlib, html, os, re, tempfile
from playwright.sync_api import sync_playwright

out=Path(tempfile.mkdtemp(prefix="aivo-design-"))
sample=Path(__file__).resolve().with_name("Aivo-Adaptive-Explore.html")
contents=sample.read_text(encoding='utf-8')
fonts=re.findall(r"@font-face\{font-family:Inter;src:url\(data:font/woff2;base64,([A-Za-z0-9+/=]+)",contents)
assert len(fonts)==2
png=re.search(r'<img id="logo".*?src="data:image/png;base64,([^"]+)"',contents)[1]
image=base64.b64decode(png,validate=True)
assert hashlib.sha1(b'blob '+str(len(image)).encode()+b'\0'+image).hexdigest()=='1c1c13199ebf8c9240888e23f54384d86eda5a62'
logo=f'<img class="logo" width="124" height="50" alt="Aivo Learning" src="data:image/png;base64,{png}">'
css="""@font-face{font-family:Inter;src:url(data:font/woff2;base64,FFF1)}
@font-face{font-family:Inter;src:url(data:font/woff2;base64,FFF2);font-weight:bold}
@page{size:1440px 1060px;margin:0}
*{box-sizing:border-box}
body{margin:0;font:20px/1.42 Inter,sans-serif;color:#28233f;-webkit-print-color-adjust:exact}
section{position:relative;height:1060px;padding:28px 54px 32px;break-after:page}
section:last-child{break-after:auto}
header,.row,.tag,footer{display:flex;align-items:center}
header,footer{justify-content:space-between;color:#5d5671}
header{padding-bottom:17px;border-bottom:1px solid #ddd8e9;font-size:18px}
.tag{gap:24px}
.tag b{color:#6331c8;border-left:1px solid #ccc7d8;padding:4px 0 4px 22px}
h1,h2,p,figure{margin:0}
h1{margin-top:22px;font-size:46px;line-height:1.14;letter-spacing:-1.9px}
.lede{margin:8px 0 14px;font-size:22px;max-width:1305px;color:#514b64}
.row{gap:24px;justify-content:center;height:744px}
figure{flex:1;min-width:0;text-align:center}
.screen{height:650px;width:100%;display:flex;justify-content:center;align-items:center}
.screen img{border:1px solid #ddd9ea;border-radius:18px;display:block;max-width:100%;max-height:100%;width:auto;height:auto}
figcaption{font-size:18px;color:#5d5671;margin:12px 0 0}
figcaption b{color:#28233f;display:block;font-size:20px;line-height:1.25;letter-spacing:-.5px;padding-bottom:3px}
footer{position:absolute;left:54px;right:54px;bottom:22px;font-size:17px}
.panel{flex:0 0 420px;padding-right:15px}
.panel h2{font-size:24px;letter-spacing:-.65px;line-height:1.26}
.panel p{color:#514b64;margin:5px 0 26px;font-size:21px}
.panel b,.panel a{color:#6331c8}
.wide{flex:1.6}.wide .screen,.wide+.narrow .screen{height:636px}
.cover .panel{flex-basis:485px}
.cover h1{font-size:61px;line-height:1.04;letter-spacing:-2.6px;margin:10px 0 22px}
.cover .panel p{font-size:23px}
.cover .row{margin-top:14px;height:852px}
.cover .screen{height:740px}
.cover .screen img{max-height:100%;height:100%;object-fit:contain}
.cover .panel .eyebrow{font-size:18px;color:#6331c8;font-weight:bold;margin-bottom:16px}
a{color:inherit;text-underline-offset:4px}
""".replace('FFF1',fonts[0]).replace('FFF2',fonts[1])
pages=[]
shots={}
def panel(*pairs):
 return '<div class="panel">'+''.join(f'<h2>{k}</h2><p>{v}</p>' for k,v in pairs)+'</div>'

def page(kicker,heading,body,items,foot='Phone 390 × 844   /   Full page shown where the activity scrolls',cover=False):
 n=len(pages)+1
 title='' if cover else f'<h1>{heading}</h1><p class="lede">{body}</p>'
 pages.append(f"""<section class="{'cover' if cover else ''}">
 <header><div class="tag">{logo}<b>{kicker}</b></div><div>Learner design review &nbsp; / &nbsp; 13 December 2026</div></header>
 {title}<div class="row">{''.join(items)}</div>
 <footer><span>{foot}</span><span>Exploratory practice &nbsp; / &nbsp; {n:02}</span></footer></section>""")

def figure(name,label,desc,style=''):
 data=base64.b64encode(shots[name].read_bytes()).decode()
 return f'<figure class="{style}"><div class="screen"><img alt="{html.escape(label)}" src="data:image/jpeg;base64,{data}"></div><figcaption><b>{label}</b>{desc}</figcaption></figure>'

# Each row has a specific learning question and four independent, reversible activities.
series={
 'sel':('Harmony','Social and emotional learning','A learner can skip the check-in, arrange a reading corner, practice an invitation or ask a friend to keep a photo private. A sky choice has no score or inferred meaning.'),
 'speech':('Echo','Speech and communication','Listen to a word, tap its syllables, construct a request or ask for clarification. Every activity works by pointing. The sample never opens a microphone or judges pronunciation.'),
 'math':('Nova','Mathematics','Count explorers in any order, combine packs or compare the crystals collected by pairs of cells. The rover graph lets learners move time forward and backward.'),
 'reading':('Sage','Reading','Choose a lantern to compare sounds, build a word or uncover a clue. At the ferry pier, open two accounts at once to check whether their details agree.'),
 'writing':('Sage','Writing','Revisit any part of a sentence. Changes in movement and tone appear in the harbor. A ferry notice gives the writer a reason to be precise about the reader, time and action.'),
 'science':('Spark','Science','Move one variable at a time and watch the shadow respond. In the projection experiment, vary the card, screen or light distance and inspect the resulting scale.'),
 'history':('Chrono','Social studies','Examine a fictional port through objects, changing crossings, layers of soil and accounts of a departure. The learner chooses which evidence to inspect first.'),
 'geography':('Atlas','Geography','Revisit a place on the same island to study landforms, directions and height. Compare a ridge, a bridge and a coastal route using distance and climbing effort.'),
 'coding':('Pixel','Coding and computational thinking','Change a command and inspect the route through a reef. Try a loop, compare one rule on two maps or trade distance against the energy required for a journey.'),
 'stem':('Forge','Engineering','Choose a wheel and observe the direction of its partner. Then change tooth counts and compare how intermediate gears or linked shafts affect the output.'),
 'music':('Cadence','Music and rhythm','Place sounds and rests, vary pitch and explore the spaces between beats. The keyboard shows how moving one note changes the position of a chord.'),
 'creative':('Muse','Creative arts','Build a botanical print from shapes. Try a border, move a fold line or vary the angle between motifs. A learner can return to any choice without restarting.'),
 'pe':('Vigor','Physical education','Explore a pass by choosing where the ball goes and how it travels. A seated or imagined route is available throughout. No movement capture is used.'),
 'languages':('Lingua','World languages','Try a Spanish market exchange with an English gloss. Vary the fruit, quantity and wording. When an item runs out, change the request and see how the sentence changes.'),
 'life':('Compass','Life skills','Pack for the weather, choose what fits before the bus or try a purchase. The running balance lets learners change their minds without a penalty or a countdown.'),
 'executive':('Compass','Executive function','Explore a workspace, pack from a picture list and rearrange tasks for an exhibition. A rainy day changes the plan. Learners can compare new locations without time pressure.')
}
clicks={
 'sel':('.hrm-option', [[],[0,1],[0],[2]]),
 'speech':('.ech-pick',[[],[2],[1],[1]]),
 'math':('.math-scout',[[0,2],[1,2],[0,1],[]]),
 'reading':('.reading-tile',[[0],[2],[1],[]]),
 'writing':('.writing-part',[[0],[1],[0],[]]),
 'music':('.music-pad',[[1],[3],[1],[]]),
 'coding':('.wk-action',[[0,1,0],[2],[0],[0]]),
 'stem':('.wk-action',[[0],[2],[1],[2]]),
 'creative':('.wk-action',[[1],[2],[0],[0]]),
 'pe':('.mv-control',[[2],[1],[0,2],[1]]),
 'languages':('.mv-control',[[2],[2],[1],[1]]),
 'history':('.fld-pick',[[0],[2],[0],[1]]),
 'geography':('.fld-pick',[[0],[1],[2],[1]]),
 'life':('.fld-pick',[[1],[0,2],[1,2],[1]]),
 'executive':('.plan-action',[[0],[1,2],[1],[1]])
}
def choices(key,i):
 if key=='science' and i<3:return [('range',[69,55,2][i])]
 if key=='math' and i==3:return [('range',4)]
 if i==3 and key in ('reading','writing','science','music'):
  return [('.sen-tools button',j) for j in {'reading':[1],'writing':[2],'science':[0],'music':[1]}[key]]
 sel,idx=clicks[key]
 actions=[(sel,j) for j in idx[i]]
 if key=='speech' and i==1:actions.extend([('.ech-beat',0),('.ech-beat',0)])
 if key=='speech' and i==2:actions.append(('.ech-frame',1))
 return actions

with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
 pg=b.new_page(device_scale_factor=1,offline=True,service_workers="block")
 pg.set_default_timeout(3500)
 problems=[]
 pg.on("pageerror",lambda e:problems.append(str(e)))
 pg.on("request",lambda r:None if r.url==sample.as_uri() or r.url.startswith('data:') else problems.append('network'))
 pg.goto(sample.as_uri())
 pg.evaluate('document.fonts.ready')
 titles=pg.evaluate('Object.fromEntries(Object.entries(tasks).map(([id,t])=>[id,t.title]))')
 assert pg.evaluate("keys")==list(series)
 def capture(name,task,grade,mode='standard',actions=(),w=390,h=844,**flags):
  pg.set_viewport_size({'width':w,'height':h})
  pg.evaluate("""([id,c])=>{cfg=c;drafts.clear();if(!render(id))throw Error(id);scrollTo(0,0)}""",
              [task,{'grade':str(grade),'mode':mode,**flags}])
  for s,i in actions:
   if s=='range':pg.locator('input[type=range]').evaluate('(e,v)=>{e.value=v;e.dispatchEvent(new Event("input"))}',i)
   else:pg.locator(s).nth(i).click()
  pg.mouse.move(0,0)
  pg.evaluate('async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images).map(i=>i.decode()));document.activeElement.blur();scrollTo(0,0)}')
  assert pg.evaluate("document.documentElement.scrollWidth<=innerWidth+1 && $('#learner-header img').naturalWidth===640")
  shots[name]=out/(name+'.jpg')
  pg.screenshot(path=str(shots[name]),type='jpeg',quality=77,full_page=True)
  print(name,flush=True)
 for k in series:
  for i in range(4):
   capture(k+str(i),k+str(i),('1','4','7','11')[i],actions=choices(k,i))
 capture('welcome','sel0',3,w=834,h=1112)
 capture('request','speech2',8,'non_verbal',choices('speech',2),834,1112)
 capture('weather','sel0',10,'non_verbal',[('.hrm-option',1)],834,1112)
 capture('sound','speech0',3,w=834,h=1112)
 choose=[('.math-scout',0),('.math-scout',2)]
 capture('early','math0',1,'supported',choose,834,1112)
 capture('teen','math0',10,'non_verbal',choose,834,1112)
 capture('read','reading2',10,'non_verbal',[('.reading-tile',2)],834,1112)
 capture('light','science1',10,'non_verbal',[('range',40)],834,1112)
 capture('graph','math3',11,'standard',[('range',4)],1112,834)
 capture('letter','p5',4,'low_verbal',[('.order-tile',1)])
 capture('explain','p6',9,'supported',[('.starter',0)])
 capture('cause','science0','K','pre_symbolic',[('.cause-tap',0)])
 capture('quiet','p0',5,'safe_unknown',[('.card-tile',1)])
 capture('wind','p3',10,'standard',[('.card-tile',0),('.answer-buttons button',1)],big=True,contrast=True,font=True)
 capture('structured','p5',4,'low_verbal',[('.order-tile',1)],routine='structured')
 capture('check','p1',7,'standard',[('.answer-buttons button',2)])
 capture('phone','math0',4,'standard',choose)
 capture('opened','math0',4,'standard',[('#beat-toggle',0)])
 capture('desktop','reading2',10,'standard',[('.reading-tile',0)],1440,900)
 capture('preview','math0',10,'non_verbal',[('#options',0)],834,1112)
 assert not problems,problems
 b.close()

f=figure
page('D11   /   Owner review','','',[
 """<div class="panel"><p class="eyebrow">PRE-K TO GRADE 12</p>
 <h1>Room to explore</h1>
 <p>At the lake, a learner can choose a sky or skip the question. At the aquarium, a learner can build a request without speaking.</p>
 <p>Each of the <b>14 tutors</b> shares the Cloud Coach and the same access tools. The activity changes with the subject and the skill being practiced.</p>
 <h2>Find your way</h2>
 <p>Pages 2–4 &nbsp; SEL and Speech<br>Pages 5–18 &nbsp; Other subjects<br>Pages 19–24 &nbsp; Access and assessment</p></div>""",
 f('welcome','Harmony · Optional check-in','Tablet, grade 3'),
 f('speech2','Echo · Making a request','Phone, grade 7')],
 '16 subject areas   /   64 practice activities   /   Offline prototype',True)
page('Priority review   /   SEL and Speech','The learner decides how to respond',
 'Both activities can be completed by pointing. A weather choice carries only the meaning the learner gives it. Echo can play a sample sentence without recording the learner.',[
 f('weather','Harmony · Private check-in','Grade 10, point or select'),
 f('request','Echo · Build a request','Grade 8, point or select'),
 panel(('Try the sky','Select another sky or choose <b>Skip</b>. Leaving the check-in clears the selection. The preview sends nothing.'),
       ('Try a request','Change either part of the sentence. Choose <b>Hear request</b> or simply show the text.'),
       ('What counts','No feeling, speech rating or level of mastery is inferred. There is no microphone input.'))],
 'Tablet 834 × 1112   /   Larger controls and a communication row')
for i,(k,(person,area,info)) in enumerate(series.items()):
 page(('Priority review' if i<2 else 'Practice')+'   /   '+person,area,info,
      [f(k+str(j),titles[k+str(j)],'Grade '+str(g)) for j,g in enumerate([1,4,7,11])],
      'Phone 390 × 844   /   Grades shown are examples. Each skill is available at every grade.')
page('Learner settings','Keep the skill and change the presentation',
 'Both learners counted two explorers. A teenager working on counting can use larger targets and a quieter coach without changing to a younger grade.',[
 f('early','Grade 1 · Counting','Guided exploration'),f('teen','Grade 10 · Counting','Point or select'),
 panel(('Grade and age','Four visual treatments span Pre-K through grade 12. The learner never sees a grade label.'),
       ('Skill and concept','Select a skill for each subject. Changing the math skill leaves reading and science alone.'),
       ('Access','Adults confirm needs with the learner and their plan. A practice choice never removes a support.'))],
 'Tablet 834 × 1112   /   Compare the same activity at two ages')
page('Learner settings','A learner can work at different levels across subjects',
 'The same grade 10 profile can practice inference in Reading and sun angles in Science. Use Preview to adjust access, text and pacing independently of the subject.',[
 f('read','Reading · Inference','Choose a clue'),f('light','Science · Sun angle','Adjust with a slider or buttons'),
 f('preview','Review controls','Choose the task and access separately')],'Tablet 834 × 1112   /   Adult controls are separate from the learner header')
page('Practice and assessment','Guidance follows the plan',
 'Practice starts open unless the plan calls for structure. During an independent check, the learner can choose and revise an answer. The coach withholds hints.',[
 f('phone','Explore freely','Choose in any order'),f('structured','Structured practice','One cue follows the choice'),
 f('check','Independent check','Confirm a draft deliberately'),f('wind','Alternate type and contrast','Same check protections')])
page('Communication and access','Participation can be a complete experience',
 'The first view holds the assigned task while a single tile responds to touch. An unknown profile gets quiet controls. The other views show an ordered response and a typed explanation.',[
 f('cause','Cause and effect','Kindergarten · Science'),f('quiet','Unknown profile','Grade 5 · Math'),
 f('letter','Short directions','Grade 4 · Reading'),f('explain','Guided exploration','Grade 9 · Science')])
page('Responsive layout','The whole path is available on demand',
 'On a phone, expand the path to see the six stages through Reflect. On a tablet, the stages remain visible while the learner changes a graph. The lesson path is for orientation.',[
 f('graph','Landscape tablet · 1112 × 834','Move time and compare the rovers','wide'),
 f('opened','Phone · 390 × 844','Expanded lesson path','narrow')],'Product stages   /   Get Ready, Learn, Try Together, Practice, Show What You Know, Reflect')
page('Scope and handoff','One lesson surface, with the activity in focus',
 'This review uses fictional data and local audio. The official logo, question, activity and Cloud Coach stay visible without a row of instructions to complete.',[
 f('desktop','Desktop · 1440 × 900','A grade 10 reader opens a clue at the pier.','wide'),
 panel(('Open the prototype','Download the HTML and open it in a browser. Use <b>Preview</b> for the grade, subject, skill and access settings.'),
       ('What was tested','All 64 activities respond to input. The offline checks also cover all 16 subject routes and seven examples of data sent to a learner view.'),
       ('Before rollout','Native device checks, full renderer coverage and access reviews remain open. No profile, grade or progress record was changed.'))],
 'Design evidence only   /   No live generation, scoring, or learner records')
assert len(pages)==24 and len(shots)==84
doc='<!doctype html><html lang="en"><meta charset="utf-8"><title>Room to explore · Aivo Learning</title><style>'+css+'</style><body>'+''.join(pages)+'</body></html>'
source=out/'review.html'
source.write_text(doc)
pdf=out/'Aivo-Adaptive-Design.pdf'
with sync_playwright() as pl:
 b=pl.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'))
 pg=b.new_page(offline=True,viewport=dict(width=1440,height=1060))
 pg.goto(source.as_uri())
 pg.emulate_media(media='print')
 pg.evaluate('async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images).map(i=>i.decode()))}')
 assert pg.locator('header .logo').count()==len(pages)
 assert pg.locator('figure').count()>=len(shots)
 bounds=pg.evaluate("""()=>[...document.querySelectorAll('section')].map((section,i)=>{
   const rect=n=>n.getBoundingClientRect();
   const row=section.querySelector('.row'),foot=section.querySelector('footer');
   const top=rect(foot).top;
   return [i+1,Math.floor(top-Math.max(...[...row.children].map(c=>rect(c).bottom))),section.scrollWidth];
 })""")
 assert all(gap>=5 and w<=1440 for i,gap,w in bounds),bounds
 assert len(pages)==24 and len(shots)==84, (len(pages),len(shots))
 pg.pdf(path=str(pdf),print_background=True,prefer_css_page_size=True,tagged=True,outline=True)
 assert pdf.stat().st_size<5*1024*1024, pdf.stat().st_size
 b.close()
print(f'{len(pages)} pages, {len(shots)} captures')
print(pdf)
