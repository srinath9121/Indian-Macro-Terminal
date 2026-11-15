import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { fetchApi } from "../../services/api";

const C = {
  panel: "var(--bg-card)",
  inset: "var(--bg-inset)",
  border: "var(--border-subtle)",
  hi: "var(--bg-panel-alt)",
  hiBorder: "var(--border-default)",
  green: "var(--accent-green)",
  red: "var(--accent-red)",
  amber: "var(--accent-amber)",
  steel: "var(--accent-teal)",
  muted: "var(--text-muted)",
};

const EPISTEMIC_TONES = {
  OBSERVED: C.green,
  CALCULATED: C.steel,
  HISTORICALLY_ASSOCIATED: C.amber,
  MODELLED: C.steel,
  INFERRED: "var(--accent-teal)",
  HYPOTHESIS: C.amber,
  PREDICTION: C.red,
};

const PIT_TONES = {
  PIT_VALID: C.green,
  PIT_REJECTED: C.red,
  PIT_UNKNOWN: C.amber,
};

export default function TrustInspector({ targetId, onClose, cutoff }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    if (!targetId) return;
    setLoading(true);
    setError(null);

    const query = cutoff ? `?cutoff=${encodeURIComponent(cutoff)}` : "";
    fetchApi(`/evidence/trust/${encodeURIComponent(targetId)}${query}`)
      .then((data) => {
        setReport(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, [targetId, cutoff]);

  if (!targetId) return null;

  return (
    <AnimatePresence>
      <div style={{ position: "fixed", inset: 0, zIndex: 9999 }}>
        {/* Translucent Backdrop Scrim (§12) */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={onClose}
          style={{
            position: "absolute",
            inset: 0,
            background: "rgba(4, 6, 10, 0.65)",
            backdropFilter: "blur(6px)",
            WebkitBackdropFilter: "blur(6px)",
          }}
        />

        {/* Spring Slide-out Drawer with Drag-to-Dismiss (§4, §5, §9) */}
        <motion.div
          initial={{ x: "100%" }}
          animate={{ x: 0 }}
          exit={{ x: "100%" }}
          transition={{
            type: "spring",
            damping: 30,
            stiffness: 320,
            mass: 0.8,
          }}
          drag="x"
          dragConstraints={{ left: 0 }}
          dragElastic={{ left: 0, right: 0.2 }}
          onDragEnd={(e, info) => {
            if (info.offset.x > 100 || info.velocity.x > 350) {
              onClose();
            }
          }}
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            width: 440,
            maxWidth: "92vw",
            background: C.panel,
            backdropFilter: "blur(20px)",
            WebkitBackdropFilter: "blur(20px)",
            borderLeft: `1px solid ${C.hiBorder}`,
            boxShadow: "-8px 0 32px rgba(0,0,0,0.8)",
            display: "flex",
            flexDirection: "column",
            fontFamily: "var(--sans)",
            fontSize: 11,
            color: "var(--text-primary)",
          }}
        >
          {/* Header */}
          <div
            style={{
              padding: "10px 14px",
              background: C.inset,
              borderBottom: `1px solid ${C.border}`,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div>
              <div style={{ fontFamily: "var(--mono)", fontSize: 9, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
                PHASE 14 AUDIT · TRUST & PROVENANCE INSPECTOR
              </div>
              <div style={{ fontFamily: "var(--mono)", fontSize: 13, fontWeight: 700, color: C.steel, marginTop: 2 }}>
                {targetId}
              </div>
            </div>
            <button
              onClick={onClose}
              className="tactile-press"
              style={{
                background: "rgba(12, 16, 24, 0.7)",
                border: `1px solid ${C.border}`,
                color: "var(--text-secondary)",
                padding: "3px 9px",
                borderRadius: 2,
                cursor: "pointer",
                fontFamily: "var(--mono)",
                fontSize: 11,
              }}
            >
              ESC ✕
            </button>
          </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: "auto", padding: 14, display: "flex", flexDirection: "column", gap: 12 }}>
        {loading && (
          <div style={{ fontFamily: "var(--mono)", fontSize: 10, color: C.muted, padding: 20, textAlign: "center" }}>
            Traversing provenance chain: CLAIM → CALCULATION → INPUTS → SOURCE...
          </div>
        )}

        {error && (
          <div style={{ padding: 10, background: "var(--badge-red-bg)", border: `1px solid ${C.red}`, color: C.red, borderRadius: 2 }}>
            Failed to resolve lineage: {error}
          </div>
        )}

        {report && (
          <>
            {/* Epistemic State & Target Type */}
            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span
                style={{
                  fontFamily: "var(--mono)",
                  fontSize: 9,
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                  padding: "2px 6px",
                  borderRadius: 2,
                  color: EPISTEMIC_TONES[report.epistemic_state] || C.muted,
                  border: `1px solid ${EPISTEMIC_TONES[report.epistemic_state] || C.muted}66`,
                  background: C.inset,
                }}
              >
                {report.epistemic_state}
              </span>
              <span
                style={{
                  fontFamily: "var(--mono)",
                  fontSize: 9,
                  color: "var(--text-muted)",
                }}
              >
                TYPE: {report.target_type} · METHODOLOGY v{report.methodology_version}
              </span>
            </div>

            {/* Claim Statement */}
            <div style={{ background: C.inset, padding: 10, border: `1px solid ${C.border}`, borderRadius: 2 }}>
              <div style={{ fontFamily: "var(--mono)", fontSize: 8.5, color: "var(--text-muted)", textTransform: "uppercase" }}>
                Assertion / Observation
              </div>
              <div style={{ fontSize: 12, lineHeight: 1.5, color: "var(--text-primary)", marginTop: 4 }}>
                {report.claim_statement}
              </div>
            </div>

            {/* Provenance Coordinates */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <div style={{ background: C.inset, padding: 8, border: `1px solid ${C.border}`, borderRadius: 2 }}>
                <div style={{ fontFamily: "var(--mono)", fontSize: 8, color: "var(--text-muted)" }}>SOURCE / PROVIDER</div>
                <div style={{ fontFamily: "var(--sans)", fontSize: 11, fontWeight: 600, color: "var(--text-primary)", marginTop: 2 }}>
                  {report.source_name}
                </div>
                <div style={{ fontFamily: "var(--mono)", fontSize: 8.5, color: C.steel, marginTop: 2 }}>
                  AUTHORITY: {report.source_authority}
                </div>
              </div>

              <div style={{ background: C.inset, padding: 8, border: `1px solid ${C.border}`, borderRadius: 2 }}>
                <div style={{ fontFamily: "var(--mono)", fontSize: 8, color: "var(--text-muted)" }}>POINT-IN-TIME (PIT)</div>
                <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                  <span
                    style={{
                      fontFamily: "var(--mono)",
                      fontSize: 9,
                      fontWeight: 700,
                      color: PIT_TONES[report.pit_validation?.status] || C.muted,
                    }}
                  >
                    ● {report.pit_validation?.status}
                  </span>
                </div>
                <div style={{ fontFamily: "var(--mono)", fontSize: 8.5, color: "var(--text-micro)", marginTop: 2 }}>
                  KNOWN: {report.known_at}
                </div>
              </div>
            </div>

            {/* Calculation Lineage */}
            {report.calculation_method && (
              <div style={{ background: C.inset, padding: 10, border: `1px solid ${C.border}`, borderRadius: 2 }}>
                <div style={{ fontFamily: "var(--mono)", fontSize: 8.5, color: "var(--text-muted)", textTransform: "uppercase" }}>
                  Deterministic Calculation Lineage
                </div>
                <div style={{ fontFamily: "var(--mono)", fontSize: 11, fontWeight: 700, color: C.steel, marginTop: 3 }}>
                  METHOD: {report.calculation_method}
                </div>
                {report.calculation_inputs && report.calculation_inputs.length > 0 && (
                  <div style={{ marginTop: 6 }}>
                    <div style={{ fontFamily: "var(--mono)", fontSize: 8, color: "var(--text-micro)", marginBottom: 3 }}>
                      INPUT FACTOR SERIES:
                    </div>
                    {report.calculation_inputs.map((inp, i) => (
                      <div
                        key={i}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          fontFamily: "var(--mono)",
                          fontSize: 9,
                          color: "var(--text-secondary)",
                          padding: "2px 0",
                          borderBottom: `1px solid ${C.border}44`,
                        }}
                      >
                        <span>{inp.name}</span>
                        <span style={{ color: "var(--text-muted)" }}>{inp.source} · {inp.value || inp.count || inp.timestamp}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Discrepancies & Conflicts */}
            {report.conflicts && report.conflicts.length > 0 && (
              <div style={{ background: "var(--badge-amber-bg)", padding: 10, border: `1px solid ${C.amber}`, borderRadius: 2 }}>
                <div style={{ fontFamily: "var(--mono)", fontSize: 8.5, color: C.amber, textTransform: "uppercase", fontWeight: 700 }}>
                  [CONFLICT] Recorded Source Conflict (Zero Artificial Averaging)
                </div>
                {report.conflicts.map((conf, i) => (
                  <div key={i} style={{ marginTop: 6, fontSize: 10, color: "var(--accent-amber)", lineHeight: 1.4 }}>
                    <div><strong>{conf.metric}:</strong></div>
                    <div style={{ marginTop: 2 }}>• {conf.source_a}: {conf.value_a}</div>
                    <div>• {conf.source_b}: {conf.value_b}</div>
                    <div style={{ marginTop: 4, color: "var(--text-secondary)", fontSize: 9.5 }}>
                      <strong>Resolution ({conf.status}):</strong> {conf.rationale}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Audit Completeness Rating */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px", background: C.inset, border: `1px solid ${C.border}`, borderRadius: 2 }}>
              <span style={{ fontFamily: "var(--mono)", fontSize: 9, color: "var(--text-muted)" }}>PROVENANCE COMPLETENESS</span>
              <span
                style={{
                  fontFamily: "var(--mono)",
                  fontSize: 9,
                  fontWeight: 700,
                  color: report.completeness === "FULL" ? C.green : report.completeness === "PARTIAL" ? C.amber : C.red,
                }}
              >
                ● {report.completeness}
              </span>
            </div>

            {/* Limitations & Carried-Forward Yellow Debt */}
            {report.limitations && report.limitations.length > 0 && (
              <div style={{ background: C.inset, padding: 10, border: `1px solid ${C.border}`, borderRadius: 2 }}>
                <div style={{ fontFamily: "var(--mono)", fontSize: 8.5, color: C.amber, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  [CAVEAT] Carried-Forward Research Limitations
                </div>
                <div style={{ marginTop: 4, display: "flex", flexDirection: "column", gap: 3 }}>
                  {report.limitations.map((lim, i) => (
                    <div key={i} style={{ fontSize: 9.5, color: "var(--text-secondary)", lineHeight: 1.4 }}>
                      • {lim}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Footer */}
      <div style={{ padding: "8px 14px", background: C.inset, borderTop: `1px solid ${C.border}`, fontFamily: "var(--mono)", fontSize: 8.5, color: "var(--text-micro)", display: "flex", justifyContent: "space-between" }}>
        <span>INDIA MACRO TERMINAL · AUDIT SUITE</span>
        <span>METHODOLOGY v14.0.0</span>
      </div>
    </motion.div>
  </div>
</AnimatePresence>
);
}
