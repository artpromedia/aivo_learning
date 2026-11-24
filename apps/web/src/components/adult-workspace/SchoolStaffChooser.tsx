'use client';

import * as React from 'react';
import type { AdultRole, Route } from '@aivo/adult-journeys';
import { AivoLogo } from '@/components/brand/AivoLogo';
import { AdultWorkspace, type WebAdultSession } from './AdultWorkspace';
import { workspaceRequest } from './requests';
import { workspaceHref } from './route';
import styles from './workspace.module.css';

const displayRoles: Readonly<Record<string, { role: AdultRole; screen: Route['screen']; label: string }>> = {
  aide: {role:'caregiver',screen:'C1',label:'Learning aide'},
  therapist: {role:'therapist',screen:'TH1',label:'Therapist'},
  intervention: {role:'teacher',screen:'T1',label:'Intervention support'},
};
interface Seat {id:string;learnerId:string;learnerName:string;schoolName?:string;role:string;revision:string;status:string}
function activeSeats(value:unknown, principalId:string):Seat[] {
  if (!value || typeof value !== 'object' || !('principalId' in value) || value.principalId !== principalId
    || !('memberships' in value) || !Array.isArray(value.memberships)) throw new Error('Unable to confirm the current school assignments.');
  return value.memberships.filter((row:Seat) => row && row.status === 'active' && typeof row.id === 'string'
    && Boolean(row.id) && typeof row.learnerId === 'string' && Boolean(row.learnerId) && typeof row.revision === 'string'
    && typeof row.learnerName === 'string' && Object.hasOwn(displayRoles,row.role));
}
export function SchoolStaffChooser({ initial, principalId, displayName, identityRole, provider, tenantId, selectedId }: {
  initial:Route;principalId:string;displayName:string;identityRole:string;provider?:string;tenantId?:string;selectedId?:string;
}) {
  const homeHref=workspaceHref({screen:'AC1',subview:'school-staff'});
  const [version,setVersion]=React.useState(0);
  const [response,setResponse]=React.useState<{principalId:string;seats:Seat[]}|{principalId:string;error:true}|null>(null);
  React.useEffect(()=>{
    const controller=new AbortController();let live=true, attempt=0;
    async function reload(){
      const loading=++attempt;
      if (document.visibilityState==='hidden') { setResponse(null); return; }
      try {
        const raw=await workspaceRequest('/api/bff/family/api/family/school-support/mine',{method:'GET',signal:controller.signal});
        const seats=activeSeats(raw,principalId);if(live&&loading===attempt)setResponse({principalId,seats});
      }catch{if(live&&loading===attempt)setResponse({principalId,error:true});}
    }
    const interval=setInterval(reload,30000);void reload();document.addEventListener('visibilitychange',reload);window.addEventListener('focus',reload);
    return ()=>{live=false;controller.abort();clearInterval(interval);document.removeEventListener('visibilitychange',reload);window.removeEventListener('focus',reload)};
  },[principalId,version]);
  const result=response?.principalId===principalId ? response:null;
  const seats=result&&'seats' in result?result.seats:[];
  const selected=selectedId?seats.find(row=>row.id===selectedId):undefined;
  const presentation=selected?displayRoles[selected.role]:undefined;
  const session=React.useMemo<WebAdultSession|null>(()=>selected&&presentation?{principalId,displayName,role:presentation.role,
    emailVerified:false,identityRole,tenantId,provider,schoolRoleOnly:true,schoolMembershipId:selected.id}:null,
    [selected?.id,presentation,principalId,displayName,identityRole,tenantId,provider]);
  if (selected&&session&&presentation) {
    const work:Route=initial.screen==='AC1'&&initial.subview==='school-staff'?{
      screen:presentation.screen,source:'district',learnerId:selected.learnerId,subview:'school-support-work',recordId:selected.id,revision:selected.revision,
    }:initial;
    return <AdultWorkspace initial={work} session={session} homeHref={homeHref}/>;
  }
  return <main className={styles.frame}><header className={styles.topbar}><AivoLogo className={styles.brand}/></header>
    <article className={styles.page}><h1>My school support assignments</h1>
    {!result?<p role="status">Checking current assignments…</p>:'error' in result?<p role="alert">School assignments could not be checked.</p>
      :selectedId?<p role="status">This school assignment is no longer available to your account.</p>
      :seats.length?<ul>{seats.map(row=><li key={row.id}><a className={styles.navLink} href={homeHref+'&schoolMembership='+encodeURIComponent(row.id)}>
        {row.learnerName} · {row.schoolName||'School support'} · {displayRoles[row.role].label}</a></li>)}</ul>:<p>No active school support assignments.</p>}
    {selectedId&&<a href={homeHref} className={styles.home}>Choose another assignment</a>}
    <button type="button" className={styles.button} onClick={()=>setVersion(n=>n+1)}>Check again</button></article></main>;
}
