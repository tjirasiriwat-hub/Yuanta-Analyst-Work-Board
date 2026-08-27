"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/i18n/provider";
import { useAnalysts } from "@/components/AnalystsProvider";
import { AnalystPicker } from "@/components/AnalystPicker";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DateInput } from "@/components/DateInput";
import { ExportDialog } from "@/components/ExportDialog";
import { LiveBadge } from "@/components/LiveBadge";
import { useToast } from "@/components/Toast";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  LoadingRow,
  inputClass,
} from "@/components/ui";
import { api, ApiError, qs } from "@/lib/client";
import { formatDate, todayISO } from "@/lib/dates";
import { errorKey, fieldErrorKey, fieldErrors } from "@/lib/errors";
import { RESEARCH_TYPES, type Publication, type ResearchType } from "@/lib/types";
import { useRealtime } from "@/lib/useRealtime";

type FormState = {
  publication_date: string;
  stock_symbol: string;
  research_type: ResearchType | "";
  other_type: string;
  analyst_ids: string[];
};

const emptyForm = (): FormState => ({
  publication_date: todayISO(),
  stock_symbol: "",
  research_type: "",
  other_type: "",
  analyst_ids: [""],
});

type Filters = { from: string; to: string; stock: string; analyst: string; type: string };
const emptyFilters: Filters = { from: "", to: "", stock: "", analyst: "", type: "" };

