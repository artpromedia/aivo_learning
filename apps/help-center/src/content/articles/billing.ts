import { defineArticle } from "../define";
import { h2, p, ul, ol, steps, note, tip, warn, privacy, table } from "../blocks";
import { PLAN_REGISTRY, TUTOR_COUNT, getAddOn } from "../registry";

const CAT = "billing-plans";

// Plan comparison generated FROM the canonical plan registry snapshot.
function tutorCell(p: (typeof PLAN_REGISTRY)[number]): string {
  if (p.includesAllTutors) return `All ${TUTOR_COUNT} tutors`;
  if (p.tutorAccess === "selected") return "Your chosen subjects";
  return "Starter set";
}
function trialCell(p: (typeof PLAN_REGISTRY)[number]): string {
  if (p.id === "free") return "Free to use — no card";
  if (p.familyTrialDays > 0) {
    return `${p.familyTrialDays}-day family trial (no card; non-renewing)`;
  }
  if (p.trialDays > 0) {
    return p.trialCardRequired
      ? `${p.trialDays}-day free trial (card required)`
      : `${p.trialDays}-day free trial (no card required)`;
  }
  return "By contract";
}
const planRows = PLAN_REGISTRY.map((p) => [p.name, p.priceLabel, tutorCell(p), trialCell(p)]);

const [FREE, PRO, PREMIUM, ENTERPRISE] = PLAN_REGISTRY;

// The Aivo Focus add-on — all facts (price, trial, eligibility) come from the
// registry snapshot, which the drift gate pins to ADDON_CATALOG.
const FOCUS = getAddOn("focus");

