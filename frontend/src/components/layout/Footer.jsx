import { Link } from "react-router-dom";

export default function Footer() {
  const currentYear = new Date().getFullYear(); // 2026

  const FOOTER_LINKS = [
    { path: "/", label: "Home" },
    { path: "/markets", label: "Markets" },
    { path: "/transmission", label: "Transmission" },
    { path: "/macro", label: "Macro & RBI" },
    { path: "/anomalies", label: "Anomalies" },
    { path: "/investigate", label: "Investigator" },
    { path: "/evidence", label: "Evidence" },
    { path: "/alerts", label: "Alerts" },
  ];

  return (
    <footer
      style={{
        borderTop: "1px solid var(--border-default)",
        background: "var(--bg-darker)",
        padding: "10px 14px",
        marginTop: "auto",
        fontSize: 10,
        fontFamily: "var(--mono)",
        color: "var(--text-muted)",
        display: "flex",
        flexDirection: "column",
        gap: 6,
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
        }}
      >
        {/* Terminal Identifier & Status */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <img
            src="/logo.png"
            alt="Logo"
            style={{ width: 14, height: 14, objectFit: "contain", display: "block" }}
          />
          <span style={{ color: "var(--accent-teal)", fontWeight: 700, letterSpacing: "0.04em", fontFamily: "var(--sans)" }}>
            INDIA INTEL TERMINAL v4.2
          </span>
          <span style={{ color: "var(--text-muted)", display: "flex", alignItems: "center", gap: 4, fontFamily: "var(--mono)", fontSize: 9 }}>
            <span>FEEDS: NSE · RBI · GDELT</span>
          </span>
        </div>

        {/* Valid Institutional Internal Route Links */}
        <nav
          aria-label="Terminal Footer Navigation"
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            gap: 12,
            fontFamily: "var(--sans)",
          }}
        >
          {FOOTER_LINKS.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              style={{
                color: "var(--text-secondary)",
                textDecoration: "none",
                fontSize: 10,
                letterSpacing: "0.01em",
              }}
              className="tactile-press-subtle hover:text-[#38bdf8]"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Copyright Year Verification (2026) */}
        <div style={{ color: "var(--text-micro)", fontSize: 9.5, letterSpacing: "0.02em", fontFamily: "var(--sans)" }}>
          © {currentYear} INDIA MACRO TERMINAL. ALL RIGHTS RESERVED.
        </div>
      </div>

      {/* Institutional Analytical Disclaimer */}
      <div
        style={{
          borderTop: "1px solid var(--border-subtle)",
          paddingTop: 5,
          color: "var(--text-micro)",
          fontSize: 8.5,
          lineHeight: 1.4,
          fontFamily: "var(--sans)",
          display: "flex",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 6,
        }}
      >
        <span>
          Institutional Surveillance System · Statistical confidence ratings & transmission models are empirical estimates for intelligence workflows. No investment advice.
        </span>
        <span style={{ fontFamily: "var(--mono)" }}>
          TIMEZONE: ASIA/KOLKATA (IST)
        </span>
      </div>
    </footer>
  );
}
