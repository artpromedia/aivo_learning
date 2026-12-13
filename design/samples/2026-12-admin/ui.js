'use strict';
const page = document.body.dataset.page;
const params = new URLSearchParams(location.search);
const homes = ['district','school','sponsor','platform'];
const isHome = homes.includes(page);
const ar = params.get('lang') === 'ar' && (isHome || page === 'shell');
const t = (en, arabic) => ar ? arabic : en;
const language = ar ? '?lang=ar' : '';
const role = isHome ? page : page === 'pipeline' ? 'platform' :
  page === 'shell' && homes.includes(params.get('role')) ? params.get('role') : 'district';
const $ = (selector, el=document) => el.querySelector(selector);
const $$ = (selector, el=document) => [...el.querySelectorAll(selector)];
const num = n => typeof n === 'number' ? n.toLocaleString('en-US') : n;
const bdi = n => '<bdi dir="ltr">'+num(n)+'</bdi>';
const stamp = t('as of','حتى')+' '+bdi('09:12');
const source = (name, time=stamp) => '<div class="sub source">'+name+' · '+time+'</div>';
const brand = '<img class="brand" alt="Aivo Learning" src="../../../apps/web/public/assets/aivo-logo-purple-sm.png" width="120" height="48">';
document.documentElement.lang = t('en','ar');
document.documentElement.dir = t('ltr','rtl');
const paths = {
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  home:'M3 10l9-7 9 7v10H15v-6H9v6H3z',
  menu:'M3 5h18v14H3z M9 5v14 M6 9v.1 M6 12v.1',
  pin:'M8 3h8l-1 8 4 4H5l4-4z M12 15v6',
  search:'M17.5 10a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0 M16 16l5 5',
  bell:'M4 17h16l-2-4V9a6 6 0 0 0-12 0v4z M10 20q2 2 4 0 M12 2v1',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 3q-1 .5-1 2 M12 17v.15',
  users:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M2 21a8 7 0 0 1 16 0 M17 4q6 4 0 8 M19 15q3 2 3 6',
  school:'M3 21h18 M5 21V9l7-5 7 5v12 M2 11l10-7 10 7 M10 21v-6h4v6 M12 11v-1',
  settings:'M2 6h4m6 0h10M2 17h10m6 0h4 M12 6a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M18 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  file:'M15 3H5v18h14V7z M14 3v5h5 M9 12h6 M9 16h5',
  shield:'M12 2l8 4v6q0 6-8 10-8-4-8-10V6z M8 12l3 3 5-6',
  calendar:'M3 5h18v16H3z M3 10h18 M8 3v4 M16 3v4 M8 14h2 M14 14h2 M8 17h2',
  check:'M4 12l5 5 11-11',
  clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2',
  alert:'M12 3l10 17H2z M12 9v4 M12 16v.25',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  down:'M6 9l6 6 6-6',
  close:'M5 5l14 14M5 19L19 5',
  plus:'M3 12h18M12 3v18',
  dots:'M5 12h.5M12 12h.5M19 12h.5',
  lock:'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
  filter:'M2 5h20M5 12h14M9 19h6',
  seats:'M5 11V6q0-3 3-3h8q3 0 3 3v5 M6 14h12v-2a2 2 0 1 1 4 0v6H2v-6a2 2 0 1 1 4 0zM5 18v3 M19 18v3',
  refresh:'M20 10a8 8 0 1 0-1 7 M20 4v6h-6',
  trend:'M3 19l6-7 4 3 8-10 M15 5h6v6',
  table:'M3 4h18v16H3z M3 10h18M3 15h18 M10 10v10',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  chart:'M4 20h16M5 16v-5m7 5V4m7 12V8',
  pulse:'M2 12h5l3-8 4 16 3-8h5',
  wallet:'M21 8H4V5l13-2v5 M4 8v12h17V8 M21 12h-6v4h6',
  ticket:'M2 5h20v5a2 2 0 0 0 0 4v5H2v-5a2 2 0 0 0 0-4z M14 5v2m0 4v2m0 4v2',
  layers:'M2 8l10-5 10 5-10 5z M2 12l10 5 10-5M2 16l10 5 10-5',
  building:'M2 21h20 M4 21V3h10v18 M14 9h6v12 M8 7h2m-2 4h2m-2 4h2',
  review:'M8 5H5v16h14V5h-3 M9 3h6v4H9z M9 14l2 2 4-5'
};
function icon(name) {
  return '<svg aria-hidden="true" class="icon i-'+name+'" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+(paths[name]||paths.grid)+'"/></svg>';
}
function pill(text,tone='') {
  return '<span class="pill '+tone+'">'+icon(({good:'check',bad:'alert',warn:'clock'})[tone]||'file')+text+'</span>';
}
function ib(name,label,attrs='') {
  return '<button class="ib" type="button" aria-label="'+label+'" title="'+label+'" '+attrs+'>'+icon(name)+'</button>';
}
function link(label,href) {
  return '<a class="link" href="'+href+'">'+label+icon('arrow')+'</a>';
}
let noticeTimer;
function notify(message) {
  clearTimeout(noticeTimer);
  $('#notice').textContent=message;
  noticeTimer=setTimeout(()=>$('#notice').textContent='',3200);
}
const modal = $('#modal');
function popup(title,content,mode='') {
  modal.className=mode;
  modal.innerHTML='<div class="between"><h2 id="modal-title">'+title+'</h2>'+ib('close',t('Close','إغلاق'),'data-close')+'</div>'+content;
  $('[data-close]',modal).onclick=()=>modal.close();
  if(!modal.open) modal.showModal();
  ($('[autofocus]',modal)||$('[data-close]',modal)).focus();
}
modal.addEventListener('click',e=>{
  if(e.target!==modal) return;
  const r=modal.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom) modal.close();
});
