import { useEffect, useState, useRef } from "react";
import { SERIES, formatValue } from "../../research/economyReleases.mjs";
import { dayNumber, percentAxis, plottedPath, spacedLabels } from "../../research/economyChart.mjs";

const HEIGHT = 240;
const TOP = 38;
const BOTTOM = 177;

export default function EconomyPlot({ series, activePeriod, unit, chartRef, panel }) {
  const frame = useRef(null);
  const [width, setWidth] = useState(600);
  useEffect(() => {
    if (!frame.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry.contentRect.width);
      if (next > 0) setWidth(next);
    });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  const groups = series.filter(group => group.rows.length);
  const rows = groups.flatMap(group => group.rows);
  if (!rows.length) return null;

  const kind = panel === "rates" ? "step" : panel === "growth" ? "bars" : "line";
  const left = kind === "step" ? 52 : 40;
  const right = Math.max(left + 25, width - 18);
  const plotWidth = right - left;
  const periods = [...new Map(rows.map(row => [row.period, row.label])).entries()].sort(([a], [b]) => a.localeCompare(b));
  const dates = periods.map(([date]) => dayNumber(date));
  const start = dates[0], end = dates.at(-1);
  const x = date => kind === "bars" ? left + plotWidth * (periods.findIndex(([day]) => day === date) + 0.5) / periods.length
    : start === end ? (left + right) / 2 : left + (dayNumber(date) - start) * plotWidth / (end - start);
  const { low, high, ticks } = percentAxis(rows.map(row => row.value), kind === "step");
  const y = value => BOTTOM - (BOTTOM - TOP) * (value - low) / (high - low);
  const labels = spacedLabels(periods, x, kind === "bars" ? 105 : 92);
  const active = activePeriod && periods.some(([date]) => date === activePeriod);
  const barWidth = Math.min(56, plotWidth / periods.length * 0.55);
  const seriesName = groups.map(group => SERIES[group.id].label).join(" and ");
  const note = kind === "step" ? "Zoomed rate axis. Steps change on recorded decision dates."
    : kind === "bars" ? "Quarterly estimates. Bars start at zero."
    : "Monthly readings. Gaps are left unconnected.";
  return <div ref={frame} className="econ-plot-frame">
    <svg ref={chartRef} className="econ-plot" viewBox={`0 0 ${width} ${HEIGHT}`} role="img"
      xmlns="http://www.w3.org/2000/svg" aria-label={seriesName + ", " + unit}
      fontFamily="system-ui, sans-serif">
      <title>{seriesName + " - India"}</title>
      <desc>{note}</desc>
      <rect className="econ-plot-bg" width={width} height={HEIGHT} fill="#ffffff" />
      <text className="econ-svg-label" x={left} y="17" fill="#46514a" fontSize="11">{unit}{kind === "step" ? " · zoomed scale" : ""}</text>
      {ticks.map(value => <g key={value}>
        <line className="econ-gridline" x1={left} x2={right} y1={y(value)} y2={y(value)} stroke="#cfdbd4" strokeWidth={value === 0 ? 2 : 1} />
        <text className="econ-svg-label" x={left - 7} y={y(value) + 4} fill="#46514a" fontSize="11" textAnchor="end">{kind === "step" ? value.toFixed(2) : value}%</text>
      </g>)}
      {active && <line className="econ-gridline" x1={x(activePeriod)} x2={x(activePeriod)} y1={TOP} y2={BOTTOM} stroke="#cfdbd4" strokeDasharray="4 4" />}
      {labels.map(([date, label], i) => <text className="econ-svg-label" x={x(date)} y="196" fill="#46514a" fontSize="11" key={date}
        textAnchor={kind === "bars" || labels.length === 1 ? "middle" : i === 0 ? "start" : i === labels.length - 1 ? "end" : "middle"}>{label}</text>)}
      {groups.map(({ id, rows: group, colour, alt }, i) => {
        const style = alt ? "econ-series econ-series-alt" : "econ-series";
        const legendX = 14 + i * Math.min(150, (width - 26) / 2);
        return <g key={id}>
          {kind !== "bars" && <path className={style} d={plottedPath(group, kind, x, y)} fill="none"
            stroke={colour} strokeWidth="2.5" strokeDasharray={alt ? "6 4" : undefined} />}
          {group.map((row) => {
            const selected = row.period === activePeriod;
            const px = x(row.period), py = y(row.value);
            return <g key={row.period} data-period={row.period} data-value={row.value}>
              <title>{row.label + ": " + formatValue(id, row.value)}</title>
              {kind === "bars" ? <rect className="econ-bar" x={px - barWidth / 2} y={Math.min(py, y(0))} width={barWidth}
                height={Math.abs(y(0) - py)} fill={colour} opacity={selected ? 1 : 0.6} />
                : <circle className={style} cx={px} cy={py} r={selected ? 5 : 3} stroke={colour} fill="#fff" strokeWidth="2" />}
              {(kind === "bars" || (kind === "step" && (selected || group.length <= 3))) &&
                <text className="econ-svg-label econ-point-value" x={px} y={py + (kind === "bars" && row.value < 0 ? 15 : -11)}
                  textAnchor={kind === "bars" || group.length === 1 ? "middle" : row === group[0] ? "start" : row === group.at(-1) ? "end" : "middle"}
                  fill="#46514a" fontSize="11">{formatValue(id, row.value)}</text>}
            </g>;
          })}
          <line className={style} x1={legendX} x2={legendX + 14} y1="218" y2="218" stroke={colour} strokeWidth="2.5" strokeDasharray={alt ? "4 3" : undefined} />
          <text className="econ-svg-label" x={legendX + 20} y="222" fontSize="11" fill="#46514a">{SERIES[id].label}</text>
        </g>;
      })}
    </svg>
    <p className="econ-chart-note">{note}</p>
  </div>;
}
