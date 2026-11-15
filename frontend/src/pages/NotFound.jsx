import { Link, useLocation } from "react-router-dom";
import Layout from "../components/layout/Layout";

export default function NotFound() {
  const location = useLocation();

  const QUICK_ROUTES = [
    { path: "/", label: "Home Terminal", code: "HOM", desc: "Core market pulse, sovereign risk, and regime status" },
    { path: "/markets", label: "Markets & Sectors", code: "MKT", desc: "NSE benchmark indices, sectoral performance, and order flow" },
    { path: "/transmission", label: "Transmission Desk", code: "TRX", desc: "Global catalyst to Indian economic transmission topology" },
    { path: "/macro", label: "Macro & RBI", code: "MAC", desc: "RBI policy rates, CPI inflation, and sovereign G-Sec curve" },
    { path: "/anomalies", label: "Anomaly Matrix", code: "ANM", desc: "Cross-asset statistical dislocations and delivery volume spikes" },
    { path: "/investigate", label: "AI Investigator", code: "INV", desc: "Hypothesis testing and multi-source evidence synthesis" },
  ];

  return (
    <Layout>
      <div
        className="animate-fade-in"
        style={{
          maxWidth: 820,
          margin: "40px auto",
          padding: "24px 20px",
          background: "var(--bg-card)",
          border: "1px solid var(--border-default)",
          borderRadius: 2,
        }}
      >
        {/* Terminal Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "1px solid var(--border-subtle)",
            paddingBottom: 10,
            marginBottom: 16,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: "var(--accent-red)",
                display: "inline-block",
              }}
            />
            <span
              style={{
                fontFamily: "var(--mono)",
                fontSize: 11,
                fontWeight: 800,
                color: "var(--accent-red)",
                letterSpacing: "0.08em",
              }}
            >
              FAULT · HTTP 404 ROUTE_NOT_FOUND
            </span>
          </div>
          <span
            style={{
              fontFamily: "var(--mono)",
              fontSize: 9.5,
              color: "var(--text-micro)",
            }}
          >
            ROUTING_SUBSYSTEM
          </span>
        </div>

        {/* Diagnostic Block */}
        <div
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border-subtle)",
            padding: "12px 14px",
            borderRadius: 2,
            fontFamily: "var(--mono)",
            fontSize: 11,
            lineHeight: 1.6,
            color: "var(--text-secondary)",
            marginBottom: 20,
          }}
        >
          <div style={{ color: "var(--text-muted)", fontSize: 9.5, marginBottom: 4 }}>
            DIAGNOSTIC LOG:
          </div>
          <div>
            The requested URI <span style={{ color: "var(--accent-teal)", fontWeight: 700 }}>"{location.pathname}"</span> does not map to an active intelligence module, data feed, or analytical workstation.
          </div>
          <div style={{ color: "var(--text-micro)", marginTop: 6, fontSize: 9 }}>
            ERR_CODE: TERMINAL_DISPATCH_UNRESOLVED · STATUS: 404 · SYNC: ABORTED
          </div>
        </div>

        {/* Suggested Quick Routes */}
        <div style={{ marginBottom: 20 }}>
          <div
            style={{
              fontFamily: "var(--mono)",
              fontSize: 9.5,
              fontWeight: 700,
              color: "var(--text-muted)",
              letterSpacing: "0.05em",
              textTransform: "uppercase",
              marginBottom: 10,
            }}
          >
            AVAILABLE INTELLIGENCE DESKS:
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
              gap: 8,
            }}
          >
            {QUICK_ROUTES.map((item) => (
              <Link
                key={item.path}
                to={item.path}
                style={{
                  textDecoration: "none",
                  background: "var(--bg-inset)",
                  border: "1px solid var(--border-default)",
                  borderRadius: 2,
                  padding: "8px 10px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 3,
                  transition: "border-color 0.15s ease",
                }}
                className="hover:border-[var(--accent-teal)]"
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span
                    style={{
                      fontFamily: "var(--sans)",
                      fontSize: 11.5,
                      fontWeight: 600,
                      color: "var(--text-primary)",
                    }}
                  >
                    {item.label}
                  </span>
                  <span
                    style={{
                      fontFamily: "var(--mono)",
                      fontSize: 8.5,
                      color: "var(--accent-teal)",
                      fontWeight: 700,
                    }}
                  >
                    [{item.code}]
                  </span>
                </div>
                <span
                  style={{
                    fontFamily: "var(--sans)",
                    fontSize: 9.5,
                    color: "var(--text-muted)",
                    lineHeight: 1.3,
                  }}
                >
                  {item.desc}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* Primary Action Button */}
        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            borderTop: "1px solid var(--border-subtle)",
            paddingTop: 14,
          }}
        >
          <Link
            to="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              background: "var(--accent-primary)",
              color: "#ffffff",
              fontFamily: "var(--mono)",
              fontSize: 10.5,
              fontWeight: 800,
              letterSpacing: "0.05em",
              padding: "7px 16px",
              borderRadius: 2,
              textDecoration: "none",
            }}
          >
            <span>⌂ RETURN TO HOME TERMINAL</span>
          </Link>
        </div>
      </div>
    </Layout>
  );
}
