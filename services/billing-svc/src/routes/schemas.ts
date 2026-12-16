/**
 * Per-route Fastify JSON Schema definitions for `billing-svc`.
 * See `services/learning-svc/src/routes/schemas.ts` for the 5.2 reference.
 */

const errorResponse = {
  type: "object",
  required: ["error"],
  additionalProperties: true,
  properties: { error: { type: "string" } },
} as const;

/**
 * X27: a PLATFORM_ADMIN / SUPPORT read of another tenant's billing whose
 * audit row (BILLING_SUPPORT_ACCESS_READ) cannot be written serves nothing
 * (lib/support-read.ts). Without a reason the read is the route's existing
 * 403, with code `admin_requires_reason`.
 */
const supportReadAuditRefusal = {
  type: "object",
  description: "A support read whose audit row could not be written; nothing is served.",
  required: ["error"],
  additionalProperties: true,
  properties: {
    error: { type: "string", enum: ["support_access_audit_failed"] },
    code: { type: "string", enum: ["support_access_audit_failed"] },
  },
} as const;

/**
 * 401 from a bearer-authenticated route (every `requireAuth` copy in
 * billing-svc): `code` names the refusal so callers branch on it, never on
 * the `error` text. `missing_bearer_token` when no bearer is sent,
 * `invalid_token` when it does not verify.
 */
const BEARER_REFUSAL_CODES = ["missing_bearer_token", "invalid_token"] as const;
const bearerRefusal = {
  type: "object",
  required: ["error", "code"],
  additionalProperties: true,
  properties: { error: { type: "string" }, code: { type: "string", enum: [...BEARER_REFUSAL_CODES] } },
} as const;
/** The same, for a route that also asks for a step-up grant (401 `step_up_required`). */
const bearerOrStepUpRefusal = {
  type: "object",
  required: ["error", "code"],
  additionalProperties: true,
  properties: {
    error: { type: "string" },
    code: { type: "string", enum: [...BEARER_REFUSAL_CODES, "step_up_required"] },
  },
} as const;

const passthroughObject = {
  type: "object",
  additionalProperties: true,
} as const;

const passthroughArray = {
  type: "array",
  items: passthroughObject,
} as const;

// ── plans / subscriptions / addons / invoices ────────────────────────────────

export const listPlansSchema = {
  tags: ["Billing"],
  operationId: "listBillingPlans",
  summary: "List subscription plans and add-ons",
  response: {
    200: {
      type: "object",
      required: ["plans", "addons"],
      additionalProperties: true,
      properties: {
        // The consumer offer ON SALE. Every plan in `plans` was built from
        // it; clients render this response rather than a bundled catalog.
        offerVersion: { type: "string" },
        // Household additional-learner discount ladder, served as
        // configuration (never embedded in clients). Preview-only: real
        // positions and prices are computed server-side.
        householdDiscountPolicy: {
          type: "object",
          additionalProperties: true,
          properties: {
            version: { type: "string" },
            tiers: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: true,
                properties: {
                  paidLearnerPositionFrom: { type: "integer" },
                  paidLearnerPositionTo: { type: ["integer", "null"] },
                  percentageOff: { type: "integer" },
                },
              },
            },
          },
        },
        plans: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "name", "price", "interval"],
            additionalProperties: true,
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              price: { type: "number" },
              amountCents: { type: ["integer", "null"] },
              currency: { type: ["string", "null"] },
              interval: { type: "string" },
              priceLabel: { type: "string" },
              trialDays: { type: "integer" },
              requiresPaymentMethodForTrial: { type: "boolean" },
              learnerLimit: { type: ["integer", "null"] },
              learnerMinimum: { type: "integer" },
              weeklyInstructionMinutes: { type: ["integer", "null"] },
              includedTutors: { type: "array", items: { type: "string" } },
              includedTutorCount: { type: ["integer", "string"] },
              selfServeCheckout: { type: "boolean" },
              // P12: true only when this plan's annual Stripe Price is
              // configured; clients offer the annual interval only then.
              annualCheckoutAvailable: { type: "boolean" },
              features: { type: "array", items: { type: "string" } },
              // ── offer-versioned fields (additive) ──────────────────────
              // The consumer offer this plan entry was built from.
              offerVersion: { type: "string" },
              // False when the offer is displayed but its monthly Stripe
              // Price is not configured: show the terms, hide the buy action.
              checkoutAvailable: { type: "boolean" },
              // `confirmed` | `pending_commercial_confirmation`. While
              // pending, checkout applies `trialDays` but acquisition copy
              // must not promise a trial (`trialPromotable` is false).
              trialTermsStatus: { type: "string" },
              trialPromotable: { type: "boolean" },
              annualAmountCents: { type: ["integer", "null"] },
              collaborationLimits: {
                type: "object",
                additionalProperties: true,
                properties: {
                  parent: { type: ["integer", "null"] },
                  caregiver: { type: ["integer", "null"] },
                  therapist: { type: ["integer", "null"] },
                  teacher: { type: ["integer", "null"] },
                },
              },
              // null for Enterprise (the contract governs it).
              homeworkHelper: {
                type: ["object", "null"],
                additionalProperties: true,
                properties: {
                  // unavailable | limited | unlimited
                  access: { type: "string" },
                  monthlyActiveSeconds: { type: ["integer", "null"] },
                  monthlyMinutes: { type: ["integer", "null"] },
                  drawsOnWeeklyLearningPool: { type: "boolean" },
                },
              },
              // null for Enterprise (institutional permissions govern it).
              parentIepReport: {
                type: ["object", "null"],
                additionalProperties: true,
                properties: {
                  // unavailable | included
                  access: { type: "string" },
                  // none | on_demand | monthly | weekly
                  cadence: { type: "string" },
                },
              },
            },
          },
        },
        addons: {
          type: "array",
          items: {
            type: "object",
            required: ["id", "name", "price", "interval"],
            additionalProperties: true,
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              price: { type: "number" },
              interval: { type: "string" },
              description: { type: "string" },
              // Structured catalog data (AIVO Focus). Prices originate in
              // @aivo/billing-entitlements ADDON_CATALOG; mobile store UIs
              // render the store-localized price, never priceLabel.
              amountCents: { type: "integer" },
              currency: { type: "string" },
              priceLabel: { type: "string" },
              pricingModel: { type: "string" },
              perLearner: { type: "boolean" },
              trialDays: { type: "integer" },
              requiresPaymentMethodForTrial: { type: "boolean" },
              eligibleBasePlans: { type: "array", items: { type: "string" } },
              enterpriseContractEligible: { type: "boolean" },
              selfServeCheckout: { type: "boolean" },
              active: { type: "boolean" },
              version: { type: "string" },
            },
          },
        },
      },
    },
  },
} as const;

