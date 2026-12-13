"""Offline Cloud Coach review. Use Python 3.10+, Playwright and a Chromium executable."""
from pathlib import Path
import os
import shutil
from xml.etree import ElementTree as ET
from collections import Counter
from urllib.parse import urlparse, unquote
import base64
import re
import sys
from playwright.sync_api import sync_playwright

DIR = Path(__file__).resolve().parent
CHROME = os.getenv('CHROMIUM') or shutil.which('chromium')
POSES = 'wave presenting pointing hint reading listening break adult well-done'.split()
ART = [name + '.svg' for name in POSES + ['icon','teen','quiet']]
PAGES = ['character-sheet.html']
SIZES = [(390,844),(834,1112),(1440,960)]
count = Counter()
errors=[]
def test(group, value, why):
    if value:
        count[group]+=1
    else:
        errors.append(group+' / '+why)
        print('FAIL',errors[-1])
for file in ART+PAGES:
    test('presence',(DIR/file).is_file(),file)
if errors:
    print('Baseline',count['presence'],'passed,',len(errors),'missing')
    sys.exit(1)

def semantic(file):
    raw=(DIR/file).read_bytes()
    try:
        root=ET.fromstring(raw)
    except ET.ParseError as e:
        test('xml',False,file+' parse error '+str(e))
        return False
    test('xml',root.tag=='{http://www.w3.org/2000/svg}svg',file+' expected SVG namespace')
    view=[float(i) for i in re.split('[ ,]+',root.get('viewBox','').strip()) if i]
    test('viewBox',len(view)==4 and min(view[2:])>0,file+' invalid viewBox')
    lim=4000 if file=='icon.svg' else 20000
    test('bytes',0<len(raw)<lim,f'{file} {len(raw)} bytes (must be below {lim})')
    print(f'{file}: {len(raw)} bytes')
    forbidden={'image','feimage','foreignobject','script','text','textpath','tspan','a','animation','set','animate','animatetransform','animatemotion','animatemorph','animatecolor','font','font-face','audio','video','iframe','canvas','object','embed'}
    disallowed=set()
    for elem in root.iter():
        tag=elem.tag.split('}')[-1].lower()
        if tag in forbidden:disallowed.add(tag)
        for attr,value in elem.attrib.items():
            key=attr.split('}')[-1].lower()
            if key.startswith('on') or (key in ['href','src'] and not value.startswith('#')):
                disallowed.add(key)
    if re.search(rb'<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|data:|@import|@font-face|@keyframes|animation\s*:|transition\s*:|url\(\s*["\']?(?!#)[^\s"\']',raw,re.I):
        disallowed.add('resource, animation or style')
    test('static',not disallowed,file+' '+', '.join(sorted(disallowed)))
    ids=[e.get('id') for e in root.iter() if e.get('id')]
    refs=re.findall(r'(?:href\s*=\s*|url\()\s*["\']?#([a-zA-Z0-9_.-]+)',raw.decode())
    test('refs',len(ids)==len(set(ids)) and set(refs)<=set(ids),file+' duplicate or missing reference')
    return not disallowed

