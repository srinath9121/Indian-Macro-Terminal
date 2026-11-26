import { createContext, useContext, useState, useEffect, useRef } from "react";
import Layout from "../components/layout/Layout";
import { ACTIVE_CASE, CASE_QUEUE, ESTIMATIVE_BANDS, estimativeWord } from "../components/intel/investigationCases";
import { fetchApi } from "../services/api";
import TrustInspector from "../components/intel/TrustInspector";
import { Search, FileText } from "lucide-react";

/**
 * Investigation Desk — analyst workstation for AI-assisted investigations.
 * Structured case file, not a chat transcript. Every claim is linked to an
 * evidence ID; selecting an ID highlights it across all sections.
 */

const C = {
  panel: "var(--bg-card)",
  inset: "var(--bg-inset)",
  hi: "var(--bg-panel-alt)",
  hiBorder: "var(--border-default)",
  green: "var(--accent-green)",
  red: "var(--accent-red)",
  amber: "var(--accent-amber)",
  steel: "var(--accent-teal)",
  muted: "var(--text-muted)",
};

const STATUS_TONE = {
  SUPPORTED: C.green, PARTIAL: C.amber, REJECTED: C.red,
  RECONCILED: C.green, UNRESOLVED: C.red,
  ASSESSED: C.green, RUNNING: C.amber, QUEUED: C.muted, CLOSED: C.muted,
};

const FocusCtx = createContext({ focus: null, setFocus: () => {} });
const useFocus = () => useContext(FocusCtx);

// ── Primitives ────────────────────────────────────────────────────────────────
function Panel({ title, meta, children, style, bodyStyle, accent }) {
  const accentClass = accent ? `panel-card border-accent-${accent}` : "panel-card";
  return (
    <section className={accentClass} style={{ display: "flex", flexDirection: "column", minWidth: 0, ...style }}>
      <div className="panel-header">
        <span>{title}</span>
        {meta && <span style={{ color: "var(--text-micro)", fontWeight: 500 }}>{meta}</span>}
      </div>
      <div style={{ flex: 1, minHeight: 0, ...bodyStyle }}>{children}</div>
    </section>
  );
}

function Ref({ id }) {
  const { focus, setFocus } = useFocus();
  const on = focus === id;
  return (
    <button
      id={`ref-${id}`}
      onClick={(e) => {
        e.stopPropagation();
        const nextOn = !on;
        setFocus(nextOn ? id : null);
        const fx = window.SakugaFX;
        if (nextOn && fx) {
          fx.syncPalette?.();
          const c = fx.at(e.currentTarget);
          fx.ticks(c.x, c.y, { n: 4, r: 10, len: 7, life: 0.28 });
          const targetEl = document.getElementById(`evidence-${id}`);
          if (targetEl) {
            const rect = targetEl.getBoundingClientRect();
            if (rect.top >= 0 && rect.bottom <= window.innerHeight) {
              const t = fx.at(targetEl, 0.08, 0.5);
              fx.ring(t.x, t.y, { rx: 28, ry: 10, life: 0.4, w: 2 });
              fx.kira(t.x - 14, t.y, { r: 6, life: 0.45 });
            }
          }
        }
      }}
      title={`Highlight evidence ${id}`}
      style={{
        border: `1px solid ${on ? C.hiBorder : "var(--border-subtle)"}`,
        background: on ? "var(--bg-inset)" : C.inset,
        color: on ? "#e6edf5" : C.steel,
        fontFamily: "var(--mono)", fontSize: 9, lineHeight: "13px",
        padding: "0 4px", borderRadius: 1, cursor: "pointer", marginRight: 3,
      }}
    >
      {id}
    </button>
  );
}

function Refs({ ids }) {
  return <span style={{ whiteSpace: "nowrap" }}>{ids.map((r) => <Ref key={r} id={r} />)}</span>;
}

function Tag({ children, tone = C.muted }) {
  return (
    <span style={{ fontFamily: "var(--mono)", fontSize: 8.5, fontWeight: 700, letterSpacing: "0.05em", color: tone, border: `1px solid ${tone}55`, padding: "0 4px", borderRadius: 1, lineHeight: "13px", whiteSpace: "nowrap" }}>
      {children}
    </span>
  );
}

