const icons={
 sound:'<path d="M11 4 5.7 8H3v8h2.7l5.3 4zM15 8a6 6 0 0 1 0 8M18 4.5a10 10 0 0 1 0 15"/>',
 mute:'<path d="M11 4 5.7 8H3v8h2.7l5.3 4zM16 10l5 5m0-5-5 5"/>',
 settings:'<path d="M3 7h4m4 0h10M3 17h10m4 0h4"/><circle cx="9" cy="7" r="2.6"/><circle cx="15" cy="17" r="2.6"/>',
 adult:'<circle cx="9" cy="7" r="3.6"/><path d="M2 20v-2a7 6 0 0 1 14 0v2M16 4a4 4 0 0 1 0 7m3 3q3 1 3 6"/>',
 lock:'<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 4v3"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
 check:'<path d="m5 12 4.5 4.5L19 7"/>',
 play:'<path fill="currentColor" stroke="none" d="M5.5 4.9Q5.5 1.9 8.1 3.4L20 10.4Q22.5 12 20 13.6L8.1 20.6Q5.5 22.1 5.5 19.1Z"/>',
 down:'<path d="m6 9 6 6 6-6"/>',
 heart:'<path d="M20.4 5.6a5.6 5.6 0 0 0-7.9 0L12 6l-.5-.4a5.6 5.6 0 0 0-8 7.9L12 21l8.4-7.5a5.6 5.6 0 0 0 0-7.9Z"/>',
 calm:'<path d="M12 20C6 16.5 7 9.5 12 3c5 6.5 6 13.5 0 17Zm0 0C4 20.5 2 15 2 9c2.5.5 4.5 1.5 6 3m4 8c8 .5 10-5 10-11-2.5.5-4.5 1.5-6 3"/>',
 hand:'<path d="M8 13V4a1.7 1.7 0 0 1 3.4 0v8-9a1.7 1.7 0 0 1 3.4 0v9-7a1.7 1.7 0 0 1 3.4 0v8-4a1.7 1.7 0 0 1 3.4 0v5a8 8 0 0 1-14.2 5L2 12a1.8 1.8 0 0 1 2.8-2.3Z"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2.3c-1 .9-2 1.1-2 2.7M12 17h.01"/>',
 pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
 home:'<path d="m2 11 10-8 10 8M5 9v12h5v-7h4v7h5V9"/>',
 review:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M15 4v16M6 9h5M6 13h3"/>',
 replay:'<path d="M4 5v6h6M4.3 10a8 8 0 1 1 1 7"/>',
 star:'<path d="m12 2 3 6.5 7 .9-5 5 .9 7L12 18l-6 3.4 1-7-5-5 7-.9Z"/>',
 bookmark:'<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1Z"/>',
 path:'<circle cx="6" cy="5" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M9 5h6a3.5 3.5 0 1 1 0 7H9a3.5 3.5 0 0 0 0 7h6"/>',
 train:'<rect x="5" y="2" width="14" height="16" rx="4"/><path d="M5 10h14M12 2v8M8 18l-3 4m11-4 3 4M9 14h.01M15 14h.01"/>',
 bulb:'<path d="M9 18c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4"/>',
 mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/>',
 book:'<path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14"/>',
 people:'<circle cx="8" cy="8" r="3"/><circle cx="17" cy="8" r="3"/><path d="M2 20a6 6 0 0 1 12 0m-1-5a6 6 0 0 1 9 5"/>',
 gallery:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 18 5-4 3 2 5-5 5 5"/>',
 close:'<path d="M6 6l12 12M6 18 18 6"/>',
 leaf:'<path d="M4 18Q0 6 13 5q6 0 8-3c1 15-5 21-17 16Zm-2 4 13-12"/>',
 spark:'<path d="M11 3q1 8 9 9-8 1-9 9-1-8-9-9 8-1 9-9ZM19 2v5m-2.5-2.5h5"/>',
 lightbulb:'<path d="M9 18c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5"/>',
 eye:'<path d="M2 12Q12-4 22 12 12 28 2 12Z"/><circle cx="12" cy="12" r="3"/>'
};
function icon(name,size=24){return '<svg aria-hidden="true" class="ico" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">'+(icons[name]||icons.spark)+'</svg>'}
const roster={
 nova:{name:'Nova',subject:'Math',color:'#7C3AED',tint:'#F5F3FF',ink:'#6331c8',promise:'We take math one small step at a time.',art:0},
 sage:{name:'Sage',subject:'Reading',color:'#10B981',tint:'#ECFDF5',ink:'#076748',promise:'Every word you learn is yours to keep.',art:1},
 harmony:{name:'Harmony',subject:'Feelings & SEL',color:'#8B5CF6',tint:'#F5F3FF',ink:'#6936ba',promise:'All feelings are welcome here.',art:2}
};
function bot(id,state='idle'){
 const t=roster[id], badge={pleased:'star',encouraging:'heart',thinking:'bulb',pointing:'hand'}[state];
 return '<span class="bot '+state+'" aria-hidden="true"><img src="bot'+t.art+'.webp" alt="">'+(badge?'<i>'+icon(badge,24)+'</i>':'')+'</span>'
}
const prop=(n,cl='')=>'<img src="prop'+n+'.webp" class="prop '+cl+'" alt="">';

function worldURL(w){return 'world'+Object.keys(STUDIO_WORLDS).indexOf(w)+'.webp'}
function worldPic(w){
 return w==='Trains'?prop(0):'<img src="'+worldURL(w)+'" alt="" class="w-art">'
}
function scene(spec){
 const data=spec.preview;
 const image='<img class="scenery" src="'+(data.scene||worldURL(spec.world))+'" alt="'+esc(data.alt)+'">';
 return data.scene?image:'<div class="scenery illustrated">'+image+prop(data.art,'big-prop')+'</div>'
}