RENDER="""async src => {
 const im=new Image(); im.src=src;
 await im.decode();
 const w=640,h=Math.round(im.naturalHeight/im.naturalWidth*640);
 const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext("2d");ctx.drawImage(im,0,0,w,h);
 const v=ctx.getImageData(0,0,w,h).data;
 let left=w,top=h,right=-1,bottom=-1,n=0;
 for(let k=3;k<v.length;k+=4) if(v[k]>10){
    let i=(k-3)/4,x=i%w,y=(i/w)|0;
    left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);n++;
 }
 return {coverage:n/(w*h),margins:[left,top,w-1-right,h-1-bottom]};
}"""
AUDIT=r"""async ({expected})=>{
 const one=(sel,at=document)=>at.querySelector(sel);
 const all=(sel,at=document)=>[...at.querySelectorAll(sel)];
 const displayed=e=>e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) && e.getBoundingClientRect().width>0 && e.getBoundingClientRect().height>0;
 const bg=e=>{
    for(let el=e;el;el=el.parentElement){
       const c=getComputedStyle(el).backgroundColor;
       if(c.startsWith('rgb('))return '#'+c.match(/\d+/g).map(k=>parseInt(k).toString(16).padStart(2,'0')).join('').toUpperCase();
    }
    return '#FFFFFF';
 };
 const colorSet=['#F9F8FE','#FFFFFF','#14111D'].sort().join(',');
 const imgFile=e=>decodeURIComponent(new URL(e.currentSrc||e.src).pathname.split('/').pop());
 const imgs=all('img'); for(const im of imgs) im.loading='eager';
 await Promise.all(imgs.map(im=>im.decode().catch(()=>false)));
 await document.fonts.ready;
 const shown=imgs.filter(displayed);
 const poses=all('.pose').filter(displayed);
 const rect=e=>e.getBoundingClientRect();
 let faults=[];
 const allInView=shown.filter(e=>rect(e).left<-.6||rect(e).right>innerWidth+.6);
 if(allInView.length) faults.push('image outside viewport '+allInView.map(imgFile));
 const broken=imgs.filter(im=>!im.complete||!im.naturalWidth);
 if(broken.length) faults.push('unloaded images '+broken.map(imgFile));
 if(document.documentElement.scrollWidth>innerWidth+.6) faults.push('horizontal overflow');
 if(poses.length!==9)faults.push(poses.length+' pose groups');
 let grouped=[];
 for(const pose of poses){
    const art=all('img',pose).filter(displayed);
    if(art.length!==3||new Set(art.map(imgFile)).size!==1||art.map(bg).sort().join(',')!==colorSet)
       faults.push('pose backgrounds '+art.map(im=>imgFile(im)+' '+bg(im)).join(', '));
    else grouped.push(imgFile(art[0]));
 }
 if(grouped.sort().join(',')!==expected.slice(0,9).sort().join(','))faults.push('pose groups do not match artwork');
 for(const name of expected){
    const matches=shown.filter(e=>imgFile(e)===name);
    const backgrounds=[...new Set(matches.map(bg))].sort().join(',');
    if(backgrounds!==colorSet)faults.push(name+' backgrounds '+backgrounds);
 }
 const icons=shown.filter(e=>imgFile(e)==='icon.svg');
 for(const dim of [24,32,48]){
    const b=[...new Set(icons.filter(e=>Math.abs(rect(e).width-dim)<.5&&Math.abs(rect(e).height-dim)<.5).map(bg))].sort().join(',');
    if(b!==colorSet)faults.push(dim+'px icon backgrounds '+b);
 }
 const buttons=all('.lesson button').filter(displayed);
 const needed=['Read it to me','Show me again','Hint','Break','Get my adult'];
 const words=buttons.map(e=>e.innerText.replace(/\s+/g,' ').trim());
 if(needed.some(s=>!words.includes(s))||buttons.length!==5)faults.push('help labels '+words.join(', '));
 for(const el of buttons) {
    if(Math.min(rect(el).width,rect(el).height)<63.99) faults.push('small target '+el.innerText);
    if(el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1)faults.push('truncated button '+el.innerText);
 }
 if(all('script, iframe, object, embed, video, audio').length)faults.push('active content');
 if(document.getAnimations().length)faults.push('motion');
 return {faults,groups:grouped.length,imgs:shown.length,buttons:buttons.length,minBtn:Math.min(...buttons.map(e=>Math.min(rect(e).height,rect(e).width)))};
}"""
def luminance(token):
    values=[int(token[i:i+2],16)/255 for i in (0,2,4)]
    return sum(w*(a/12.92 if a<=.04045 else ((a+.055)/1.055)**2.4) for a,w in zip(values,(.2126,.7152,.0722)))
