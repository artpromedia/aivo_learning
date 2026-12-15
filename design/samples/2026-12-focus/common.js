(() => {
  'use strict';
  const modules = {learner:window.FocusLearner,family:window.FocusFamily,more:window.FocusMore};
  const states = Object.entries(modules).flatMap(([area,m]) => (m?.states||[]).map(s=>({...s,area,key:area+'/'+s.id})));
  const byKey = new Map(states.map(s=>[s.key,s]));
  const logo = document.querySelector('#mark').innerHTML.trim();
  function icon(name,size=24){
    const glyph=window.focusIcons[name];
    if(!glyph) console.error('Unknown icon '+name);
    return '<svg aria-hidden="true" focusable="false" width="'+Number(size)+'" height="'+Number(size)+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(glyph||'')+'</svg>';
  }
  const choices={os:['web','ios','android','pad'],grade:['early','primary','middle','teen'],mode:['standard','symbol','pre','low','switch'],width:['fit','390','834','1112','1440']};
  const read=(raw=location.hash)=>{
    const [key,search]=raw.replace(/^#/,'').split('?'),p=new URLSearchParams(search);
    const state=byKey.get(key);
    const ar=p.get('lang')==='ar';
    const opt=(n,def)=>choices[n].includes(p.get(n))?p.get(n):def;
    const os=opt('os',state?.os||'web');
    return {compare:p.has('compare'),state,key:state?.key||'',area:state?.area,id:state?.id,ar,t:(en,arabic)=>ar?arabic:en,logo,icon,os,
      mode:opt('mode','standard'),grade:opt('grade','primary'),width:opt('width','fit')};
  };
  function href(c,patch={}) {
    const a={...c,...patch}, to=byKey.get(a.key);
    const params=new URLSearchParams();
    if(a.ar)params.set('lang','ar');
    if(to&&a.compare)params.set('compare','1');
    if(a.grade!=='primary')params.set('grade',a.grade);
    if(a.mode!=='standard')params.set('mode',a.mode);
    if(a.width!=='fit')params.set('width',a.width);
    let os=a.os;
    if(to&&to.key!==c.key&&!patch.os&&(to.os&&to.os!=='web'||to.area!==c.area))os=to.os||'web';
    if(to?.key.startsWith('more/store')&&c.area==='more'&&['ios','android'].includes(c.os)&&!patch.os)os=c.os;
    if(!patch.os&&c.area===to?.area){
      if(c.area==='learner'&&['ios','android','pad'].includes(c.os)&&['degraded','recovery','recover-failed','emergency','emergency-off','emergency-failed'].includes(to.id))os=c.os;
      if(c.area==='family'&&['ios','android'].includes(c.os)&&['ready','guard'].includes(to.id))os=c.os;
    }
    if(os!==(to?.os||'web'))params.set('os',os);
    return '#'+(to?.key||'review')+(params.size?'?'+params.toString():'');
  }
  function lang(c){document.documentElement.dir=c.ar?'rtl':'ltr';document.documentElement.lang=c.ar?'ar':'en'}
  window.FocusKit={states,byKey,logo,icon,modules,read,href,lang,choices};
})();
