"use client";
import { useRef, useState } from "react";
import { api, hash, verifyAction, type Me, type Row } from "./api";
import { Feedback, Field, Fields, strings, useAction } from "./shared";
export function Refunds({ me }: { me: Me }) {
  const [row, setRow] = useState<Row | null>(null),
    action = useAction(),
    attempt = useRef<{ terms: string; key: string } | null>(null);
  return (
    <>
      <Feedback value={action} />
      <section>
        <h2>Find a refund</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const id = strings(e.currentTarget).ref;
            void action.run(async () => {
              setRow(null);
              setRow(await api("finance/refunds/" + encodeURIComponent(id)));
            });
          }}
        >
          <Field title="Refund reference" name="ref" />
          <button type="submit" disabled={action.busy}>Find refund</button>
        </form>
      </section>
      {me.permissions.includes("refunds.create") && (
        <section>
          <h2>Prepare a refund</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const v = strings(e.currentTarget);
              void action.run(async () => {
                const b = {
                  paymentId: v.payment,
                  amountMinor: Number(v.amount),
                  currency: v.currency.trim().toUpperCase(),
                  reason: v.reason.trim(),
                  expectedBalanceMinor: Number(v.balance),
                };
                const terms = JSON.stringify(b);
                if (attempt.current?.terms !== terms)
                  attempt.current = { terms, key: crypto.randomUUID() };
                const key = attempt.current.key;
                const proof = await verifyAction(
                  hash([
                    "workforce.refund.1",
                    "refunds.create",
                    key,
                    b.paymentId,
                    b.amountMinor,
                    b.currency,
                    b.reason,
                    b.expectedBalanceMinor,
                  ]),
                );
                const receipt = await api(
                  "finance/refunds",
                  "POST",
                  { ...b, stepUpHandle: proof },
                  { "idempotency-key": key },
                );
                setRow(receipt);
                attempt.current = null;
                return "Refund prepared. Review the amount and status before submitting.";
              });
            }}
          >
            <Field title="Payment reference" name="payment" />
            <Field title="Currency" name="currency" value="USD" />
            <label>
              Amount in minor currency units
              <input name="amount" type="number" min="1" step="1" required />
            </label>
            <label>
              Expected refundable balance in minor units
              <input name="balance" type="number" min="1" step="1" required />
            </label>
            <Field title="Reason" name="reason" />
            <button type="submit" disabled={action.busy}>Verify and prepare refund</button>
          </form>
        </section>
      )}
      {row && (
        <section>
          <h2>Refund receipt</h2>
          <Fields obj={row} />
          {row.requestor === me.staffId &&
            me.permissions.includes("refunds.create") &&
            !["settled", "failed", "expired"].includes(row.status) && (
              <button
                disabled={action.busy}
                onClick={() =>
                  action.run(async () => {
                    const r = await api(
                      "finance/refunds/" + row.refundId + "/submit",
                      "POST",
                      {
                        expectedAmount: row.amountMinor,
                        currency: row.currency,
                        ...(row.approvalId
                          ? { approvalId: row.approvalId }
                          : {}),
                      },
                      { "if-match": String(row.rev) },
                    );
                    setRow(r);
                    return "Provider submission checked.";
                  })
                }
              >
                Submit reviewed refund
              </button>
            )}
        </section>
      )}
    </>
  );
}
