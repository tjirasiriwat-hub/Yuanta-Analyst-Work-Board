"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/provider";
import { useAnalysts } from "@/components/AnalystsProvider";
import { useToast } from "@/components/Toast";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LiveBadge } from "@/components/LiveBadge";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  LoadingRow,
  Modal,
  inputClass,
} from "@/components/ui";
import { api, ApiError } from "@/lib/client";
import { errorKey, fieldErrorKey, fieldErrors } from "@/lib/errors";
import { useRealtime } from "@/lib/useRealtime";
import type { Analyst } from "@/lib/types";

export default function AnalystsPage() {
  const { t } = useI18n();
  const { analysts, loading, reload } = useAnalysts();
  const { notify } = useToast();
  const connected = useRealtime("analysts", () => void reload());

  const [editing, setEditing] = useState<Analyst | "new" | null>(null);
  const [name, setName] = useState("");
  const [active, setActive] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const [confirm, setConfirm] = useState<Analyst | null>(null);
  const [deleting, setDeleting] = useState(false);

  const openNew = () => {
    setEditing("new");
    setName("");
    setActive(true);
    setErrors({});
  };

  const openEdit = (analyst: Analyst) => {
    setEditing(analyst);
    setName(analyst.name);
    setActive(analyst.active);
    setErrors({});
  };

  const submit = async () => {
    setBusy(true);
    setErrors({});
    try {
      if (editing === "new") {
        await api.post("/api/analysts", { name, active });
        notify(t("toast.saved"));
      } else if (editing) {
        await api.put(`/api/analysts/${editing.id}`, {
          name,
          active,
          updated_at: editing.updated_at,
        });
        notify(t("toast.updated"));
      }
      setEditing(null);
      await reload();
    } catch (error) {
      const fields = fieldErrors(error);
      if (Object.keys(fields).length > 0) {
        setErrors(
          Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, t(fieldErrorKey(v))])),
        );
      } else {
        notify(t(errorKey(error)), "error");
        if (error instanceof ApiError && error.failure.status === 409) await reload();
      }
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm) return;
    setDeleting(true);
    try {
      await api.del(`/api/analysts/${confirm.id}`);
      notify(t("toast.deleted"));
      setConfirm(null);
      await reload();
    } catch (error) {
      if (error instanceof ApiError && error.failure.error === "in_use") {
        notify(t("analysts.deleteBlocked"), "warning");
      } else {
        notify(t(errorKey(error)), "error");
      }
      setConfirm(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-800 sm:text-xl">{t("analysts.title")}</h1>
          <p className="text-sm text-slate-500">{t("analysts.desc")}</p>
        </div>
        <div className="flex items-center gap-3">
          <LiveBadge connected={connected} />
          <Button onClick={openNew}>{t("analysts.add")}</Button>
        </div>
      </div>

      <Card>
        <CardHeader
          title={t("analysts.title")}
          hint={`${analysts.length} ${t("common.records")}`}
        />
        {loading ? (
          <LoadingRow label={t("common.loading")} />
        ) : analysts.length === 0 ? (
          <EmptyState message={t("analysts.empty")} icon="👥" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                  <th className="px-4 py-2.5 font-medium">{t("common.name")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("common.status")}</th>
                  <th className="px-4 py-2.5 text-right font-medium">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {analysts.map((analyst) => (
                  <tr key={analyst.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-2.5 font-medium text-slate-800">{analyst.name}</td>
                    <td className="px-4 py-2.5">
                      <Badge tone={analyst.active ? "emerald" : "slate"}>
                        {analyst.active ? t("common.active") : t("common.inactive")}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => openEdit(analyst)}>
                          {t("common.edit")}
                        </Button>
                        <Button variant="subtle" size="sm" onClick={() => setConfirm(analyst)}>
                          {t("common.delete")}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={editing !== null}
        title={editing === "new" ? t("analysts.add") : t("analysts.edit")}
        onClose={() => setEditing(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)} disabled={busy}>
              {t("common.cancel")}
            </Button>
            <Button onClick={submit} disabled={busy}>
              {busy
                ? t("common.saving")
                : editing === "new"
                  ? t("common.save")
                  : t("common.update")}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={t("analysts.name")} required error={errors.name}>
            {({ id, invalid }) => (
              <input
                id={id}
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !busy) void submit();
                }}
                placeholder={t("analysts.namePlaceholder")}
                className={inputClass(invalid)}
                autoFocus
              />
            )}
          </Field>

          <label className="flex items-start gap-2.5 rounded-lg bg-slate-50 p-3">
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="mt-0.5 size-4 accent-brand-700"
            />
            <span className="text-sm">
              <span className="font-medium text-slate-700">{t("common.active")}</span>
              <span className="mt-0.5 block text-xs leading-snug text-slate-500">
                {t("analysts.activeHelp")}
              </span>
            </span>
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirm !== null}
        busy={deleting}
        message={confirm ? `${t("delete.message")} (${confirm.name})` : undefined}
        onConfirm={remove}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
