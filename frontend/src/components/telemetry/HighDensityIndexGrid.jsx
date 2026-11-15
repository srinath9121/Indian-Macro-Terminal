import React from "react";
import Sparkline from "../charts/Sparkline";
import TickValue from "../ui/TickValue";
import { useTelemetry } from "./TelemetryContext";

/**
 * HighDensityIndexGrid - Calm Editorial System
 * Compact horizontal monitor grid tracking major Indian indices and commodities
 * with zero layout shifts and strict tabular figures.
 */
export default function HighDensityIndexGrid() {
  const { telemetry, formatTabular } = useTelemetry();
  const indices = telemetry?.indices || {};

  const items = [
    indices.NIFTY,
    indices.BANKNIFTY,
    indices.SENSEX,
    indices.GOLD,
    indices.BRENT,
  ].filter(Boolean);

  return (
    <div
      className="grid gap-2"
      style={{
        gridTemplateColumns: `repeat(${items.length || 5}, minmax(0, 1fr))`,
      }}
    >
      {items.map((idx) => {
        const isUp = idx.pctChange >= 0;
        const color = isUp ? "var(--accent-green)" : "var(--accent-red)";

        return (
          <div
            key={idx.symbol}
            className="bg-surface border border-border-subtle rounded-card p-3 shadow-card flex flex-col justify-between hover:bg-surface-hover/30 transition-colors"
          >
            <div className="flex justify-between items-center">
              <span className="text-[11px] font-mono font-bold text-text-secondary">
                {idx.symbol}
              </span>
              <span className={`text-[10px] font-mono font-bold tabular-nums ${isUp ? "text-market-bullish" : "text-market-bearish"}`}>
                {formatTabular.percent(idx.pctChange, 2)}
              </span>
            </div>

            <div className="flex items-baseline justify-between mt-1.5">
              <span className="text-sm font-mono font-bold text-text-primary tabular-nums tabular-price">
                <TickValue
                  value={idx.price}
                  format={(val) =>
                    typeof val === "number" && val > 1000
                      ? formatTabular.currencyINR(val, 2)
                      : formatTabular.price(val, 2)
                  }
                />
              </span>
              <span className="text-[10px] font-mono text-text-muted tabular-nums tabular-price">
                Δ {idx.change >= 0 ? "+" : ""}{formatTabular.price(idx.change, 2)}
              </span>
            </div>

            <div className="flex justify-between text-[10px] font-mono text-text-muted mt-1.5">
              <span>L: {formatTabular.price(idx.low, 2)}</span>
              <span>H: {formatTabular.price(idx.high, 2)}</span>
            </div>

            <div className="w-full h-4 mt-1.5 pt-1 border-t border-border-subtle">
              <Sparkline points={idx.sparkline} color={color} height={14} width={150} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