export const billingArticles = [
  defineArticle({
    slug: "plans-and-entitlements",
    title: "Aivo plans and what's included",
    summary: "Aivo has four plans — Free, Pro, Premium, and Enterprise. Here's exactly what each includes.",
    categoryId: CAT,
    subcategoryId: "plans",
    audiences: ["parent", "district_admin", "public"],
    productAreas: ["billing"],
    tags: ["plans", "pricing", "free", "pro", "premium", "enterprise", "how do aivo free pro premium and enterprise differ", "entitlements", "what's included"],
    related: ["free-plan", "aivo-pro", "aivo-premium", "enterprise-sponsorship", "trial-policy", "aivo-focus-add-on"],
    blocks: [
      p(`Aivo has **four plans**: **${FREE.name}**, **${PRO.name}**, **${PREMIUM.name}**, and **${ENTERPRISE.name}**. This table is generated from the current plan registry, so it matches what you'll see at checkout. For current prices, see the [pricing page](pricing).`),
      table(["Plan", "Price", "Tutors", "Trial"], planRows),
      note(`Eligible households can start an optional **${PRO.familyTrialDays}-day free family trial** of ${PRO.name} or ${PREMIUM.name} for one learner — **no card is required and the trial does not auto-renew**. After ${PRO.familyTrialDays} days, the learner returns to ${FREE.name} unless you choose a separate paid subscription. ${FREE.name} never needs a card. ${PREMIUM.name} and ${ENTERPRISE.name} include all ${TUTOR_COUNT} tutors; ${FREE.name} and ${PRO.name} include a subset.`, "Trials & tutor access"),
      h2(FREE.name),
      ul(...FREE.features),
      h2(PRO.name),
      ul(...PRO.features),
      h2(PREMIUM.name),
      ul(...PREMIUM.features),
      h2(ENTERPRISE.name),
      ul(...ENTERPRISE.features),
      p("Next: read about the [Free plan](article:free-plan), [Aivo Pro](article:aivo-pro), [Aivo Premium](article:aivo-premium), the [Trial policy](article:trial-policy), or [Contact Sales](article:contact-sales) for Enterprise."),
    ],
  }),

  defineArticle({
    slug: "free-plan",
    title: "Aivo Free",
    summary: "Start at no cost with a weekly usage allowance and a starter set of tutors.",
    categoryId: CAT,
    subcategoryId: "plans",
    audiences: ["parent", "public"],
    productAreas: ["billing", "tutors"],
    tags: ["free", "free plan", "no cost", "weekly usage", "starter", "free-plan weekly usage"],
    related: ["free-plan-usage-limits", "aivo-pro", "plans-and-entitlements", "request-an-upgrade"],
    blocks: [
      p(`**${FREE.name}** lets you start learning at no cost — no credit card needed.`),
      ul(...FREE.features),
      h2("Weekly usage"),
      p("The Free plan includes a **weekly usage allowance**. When you reach it, learning pauses until the allowance resets — or you can upgrade for more. See [Usage and weekly limits](article:free-plan-usage-limits)."),
      tip("Ready for more tutors, subjects, or learning time? See [Aivo Pro](article:aivo-pro) and [Aivo Premium](article:aivo-premium), or [request an upgrade](article:request-an-upgrade)."),
    ],
  }),

  defineArticle({
    slug: "aivo-pro",
    title: "Aivo Pro",
    summary: "More learning time and your choice of additional subjects, with an optional non-renewing 30-day family trial and no card required.",
    categoryId: CAT,
    subcategoryId: "plans",
    audiences: ["parent", "public"],
    productAreas: ["billing", "tutors"],
    tags: ["pro", "aivo pro", "additional subjects", "pro additional-subject selection", "upgrade"],
    related: ["aivo-premium", "free-plan", "trial-policy", "pro-additional-subject-selection"],
    blocks: [
      p(`**${PRO.name}** builds on Free with more usage and your **choice of additional subjects**.`),
      ul(...PRO.features),
      h2("Choosing your subjects"),
      p("Pro lets you select additional subjects beyond the Free starter set — see [Choosing Pro subjects](article:pro-additional-subject-selection). Want every subject and tutor instead? See [Aivo Premium](article:aivo-premium)."),
      note(`Eligible households can try Pro free for **${PRO.familyTrialDays} days** for one learner — **no card required, does not auto-renew** — see [Trial policy](article:trial-policy).`),
    ],
  }),

  defineArticle({
    slug: "pro-additional-subject-selection",
    title: "Choosing Pro subjects",
    summary: "How to pick the additional subjects included with Aivo Pro.",
    categoryId: CAT,
    subcategoryId: "plans",
    audiences: ["parent"],
    productAreas: ["billing", "tutors"],
    tags: ["pro subjects", "additional subject selection", "choose subjects", "pro"],
    related: ["aivo-pro", "aivo-premium", "tutor-and-subject-mapping"],
    blocks: [
      p("With Aivo Pro you choose the additional subjects your learner gets beyond the Free starter set."),
      steps(
        { title: "Open billing", text: "From the dashboard, go to **Billing** and select **Manage subjects**." },
        { title: "Pick your subjects", text: "Choose the subjects to include. Each maps to a tutor — see [Tutor and subject mapping](article:tutor-and-subject-mapping)." },
        { title: "Save", text: "Your selection applies right away." },
      ),
      tip("Want all 14 tutors and every subject without choosing? That's [Aivo Premium](article:aivo-premium)."),
    ],
  }),

  defineArticle({
    slug: "aivo-premium",
    title: "Aivo Premium",
    summary: "Full access to all 14 tutors and every subject, with an optional non-renewing 30-day family trial and no card required.",
    categoryId: CAT,
    subcategoryId: "plans",
    audiences: ["parent", "public"],
    productAreas: ["billing", "tutors"],
    tags: ["premium", "aivo premium", "all tutors", "premium tutor access", "unlock all"],
    related: ["aivo-pro", "plans-and-entitlements", "trial-policy", "request-an-upgrade"],
    blocks: [
      p(`**${PREMIUM.name}** unlocks everything: **all ${TUTOR_COUNT} tutors** and every subject (Premium tutor access).`),
      ul(...PREMIUM.features),
      note(`Eligible households can try Premium free for **${PREMIUM.familyTrialDays} days** for one learner — **no card required, does not auto-renew** — see [Trial policy](article:trial-policy).`),
      p(`See the full tutor lineup in [Overview of all ${TUTOR_COUNT} tutors](article:overview-of-all-14-tutors).`),
    ],
  }),

  defineArticle({
    slug: "what-each-plan-includes",
    title: "What each plan includes",
    summary: "A side-by-side of Free, Pro, Premium, and Enterprise entitlements.",
    categoryId: CAT,
    subcategoryId: "plans",
    audiences: ["parent", "public"],
    productAreas: ["billing", "tutors"],
    tags: ["compare plans", "entitlements", "included", "free vs pro vs premium"],
    related: ["plans-and-entitlements", "free-plan", "aivo-pro", "aivo-premium"],
    blocks: [
      p("Here's what each plan includes at a glance. For current prices, see the [pricing page](pricing)."),
      table(["Plan", "Price", "Tutors", "Trial"], planRows),
      note(`All paid plans share the personalized Virtual Brain and parent dashboard. The differences are tutor/subject access, usage, and price.`),
    ],
  }),

  defineArticle({
    slug: "per-learner-subscriptions",
    title: "Per-learner subscriptions",
    summary: "How billing works when you have more than one child.",
    categoryId: CAT,
    subcategoryId: "plans",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["per learner", "per child", "multiple children", "siblings", "billing"],
    related: ["plans-and-entitlements", "managing-multiple-learners", "upgrading"],
    blocks: [
      p("Each learner you add has their own plan and their own progress and Virtual Brain. You can mix plans across your children — for example, one on Free and another on Premium."),
      ul(
        "Add or remove learners as your family's needs change.",
        "Each learner's plan is billed independently; your invoice itemizes each line.",
        "For current prices, see the [pricing page](pricing).",
      ),
      tip("Schools and districts use sponsored seats instead of per-child billing — see [Enterprise sponsorship](article:enterprise-sponsorship)."),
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
    tags: ["enterprise", "sponsorship", "district", "school", "seats", "sponsored"],
    related: ["plans-and-entitlements", "seat-and-license-management", "contact-sales"],
    blocks: [
      p(`Under **${ENTERPRISE.name}**, a school or district **sponsors** learners. Seats are billed by contract, and admins provision learner accounts and invite parents.`),
      ul(
        "Families invited by a sponsoring organization don't need their own paid plan.",
        `Sponsored learners get all ${TUTOR_COUNT} tutors, like Premium.`,
        "Admins manage seats and licenses centrally.",
      ),
      p("For pricing and setup, [Contact Sales](article:contact-sales). Admins: see [Seat and license management](article:seat-and-license-management)."),
    ],
  }),

  defineArticle({
    slug: "aivo-focus-add-on",
    title: "Aivo Focus add-on",
    summary: "An optional per-learner add-on for distraction-free Aivo learning — what it does, what it costs, and how it works on each device.",
    categoryId: CAT,
    subcategoryId: "plans",
    audiences: ["parent", "district_admin", "public"],
    productAreas: ["billing", "family", "mobile"],
    tags: ["focus", "aivo focus", "add-on", "addon", "focus mode", "distraction free", "device lock", "screen pinning", "screen time", "aivo pad"],
    related: ["plans-and-entitlements", "per-learner-subscriptions", "cancellation", "enterprise-sponsorship"],
    blocks: [
      p(`**${FOCUS.name}** (${FOCUS.priceLabel}) is an optional add-on for **distraction-free Aivo learning**. During a Focus session, your learner's Aivo lesson, homework, or quiz stays front and center on their device. It is an independent per-learner subscription: it works alongside ${FREE.name}, ${PRO.name}, and ${PREMIUM.name}, and it **never changes learning content** — no tutors, subjects, or minutes are added or removed. It is not a general parental-control app.`),
      ul(...FOCUS.features),
      h2("What Focus protects — honestly"),
      p("Protection depends on the device, and Aivo always tells you which level a device really has:"),
      ul(
        "**Aivo Pad and school-managed Android devices** can fully lock to Aivo during a session — the strongest level.",
        "**Standard Android devices** pin the Aivo app — a strong helper, not a full lock: your child can exit with the device's own unlock.",
        "**iPhone and iPad** shield the apps you choose using Apple's Screen Time tools; the apps you pick stay private on the device (Aivo only sees counts, never app names).",
        "**Everywhere else**, Focus Guard protects the Aivo app itself — other apps on the device stay open.",
      ),
      note("We only say “locked” when a device is verifiably locked. Emergency exit, breaks, read-aloud, and accessibility tools are never blocked by Focus."),
      h2("Devices and the Aivo Pad"),
      p("One Focus subscription covers the learner's **linked personal devices**. The Aivo Pad is on a waitlist and is not yet shipping; when it ships, it is planned to include Focus on the Pad at no extra charge, so a subscription would only be needed for the learner's other devices."),
      h2("Billing and cancellation"),
      ul(
        `Focus is priced **per learner** (${FOCUS.priceLabel}) — each learner's Focus is their own subscription, just like base plans.`,
        "There is **no free trial** — Focus starts right away.",
        "**Cancel anytime from Billing** — cancelling Focus keeps access until the end of the paid period and never changes the learner's base plan; cancelling the base plan doesn't cancel Focus either.",
        "Bought it on the App Store or Google Play? Manage and cancel it there, according to that store's rules (store prices are localized and may vary by region).",
        "Schools and districts can include Focus by contract under Enterprise — sponsored families don't purchase it. See [Enterprise sponsorship](article:enterprise-sponsorship).",
      ),
      tip("Focus is supportive by design: blocked taps invite your child to finish or ask an adult — never punitive language, and your child's learning plan is exactly the same with or without it."),
    ],
  }),

  defineArticle({
    slug: "start-checkout",
    title: "Starting checkout",
    summary: "Start on Free with no card, try Pro or Premium free for 30 days with no card required, or subscribe separately.",
    categoryId: CAT,
    subcategoryId: "checkout",
    audiences: ["parent", "public"],
    productAreas: ["billing"],
    tags: ["checkout", "subscribe", "start", "buy", "free", "trial"],
    related: ["trial-policy", "payment-methods", "plans-and-entitlements"],
    blocks: [
      p(`You can start on **Free** with no credit card, start an optional **${PRO.familyTrialDays}-day free family trial** of Pro or Premium for one learner (eligible households; no card required; does not auto-renew), or choose a separate paid subscription.`),
      steps(
        { title: "Choose a plan", text: "Pick Free, Pro, or Premium — see [plans and what's included](article:plans-and-entitlements)." },
        { title: "Add your learner(s)", text: "Confirm who you're setting up. You can mix plans across children." },
        { title: "Start", text: `Free starts immediately with no card. The optional ${PRO.familyTrialDays}-day family trial requires no card and returns the learner to Free after ${PRO.familyTrialDays} days unless you choose a separate paid subscription.` },
      ),
      note("Read the [Trial policy](article:trial-policy) so you know how the 30-day family trial works and when paid subscriptions begin."),
    ],
  }),

  defineArticle({
    slug: "trial-policy",
    title: "Trial policy",
    summary: "Eligible households can start one non-renewing 30-day free trial of Pro or Premium for one learner — no card required.",
    categoryId: CAT,
    subcategoryId: "checkout",
    audiences: ["parent", "public"],
    productAreas: ["billing"],
    tags: ["trial", "free trial", "30 day", "credit card", "no card", "when am i charged"],
    related: ["start-checkout", "cancellation", "free-plan"],
    blocks: [
      p(`Eligible households can start an optional **${PRO.familyTrialDays}-day free family trial** of ${PRO.name} or ${PREMIUM.name} for one learner. **No card is required to start the trial, and it does not auto-renew.**`),
      ul(
        `The family trial lasts ${PRO.familyTrialDays} days from when the primary parent starts it.`,
        "Eligibility is one family trial for one learner per eligible household.",
        "No payment method is collected to start the trial, and nothing is charged during or after the trial.",
        `After ${PRO.familyTrialDays} days, the learner returns to ${FREE.name} automatically unless you choose a separate paid subscription.`,
        "If you choose a separate paid subscription during the trial, paid coverage applies immediately for that learner.",
        "Prefer no trial or payment at all? The [Free plan](article:free-plan) never requires a card and has no time limit (it includes a weekly usage allowance).",
      ),
      tip("Not sure when your trial ends? Check the learner's plan status in Billing — the exact end date and time are shown there."),
    ],
  }),

  defineArticle({
    slug: "payment-methods",
    title: "Payment methods",
    summary: "Which payment methods Aivo accepts and how they're handled.",
    categoryId: CAT,
    subcategoryId: "checkout",
    audiences: ["parent"],
    productAreas: ["billing", "security"],
    tags: ["payment", "card", "payment method", "pay"],
    related: ["update-payment-information", "failed-payments", "start-checkout"],
    blocks: [
      p("When you move to a paid plan, Aivo accepts major payment methods through a secure, PCI-compliant payment processor. Aivo never stores your full card number. (The Free plan never needs a payment method; paid-plan trials start without a card, and nothing is charged during the trial.)"),
      privacy("Card details are handled by the payment processor, not stored by Aivo. We keep only what's needed to manage your subscription (such as the last four digits and billing status)."),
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
      p("Invoices and receipts for paid plans are available in your billing area."),
      ul(
        "Download a receipt for any past charge.",
        "Invoices itemize each learner line (per-learner plans) or contract terms (Enterprise).",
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
      p("If a payment fails on a paid plan, your subscription may move to a past-due state and access can drop (often back to Free-level) until it's resolved."),
      steps(
        { title: "Update your payment method", text: "Add a valid card — see [Updating payment information](article:update-payment-information)." },
        { title: "Retry the charge", text: "Aivo retries automatically; you can also retry from billing." },
      ),
      tip("Access should restore shortly after a successful payment. If a tutor is still locked, see [Billing status mismatch](article:billing-status-mismatch)."),
    ],
  }),

  defineArticle({
    slug: "upgrading",
    title: "Upgrading",
    summary: "Move from Free to Pro or Premium, or add learners.",
    categoryId: CAT,
    subcategoryId: "manage",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["upgrade", "how do i request an upgrade", "free to premium", "more access"],
    related: ["request-an-upgrade", "per-learner-subscriptions", "downgrading"],
    blocks: [
      p("Upgrading unlocks more — from Free to Pro (more usage + chosen subjects) or Premium (all tutors), or adding another learner."),
      ul(
        "Free → Pro or Premium for more tutors, subjects, and usage.",
        "Pro → Premium to unlock all 14 tutors.",
        "Add a learner to extend access to another child.",
        "Schools/districts: talk to [Sales](article:contact-sales) about Enterprise.",
      ),
      p("Step-by-step in [Requesting an upgrade](article:request-an-upgrade)."),
    ],
  }),

  defineArticle({
    slug: "request-an-upgrade",
    title: "Requesting an upgrade",
    summary: "Step-by-step: change your plan to unlock more access.",
    categoryId: CAT,
    subcategoryId: "manage",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["request upgrade", "upgrade", "how do i request an upgrade", "unlock"],
    related: ["upgrading", "ask-a-parent-to-upgrade", "aivo-premium"],
    blocks: [
      steps(
        { title: "Open billing", text: "From the dashboard, go to **Billing**." },
        { title: "Choose a plan", text: `Pick Pro or Premium (or add a learner). Eligible households can start an optional ${PRO.familyTrialDays}-day family trial for one learner with no card required, or subscribe directly.` },
        { title: "Confirm", text: "Access updates immediately." },
      ),
      note("If your learner asked you to unlock something, you'll see their request here. Learners can send one via [Asking a parent to upgrade](article:ask-a-parent-to-upgrade)."),
    ],
  }),

  defineArticle({
    slug: "downgrading",
    title: "Downgrading",
    summary: "Move to a lower plan or back to Free, or remove a learner.",
    categoryId: CAT,
    subcategoryId: "manage",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["downgrade", "back to free", "remove learner", "reduce", "lower plan"],
    related: ["cancellation", "per-learner-subscriptions", "refund-policy"],
    blocks: [
      p("You can move a learner to a lower plan (including back to Free) or remove a learner you no longer need."),
      ul(
        "Downgrading takes effect at the end of the current billing period.",
        "Moving to Free keeps the account active with a weekly usage allowance.",
        "Removing a learner stops future billing for that line.",
      ),
      note("Want to keep everything but stop paying? Consider downgrading to [Free](article:free-plan) instead of canceling."),
    ],
  }),

  defineArticle({
    slug: "cancellation",
    title: "Cancellation",
    summary: "How to cancel a paid plan, when access ends, and what happens to your data.",
    categoryId: CAT,
    subcategoryId: "manage",
    audiences: ["parent"],
    productAreas: ["billing", "privacy"],
    tags: ["cancel", "cancel subscription", "cancel plan", "stop billing", "end subscription"],
    related: ["resuming-a-subscription", "refund-policy", "account-deletion", "free-plan"],
    blocks: [
      steps(
        { title: "Open billing", text: "From the dashboard, go to **Billing**." },
        { title: "Cancel the paid plan", text: "Choose **Cancel** and confirm." },
      ),
      ul(
        "You keep paid access until the end of the current billing period, then move to Free.",
        "You won't be charged again after cancellation.",
        "Canceling billing is not the same as deleting data — see [Account deletion](article:account-deletion).",
      ),
      tip("Changed your mind? You can [resume your subscription](article:resuming-a-subscription)."),
    ],
  }),

  defineArticle({
    slug: "resuming-a-subscription",
    title: "Resuming a subscription",
    summary: "Reactivate a canceled paid plan and restore access.",
    categoryId: CAT,
    subcategoryId: "manage",
    audiences: ["parent"],
    productAreas: ["billing"],
    tags: ["resume", "reactivate", "restart", "restore subscription"],
    related: ["cancellation", "request-an-upgrade", "failed-payments"],
    blocks: [
      steps(
        { title: "Open billing", text: "From the dashboard, go to **Billing**." },
        { title: "Resume", text: "Choose **Resume** and confirm your plan and payment method." },
      ),
      note("Your learner's profile and progress are retained on Free while a paid plan is canceled, so resuming picks up where you left off."),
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
        `The optional ${PRO.familyTrialDays}-day family trial lets eligible households try Pro or Premium for one learner before any charge — no card is required and it does not auto-renew — see [Trial policy](article:trial-policy).`,
      ),
      note("Specific refund eligibility follows current Aivo policy and your local consumer protections. [Contact Support](contact) for your situation."),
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
      p("If you have a valid coupon or promotional code, enter it during checkout for a paid plan."),
      steps(
        { title: "Start checkout", text: "Begin a Pro or Premium subscription." },
        { title: "Enter your code", text: "Add the code in the promo field; the discount applies if it's valid and eligible." },
      ),
      note("A code may have eligibility rules or an expiry. If it won't apply, double-check the terms or [contact support](contact)."),
    ],
  }),

  defineArticle({
    slug: "contact-sales",
    title: "Contact Sales",
    summary: "Reach the Aivo sales team for Enterprise and district pricing.",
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
