import * as React from "react";
import { AppState, Platform, Text, View } from "react-native";
import { useApp, useLearnerApiId } from "@mobile/AppContext";
import { useTranslations } from "@mobile/i18n";
import { currentDurableAccount } from "@mobile/lib/offline";
import {
  completeOfflineSession,
  contactOfflineGrant,
  createOfflineGrant,
  getOfflineCatalog,
  getOfflineManifestKeys,
  markOfflineGrantReady,
  reconcileOfflineGrant,
  removeOfflineGrant,
} from "@mobile/lib/learning-experience/api";
import { useLearningExperienceAvailability } from "@mobile/lib/learning-experience/capabilities";
import {
  contactAndReconcileOfflinePackage,
  checkOfflinePackageValidity,
  downloadOfflinePackage,
  offlinePackageDownloadsAvailable,
  OfflinePackageLifecycleError,
  type ManifestSignatureVerifier,
  type OfflineCatalogPackage,
  type OfflinePackageRecord,
} from "@mobile/lib/learning-experience/offlinePackages";
import { offlineOperationMessage, type QueuedOfflineOperation } from "@mobile/lib/learning-experience/offlineOperations";
import {
  getOrCreateOfflineDeviceId,
  offlineOperationStore,
  offlinePackageStore,
} from "@mobile/lib/learning-experience/persistence";
import { hashOfflinePackageFile, nativeOfflinePackageFileSystem } from "@mobile/lib/learning-experience/nativeFileSystem";
import { productionManifestSignatureVerifier } from "@mobile/lib/learning-experience/manifestSignatureVerifier";
import { Button, Heading, Notice, Page, lxStyles as styles } from "@mobile/components/learning-experience/ui";

/** Offline packages for the learner app (web /learner/downloads — app-only on the web side). */
export function LearnerDownloads() {
  return <LearnerDownloadsLifecycle verifier={productionManifestSignatureVerifier} />;
}

