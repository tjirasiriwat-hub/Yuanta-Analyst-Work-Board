"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/provider";
import { useToast } from "@/components/Toast";
import { Button, Modal } from "./ui";

/**
 * Excel export. The file is generated on the server from the database, so what
 * is exported is always real data - either everything, or exactly the rows the
 * current filters select.
 */
export function ExportDialog({
  open,
  onClose,
  filterQuery,
  hasFilters,
}: {
  open: boolean;
  onClose: () => void;
  /** Query string (without "?") describing the caller's current filters. */
  filterQuery: string;
  hasFilters: boolean;
}) {
  const { t } = useI18n();
  const { notify } = useToast();
  const [scope, setScope] = useState<"filtered" | "all">("filtered");
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const query = scope === "filtered" && hasFilters ? `?${filterQuery}` : "";
      const response = await fetch(`/api/export${query}`);
      if (!response.ok) throw new Error("export_failed");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `yuanta-analyst-work-board-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      notify(t("toast.exported"));
      onClose();
    } catch {
      notify(t("error.generic"), "error");
    } finally {
      setBusy(false);
    }
  };

  const options = [
    { value: "filtered" as const, label: t("export.filtered"), disabled: !hasFilters },
    { value: "all" as const, label: t("export.all"), disabled: false },
  ];

  return (
    <Modal
      open={open}
      title={t("export.title")}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("common.cancel")}
          </Button>
          <Button onClick={download} disabled={busy}>
            {busy ? t("export.preparing") : t("export.download")}
          </Button>
        </>
      }
    >
      <fieldset className="space-y-2">
        <legend className="mb-2 text-xs font-medium text-slate-600">{t("export.scope")}</legend>
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm ${
              option.disabled
                ? "cursor-not-allowed border-slate-200 text-slate-400"
                : "cursor-pointer border-slate-200 hover:bg-slate-50"
            } ${scope === option.value && !option.disabled ? "border-brand-400 bg-brand-50" : ""}`}
          >
            <input
              type="radio"
              name="export-scope"
              value={option.value}
              checked={scope === option.value}
              disabled={option.disabled}
              onChange={() => setScope(option.value)}
              className="size-4 accent-brand-700"
            />
            {option.label}
          </label>
        ))}
      </fieldset>
    </Modal>
  );
}
