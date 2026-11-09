import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * Regression locks for the Settings Delete-account card (store compliance —
 * Apple 5.1.1(v) + Google Play account-deletion policy; web parity with
 * AccountDeletionSection). Same static source-contract style as
 * teacher-quizzes-writes.test.ts:
 *
 *   1. The entry point exists on the adult settings surface and every call
 *      goes through the shared api layer (get/request/cancel) — no local
 *      fabrication, no bespoke fetch.
 *   2. Learner sessions get NO delete entry (profiles belong to the parent).
 *   3. Two-tap confirm: the submit fires only from the ARMED branch.
 *   4. The pending card renders only from the (re-)read: every success branch
 *      calls deletion.reload(), and the render is gated on deletion.data.
 *   5. Success/failure banners are server-confirmed (inside res.status ===
 *      "success" / error branches), and all copy is i18n-keyed.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");
const src = read("apps/mobile/src/screens/Settings.tsx");

test("all deletion traffic goes through the shared api layer", () => {
  for (const call of [
    "api.getAccountDeletionRequest(",
    "api.requestAccountDeletion(",
    "api.cancelAccountDeletionRequest(",
  ]) {
    assert.ok(src.includes(call), `Settings must call ${call}...)`);
  }
});

test("the Delete-account card is rendered for adult roles only (learners excluded)", () => {
  assert.match(
    src,
    /role !== "learner" \? <DeleteAccountCard/,
    "DeleteAccountCard must be gated on role !== learner — learner profiles are deleted via the parent account",
  );
});

test("two-tap confirm: the POST fires only from the armed branch", () => {
  const armIdx = src.indexOf("setArmed(true)");
  const submitIdx = src.indexOf("const submitRequest");
  const postIdx = src.indexOf("await api.requestAccountDeletion()");
  assert.ok(armIdx > -1, "first tap must arm (setArmed(true))");
  assert.ok(submitIdx > -1 && postIdx > submitIdx, "the POST lives in the submitRequest handler");
  // The armed branch is what renders the confirm control that calls submitRequest.
  const armedBlock = src.slice(src.indexOf("{armed ? ("), src.indexOf("setArmed(true)"));
  assert.match(armedBlock, /submitRequest\(\)/, "the confirm tap inside the armed branch submits the request");
  assert.match(armedBlock, /armedWarning/, "the armed branch states the consequence before the confirming tap");
  assert.match(armedBlock, /keepAccount/, "the armed branch offers a way out (disarm)");
});

test("pending state renders only from the re-read (reload in every success branch)", () => {
  // Render is gated on the READ result, not local state.
  assert.match(src, /deletion\.status === "success" && deletion\.data \?/, "pending card renders from deletion.data (the GET read)");
  // Both mutations re-read on success.
  for (const anchor of ["await api.requestAccountDeletion()", "await api.cancelAccountDeletionRequest()"]) {
    const at = src.indexOf(anchor);
    assert.ok(at > -1, `${anchor} present`);
    const successBranch = src.slice(at, at + 400);
    assert.match(successBranch, /\.status === "success"/, `${anchor} result is checked`);
    assert.match(successBranch, /deletion\.reload\(\)/, `${anchor} success branch re-reads the request state`);
  }
});

test("banners are server-confirmed and i18n-keyed (no hardcoded copy)", () => {
  const cardIdx = src.indexOf("function DeleteAccountCard");
  const card = src.slice(cardIdx, src.indexOf("function RoleAccess"));
  assert.ok(cardIdx > -1, "DeleteAccountCard exists");
  // Success flashes only inside status === "success" branches.
  for (const key of ['t("requested")', 't("cancelled")']) {
    const at = card.indexOf(key);
    assert.ok(at > -1, `${key} used`);
    const before = card.lastIndexOf('.status === "success"', at);
    assert.ok(at - before < 200 && before > -1, `${key} flash is guarded by a server success check`);
  }
  // Failure path surfaces the FAILURE through the localized error adapter.
  // It used to assert `res.error?.message ?? t("requestFailed")` — which let
  // the service's English, engineer-facing text take precedence over this
  // screen's reviewed copy. The rejection must still reach the parent; it just
  // must not reach them in the backend's words.
  assert.match(card, /errorText\(res\.error, t\("requestFailed"\)\)/);
  assert.match(card, /errorText\(res\.error, t\("cancelFailed"\)\)/);
  assert.ok(!card.includes("error?.message"), "the raw backend message must not reach the UI");
  // Copy comes from the mobile settings namespace.
  assert.match(card, /useTranslations\("mobile\.pages\.settings\.deleteAccount"\)/);
});

test("processing requests explain why cancel is gone (reason, not silent removal)", () => {
  assert.match(src, /deletion\.data\.status === "processing" \?/, "processing branch exists");
  assert.match(src, /processingNote/, "processing branch renders the explanation string");
});

test("the i18n catalog carries the deleteAccount keys in every locale", () => {
  const locales = ["en", "es", "fr", "de", "pt", "hi", "zh", "ja", "ko", "ar"];
  for (const loc of locales) {
    const catalog = JSON.parse(read(`apps/web/messages/${loc}.json`)) as {
      mobile: { pages: { settings: { deleteAccount?: Record<string, string> } } };
    };
    const keys = catalog.mobile.pages.settings.deleteAccount;
    assert.ok(keys, `${loc}: mobile.pages.settings.deleteAccount missing`);
    for (const k of ["title", "body", "request", "armedWarning", "confirmTap", "pendingTitle", "pendingBody", "processingNote", "cancelRequest", "cancelled", "requested", "keepAccount"]) {
      assert.ok(typeof keys[k] === "string" && keys[k].length > 0, `${loc}: deleteAccount.${k} missing`);
    }
  }
});
