import React from "react";
import Layout from "../components/layout/Layout";
import Card from "../components/ui/Card";
import Badge from "../components/ui/Badge";
import Section from "../components/ui/Section";
import { useTerminalStore } from "../store/useTerminalStore";
import { isSession, sessionDate } from "../research/savedMarket.mjs";

function AdaniStockCard({ stock }) {
  return (
    <Card style={{ borderLeft: "3px solid var(--accent-amber)" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ color: "var(--text-muted)", fontSize: 9, fontWeight: 700, fontFamily: "var(--mono)" }}>{stock.symbol}</div>
            <div style={{ color: "var(--text-primary)", fontSize: 18, fontWeight: 700, fontFamily: "var(--mono)", marginTop: 2 }}>₹{stock.price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</div>
          </div>
          <Badge color={stock.olderSession ? "yellow" : "grey"}>{stock.olderSession ? "OLDER SESSION" : "DAILY BAR"}</Badge>
        </div>
        <div style={{ color: "var(--text-muted)", fontSize: 10, fontFamily: "var(--mono)" }}>
          {stock.source} · {sessionDate(stock.observed_on)} · Quote time unavailable
        </div>
        <div style={{ color: "var(--text-secondary)", fontSize: 11, fontFamily: "var(--sans)", borderTop: "1px solid var(--border-default)", paddingTop: 8 }}>
          Daily change: {Number.isFinite(stock.pct_change) ? `${stock.pct_change.toFixed(2)}%` : "Unavailable"}
        </div>
      </div>
    </Card>
  );
}

export default function AdaniIntel() {
  const { adaniStocks, isLoading } = useTerminalStore();
  const stocks = (Array.isArray(adaniStocks) ? adaniStocks : []).filter(stock =>
    stock?.source === "Yahoo Finance" && isSession(stock.observed_on) && Number.isFinite(stock.price) && stock.price > 0
  );
  return (
    <Layout>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }} className="animate-fade-in">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid var(--border-default)", paddingBottom: 12 }}>
          <div>
            <div style={{ fontSize: 18, fontFamily: "var(--sans)", fontWeight: 700, color: "var(--text-primary)" }}>ADANI ECOSYSTEM MONITOR</div>
            <div style={{ fontSize: 10, fontFamily: "var(--sans)", color: "var(--text-muted)", marginTop: 4 }}>Dated provider bars, not live exchange quotes or trading advice.</div>
          </div>
          <Badge color="grey">{stocks.length ? `${stocks.length} DATED BARS` : isLoading ? "LOADING" : "UNAVAILABLE"}</Badge>
        </div>
        <div className="markets-derivatives-grid">
          {stocks.map(stock => <AdaniStockCard key={stock.symbol} stock={stock} />)}
          {!stocks.length && <p role="status" style={{ color: "var(--text-muted)", fontSize: 11 }}>{isLoading ? "Loading market data…" : "No dated Adani provider quotes available."}</p>}
        </div>
        <div className="exposure-split-grid">
          <Section title="ADANI GROUP CROSS-CORRELATION MATRIX">
            <p style={{ color: "var(--text-muted)", fontSize: 11 }}>Verified correlation calculations are unavailable.</p>
          </Section>
          <Section title="PROMOTER HOLDING TREND">
            <p style={{ color: "var(--text-muted)", fontSize: 11 }}>Source-verified promoter holding history unavailable.</p>
            <a href="https://data.nseindia.com/company-info-hub" target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-teal)", fontSize: 10 }}>Find official NSE company disclosures</a>
          </Section>
        </div>
        <div className="exposure-split-grid">
          <Section title="COURT & REGULATORY ACTION FEED">
            <p style={{ color: "var(--text-muted)", fontSize: 11 }}>No source-verified regulatory records are connected. This is not a statement that no regulatory actions exist.</p>
            <a href="https://www.sebi.gov.in/enforcement/orders.html" target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-teal)", fontSize: 10 }}>Review original SEBI orders</a>
          </Section>
          <Section title="RISK EXPLAINER">
            <p style={{ color: "var(--text-muted)", fontSize: 11 }}>Group correlation, refinancing outlook, and risk scores are unavailable without dated verified inputs. No trading recommendations are provided.</p>
          </Section>
        </div>
      </div>
    </Layout>
  );
}
