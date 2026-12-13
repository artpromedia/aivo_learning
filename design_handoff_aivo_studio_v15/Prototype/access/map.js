(()=>{
const $=s=>document.querySelector(s),idx=window.AccessIndex,links=(k,txt)=>'<a target="_top" href="./#'+k+'">'+txt+'</a>',flow=!!$('#paths')
const rows=[
 ['Parent','family register consent setup'],
 ['Teacher','school schoolprovider schoolreturn schoolteacher'],
 ['Therapist','invite invitesignin invitecode invitereview inviteaccepted'],
 ['Learner','kid kidpin kidstudy'],
 ['Parent recovery','recover recoveremail recovercode recoverreset recoverfinish recovered'],
 ['Caregiver','inviteexpiredcode inviteresent inviteaccepted'],
 ['Web PIN reset','kidpin kidhelp kidguardian kidverify kidreset kidrepeat kidsaved kidpin'],
 ['Permission denied','kidverify kidrefused kidguardian'],
 ['Cancel reset','kidreset kidcancelled kidpin'],
 ['App PIN reset','kidnativepin kidhelp kidguardian kidverify kidnativereset kidsaved kidnativepin']]
if(flow)$('#paths').innerHTML=rows.map(([role,path])=>'<p><strong>'+role+'</strong> '+path.split(' ').map(k=>links(k,idx[k].title)).join(' → ')+'</p>').join('')
const arr=Object.entries(idx)
for(let name of new Set(arr.map(([,m])=>m.group)))$('#area').add(new Option(name,name))
function render(){
 const match=arr.filter(([id,m])=>(!$('#area').value||$('#area').value===m.group)&&[id,m.title,m.group,m.next,m.sec].join(' ').toLowerCase().includes($('#term').value.toLowerCase()))
 $('#count').textContent=match.length+' of '+arr.length+' screens and states'
 $('#body').innerHTML=match.map(([id,m])=>'<tr><th scope="row">'+links(id,m.title)+'<small>'+m.group+'</small></th>'+(flow?'<td>'+m.next+'</td><td>'+m.change+'</td><td><a href="./?screen='+id+'#compare" target="_top">Compare</a></td>':window.coverage[id].map(v=>'<td>'+v+'</td>').join(''))+'</tr>').join('')
}
$('#area').onchange=$('#term').oninput=render;render()
})()
