import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn, privacy, table } from "../blocks";
import { PLAN_REGISTRY, TUTOR_COUNT } from "../registry";

const CAT = "billing-plans";

// Plan comparison generated FROM the canonical plan registry snapshot
// (drift-gated against @aivo/billing-entitlements + billing-svc PLAN_CATALOG).
const planRows = PLAN_REGISTRY.map((plan) => [
  plan.name,
  plan.priceLabel,
  plan.includesAllTutors ? `All ${TUTOR_COUNT} tutors` : "Some tutors",
  plan.trialDays > 0 ? `${plan.trialDays}-day trial (card required)` : "No trial (contract)",
]);

export const billingArticles = [
  defineArticle({
    slug: "plans-and-entitlements",
    title: "AIVO plans and what's included",
    summary: "AIVO has two plans — Family and Enterprise. Here's exactly what each includes.",
    categoryId: CAT,
    subcategoryId: "plans",
    audiences: ["parent", "district_admin", "public"],
    productAreas: ["billing"],
    tags: ["plans", "pricing", "family", "enterprise", "free", "pro", "premium", "how do aivo free pro premium and enterprise differ", "entitlements", "what's included"],
    related: ["per-learner-subscriptions", "start-checkout", "trial-policy", "enterprise-sponsorship"],
    blocks: [
      p("AIVO has **two customer-facing plans**: **Family** (for parents and homeschool families) and **Enterprise** (for schools and districts). This is generated from the current plan registry, so it matches what you'll actually see at checkout."),
      note(`There is no separate "Free", "Pro", or "Premium" tier. Both current plans include all ${TUTOR_COUNT} AI tutors and the full Virtual Brain — the difference is how you buy and manage them, not which tutors you get.`, "About “Free / Pro / Premium”"),
      table(["Plan", "Price", "Tutors", "Trial"], planRows),
      h2("Family"),
      ul(...PLAN_REGISTRY[0].features),
      h2("Enterprise"),
      ul(...PLAN_REGISTRY[1].features),
      p("Next: [Start checkout](article:start-checkout), read the [Trial policy](article:trial-policy), or [Contact Sales](article:contact-sales) for Enterprise."),
    ],
  }),

  defineArticle({
    slug: "per-learner-subscriptions",
    title: "Per-learner subscriptions",
    summary: "How Family billing works when you have more than one child.",
    categoryId: CAT,
    subcategoryId: "plans",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["per learner", "per child", "multiple children", "siblings", "billing"],
    related: ["plans-and-entitlements", "managing-multiple-learners", "upgrading"],
    blocks: [
      p(`The Family plan is billed **per child** at ${PLAN_REGISTRY[0].priceLabel}. Each learner you add is its own subscription line, and each includes all ${TUTOR_COUNT} tutors.`),
      ul(
        "Add or remove learners as your family's needs change.",
        "Each learner has independent progress and a Virtual Brain.",
        "Your invoice itemizes each learner line.",
      ),
      tip("Schools and districts use pooled seats instead of per-child billing — see [Enterprise sponsorship](article:enterprise-sponsorship)."),
    ],
  }),

  defineArticle({
    slug: "what-the-family-plan-includes",
    title: "What the Family plan includes",
    summary: "The full Family entitlement: all tutors, the Virtual Brain, and the parent dashboard.",
    categoryId: CAT,
    subcategoryId: "plans",
    audiences: ["parent", "public"],
    productAreas: ["billing", "tutors"],
    tags: ["family plan", "included", "entitlements", "all tutors"],
    related: ["plans-and-entitlements", "per-learner-subscriptions", "trial-policy"],
    blocks: [
      p("The Family plan is all-access for each subscribed learner."),
      ul(...PLAN_REGISTRY[0].features),
      note(`All ${TUTOR_COUNT} tutors are included — there are no separate tutor or subject add-ons to buy.`),
    ],
  }),

  defineArticle({
    slug: "enterprise-sponsorship",
    title: "Enterprise sponsorship",
    summary: "How schools and districts sponsor learners under an Enterprise contract.",
    categoryId: CAT,
    subcategoryId: "plans",
    audiences: ["district_admin", "school_admin", "parent"],
    productAreas: ["billing", "districts"],
    tags: ["enterprise", "sponsorship", "district", "school", "seats", "pooled"],
    related: ["plans-and-entitlements", "seat-and-license-management", "contact-sales"],
    blocks: [
      p("Under Enterprise, a school or district **sponsors** learners. Seats are pooled and billed by contract, and admins provision learner accounts and invite parents."),
      ul(
        "Families invited by a sponsoring organization don't need a Family subscription.",
        `Sponsored learners get all ${TUTOR_COUNT} tutors, just like Family.`,
        "Admins manage seats and licenses centrally.",
      ),
      p("For pricing and setup, [Contact Sales](article:contact-sales). Admins: see [Seat and license management](article:seat-and-license-management)."),
    ],
  }),

  defineArticle({
    slug: "start-checkout",
    title: "Starting checkout",
    summary: "Begin a Family subscription and start your trial.",
    categoryId: CAT,
    subcategoryId: "checkout",
    audiences: ["parent", "public"],
    productAreas: ["billing"],
    tags: ["checkout", "subscribe", "start subscription", "buy", "payment"],
    related: ["trial-policy", "payment-methods", "plans-and-entitlements"],
    blocks: [
      steps(
        { title: "Choose Family", text: "From pricing or your dashboard, select the Family plan." },
        { title: "Add your learner(s)", text: "Billing is per child; confirm who you're subscribing." },
        { title: "Enter payment details", text: "A payment method is required to start the trial; you won't be charged until the trial ends." },
        { title: "Confirm", text: "Start your subscription. Access unlocks immediately." },
      ),
      note("Read the [Trial policy](article:trial-policy) before you start so you know exactly when billing begins."),
    ],
  }),

  defineArticle({
    slug: "trial-policy",
    title: "Trial policy",
    summary: "How the Family trial works — including that a payment method is required.",
    categoryId: CAT,
    subcategoryId: "checkout",
    audiences: ["parent", "public"],
    productAreas: ["billing"],
    tags: ["trial", "free trial", "30 day", "credit card", "card required", "no credit card"],
    related: ["start-checkout", "cancellation", "payment-methods"],
    blocks: [
      p(`The Family plan includes a **${PLAN_REGISTRY[0].trialDays}-day free trial**. A **payment method is required** to start it, and you are **not charged until the trial ends**.`),
      warn("Some older materials said “no credit card required.” That is not how the current Family trial works — a card is required up front, though you won't be billed until the trial period is over.", "Correction"),
      ul(
        `The trial lasts ${PLAN_REGISTRY[0].trialDays} days from when you start.`,
        "Cancel anytime before it ends to avoid being charged — see [Cancellation](article:cancellation).",
        "Enterprise has no self-serve trial; it's a contract sale.",
      ),
      tip("Not sure when your trial ends? Check your subscription status on the dashboard."),
    ],
  }),

  defineArticle({
    slug: "payment-methods",
    title: "Payment methods",
    summary: "Which payment methods AIVO accepts and how they're handled.",
    categoryId: CAT,
    subcategoryId: "checkout",
    audiences: ["parent"],
    productAreas: ["billing", "security"],
    tags: ["payment", "card", "payment method", "pay"],
    related: ["update-payment-information", "failed-payments", "start-checkout"],
    blocks: [
      p("AIVO accepts major payment methods through a secure, PCI-compliant payment processor. AIVO never stores your full card number."),
      privacy("Card details are handled by the payment processor, not stored by AIVO. We keep only what's needed to manage your subscription (such as the last four digits and billing status)."),
      p("To change your card, see [Updating payment information](article:update-payment-information)."),
    ],
  }),

  defineArticle({
    slug: "update-payment-information",
    title: "Updating payment information",
    summary: "Change the card or payment method on your subscription.",
    categoryId: CAT,
    subcategoryId: "manage",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["update payment", "change card", "payment information", "new card"],
    related: ["payment-methods", "failed-payments", "invoices-and-receipts"],
    blocks: [
      steps(
        { title: "Open billing", text: "From the dashboard, go to **Billing**." },
        { title: "Update payment method", text: "Choose **Update payment method** and enter the new details." },
        { title: "Save", text: "Your next charge uses the updated method." },
      ),
      tip("If a recent payment failed, updating your card usually restores access right away — see [Failed payments](article:failed-payments)."),
    ],
  }),

  defineArticle({
    slug: "invoices-and-receipts",
    title: "Invoices and receipts",
    summary: "Find, download, and understand your invoices and receipts.",
    categoryId: CAT,
    subcategoryId: "billing-help",
    audiences: ["parent", "district_admin"],
    productAreas: ["billing"],
    tags: ["invoice", "receipt", "billing history", "download invoice"],
    related: ["update-payment-information", "refund-policy"],
    blocks: [
      p("Invoices and receipts are available in your billing area."),
      ul(
        "Download a receipt for any past charge.",
        "Invoices itemize each learner line (Family) or contract terms (Enterprise).",
      ),
      note("“Invoice” and “receipt” refer to the same billing records here — search either term to find them."),
    ],
  }),

  defineArticle({
    slug: "failed-payments",
    title: "Failed payments",
    summary: "What happens when a payment fails and how to restore access.",
    categoryId: CAT,
    subcategoryId: "manage",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["failed payment", "declined", "past due", "payment failed", "restore access"],
    related: ["update-payment-information", "billing-status-mismatch", "resuming-a-subscription"],
    blocks: [
      p("If a payment fails, your subscription may move to a past-due state and access can become limited until it's resolved."),
      steps(
        { title: "Update your payment method", text: "Add a valid card — see [Updating payment information](article:update-payment-information)." },
        { title: "Retry the charge", text: "AIVO retries automatically; you can also retry from billing." },
      ),
      tip("Access should restore shortly after a successful payment. If a tutor is still locked, see [Billing status mismatch](article:billing-status-mismatch)."),
    ],
  }),

  defineArticle({
    slug: "upgrading",
    title: "Upgrading",
    summary: "Add learners or move to a plan that fits a growing family.",
    categoryId: CAT,
    subcategoryId: "manage",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["upgrade", "how do i request an upgrade", "add learner", "more access"],
    related: ["request-an-upgrade", "per-learner-subscriptions", "downgrading"],
    blocks: [
      p("On the Family plan, “upgrading” usually means adding another learner or restoring access. Each learner already includes all tutors, so there's no higher tutor tier to buy."),
      ul(
        "Add a learner to extend access to another child.",
        "Restore a paused or canceled subscription — see [Resuming a subscription](article:resuming-a-subscription).",
        "Schools/districts: talk to [Sales](article:contact-sales) about Enterprise.",
      ),
      p("See the step-by-step in [Requesting an upgrade](article:request-an-upgrade)."),
    ],
  }),

  defineArticle({
    slug: "request-an-upgrade",
    title: "Requesting an upgrade",
    summary: "Step-by-step: change your subscription to unlock more access.",
    categoryId: CAT,
    subcategoryId: "manage",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["request upgrade", "upgrade", "how do i request an upgrade", "unlock"],
    related: ["upgrading", "ask-a-parent-to-upgrade", "per-learner-subscriptions"],
    blocks: [
      steps(
        { title: "Open billing", text: "From the dashboard, go to **Billing**." },
        { title: "Choose what to change", text: "Add a learner, or resume/restore a subscription." },
        { title: "Confirm", text: "Access updates immediately after the change is processed." },
      ),
      note("If your learner asked you to unlock something, you'll see their request here. Learners can send one via [Asking a parent to upgrade](article:ask-a-parent-to-upgrade)."),
    ],
  }),

  defineArticle({
    slug: "downgrading",
    title: "Downgrading",
    summary: "Reduce your subscription — for example, remove a learner.",
    categoryId: CAT,
    subcategoryId: "manage",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["downgrade", "remove learner", "reduce", "lower plan"],
    related: ["cancellation", "per-learner-subscriptions", "refund-policy"],
    blocks: [
      p("You can reduce your subscription, such as removing a learner you no longer need."),
      ul(
        "Removing a learner stops future billing for that line.",
        "The learner's access ends at the close of the current period unless you cancel immediately.",
      ),
      note("Want to keep the data but pause? Consider [Cancellation](article:cancellation) and [Resuming a subscription](article:resuming-a-subscription) instead."),
    ],
  }),

  defineArticle({
    slug: "cancellation",
    title: "Cancellation",
    summary: "How to cancel, when access ends, and what happens to your data.",
    categoryId: CAT,
    subcategoryId: "manage",
    audiences: ["parent"],
    productAreas: ["billing", "privacy"],
    tags: ["cancel", "cancel subscription", "cancel plan", "stop billing", "end subscription"],
    related: ["resuming-a-subscription", "refund-policy", "account-deletion"],
    blocks: [
      steps(
        { title: "Open billing", text: "From the dashboard, go to **Billing**." },
        { title: "Cancel the subscription", text: "Choose **Cancel** and confirm." },
      ),
      ul(
        "You keep access until the end of the current billing period.",
        "You won't be charged again after cancellation.",
        "Canceling billing is not the same as deleting data — see [Account deletion](article:account-deletion).",
      ),
      tip("Changed your mind? You can [resume a subscription](article:resuming-a-subscription)."),
    ],
  }),

  defineArticle({
    slug: "resuming-a-subscription",
    title: "Resuming a subscription",
    summary: "Reactivate a canceled or paused subscription and restore access.",
    categoryId: CAT,
    subcategoryId: "manage",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["resume", "reactivate", "restart", "restore subscription"],
    related: ["cancellation", "request-an-upgrade", "failed-payments"],
    blocks: [
      steps(
        { title: "Open billing", text: "From the dashboard, go to **Billing**." },
        { title: "Resume", text: "Choose **Resume** and confirm your payment method." },
      ),
      note("Your learner's profile and progress are retained while a subscription is paused or canceled, so resuming picks up where you left off."),
    ],
  }),

  defineArticle({
    slug: "refund-policy",
    title: "Refund policy",
    summary: "How refunds work and how to request one.",
    categoryId: CAT,
    subcategoryId: "billing-help",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["refund", "money back", "refund policy", "charge"],
    related: ["cancellation", "invoices-and-receipts", "contact-support"],
    blocks: [
      p("If you were charged in error or have a billing concern, contact support and we'll help."),
      ul(
        "Have your invoice or receipt handy — see [Invoices and receipts](article:invoices-and-receipts).",
        "The trial is designed so you can cancel before any charge — see [Trial policy](article:trial-policy).",
      ),
      note("Specific refund eligibility follows current AIVO policy and your local consumer protections. [Contact Support](contact) for your situation."),
    ],
  }),

  defineArticle({
    slug: "coupons-and-promotional-codes",
    title: "Coupons and promotional codes",
    summary: "How to apply a coupon or promo code at checkout.",
    categoryId: CAT,
    subcategoryId: "checkout",
    audiences: ["parent", "public"],
    productAreas: ["billing"],
    tags: ["coupon", "promo code", "discount", "promotional code"],
    related: ["start-checkout", "invoices-and-receipts"],
    blocks: [
      p("If you have a valid coupon or promotional code, enter it during checkout."),
      steps(
        { title: "Start checkout", text: "Begin a Family subscription." },
        { title: "Enter your code", text: "Add the code in the promo field; the discount applies if it's valid and eligible." },
      ),
      note("A code may have eligibility rules or an expiry. If it won't apply, double-check the terms or [contact support](contact)."),
    ],
  }),

  defineArticle({
    slug: "contact-sales",
    title: "Contact Sales",
    summary: "Reach the AIVO sales team for Enterprise and district pricing.",
    categoryId: CAT,
    subcategoryId: "billing-help",
    audiences: ["district_admin", "school_admin", "public"],
    productAreas: ["billing", "districts"],
    tags: ["contact sales", "sales", "enterprise pricing", "district pricing", "quote"],
    related: ["enterprise-sponsorship", "plans-and-entitlements", "district-onboarding"],
    blocks: [
      p("Enterprise is a contract sale, so pricing is tailored to your school or district. Our sales team can scope seats, rostering, SSO, and onboarding."),
      p("Use [Contact Support](contact) and choose the **Sales / Enterprise** topic, and the request routes to the right team."),
    ],
  }),
];
