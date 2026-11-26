"use client";

import * as React from "react";
import { useAuth, useReverification, useUser } from "@clerk/nextjs";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Input, Label } from "@/components/primitives/Input";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { signOutAction } from "@/lib/auth/actions";
import { Banner } from "./Banner";
import { OtpInput } from "./OtpInput";

type ContactState = {phone: {ending: string} | null; available: boolean};
type ContactResult = {phone?: {ending: string} | null; challengeId?: string; ending?: string; clerk_error?: unknown};
type Device = {id:string; latestActivity:{browserName?:string;deviceType?:string}; revoke:()=>Promise<unknown>};

export function AccessSecurity({setupPassword = false}: {setupPassword?: boolean}) {
  const t=useTranslations("auth");
  const {user}=useUser();
  const {sessionId}=useAuth();
  const [current,setCurrent]=React.useState("");
  const [password,setPassword]=React.useState("");
  const [number,setNumber]=React.useState("");
  const [code,setCode]=React.useState("");
  const [challenge,setChallenge]=React.useState<string|null>(null);
  const [confirmRemove,setConfirmRemove]=React.useState<string|null>(null);
  const [contact,setContact]=React.useState<ContactState|null>(null);
  const [devices,setDevices]=React.useState<Device[]|null>(null);
  const [busy,setBusy]=React.useState(false);
  const [error,setError]=React.useState("");
  const [notice,setNotice]=React.useState("");
  const [refresh,setRefresh]=React.useState(0);
  React.useEffect(()=>{
    let live=true;
    setDevices(null);setContact(null);
    if(!user)return;
    user.getSessions().then(rows=>{if(live)setDevices(rows.filter(d=>d.status==="active"));}).catch(()=>{if(live)setError(t("access.service"));});
    fetch("/api/account/recovery-contact",{cache:"no-store"}).then(async r=>{
      if(!r.ok)throw Error("contact");
      const data=await r.json();
      if(live)setContact(data);
    }).catch(()=>{if(live)setError(t("access.service"));});
    return ()=>{live=false;};
  },[user,refresh,t]);

  const updateContact=useReverification(async (op:"start"|"confirm"|"remove"):Promise<ContactResult>=>{
    const url="/api/account/recovery-contact/phone"+(op==="confirm"?"/confirm":"");
    const response=await fetch(url,{method:op==="remove"?"DELETE":"POST",headers:{"content-type":"application/json"},
      ...(op!=="remove"?{body:JSON.stringify(op==="confirm"?{challengeId:challenge,code}:{phoneNumber:number.trim()})}:{})});
    const data=await response.json();
    if(!response.ok&&!data.clerk_error)throw Error("contact");
    return data;
  });
  const savePassword=useReverification(async ()=>{
    if(!user)throw Error("session");
    return (await user.updatePassword({newPassword:password,...(user.passwordEnabled?{currentPassword:current}:{}),signOutOfOtherSessions:true})).id;
  });
  const endDevice=useReverification(async (device:Device)=>{await device.revoke();return true;});
  const perform=async(fn:()=>Promise<void>)=>{
    if(busy)return;
    setBusy(true);setError("");setNotice("");
    try{await fn();}catch{setError(t("access.service"));}finally{setBusy(false);}
  };
  if(!user) return null;
  return <section className="mt-8 space-y-8 border-t border-default pt-6">
    <form className="space-y-3" onSubmit={e=>{e.preventDefault();void perform(async()=>{
      if(!await savePassword())return;setCurrent("");setPassword("");
      if(setupPassword){
        // identity-svc confirms the provider has a password before clearing the migration action.
        const res=await fetch("/api/auth/clerk/session",{method:"POST",headers:{"content-type":"application/json"},body:"{}"});
        if(!res.ok)throw Error("exchange");
        const result=await res.json();
        if(result.onboarding?.requiredActions?.includes("set_migrated_password"))throw Error("pending");
        if(typeof result.next==="string"&&result.next.startsWith("/")&&!result.next.startsWith("//")&&!result.next.includes("\\"))window.location.replace(result.next);
      }
      setNotice(t("reset.successTitle"));setRefresh(v=>v+1);
    });}}>
      <h2 className="font-heading text-xl font-bold">{t("access.reset")}</h2>
      {setupPassword&&<p>{t("access.migrated")}</p>}
      {user.passwordEnabled&&<div><Label htmlFor="current-secret">{t("password.passwordLabel")}</Label><PasswordInput showLabel={t("access.showPassword")} hideLabel={t("access.hidePassword")} id="current-secret" required autoComplete="current-password" value={current} onChange={e=>setCurrent(e.target.value)}/></div>}
      <div><Label htmlFor="updated-secret">{t("access.newPassword")}</Label><PasswordInput showLabel={t("access.showPassword")} hideLabel={t("access.hidePassword")} id="updated-secret" required autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></div>
      <Button type="submit" disabled={busy}>{t("access.savePassword")}</Button>
    </form>
    <section className="space-y-3"><h2 className="font-heading text-xl font-bold">{t("access.recoveryPhone")}</h2>
      <p className="text-muted">{t("access.recoveryHint")}</p>
      {contact?.phone&&<p dir="ltr">•••• {contact.phone.ending}</p>}
      {contact?.available && <form className="space-y-3" onSubmit={e=>{e.preventDefault();void perform(async()=>{
        const result=await updateContact(challenge?"confirm":"start");
        if(challenge){
          if(!result?.phone?.ending)throw Error("proof");
          setContact({...contact,phone:result.phone});setChallenge(null);setNumber("");setCode("");setNotice(t("access.phoneVerified"));
        }else{
          if(!result?.challengeId)throw Error("challenge");
          setChallenge(result.challengeId);
        }
      });}}>
        {challenge?<OtpInput label={t("security.codeLabel")} value={code} onChange={setCode}/>:<div><Label htmlFor="recovery-phone">{t("access.phoneNumber")}</Label><Input id="recovery-phone" required type="tel" dir="ltr" autoComplete="tel" value={number} onChange={e=>setNumber(e.target.value)} /></div>}
        <Button type="submit" disabled={busy || (challenge!==null && code.length!==6)}>{t(challenge?"access.verify":"access.sendVerification")}</Button>
      </form>}
      {contact?.phone&&<Button variant="secondary" disabled={busy} onClick={()=>{if(confirmRemove!=="phone"){setConfirmRemove("phone");return;}void perform(async()=>{
        const removed=await updateContact("remove");if(!removed || removed.phone!==null)throw Error("not-removed");setChallenge(null);setCode("");setNumber("");setConfirmRemove(null);setContact({...contact,phone:null});setNotice(t("access.phoneRemoved"));
      });}}>{t(confirmRemove==="phone"?"access.confirmRemoval":"access.removePhone")}</Button>}
    </section>
    <section className="space-y-3"><h2 className="font-heading text-xl font-bold">{t("access.sessions")}</h2>
      {devices?.map(device=><div key={device.id} className="flex flex-wrap items-center justify-between gap-3 rounded-input border border-default p-3">
        <span>{device.id===sessionId?t("access.thisDevice"):device.latestActivity.browserName||device.latestActivity.deviceType||t("access.otherDevice")}</span>
        {device.id===sessionId?<form action={signOutAction}><Button variant="ghost" type="submit">{t("exchange.signOut")}</Button></form>
          :<Button variant="secondary" disabled={busy} onClick={()=>{if(confirmRemove!==device.id){setConfirmRemove(device.id);return;}void perform(async()=>{
            if(!await endDevice(device))return;setConfirmRemove(null);setRefresh(v=>v+1);setNotice(t("access.sessionRemoved"));
          });}}>{t(confirmRemove===device.id?"access.confirmRemoval":"access.signOutDevice")}</Button>}
      </div>)}
    </section>
    {notice&&<Banner tone="success">{notice}</Banner>}
    {error&&<><Banner tone="error">{error}</Banner><Button variant="secondary" onClick={()=>{setError("");setRefresh(v=>v+1);}}>{t("exchange.retry")}</Button></>}
  </section>;
}
