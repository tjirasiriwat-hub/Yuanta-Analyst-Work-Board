"use client";

import { useI18n } from "@/i18n/provider";
import { analystOptions, useAnalysts } from "./AnalystsProvider";
import { Button, inputClass } from "./ui";

/**
 * One-to-many analyst selector for a research publication.
 * Starts with a single dropdown; "+ Add Analyst" appends another. An analyst
 * already chosen is removed from the remaining dropdowns so the same person
 * cannot be credited twice on one publication.
 */
export function AnalystPicker({
  value,
  onChange,
  error,
  disabled,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  error?: string | null;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const { analysts } = useAnalysts();

  const setAt = (index: number, id: string) => {
    const next = [...value];
    next[index] = id;
    onChange(next);
  };

  const removeAt = (index: number) => {
    const next = value.filter((_, i) => i !== index);
    onChange(next.length > 0 ? next : [""]);
  };

  const taken = new Set(value.filter(Boolean));
  const canAdd = value.every(Boolean) && taken.size < analysts.filter((a) => a.active).length;

  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-slate-600">
        {t("research.analysts")}
        <span className="ml-0.5 text-rose-500">*</span>
      </span>

      <div className="space-y-2">
        {value.map((selected, index) => {
          const options = analystOptions(analysts, selected).filter(
            (a) => a.id === selected || !taken.has(a.id),
          );
          return (
            <div key={index} className="flex gap-2">
              <select
                value={selected}
                disabled={disabled}
                onChange={(e) => setAt(index, e.target.value)}
                className={inputClass(Boolean(error))}
                aria-label={`${t("research.analysts")} ${index + 1}`}
              >
                <option value="">{t("common.select")}</option>
                {options.map((analyst) => (
                  <option key={analyst.id} value={analyst.id}>
                    {analyst.name}
                    {analyst.active ? "" : ` (${t("common.inactive")})`}
                  </option>
                ))}
              </select>
              {value.length > 1 ? (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => removeAt(index)}
                  disabled={disabled}
                  aria-label={t("research.removeAnalyst")}
                  className="shrink-0 px-3"
                >
                  ✕
                </Button>
              ) : null}
            </div>
          );
        })}
      </div>

      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="mt-2"
        disabled={disabled || !canAdd}
        onClick={() => onChange([...value, ""])}
      >
        {t("research.addAnalyst")}
      </Button>

      {error ? (
        <p className="mt-1 text-xs text-rose-600" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
