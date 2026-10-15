import React from "react";
import Sparkline from "../charts/Sparkline";
import TickValue from "../ui/TickValue";
import { useTelemetry } from "./TelemetryContext";

/**
 * HighDensityIndexGrid
 * Compact 6-cell horizontal monitor grid tracking major Indian indices and commodities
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
      style={{
        display: "grid",
        gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
        gap: 6,
      }}
    >
      {items.map((idx) => {
        const isUp = idx.pctChange >= 0;
        const color = isUp ? "var(--accent-green)" : "var(--accent-red)";

        return (
          <div
            key={idx.symbol}
            className="tactile-press-subtle"
            style={{
              background: "var(--bg-card)",
              border: "1px solid var(--border-default)",
              borderRadius: 2,
              padding: "6px 8px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 9, fontFamily: "var(--mono)", color: "var(--text-muted)", fontWeight: 700 }}>
                {idx.symbol}
              </span>
              <span style={{ fontSize: 8, fontFamily: "var(--mono)", color, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                {formatTabular.percent(idx.pctChange, 2)}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 4 }}>
              <span style={{ fontSize: 13.5, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", fontVariantNumeric: "tabular-nums" }}>
                <TickValue
                  value={idx.price}
                  format={(val) =>
                    typeof val === "number" && val > 1000
                      ? formatTabular.currencyINR(val, 2)
                      : formatTabular.price(val, 2)
                  }
                />
              </span>
              <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-micro)", fontVariantNumeric: "tabular-nums" }}>
                Δ {idx.change >= 0 ? "+" : ""}{formatTabular.price(idx.change, 2)}
              </span>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 8, fontFamily: "var(--mono)", color: "var(--text-muted)", marginTop: 4 }}>
              <span>L: {formatTabular.price(idx.low, 2)}</span>
              <span>H: {formatTabular.price(idx.high, 2)}</span>
            </div>

            <div style={{ width: "100%", height: 14, marginTop: 4, paddingTop: 2, borderTop: "1px solid var(--border-subtle)" }}>
              <Sparkline points={idx.sparkline} color={color} height={14} width={160} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