const tenantParam = {
  type: "object",
  required: ["tenantId"],
  additionalProperties: true,
  properties: { tenantId: { type: "string" } },
} as const;

export const getSubscriptionSchema = {
  tags: ["Billing"],
  operationId: "getSubscription",
  summary: "Get subscription state for a tenant",
  params: tenantParam,
  response: {
    200: {
      type: "object",
      required: ["tenantId", "plan", "status"],
      additionalProperties: true,
      properties: {
        tenantId: { type: "string" },
        plan: { type: "string" },
        status: { type: "string" },
        // Purchase origin (stripe|apple|google) — the only rail that may
        // manage the subscription. Absent for Free (no subscription row).
        origin: { type: "string", enum: ["stripe", "apple", "google"] },
        // Canonical SubscriptionLifecycleStatus (billing-entitlements).
        lifecycleStatus: { type: "string" },
        graceExpiresAt: { type: ["string", "null"], format: "date-time" },
        // In-flight store purchase record { rail, orderRef, productId,
        // createdAt } or null (board 1g pending card).
        pendingPurchase: { type: ["object", "null"], additionalProperties: true },
        paymentStatus: { type: ["string", "null"] },
        currentPeriodStart: { type: ["string", "null"], format: "date-time" },
        currentPeriodEnd: { type: ["string", "null"], format: "date-time" },
        cancelAtPeriodEnd: { type: "boolean" },
        hasStripeCustomer: { type: "boolean" },
        stripeManaged: { type: "boolean" },
        trialEndsAt: { type: ["string", "null"], format: "date-time" },
        trialStartedAt: { type: ["string", "null"], format: "date-time" },
        trialConsentedAt: { type: ["string", "null"], format: "date-time" },
        paymentMethod: {
          type: ["object", "null"],
          additionalProperties: true,
          properties: {
            brand: { type: ["string", "null"] },
            last4: { type: ["string", "null"] },
          },
        },
      },
    },
    401: bearerRefusal,
    403: errorResponse,
    503: supportReadAuditRefusal,
  },
} as const;

