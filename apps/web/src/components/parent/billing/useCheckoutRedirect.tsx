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
  const opener = React.useRef<HTMLButtonElement | null>(null);

  // A response or an open decision belongs to just one learner and tenant.
  React.useEffect(() => {
    setReview(null);
    reset();
    return () => {
      generation.current++;
      opener.current = null;
    };
  }, [learnerId, tenantId, reset]);

  // The busy button loses focus before Modal can remember it. Restore it
  // after dismissal, once React has enabled it and removed inertness.
  React.useEffect(() => {
    if (!review && opener.current) {
      if (document.activeElement === document.body) opener.current.focus();
      opener.current = null;
    }
  }, [review]);

  function redirect(checkoutUrl: string) {
    opener.current = null;
    setReview(null);
    beforeRedirect?.();
    window.location.assign(checkoutUrl);
  }

  function begin() {
    const request = ++generation.current;
    const trigger = document.activeElement;
    return (checkoutUrl: string, discount?: UnappliedDiscount) => {
      if (request !== generation.current) return;
      if (!discount) return redirect(checkoutUrl);
      opener.current = trigger instanceof HTMLButtonElement ? trigger : null;
      setReview({ checkoutUrl, discount });
    };
  }

  function cancel() {
    setReview(null);
    reset();
  }

  const dialog = review && (
    <Modal
      role="alertdialog"
      className="!max-w-md"
      open
      hideClose
      onClose={cancel}
      title={t("title")}
      description={
        <>
          {review.discount.code && (
            <span className="mb-2 block font-bold"><bdi>{review.discount.code}</bdi></span>
          )}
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
