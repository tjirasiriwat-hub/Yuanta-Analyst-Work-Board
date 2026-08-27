"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/i18n/provider";
import { useAnalysts } from "@/components/AnalystsProvider";
import { Card } from "@/components/ui";
import { api, qs } from "@/lib/client";
import { useRealtime } from "@/lib/useRealtime";
import { todayISO } from "@/lib/dates";
import type { Meeting, Publication } from "@/lib/types";

const SECTIONS = [
  {
    href: "/research",
    titleKey: "nav.research",
    descKey: "home.research.desc",
    icon: "📊",
  },
  {
    href: "/meetings",
    titleKey: "nav.meetings",
    descKey: "home.meetings.desc",
    icon: "📅",
  },
  {
    href: "/analysts",
    titleKey: "nav.analysts",
    descKey: "home.analysts.desc",
    icon: "👥",
  },
] as const;

export default function HomePage() {
  const { t } = useI18n();
  const { analysts } = useAnalysts();
  const [publicationCount, setPublicationCount] = useState<number | null>(null);
  const [meetingsToday, setMeetingsToday] = useState<number | null>(null);

  const load = useCallback(async () => {
    const today = todayISO();
    const [publications, meetings] = await Promise.all([
      api.get<Publication[]>("/api/publications").catch(() => [] as Publication[]),
      api
        .get<Meeting[]>(`/api/meetings${qs({ from: today, to: today })}`)
        .catch(() => [] as Meeting[]),
    ]);
    setPublicationCount(publications.length);
    setMeetingsToday(meetings.length);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useRealtime("publications", () => void load());
  useRealtime("meetings", () => void load());

  const stats = [
    { key: "home.stat.publications", value: publicationCount },
    { key: "home.stat.meetings", value: meetingsToday },
    { key: "home.stat.analysts", value: analysts.filter((a) => a.active).length },
  ] as const;

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-gradient-to-br from-brand-800 to-brand-950 px-5 py-6 text-white shadow-sm sm:px-7 sm:py-8">
        <h1 className="text-xl font-semibold sm:text-2xl">{t("app.title")}</h1>
        <p className="mt-1 text-sm text-brand-200">{t("home.welcome")}</p>

        <dl className="mt-5 grid grid-cols-3 gap-3 sm:max-w-xl">
          {stats.map((stat) => (
            <div key={stat.key} className="rounded-lg bg-white/10 px-3 py-2.5">
              <dd className="text-lg font-semibold tabular-nums sm:text-xl">
                {stat.value ?? "—"}
              </dd>
              <dt className="mt-0.5 text-[11px] leading-tight text-brand-200">{t(stat.key)}</dt>
            </div>
          ))}
        </dl>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SECTIONS.map((section) => (
          <Link key={section.href} href={section.href} className="group block">
            <Card className="h-full transition-shadow group-hover:border-brand-300 group-hover:shadow-md">
              <div className="flex h-full flex-col p-5">
                <span className="text-2xl" aria-hidden>
                  {section.icon}
                </span>
                <h2 className="mt-3 text-base font-semibold text-slate-800">
                  {t(section.titleKey)}
                </h2>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-slate-500">
                  {t(section.descKey)}
                </p>
                <span className="mt-4 text-sm font-medium text-brand-700 group-hover:underline">
                  {t("home.open")} →
                </span>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
