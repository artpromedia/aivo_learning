'use strict';
// Each graphic and its table consume the same rows. Null cells have no geometry.
let sequence = 0;
const anonymous = t('Suppressed','محجوب');
const noHistory = t('No earlier period','لا توجد فترة سابقة');
const countLabel = t('Count','العدد');
const dateLabel = t('Date','التاريخ');
const tableLabel = t('Table','جدول');
function dataTable(head,rows,caption='') {
  const cells=(r,header)=>r.map((v,i)=>{
    const tag=header||!i?'th':'td';
    return `<${tag} ${header?'scope="col"':!i?'scope="row"':''}>${v}</${tag}>`;
  }).join('');
  return `<table class="data"><caption class="sr">${caption}</caption>
    <thead><tr>${cells(head,true)}</tr></thead>
    <tbody>${rows.map(r=>'<tr>'+cells(r,false)+'</tr>').join('')}</tbody></table>`;
}
function chart({title,src,head,rows,graphic,id='',cls='',note='',time}) {
  const key='chart-'+(++sequence);
  return `<section class="card chart ${cls}" ${id?'id="'+id+'"':''} aria-labelledby="${key}">
    <div class="between chart-head"><h2 id="${key}">${title}</h2>
    <button class="toggle" aria-controls="table-${key}" aria-expanded="false">${icon('table')}${tableLabel}</button></div>
    ${note?'<p class="sub">'+note+'</p>':''}
    <div class="graphic">${graphic}</div>
    <div class="data-wrap" hidden id="table-${key}">${dataTable(head,rows,title)}</div>
    ${source(src,time)}
  </section>`;
}
function dates(n,step=1) {
  return Array.from({length:n},(_,i)=>{
    const d=new Date(Date.UTC(2026,11,10-(n-1-i)*step));
    return t((d.getUTCMonth()===11?'Dec ':'Nov ')+d.getUTCDate(),d.getUTCDate()+(d.getUTCMonth()===11?' ديسمبر':' نوفمبر'));
  });
}
// Horizontal control points stay between adjacent samples. No overshoot beyond the data.
function trace(values,max,min=0) {
  const points=values.map((v,i)=>[100*i/(values.length-1),100-(v-min)*100/(max-min||1)]);
  const path=points.map(([x,y],i)=>{
    if (!i) return `M0,${y}`;
    const [prev,py]=points[i-1], d=(x-prev)*0.32;
    return `C${prev+d},${py} ${x-d},${y} ${x},${y}`;
  }).join(' ');
  return {points,path};
}
function lineSVG(a,b,max,min=0) {
  const {path}=trace(a,max,min);
  return `<svg aria-hidden="true" class="lines" viewBox="0 0 100 100" preserveAspectRatio="none">
    <path class="area" d="${path} L100 100H0Z"/>
    <path class="line" d="${path}"/>
    ${b?`<path class="line second" d="${trace(b,max,min).path}"/>`:''}</svg>`;
}
function trend({title,src,labels,values,unit='%',max=100,id='main-chart',note='',time}) {
  const [a,b]=values, n=a.length, days=dates(n);
  const rows=days.map((d,i)=>[d,...values.map(v=>bdi(num(v[i])+unit))]);
  const keys=days.map((d,i)=>`<span hidden data-reading="${i}"><b>${d}</b>${labels.map((l,k)=>
    `<span class="legend l${k}">${l} <strong>${rows[i][k+1]}</strong></span>`).join('')}</span>`).join('');
  const ticks=[0,1,2,3,4].map(i=>`<span class="tick" style="top:${25*i}%"><bdi>${num(max*(4-i)/4)}${unit}</bdi></span>`).join('');
  const axis=days.map((d,i)=>`<span class="${i===0||i===n-1||i===Math.floor(n/2)?'major':''}">${d}</span>`).join('');
  const marks=values.map((v,i)=>`<i class="mark m${i}" data-series="${v.join(',')}"></i>`).join('');
  const graphic=`<div class="readout" aria-live="off">${keys}</div>
    <div class="plot" dir="ltr">
      <div class="grid-lines">${ticks}</div>
      <div class="inspect" tabindex="0" role="slider" aria-label="${title}" aria-valuemin="1" aria-valuemax="${n}" data-max="${max}">
        ${lineSVG(a,b,max)}<i class="guide"></i>${marks}
      </div>
      <div class="axis">${axis}</div>
    </div>`;
  return chart({title,src,id,note,time,cls:'trend',rows,head:[dateLabel,...labels],graphic});
}
function ranked(title,src,rows,metric,unit='',id='',note='') {
  const max=unit==='%'?100:Math.max(...rows.map(r=>r[1]||0));
  const shown=rows.map(([label,value])=>[label,value==null?anonymous:bdi(unit==='$'?'$'+num(value):num(value)+unit)]);
  return chart({title,src,id,cls:'ranked',head:[t('Group','المجموعة'),metric],rows:shown,note,
    graphic:`<div class="ranks">${shown.map(([label,display],i)=>rows[i][1]==null?
      `<div class="suppressed between"><span>${label}</span><span class="tag">${icon('lock')}${display}</span></div>`:
      `<button class="rank pick" data-metric="${metric}"><span>${label}</span><span class="meter"><i style="width:${100*rows[i][1]/max}%"></i></span><b>${display}</b></button>`
    ).join('')}</div><div class="selection sub" aria-live="polite"></div>`});
}
function circle(parts,ring=false) {
  const sum=parts.reduce((a,b)=>a+b,0);
  let pos=0;
  return `<svg aria-hidden="true" class="circle" viewBox="0 0 120 120">
    ${ring?'<circle class="track" r="51" cx="60" cy="60"/>':''}
    ${parts.map((v,i)=>{
      const len=100*v/sum, start=pos;
      pos+=len;
      return (ring&&i)||!v?'':`<circle class="part c${i}" cx="60" cy="60" r="51" pathLength="100" stroke-dasharray="${ring?len:Math.max(len*.85,len-.85)} 100" stroke-dashoffset="${-start}"/>`;
    }).join('')}</svg>`;
}
function target(title,src,current,total,label,caption,id='target') {
  const rate=Math.round(100*current/total);
  const summary=`${bdi(current)} ${t('of','من')} ${bdi(total)}`;
  return chart({title,src,id,cls:'target',head:[t('Measure','المقياس'),countLabel],rows:[[label,bdi(current)],[t('Total','الإجمالي'),bdi(total)],[t('Share','النسبة'),bdi(rate+'%')]],
    graphic:`<button class="ring pick" data-metric="${label}" aria-label="${label} · ${num(current)} / ${num(total)} · ${rate}%">
    ${circle([current,total-current],true)}<span class="inside"><b>${bdi(rate+'%')}</b><span class="sub">${label}</span></span></button>
    <p class="ring-info"><strong>${summary}</strong> ${caption}</p><div class="selection sub" aria-live="polite"></div>`});
}
function mix(title,src,rows,kind='donut') {
  const vals=rows.map(r=>r[1]), total=vals.reduce((a,b)=>a+b,0);
  const sum=t('Total','الإجمالي');
  const graph=kind==='donut'?`<div class="donut">${circle(vals)}<div class="inside"><b>${total}</b>${sum}</div></div>`:
    `<div class="stacked"><strong>${sum} · ${bdi(total)}</strong><div aria-hidden="true">${vals.map((v,i)=>`<i class="c${i}" style="width:${100*v/total}%"></i>`).join('')}</div></div>`;
  const legend=rows.map(([k,v],i)=>`<button class="key pick" data-metric="${Math.round(v*100/total)}%"><i class="c${i}"></i><span>${k}</span><b>${bdi(v)}</b></button>`).join('');
  return chart({title,src,cls:'mix '+kind+'-card',rows:[...rows,[sum,total]],head:[t('Status','الحالة'),countLabel],
    graphic:`<div class="mix-visual">${graph}<div class="keys">${legend}</div></div><div class="selection sub" aria-live="polite"></div>`});
}
// A comparison needs both end points. The intermediate points are sampled snapshots.
function kpi([glyph,label,value,src,history,meaning='neutral',unit='',suffix=''],extra='') {
  if(history)src+=t(' · Dec 10',' · 10 ديسمبر');
  const series=history && !(isHome&&params.has('first')) ? history : null;
  const shown=n=>unit==='$'?'$'+n.toFixed(2):num(n)+unit;
  let delta=`<span class="sub flat">${noHistory}</span>`,spark='',detail='';
  if(series && series.length>=2){
    const change=series.at(-1)-series.at(-2);
    const color=meaning==='neutral'||!change?'':(change>0)===(meaning==='good')?'good':'bad';
    const sign=change>0?'↗ +':change<0?'↘ −':'';
    const text=sign+num(Math.abs(change))+(unit==='%'?t(' pp',' نقطة'):'');
    const period=t('vs Dec 9','مقارنةً بـ 9 ديسمبر');
    delta=`<span class="change"><b class="pill ${color}">${bdi(text)}</b><span class="sub">${period}</span></span>`;
    const low=Math.min(...series), high=Math.max(...series);
    const days=dates(series.length);
    spark=`<button class="spark" data-max="${high}" aria-expanded="false" aria-label="${label} · ${t('Values and table','القيم والجدول')}">
      <span dir="ltr">${lineSVG(series,null,high,low)}<i class="mark" style="top:${100-(series.at(-1)-low)*100/(high-low||1)}%"></i></span>
    </button>`;
    detail=`<div class="mini-tip" role="status" hidden>${days.map((d,i)=>`<span hidden>${d} · ${bdi(shown(series[i]))}</span>`).join('')}</div>
      <div class="mini-data" hidden>${dataTable([dateLabel,label],series.map((v,i)=>[days[i],bdi(shown(v))]),label)}</div>`;
  }
  return `<article class="card kpi"><h3><span class="tile">${icon(glyph)}</span>${label}</h3>
    <div class="number"><strong class="value" dir="ltr">${bdi(shown(value))}${suffix?`<small> / ${bdi(suffix)}</small>`:''}</strong>${spark}${extra}</div>
    ${delta}${detail}${source(src)}</article>`;
}
function wireCharts(root=document) {
  for(const btn of $$('.toggle',root)){
    btn.onclick=()=>{
      const card=btn.closest('.chart'), show=$('.data-wrap',card).hidden;
      $('.graphic',card).hidden=show;
      $('.data-wrap',card).hidden=!show;
      btn.setAttribute('aria-expanded',String(show));
      btn.innerHTML=show?icon('chart')+t('Chart','الرسم'):icon('table')+tableLabel;
    };
  }
  for(const el of $$('.inspect,.spark',root)){
    const mini=el.matches('.spark'), parent=el.closest('.chart,.kpi');
    const tips=$$(mini?'.mini-tip span':'.readout>[data-reading]',parent);
    const n=tips.length;
    let index=n-1;
    function show(i){
      index=Math.max(0,Math.min(n-1,i));
      tips.forEach((v,j)=>v.hidden=j!==index);
      if(mini){
        $('.mini-tip',parent).hidden=false;
      } else {
        el.setAttribute('aria-valuenow',index+1);
        el.setAttribute('aria-valuetext',tips[index].innerText.replaceAll('\n',' '));
        el.style.setProperty('--x',100*index/(n-1)+'%');
        $$('.mark',el).forEach(m=>m.style.top=100-100*m.dataset.series.split(',')[index]/el.dataset.max+'%');
      }
    }
    function move(e){
      const r=el.getBoundingClientRect();
      show(Math.round((e.clientX-r.left)*(n-1)/r.width));
    }
    el.onpointermove=move;
    el.onpointerdown=move;
    el.onfocus=()=>show(index);
    el.onkeydown=e=>{
      const pos={ArrowLeft:index-1,ArrowRight:index+1,ArrowUp:index+1,ArrowDown:index-1,Home:0,End:n-1}[e.key];
      if(pos!==undefined){e.preventDefault();show(pos)}
    };
    if(mini){
      const table=$('.mini-data',parent);
      el.onclick=()=>{table.hidden=!table.hidden;el.setAttribute('aria-expanded',!table.hidden);show(index)};
      el.onblur=()=>$('.mini-tip',parent).hidden=true;
      el.onpointerleave=()=>{if(document.activeElement!==el)el.onblur()};
    } else show(index);
  }
  for(const button of $$('.pick',root)){
    const read=()=>{
      const graphic=button.closest('.graphic'),output=$('.selection',graphic);
      const info=$('.ring-info',graphic);
      if(info) output.textContent=button.getAttribute('aria-label');
      else output.textContent=$('span',button).innerText+' · '+$('b',button).innerText+' · '+button.dataset.metric;
    };
    // A scroll can fire pointerenter without a user moving the pointer. Keep the focused value.
    button.onfocus=button.onpointermove=button.onclick=read;
    if(button.classList.contains('ring')){
      const clear=()=>$('.selection',button.closest('.graphic')).textContent='';
      button.onpointerleave=()=>{if(document.activeElement!==button)clear()};
      button.onblur=clear;
    }
    if(button.classList.contains('key')){
      const i=$$('.key',button.parentNode).indexOf(button);
      const mark=$('.part.c'+i+',.stacked i.c'+i,button.closest('.graphic'));
      mark.onpointermove=mark.onclick=read;
    }
  }
}
