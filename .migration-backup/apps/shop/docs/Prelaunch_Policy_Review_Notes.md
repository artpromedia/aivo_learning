# Prelaunch policy review notes

The website now contains complete draft delivery, returns/refunds, shop privacy, store terms, product guidance, school ordering, order/payment FAQs, and support copy. These drafts replace the previous "published before launch" placeholders. They are visibly marked as proposed and not yet in effect.

## Business details verified from the repository

Source: artpromedia/AIVO-LEARNING-ENTERPRISE-READY, apps/help-center/src/lib/site.ts, blob 10b987f78bd70fb8dfa5fca5b2a174dda990f340.

- Seller: Aivo AI Learning Technologies Inc.
- Order and product support: support@aivolearning.com
- Privacy contact: privacy@aivolearning.com
- Main site: https://aivolearning.com
- Main privacy policy: https://aivolearning.com/privacy
- Main platform terms: https://aivolearning.com/terms
- Legal contact legal@aivolearning.com is also present in the repository's legal content.

The shop notice is specific to commerce. It does not replace or copy the learning platform's full privacy policy or subscription terms.

## Concrete commercial terms proposed for review

| Decision | Proposed draft |
| --- | --- |
| Launch geography | United States; other destinations individually confirmed before payment |
| Dispatch target for stocked items | 2–3 business days after payment/order checks |
| Standard delivery estimate | 3–7 business days after dispatch, unless a product/checkout/quote states otherwise |
| Change-of-mind request window | 30 calendar days from delivery |
| Authorised return shipment | Within 14 calendar days of authorisation |
| Eligible condition | Clean, complete, resale condition; brief indoor garment fit check allowed |
| Used consumables/personalisation | Excluded from change-of-mind returns, with fault rights preserved |
| Change-of-mind return delivery | Buyer pays; original delivery normally not refunded except as required |
| Restocking fee | None for an eligible standard retail return |
| Accepted fault, damage, wrong item | Appropriate remedy and reasonable return delivery covered |
| Refund service target | Issue within 5 business days after return inspection |
| Bank/card credit estimate | A further 5–10 business days, depending on provider |
| Order-delay/cancellation refunds | Prompt applicable refund; not conditional on return/inspection |
| Support response target | Within 2 business days, weekdays excluding public holidays |
| School discounts, PO, credit terms | Written quote only; no percentage, net-payment period, or minimum invented |
| Warranty | Product-specific documentation and applicable rights; no duration invented |

These are editorial proposals, not verified warehouse, carrier, banking, or customer-service performance. Validate them with the operations team and applicable legal requirements before making them effective. The 30-day return window is a proposed commercial choice, not a claimed universal statutory minimum.

The return address is deliberately supplied with an authorised return. Confirm the operational routing and mailbox coverage; no fictitious street address appears in the draft.

## Privacy accuracy

The notice distinguishes the current preview from future live ordering. It describes the browser-local bag, the clear-bag control, future Stripe-hosted order/payment collection, shop order records, salted network rate-limit identifiers, hosting/access providers, and actual Google Fonts requests. The clear-bag action changes this browser's bag only; it does not cancel orders or erase transaction records.

The private preview uses ChatGPT sign-in. The intended public shop's deployment, providers, logs, data retention, rights process, subprocessors, and any future analytics need to match the notice at launch. Do not claim the store is exempt from children's privacy rules simply because the intended purchaser is an adult.

## Source guidance consulted

- FTC: [Selling on the Internet: Prompt Delivery Rules](https://www.ftc.gov/business-guidance/resources/selling-internet-prompt-delivery-rules)
- FTC: [Business Guide to the Mail, Internet, or Telephone Order Merchandise Rule](https://www.ftc.gov/business-guidance/resources/business-guide-ftcs-mail-internet-or-telephone-order-merchandise-rule)
- FTC: [Complying with COPPA: Frequently Asked Questions](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions)

The delivery-delay wording provides a revised position and a choice to consent or cancel/refund, rather than an indefinite shipping-delay disclaimer. No assertion of regulatory certification or legal sufficiency is made.

## Files and launch updates

- Customer copy: src/lib/shop-policies.ts
- Full editable export: docs/AIVO_Shop_Prelaunch_Policies.md
- Overview: /help/
- Dedicated policies: /policies/delivery/, /policies/returns/, /policies/privacy/, /policies/terms/
- Product accordions, cart, checkout, footer, and order-help copy point to these policies.
- Regenerate the Markdown export with node scripts/export-prelaunch-copy.mjs after changing the source.
- Before real sales, approve/revise the proposals, set a real effective date, update the visible draft/prelaunch notices, validate fulfilment and support operations, and reconcile final product data and runtime payment configuration. No live selling or legal agreement was activated by this copy update.
