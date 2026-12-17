import * as React from "react";
import { AppState, Platform, ScrollView } from "react-native";
import { Text } from "../components/ApprovedType";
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
import { LEARNER_STAGE_TOKENS as T } from "@aivo/design-tokens";
import { StageAction } from "@mobile/components/learner-stage/StageAction.native";
import { Notice, lxStyles as styles } from "@mobile/components/learning-experience/ui";
import { MobileCard, MobileHeader, MobileListRow, MobileThemeProvider } from "@mobile/components/mobile-foundation";

const STAGE_PREFS = {
  theme: "light" as const,
  band: "middle" as const,
  reducedMotion: false,
  quiet: false,
  soundEnabled: true,
  hapticsEnabled: false,
  dir: "ltr" as const,
};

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
  const [catalogLoaded, setCatalogLoaded] = React.useState(false);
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

  const loadCatalog = React.useCallback(async (isActive: () => boolean = () => true) => {
    if (!learnerId || !offlineAvailable) return;
    setLoading(true);
    try {
      const result = await getOfflineCatalog(learnerId);
      if (!isActive()) return;
      if (result?.ok) {
        setPackages(result.data.packages);
        setCatalogDisabled(false);
        setCatalogLoaded(true);
        setErrors((old) => {
          const next = { ...old };
          delete next.catalog;
          return next;
        });
      } else if (result && (result.error === "feature_disabled" || result.status === 503)) {
        setCatalogDisabled(true);
        setPackages([]);
        setCatalogLoaded(false);
      } else {
        setErrors((old) => ({ ...old, catalog: result?.error ?? "unavailable" }));
        setCatalogLoaded(false);
      }
    } catch {
      if (isActive()) {
        setErrors((old) => ({ ...old, catalog: "unavailable" }));
        setCatalogLoaded(false);
      }
    } finally {
      if (isActive()) setLoading(false);
    }
  }, [learnerId, offlineAvailable]);

  React.useEffect(() => {
    let active = true;
    void loadCatalog(() => active);
    return () => { active = false; };
  }, [loadCatalog]);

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
  // Verified, still-authorized packages stay listed from the on-device store
  // even when the network catalog read fails or omits them.
  const deviceReady = Object.values(records).filter((record) => canVerify && record.status.state === "ready"
    && record.grantStatus === "ready" && !packages.some((item) => item.packageId === record.packageId));
  const unit = useTranslations("mobileLearnerAuthA.learnerDownloads");
  const screenTitle = unit("title");
  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) {
      const kb = bytes / 1024;
      return `${kb % 1 === 0 ? kb.toFixed(0) : kb.toFixed(1)} KB`;
    }
    const mb = bytes / (1024 * 1024);
    return `${mb % 1 === 0 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
  };
  return (
    <MobileThemeProvider tone="learner">
      <ScrollView
        contentContainerStyle={[
          styles.page,
          { backgroundColor: T.themes.light.background, gap: T.geometry.gap, padding: T.geometry.compactInset, flexGrow: 1 },
        ]}
        testID="learner-downloads-root"
      >
        <MobileHeader title={screenTitle} />
        {!learnerId ? (
          <MobileCard title={actionText("mobileFoundation.permissionTitle")}>
            <Text style={styles.body}>{actionText("mobileFoundation.permissionBody")}</Text>
          </MobileCard>
        ) : !offlineAvailable || catalogDisabled ? (
          <MobileCard title={screenTitle}>
            <Text style={styles.body}>{t("offline.appOnly")}</Text>
          </MobileCard>
        ) : loading ? (
          <MobileCard title={actionText("mobileFoundation.loadingTitle")} testID="learner-downloads-loading">
            <Text style={styles.body}>{t("offline.loading")}</Text>
          </MobileCard>
        ) : errors.catalog ? (
          <MobileCard title={actionText("mobileFoundation.unavailableTitle")} testID="learner-downloads-unavailable">
            <Text style={styles.body}>{t("offline.needsConnection")}</Text>
            <StageAction
              actionId="learner-downloads-retry"
              label={actionText("mobileFoundation.retry")}
              minimumTarget={T.geometry.target}
              preferences={STAGE_PREFS}
              onPress={() => void loadCatalog()}
            >
              {actionText("mobileFoundation.retry")}
            </StageAction>
          </MobileCard>
        ) : catalogLoaded && packages.length === 0 ? (
          <MobileCard title={actionText("mobileFoundation.emptyTitle")} testID="learner-downloads-empty">
            <Text style={styles.body}>{actionText("mobileFoundation.emptyBody")}</Text>
          </MobileCard>
        ) : null}
        {learnerId && offlineAvailable && !catalogDisabled ? packages.map((item) => {
      const record = records[item.packageId];
      const status = record?.status;
      return <MobileCard key={item.packageId} style={styles.card} title={item.title} testID={`offline-package-${item.packageId}`}>
        <Text style={styles.body}>{`${t("offline.size")}: ${item.totalBytes > 0 ? formatBytes(item.totalBytes) : actionText("mobileFoundation.unavailableTitle")}`}</Text>
        <Text style={styles.body}>{`${t("offline.languages")}: ${item.languages.length ? item.languages.join(", ") : actionText("mobileFoundation.unavailableTitle")}`}</Text>
        <Text style={styles.body}>{`${t("offline.accessModes")}: ${item.accessModes.length ? item.accessModes.join(", ") : actionText("mobileFoundation.unavailableTitle")}`}</Text>
        {item.objectives.length ? <Text style={styles.body}>{item.objectives.map((objective) => objective.label).join(", ")}</Text> : null}
        <Text style={styles.body}>{`${t("offline.supports")}: ${item.worksOffline.join(", ") || t("offline.no")}`}</Text>
        {item.notAvailableOffline.length ? <Text style={styles.body}>{`${t("offline.unsupported")}: ${item.notAvailableOffline.join(", ")}`}</Text> : null}
        {canVerify && status?.state === "ready" && record?.grantStatus === "ready" ? <MobileListRow title={t("offline.savedForLater")} /> : null}
        {status?.state === "downloading" ? <Notice>{status.bytesTotal > 0 ? `${t("offline.loading")} · ${formatBytes(status.bytesDone)} / ${formatBytes(status.bytesTotal)}` : t("offline.loading")}</Notice> : null}
        {status?.state === "interrupted" ? <Notice>{t("offline.needsConnection")}</Notice> : null}
        {status?.state === "expired" || status?.state === "update_needed"
          ? <Notice>{t("offline.needsConnection")}</Notice>
          : null}
        {status?.state === "failed" ? <Notice>{t("offline.needsConnection")}</Notice> : null}
        {record?.evidenceState === "pending_validation" || errors[item.packageId] === "pending_validation"
          ? <Notice>{t("offline.waitingToCheck")}</Notice>
          : null}
        {record?.contactActions?.includes("correct_device_clock")
          ? <Notice>{t("offline.clockCheck")}</Notice>
          : null}
          {errors[item.packageId] && errors[item.packageId] !== "pending_validation"
          ? <Notice>
            {errors[item.packageId] === "manifest_verification_unavailable"
              ? t("offline.verifyUnavailable")
              : errors[item.packageId] === "storage_insufficient"
                ? t("offline.storageInsufficient")
                : t("offline.needsConnection")}
          </Notice>
          : null}
        {canVerify && status?.state !== "ready" ? (
          <StageAction
            actionId={`offline-download-${item.packageId}`}
            label={status?.state === "interrupted" ? actionText("common.actions.tryAgain") : actionText("common.actions.download")}
            primary
            busy={status?.state === "downloading"}
            minimumTarget={T.geometry.target}
            preferences={STAGE_PREFS}
            onPress={() => void download(item)}
          >
            {status?.state === "interrupted" ? actionText("common.actions.tryAgain") : actionText("common.actions.download")}
          </StageAction>
        ) : null}
      </MobileCard>;
        }) : null}
        {learnerId && offlineAvailable && !catalogDisabled ? deviceReady.map((record) => <MobileCard key={`device-${record.packageId}`} style={styles.card} title={record.manifest.objectives.map((objective) => objective.label).join(", ") || record.packageId} testID={`offline-device-package-${record.packageId}`}>
          <MobileListRow title={t("offline.savedForLater")} />
          <Text style={styles.body}>{`${t("offline.languages")}: ${record.manifest.languages.join(", ")}`}</Text>
          {errors.catalog ? <Notice>{t("offline.needsConnection")}</Notice> : null}
        </MobileCard>) : null}
        {!canVerify && learnerId && offlineAvailable && !catalogDisabled ? <Notice>{t("offline.verifyUnavailable")}</Notice> : null}
        {queueNotices}
      </ScrollView>
    </MobileThemeProvider>
  );
}
