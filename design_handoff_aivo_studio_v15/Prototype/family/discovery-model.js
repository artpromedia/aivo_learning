// Local design demonstration. The production service owns item selection and scoring.
window.DiscoveryPreview=(()=>{
 const options={unknown:'I have not seen this',pair:'Shares two objects between two people',four:'Shares four objects equally',six:'Shares six or more objects equally'}
 const count={pair:2,four:4,six:6}
 const role={parent:'Second parent',teacher:'Teacher',caregiver:'Caregiver'}
 function seed(s,example=false){
  const reports=[['Parent',example?'four':s.intake?.math||'unknown']]
  if(example)reports.push(['Teacher','six'],['Caregiver','four'])
  else for(const [key,p] of Object.entries(s.preparation?.people||{}))if(p.received&&role[key])reports.push([role[key],p.math||'unknown'])
  const observed=reports.map(([,v])=>count[v]).filter(Boolean).sort((a,b)=>a-b)
  const different=new Set(observed).size>1
  const start=!observed.length?4:observed[Math.floor((observed.length-1)/2)]
  return {reports:reports.map(([source,key])=>[source,options[key]||options.unknown]),start,
   explanation:!observed.length?'No one reported this skill. The example starts with a neutral activity.':different?'The reports differ. The preview starts with the middle observation, using the smaller set for a tie.':'The first activity reflects the reported example.'}
 }
 const intro='You can ask for help.'
 function task(i,n){
  const id=['s2','s4','s5','s6','s7','s8'][i],split=i%2===1
  const parts=n===2?2:n===4?3:4
  const name=split?'Divide a strip into '+parts+' equal parts':i?'Share '+n+' objects again':'Share '+n+' objects'
  const scene=split?{whole:'kit.fractions.bar',parts,intervals:parts*2}:{piece:'world.countable',count:n,source:'collection',destinations:['a','b'].map((id,j)=>({id,label:'Row '+(j+1),assetId:'world.zone'}))}
  const line=split?'Make each part the same length.':'Put the same number in each row.'
  const prompt=split?'Cut the strip into '+parts+' equal parts.':'Share '+n+' objects between two rows.'
  return {id,name,n,template:split?'split-into-parts':'share-out',scene,prompt,tutorLines:[line],registers:{early:{prompt:split?'Make '+parts+' equal parts.':'Share '+n+' objects.'},teen:{prompt:split?'Divide the strip into '+parts+' equal lengths.':'Distribute '+n+' objects equally across two rows.'}}}
 }
 function observed(step,a,support){
  const c=step.scene,split=!!c.parts
  const met=split?Array.isArray(a.cuts)&&a.cuts.length===c.parts-1&&[...a.cuts].sort((a,b)=>a-b).every((x,i)=>x===(i+1)*2):[0,1].every(zone=>Object.values(a.placed||{}).filter(x=>x===zone).length===c.count/2)
  const eligible=support==='Independent'
  const next=eligible?Math.max(2,Math.min(6,step.n+(met?2:-2))):step.n
  return {n:step.n,name:step.name,met:support==='Passed'?null:met,eligible,next}
 }
 function configure(lesson,hints,start){
  lesson.intro=intro;lesson.goal='Share objects and compare equal parts.'
  lesson.steps=[0,1,2,3].map(i=>task(i,start))
  hints.s2=hints.s5=hints.s7=['Look at both rows.','Compare how many are in each row.','I put one object in each row.','I share a pair. I put one in each row. Both rows have one.']
  hints.s4=hints.s6=hints.s8=['Look at the spaces on the strip.','Count the spaces between cuts.','On another strip, I count from the left to my first cut.','I can share a strip of ten spaces in half. I cut after five spaces.']
 }
 function sample(start){
  let n=start
  return ['Independent','Prompted','Independent','Independent','Independent'].map((support,i)=>{
   const t=task(i,n),split=i%2===1
   const a=split?{cuts:Array.from({length:t.scene.parts-1},(_,j)=>2*(j+1))}:{placed:Object.fromEntries(Array.from({length:n},(_,j)=>[j,j%2]))}
   const obs=observed(t,a,support)
   const what=split?'You made '+t.scene.parts+' equal parts.':'You put '+(n/2)+' in each row.'
   n=obs.next;return {id:t.id,what,support,obs}
  })
 }
 function decision(rows){
  const usable=rows.filter(r=>r.obs?.eligible&&r.support==='Independent'&&typeof r.obs.met==='boolean')
  const proved=usable.filter(r=>r.obs.met)
  const enough=usable.length>=4&&usable.some(r=>r.id==='s2'||r.id==='s5'||r.id==='s7')&&usable.some(r=>['s4','s6','s8'].includes(r.id))
  const groups=proved.filter(r=>['s2','s5','s7'].includes(r.id)).map(r=>r.obs.n)
  const parts=proved.find(r=>['s4','s6','s8'].includes(r.id))
  const evidence=usable.length+' of '+rows.length+' actions were independent. '+proved.length+' showed equal groups or parts.'
  const next=!enough?'Collect another independent example.':!groups.length?'Begin with matching pairs.':!parts?'Practise dividing a strip into equal parts.':Math.max(...groups)<6?'Practise sharing a larger set equally.':'Compare equal groups with equal lengths in a new activity.'
  return {enough,evidence,next,summary:!enough?'More evidence needed':groups.length?'Equal groups with up to '+Math.max(...groups)+' objects'+(parts?' and equal parts on a strip.':'.'):parts?'Equal parts on a strip. Check sharing again.':'Start with one object per group.'}
 }
 return {options,seed,task,observed,configure,sample,decision}
})()
