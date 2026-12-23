import React, { useState } from "react";
import { motion } from "framer-motion";
import Layout from "../components/layout/Layout";
import InstitutionalTable from "../components/ui/InstitutionalTable";

const TABS = [
  { id: "cross_asset", label: "GENERALIZED ANOMALY MATRIX" },
  { id: "clusters", label: "MACRO TRANSMISSION CLUSTERS" },
  { id: "conglomerates", label: "CONGLOMERATE SURVEILLANCE (ADANI GROUP)" },
  { id: "derivatives", label: "DERIVATIVES & OI VOLATILITY BURSTS" },
];

const COLUMNS = [
  { key: "symbol",    label: "ASSET",       type: "ticker" },
  { key: "sector",    label: "SECTOR",      align: "left" },
  { key: "price",     label: "PRICE",       type: "price",    align: "right" },
  { key: "pctChange", label: "1D",          type: "change",   align: "right" },
  { key: "volumeZ",   label: "VOL (σ)",     type: "zScore",   align: "right" },
  { key: "oiChange",  label: "OI (%)",      type: "oiChange", align: "right" },
  { key: "deliveryPct", label: "DELIV %",   align: "right" },
  { key: "category",  label: "CATEGORY",    align: "left" },
  { key: "severity",  label: "SEVERITY",    type: "severity", align: "center" },
  { key: "timestamp", label: "TIMESTAMP",   type: "source",   align: "right" },
];

export default function Anomalies() {
  const [activeTab, setActiveTab] = useState("cross_asset");
  const currentTabObj = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        
        {/* TOP WORKSPACE HEADER & TAB BAR */}
        <div className="terminal-toolbar">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.04em" }}>
              View
            </span>
          </div>

          <div style={{ display: "flex", gap: 4, position: "relative" }}>
            {TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button data-terminal-control="tab" type="button" aria-pressed={isActive}
                  key={tab.id}
                  className="tactile-press"
                  onClick={() => setActiveTab(tab.id)}
                  style={{ position: "relative", zIndex: 1 }}
                >
                  {isActive && (
                    <motion.div
                      layoutId="activeAnomalyTabPill"
                      transition={{ type: "spring", damping: 30, stiffness: 400 }}
                      style={{
                        position: "absolute",
                        inset: 0,
                        background: "var(--accent-teal)",
                        borderRadius: 1,
                        zIndex: -1,
                      }}
                    />
                  )}
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* ALERT DENSITY & MULTIPLE-TESTING SURVEILLANCE STRIP (Directive 22 & 23) */}
        <div className="anomalies-strip-grid">
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 8px" }}>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>ANOMALY BASE RATE (SURVEILLANCE DENSITY)</div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-muted)", marginTop: 2 }}>
              Unavailable
            </div>
          </div>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 8px" }}>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>MULTIPLE-TESTING CORRECTION (FDR / BONFERRONI)</div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-amber)", marginTop: 2 }}>
              Not measured
            </div>
          </div>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 8px" }}>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>CROSS-ASSET CANDIDATE CLUSTERS</div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--accent-green)", marginTop: 2 }}>
              Unavailable
            </div>
          </div>
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "6px 8px" }}>
            <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)" }}>RESEARCH WORKSTATION POLICY</div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", marginTop: 2 }}>
              INVESTIGATE LEADS <span style={{ fontSize: 9, color: "var(--accent-red)", fontWeight: 700 }}>● NO BUY/SELL</span>
            </div>
          </div>
        </div>

        <div role="status" style={{ fontSize: 11, color: "var(--text-muted)", padding: "6px 10px", background: "var(--bg-card)", border: "1px solid var(--border-default)" }}>
          No verified anomaly scan is available. The existing engine uses seeded market, volume and news inputs; its output cannot be presented as measured market activity. Missing observations are not evidence of normal conditions.
        </div>
        {activeTab === "clusters" ? (
          <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: 12 }}>
            <div className="terminal-section-title">{currentTabObj.label}</div>
            <p style={{ color: "var(--text-muted)", fontSize: 11 }}>No measured cluster data available.</p>
          </div>
        ) : (
          <InstitutionalTable title={currentTabObj.label}
            subtitle="MEASURED DATA UNAVAILABLE"
            data={[]}
            columns={COLUMNS}
            searchable={false}
          />
        )}
      </div>
    </Layout>
  );
}
