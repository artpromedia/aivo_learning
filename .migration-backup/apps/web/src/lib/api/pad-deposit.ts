import {
  PAD_DEPOSIT_STATES,
  isPadDepositRefundable,
  type PadRefundReceipt,
} from "@aivo/admin-contracts/pad-deposit";
import type { PadDeposit } from "@/lib/contracts/types";

export function padDeposits(raw: unknown): PadDeposit[] {
  const rows = (raw as { deposits?: unknown })?.deposits;
  if (!Array.isArray(rows)) throw new Error("Invalid deposit list");
  return rows.map((row: PadDeposit) => {
    if (
      !row ||
      typeof row.id !== "string" ||
      typeof row.code !== "string" ||
      typeof row.maskedEmail !== "string" ||
      !Number.isFinite(row.amountCents) ||
      typeof row.currency !== "string" ||
      !/^[A-Z]{3}$/i.test(row.currency) ||
      typeof row.createdAt !== "string"
    ) {
      throw new Error("Invalid deposit");
    }
    const state = (PAD_DEPOSIT_STATES as readonly unknown[]).includes(row.state)
      ? row.state
      : "unknown";
    return {
      ...row,
      state,
      refundable: row.refundable === true && isPadDepositRefundable(state),
    };
  });
}

export function confirmedPadRefund(
  receipt: PadRefundReceipt | undefined,
  deposit: PadDeposit,
): boolean {
  return (
    receipt?.reservationId === deposit.id &&
    receipt.state === "refunded" &&
    receipt.operationStatus === "succeeded" &&
    typeof receipt.refundId === "string" &&
    !!receipt.refundId &&
    typeof receipt.providerRefundId === "string" &&
    !!receipt.providerRefundId &&
    receipt.amountCents === deposit.amountCents &&
    receipt.currency === deposit.currency &&
    typeof receipt.confirmedAt === "string"
  );
}