const Label = ({ children, style }) => (
  <div style={{ fontFamily: "var(--sans)", fontSize: 9, color: "var(--text-muted)", letterSpacing: "0.05em", textTransform: "uppercase", fontWeight: 650, ...style }}>{children}</div>
);

const hitStyle = (hit, hasFocus) => {
  if (hit) return { background: C.hi, boxShadow: `inset 2px 0 0 ${C.hiBorder}`, opacity: 1, transition: "all 0.2s ease" };
  if (hasFocus) return { opacity: 0.45, transition: "opacity 0.2s ease" };
  return { transition: "opacity 0.2s ease" };
};

const useHitInfo = (refs) => {
  const { focus } = useFocus();
  const hasFocus = !!focus;
  const hit = hasFocus && (refs || []).includes(focus);
  return { hit, hasFocus };
};

/** Thin probability scale with ICD-203 band ticks */
function ProbabilityScale({ p }) {
  return (
    <div>
      <div style={{ position: "relative", height: 6, background: "var(--bg-inset)", marginTop: 6 }}>
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${p * 100}%`, background: C.steel }} />
        {ESTIMATIVE_BANDS.slice(0, -1).map((b) => (
          <div key={b.max} style={{ position: "absolute", left: `${b.max * 100}%`, top: -2, bottom: -2, width: 1, background: "var(--bg-card)" }} />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "var(--mono)", fontSize: 8, color: "var(--text-micro)", marginTop: 3 }}>
        <span>0</span><span>20</span><span>45</span><span>55</span><span>80</span><span>95</span><span>100</span>
      </div>
    </div>
  );
}

// ── Sections ──────────────────────────────────────────────────────────────────
function CaseHeader({ c, runNote, onRun }) {
  const [q, setQ] = useState(c.question);

  useEffect(() => {
    if (c.question) setQ(c.question);
  }, [c.question]);

  return (
    <section className="panel-card">
      <div className="panel-header">
        <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span style={{ color: "var(--text-primary)" }}>{c.id}</span>
          <span style={{ color: "var(--text-micro)", fontWeight: 500 }}>OPENED {c.opened}</span>
          <span style={{ color: "var(--text-micro)", fontWeight: 500 }}>{c.agent}</span>
        </div>
        <Tag tone={STATUS_TONE[c.status]}>{c.status}</Tag>
      </div>

      <div className="investigate-header-grid">
        <div style={{ minWidth: 0 }}>
          <Label>Investigation question</Label>
          <div style={{ display: "flex", gap: 6, marginTop: 4 }}>
            <input
              id="inv-question"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") onRun(q); }}
              spellCheck={false}
              style={{
                flex: 1, minWidth: 0, background: C.inset, border: "1px solid var(--border-subtle)", borderRadius: 2,
                color: "var(--text-primary)", fontFamily: "var(--sans)", fontSize: 12.5, padding: "6px 8px", outline: "none",
              }}
            />
            <button
              id="inv-run"
              onClick={() => onRun(q)}
              style={{
                background: "var(--bg-panel-alt)", border: "1px solid var(--border-subtle)", color: "var(--text-secondary)", borderRadius: 2,
                fontFamily: "var(--mono)", fontSize: 9.5, fontWeight: 700, letterSpacing: "0.06em", padding: "0 12px", cursor: "pointer",
                display: "inline-flex", alignItems: "center", gap: 4,
              }}
            >
              <Search size={11} style={{ color: "var(--accent-teal)" }} />
              RUN ▸
            </button>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 6, fontFamily: "var(--mono)", fontSize: 9.5, color: "var(--text-secondary)" }}>
            <span><span style={{ color: "var(--text-muted)" }}>ENTITIES </span>{c.scope.entities.join(" · ")}</span>
            <span><span style={{ color: "var(--text-muted)" }}>WINDOW </span>{c.scope.window}</span>
            <span><span style={{ color: "var(--text-muted)" }}>CORPUS </span>{c.scope.corpus.join(" · ")}</span>
          </div>
          {runNote && (
            <div style={{ marginTop: 6, fontFamily: "var(--mono)", fontSize: 9.5, color: C.amber }}>{runNote}</div>
          )}
        </div>

        <div className="investigate-metrics-row">
          {[
            ["CONFIDENCE", `${Math.round(c.assessment.confidence * 100)}%`, estimativeWord(c.assessment.confidence)],
            ["ANALYTIC CONF.", c.assessment.analyticConfidence, "source quality"],
            ["EVIDENCE", `${c.retrieval.cited} / ${c.retrieval.retrieved}`, `cited / retrieved · ${c.retrieval.discarded} discarded`],
            ["CONTRADICTIONS", c.contradictions.filter((x) => x.state === "UNRESOLVED").length, "unresolved"],
          ].map(([k, v, sub]) => (
            <div key={k} style={{ padding: "0 14px", borderRight: "1px solid var(--border-subtle)" }}>
              <Label>{k}</Label>
              <div style={{ fontFamily: "var(--mono)", fontSize: 15, fontWeight: 650, color: "var(--text-primary)", marginTop: 2, fontVariantNumeric: "tabular-nums" }}>{v}</div>
              <div style={{ fontFamily: "var(--mono)", fontSize: 8.5, color: "var(--text-micro)" }}>{sub}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function CaseQueue() {
  return (
    <Panel title="Case Queue" meta={`${CASE_QUEUE.length} CASES`}>
      {CASE_QUEUE.map((q) => (
        <div
          key={q.id}
          title={q.loaded ? undefined : "Case not loaded in this build"}
          style={{
            padding: "6px 10px", borderBottom: "1px solid var(--border-subtle)",
            background: q.loaded ? C.hi : "transparent",
            boxShadow: q.loaded ? `inset 2px 0 0 ${C.hiBorder}` : "none",
            opacity: q.loaded ? 1 : 0.6,
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "var(--mono)", fontSize: 8.5, color: "var(--text-muted)" }}>
            <span>{q.id}</span>
            <span>{q.age}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 2, gap: 6 }}>
            <span style={{ fontSize: 11, color: "var(--text-primary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{q.title}</span>
            <Tag tone={STATUS_TONE[q.status]}>{q.status}</Tag>
          </div>
        </div>
      ))}
    </Panel>
  );
}

function Hypotheses({ list }) {
  return (
    <Panel title="Competing Hypotheses" meta="POSTERIOR">
      <div style={{ padding: "4px 10px 8px" }}>
        {list.map((h, i) => (
          <div
            key={h.label}
            className="tactile-press"
            style={{
              padding: "6px 6px",
              borderBottom: i < list.length - 1 ? "1px solid var(--border-subtle)" : "none",
              borderRadius: 2,
              cursor: "pointer",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
              <span style={{ fontSize: 10.5, color: i === 0 ? "var(--text-primary)" : "var(--text-secondary)" }}>
                <span style={{ fontFamily: "var(--mono)", color: "var(--text-muted)", marginRight: 6 }}>{h.label}</span>{h.text}
              </span>
              <span style={{ fontFamily: "var(--mono)", fontSize: 10.5, color: "var(--text-primary)", fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{Math.round(h.p * 100)}%</span>
            </div>
            <div style={{ height: 3, background: "var(--bg-inset)", marginTop: 4, borderRadius: 1, overflow: "hidden" }}>
              <div
                style={{
                  height: "100%",
                  width: `${h.p * 100}%`,
                  background: i === 0 ? "var(--accent-teal)" : "var(--accent-teal)",
                  transition: "width 0.5s cubic-bezier(0.16, 1, 0.3, 1)",
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function Step({ s, n, last }) {
  const { hit, hasFocus } = useHitInfo(s.refs);
  const tone = STATUS_TONE[s.status];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "26px minmax(0,1fr) 92px", gap: 8, padding: "7px 10px", borderBottom: last ? "none" : "1px solid var(--border-subtle)", ...hitStyle(hit, hasFocus) }}>
      <div style={{ fontFamily: "var(--mono)", fontSize: 10, color: "var(--text-muted)", paddingTop: 1 }}>{String(n).padStart(2, "0")}</div>
      <div>
        <div style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text-primary)" }}>{s.title}</div>
        <div style={{ fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.5, marginTop: 2 }}>{s.detail}</div>
        <div style={{ marginTop: 4 }}><Refs ids={s.refs} /></div>
      </div>
      <div style={{ textAlign: "right" }}>
        <Tag tone={tone}>{s.status}</Tag>
        <div style={{ fontFamily: "var(--mono)", fontSize: 13, fontWeight: 650, color: "var(--text-primary)", marginTop: 4, fontVariantNumeric: "tabular-nums" }}>
          {Math.round(s.conf * 100)}%
        </div>
        <div style={{ height: 2, background: "var(--bg-inset)", marginTop: 3 }}>
          <div style={{ height: "100%", width: `${s.conf * 100}%`, background: tone }} />
        </div>
      </div>
    </div>
  );
}

function ObservationRow({ o, onAudit }) {
  const { hit, hasFocus } = useHitInfo(o.refs);
  const flagTone = o.flag === "high" ? C.red : o.flag === "watch" ? C.amber : C.muted;
  return (
    <tr className="tactile-row" style={hitStyle(hit, hasFocus) || undefined}>
      <td style={{ fontFamily: "var(--sans)", color: "var(--text-secondary)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span>{o.metric}</span>
          {onAudit && (
            <button
              className="tactile-press"
              onClick={() => onAudit(o.calc_id || o.refs?.[0] || o.metric)}
              title="Inspect calculation & raw input provenance"
              style={{
                background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", color: "var(--accent-teal, var(--accent-teal))",
                fontFamily: "var(--mono)", fontSize: 8, padding: "0 4px", borderRadius: 1, cursor: "pointer"
              }}
            >
              WHY?
            </button>
          )}
        </div>
      </td>
      <td style={{ textAlign: "right", fontWeight: 600 }}>{o.observed}</td>
      <td style={{ textAlign: "right", color: "var(--text-muted)" }}>{o.baseline}</td>
      <td style={{ textAlign: "right", color: flagTone }}>{o.deviation}</td>
      <td><Refs ids={o.refs} /></td>
    </tr>
  );
}

function Assessment({ a }) {
  return (
    <Panel title="Assessment" meta="ICD-203 SCALE" accent="teal">
      <div style={{ padding: "8px 10px" }}>
        <div style={{ fontFamily: "var(--mono)", fontSize: 11.5, fontWeight: 700, color: "var(--text-primary)", letterSpacing: "0.02em" }}>{a.verdict}</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 8 }}>
          <Label>Probability</Label>
          <span style={{ fontFamily: "var(--mono)", fontSize: 10.5, color: C.steel }}>
            {Math.round(a.confidence * 100)}% · {estimativeWord(a.confidence)}
          </span>
        </div>
        <ProbabilityScale p={a.confidence} />
        <p style={{ fontSize: 11.5, color: "var(--text-secondary)", lineHeight: 1.55, margin: "10px 0 0" }}>{a.summary}</p>

        <Label style={{ marginTop: 10 }}>Implications</Label>
        {a.implications.map((t) => (
          <div key={t} style={{ display: "grid", gridTemplateColumns: "12px 1fr", fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.5, marginTop: 3 }}>
            <span style={{ color: "var(--text-micro)" }}>—</span><span>{t}</span>
          </div>
        ))}

        <Label style={{ marginTop: 10 }}>Information gaps</Label>
        {a.gaps.map((t) => (
          <div key={t} style={{ display: "grid", gridTemplateColumns: "12px 1fr", fontSize: 11, color: "var(--text-muted)", lineHeight: 1.5, marginTop: 3 }}>
            <span style={{ color: C.amber }}>?</span><span>{t}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function Contradiction({ x, last, onAudit }) {
  const { hit, hasFocus } = useHitInfo(x.refs);
  const row = (k, v, color) => (
    <div style={{ display: "grid", gridTemplateColumns: "62px 1fr", gap: 6, marginTop: 2 }}>
      <span style={{ fontFamily: "var(--mono)", fontSize: 8.5, color: "var(--text-muted)", paddingTop: 1 }}>{k}</span>
      <span style={{ fontSize: 10.5, color, lineHeight: 1.45 }}>{v}</span>
    </div>
  );
  return (
    <div style={{ padding: "6px 10px", borderBottom: last ? "none" : "1px solid var(--border-subtle)", ...hitStyle(hit, hasFocus) }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 2 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <Refs ids={x.refs} />
          {onAudit && (
            <button
              className="tactile-press"
              onClick={() => onAudit(x.refs?.[0] || "CONF-01-CRUDE-BASKET")}
              title="Inspect contradiction provenance & authority priority"
              style={{
                background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", color: C.amber,
                fontFamily: "var(--mono)", fontSize: 8, padding: "0 4px", borderRadius: 1, cursor: "pointer"
              }}
            >
              AUDIT
            </button>
          )}
        </div>
        <Tag tone={STATUS_TONE[x.state]}>{x.state}</Tag>
      </div>
      {row("CLAIM", x.claim, "var(--text-primary)")}
      {row("COUNTER", x.counter, "var(--text-secondary)")}
      {row("RESOLVED", x.resolution, "var(--text-muted)")}
    </div>
  );
}

function EvidenceRow({ e, onAudit }) {
  const { focus, setFocus } = useFocus();
  const on = focus === e.id;
  const hasFocus = !!focus;
  const gradeTone = /^[AB]/.test(e.grade) ? "var(--text-primary)" : /^[CD]/.test(e.grade) ? C.amber : C.red;
  return (
    <tr
      id={`evidence-${e.id}`}
      onClick={() => setFocus(on ? null : e.id)}
      style={{ cursor: "pointer", ...(hitStyle(on, hasFocus) || {}) }}
    >
      <td>
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <Ref id={e.id} />
          {onAudit && (
            <button
              onClick={(ev) => { ev.stopPropagation(); onAudit(e.id); }}
              title={`Audit provenance & PIT lineage for ${e.id}`}
              style={{
                background: "var(--bg-inset)", border: "1px solid var(--border-subtle)", color: "var(--accent-teal, var(--accent-teal))",
                fontFamily: "var(--mono)", fontSize: 8, padding: "0 3px", borderRadius: 1, cursor: "pointer"
              }}
            >
              WHY?
            </button>
          )}
        </div>
      </td>
      <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>{e.ts}</td>
      <td style={{ fontFamily: "var(--sans)", color: "var(--text-primary)", whiteSpace: "nowrap" }}>{e.source}</td>
      <td style={{ color: "var(--text-muted)" }}>{e.type}</td>
      <td style={{ fontFamily: "var(--sans)", color: "var(--text-secondary)", lineHeight: 1.45 }}>{e.excerpt}</td>
      <td style={{ textAlign: "right" }}>
        <div style={{ fontVariantNumeric: "tabular-nums" }}>{(e.relevance ?? 0).toFixed(2)}</div>
        <div style={{ height: 2, background: "var(--bg-inset)", marginTop: 2 }}>
          <div style={{ height: "100%", width: `${(e.relevance ?? 0) * 100}%`, background: "var(--accent-teal)" }} />
        </div>
      </td>
      <td style={{ textAlign: "center", fontWeight: 700 }}>
        <span style={{ border: `1px solid ${gradeTone}`, color: gradeTone, padding: "1px 5px", borderRadius: 2, fontSize: 8.5, fontFamily: "var(--mono)" }}>
          {e.grade}
        </span>
      </td>
    </tr>
  );
}

function TimelineRow({ t, last }) {
  const { hit, hasFocus } = useHitInfo(t.refs);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "82px 14px minmax(0,1fr)", padding: "0 10px", ...hitStyle(hit, hasFocus) }}>
      <div style={{ fontFamily: "var(--mono)", fontSize: 9.5, color: "var(--text-muted)", padding: "6px 0" }}>{t.ts}</div>
      <div style={{ position: "relative" }}>
        <div style={{ position: "absolute", left: 4, top: 0, bottom: last ? "50%" : 0, width: 1, background: "var(--border-subtle)" }} />
        <div style={{ position: "absolute", left: 2, top: 10, width: 5, height: 5, background: t.kind === "SOCIAL" ? C.red : C.steel }} />
      </div>
      <div style={{ padding: "5px 0", borderBottom: last ? "none" : "1px solid var(--border-subtle)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 6, alignItems: "center" }}>
          <span style={{ fontSize: 11, color: "var(--text-primary)" }}>{t.event}</span>
          <Refs ids={t.refs} />
        </div>
        <div style={{ fontFamily: "var(--mono)", fontSize: 8.5, color: "var(--text-micro)", marginTop: 1 }}>{t.kind}</div>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function Investigate() {
  const [caseData, setCaseData] = useState(ACTIVE_CASE);
  const [focus, setFocus] = useState(null);
  const [inspectTargetId, setInspectTargetId] = useState(null);
  const [runNote, setRunNote] = useState(null);
  const [running, setRunning] = useState(false);
  const invProgressRef = useRef(null);

  /* Sync sakuga-progress to running state */
  useEffect(() => {
    const el = invProgressRef.current;
    if (!el || typeof el.set !== "function") return;
    if (running) {
      el.reset?.();
      el.set(0.3);
    }
  }, [running]);

  const onRun = async (queryText) => {
    setRunning(true);
    setRunNote("Executing 12-step analytical investigation pipeline...");
    if (invProgressRef.current?.set) invProgressRef.current.set(0.15);
    try {
      if (invProgressRef.current?.set) invProgressRef.current.set(0.4);
      const q = typeof queryText === "string" ? queryText : "Why is India risk increasing today?";
      const res = await fetchApi(`/investigator/query?q=${encodeURIComponent(q)}`);
      if (res && (res.assessment || res.answer)) {
        setCaseData((prev) => ({
          ...prev,
          id: res.id || prev.id,
          title: res.case_title || prev.title,
          question: q,
          status: res.status || "ASSESSED",
          scope: res.scope || prev.scope,
          retrieval: res.retrieval || prev.retrieval,
          hypotheses: (res.hypotheses && res.hypotheses.length > 0) ? res.hypotheses : prev.hypotheses,
          steps: (res.steps && res.steps.length > 0) ? res.steps : prev.steps,
          observations: (res.observations && res.observations.length > 0) ? res.observations : prev.observations,
          timeline: (res.timeline && res.timeline.length > 0) ? res.timeline : prev.timeline,
          evidence: (res.evidence && res.evidence.length > 0) ? res.evidence : prev.evidence,
          assessment: {
            ...prev.assessment,
            verdict: res.risk ? `${res.risk} — ${res.confidence}` : prev.assessment.verdict,
            summary: typeof res.assessment === "string" ? res.assessment : (res.assessment?.summary || res.answer),
            implications: res.key_drivers || res.key_findings || prev.assessment.implications,
            gaps: res.unknowns || res.uncertainty || prev.assessment.gaps,
          },
          contradictions: (res.contradictions && res.contradictions.length > 0)
            ? res.contradictions.map((c) => ({
                claim: c.claim || "Market expectation",
                counter: c.counter || (typeof c === "string" ? c : "Counter-evidence"),
                resolution: c.resolution || "Absorbed / unproven",
                state: c.state || "RECONCILED",
                refs: c.refs || ["EV-103", "EV-104"]
              }))
            : prev.contradictions,
        }));
        const citedCount = res.evidence?.length || 0;
        const traceCount = res.tool_trace?.length || res.steps?.length || 0;
        setRunNote(`✓ Brief Generated: ${res.confidence || 'ASSESSED'} · Cited: ${citedCount} Records · Executed: ${traceCount} Tool Steps`);
        const fx = window.SakugaFX;
        const runBtn = document.getElementById("inv-run");
        if (fx && runBtn) {
          fx.syncPalette?.();
          const c = fx.at(runBtn);
          fx.kira(c.x, c.y - 12, { r: 8, life: 0.5 });
          fx.sfx("kachi", c.x + 20, c.y + 22, { size: 36, rot: -0.06, life: 0.55 });
        }
      } else {
        setRunNote("INSUFFICIENT EVIDENCE for definitive conclusion. Review raw feeds.");
      }
    } catch (err) {
      setRunNote(`Investigation error: ${err.message}`);
    } finally {
      if (invProgressRef.current?.set) invProgressRef.current.set(1);
      setRunning(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const query = params.get("q") || params.get("query");
    if (query) {
      onRun(query);
    }
  }, []);

  const c = caseData;

  return (
    <Layout>
      <FocusCtx.Provider value={{ focus, setFocus }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <CaseHeader c={c} runNote={runNote} onRun={onRun} />
          {running && (
            <div style={{ display: "flex", justifyContent: "center", padding: "12px 0" }}>
              <sakuga-progress ref={invProgressRef} label="Running investigation pipeline" style={{ "--sk-progress-width": "260px" }} />
            </div>
          )}

          <div className="grid-12">
            {/* Left rail */}
            <div className="col-span-3" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <CaseQueue />
              <Hypotheses list={c.hypotheses} />
            </div>

            {/* Reasoning + observations */}
            <div className="col-span-6" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <Panel title="Reasoning Chain" meta={`${c.steps.length} STEPS · STATUS · STEP CONFIDENCE`}>
                {c.steps.map((s, i) => <Step key={i} s={s} n={i + 1} last={i === c.steps.length - 1} />)}
              </Panel>
              <Panel title="Quantitative Observations" meta="VS 20-DAY BASELINE">
                <table className="terminal-table">
                  <thead>
                    <tr>
                      <th>Metric</th>
                      <th style={{ textAlign: "right" }}>Observed</th>
                      <th style={{ textAlign: "right" }}>Baseline</th>
                      <th style={{ textAlign: "right" }}>Deviation</th>
                      <th>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.observations.map((o) => (
                      <ObservationRow key={o.metric} o={o} onAudit={setInspectTargetId} />
                    ))}
                  </tbody>
                </table>
              </Panel>
            </div>

            {/* Assessment + contradictions */}
            <div className="col-span-3" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <Assessment a={c.assessment} />
              <Panel title="Contradictions" meta={`${c.contradictions.length} TESTED`} accent="amber">
                {c.contradictions.map((x, i) => (
                  <Contradiction key={i} x={x} last={i === c.contradictions.length - 1} onAudit={setInspectTargetId} />
                ))}
              </Panel>
            </div>
          </div>

          <div className="grid-12">
            <Panel title="Retrieved Evidence & Source References" meta="ADMIRALTY GRADE · CLICK TO TRACE" style={{ gridColumn: "span 8 / span 8" }}>
              <div style={{ overflowX: "auto" }}>
                <table className="terminal-table">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Timestamp</th>
                      <th>Source</th>
                      <th>Type</th>
                      <th>Excerpt</th>
                      <th style={{ textAlign: "right" }}>Relevance</th>
                      <th style={{ textAlign: "center" }}>Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.evidence.map((e) => (
                      <EvidenceRow key={e.id} e={e} onAudit={setInspectTargetId} />
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
            <Panel title="Event Timeline" meta="IST" style={{ gridColumn: "span 4 / span 4" }}>
              {c.timeline.map((t, i) => <TimelineRow key={i} t={t} last={i === c.timeline.length - 1} />)}
            </Panel>
          </div>

          <div style={{ fontFamily: "var(--mono)", fontSize: 8.5, color: "var(--text-micro)", display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 2px" }}>
            <span>Grades: source reliability A (reliable) to F (cannot judge) · information credibility 1 (confirmed) to 6 (cannot judge)</span>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span>{focus ? `TRACING ${focus}` : "Select an evidence ID to trace"}</span>
              {focus && (
                <button
                  id="btn-inspect-focus"
                  onClick={() => setInspectTargetId(focus)}
                  style={{
                    background: "var(--bg-panel-alt)",
                    border: "1px solid var(--accent-teal, var(--accent-teal))",
                    color: "var(--accent-teal, var(--accent-teal))",
                    fontFamily: "var(--mono)",
                    fontSize: 8.5,
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: 2,
                    cursor: "pointer"
                  }}
                >
                  AUDIT PROVENANCE (WHY?) →
                </button>
              )}
            </div>
          </div>
        </div>
      </FocusCtx.Provider>

      {/* Institutional Phase 14 Trust / Provenance Inspector Drawer */}
      <TrustInspector
        targetId={inspectTargetId}
        onClose={() => setInspectTargetId(null)}
        cutoff="2026-10-06T00:00:00"
      />
    </Layout>
  );
}
