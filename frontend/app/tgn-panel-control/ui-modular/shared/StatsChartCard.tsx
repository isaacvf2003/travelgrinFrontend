"use client";

import { type ReactNode, useEffect, useMemo, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { getCountryFlagUrl, normalizeVisibleText, pointsForLine } from "./helpers";
import { type ChartMode, type ChartPeriod, type ChartPoint, type EditorSectionTone } from "./types";

export function CountryFlagIcon({
  country,
  className = "h-3.5 w-5 rounded-[2px] object-cover shrink-0 shadow-xs",
}: {
  country: string;
  className?: string;
}) {
  const flagUrl = getCountryFlagUrl(country);
  if (!flagUrl) {
    return <span className="text-xs shrink-0">🌍</span>;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={flagUrl} alt={country} className={className} loading="lazy" />
  );
}

export type DashboardStatCardProps = {
  label: string;
  total: number;
  active: number;
  monthly: number;
  activeMonthly: number;
  tone: "blue" | "violet" | "emerald" | "rose";
};

export function DashboardStatCard({ label, total, active, monthly, activeMonthly, tone }: DashboardStatCardProps) {
  const tones = {
    blue: "from-blue-50 to-blue-100 border-blue-200 text-blue-700",
    violet: "from-violet-50 to-violet-100 border-violet-200 text-violet-700",
    emerald: "from-emerald-50 to-emerald-100 border-emerald-200 text-emerald-700",
    rose: "from-rose-50 to-rose-100 border-rose-200 text-rose-700",
  } as const;

  return (
    <div className={`rounded-2xl border bg-gradient-to-br ${tones[tone]} p-5 shadow-sm`}>
      <p className="text-xs font-semibold uppercase tracking-widest opacity-70">{normalizeVisibleText(label)}</p>
      <div className="mt-3 flex items-end justify-between">
        <div>
          <p className="text-4xl font-bold tracking-tight">{total.toLocaleString()}</p>
          <p className="text-xs opacity-70">en sistema</p>
        </div>
        <div className="text-right">
          <p className="text-xl font-semibold">{active.toLocaleString()}</p>
          <p className="text-xs opacity-70">activos</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 border-t border-black/10 pt-2 text-xs">
        <ArrowUpRight className="h-3.5 w-3.5" />
        <span>+{monthly.toLocaleString()} en el mes</span>
        <span className="opacity-70">· activos mes: {activeMonthly.toLocaleString()}</span>
      </div>
    </div>
  );
}

export function MiniBars({ values, tone }: { values: number[]; tone: "indigo" | "violet" | "emerald" | "rose" }) {
  const toneMap = {
    indigo: "bg-indigo-500/70",
    violet: "bg-violet-500/70",
    emerald: "bg-emerald-500/70",
    rose: "bg-rose-500/70",
  } as const;

  return (
    <div className="mt-4 flex h-24 items-end gap-1">
      {values.map((value, index) => (
        <div key={`${tone}-${index}`} className="flex-1 rounded-t-sm bg-slate-100">
          <div className={`w-full rounded-t-sm ${toneMap[tone]}`} style={{ height: `${Math.max(value, 8)}%` }} />
        </div>
      ))}
    </div>
  );
}

export type StatsChartCardProps = {
  title: string;
  labelA: string;
  labelB?: string;
  colorA: string;
  colorB?: string;
  single?: boolean;
  getData: (period: ChartPeriod, year: number) => ChartPoint[];
};

export function StatsChartCard({
  title,
  labelA,
  labelB,
  colorA,
  colorB = "#c7d2fe",
  single = false,
  getData,
}: StatsChartCardProps) {
  const [period, setPeriod] = useState<ChartPeriod>("months");
  const [mode, setMode] = useState<ChartMode>("bar");
  const [year, setYear] = useState(String(Math.max(2026, new Date().getFullYear())));
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const end = Math.max(2026, currentYear);
    return Array.from({ length: end - 2026 + 1 }, (_, index) => String(2026 + index));
  }, [currentYear]);

  useEffect(() => {
    if (yearOptions.includes(year)) return;
    setYear(yearOptions[yearOptions.length - 1] ?? "2026");
  }, [year, yearOptions]);

  const data = useMemo(() => getData(period, Number(year)), [getData, period, year]);
  const first = data.map((d) => d.a);
  const second = data.map((d) => d.b ?? 0);
  const max = Math.max(...data.flatMap((entry) => [entry.a, entry.b ?? 0]), 1);
  const yMax = Math.max(350, Math.ceil(max / 50) * 50);
  const yTicks = Array.from({ length: Math.floor(yMax / 50) + 1 }, (_, index) => index * 50);
  const svgWidth = 560;
  const svgHeight = 160;
  const chartPadding = { left: 34, right: 10, top: 8, bottom: 24 };
  const usableWidth = svgWidth - chartPadding.left - chartPadding.right;
  const usableHeight = svgHeight - chartPadding.top - chartPadding.bottom;

  const lineA = pointsForLine(first, svgWidth, svgHeight, yMax, chartPadding);
  const lineB = pointsForLine(second, svgWidth, svgHeight, yMax, chartPadding);

  return (
    <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-slate-700">{normalizeVisibleText(title)}</p>
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <div className="rounded-lg bg-slate-100 p-0.5">
            <button
              className={`rounded-md px-2 py-1 ${mode === "bar" ? "bg-white shadow text-slate-700" : "text-slate-400"}`}
              onClick={() => setMode("bar")}
            >
              Barras
            </button>
            <button
              className={`rounded-md px-2 py-1 ${mode === "line" ? "bg-white shadow text-slate-700" : "text-slate-400"}`}
              onClick={() => setMode("line")}
            >
              Líneas
            </button>
          </div>
          <div className="rounded-lg bg-slate-100 p-0.5">
            {(["days", "weeks", "months", "years"] as ChartPeriod[]).map((value) => (
              <button
                key={value}
                className={`rounded-md px-2 py-1 ${period === value ? "bg-white shadow text-indigo-600" : "text-slate-400"}`}
                onClick={() => setPeriod(value)}
              >
                {value === "days" ? "Días" : value === "weeks" ? "Semanas" : value === "months" ? "Meses" : "Años"}
              </button>
            ))}
          </div>
          {period !== "years" ? (
            <select
              className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs text-slate-600"
              value={year}
              onChange={(event) => setYear(event.target.value)}
            >
              {yearOptions.map((yearValue) => (
                <option key={yearValue} value={yearValue}>
                  {yearValue}
                </option>
              ))}
            </select>
          ) : null}
        </div>
      </div>

      <div className="relative">
        {hoverIndex !== null ? (
          <div className="absolute left-2 top-2 z-10 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow">
            <p className="font-semibold text-slate-700">{data[hoverIndex]?.label}</p>
            <p style={{ color: colorA }}>
              {normalizeVisibleText(labelA)}: {data[hoverIndex]?.a ?? 0}
            </p>
            {!single ? (
              <p style={{ color: colorB }}>
                {normalizeVisibleText(labelB ?? "")}: {data[hoverIndex]?.b ?? 0}
              </p>
            ) : null}
          </div>
        ) : null}

        {mode === "bar" ? (
          <div className="grid h-44 grid-cols-12 items-end gap-2">
            {data.map((item, index) => {
              const heightA = `${Math.max(6, (item.a / max) * 100)}%`;
              const heightB = `${Math.max(6, ((item.b ?? 0) / max) * 100)}%`;
              return (
                <div
                  key={`${item.label}-${index}`}
                  className="flex h-full flex-col items-center justify-end gap-1"
                  onMouseEnter={() => setHoverIndex(index)}
                  onMouseLeave={() => setHoverIndex(null)}
                >
                  <div className="flex h-[85%] w-full items-end justify-center gap-1">
                    <span className="w-2 rounded-t-sm" style={{ height: heightA, backgroundColor: colorA }} />
                    {!single ? <span className="w-2 rounded-t-sm" style={{ height: heightB, backgroundColor: colorB }} /> : null}
                  </div>
                  <span className="text-[10px] text-slate-400">{item.label}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="h-44 w-full">
            <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="h-full w-full">
              {yTicks.map((tick) => {
                const y = chartPadding.top + (1 - tick / yMax) * usableHeight;
                return (
                  <g key={`tick-${tick}`}>
                    <line x1={chartPadding.left} y1={y} x2={svgWidth - chartPadding.right} y2={y} stroke="#E5E7EB" strokeWidth="1" />
                    <text x={chartPadding.left - 6} y={y + 3} textAnchor="end" fontSize="9" fill="#94A3B8">
                      {tick}
                    </text>
                  </g>
                );
              })}
              {data.map((item, index) => {
                const x = chartPadding.left + (index / Math.max(data.length - 1, 1)) * usableWidth;
                return (
                  <text key={`x-${item.label}-${index}`} x={x} y={svgHeight - 6} textAnchor="middle" fontSize="9" fill="#94A3B8">
                    {item.label}
                  </text>
                );
              })}
              <line
                x1={chartPadding.left}
                y1={chartPadding.top}
                x2={chartPadding.left}
                y2={svgHeight - chartPadding.bottom}
                stroke="#94A3B8"
                strokeWidth="1"
              />
              <line
                x1={chartPadding.left}
                y1={svgHeight - chartPadding.bottom}
                x2={svgWidth - chartPadding.right}
                y2={svgHeight - chartPadding.bottom}
                stroke="#94A3B8"
                strokeWidth="1"
              />
              <polyline fill="none" stroke={colorA} strokeWidth="3" points={lineA.map((p) => `${p.x},${p.y}`).join(" ")} />
              {!single ? (
                <polyline fill="none" stroke={colorB} strokeWidth="3" points={lineB.map((p) => `${p.x},${p.y}`).join(" ")} />
              ) : null}
              {lineA.map((point, index) => (
                <circle
                  key={`a-${index}`}
                  cx={point.x}
                  cy={point.y}
                  r="6"
                  fill="transparent"
                  onMouseEnter={() => setHoverIndex(index)}
                  onMouseLeave={() => setHoverIndex(null)}
                />
              ))}
            </svg>
          </div>
        )}
      </div>

      <div className="mt-2 flex gap-4 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: colorA }} />
          {normalizeVisibleText(labelA)}
        </span>
        {!single ? (
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: colorB }} />
            {normalizeVisibleText(labelB ?? "")}
          </span>
        ) : null}
      </div>
    </div>
  );
}

export function AdminEditorSection({
  id,
  tone,
  icon,
  title,
  description,
  children,
}: {
  id?: string;
  tone: EditorSectionTone;
  icon: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const tones: Record<EditorSectionTone, { shell: string; header: string; icon: string; text: string }> = {
    sky: {
      shell: "border-sky-200/80 bg-white shadow-[0_18px_45px_rgba(14,165,233,0.08)]",
      header: "border-sky-100 bg-gradient-to-r from-sky-50 via-cyan-50 to-white",
      icon: "bg-sky-500 text-white shadow-[0_10px_24px_rgba(14,165,233,0.22)]",
      text: "text-sky-700",
    },
    indigo: {
      shell: "border-indigo-200/80 bg-white shadow-[0_18px_45px_rgba(79,70,229,0.08)]",
      header: "border-indigo-100 bg-gradient-to-r from-indigo-50 via-blue-50 to-white",
      icon: "bg-indigo-600 text-white shadow-[0_10px_24px_rgba(79,70,229,0.22)]",
      text: "text-indigo-700",
    },
    emerald: {
      shell: "border-emerald-200/80 bg-white shadow-[0_18px_45px_rgba(16,185,129,0.08)]",
      header: "border-emerald-100 bg-gradient-to-r from-emerald-50 via-teal-50 to-white",
      icon: "bg-emerald-600 text-white shadow-[0_10px_24px_rgba(16,185,129,0.22)]",
      text: "text-emerald-700",
    },
    amber: {
      shell: "border-amber-200/80 bg-white shadow-[0_18px_45px_rgba(245,158,11,0.08)]",
      header: "border-amber-100 bg-gradient-to-r from-amber-50 via-orange-50 to-white",
      icon: "bg-amber-500 text-white shadow-[0_10px_24px_rgba(245,158,11,0.22)]",
      text: "text-amber-700",
    },
    slate: {
      shell: "border-slate-200/80 bg-white shadow-[0_18px_45px_rgba(15,23,42,0.06)]",
      header: "border-slate-100 bg-gradient-to-r from-slate-50 via-white to-white",
      icon: "bg-slate-700 text-white shadow-[0_10px_24px_rgba(15,23,42,0.16)]",
      text: "text-slate-700",
    },
  };
  const currentTone = tones[tone];

  return (
    <section id={id} className={`overflow-hidden rounded-[28px] border ${currentTone.shell}`}>
      <div className={`border-b px-5 py-4 sm:px-6 ${currentTone.header}`}>
        <div className="flex items-start gap-4">
          <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${currentTone.icon}`}>
            {icon}
          </div>
          <div className="min-w-0">
            <div className={`text-[11px] font-bold uppercase tracking-[0.22em] ${currentTone.text}`}>Bloque</div>
            <h3 className="mt-1 text-lg font-semibold text-slate-900">{title}</h3>
            {description ? <p className="mt-1 text-sm text-slate-500">{description}</p> : null}
          </div>
        </div>
      </div>
      <div className="grid gap-4 p-4 sm:p-6">{children}</div>
    </section>
  );
}

