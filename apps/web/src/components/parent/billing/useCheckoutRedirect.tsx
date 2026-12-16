"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/primitives/Button";
import { Modal } from "@/components/primitives/Modal";
import type { UnappliedDiscount } from "@/lib/api/wire/plan-checkout";

type Review = { checkoutUrl: string; discount: UnappliedDiscount };

/**
 * A successful POST can return a full-price session. Keep that URL in memory
 * until the parent decides. Continuing uses the same session, never a new POST.
 */
export function useCheckoutRedirect(
  learnerId: string,
  tenantId: string | undefined,
  reset: () => void,
  beforeRedirect?: () => void,
) {
  const t = useTranslations("billing.checkout.unapplied");
  const [review, setReview] = React.useState<Review | null>(null);
  const generation = React.useRef(0);

  // A response or an open decision belongs to just one learner and tenant.
  React.useEffect(() => {
    setReview(null);
    reset();
    return () => { generation.current++; };
  }, [learnerId, tenantId, reset]);

  function redirect(checkoutUrl: string) {
    setReview(null);
    beforeRedirect?.();
    window.location.assign(checkoutUrl);
  }

  function begin() {
    const request = ++generation.current;
    return (checkoutUrl: string, discount?: UnappliedDiscount) => {
      if (request !== generation.current) return;
      if (discount) setReview({ checkoutUrl, discount });
      else redirect(checkoutUrl);
    };
  }

  function cancel() {
    setReview(null);
    reset();
  }

  const dialog = review && (
    <Modal
      role="alertdialog"
      open
      hideClose
      onClose={cancel}
      title={t("title")}
      description={
        <>
          {review.discount.code && <bdi className="mb-2 block font-bold">{review.discount.code}</bdi>}
          {review.discount.reason === "checkout_already_in_progress" ? t("inProgress") : t("other")}
          <strong className="mt-2 block">{t("fullPrice")}</strong>
        </>
      }
      footer={
        <>
          <Button type="button" fullWidth onClick={cancel}>{t("cancel")}</Button>
          <Button type="button" fullWidth variant="secondary" onClick={() => redirect(review.checkoutUrl)}>
            {t("continue")}
          </Button>
        </>
      }
    />
  );
  return { begin, dialog };
}
