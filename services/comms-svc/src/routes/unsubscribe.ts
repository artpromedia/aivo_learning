/**
 * Public unsubscribe endpoint, reached through the web BFF at
 * /api/bff/comms/api/comms/public/unsubscribe?token=… (the List-Unsubscribe
 * header and the footer link of every non-transactional email).
 *
 *   POST — RFC 8058 one-click (body `List-Unsubscribe=One-Click`, form
 *          encoded) or the confirm button of the GET page. Records the
 *          (recipient, category) suppression. Idempotent.
 *   GET  — verifies the token and shows a confirm page; it never
 *          unsubscribes, because mail scanners and link previewers fetch
 *          every URL in a message (RFC 8058 §1).
 *
 * No auth: possession of the HMAC-signed token is the authority, and it can
 * only ever turn mail off for the one address and category it names.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { verifyUnsubscribeToken, type UnsubscribeClaim } from "../lib/unsubscribe.js";
import { addSuppression } from "../lib/email-suppression.js";
import { emitCommsAudit } from "../lib/audit.js";
import { publicUnsubscribeSchema } from "./schemas.js";

export const UNSUBSCRIBE_PATH = "/api/comms/public/unsubscribe";

const CATEGORY_LABELS: Record<string, string> = {
  marketing: "AIVO Learning news and offers",
  progress_digest: "weekly progress digests",
  celebrations: "milestone celebration emails",
  session_reminders: "session reminders",
  team_reminders: "learning-team contribution reminders",
  profile_updates: "learning-profile update emails",
  contribution_updates: "contribution acknowledgement emails",
};

function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? "these emails";
}

function tokenOf(req: FastifyRequest): unknown {
  const fromQuery = (req.query as Record<string, unknown> | undefined)?.token;
  if (typeof fromQuery === "string" && fromQuery) return fromQuery;
  const body = req.body as Record<string, unknown> | null | undefined;
  return body && typeof body === "object" ? body.token : undefined;
}

function wantsHtml(req: FastifyRequest): boolean {
  return /\btext\/html\b/.test(String(req.headers.accept ?? ""));
}

function page(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head><body style="font-family:Arial,sans-serif;max-width:480px;margin:48px auto;padding:0 16px;color:#0F172A;line-height:1.5;">${bodyHtml}</body></html>`;
}

function sendHtml(reply: FastifyReply, status: number, html: string) {
  return reply
    .code(status)
    .header("content-type", "text/html; charset=utf-8")
    .header("cache-control", "no-store")
    .send(html);
}

function badToken(req: FastifyRequest, reply: FastifyReply) {
  if (wantsHtml(req)) {
    return sendHtml(
      reply,
      400,
      page("Link not valid", `<h1 style="font-size:22px;">This unsubscribe link is not valid</h1><p>Use the unsubscribe link in a recent AIVO Learning email, or change your email preferences in your account settings.</p>`),
    );
  }
  return reply.code(400).send({ error: "invalid_token" });
}

export function registerUnsubscribeRoutes(app: FastifyInstance, db: any) {
  // Encapsulated so the form-body parser exists for this route only.
  app.register(async (scope) => {
    scope.addContentTypeParser(
      "application/x-www-form-urlencoded",
      { parseAs: "string", bodyLimit: 4096 },
      (_req, body, done) => {
        done(null, Object.fromEntries(new URLSearchParams(body as string)));
      },
    );

    scope.get(UNSUBSCRIBE_PATH, { schema: publicUnsubscribeSchema.get }, async (req, reply) => {
      const claim = verifyUnsubscribeToken(tokenOf(req));
      if (!claim) return badToken(req, reply);
      if (wantsHtml(req)) {
        return sendHtml(
          reply,
          200,
          page(
            "Unsubscribe",
            `<h1 style="font-size:22px;">Unsubscribe from ${categoryLabel(claim.category)}?</h1><p>You will stop receiving ${categoryLabel(claim.category)} from AIVO Learning. Account, security and billing emails are not affected.</p><form method="post"><button type="submit" style="font-size:16px;padding:12px 24px;border-radius:999px;border:0;background:#7C3AED;color:#fff;cursor:pointer;">Unsubscribe</button></form>`,
          ),
        );
      }
      return reply.header("cache-control", "no-store").send({ status: "confirm_required", category: claim.category });
    });

    scope.post(UNSUBSCRIBE_PATH, { schema: publicUnsubscribeSchema.post }, async (req, reply) => {
      const claim: UnsubscribeClaim | null = verifyUnsubscribeToken(tokenOf(req));
      if (!claim) return badToken(req, reply);
      const created = await addSuppression(db, {
        addressHash: claim.addressHash,
        category: claim.category,
        reason: "unsubscribe_link",
        source: "list_unsubscribe",
      });
      if (created) {
        await emitCommsAudit({
          db,
          request: req,
          eventType: "NOTIFICATION_PREFERENCE_UPDATED",
          tenantId: null,
          details: {
            kind: "email_unsubscribe",
            category: claim.category,
            addressHash: claim.addressHash.slice(0, 12),
          },
        });
      }
      if (wantsHtml(req)) {
        return sendHtml(
          reply,
          200,
          page(
            "Unsubscribed",
            `<h1 style="font-size:22px;">You're unsubscribed</h1><p>You will no longer receive ${categoryLabel(claim.category)} from AIVO Learning. Account, security and billing emails are not affected.</p>`,
          ),
        );
      }
      return reply.header("cache-control", "no-store").send({ status: "unsubscribed", category: claim.category });
    });
  });
}