export default function ResearchPage() {
  const { t } = useI18n();
  const { analysts, selectable } = useAnalysts();
  const { notify } = useToast();

  const [publications, setPublications] = useState<Publication[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState<Filters>(emptyFilters);

  const [form, setForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState<Publication | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [confirm, setConfirm] = useState<Publication | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const filterQuery = useMemo(
    () =>
      qs({
        from: filters.from,
        to: filters.to,
        stock: filters.stock,
        analyst: filters.analyst,
        type: filters.type,
      }).replace(/^\?/, ""),
    [filters],
  );
  const hasFilters = filterQuery.length > 0;

  const load = useCallback(async () => {
    try {
      setPublications(
        await api.get<Publication[]>(`/api/publications${filterQuery ? `?${filterQuery}` : ""}`),
      );
    } catch (error) {
      notify(t(errorKey(error)), "error");
    } finally {
      setLoading(false);
    }
  }, [filterQuery, notify, t]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  const connected = useRealtime("publications", () => void load());
  // Analyst names are shown here, so a rename must refresh this view too.
  useRealtime("analysts", () => void load());

  const resetForm = () => {
    setForm(emptyForm());
    setEditing(null);
    setErrors({});
  };

  const startEdit = (publication: Publication) => {
    setEditing(publication);
    setErrors({});
    setForm({
      publication_date: publication.publication_date,
      stock_symbol: publication.stock_symbol,
      research_type: publication.research_type,
      other_type: publication.other_type ?? "",
      analyst_ids: publication.analysts.length
        ? publication.analysts.map((a) => a.id)
        : [""],
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});

    const payload = {
      publication_date: form.publication_date,
      stock_symbol: form.stock_symbol,
      research_type: form.research_type,
      other_type: form.research_type === "other" ? form.other_type : null,
      analyst_ids: form.analyst_ids.filter(Boolean),
    };

    try {
      if (editing) {
        await api.put(`/api/publications/${editing.id}`, {
          ...payload,
          updated_at: editing.updated_at,
        });
        notify(t("toast.updated"));
        resetForm();
      } else {
        await api.post("/api/publications", payload);
        notify(t("toast.saved"));
        resetForm();
      }
      await load();
    } catch (error) {
      const fields = fieldErrors(error);
      if (Object.keys(fields).length > 0) {
        setErrors(
          Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, t(fieldErrorKey(v))])),
        );
      } else {
        notify(t(errorKey(error)), "error");
        if (error instanceof ApiError && [404, 409].includes(error.failure.status)) {
          resetForm();
          await load();
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!confirm) return;
    setDeleting(true);
    try {
      await api.del(`/api/publications/${confirm.id}`);
      notify(t("toast.deleted"));
      if (editing?.id === confirm.id) resetForm();
      setConfirm(null);
      await load();
    } catch (error) {
      notify(t(errorKey(error)), "error");
      setConfirm(null);
    } finally {
      setDeleting(false);
    }
  };

  const typeLabel = (publication: Publication) =>
    publication.research_type === "other"
      ? `${t("type.other")}: ${publication.other_type}`
      : t(`type.${publication.research_type}`);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-slate-800 sm:text-xl">{t("research.title")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <LiveBadge connected={connected} />
          <Button variant="ghost" onClick={() => setExportOpen(true)}>
            {t("nav.export")}
          </Button>
          <Link href="/research/dashboard">
            <Button variant="secondary">{t("research.dashboard")}</Button>
          </Link>
        </div>
      </div>

      {/* ---------------------------------------------------------------- form */}
      <Card>
        <CardHeader title={editing ? t("research.formEditTitle") : t("research.formTitle")} />
        <form onSubmit={submit} className="space-y-4 p-4 sm:p-5">
          {selectable.length === 0 && analysts.length === 0 ? (
            <div className="rounded-lg bg-amber-50 px-3.5 py-3 text-sm text-amber-800">
              {t("research.noAnalystsYet")}{" "}
              <Link href="/analysts" className="font-medium underline">
                {t("research.goToAnalysts")}
              </Link>
            </div>
          ) : null}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t("research.date")} required error={errors.publication_date}>
              {({ id, invalid }) => (
                <DateInput
                  id={id}
                  value={form.publication_date}
                  onChange={(publication_date) => setForm({ ...form, publication_date })}
                  invalid={invalid}
                />
              )}
            </Field>

            <Field label={t("research.stock")} required error={errors.stock_symbol}>
              {({ id, invalid }) => (
                <input
                  id={id}
                  value={form.stock_symbol}
                  onChange={(e) =>
                    setForm({ ...form, stock_symbol: e.target.value.toUpperCase() })
                  }
                  onBlur={(e) =>
                    setForm({ ...form, stock_symbol: e.target.value.trim().toUpperCase() })
                  }
                  placeholder={t("research.stockPlaceholder")}
                  className={`${inputClass(invalid)} uppercase`}
                />
              )}
            </Field>

            <Field label={t("research.type")} required error={errors.research_type}>
              {({ id, invalid }) => (
                <select
                  id={id}
                  value={form.research_type}
                  onChange={(e) =>
                    setForm({ ...form, research_type: e.target.value as ResearchType })
                  }
                  className={inputClass(invalid)}
                >
                  <option value="">{t("common.select")}</option>
                  {RESEARCH_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {t(`type.${type}`)}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            {form.research_type === "other" ? (
              <Field label={t("research.otherType")} required error={errors.other_type}>
                {({ id, invalid }) => (
                  <input
                    id={id}
                    value={form.other_type}
                    onChange={(e) => setForm({ ...form, other_type: e.target.value })}
                    placeholder={t("research.otherPlaceholder")}
                    className={inputClass(invalid)}
                  />
                )}
              </Field>
            ) : null}
          </div>

          <div className="max-w-md">
            <AnalystPicker
              value={form.analyst_ids}
              onChange={(analyst_ids) => setForm({ ...form, analyst_ids })}
              error={errors.analyst_ids}
              disabled={saving}
            />
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
            <Button type="submit" disabled={saving}>
              {saving ? t("common.saving") : editing ? t("common.update") : t("common.save")}
            </Button>
            {editing ? (
              <Button type="button" variant="ghost" onClick={resetForm} disabled={saving}>
                {t("common.cancel")}
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      {/* ------------------------------------------------------------- filters */}
      <Card>
        <CardHeader
          title={t("research.tableTitle")}
          hint={`${publications.length} ${t("common.records")}`}
          actions={
            hasFilters ? (
              <Button variant="ghost" size="sm" onClick={() => setFilters(emptyFilters)}>
                {t("common.clearFilter")}
              </Button>
            ) : null
          }
        />

        <div className="grid gap-3 border-b border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2 lg:grid-cols-5">
          <Field label={t("common.from")}>
            {({ id }) => (
              <DateInput
                id={id}
                value={filters.from}
                onChange={(from) => setFilters({ ...filters, from })}
              />
            )}
          </Field>
          <Field label={t("common.to")}>
            {({ id }) => (
              <DateInput
                id={id}
                value={filters.to}
                onChange={(to) => setFilters({ ...filters, to })}
              />
            )}
          </Field>
          <Field label={t("research.filterStock")}>
            {({ id }) => (
              <input
                id={id}
                value={filters.stock}
                onChange={(e) => setFilters({ ...filters, stock: e.target.value.toUpperCase() })}
                placeholder={t("common.search")}
                className={`${inputClass()} uppercase`}
              />
            )}
          </Field>
          <Field label={t("dashboard.analyst")}>
            {({ id }) => (
              <select
                id={id}
                value={filters.analyst}
                onChange={(e) => setFilters({ ...filters, analyst: e.target.value })}
                className={inputClass()}
              >
                <option value="">{t("common.all")}</option>
                {analysts.map((analyst) => (
                  <option key={analyst.id} value={analyst.id}>
                    {analyst.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label={t("research.type")}>
            {({ id }) => (
              <select
                id={id}
                value={filters.type}
                onChange={(e) => setFilters({ ...filters, type: e.target.value })}
                className={inputClass()}
              >
                <option value="">{t("common.all")}</option>
                {RESEARCH_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {t(`type.${type}`)}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>

        {/* --------------------------------------------------------------- table */}
        {loading ? (
          <LoadingRow label={t("common.loading")} />
        ) : publications.length === 0 ? (
          <EmptyState message={hasFilters ? t("common.emptyFiltered") : t("common.empty")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                  <th className="px-4 py-2.5 font-medium">{t("research.date")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("research.stock")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("research.type")}</th>
                  <th className="px-4 py-2.5 font-medium">{t("research.analysts")}</th>
                  <th className="px-4 py-2.5 text-right font-medium">{t("common.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {publications.map((publication) => (
                  <tr
                    key={publication.id}
                    className={`border-b border-slate-100 last:border-0 ${
                      editing?.id === publication.id ? "bg-brand-50/60" : ""
                    }`}
                  >
                    <td className="px-4 py-2.5 whitespace-nowrap tabular-nums text-slate-600">
                      {formatDate(publication.publication_date)}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">
                      {publication.stock_symbol}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{typeLabel(publication)}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {publication.analysts.map((analyst) => (
                          <Badge key={analyst.id} tone={analyst.active ? "brand" : "slate"}>
                            {analyst.name}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1.5">
                        <Button variant="ghost" size="sm" onClick={() => startEdit(publication)}>
                          {t("common.edit")}
                        </Button>
                        <Button variant="subtle" size="sm" onClick={() => setConfirm(publication)}>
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

      <ConfirmDialog
        open={confirm !== null}
        busy={deleting}
        message={
          confirm
            ? `${t("delete.message")} (${confirm.stock_symbol} · ${formatDate(confirm.publication_date)})`
            : undefined
        }
        onConfirm={remove}
        onCancel={() => setConfirm(null)}
      />

      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        filterQuery={filterQuery}
        hasFilters={hasFilters}
      />
    </div>
  );
}
