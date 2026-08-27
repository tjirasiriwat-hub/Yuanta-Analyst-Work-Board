"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useI18n } from "@/i18n/provider";
import { useAnalysts } from "@/components/AnalystsProvider";
import { DateInput } from "@/components/DateInput";
import { LiveBadge } from "@/components/LiveBadge";
import { MonthlyChart, type MonthlyPoint } from "@/components/MonthlyChart";
import { useToast } from "@/components/Toast";
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  InfoHint,
  LoadingRow,
  inputClass,
} from "@/components/ui";
import { api, qs } from "@/lib/client";
import { monthsBetween, todayISO, toISO } from "@/lib/dates";
import { errorKey } from "@/lib/errors";
import { RESEARCH_TYPES, type Publication, type ResearchType } from "@/lib/types";
import { useRealtime } from "@/lib/useRealtime";

type Shortcut = "thisMonth" | "lastMonth" | "ytd" | "thisYear" | "allTime" | "custom";

function rangeFor(shortcut: Shortcut): { from: string; to: string } {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  switch (shortcut) {
    case "thisMonth":
      return { from: toISO(new Date(year, month, 1)), to: toISO(new Date(year, month + 1, 0)) };
    case "lastMonth":
      return { from: toISO(new Date(year, month - 1, 1)), to: toISO(new Date(year, month, 0)) };
    case "ytd":
      return { from: toISO(new Date(year, 0, 1)), to: todayISO() };
    case "thisYear":
      return { from: toISO(new Date(year, 0, 1)), to: toISO(new Date(year, 11, 31)) };
    default:
      return { from: "", to: "" };
  }
}

const SHORTCUTS: { key: Shortcut; label: string }[] = [
  { key: "thisMonth", label: "dashboard.thisMonth" },
  { key: "lastMonth", label: "dashboard.lastMonth" },
  { key: "ytd", label: "dashboard.ytd" },
  { key: "thisYear", label: "dashboard.thisYear" },
  { key: "allTime", label: "dashboard.allTime" },
];

