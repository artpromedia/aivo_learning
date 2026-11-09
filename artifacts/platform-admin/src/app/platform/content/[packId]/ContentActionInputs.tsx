import { useTranslations } from "next-intl";
import {
  CONTENT_WITHDRAWAL_REASON_MIN,
  type ContentAction,
  type ContentActionValues,
} from "@/lib/platform-api/content-lifecycle-workflow";

export function ContentActionInputs({
  action,
  values,
  disabled,
  onChange,
}: {
  action: ContentAction;
  values: ContentActionValues;
  disabled: boolean;
  onChange: (values: ContentActionValues) => void;
}) {
  const t = useTranslations("d05Operations");
  const fieldClass = "mt-1 block w-full rounded border p-2";
  const needsCell = [
    values.skillId,
    values.gradeBand,
    values.language,
    values.responseMode,
  ].some((value) => value.trim());
  return (
    <fieldset disabled={disabled} className="space-y-3">
      <legend className="font-semibold">{t(`actions.${action}`)}</legend>
      {action === "create_task" ? (
        <>
          <label className="block">
            {t("contentFields.kind")}
            <select
              className={fieldClass}
              value={values.kind}
              onChange={(event) =>
                onChange({
                  ...values,
                  kind: event.target.value as ContentActionValues["kind"],
                })
              }
            >
              <option value="author">{t("contentFields.author")}</option>
              <option value="review">{t("actions.review")}</option>
            </select>
          </label>
          <p>{t("contentFields.cellHint")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              ["skillId", "gradeBand", "language", "responseMode"] as const
            ).map((key) => (
              <label key={key} className="block">
                {t(`contentFields.${key}`)}
                <input
                  className={fieldClass}
                  required={needsCell}
                  minLength={1}
                  value={values[key]}
                  onChange={(event) =>
                    onChange({ ...values, [key]: event.target.value })
                  }
                />
              </label>
            ))}
          </div>
        </>
      ) : action === "review" ? (
        <>
          <label className="block">
            {t("contentFields.decision")}
            <select
              className={fieldClass}
              value={values.decision}
              onChange={(event) =>
                onChange({
                  ...values,
                  decision: event.target
                    .value as ContentActionValues["decision"],
                })
              }
            >
              <option value="changes_requested">
                {t("contentFields.changesRequested")}
              </option>
              <option value="approved">{t("contentFields.approved")}</option>
            </select>
          </label>
          <label className="block">
            {t("contentFields.note")}
            <textarea
              className={`${fieldClass} min-h-28`}
              maxLength={4000}
              value={values.note}
              onChange={(event) =>
                onChange({ ...values, note: event.target.value })
              }
            />
          </label>
        </>
      ) : action === "withdraw" ? (
        <>
          <label className="block">
            {t("contentFields.mode")}
            <select
              className={fieldClass}
              value={values.mode}
              onChange={(event) =>
                onChange({
                  ...values,
                  mode: event.target.value as ContentActionValues["mode"],
                })
              }
            >
              <option value="withdraw">{t("contentFields.withdraw")}</option>
              <option value="quarantine">
                {t("contentFields.quarantine")}
              </option>
            </select>
          </label>
          <label className="block">
            {t("contentFields.reason")}
            <textarea
              className={`${fieldClass} min-h-28`}
              required
              minLength={CONTENT_WITHDRAWAL_REASON_MIN}
              maxLength={4000}
              value={values.reason}
              onChange={(event) =>
                onChange({ ...values, reason: event.target.value })
              }
            />
          </label>
          <p>
            {t("contentFields.reasonHint", {
              min: CONTENT_WITHDRAWAL_REASON_MIN,
            })}
          </p>
        </>
      ) : null}
    </fieldset>
  );
}
