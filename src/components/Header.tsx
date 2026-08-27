"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n/provider";
import { LANGUAGES, type Language } from "@/i18n/dictionary";

const NAV = [
  { href: "/research", key: "nav.research" },
  { href: "/meetings", key: "nav.meetings" },
  { href: "/analysts", key: "nav.analysts" },
] as const;

export function Header() {
  const { t, lang, setLang } = useI18n();
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-brand-800/40 bg-brand-900 text-white shadow-sm">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex h-14 items-center justify-between gap-3">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-sm font-bold tracking-tight">
              Y
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold sm:text-base">
                {t("app.title")}
              </span>
              <span className="hidden text-[11px] text-brand-200 sm:block">{t("app.subtitle")}</span>
            </span>
          </Link>

          <div
            className="flex shrink-0 items-center gap-0.5 rounded-lg bg-white/10 p-0.5"
            role="group"
            aria-label={t("lang.label")}
          >
            {LANGUAGES.map((code: Language) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                aria-pressed={lang === code}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  lang === code ? "bg-white text-brand-900" : "text-brand-100 hover:bg-white/10"
                }`}
              >
                {code === "th" ? "ไทย" : "EN"}
              </button>
            ))}
          </div>
        </div>

        <nav className="-mx-1 flex items-center gap-1 overflow-x-auto pb-1.5">
          {NAV.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors sm:text-sm ${
                  active ? "bg-white/15 text-white" : "text-brand-100 hover:bg-white/10"
                }`}
              >
                {t(item.key)}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
