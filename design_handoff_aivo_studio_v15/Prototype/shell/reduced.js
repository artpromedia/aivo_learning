/* A view adapter only. The Studio owns every answer, hint and assessment rule. */
const reducedPages = new WeakMap();
function reducedFocus(node) {
  if (!node || node.closest('[inert]') || !node.getClientRects().length || pop.open) return;
  if (typeof scanTarget !== 'undefined') scanTarget = null;
  node.focus({preventScroll:true});
  node.scrollIntoView({block:'nearest',inline:'nearest'});
}
function reducedAfterAction(action) {
  const wrap = document.querySelector('#activity .rc-view');
  if (!wrap || pop.open || !s.high || !run() || run().passed) return;
  const first = wrap.querySelector('[data-rc-choice]');
  if (action==='p-mode' && wrap.querySelector('textarea')) {
    reducedFocus(wrap.querySelector('[data-act=p-voice]') || wrap.querySelector('textarea'));
  } else if (['p-source','p-target','p-mode','p-drag','p-reset'].includes(action) || document.activeElement===document.body) {
    const direct = wrap.querySelector('[data-rc-choice][aria-pressed="true"]');
    reducedFocus(direct || first || wrap.querySelector('button'));
  }
}
function installReduced() {
  const root=document.querySelector('#activity .ac-wrap');
  if (!root || root.classList.contains('rc-view') || !s.high || s.page!=='lesson' || run().passed) return;
  root.classList.add('rc-view');
  const ctx=run(), a=ctx.a, b=beat(), p=b.primitive, c=b.config;
  const get=q=>root.querySelector(q), all=q=>[...root.querySelectorAll(q)];
  const inner=get('.ac-inner'), detail=get('.ac-detail');
  if(!inner||!detail)return;
  const stateKey=[ctx.i,p,a.mode||'pieces'].join('.');
  let pages=reducedPages.get(ctx);
  if (!pages || pages.key!==stateKey){
    pages={key:stateKey,choices:0,sources:0,targets:0,ways:false};
    reducedPages.set(ctx,pages);
  }
  if(pages.hint!==ctx.hint){
    if(ctx.hint>=3)pages.ways=false;
    pages.hint=ctx.hint;
  }
  const node=(tag,cls,txt='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=txt;return n};
  function local(label,ico,onClick){
    const n=node('button','rc-control outline');
    n.type='button';
    n.innerHTML=icon(ico,22)+'<span>'+actEsc(label)+'</span>';
    n.addEventListener('click',e=>{e.preventDefault();stopSpeech();onClick()});
    return n;
  }
  function paint(announce) {
    render();
    const current=document.querySelector('#activity .rc-view');
    if(!current)return;
    const selected=current.querySelector('[data-rc-choice]')||current.querySelector('.rc-way')||current.querySelector('textarea');
    reducedFocus(selected);
    const status=document.getElementById('live');if(status)status.textContent=announce;
  }
  function row(txt,cls='rc-answer'){
    const l=node('div',cls);l.textContent=txt;detail.before(l);return l;
  }
  function paginate(buttons,slot,desc,passive){
    if(!buttons.length)return;
    const nPages=Math.ceil(buttons.length/2), parent=buttons[0].parentElement;
    // A partial model already identifies a cue. Bring that exact visible cue into view.
    const cue=buttons.findIndex(x=>x.classList.contains('ac-cue'));
    const cueId=[ctx.hint,slot,a.pick??'-'].join('.');
    if(ctx.hint===3 && cue!==-1 && pages.lastCue!==cueId){
      pages[slot]=Math.floor(cue/2);pages.lastCue=cueId;
    }
    const pos=pages[slot]=Math.min(pages[slot]||0,nPages-1);
    const visible=buttons.slice(pos*2,pos*2+2);
    parent.classList.add('rc-pairs');
    parent.style.setProperty('--rc-count',String(visible.length));
    buttons.forEach((btn,i)=>{
      if(visible.includes(btn)){
        btn.dataset.rcChoice='true';
        if(btn.getAttribute('aria-pressed')==='true'&&!btn.matches('.ac-tick,.ac-sentence')){
          const check=node('span','rc-chosen');check.innerHTML=icon('check',19);
          check.setAttribute('aria-hidden','true');btn.append(check);
        }
      } else if(passive) btn.replaceWith(passive(btn,i));
      else btn.remove();
    });
    if(nPages<=1)return;
    const nav=node('div','rc-browse');
    nav.setAttribute('role','group');nav.setAttribute('aria-label','Browse '+desc);
    if(pos)nav.append(local('Back','replay',()=>{pages[slot]=pos-1;paint('Previous '+desc+'.')}));
    if(pos+1<nPages){
      const more=local('More','pieces',()=>{pages[slot]=pos+1;paint('More '+desc+'.')});
      more.querySelector('svg')?.replaceWith(fragmentGlyph('pieces'));nav.append(more)
    }
    detail.before(nav);
  }
  function fragmentGlyph(name){
    const temp=document.createElement('template');temp.innerHTML=actGlyph(name);return temp.content.firstElementChild
  }
  // Keep the response-method selector separate from the pieces in TeachBack.
  const ways=get('.ac-modes');
  if(ways){
    const mode=a.mode||'pieces';
    const toggle=local(pages.ways?'Back to my work':'Other ways to answer',pages.ways?'replay':'settings',()=>{
      pages.ways=!pages.ways;paint(pages.ways?'Choose how to answer.':'Back to your work.')
    });
    toggle.classList.add('rc-way');toggle.setAttribute('aria-expanded',String(!!pages.ways));
    if(pages.ways) {
      [...inner.children].forEach(x=>{if(x!==ways && !x.matches('.ac-prompt,.ac-friend,.ac-model'))x.remove()});
      ways.querySelector('[data-val="'+mode+'"]')?.remove();
      ways.before(node('p','rc-instruction','Choose how to answer.'));
      ways.classList.add('rc-pairs');ways.style.setProperty('--rc-count','2');
      ways.querySelectorAll('[data-act=p-mode]').forEach(x=>x.dataset.rcChoice='true');
      ways.after(toggle);return
    }
    ways.remove();inner.append(toggle);
    if(mode!=='pieces')return;
  }
  // The current piece stays draggable while the learner browses destinations.
  const src=all('[data-act=p-source]'), dst=all('[data-act=p-target]');
  if(src.length && dst.length){
    const taking=a.pick!=null, grouped=!!c.groups, groupNames=c.groups;
    const srcRow=src[0].parentElement,dstRow=dst[0].parentElement;
    const pickLabel=p==='Sorter'?'a sentence':p==='Sequencer'?'an action':'a piece';
    if(!taking){
      dstRow.remove();
      paginate(src,'sources',p==='Sorter'?'sentences':p==='Sequencer'?'actions':'pieces');
      get('.ac-note').textContent='Choose '+pickLabel+'.';
    } else {
      const picked=src[a.pick];
      src.forEach(x=>{if(x!==picked)x.remove()});
      srcRow.classList.add('rc-picked');
      picked.dataset.rcSelected='true';
      picked.setAttribute('aria-label',(c.pieces[a.pick]||'Piece')+'. Choose again to change it.');
      picked.append(node('small','rc-repick','Change'));
      paginate(dst,'targets',p==='Sharer'?'people':grouped?'groups':'spaces');
      get('.ac-note').textContent=p==='Sharer'?'Choose a person.':grouped?'Choose a group.':'Choose a numbered space.';
    }
    // A compact read-only representation keeps the work on screen between pages.
    const assigned=a.assigned||[], slots=a.slots||[];
    if(grouped && assigned.some(v=>v!=null)){
      const result=row('','rc-answer rc-summary');
      assigned.forEach((g,j)=>{
        if(g!=null){
          const item=node('span','rc-move');
          item.append(node('b','',c.pieces[j]),document.createTextNode(' · '+groupNames[g]));
          result.append(item)
        }
      });
    } else if (!grouped && slots.some(v=>v!=null)) {
      const result=row('','rc-answer rc-summary');
      const order=node('ol','rc-ordered');
      for(let i=0;i<(c.slots||c.pieces.length);i++){
        const item=node('li','');
        if(slots[i]==null){item.textContent='Empty';item.classList.add('rc-empty')}
        else {
          if(c.pics?.[slots[i]])item.append(fragmentGlyph(c.pics[slots[i]]));
          item.append(document.createTextNode(c.pieces[slots[i]]))
        }
        order.append(item);
      }
      result.append(order);
      if(!taking && !get('.ac-reset')){
        const reset=local('Reset','replay',()=>{pages.sources=0;pages.targets=0;refreshActivity('p-reset','',null)});
        detail.append(reset)
      }
    }
    if(!taking && (grouped?assigned:slots).some(v=>v!=null)){
      get('.ac-note').textContent='Choose '+pickLabel+' to move it.';
    }
    if(!taking && !grouped && slots.some(v=>v!=null)){
      // Choosing an already-used piece also permits removing it without a full reset.
      src.filter(x=>x.isConnected).forEach(x=>{
        if(slots.includes(+x.dataset.val))x.setAttribute('aria-label',c.pieces[+x.dataset.val]+'. Choose to move or remove.')
      });
    } else if(taking && !grouped && slots.includes(a.pick)) {
      const at=slots.indexOf(a.pick);
      detail.append(local('Remove','replay',()=>{
        const picked=src[a.pick];refreshActivity('p-source',String(a.pick),picked);
        refreshActivity('p-target',String(at),null)
      }))
    }
  } else if(p==='Highlighter'){
    // Keep every sentence in reading order, including highlighted words for speech.
    paginate(all('[data-act=p-mark]'),'choices','sentences',(btn,i)=>{
      const text=node('div','rc-reading');
      if(a.marks?.includes(i)){
        text.classList.add('rc-marked');
        const check=node('span','sr','Marked. ');text.append(check);
        text.insertAdjacentHTML('beforeend',icon('check',22));
      }
      text.append(btn.lastElementChild);return text
    });
  } else if(p==='LinePlacer'){
    // Preserve the full scale and endpoints. Only the current pair has active rings.
    paginate(all('[data-act=p-value]'),'choices','marks',(btn,i)=>{
      const mark=node('span','ac-tick rc-passive');
      mark.style.cssText=btn.style.cssText;
      const end=i===0||i===c.labels.length-1;
      const label=node('span','rc-pin',a.value===i?c.token:end||c.showLabels?c.labels[i]:'');
      if(a.value===i)label.classList.add('rc-marked');
      mark.append(label);return mark
    });
    get('.ac-note').textContent=a.value!=null?'You chose '+c.labels[a.value]+'.':'Choose a circle on the line.';
  } else {
    paginate(all('[data-act=p-value]'),'choices',p==='Splitter'?'pictures':'choices');
    if(p==='SceneChoice' && a.value!=null){
      const choice=row('','rc-answer rc-decision');
      choice.append(fragmentGlyph(c.pics[a.value]),node('span','',c.choices[a.value]));
      choice.setAttribute('aria-label','Your choice')
    }
  }
  // A gesture tool is an optional input aid, never a third answer.
  if(ctx.hint===4 && JSON.stringify(a)===JSON.stringify(modelAnswer(b))){
    const note=get('.ac-note');if(note)note.textContent='This is one example. You can change it.'
  }
}
