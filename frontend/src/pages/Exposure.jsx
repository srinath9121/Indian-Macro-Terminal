import { useState } from "react";
import { motion } from "framer-motion";
import Layout from "../components/layout/Layout";

const CANONICAL_UNIVERSE = [
  { symbol: "RELIANCE", name: "Reliance Industries", sector: "Energy / Retail / Telecom" },
  { symbol: "BPCL", name: "Bharat Petroleum", sector: "Energy / Refining & Mktg" },
  { symbol: "TATAMOTORS", name: "Tata Motors", sector: "Automobiles / JLR" },
  { symbol: "HDFCBANK", name: "HDFC Bank", sector: "Financial Services" },
  { symbol: "TCS", name: "Tata Consultancy Services", sector: "Information Technology" },
  { symbol: "INFY", name: "Infosys", sector: "Information Technology" },
  { symbol: "JSWSTEEL", name: "JSW Steel", sector: "Metals & Mining" },
  { symbol: "ADANIPORTS", name: "Adani Ports & SEZ", sector: "Infrastructure" },
];

export default function Exposure() {
  const [selectedCompany, setSelectedCompany] = useState("BPCL");
  const [searchQuery, setSearchQuery] = useState("");

  const filteredUniverse = CANONICAL_UNIVERSE.filter((c) =>
    c.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.sector.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        
        {/* HEADER BAR */}
        <div className="terminal-toolbar">
          <div>
            <div style={{ fontSize: 13, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.04em" }}>
              Disclosure criteria
            </div>
            <div style={{ fontSize: 9.5, color: "var(--text-muted)", fontFamily: "var(--sans)", marginTop: 2 }}>
              Company filings and input-cost sensitivity require source-verified observations.
            </div>
          </div>

          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-teal)", background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", padding: "2px 6px", borderRadius: 2, fontWeight: 700 }}>
              FILING VERIFICATION PENDING
            </span>
            <span style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--accent-amber)", background: "var(--badge-amber-bg)", border: "1px solid var(--border-subtle)", padding: "2px 6px", borderRadius: 2, fontWeight: 700 }}>
              RESEARCH ONLY
            </span>
          </div>
        </div>

        {/* SECTION 1: CORPORATE FUNDAMENTALS & TRANSMISSION DESK (PHASE 5) */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2, padding: "10px 12px" }}>
          
          {/* TOP CONTROLS & TICKER RAIL */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, borderBottom: "1px solid var(--border-default)", paddingBottom: 6, flexWrap: "wrap", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span style={{ fontSize: 10, fontFamily: "var(--mono)", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                Target Entity:
              </span>
              
              {/* E2: High-speed search bar */}
              <div style={{ position: "relative" }}>
                <input data-terminal-field aria-label="Filter companies"
                  type="text"
                  placeholder="FILTER TICKERS..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setSearchQuery("");
                    if (e.key === "Enter" && filteredUniverse.length > 0) {
                      setSelectedCompany(filteredUniverse[0].symbol);
                    }
                  }}
                  style={{ outline: "none", width: 140 }}
                />
              </div>

              {/* Ticker pills with sliding indicator */}
              <div style={{ display: "flex", gap: 4, flexWrap: "wrap", position: "relative" }}>
                {filteredUniverse.map((c) => {
                  const isSelected = selectedCompany === c.symbol;
                  return (
                    <button data-terminal-control="tab" type="button" aria-pressed={isSelected}
                      key={c.symbol}
                      className="tactile-press"
                      onClick={() => setSelectedCompany(c.symbol)}
                      style={{ position: "relative", zIndex: 1 }}
                    >
                      {isSelected && (
                        <motion.div
                          layoutId="activeExposureEntityPill"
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
                      {c.symbol}
                    </button>
                  );
                })}
              </div>
            </div>

            <a href="https://data.nseindia.com/company-info-hub" target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-teal)", fontSize: 10 }}>
              Find original NSE company filings
            </a>
          </div>
          <p role="status" style={{ color: "var(--text-muted)", fontSize: 11, padding: "6px 0" }}>
            {selectedCompany}: Verified financial statements are unavailable in this terminal. Its existing fundamental records are seeded estimates, not independently verified filings; financial metrics and exposure conclusions are withheld.
          </p>
          <div className="exposure-metrics-grid">
            {["Revenue TTM", "EBITDA Margin", "Net Debt", "Interest Coverage", "Working Capital CCC", "P/E Multiple"].map(label => (
              <div key={label} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", padding: "6px 8px", borderRadius: 2 }}>
                <div style={{ fontSize: 8.5, fontFamily: "var(--mono)", color: "var(--text-muted)", textTransform: "uppercase" }}>{label}</div>
                <div style={{ fontSize: 13, fontFamily: "var(--mono)", color: "var(--text-muted)", marginTop: 2 }}>Unavailable</div>
              </div>
            ))}
          </div>
          <div className="exposure-split-grid" style={{ marginTop: 8 }}>
            {["Factor exposures (Commodity, FX & Rate)", "Financial Channel Transmission Edges"].map(title => (
              <div key={title} style={{ background: "var(--bg-inset)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
                <div className="panel-header">{title}</div>
                <p style={{ color: "var(--text-muted)", fontSize: 10, padding: 8 }}>Source-verified observations not available.</p>
              </div>
            ))}
          </div>
        </div>

        {/* Static sensitivity figures were not backed by dated primary documents. */}
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
          <div className="panel-header">India Sovereign Commodity Import Vulnerability &amp; Pass-Through</div>
          <p style={{ fontSize: 11, color: "var(--text-muted)", padding: 10 }}>Dated import dependency, annual outflow, Indian prices and estimated pass-through coefficients are unavailable.</p>
        </div>
        <div style={{ background: "var(--bg-card)", border: "1px solid var(--border-default)", borderRadius: 2 }}>
          <div className="panel-header">Indian Sectoral Elasticity Matrix (Oil, FX, Rate Betas)</div>
          <p style={{ fontSize: 11, color: "var(--text-muted)", padding: 10 }}>Sector betas and exposure classifications are not measured from verified data in this terminal.</p>
        </div>
      </div>
    </Layout>
  );
}