export default function DashboardPage() {
  const { t } = useI18n();
  const { analysts } = useAnalysts();
  const { notify } = useToast();

  const [shortcut, setShortcut] = useState<Shortcut>("thisYear");
  const [range, setRange] = useState(() => rangeFor("thisYear"));
  const [analystId, setAnalystId] = useState("");
  const [researchType, setResearchType] = useState<ResearchType | "">("");

  const [publications, setPublications] = useState<Publication[]>([]);
  const [loading, setLoading] = useState(true);

  const query = useMemo(
    () => qs({ from: range.from, to: range.to, analyst: analystId, type: researchType }),
    [range, analystId, researchType],
  );

  const load = useCallback(async () => {
    try {
      setPublications(await api.get<Publication[]>(`/api/publications${query}`));
    } catch (error) {
      notify(t(errorKey(error)), "error");
    } finally {
      setLoading(false);
    }
  }, [query, notify, t]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  const connected = useRealtime("publications", () => void load());
  // Analyst names are shown here, so a rename must refresh this view too.
  useRealtime("analysts", () => void load());

  const applyShortcut = (key: Shortcut) => {
    setShortcut(key);
    setRange(rangeFor(key));
  };

  // ------------------------------------------------------------------ metrics
  const totals = useMemo(() => {
    const byType: Record<ResearchType, number> = {
      company_update: 0,
      analyst_note: 0,
      earnings_results: 0,
      other: 0,
    };
    for (const publication of publications) byType[publication.research_type] += 1;
    // Team total counts publications, not authorships, so co-authored research
    // is never double counted here.
    return { total: publications.length, byType };
  }, [publications]);

  const perAnalyst = useMemo(() => {
    const rows = new Map<
      string,
      { id: string; name: string; total: number; byType: Record<ResearchType, number> }
    >();
    for (const publication of publications) {
      for (const analyst of publication.analysts) {
        // Every credited analyst gets the publication counted for them.
        let row = rows.get(analyst.id);
        if (!row) {
          row = {
            id: analyst.id,
            name: analyst.name,
            total: 0,
            byType: {
              company_update: 0,
              analyst_note: 0,
              earnings_results: 0,
              other: 0,
            },
          };
          rows.set(analyst.id, row);
        }
        row.total += 1;
        row.byType[publication.research_type] += 1;
      }
    }
    return [...rows.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  }, [publications]);

  const monthly = useMemo<MonthlyPoint[]>(() => {
    if (publications.length === 0) return [];
    const counts = new Map<string, number>();
    for (const publication of publications) {
      const month = publication.publication_date.slice(0, 7);
      counts.set(month, (counts.get(month) ?? 0) + 1);
    }
    const sorted = [...counts.keys()].sort();
    // Fill the gaps so an empty month still shows on the axis.
    const from = range.from ? range.from.slice(0, 7) : sorted[0];
    const to = range.to ? range.to.slice(0, 7) : sorted[sorted.length - 1];
    const months = monthsBetween(`${from}-01`, `${to}-01`);
    const span = months.length > 0 && months.length <= 60 ? months : sorted;
    return span.map((month) => ({ month, count: counts.get(month) ?? 0 }));
  }, [publications, range]);

  const kpis = [
    { label: t("dashboard.totalPublications"), value: totals.total, primary: true },
    ...RESEARCH_TYPES.map((type) => ({
      label: t(`type.${type}`),
      value: totals.byType[type],
      primary: false,
    })),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-semibold text-slate-800 sm:text-xl">
            {t("dashboard.title")}
          </h1>
          <Link href="/research" className="text-sm text-brand-700 hover:underline">
            ← {t("dashboard.back")}
          </Link>
        </div>
        <LiveBadge connected={connected} />
      </div>

      {/* --------------------------------------------------------------- filters */}
      <Card>
        <CardHeader title={t("common.filter")} />
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap gap-1.5">
            {SHORTCUTS.map((item) => (
              <Button
                key={item.key}
                size="sm"
                variant={shortcut === item.key ? "primary" : "ghost"}
                onClick={() => applyShortcut(item.key)}
              >
                {t(item.label as Parameters<typeof t>[0])}
              </Button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label={t("common.from")}>
              {({ id }) => (
                <DateInput
                  id={id}
                  value={range.from}
                  onChange={(from) => {
                    setShortcut("custom");
                    setRange({ ...range, from });
                  }}
                />
              )}
            </Field>
            <Field label={t("common.to")}>
              {({ id }) => (
                <DateInput
                  id={id}
                  value={range.to}
                  onChange={(to) => {
                    setShortcut("custom");
                    setRange({ ...range, to });
                  }}
                />
              )}
            </Field>
            <Field label={t("dashboard.analyst")}>
              {({ id }) => (
                <select
                  id={id}
                  value={analystId}
                  onChange={(e) => setAnalystId(e.target.value)}
                  className={inputClass()}
                >
                  <option value="">{t("dashboard.allAnalysts")}</option>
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
                  value={researchType}
                  onChange={(e) => setResearchType(e.target.value as ResearchType | "")}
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
        </div>
      </Card>

      {loading ? (
        <Card>
          <LoadingRow label={t("common.loading")} />
        </Card>
      ) : (
        <>
          {/* ------------------------------------------------------------- KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            {kpis.map((kpi) => (
              <Card key={kpi.label} tone={kpi.primary ? "brand" : "plain"}>
                <div className="p-4">
                  <p
                    className={`flex items-center gap-1 text-xs ${
                      kpi.primary ? "text-brand-200" : "text-slate-500"
                    }`}
                  >
                    {kpi.label}
                    {kpi.primary ? <InfoHint text={t("dashboard.totalHint")} /> : null}
                  </p>
                  <p className="mt-1.5 text-2xl font-semibold tabular-nums">{kpi.value}</p>
                </div>
              </Card>
            ))}
          </div>

          {/* ----------------------------------------------------------- chart */}
          <Card>
            <CardHeader title={t("dashboard.monthlyChart")} />
            <MonthlyChart data={monthly} />
          </Card>

          {/* -------------------------------------------------- analyst summary */}
          <Card>
            <CardHeader
              title={t("dashboard.analystSummary")}
              hint={t("dashboard.analystSummaryHint")}
            />
            {perAnalyst.length === 0 ? (
              <EmptyState message={t("dashboard.noData")} icon="📈" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs text-slate-500">
                      <th className="px-4 py-2.5 font-medium">{t("dashboard.analyst")}</th>
                      <th className="px-4 py-2.5 text-right font-medium">{t("common.total")}</th>
                      {RESEARCH_TYPES.map((type) => (
                        <th key={type} className="px-4 py-2.5 text-right font-medium">
                          {t(`type.${type}`)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {perAnalyst.map((row) => (
                      <tr key={row.id} className="border-b border-slate-100 last:border-0">
                        <td className="px-4 py-2.5 font-medium text-slate-800">{row.name}</td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-brand-800">
                          {row.total}
                        </td>
                        {RESEARCH_TYPES.map((type) => (
                          <td
                            key={type}
                            className="px-4 py-2.5 text-right tabular-nums text-slate-600"
                          >
                            {row.byType[type]}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
