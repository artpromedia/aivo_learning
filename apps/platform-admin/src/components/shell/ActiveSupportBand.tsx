import "server-only";
import { getTranslations } from "next-intl/server";
import { Permission, hasPermission } from "@aivo/security/permissions";
import { mayManage, type PlatformSessionView } from "@/lib/auth/console";
import { svcJsonMeta } from "@/lib/platform-api/server";
import { parseSupportSession, classifySupportSession } from "@/lib/platform-api/d05-support-state";
import { EndOwnSession } from "./EndOwnSession";
import styles from "./PlaneFrame.module.css";

// Read only the current actor. Fetching the history would bring unrelated
// sessions and consent records into a layout shared by every route.
export async function ActiveSupportBand({ session }: { session: PlatformSessionView }) {
  if (!hasPermission(session.permissions, Permission.PlatformRead) || !mayManage(session, "impersonation")) return null;
  const [source, t, labels, action] = await Promise.all([
    svcJsonMeta("identity", "/api/impersonation/active"),
    getTranslations("platformB.supportViewState"),
    getTranslations("platformB.permissionStates"),
    getTranslations("platformB.impersonation.client"),
  ]);
  const unknown = <div className={styles.band} role="status">{t("activeUnknown")}</div>;
  if (!source.ok || !source.body || typeof source.body !== "object" || !("active" in source.body)) return unknown;
  if (source.body.active === null) return null;
  try {
    const current = parseSupportSession(source.body.active);
    if (!current.id || !current.subjectId || !current.endsAt || current.actorId !== session.operatorId ||
        classifySupportSession(current, Date.now()) !== "active") return unknown;
    return (
      <div className={styles.band} role="status">
        <strong>{labels("impersonationBand")}</strong>
        <span>{t("fields.actorId")} <bdi>{current.actorId}</bdi></span>
        <span>{t("fields.subjectId")} <bdi>{current.subjectId}</bdi></span>
        <span>{t("fields.tenantId")} <bdi>{current.tenantId || t("notRecorded")}</bdi></span>
        <span>{t("fields.endsAt")} <bdi>{current.endsAt}</bdi></span>
        <EndOwnSession key={current.id} sessionId={current.id} label={action("endSession")} failure={t("activeUnknown")} />
      </div>
    );
  } catch {
    return unknown;
  }
}
