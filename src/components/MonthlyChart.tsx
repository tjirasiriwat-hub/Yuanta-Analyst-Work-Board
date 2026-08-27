"use client";

import { useState } from "react";
import { useI18n } from "@/i18n/provider";
import { formatMonthLabel } from "@/lib/dates";

export type MonthlyPoint = { month: string; count: number };

/**
 * Responsive bar chart for publications per month. Hand-drawn SVG: no chart
 * dependency, works in every browser the team uses, and hovering a bar shows
 * the exact count for that month.
 */
export function MonthlyChart({ data }: { data: MonthlyPoint[] }) {
  const { t, lang } = useI18n();
  const [hovered, setHovered] = useState<number | null>(null);

  if (data.length === 0) {
    return (
      <p className="px-4 py-12 text-center text-sm text-slate-500">{t("dashboard.noData")}</p>
    );
  }

  const max = Math.max(1, ...data.map((d) => d.count));
  // Round the axis up to a friendly number so gridlines read well.
  const step = max <= 5 ? 1 : max <= 20 ? 5 : max <= 50 ? 10 : 25;
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);

  // Wide charts scroll horizontally instead of squeezing labels together.
  const barSlot = 56;
  const width = Math.max(data.length * barSlot, 320);
  const height = 220;
  const padding = { top: 12, right: 8, bottom: 34, left: 34 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const slot = plotWidth / data.length;
  const barWidth = Math.min(30, slot * 0.6);

  const y = (value: number) => padding.top + plotHeight - (value / top) * plotHeight;

  return (
    <div className="relative overflow-x-auto px-2 pt-3 pb-1">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        width={width}
        height={height}
        role="img"
        aria-label={t("dashboard.monthlyChart")}
        className="max-w-none"
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={padding.left}
              x2={width - padding.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            <text
              x={padding.left - 6}
              y={y(tick) + 3.5}
              textAnchor="end"
              className="fill-slate-400 text-[10px]"
            >
              {tick}
            </text>
          </g>
        ))}

        {data.map((point, index) => {
          const barX = padding.left + slot * index + (slot - barWidth) / 2;
          const barY = y(point.count);
          const barHeight = padding.top + plotHeight - barY;
          const active = hovered === index;
          return (
            <g
              key={point.month}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
            >
              {/* Full-height hit area keeps the tooltip easy to trigger. */}
              <rect
                x={padding.left + slot * index}
                y={padding.top}
                width={slot}
                height={plotHeight}
                fill="transparent"
              />
              <rect
                x={barX}
                y={barY}
                width={barWidth}
                height={Math.max(barHeight, point.count > 0 ? 2 : 0)}
                rx={3}
                className={active ? "fill-brand-800" : "fill-brand-500"}
              />
              {point.count > 0 ? (
                <text
                  x={barX + barWidth / 2}
                  y={barY - 4}
                  textAnchor="middle"
                  className="fill-slate-500 text-[10px] font-medium"
                >
                  {point.count}
                </text>
              ) : null}
              <text
                x={padding.left + slot * index + slot / 2}
                y={height - 12}
                textAnchor="middle"
                className={`text-[10px] ${active ? "fill-slate-700" : "fill-slate-400"}`}
              >
                {formatMonthLabel(point.month, lang)}
              </text>
            </g>
          );
        })}
      </svg>

      {hovered !== null ? (
        <div
          className="pointer-events-none absolute top-2 rounded-md bg-slate-800 px-2.5 py-1.5 text-xs whitespace-nowrap text-white shadow-lg"
          style={{
            left: Math.min(
              Math.max(padding.left + slot * hovered + slot / 2 - 50, 4),
              width - 110,
            ),
          }}
        >
          {formatMonthLabel(data[hovered].month, lang)} · {data[hovered].count}{" "}
          {t("dashboard.publications")}
        </div>
      ) : null}
    </div>
  );
}