export function LearnerDownloadsLifecycle({ verifier }: { verifier?: ManifestSignatureVerifier } = {}) {
  const t = useTranslations("learningExperience");
  const actionText = useTranslations();
  const { currentUser } = useApp();
  const offlineAvailable = useLearningExperienceAvailability("offlinePackages");
  // Fail closed: both ids are null (never "") until the session provides them,
  // and every catalog / grant / store call below is gated on their presence.
  const accountId = currentDurableAccount() ?? currentUser?.userId ?? null;
  const learnerId = useLearnerApiId();
  const [packages, setPackages] = React.useState<OfflineCatalogPackage[]>([]);
  const [operations, setOperations] = React.useState<QueuedOfflineOperation[]>([]);
  const [records, setRecords] = React.useState<Record<string, OfflinePackageRecord>>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [catalogDisabled, setCatalogDisabled] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const recordsRef = React.useRef(records);
  const initialContacts = React.useRef(new Set<string>());
  recordsRef.current = records;
  const platform = Platform.OS === "ios" || Platform.OS === "android" ? Platform.OS : null;
  const canVerify = Boolean(platform && offlinePackageDownloadsAvailable(hashOfflinePackageFile, verifier));
  const transport = React.useMemo(() => ({
    createGrant: createOfflineGrant,
    manifestKeys: getOfflineManifestKeys,
    ready: markOfflineGrantReady,
    contact: contactOfflineGrant,
    reconcile: reconcileOfflineGrant,
    remove: removeOfflineGrant,
    completeSession: completeOfflineSession,
  }), []);

  React.useEffect(() => {
    if (!learnerId || !offlineAvailable) return;
    let active = true;
    setLoading(true);
    void getOfflineCatalog(learnerId).then((result) => {
      if (!active || !result) return;
      if (result.ok) {
        setPackages(result.data.packages);
        setCatalogDisabled(false);
        return;
      }
      if (result.error === "feature_disabled" || result.status === 503) {
        setCatalogDisabled(true);
        setPackages([]);
      } else {
        setErrors((old) => ({ ...old, catalog: result.error ?? "unavailable" }));
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [learnerId, offlineAvailable]);

  React.useEffect(() => {
    if (!accountId) return;
    let active = true;
    void Promise.all([offlinePackageStore.list(accountId), offlineOperationStore.list(accountId)]).then(async ([saved, items]) => {
      const byId: Record<string, OfflinePackageRecord> = {};
      for (const record of saved) {
        const catalogPackage = packages.find((candidate) => candidate.packageId === record.packageId);
        const checked = await checkOfflinePackageValidity(
          accountId,
          record.packageId,
          String(catalogPackage?.version ?? record.version),
          Date.now(),
          offlinePackageStore,
        );
        if (checked) byId[checked.packageId] = checked;
      }
      if (active) {
        setRecords(byId);
        setOperations(items);
      }
    }).catch(() => undefined);
    return () => { active = false; };
  }, [accountId, packages]);

  const reconnect = React.useCallback(async (record: OfflinePackageRecord) => {
    if (!accountId || !learnerId || !canVerify) return null;
    try {
      const deviceId = await getOrCreateOfflineDeviceId();
      const outcome = await contactAndReconcileOfflinePackage({
        accountId,
        learnerId,
        packageId: record.packageId,
        packageVersion: String(packages.find((item) => item.packageId === record.packageId)?.version ?? record.version),
        deviceId,
      }, {
        store: offlinePackageStore,
        operationStore: offlineOperationStore,
        fs: nativeOfflinePackageFileSystem,
        transport,
        onPendingValidation: (pendingRecord) => setRecords((old) => ({ ...old, [record.packageId]: pendingRecord })),
      });
      setRecords((old) => {
        const next = { ...old };
        if (outcome.record) next[record.packageId] = outcome.record;
        else delete next[record.packageId];
        return next;
      });
      setOperations(await offlineOperationStore.list(accountId));
      if (outcome.pendingValidation) setErrors((old) => ({ ...old, [record.packageId]: "pending_validation" }));
      else setErrors((old) => {
        const next = { ...old };
        delete next[record.packageId];
        return next;
      });
      return outcome;
    } catch {
      setErrors((old) => ({ ...old, [record.packageId]: "offline" }));
      return null;
    }
  }, [accountId, learnerId, canVerify, packages, transport]);

  React.useEffect(() => {
    if (!accountId || !learnerId || !platform || !offlineAvailable || !canVerify || catalogDisabled) return;
    for (const record of Object.values(records)) {
      const contactKey = `${accountId}:${record.packageId}`;
      if (!record.manifest.grantId || initialContacts.current.has(contactKey)) continue;
      initialContacts.current.add(contactKey);
      void reconnect(record);
    }
  }, [accountId, learnerId, platform, offlineAvailable, canVerify, catalogDisabled, records, reconnect]);

  React.useEffect(() => {
    if (!accountId || !learnerId || !platform || !offlineAvailable || !canVerify || catalogDisabled) return;
    const listener = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      for (const record of Object.values(recordsRef.current)) {
        if (record.manifest.grantId) void reconnect(record);
      }
    });
    return () => listener.remove();
  }, [accountId, learnerId, offlineAvailable, canVerify, catalogDisabled, reconnect, platform]);

  const download = async (item: OfflineCatalogPackage) => {
    if (!accountId || !learnerId) return;
    if (!platform) {
      setErrors((old) => ({ ...old, [item.packageId]: "unsupported_platform" }));
      return;
    }
    if (!canVerify) {
      setErrors((old) => ({ ...old, [item.packageId]: "manifest_verification_unavailable" }));
      return;
    }
    const previous = records[item.packageId];
    if (previous) {
      const contact = await reconnect(previous);
      if (!contact) return;
      if (!contact.actions.some((action) => ["continue", "finish_download", "renew_download", "update_package"].includes(action))) return;
    }
    setErrors((old) => {
      const next = { ...old };
      delete next[item.packageId];
      return next;
    });
    try {
      const deviceId = await getOrCreateOfflineDeviceId();
      const record = await downloadOfflinePackage({
        accountId,
        learnerId,
        packageId: item.packageId,
        packageVersion: item.version,
        deviceId,
        platform,
      }, {
        store: offlinePackageStore,
        fs: nativeOfflinePackageFileSystem,
        hashFile: hashOfflinePackageFile,
        verifier,
        transport,
        assetHeaders: { "x-aivo-device-id": deviceId },
      });
      setRecords((old) => ({ ...old, [item.packageId]: record }));
      if (previous) void reconnect(record);
    } catch (error) {
      const code = error instanceof OfflinePackageLifecycleError ? error.code : "network";
      setErrors((old) => ({ ...old, [item.packageId]: code }));
      const saved = await offlinePackageStore.get(accountId, item.packageId).catch(() => null);
      if (saved) setRecords((old) => ({ ...old, [item.packageId]: saved }));
      if (code === "feature_disabled") {
        setCatalogDisabled(true);
        setPackages([]);
      }
    }
  };

  const queueNotices = operations.flatMap((operation) => {
    const state = offlineOperationMessage(operation);
    return state ? [<Notice key={operation.opId}>{t(`offline.${state === "waiting_to_check" ? "waitingToCheck" : "needsConnection"}`)}</Notice>] : [];
  });
  if (!offlineAvailable || catalogDisabled) return <Page title={t("offline.title")}>
    <Notice>{t("offline.appOnly")}</Notice>
    {!canVerify ? <Notice>{"Can't verify downloads on this build yet."}</Notice> : null}
    {queueNotices}
  </Page>;
  return <Page title={t("offline.title")}>
    {loading ? <Notice>{t("offline.loading")}</Notice> : null}
    {packages.map((item) => {
      const record = records[item.packageId];
      const status = record?.status;
      return <View key={item.packageId} style={styles.card}>
        <Heading>{item.title}</Heading>
        <Text style={styles.body}>{`${t("offline.size")}: ${item.totalBytes} ${t("offline.bytes")}`}</Text>
        <Text style={styles.body}>{`${t("offline.languages")}: ${item.languages.join(", ")}`}</Text>
        <Text style={styles.body}>{`${t("offline.accessModes")}: ${item.accessModes.join(", ")}`}</Text>
        {item.objectives.length ? <Text style={styles.body}>{item.objectives.map((objective) => objective.label).join(", ")}</Text> : null}
        <Text style={styles.body}>{`${t("offline.supports")}: ${item.worksOffline.join(", ") || t("offline.no")}`}</Text>
        {item.notAvailableOffline.length ? <Text style={styles.body}>{`${t("offline.unsupported")}: ${item.notAvailableOffline.join(", ")}`}</Text> : null}
        {canVerify && status?.state === "ready" && record?.grantStatus === "ready" ? <Text style={styles.body}>{t("offline.availableInApp")}</Text> : null}
        {status?.state === "downloading" ? <Notice>{`${status.bytesDone}/${status.bytesTotal} ${t("offline.bytes")}`}</Notice> : null}
        {status?.state === "interrupted" ? <Notice>{t("offline.needsConnection")}</Notice> : null}
        {status?.state === "expired" || status?.state === "update_needed"
          ? <Notice>{t("offline.needsConnection")}</Notice>
          : null}
        {status?.state === "failed" ? <Notice>
          {t("offline.needsConnection")}
          {status.missing?.length ? ` · missing: ${status.missing.join(", ")}` : ""}
          {status.mismatched?.length ? ` · mismatched: ${status.mismatched.join(", ")}` : ""}
          {status.storage ? ` · storage: ${status.storage}` : ""}
        </Notice> : null}
        {record?.evidenceState === "pending_validation" || errors[item.packageId] === "pending_validation"
          ? <Notice>{t("offline.waitingToCheck")}</Notice>
          : null}
        {record?.contactActions?.includes("correct_device_clock")
          ? <Notice>Check your device date and time settings, then reconnect.</Notice>
          : null}
          {errors[item.packageId] && errors[item.packageId] !== "pending_validation"
          ? <Notice>
            {errors[item.packageId] === "manifest_verification_unavailable"
              ? "Can't verify downloads on this build yet."
              : errors[item.packageId] === "storage_insufficient"
                ? "Not enough free storage for this download. Free up space and try again."
                : t("offline.needsConnection")}
          </Notice>
          : null}
        {canVerify ? <Button
          label={status?.state === "interrupted" ? actionText("common.actions.tryAgain") : actionText("common.actions.download")}
          onPress={() => void download(item)}
          primary={!record || status?.state !== "ready"}
        /> : null}
        {canVerify && record?.status.state === "ready" && record.grantStatus === "ready"
          ? <Button label={actionText("common.actions.tryAgain")} onPress={() => void reconnect(record)} />
          : null}
      </View>;
    })}
    {!canVerify ? <Notice>{"Can't verify downloads on this build yet."}</Notice> : null}
    {errors.catalog ? <Notice>{t("offline.needsConnection")}</Notice> : null}
    {queueNotices}
  </Page>;
}
