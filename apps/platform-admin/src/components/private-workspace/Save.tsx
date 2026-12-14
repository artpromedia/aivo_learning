"use client";
import { useActionState } from "react";

export function Save({ submit, label, failed }: {
  submit:()=>Promise<string>; label:string; failed:string;
}) {
  const [notice, action, pending]=useActionState<string|null>(submit,null);
  return <form action={action}>
    <button type="submit" disabled={pending || !!notice} className="min-h-11 rounded-md border px-3 font-semibold">{label}</button>
    {notice===null ? null : notice ? <p role="status" className="break-words">{notice}</p> :
      <p role="alert" className="border-s-4 p-3">{failed}</p>}
  </form>;
}
