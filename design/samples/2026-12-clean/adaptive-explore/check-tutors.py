"""Offline roster, official artwork and grade × skill × access checks. Run in this folder."""
import os, hashlib, json, base64
from pathlib import Path
from playwright.sync_api import sync_playwright

sample = Path(__file__).resolve().with_name("Aivo-Adaptive-Explore.html")
report = dict(html_sha256=hashlib.sha256(sample.read_bytes()).hexdigest())
problems = []
with sync_playwright() as pl:
    browser = pl.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"))
    pg = browser.new_page(offline=True, service_workers="block",viewport=dict(width=834,height=1112))
    pg.on("request",lambda req: None if req.url==sample.as_uri() or req.url.startswith("data:") else problems.append("unexpected URL"))
    pg.on("pageerror",lambda error: problems.append(str(error)))
    pg.goto(sample.as_uri())
    ev=pg.evaluate
    ev("document.fonts.ready")
    assert ev("typeof tutors==='object' && new Set(Object.values(tutors).map(t=>t[0])).size===14"), "Missing 14-tutor roster"
    assert ev("active==='sel0' && view.phase==='explore' && $('#logo').naturalWidth===640 && $('#logo').naturalHeight===258")
    image=base64.b64decode(ev("$('#logo').src.split(',')[1]"),validate=True)
    report['logo_blob']=hashlib.sha1(b'blob '+str(len(image)).encode()+b'\0'+image).hexdigest()
    assert report['logo_blob']=='1c1c13199ebf8c9240888e23f54384d86eda5a62'
    # Assert against fixed subject names, including the two routes shared by a single internal key.
    report["subject_labels"]=ev(r"""()=>{
      const names = ['SEL','Speech','Math','Reading','Writing','Science','History','Geography','Coding','STEM','Music','Creative arts','PE','Languages','Life skills','Executive function'];
      const list = (sel) => [...$(sel).options].map(o=>o.text);
      for(const sel of ['#subject','#area']){
        const actual=list(sel);
        if(actual.length!==16 || names.some((n,i)=>n!==actual[i] || $(sel).options[i].value!==keys[i]))throw Error(sel+' expected subjects only: '+actual.join(', '));
      }
      if(document.title!=='Explore subjects · Aivo Learning')throw Error('Title must identify the subject explorer');
      const examples=list('#example');
      for(const n of ['SEL','Speech'])if(examples.filter(t=>t.startsWith(n+' · ')).length!==3)throw Error(n+' previews');
      return names.length;
    }""")
    report.update(ev("""()=>{
      const test=(b,what)=>{if(!b)throw Error(what)};
      const routes=new Set(keys.map(k=>tutors[k][2]));
      test(keys.length===16&&routes.size===16&&keys[0]==='sel'&&keys[1]==='speech','routes');
      const ids=keys.flatMap(k=>{
        test(catalog[k].length===5&&catalog[k][0]===tutors[k][1],k);
        return [0,1,2,3].map(n=>k+n);
      });
      test(new Set(ids).size===64,'skills');
      const counts={};
      const guideNames=new Set(Object.values(tutors).map(t=>t[0]));
      const hasName=text=>text.replaceAll('Compass directions','').split(/[^A-Za-z]+/).some(word=>guideNames.has(word));
      test(!hasName($('#settings').textContent),'review settings contain a persona name');
      const audit=el=>{
        const text=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        while(text.nextNode()){
          const node=text.currentNode;
          if(!node.parentElement.closest('style,script')&&hasName(node.textContent))throw Error('persona text: '+node.textContent.slice(0,70));
        }
        for(const node of el.querySelectorAll('[aria-label],[title],[alt],[placeholder],[aria-description]')){
          for(const attr of ['aria-label','title','alt','placeholder','aria-description']){
            if(hasName(node.getAttribute(attr)||''))throw Error('persona in '+attr);
          }
        }
      };
      for(const mode of Object.keys(modes)) {
        counts[mode]=0;
        for(const grade of grades)for(const id of ids){
          cfg={grade,mode};drafts.clear();
          const k=tasks[id].key;
          test(render(id)&&active===id&&p.grade===grade&&p.kind===mode&&
             $('#challenge').value===id&&$('#subject').value===k&&
             view.el.dataset.route===tutors[k][2]&&audioFiles[view.prompt],id+' route');
          const subject=tutors[k][1];
          test($('#subject').getAttribute('aria-label')==='Subject · '+subject &&
               $('.world').getAttribute('aria-label')===subject+' exploration' &&
               view.el.getAttribute('aria-label')===subject,id+' accessible subject labels');
          audit(view.el);
          const cause=mode==='pre_symbolic';
          test(view.phase===(cause?'hold':'explore')&&!$('.use-answer'),id+' phase');
          if(cause)test(root.querySelectorAll('.world button').length===1&&
            $('.cause-word').textContent===causeWords[k]&&!$('.hint,.answer-buttons,.question'),id+' hold');
          else{
            test($('.coach h2').textContent===subject&&
              $('.question h1').textContent===view.prompt&&$('.coach p').textContent,id+' prompt');
            if(p.brief)test(view.prompt===short[k][tasks[id].level],id+' short');
            if(p.point||p.unknown)test(root.querySelectorAll('.speakbar button').length===4,id+' communication');
            if(p.unknown)test(p.calm&&p.target>=72,id+' unknown');
            if(p.teen&&!p.calm)test($('.coach img').dataset.pose==='teen',id+' teen');
          }
          counts[mode]++;
        }
        test(counts[mode]===896,mode);
      }
      const tiles=new Set();
      for(const k of keys){
        cfg={grade:'11',mode:'pre_symbolic'};drafts.clear();render(k+'2');
        const old=$('.cause-art').innerHTML;
        tiles.add(old);$('.cause-tap').click();
        test(old!==$('.cause-art').innerHTML && view.state.causeCount===1 && !drafts.has(k+'2'),k+' response');
        silence();
      }
      test(tiles.size===16,'unique tiles');
      return {tutors:14,subjects:16,practice_activities:ids.length,grade_mode_renders:counts,distinct_cause_tiles:tiles.size};
    }"""))
    report['interacted']=ev("""()=>{
      let n=0;
      cfg={grade:'10',mode:'standard',calm:true};
      for(const task of Object.values(tasks).filter(t=>t.source==null)){
        const id=task.id;
        drafts.clear();render(id);
        const world=$('.world');
        const snap=()=>world.innerHTML+$('.observation').innerHTML;
        const before=snap();
        const range=world.querySelector('input[type=range]');
        const targets=world.querySelectorAll('button:not(.music-play,.ech-play)');
        if(range){
          range.value=range.value===range.max?range.min:range.max;
          range.dispatchEvent(new Event('input',{bubbles:true}));
        }else for(const b of targets){
          if(b.disabled)continue;
          b.click();
          if(snap()!==before)break;
        }
        if(snap()===before)throw Error(id+' showed no change');
        if(!$('.floor').innerText.includes('Break'))throw Error(id+' no break');
        n++;
      }
      return n;
    }""")
    assert report['interacted']==64
    report['audio_clips_decoded']=ev("""async()=>{
      const ac=new OfflineAudioContext(1,8000,8000);
      let count=0;
      for(const [name,entry] of Object.entries(audioFiles)){
        const bytes=Uint8Array.from(atob(entry.split(',')[1]),c=>c.charCodeAt(0));
        const clip=await ac.decodeAudioData(bytes.buffer);
        if(clip.duration<0.1 || !clip.getChannelData(0).some(s=>Math.abs(s)>.001))throw Error('invalid clip');
        count++;
      }
      return count;
    }""")
    pg.reload()
    pg.locator('.hrm-option').nth(2).click()
    assert ev("view.state.pick===2 && !$('.use-answer')")
    pg.locator('.hrm-option').nth(3).click()
    assert ev("view.state.skipped && view.state.pick===null && !$('.hrm-option[aria-pressed=true]')")
    pg.locator('.hrm-option').first.click()
    pg.locator('#subject').select_option('speech')
    assert ev("active==='speech0'&&!drafts.has('sel0')")
    report['checkin_skip_and_clear']=True
    report['speech_samples']=ev("""()=>{
      const clips=new Set();
      for(let i=0;i<4;i++){
        render('speech'+i);
        const frames=[...root.querySelectorAll('.ech-frame')];
        if(!frames.length)frames.push(null);
        for(const frame of frames){
          frame?.click();
          for(const b of root.querySelectorAll('.ech-pick')){
            b.click();
            const text=$('.ech-message').textContent;
            if(!audioFiles[text]||voice)throw Error('Unexpected sound or missing clip');
            $('.ech-play').click();if(!voice)throw Error('replay');silence();
            clips.add(text);
            if(i===1){$('.ech-beat').click();if(!$('.ech-current'))throw Error('beat')}
          }
        }
      }
      return clips.size;
    }""")
    assert report['speech_samples']==15
    pg.set_viewport_size(dict(width=390,height=844))
    pg.wait_for_function("$('#subject').options[15].text==='Planning'")
    assert ev("""()=>keys.every((k,i)=>$('#subject').options[i].text===
      (k==='executive'?'Planning':k==='creative'?'Art':tutors[k][1])&&$('#area').options[i].text===tutors[k][1])""")
    report['p0_initial_phone_controls']=ev("""()=>{
      let n=0;
      for(const key of ['sel','speech'])for(let i=0;i<4;i++){
        cfg={grade:'3',mode:'standard'};drafts.clear();render(key+i);scrollTo(0,0);
        for(const item of root.querySelectorAll('.floor button')){
          const r=item.getBoundingClientRect();
          if(r.top<0||r.bottom>innerHeight||Math.min(r.width,r.height)<64)
            throw Error(key+i+' phone '+r.bottom);
          n++;
        }
      }
      return n
    }""")
    assert report['p0_initial_phone_controls']==24
    report['switch_reach']=ev("""()=>{
      let count=0;
      for(const key of keys)for(let i=0;i<4;i++){
        cfg={grade:'10',mode:'non_verbal',scan:true,speed:5000};
        render(key+i);
        const targets=new Set(root.querySelectorAll('.world button:enabled, .adjust button'));
        if(!targets.size)throw Error(key+i+' targets');
        const total=root.querySelectorAll('button').length;
        for(let n=0;n<total;n++){targets.delete(mark);advance()}
        if(targets.size)throw Error(key+i+' switch');
        stopScan();count++;
      }
      return count
    }""")
    assert report['switch_reach']==64
    report['older_practice_hints']=ev("""()=>{
      cfg={grade:'11',mode:'standard'};drafts.clear();
      const distinct=new Set();
      for(const id of keys.flatMap(k=>[0,1,2,3].map(n=>k+n))){
        render(id);
        const {key,level}=view.task;
        const hint=olderHints[key][level];
        if($('.coach p').textContent===hint)throw Error('unsolicited hint');
        $('.hint').click();
        if($('.coach p').textContent!==hint)throw Error(id+' hint');
        distinct.add(hint);
      }
      return distinct.size;
    }""")
    assert report['older_practice_hints']==64
    assert not problems, problems[:3]
    assert not any(x in sample.read_text() for x in ('getUserMedia','MediaRecorder','speechRecognition','localStorage','sessionStorage'))
    browser.close()
report.update(status='passed',off_page_requests=0,page_errors=0)
print(json.dumps(report,sort_keys=True))
