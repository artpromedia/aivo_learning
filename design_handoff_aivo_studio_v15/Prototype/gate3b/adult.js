function adultDetails(p,updates={}){
 const protect=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 return '<div class="adultTitle"><strong>'+protect(p.name)+'</strong><span>Age '+p.age+' · Enrolled in Grade '+p.enrolled+' · '+(p.register==='teen'?'Teen':'Middle')+' presentation</span></div><div class="adultGrid">'+Object.entries(p.targets).map(([id,t])=>{
  const m=t.working===t.goalGrade
  return '<section class="adultSubject"><h3>'+protect(t.subject)+' · '+protect(t.tutor)+'</h3><dl><div><dt>Working level</dt><dd>Grade '+t.working+'</dd></div><div><dt>Grade-level goal</dt><dd>Grade '+t.goalGrade+'</dd></div></dl><p><strong>Current focus</strong> '+protect(t.skill)+'</p><p><strong>Goal</strong> '+protect(t.goal)+'</p><p class="adultProgress"><strong>Progress</strong> '+(m?'Working on the enrolled-grade goal.':'Practicing a prerequisite for the enrolled-grade goal.')+(updates[id]?' '+protect(updates[id]):' No previous mastery results in this example.')+'</p></section>'
 }).join('')+'</div>'
}
