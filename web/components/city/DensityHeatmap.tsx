"use client";

import { HEAT_RAMP, heatColor, hh, type CityOverview } from "@/lib/city";
import { useI18n } from "@/lib/i18n";

const HOURS = Array.from({ length: 24 }, (_, h) => h);

/** Hour × district heatmap: sequential single-hue ramp, the count printed in every non-empty cell. */
export default function DensityHeatmap({ data }: { data: CityOverview }) {
  const { t } = useI18n();
  const grid = new Map<string, number[]>();
  for (const p of data.points) {
    const row = grid.get(p.district) ?? Array(24).fill(0);
    row[p.hour] += 1;
    grid.set(p.district, row);
  }
  const rows = [...grid.entries()]
    .map(([district, hours]) => ({ district, hours, total: hours.reduce((a, b) => a + b, 0) }))
    .sort((a, b) => b.total - a.total || a.district.localeCompare(b.district, "az"));

  const head = "text-[0.5rem] font-medium text-ds-muted";
  return (
    <div data-testid="heatmap">
      <table className="w-full table-fixed border-separate border-spacing-[2px] tabular-nums">
        <colgroup>
          <col className="w-[5.2rem]" />
          {HOURS.map((h) => <col key={h} />)}
          <col className="w-[2rem]" />
        </colgroup>
        <thead>
          <tr>
            <th className={`${head} text-left`}>{t("city.heat.district")}</th>
            {HOURS.map((h) => (
              <th key={h} className={`${head} text-center`}>{h % 3 === 0 ? String(h).padStart(2, "0") : ""}</th>
            ))}
            <th className={`${head} text-right`}>{t("city.heat.total")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.district}>
              <th className="truncate pr-[0.3rem] text-left text-[0.6rem] font-medium text-ds-body" title={t("city.district", { d: r.district })}>
                {r.district}
              </th>
              {r.hours.map((n, h) => (
                <td
                  key={h}
                  title={t("city.heat.cell", { d: r.district, h: hh(h), n })}
                  className={`h-[1.42rem] rounded-[0.2rem] text-center text-[0.5rem] font-semibold ${n >= 2 ? "text-white" : "text-ds-on-red"} hover:outline hover:outline-[1.5px] hover:outline-ds-ink`}
                  style={{ background: heatColor(n) }}
                >
                  {n > 0 ? n : ""}
                </td>
              ))}
              <td className="text-right text-[0.6rem] font-bold text-ds-ink">{r.total}</td>
            </tr>
          ))}
          <tr>
            <th className="pt-[0.15rem] text-left text-[0.6rem] font-semibold text-ds-ink">{t("city.heat.total")}</th>
            {data.by_hour.map((n, h) => (
              <td key={h} title={`${hh(h)}: ${n}`} className="pt-[0.15rem] text-center text-[0.52rem] font-semibold text-ds-body">{n || ""}</td>
            ))}
            <td className="pt-[0.15rem] text-right text-[0.6rem] font-bold text-ds-ink">{data.incident_count}</td>
          </tr>
        </tbody>
      </table>
      <div className="mt-[0.35rem] flex items-center gap-[0.45rem] text-[0.54rem] text-ds-muted">
        <span>{t("city.heat.legend")}</span>
        {HEAT_RAMP.map((c, i) => (
          <span key={c} className="flex items-center gap-[0.2rem]">
            <span className="h-[0.6rem] w-[0.9rem] rounded-[0.15rem] border border-ds-border" style={{ background: c }} />
            {i === HEAT_RAMP.length - 1 ? `${i}+` : i}
          </span>
        ))}
      </div>
    </div>
  );
}
