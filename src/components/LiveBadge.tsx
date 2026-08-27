"use client";

import { useI18n } from "@/i18n/provider";

/** Small indicator telling the user whether real-time sync is active. */
export function LiveBadge({ connected }: { connected: boolean }) {
  const { t } = useI18n();
  return (
    <span
      title={connected ? t("common.live") : t("common.offline")}
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ${
        connected ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
      }`}
    >
      <span
        className={`size-1.5 rounded-full ${connected ? "bg-emerald-500" : "bg-amber-500"}`}
        aria-hidden
      />
      {connected ? t("common.live") : t("common.offline")}
    </span>
  );
}