export const selfServePlanChangeSchema = {
  tags: ["Billing"],
  operationId: "changeSubscriptionPlan",
  summary: "Change the plan on an existing subscription (Pro ⇄ Premium)",
  params: tenantParam,
  body: {
    type: "object",
    required: ["planId", "termsAccepted"],
    additionalProperties: true,
    properties: {
      planId: { type: "string", enum: ["pro", "premium"] },
      termsAccepted: { type: "boolean" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["status", "tenantId", "plan"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        tenantId: { type: "string" },
        plan: { type: "string" },
        previousPlan: { type: "string" },
        stripeStatus: { type: "string" },
        trialEndsAt: { type: ["string", "null"], format: "date-time" },
      },
    },
    400: errorResponse,
    401: bearerRefusal,
    403: errorResponse,
    404: errorResponse,
    503: errorResponse,
  },
} as const;

export const activateFreeSchema = {
  tags: ["Billing"],
  operationId: "activateFreePlan",
  summary: "Record a parent's Free-plan selection (audit + welcome email)",
  body: {
    type: "object",
    required: ["tenantId"],
    additionalProperties: true,
    properties: {
      tenantId: { type: "string" },
      /**
       * The learner the explicit choice is for. When present, coverage is
       * that learner's canonical effective plan (per-learner subscriptions),
       * not the tenant's newest subscription row.
       */
      learnerId: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["status", "tenantId", "plan"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        tenantId: { type: "string" },
        learnerId: { type: "string" },
        plan: { type: "string" },
        amountCents: { type: "integer" },
        requiresPaymentMethod: { type: "boolean" },
        includedTutors: { type: "array", items: { type: "string" } },
        weeklyInstructionMinutes: { type: ["integer", "null"] },
        learnerLimit: { type: ["integer", "null"] },
      },
    },
    400: errorResponse,
    401: bearerRefusal,
    403: errorResponse,
    404: errorResponse,
    // Typed state answers, never a generic conflict:
    //   SUBSCRIPTION_ACTIVE: already covered by a live paid plan, a state the
    //     client continues from;
    //   SPONSORSHIP_ENDED: an organization's ended sponsorship still governs
    //     the learner (access denied), so Free was NOT activated. Clients
    //     must not continue from it.
    409: {
      type: "object",
      required: ["error", "code", "plan"],
      additionalProperties: true,
      properties: {
        error: { type: "string" },
        code: { type: "string", enum: ["SUBSCRIPTION_ACTIVE", "SPONSORSHIP_ENDED", "UNSUPPORTED_FEATURE"] },
        plan: { type: "string" },
        status: { type: "string" },
        source: { type: "string" },
        sponsorshipType: { type: "string" },
        learnerId: { type: "string" },
      },
    },
    // A learner-less request for a tenant whose learners do not all resolve
    // the same way: the client must name the learner. Never a 409, so it can
    // never be read as "already covered".
    422: {
      type: "object",
      required: ["error", "code"],
      additionalProperties: true,
      properties: {
        error: { type: "string" },
        code: { type: "string", enum: ["LEARNER_REQUIRED"] },
      },
    },
  },
} as const;

export const createSubscriptionSchema = {
  tags: ["Billing"],
  operationId: "createSubscription",
  summary: "Create or upgrade a subscription",
  body: {
    type: "object",
    required: ["tenantId", "planId"],
    additionalProperties: true,
    properties: {
      tenantId: { type: "string" },
      planId: { type: "string" },
      paymentMethodId: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["status", "subscription"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        subscription: passthroughObject,
      },
    },
    400: errorResponse,
    401: bearerRefusal,
    403: errorResponse,
  },
} as const;

export const cancelSubscriptionSchema = {
  tags: ["Billing"],
  operationId: "cancelSubscription",
  summary: "Schedule subscription cancellation at period end",
  params: tenantParam,
  response: {
    200: {
      type: "object",
      required: ["status", "tenantId"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        tenantId: { type: "string" },
        cancelAtPeriodEnd: { type: "boolean" },
      },
    },
    401: bearerRefusal,
    403: errorResponse,
  },
} as const;

export const getUsageSchema = {
  tags: ["Billing"],
  operationId: "getUsage",
  summary: "Get current period usage counters",
  params: tenantParam,
  response: {
    200: {
      type: "object",
      required: ["tenantId", "period", "usage"],
      additionalProperties: true,
      properties: {
        tenantId: { type: "string" },
        period: {
          type: "object",
          additionalProperties: true,
          properties: {
            start: { type: "string", format: "date-time" },
            end: { type: "string", format: "date-time" },
          },
        },
        usage: passthroughObject,
      },
    },
    401: bearerRefusal,
    403: errorResponse,
    503: supportReadAuditRefusal,
  },
} as const;

export const listAddonsSchema = {
  tags: ["Billing"],
  operationId: "listAddons",
  summary: "List active add-ons for a tenant",
  params: tenantParam,
  response: {
    200: {
      type: "object",
      required: ["tenantId", "addons"],
      additionalProperties: true,
      properties: {
        tenantId: { type: "string" },
        addons: { type: "array", items: passthroughObject },
      },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const addAddonSchema = {
  tags: ["Billing"],
  operationId: "addAddon",
  summary: "Attach a tutor add-on to the tenant subscription via Stripe",
  body: {
    type: "object",
    required: ["tenantId"],
    additionalProperties: true,
    properties: {
      tenantId: { type: "string" },
      // Either `tutorSku` (canonical) or legacy `tutorId` accepted.
      tutorSku: { type: "string" },
      tutorId: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["status"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        addon: passthroughObject,
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    503: errorResponse,
  },
} as const;

export const removeAddonSchema = {
  tags: ["Billing"],
  operationId: "removeAddon",
  summary: "Detach a tutor add-on from the tenant subscription via Stripe",
  params: {
    type: "object",
    required: ["tenantId", "tutorId"],
    additionalProperties: true,
    properties: {
      tenantId: { type: "string" },
      // Param keeps the legacy `tutorId` slot but accepts a tutor SKU.
      tutorId: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["status", "tenantId", "tutorId"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        tenantId: { type: "string" },
        tutorId: { type: "string" },
      },
    },
    401: errorResponse,
    403: errorResponse,
    404: errorResponse,
    503: errorResponse,
  },
} as const;

export const listInvoicesSchema = {
  tags: ["Billing"],
  operationId: "listInvoices",
  summary: "List invoices for a tenant",
  params: tenantParam,
  response: {
    200: {
      type: "object",
      required: ["tenantId", "invoices"],
      additionalProperties: true,
      properties: {
        tenantId: { type: "string" },
        invoices: { type: "array", items: passthroughObject },
      },
    },
    401: bearerRefusal,
    403: errorResponse,
    503: supportReadAuditRefusal,
  },
} as const;

// ── coupons (admin + public) ────────────────────────────────────────────────

const couponRow = {
  type: "object",
  additionalProperties: true,
  properties: {
    code: { type: "string" },
    description: { type: ["string", "null"] },
    discount_pct: { type: ["number", "null"] },
    max_redemptions: { type: ["integer", "null"] },
    redemptions: { type: ["integer", "null"] },
    active: { type: ["boolean", "null"] },
    created_at: { type: ["string", "null"], format: "date-time" },
    expires_at: { type: ["string", "null"], format: "date-time" },
    coupon_type: { type: ["string", "null"] },
    grants_tier: { type: ["string", "null"] },
    grants_plan: { type: ["string", "null"] },
    grants_seat_limit: { type: ["integer", "null"] },
    grants_duration_days: { type: ["integer", "null"] },
    assigned_email: { type: ["string", "null"] },
    max_redemptions_per_user: { type: ["integer", "null"] },
    starts_at: { type: ["string", "null"], format: "date-time" },
    campaign: { type: ["string", "null"] },
  },
} as const;

export const listCouponsSchema = {
  tags: ["Billing"],
  operationId: "listCoupons",
  summary: "List coupons (platform admin)",
  response: {
    200: {
      type: "object",
      required: ["coupons"],
      additionalProperties: true,
      properties: { coupons: { type: "array", items: couponRow } },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const createCouponSchema = {
  tags: ["Billing"],
  operationId: "createCoupon",
  summary: "Create a discount, subscription, or provisioning coupon",
  body: {
    type: "object",
    required: ["code"],
    additionalProperties: true,
    properties: {
      code: { type: "string" },
      description: { type: "string" },
      couponType: { type: "string", enum: ["DISCOUNT", "SUBSCRIPTION", "PROVISIONING"] },
      discountPct: { type: "number" },
      maxRedemptions: { type: "integer" },
      maxRedemptionsPerUser: { type: "integer" },
      expiresAt: { type: "string", format: "date-time" },
      startsAt: { type: "string", format: "date-time" },
      grantsTier: { type: "string" },
      grantsPlan: { type: "string" },
      grantsSeatLimit: { type: "integer" },
      grantsDurationDays: { type: "integer" },
      assignedEmail: { type: "string" },
      campaign: { type: "string" },
    },
  },
  response: {
    201: {
      type: "object",
      required: ["ok", "code"],
      additionalProperties: true,
      properties: {
        ok: { type: "boolean" },
        code: { type: "string" },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    409: errorResponse,
  },
} as const;

export const bulkCreateCouponsSchema = {
  tags: ["Billing"],
  operationId: "bulkCreateCoupons",
  summary: "Bulk-generate unique high-entropy coupon codes for a campaign",
  body: {
    type: "object",
    required: ["count"],
    additionalProperties: true,
    properties: {
      count: { type: "integer", minimum: 1, maximum: 500 },
      prefix: { type: "string" },
      campaign: { type: "string" },
      description: { type: "string" },
      couponType: { type: "string", enum: ["DISCOUNT", "SUBSCRIPTION", "PROVISIONING"] },
      discountPct: { type: "number" },
      maxRedemptions: { type: "integer" },
      maxRedemptionsPerUser: { type: "integer" },
      expiresAt: { type: "string", format: "date-time" },
      startsAt: { type: "string", format: "date-time" },
      grantsTier: { type: "string" },
      grantsPlan: { type: "string" },
      grantsSeatLimit: { type: "integer" },
      grantsDurationDays: { type: "integer" },
      assignedEmails: { type: "array", items: { type: "string" } },
    },
  },
  response: {
    201: {
      type: "object",
      required: ["ok", "count", "codes"],
      additionalProperties: true,
      properties: {
        ok: { type: "boolean" },
        count: { type: "integer" },
        campaign: { type: ["string", "null"] },
        codes: { type: "array", items: { type: "string" } },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    500: errorResponse,
  },
} as const;

export const listCouponRedemptionsSchema = {
  tags: ["Billing"],
  operationId: "listCouponRedemptions",
  summary: "A coupon's redemption ledger — succeeded and failed attempts",
  params: {
    type: "object",
    required: ["code"],
    additionalProperties: true,
    properties: { code: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["redemptions"],
      additionalProperties: true,
      properties: {
        redemptions: {
          type: "array",
          items: {
            type: "object",
            additionalProperties: true,
            properties: {
              id: { type: "string" },
              code: { type: "string" },
              campaign: { type: ["string", "null"] },
              coupon_type: { type: "string" },
              user_id: { type: ["string", "null"] },
              email: { type: ["string", "null"] },
              tenant_id: { type: ["string", "null"] },
              status: { type: "string" },
              failure_reason: { type: ["string", "null"] },
              details: { type: ["object", "null"], additionalProperties: true },
              redeemed_at: { type: ["string", "null"], format: "date-time" },
            },
          },
        },
      },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const couponAnalyticsSchema = {
  tags: ["Billing"],
  operationId: "getCouponAnalytics",
  summary: "Aggregate coupon/campaign analytics from the redemption ledger",
  response: {
    200: {
      type: "object",
      required: ["totals", "byType", "byCampaign", "last30Days", "failureReasons"],
      additionalProperties: true,
      properties: {
        totals: {
          type: "object",
          additionalProperties: true,
          properties: {
            codes: { type: "integer" },
            activeCodes: { type: "integer" },
            counterRedemptions: { type: "integer" },
            succeeded: { type: "integer" },
            failed: { type: "integer" },
          },
        },
        byType: { type: "array", items: passthroughObject },
        byCampaign: { type: "array", items: passthroughObject },
        last30Days: { type: "array", items: passthroughObject },
        failureReasons: { type: "array", items: passthroughObject },
      },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const deactivateCouponSchema = {
  tags: ["Billing"],
  operationId: "deactivateCoupon",
  summary: "Deactivate a coupon by code",
  params: {
    type: "object",
    required: ["code"],
    additionalProperties: true,
    properties: { code: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["ok", "code"],
      additionalProperties: true,
      properties: {
        ok: { type: "boolean" },
        code: { type: "string" },
      },
    },
    401: errorResponse,
    403: errorResponse,
    // Round-2 S2: codes owned by a price campaign are revoked from the
    // campaign console (coupon.managed_by_price_campaign).
    409: errorResponse,
  },
} as const;

export const validateCouponSchema = {
  tags: ["Billing"],
  operationId: "validateCoupon",
  summary: "Public coupon validation (no auth)",
  body: {
    type: "object",
    required: ["code"],
    additionalProperties: true,
    properties: { code: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["valid"],
      additionalProperties: true,
      properties: {
        valid: { type: "boolean" },
        reason: { type: "string" },
        couponType: { type: "string" },
        discountPct: { type: "number" },
        grantsTier: { type: ["string", "null"] },
        grantsPlan: { type: ["string", "null"] },
        grantsSeatLimit: { type: ["integer", "null"] },
        grantsDurationDays: { type: ["integer", "null"] },
        description: { type: ["string", "null"] },
        emailBound: { type: "boolean" },
        campaign: { type: ["string", "null"] },
        expiresAt: { type: ["string", "null"], format: "date-time" },
      },
    },
    400: {
      type: "object",
      additionalProperties: true,
      properties: {
        valid: { type: "boolean" },
        reason: { type: "string" },
      },
    },
    429: {
      type: "object",
      additionalProperties: true,
      properties: {
        valid: { type: "boolean" },
        reason: { type: "string" },
      },
    },
  },
} as const;

export const redeemCouponSchema = {
  tags: ["Billing"],
  operationId: "redeemCoupon",
  summary: "Authenticated coupon redemption (PARENT minimum)",
  body: {
    type: "object",
    required: ["code", "tenantId"],
    additionalProperties: true,
    properties: {
      code: { type: "string" },
      tenantId: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["ok"],
      additionalProperties: true,
      properties: {
        ok: { type: "boolean" },
        alreadyRedeemed: { type: "boolean" },
        couponType: { type: "string" },
        discountPct: { type: "number" },
        grantsDurationDays: { type: "integer" },
        grantsTier: { type: "string" },
        grantsPlan: { type: "string" },
        grantsSeatLimit: { type: ["integer", "null"] },
        expiresAt: { type: ["string", "null"], format: "date-time" },
        message: { type: "string" },
        reason: { type: "string" },
      },
    },
    400: errorResponse,
    401: errorResponse,
    403: errorResponse,
    404: {
      type: "object",
      additionalProperties: true,
      properties: {
        ok: { type: "boolean" },
        error: { type: "string" },
      },
    },
    422: {
      type: "object",
      additionalProperties: true,
      properties: {
        ok: { type: "boolean" },
        valid: { type: "boolean" },
        reason: { type: "string" },
      },
    },
    429: errorResponse,
    500: errorResponse,
  },
} as const;

// ── daily-jobs (admin) ───────────────────────────────────────────────────────

export const dailyJobsStatusSchema = {
  tags: ["Billing"],
  operationId: "getDailyJobsStatus",
  summary: "Latest tick + filtered run history for the daily expiry-reminders job",
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: {
      status: { type: "string" },
      since: { type: "string", format: "date-time" },
      until: { type: "string", format: "date-time" },
      limit: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["history", "filters"],
      additionalProperties: true,
      properties: {
        latest: { type: ["object", "null"], additionalProperties: true },
        filters: passthroughObject,
        history: { type: "array", items: passthroughObject },
      },
    },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

export const dailyJobsHistoryCsvSchema = {
  tags: ["Billing"],
  operationId: "getDailyJobsHistoryCsv",
  summary: "CSV export of filtered daily-job run history",
  querystring: {
    type: "object",
    additionalProperties: true,
    properties: {
      status: { type: "string" },
      since: { type: "string", format: "date-time" },
      until: { type: "string", format: "date-time" },
      limit: { type: "string" },
    },
  },
  response: {
    200: { type: "string" },
    401: errorResponse,
    403: errorResponse,
  },
} as const;

// ── internal jobs ────────────────────────────────────────────────────────────

export const runInternalJobSchema = {
  tags: ["Billing"],
  operationId: "runInternalJob",
  summary: "Internal: trigger a scheduled job once (admin-svc → billing-svc)",
  params: {
    type: "object",
    required: ["jobName"],
    additionalProperties: true,
    properties: { jobName: { type: "string" } },
  },
  response: {
    200: {
      type: "object",
      required: ["ok", "ran"],
      additionalProperties: true,
      properties: {
        ok: { type: "boolean" },
        ran: { type: "boolean" },
        reason: { type: ["string", "null"] },
      },
    },
    401: errorResponse,
    404: {
      type: "object",
      additionalProperties: true,
      properties: {
        error: { type: "string" },
        jobName: { type: "string" },
      },
    },
    503: errorResponse,
  },
} as const;

// ── internal pilot provisioning (service-to-service) ─────────────────────────

export const internalProvisionPilotSchema = {
  tags: ["Billing"],
  operationId: "provisionPilotEntitlement",
  summary: "Internal: mint + redeem a PROVISIONING coupon for an Enterprise (school/district) tenant",
  body: {
    type: "object",
    required: ["tenantId", "plan", "durationDays", "actorUserId"],
    additionalProperties: true,
    properties: {
      tenantId: { type: "string", minLength: 1 },
      plan: { type: "string", minLength: 1 },
      tier: { type: "string", minLength: 1 },
      seatLimit: { type: ["integer", "null"], minimum: 1 },
      durationDays: { type: "integer", minimum: 1, maximum: 3650 },
      couponCode: { type: "string" },
      actorUserId: { type: "string", minLength: 1 },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["ok", "couponCode", "tier", "plan"],
      additionalProperties: true,
      properties: {
        ok: { type: "boolean" },
        // false when an idempotent re-run reused the existing entitlement.
        provisioned: { type: "boolean" },
        couponCode: { type: "string" },
        tier: { type: "string" },
        plan: { type: "string" },
        seatLimit: { type: ["integer", "null"] },
        expiresAt: { type: ["string", "null"], format: "date-time" },
      },
    },
    400: errorResponse,
    401: errorResponse,
    503: errorResponse,
  },
} as const;

// ── admin subscription provisioning (platform admin + step-up) ───────────────

/** A refusal that carries a stable machine-readable `code` next to the
 *  human-readable `error` (callers branch on `code`, never on the text). */
const codedRefusal = (codes: readonly string[]) =>
  ({
    type: "object",
    required: ["error", "code"],
    additionalProperties: true,
    properties: { error: { type: "string" }, code: { type: "string", enum: [...codes] } },
  }) as const;

const recoveryParams = {
  type: "object",
  required: ["tenantId", "subscriptionId"],
  additionalProperties: true,
  properties: { tenantId: { type: "string" }, subscriptionId: { type: "string" } },
} as const;

export const adminSubscriptionRecoverySchema = {
  tags: ["Billing", "Plans"],
  operationId: "adminSubscriptionRecovery",
  summary: "Platform admin: read a subscription's recovery state and version",
  params: recoveryParams,
  response: {
    200: passthroughObject,
    400: codedRefusal(["invalid_id"]),
    401: bearerRefusal,
    403: codedRefusal(["forbidden", "FORBIDDEN_ROLE"]),
    404: codedRefusal(["subscription_not_found"]),
  },
} as const;

export const adminSubscriptionRevokeSchema = {
  tags: ["Billing", "Plans"],
  operationId: "adminSubscriptionRevoke",
  summary: "Platform admin: revoke a subscription's plan access (no refund)",
  params: recoveryParams,
  response: {
    200: passthroughObject,
    400: codedRefusal(["invalid_recovery_request"]),
    401: bearerOrStepUpRefusal,
    403: codedRefusal(["forbidden", "FORBIDDEN_ROLE"]),
    404: codedRefusal(["subscription_not_found"]),
    409: codedRefusal([
      "idempotency_conflict",
      "subscription_version_conflict",
      "store_managed_subscription",
      "ambiguous_provider_scope",
    ]),
    502: errorResponse,
    503: codedRefusal(["recovery_unconfirmed", "provider_cancellation_pending"]),
  },
} as const;

export const adminCreateSubscriptionSchema = {
  tags: ["Billing", "Plans"],
  operationId: "adminCreateSubscription",
  summary: "Platform admin: provision/upgrade a tenant subscription + seat cap",
  body: {
    type: "object",
    required: ["tenantId", "plan"],
    additionalProperties: true,
    properties: {
      tenantId: { type: "string", minLength: 1 },
      plan: { type: "string", minLength: 1 },
      tier: { type: "string", minLength: 1 },
      seatLimit: { type: ["integer", "null"], minimum: 1 },
      durationDays: { type: "integer", minimum: 1, maximum: 3650 },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["ok", "tenantId", "plan", "tier"],
      additionalProperties: true,
      properties: {
        ok: { type: "boolean" },
        tenantId: { type: "string" },
        plan: { type: "string" },
        tier: { type: "string" },
        seatLimit: { type: ["integer", "null"] },
        expiresAt: { type: ["string", "null"], format: "date-time" },
      },
    },
    400: codedRefusal(["missing_fields", "invalid_duration", "invalid_seat_limit"]),
    401: bearerOrStepUpRefusal,
    403: codedRefusal(["platform_admin_required", "FORBIDDEN_ROLE"]),
    404: codedRefusal(["tenant_not_found"]),
    500: codedRefusal(["provisioning_failed"]),
    502: errorResponse,
  },
} as const;

// ── checkout / portal / entitlements / resume ───────────────────────────────

/**
 * Closed list of `unappliedDiscount.reason` values produced by
 * `POST /api/billing/plans/checkout` (`routes/plans.ts:601-689`).
 */
export const UNAPPLIED_DISCOUNT_REASONS = [
  "checkout_already_in_progress",
  "inactive",
  "not_active_yet",
  "expired",
  "exhausted",
  "customer_restricted",
  "plan_not_eligible",
  "channel_not_eligible",
  "per_user_limit_reached",
] as const;

export type UnappliedDiscountReason = (typeof UNAPPLIED_DISCOUNT_REASONS)[number];

const UNAPPLIED_DISCOUNT_REASON_SET: ReadonlySet<string> = new Set(UNAPPLIED_DISCOUNT_REASONS);

export function assertUnappliedDiscountReason(reason: string): UnappliedDiscountReason {
  if (!UNAPPLIED_DISCOUNT_REASON_SET.has(reason)) {
    throw new Error(`Unlisted unappliedDiscount.reason: ${JSON.stringify(reason)}`);
  }
  return reason as UnappliedDiscountReason;
}

export const createCheckoutSessionSchema = {
  tags: ["Billing"],
  operationId: "createCheckoutSession",
  summary: "Create a Stripe Checkout Session for a plan subscription",
  body: {
    type: "object",
    required: ["tenantId", "planId"],
    additionalProperties: true,
    properties: {
      tenantId: { type: "string" },
      // No enum here: the route answers non-self-serve plans (family/free/
      // enterprise) with a clear 400 message. The old `enum: ["family"]`
      // rejected EVERY pro/premium checkout at schema validation — the
      // only purchasable plans could never reach the handler.
      planId: { type: "string" },
      learnerId: { type: "string" },
      selectedSubjects: { type: "array", items: { type: "string" } },
      successUrl: { type: "string" },
      cancelUrl: { type: "string" },
      // DEPRECATED — subscriptions are strictly per learner. Only the
      // literal 1 is accepted (legacy clients still send it); the route
      // rejects any other value and never forwards it as a provider
      // quantity. Multi-learner households start one checkout per learner.
      learnerCount: { type: "integer", minimum: 1, maximum: 1 },
      // Parent must accept per-child subscription terms before checkout.
      termsAccepted: { type: "boolean" },
      couponCode: { type: "string" },
      utmSource: { type: "string" },
      utmMedium: { type: "string" },
      utmCampaign: { type: "string" },
      // The offer version the client showed the buyer (from
      // GET /api/billing/plans). When it is no longer the offer on sale the
      // route answers 409 `offer.stale` with the current terms and creates
      // no session. Optional: an older client that omits it is sold the
      // offer on sale.
      offerVersion: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["checkoutUrl"],
      additionalProperties: true,
      properties: {
        checkoutUrl: { type: "string" },
        sessionId: { type: "string" },
        // The terms the session was created from: what Checkout charges and
        // what the receipt will show.
        offerVersion: { type: "string" },
        plan: { type: "string" },
        learnerId: { type: ["string", "null"] },
        amountCents: { type: ["integer", "null"] },
        currency: { type: ["string", "null"] },
        interval: { type: "string" },
        // Trial days actually applied (0 for a repeat purchase).
        trialDays: { type: "integer" },
        firstChargeAt: { type: "string" },
        // RT-01: when a DISCOUNT campaign code was applied, the session that
        // carries it and the reservation the webhook will consume.
        discount: {
          type: ["object", "null"],
          additionalProperties: true,
          properties: {
            code: { type: "string" },
            reservationId: { type: "string" },
            status: { type: "string" },
          },
        },
        // S4 / D22 O5 & S5: when checkout omitted couponCode and a live
        // reservation could not be applied (plan mismatch, inactive, or
        // already bound to an open checkout), checkout proceeds at full price
        // and reports which code did not apply and why.
        unappliedDiscount: {
          type: ["object", "null"],
          required: ["code", "reason"],
          additionalProperties: false,
          properties: {
            code: { type: "string" },
            reason: { type: "string", enum: [...UNAPPLIED_DISCOUNT_REASONS] },
          },
        },
      },
    },
    400: errorResponse,
    401: bearerRefusal,
    403: errorResponse,
    // `offer.stale`: the offer the client showed is no longer on sale. The
    // body carries `offerVersion` (current) and `plan` (current terms).
    409: {
      type: "object",
      required: ["error", "code"],
      additionalProperties: true,
      properties: {
        error: { type: "string" },
        code: { type: "string" },
        requestedOfferVersion: { type: "string" },
        offerVersion: { type: "string" },
        plan: { type: ["object", "null"], additionalProperties: true },
      },
    },
    // Campaign code ineligible/expired/exhausted/customer-restricted —
    // stable `code` values of the form `campaign.<reason>`.
    422: errorResponse,
    503: errorResponse,
  },
} as const;

export const createPortalSessionSchema = {
  tags: ["Billing"],
  operationId: "createPortalSession",
  summary: "Create a Stripe Customer Portal Session",
  body: {
    type: "object",
    required: ["tenantId"],
    additionalProperties: true,
    properties: {
      tenantId: { type: "string" },
      returnUrl: { type: "string" },
    },
  },
  response: {
    200: {
      type: "object",
      required: ["portalUrl"],
      additionalProperties: true,
      properties: { portalUrl: { type: "string" } },
    },
    400: errorResponse,
    401: bearerRefusal,
    403: errorResponse,
    404: errorResponse,
    503: errorResponse,
  },
} as const;

export const resumeSubscriptionSchema = {
  tags: ["Billing"],
  operationId: "resumeSubscription",
  summary: "Undo cancel-at-period-end on the current subscription",
  params: tenantParam,
  response: {
    200: {
      type: "object",
      required: ["status", "tenantId"],
      additionalProperties: true,
      properties: {
        status: { type: "string" },
        tenantId: { type: "string" },
        cancelAtPeriodEnd: { type: "boolean" },
      },
    },
    401: bearerRefusal,
    403: errorResponse,
    404: errorResponse,
    503: errorResponse,
  },
} as const;

export const getEntitlementsSchema = {
  tags: ["Billing"],
  operationId: "getEntitlements",
  summary: "Effective tutor entitlements for a tenant",
  params: tenantParam,
  response: {
    200: {
      type: "object",
      required: ["tenantId", "plan", "status", "effectiveTutorSkus"],
      additionalProperties: true,
      properties: {
        tenantId: { type: "string" },
        plan: { type: "string" },
        status: { type: "string" },
        cancelAtPeriodEnd: { type: "boolean" },
        currentPeriodEnd: { type: ["string", "null"], format: "date-time" },
        paymentStatus: { type: ["string", "null"] },
        includedTutorSkus: { type: "array", items: { type: "string" } },
        purchasedTutorSkus: { type: "array", items: { type: "string" } },
        effectiveTutorSkus: { type: "array", items: { type: "string" } },
      },
    },
    401: bearerRefusal,
    403: errorResponse,
    503: supportReadAuditRefusal,
  },
} as const;

// ── webhooks ─────────────────────────────────────────────────────────────────

export const stripeWebhookSchema = {
  tags: ["Billing"],
  operationId: "handleStripeWebhook",
  summary: "Stripe webhook receiver — signature-verified",
  response: {
    200: {
      type: "object",
      required: ["received"],
      additionalProperties: true,
      properties: {
        received: { type: "boolean" },
        type: { type: "string" },
        status: { type: "string", enum: ["quarantined"] },
      },
    },
    400: errorResponse,
    // GL-F04 inbox semantics: 409 when another worker holds a LIVE lease on
    // this event (Stripe should redeliver, not be told "received"), and 503
    // when the inbox itself is unavailable so no unrecorded effect is
    // applied. Both are deliberate "come back" answers rather than a 200
    // that loses the event.
    409: errorResponse,
    500: errorResponse,
    503: errorResponse,
  },
} as const;

// ── health ───────────────────────────────────────────────────────────────────

const healthResponseSchema = {
  type: "object",
  required: ["status", "service", "timestamp"],
  additionalProperties: true,
  properties: {
    status: { type: "string" },
    service: { type: "string" },
    timestamp: { type: "string", format: "date-time" },
  },
} as const;

export const healthRootSchema = {
  tags: ["Health"],
  operationId: "billingHealthRoot",
  summary: "Service health probe (root)",
  response: { 200: healthResponseSchema },
} as const;

export const healthSchema = {
  tags: ["Health"],
  operationId: "billingHealth",
  summary: "Service health probe",
  response: { 200: healthResponseSchema },
} as const;

// ── Sprint 4: district seat pooling / rollups ────────────────────────────────

const tenantIdParam = {
  type: "object",
  required: ["tenantId"],
  properties: { tenantId: { type: "string" } },
} as const;

export const seatSummarySchema = {
  tags: ["Billing", "Seats"],
  operationId: "getBillingSummary",
  summary: "District/tenant billing summary — totals, MRR/ARR, plan, renewal",
  params: tenantIdParam,
  response: { 200: passthroughObject, 401: bearerRefusal, 403: errorResponse, 503: supportReadAuditRefusal },
} as const;

export const seatPoolSchema = {
  tags: ["Billing", "Seats"],
  operationId: "getSeatPool",
  summary: "Seat pool plus per-child-tenant allocations",
  params: tenantIdParam,
  response: { 200: passthroughObject, 401: bearerRefusal, 403: errorResponse, 503: supportReadAuditRefusal },
} as const;

export const allocateSeatsSchema = {
  tags: ["Billing", "Seats"],
  operationId: "allocateSeats",
  summary: "Reassign seats between child tenants (or grant from the pool)",
  params: tenantIdParam,
  body: {
    type: "object",
    required: ["to_tenant_id", "count"],
    properties: {
      from_tenant_id: { type: ["string", "null"] },
      to_tenant_id: { type: "string" },
      count: { type: "integer", minimum: 1 },
      effective_at: { type: "string", format: "date-time" },
    },
  },
  response: {
    200: passthroughObject,
    400: errorResponse,
    401: bearerRefusal,
    403: errorResponse,
    409: errorResponse,
    422: errorResponse,
    500: errorResponse,
  },
} as const;

export const listInvoicesCacheSchema = {
  tags: ["Billing", "Invoices"],
  operationId: "listCachedInvoices",
  summary: "List cached invoices for a tenant within a date window",
  params: tenantIdParam,
  querystring: {
    type: "object",
    properties: { from: { type: "string" }, to: { type: "string" } },
  },
  response: { 200: passthroughObject, 401: bearerRefusal, 403: errorResponse, 503: supportReadAuditRefusal },
} as const;

export const getInvoicePdfSchema = {
  tags: ["Billing", "Invoices"],
  operationId: "getInvoicePdf",
  summary: "Stream (or sign a URL for) a cached invoice PDF",
  params: {
    type: "object",
    required: ["tenantId", "id"],
    properties: { tenantId: { type: "string" }, id: { type: "string" } },
  },
  response: { 401: bearerRefusal, 403: errorResponse, 404: errorResponse, 503: errorResponse },
} as const;

export const usageSeriesSchema = {
  tags: ["Billing", "Usage"],
  operationId: "getSeatUsageSeries",
  summary: "Seat utilization time series (day|month granularity)",
  params: tenantIdParam,
  querystring: {
    type: "object",
    properties: { granularity: { type: "string", enum: ["day", "month"] } },
  },
  response: { 200: passthroughObject, 401: bearerRefusal, 403: errorResponse, 503: supportReadAuditRefusal },
} as const;

/** The fail-closed plan-change refusals (routes/seats.ts), typed for the client. */
const planChangeRefusal = (codes: readonly string[], description: string) =>
  ({
    type: "object",
    description,
    required: ["error"],
    additionalProperties: true,
    properties: {
      error: { type: "string", enum: codes },
      code: { type: "string", enum: codes },
      reconciliationRequired: { type: "boolean" },
    },
  }) as const;

export const changePlanSchema = {
  tags: ["Billing", "Plans"],
  operationId: "changeBillingPlan",
  summary: "Change a tenant's plan (platform admin only; step-up MFA required)",
  description:
    "Never records a plan the provider does not have: 404 subscription_not_found without a subscription row; " +
    "400 invalid_plan_id when planId is not a stored plan id; " +
    "409 provider_price_required when a live Stripe subscription exists and the target plan has no provider price; " +
    "409 store_billed_subscription when the subscription is billed by the Apple App Store or Google Play; " +
    "503 provider_unconfigured / provider_update_unconfirmed (reconciliationRequired) when the Stripe update cannot be " +
    "confirmed. None of these writes a local row.",
  params: tenantIdParam,
  body: {
    type: "object",
    required: ["planId"],
    properties: { planId: { type: "string" } },
  },
  response: {
    200: passthroughObject,
    // invalid_plan_id (O20), or Fastify's body validation (no code enum).
    400: errorResponse,
    401: bearerRefusal,
    403: errorResponse,
    404: planChangeRefusal(["subscription_not_found"], "The tenant has no subscription row; nothing is written."),
    409: planChangeRefusal(
      ["provider_price_required", "store_billed_subscription"],
      "A live Stripe subscription exists and the target plan has no provider price, or the subscription is billed by the Apple App Store or Google Play; nothing is written.",
    ),
    503: planChangeRefusal(
      ["provider_unconfigured", "provider_update_unconfirmed"],
      "The Stripe update could not be confirmed; nothing is written. reconciliationRequired is true when Stripe may have applied it.",
    ),
    // The step-up MFA check could not reach identity-svc (requirePlanChangeStepUp).
    502: errorResponse,
  },
} as const;