safe=[file for file in ART if semantic(file)]
for color in ("F9F8FE","FFFFFF","14111D"):
    a,b=sorted((luminance("736689"),luminance(color)))
    ratio=(b+.05)/(a+.05)
    test('contrast',ratio>=3 and all('stroke="#736689"' in (DIR/name).read_text() for name in ART),color)
    print(color,round(ratio,3))
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=CHROME,args=['--disable-gpu'])
    print('Chromium',browser.version)
    ctx=browser.new_context(offline=True,service_workers='block')
    blocked=[]
    def local(route):
        parsed=urlparse(route.request.url)
        if parsed.scheme=='file' and Path(unquote(parsed.path)).resolve().is_relative_to(DIR):
            route.continue_()
        else:
            blocked.append(parsed.scheme)
            route.abort()
    ctx.route('**/*',local)
    page=ctx.new_page()
    for file in safe:
        uri='data:image/svg+xml;base64,'+base64.b64encode((DIR/file).read_bytes()).decode()
        try:
            info=page.evaluate(RENDER,uri)
            test('visible',.03<info['coverage']<.99,file+' coverage '+str(round(info['coverage'],3)))
            test('clearEdges',min(info['margins'])>0,file+' edge margins in px '+str(info['margins']))
        except Exception:
            test('visible',False,file+' cannot decode')
    for width,height in SIZES:
        page.set_viewport_size(dict(width=width,height=height))
        page.goto((DIR/PAGES[0]).as_uri())
        result=page.evaluate(AUDIT,dict(expected=ART))
        test('responsive',not result['faults'],str(width)+' '+str(result['faults']))
        print(width, {k:v for k,v in result.items() if k!='faults'})
        if not result['faults']:
            page.keyboard.press('Tab')
            ring=page.evaluate("""() => {
              const el=document.activeElement, s=getComputedStyle(el);
              return el.matches(':focus-visible') && parseFloat(s.outlineWidth)>=3 && s.outlineColor==='rgb(22, 73, 173)'
            }""")
            test('focus',ring,f'{width} focus ring')
            buttons=page.locator('.lesson button')
            wanted=['reading','pointing','hint','break','adult']
            buttons.first.focus()
            for i,pose in enumerate(wanted):
                trigger=buttons.nth(i)
                ok=trigger.evaluate('e=>document.activeElement===e')
                page.keyboard.press('Enter')
                group=page.locator('[popover]:popover-open')
                ok=ok and group.count()==1 and group.locator('img').get_attribute('src')==pose+'.svg'
                ok=ok and page.evaluate("document.activeElement.matches('[popover] button')")
                if i%2:
                    page.keyboard.press('Escape')
                else:
                    page.keyboard.press('Enter')
                ok=ok and group.count()==0 and trigger.evaluate('e=>e===document.activeElement')
                test('keyboard',ok,f'{width} {pose} key order, pose or return')
                page.keyboard.press('Tab')
            mirror=page.evaluate("""() => {
              const imgs=Array.from(document.querySelectorAll('.mirror .bg img'));
              return imgs.length===3 && imgs.every(e=>getComputedStyle(e).transform==='matrix(-1, 0, 0, 1, 0, 0)') &&
              getComputedStyle(document.querySelector('.mirror h3')).transform==='none';
            }""")
            test('mirroring',mirror,f'{width} mirror only art')
            page.emulate_media(forced_colors='active',reduced_motion='reduce')
            high=page.evaluate("""() => {
              const items=Array.from(document.querySelectorAll('.card,.lesson button'));
              return matchMedia('(forced-colors: active)').matches && items.length===19 &&
               items.every(e=>{const s=getComputedStyle(e);return parseFloat(s.borderWidth)>=1 && s.borderColor!==s.backgroundColor;}) &&
               document.getAnimations().length===0 && document.documentElement.scrollWidth<=innerWidth;
            }""")
            test('forcedColors',high,f'{width} borders, motion or overflow')
            page.emulate_media(forced_colors='none',reduced_motion='no-preference')
    browser.close()
test('offline',not blocked,'blocked request schemes '+str(set(blocked)))
print('Passed',sum(count.values()),dict(count),'Failed',len(errors))
sys.exit(bool(errors))
