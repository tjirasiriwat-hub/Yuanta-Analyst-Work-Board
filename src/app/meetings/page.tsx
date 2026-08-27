"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/provider";
import { analystOptions, useAnalysts } from "@/components/AnalystsProvider";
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
import { addDays, formatLongDate, meetingTimeSlots, todayISO, weekdayName } from "@/lib/dates";
import { errorKey, fieldErrorKey, fieldErrors } from "@/lib/errors";
import { MEETING_TYPES, type Meeting, type MeetingType } from "@/lib/types";
import { useRealtime } from "@/lib/useRealtime";

const SLOTS = meetingTimeSlots();

type FormState = {
  analyst_id: string;
  company_symbol: string;
  meeting_date: string;
  meeting_time: string;
  meeting_type: MeetingType | "";
};

const emptyForm = (): FormState => ({
  analyst_id: "",
  company_symbol: "",
  meeting_date: todayISO(),
  meeting_time: "09:00",
  meeting_type: "",
});

export default function MeetingsPage() {
  const { t, lang } = useI18n();
  const { analysts } = useAnalysts();
  const { notify } = useToast();

  // Default view: today's meetings, so the team sees the day at a glance.
  const [range, setRange] = useState(() => ({ from: todayISO(), to: todayISO() }));
  const [analystFilter, setAnalystFilter] = useState("");
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);

  const [form, setForm] = useState<FormState>(emptyForm);
  const [editing, setEditing] = useState<Meeting | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [conflicts, setConflicts] = useState<Meeting[]>([]);

  const [confirm, setConfirm] = useState<Meeting | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const filterQuery = useMemo(
    () => qs({ from: range.from, to: range.to, analyst: analystFilter }).replace(/^\?/, ""),
    [range, analystFilter],
  );

  const load = useCallback(async () => {
    try {
      setMeetings(await api.get<Meeting[]>(`/api/meetings${filterQuery ? `?${filterQuery}` : ""}`));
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

  const connected = useRealtime("meetings", () => void load());
  // Analyst names are shown here, so a rename must refresh this view too.
  useRealtime("analysts", () => void load());

  // ------------------------------------------------- schedule conflict warning
  const conflictKey = `${form.analyst_id}|${form.meeting_date}|${form.meeting_time}|${editing?.id ?? ""}`;
  const conflictRequest = useRef(0);
  useEffect(() => {
    const [analyst, date, time, exclude] = conflictKey.split("|");
    if (!analyst || !date || !time) {
      setConflicts([]);
      return;
    }
    const token = ++conflictRequest.current;
    const timer = setTimeout(async () => {
      try {
        const found = await api.get<Meeting[]>(
          `/api/meetings/conflicts${qs({ analyst, date, time, exclude })}`,
        );
        if (token === conflictRequest.current) setConflicts(found);
      } catch {
        // A failed advisory check must never block the form.
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [conflictKey]);

  const resetForm = () => {
    setForm(emptyForm());
    setEditing(null);
    setErrors({});
    setConflicts([]);
  };

  const startEdit = (meeting: Meeting) => {
    setEditing(meeting);
    setErrors({});
    setForm({
      analyst_id: meeting.analyst_id,
      company_symbol: meeting.company_symbol,
      meeting_date: meeting.meeting_date,
      meeting_time: meeting.meeting_time,
      meeting_type: meeting.meeting_type,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setErrors({});
    try {
      if (editing) {
        await api.put(`/api/meetings/${editing.id}`, { ...form, updated_at: editing.updated_at });
        notify(t("toast.updated"));
      } else {
        await api.post("/api/meetings", form);
        notify(t("toast.saved"));
      }
      resetForm();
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
      await api.del(`/api/meetings/${confirm.id}`);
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

  // Group by date so a multi-day range reads as sections.
  const grouped = useMemo(() => {
    const map = new Map<string, Meeting[]>();
    for (const meeting of meetings) {
      const list = map.get(meeting.meeting_date) ?? [];
      list.push(meeting);
      map.set(meeting.meeting_date, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [meetings]);

  /** Same analyst, same date+time = flagged in the list. */
  const conflictIds = useMemo(() => {
    const seen = new Map<string, string[]>();
    for (const meeting of meetings) {
      const key = `${meeting.analyst_id}|${meeting.meeting_date}|${meeting.meeting_time}`;
      seen.set(key, [...(seen.get(key) ?? []), meeting.id]);
    }
    const flagged = new Set<string>();
    for (const ids of seen.values()) if (ids.length > 1) ids.forEach((id) => flagged.add(id));
    return flagged;
  }, [meetings]);

  const today = todayISO();
  const shortcuts = [
    { key: "yesterday", label: t("meetings.yesterday"), range: { from: addDays(today, -1), to: addDays(today, -1) } },
    { key: "today", label: t("meetings.today"), range: { from: today, to: today } },
    { key: "tomorrow", label: t("meetings.tomorrow"), range: { from: addDays(today, 1), to: addDays(today, 1) } },
    { key: "week", label: t("meetings.thisWeek"), range: { from: today, to: addDays(today, 6) } },
  ];
  const activeShortcut = shortcuts.find(
    (s) => s.range.from === range.from && s.range.to === range.to,
  )?.key;

  const isTodayOnly = range.from === today && range.to === today;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold text-slate-800 sm:text-xl">{t("meetings.title")}</h1>
        <div className="flex items-center gap-2">
          <LiveBadge connected={connected} />
          <Button variant="ghost" onClick={() => setExportOpen(true)}>
            {t("nav.export")}
          </Button>
        </div>
      </div>

      {/* ---------------------------------------------------------------- form */}
      <Card>
        <CardHeader title={editing ? t("meetings.formEditTitle") : t("meetings.formTitle")} />
        <form onSubmit={submit} className="space-y-4 p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Field label={t("meetings.analyst")} required error={errors.analyst_id}>
              {({ id, invalid }) => (
                <select
                  id={id}
                  value={form.analyst_id}
                  onChange={(e) => setForm({ ...form, analyst_id: e.target.value })}
                  className={inputClass(invalid)}
                >
                  <option value="">{t("common.select")}</option>
                  {analystOptions(analysts, form.analyst_id).map((analyst) => (
                    <option key={analyst.id} value={analyst.id}>
                      {analyst.name}
                      {analyst.active ? "" : ` (${t("common.inactive")})`}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <Field label={t("meetings.company")} required error={errors.company_symbol}>
              {({ id, invalid }) => (
                <input
                  id={id}
                  value={form.company_symbol}
                  onChange={(e) =>
                    setForm({ ...form, company_symbol: e.target.value.toUpperCase() })
                  }
                  onBlur={(e) =>
                    setForm({ ...form, company_symbol: e.target.value.trim().toUpperCase() })
                  }
                  placeholder={t("meetings.companyPlaceholder")}
                  className={`${inputClass(invalid)} uppercase`}
                />
              )}
            </Field>

            <Field label={t("meetings.date")} required error={errors.meeting_date}>
              {({ id, invalid }) => (
                <DateInput
                  id={id}
                  value={form.meeting_date}
                  onChange={(meeting_date) => setForm({ ...form, meeting_date })}
                  invalid={invalid}
                />
              )}
            </Field>

            <Field label={t("meetings.time")} required error={errors.meeting_time}>
              {({ id, invalid }) => (
                <select
                  id={id}
                  value={form.meeting_time}
                  onChange={(e) => setForm({ ...form, meeting_time: e.target.value })}
                  className={inputClass(invalid)}
                >
                  {SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot}
                    </option>
                  ))}
                </select>
              )}
            </Field>

            <Field label={t("meetings.type")} required error={errors.meeting_type}>
              {({ id, invalid }) => (
                <select
                  id={id}
                  value={form.meeting_type}
                  onChange={(e) =>
                    setForm({ ...form, meeting_type: e.target.value as MeetingType })
                  }
                  className={inputClass(invalid)}
                >
                  <option value="">{t("common.select")}</option>
                  {MEETING_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {t(`meetingType.${type}`)}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>

          {conflicts.length > 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3">
              <p className="text-sm font-medium text-amber-900">⚠ {t("meetings.conflictTitle")}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-amber-800">
                {t("meetings.conflictBody")}
              </p>
              <ul className="mt-2 space-y-0.5 text-xs text-amber-900">
                {conflicts.map((conflict) => (
                  <li key={conflict.id}>
                    • {conflict.meeting_time} — {conflict.company_symbol} —{" "}
                    {t(`meetingType.${conflict.meeting_type}`)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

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

      {/* ------------------------------------------------------------ schedule */}
      <Card>
        <CardHeader
          title={t("meetings.scheduleTitle")}
          hint={`${meetings.length} ${t("common.records")}`}
        />

        <div className="space-y-3 border-b border-slate-200 bg-slate-50/70 p-4">
          <div className="flex flex-wrap gap-1.5">
            {shortcuts.map((shortcut) => (
              <Button
                key={shortcut.key}
                size="sm"
                variant={activeShortcut === shortcut.key ? "primary" : "ghost"}
                onClick={() => setRange(shortcut.range)}
              >
                {shortcut.label}
              </Button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={t("common.from")}>
              {({ id }) => (
                <DateInput
                  id={id}
                  value={range.from}
                  onChange={(from) => setRange({ ...range, from })}
                />
              )}
            </Field>
            <Field label={t("common.to")}>
              {({ id }) => (
                <DateInput
                  id={id}
                  value={range.to}
                  onChange={(to) => setRange({ ...range, to })}
                />
              )}
            </Field>
            <Field label={t("meetings.analyst")}>
              {({ id }) => (
                <select
                  id={id}
                  value={analystFilter}
                  onChange={(e) => setAnalystFilter(e.target.value)}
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
          </div>
        </div>

        {loading ? (
          <LoadingRow label={t("common.loading")} />
        ) : grouped.length === 0 ? (
          <EmptyState
            message={isTodayOnly ? t("meetings.emptyToday") : t("common.emptyFiltered")}
            icon="📅"
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {grouped.map(([date, dayMeetings]) => (
              <section key={date}>
                <h3 className="sticky top-[104px] z-10 flex items-baseline gap-2 border-b border-slate-200 bg-slate-100/95 px-4 py-2 text-sm font-semibold text-slate-700 backdrop-blur">
                  {formatLongDate(date, lang)}
                  <span className="text-xs font-normal text-slate-500">
                    {weekdayName(date, lang)}
                  </span>
                  {date === today ? <Badge tone="brand">{t("meetings.today")}</Badge> : null}
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-left text-xs text-slate-500">
                        <th className="px-4 py-2 font-medium">{t("meetings.time")}</th>
                        <th className="px-4 py-2 font-medium">{t("meetings.analyst")}</th>
                        <th className="px-4 py-2 font-medium">{t("meetings.company")}</th>
                        <th className="px-4 py-2 font-medium">{t("meetings.type")}</th>
                        <th className="px-4 py-2 text-right font-medium">{t("common.actions")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dayMeetings.map((meeting) => (
                        <tr
                          key={meeting.id}
                          className={`border-b border-slate-50 last:border-0 ${
                            editing?.id === meeting.id ? "bg-brand-50/60" : ""
                          }`}
                        >
                          <td className="px-4 py-2.5 font-semibold tabular-nums whitespace-nowrap text-brand-800">
                            {meeting.meeting_time}
                          </td>
                          <td className="px-4 py-2.5 text-slate-700">
                            <span className="flex flex-wrap items-center gap-1.5">
                              {meeting.analyst_name}
                              {conflictIds.has(meeting.id) ? (
                                <Badge tone="amber">⚠ {t("meetings.conflictBadge")}</Badge>
                              ) : null}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-semibold text-slate-800">
                            {meeting.company_symbol}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600">
                            {t(`meetingType.${meeting.meeting_type}`)}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex justify-end gap-1.5">
                              <Button variant="ghost" size="sm" onClick={() => startEdit(meeting)}>
                                {t("common.edit")}
                              </Button>
                              <Button
                                variant="subtle"
                                size="sm"
                                onClick={() => setConfirm(meeting)}
                              >
                                {t("common.delete")}
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            ))}
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={confirm !== null}
        busy={deleting}
        message={
          confirm
            ? `${t("delete.message")} (${confirm.company_symbol} · ${confirm.meeting_time})`
            : undefined
        }
        onConfirm={remove}
        onCancel={() => setConfirm(null)}
      />

      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        filterQuery={filterQuery}
        hasFilters={filterQuery.length > 0}
      />
    </div>
  );
}
