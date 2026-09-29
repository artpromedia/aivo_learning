"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Modal } from "@/components/primitives/Modal";
import { Input } from "@/components/primitives/Input";
import type { ConnectIntegrationInput } from "@/lib/api";

export type CanvasAuthMode = "oauth2" | "api_key";

export interface CanvasConnectValues {
  mode: CanvasAuthMode;
  canvasUrl: string;
  clientId: string;
  clientSecret: string;
  apiToken: string;
}

export type CanvasConnectError = "url" | "clientId" | "clientSecret" | "apiToken";

const MIN_SECRET = 8;

/** Normalize a district-entered instance URL to its https origin, or null. */
export function canvasOrigin(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Validate the form and build the connect payload. Returns the first field
 * error instead of a payload so the form can point at it.
 */
export function buildCanvasConnectInput(
  v: CanvasConnectValues,
): { input: ConnectIntegrationInput } | { error: CanvasConnectError } {
  const origin = canvasOrigin(v.canvasUrl);
  if (!origin) return { error: "url" };
  if (v.mode === "oauth2") {
    if (!v.clientId.trim()) return { error: "clientId" };
    if (v.clientSecret.trim().length < MIN_SECRET) return { error: "clientSecret" };
    return {
      input: {
        credentials: { clientId: v.clientId.trim(), clientSecret: v.clientSecret.trim() },
        config: { canvasUrl: origin, authMode: "oauth2" },
      },
    };
  }
  if (v.apiToken.trim().length < MIN_SECRET) return { error: "apiToken" };
  return {
    input: {
      credentials: { apiToken: v.apiToken.trim() },
      config: { canvasUrl: origin, authMode: "api_key" },
    },
  };
}

/**
 * Canvas connect form (district console). Canvas is per-district: the
 * district supplies its instance URL and either a Developer Key (OAuth2,
 * recommended) or an admin API token (pilot fallback). Secrets are sent once
 * and never rendered back.
 */
export function CanvasConnectDialog({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  /** Resolves to a service error message, or null on success. */
  onSubmit: (input: ConnectIntegrationInput) => Promise<string | null>;
}) {
  const t = useTranslations("admin.integrations.classroomSync.canvasConnect");
  const [values, setValues] = React.useState<CanvasConnectValues>({
    mode: "oauth2",
    canvasUrl: "",
    clientId: "",
    clientSecret: "",
    apiToken: "",
  });
  const [fieldError, setFieldError] = React.useState<CanvasConnectError | null>(null);
  const [serviceError, setServiceError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);

  React.useEffect(() => {
    if (!open) {
      setValues((cur) => ({ ...cur, clientSecret: "", apiToken: "" }));
      setFieldError(null);
      setServiceError(null);
      setPending(false);
    }
  }, [open]);

  const set = (key: keyof CanvasConnectValues) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setValues((cur) => ({ ...cur, [key]: value }));
    setFieldError(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const built = buildCanvasConnectInput(values);
    if ("error" in built) {
      setFieldError(built.error);
      return;
    }
    setPending(true);
    setServiceError(null);
    try {
      const error = await onSubmit(built.input);
      if (error) setServiceError(error);
    } catch {
      setServiceError(t("errorService"));
    } finally {
      setPending(false);
    }
  };

  const errorText: Record<CanvasConnectError, string> = {
    url: t("errorUrl"),
    clientId: t("errorClientId"),
    clientSecret: t("errorSecret"),
    apiToken: t("errorSecret"),
  };

  const field = (
    id: string,
    key: keyof CanvasConnectValues,
    label: string,
    err: CanvasConnectError,
    type: "text" | "password" | "url" = "text",
    placeholder?: string,
  ) => (
    <div>
      <label htmlFor={id} className="text-[12.5px] font-extrabold text-ink-2">{label}</label>
      <Input
        id={id}
        name={key}
        type={type}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={values[key]}
        onChange={set(key)}
        state={fieldError === err ? "error" : "default"}
        aria-invalid={fieldError === err}
        aria-describedby={fieldError === err ? `${id}-error` : undefined}
        containerClassName="mt-1"
      />
      {fieldError === err ? (
        <p id={`${id}-error`} className="mt-1 text-[12px] font-bold text-error">{errorText[err]}</p>
      ) : null}
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={pending ? () => {} : onClose}
      title={t("title")}
      description={t("description")}
      dataTestId="canvas-connect-dialog"
      dataState={pending ? "pending" : serviceError ? "error" : "idle"}
    >
      <form onSubmit={submit} className="grid gap-3.5" noValidate>
        <fieldset className="grid gap-1.5">
          <legend className="text-[12.5px] font-extrabold text-ink-2">{t("modeLabel")}</legend>
          {(["oauth2", "api_key"] as const).map((mode) => (
            <label key={mode} className="flex items-start gap-2 text-[13px] text-ink">
              <input
                type="radio"
                name="canvas-auth-mode"
                value={mode}
                checked={values.mode === mode}
                onChange={() => {
                  setValues((cur) => ({ ...cur, mode }));
                  setFieldError(null);
                }}
                className="mt-0.5"
              />
              <span>
                <span className="font-extrabold">{mode === "oauth2" ? t("modeOauth") : t("modeApiKey")}</span>
                <span className="block text-[12px] text-muted">
                  {mode === "oauth2" ? t("modeOauthBody") : t("modeApiKeyBody")}
                </span>
              </span>
            </label>
          ))}
        </fieldset>
        {field("canvas-url", "canvasUrl", t("urlLabel"), "url", "url", "https://district.instructure.com")}
        {values.mode === "oauth2" ? (
          <>
            {field("canvas-client-id", "clientId", t("clientIdLabel"), "clientId")}
            {field("canvas-client-secret", "clientSecret", t("clientSecretLabel"), "clientSecret", "password")}
          </>
        ) : (
          field("canvas-api-token", "apiToken", t("apiTokenLabel"), "apiToken", "password")
        )}
        <p className="text-[12px] text-muted">{t("secretNotice")}</p>
        {serviceError ? (
          <p role="alert" className="rounded-input border border-error bg-error/5 px-3 py-2 text-[12.5px] font-bold text-error">
            {serviceError}
          </p>
        ) : null}
        <div className="mt-1 flex gap-2.5">
          <button
            type="submit"
            disabled={pending}
            className="rounded-pill bg-primary px-4 py-2 text-[13px] font-extrabold text-white hover:bg-primary-dark disabled:opacity-60"
          >
            {pending ? t("submitting") : values.mode === "oauth2" ? t("submitOauth") : t("submitApiKey")}
          </button>
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="rounded-pill border border-default px-4 py-2 text-[13px] font-extrabold text-ink-2 hover:bg-surface"
          >
            {t("cancel")}
          </button>
        </div>
      </form>
    </Modal>
  );
}
