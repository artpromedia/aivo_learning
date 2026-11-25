"use client";

import { useEffect, useState } from "react";
import { Button, ButtonLink, Card } from "@/components/primitives";
import type { OrdersQueueItem } from "@/lib/platform-api/commercial/deals";
import { orderHref } from "./launch-model";
import { liveLaunchGateway, type LaunchGateway } from "./launch-client";

export function ContractRegister({ gateway = liveLaunchGateway }: { gateway?: LaunchGateway }) {
  const [filter, setFilter] = useState("commercially_authorized");
  const [cursors, setCursors] = useState<Array<string | null>>([null]);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState<{ key: string; items: OrdersQueueItem[]; next: string | null; error?: string } | null>(null);
  const cursor = cursors[cursors.length - 1] ?? null;
  const key = JSON.stringify([filter, cursor, attempt]);
  useEffect(() => {
    let live = true;
    void gateway.orders({ status: filter, cursor, limit: 25 }).then(result => {
      if (!live) return;
      if (result.status === "error") {
        const denied = ["HTTP_401", "HTTP_403"].includes(result.error);
        setPage({key, items: [], next: null, error: denied ? "Your session cannot view the contract register." : "The order register is unavailable. Try again or return to the sales inbox."});
        return;
      }
      const data = result.status === "success" ? result.data : { items: [], nextCursor: null };
      setPage({key, items: data.items.filter(row => row.quoteAcceptedAt && row.id && row.dealId), next: data.nextCursor});
    });
    return () => { live = false; };
  }, [filter, cursor, key, gateway]);

  return <div className="space-y-5"><Card>
    <h2 className="font-heading text-xl font-semibold">Implementation queue</h2>
    <p className="my-2 text-sm text-slate-600">Open an accepted order to check its signed terms, finance authorization and district setup.</p>
    <label className="block text-sm font-semibold">Commercial status
      <select className="ml-2 rounded-xl border border-plane-200 px-3 py-2" value={filter}
        onChange={e => { setCursors([null]); setFilter(e.target.value); }}>
        <option value="commercially_authorized">Ready for fulfillment</option>
        <option value="pending">Awaiting finance</option><option value="provisioning">Provisioning</option>
        <option value="partially_failed">Needs recovery</option><option value="active">Commercially active</option>
        <option value="all">All commercial states</option>
      </select>
    </label>
  </Card><Card><h2 className="mb-4 font-heading text-lg font-semibold">Contract register</h2>
    {page?.key !== key ? <p role="status">Loading signed orders…</p> : page.error ?
      <div role="alert"><p>{page.error}</p><Button onClick={() => setAttempt(v => v + 1)}>Try again</Button></div> :
      <>{page.items.length === 0 ? <p>No accepted contracts on this page for the selected status.</p> :
        <div className="overflow-x-auto"><table className="w-full text-left text-sm">
          <caption className="sr-only">Accepted customer orders for the selected commercial status</caption>
          <thead><tr>{["Organization", "Order", "Acceptance", "Seats", "Commercial status", "Handoff"].map(label =>
            <th key={label} scope="col" className="p-2">{label}</th>)}</tr></thead>
          <tbody>{page.items.map(row => <tr key={row.id} className="border-t border-plane-200">
            <th scope="row" className="p-2">{row.contractingOrganization}</th><td className="p-2">{row.reference}</td>
            <td className="p-2">{row.quoteAcceptedAt?.slice(0, 10)}</td><td className="p-2">{row.seats ?? "Unavailable"}</td>
            <td className="p-2">{row.status.replaceAll("_", " ")}</td><td className="p-2">
              <ButtonLink href={orderHref(row.dealId, row.id)} aria-label={"Review order " + row.reference}>Review order</ButtonLink>
            </td></tr>)}</tbody>
        </table></div>}
        <div className="mt-4 flex gap-2">
          {cursors.length > 1 && <Button variant="secondary" onClick={() => setCursors(v => v.slice(0, -1))}>Previous page</Button>}
          {page.next && <Button variant="secondary" onClick={() => setCursors(v => [...v, page.next])}>Next page</Button>}
        </div></>}
  </Card></div>;
}
