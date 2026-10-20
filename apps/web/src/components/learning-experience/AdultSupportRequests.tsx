"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Card } from "@/components/primitives/Card";
import { LxOffline } from "@/components/learning-experience/LxOffline";
import { LxUnavailable } from "@/components/learning-experience/LxUnavailable";
import {
  acknowledgeSupportRequest,
  listAdultSupportRequests,
  type AdultSupportRequest,
} from "@/lib/api/learning-experience/learner-voice";

export function AdultSupportRequests() {
  const t = useTranslations("learningExperience");
  const [requests, setRequests] = useState<AdultSupportRequest[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);
  const reload = useCallback(async () => {
    const result = await listAdultSupportRequests();
    if (result.ok) {
      setRequests(result.data.requests);
      setFailed(false);
      setOffline(false);
    } else {
      setRequests(null);
      setFailed(true);
      setOffline(result.kind === "offline");
    }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  if (offline) return <LxOffline onRetry={() => void reload()} backHref="/parent/home" />;
  if (failed || !requests) return <LxUnavailable onRetry={() => void reload()} backHref="/parent/home" />;
  return (
    <section className="space-y-4">
      <header>
        <h1 className="font-heading text-3xl font-bold text-ink">{t("supportRequests.title")}</h1>
        <p className="mt-1 text-sm text-muted">{t("supportRequests.description")}</p>
      </header>
      {requests.length === 0 ? <Card><p className="text-sm text-muted">{t("supportRequests.empty")}</p></Card> : null}
      <ul className="space-y-3">{requests.map((request) => {
        const canAcknowledge = request.state !== "acknowledged" && request.state !== "revoked";
        return <li key={request.shareId}><Card>
          <h2 className="font-heading text-lg font-bold text-ink">{request.learnerName ? t("supportRequests.sharedBy", { learner: request.learnerName }) : t("supportRequests.shared")}</h2>
          <p className="mt-1 text-sm text-muted">{t("supportRequests.status", { state: t(`supportRequests.states.${request.state}`) })}</p>
          {canAcknowledge ? <>
            <label className="mt-3 block text-sm font-bold">{t("supportRequests.note")}
              <textarea className="mt-1 min-h-20 w-full rounded-input border border-default p-3 font-normal" value={notes[request.shareId] ?? ""} onChange={(event) => setNotes({ ...notes, [request.shareId]: event.target.value })} />
            </label>
            <Button className="mt-3" onClick={async () => {
              const result = await acknowledgeSupportRequest(request.shareId, notes[request.shareId]);
              if (result.ok) setRequests(requests.map((item) => item.shareId === request.shareId ? { ...item, state: "acknowledged" } : item));
            }}>{t("supportRequests.acknowledge")}</Button>
          </> : null}
        </Card></li>;
      })}</ul>
    </section>
  );
}
