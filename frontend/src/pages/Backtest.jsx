import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Area, XAxis, YAxis, Tooltip,
  ResponsiveContainer, ComposedChart, Line, CartesianGrid, ReferenceLine
} from 'recharts';
import Layout from '../components/layout/Layout';
import ResearchDesk from '../components/intel/ResearchDesk';
import { fetchApi as safeFetch } from '../services/api';

/** Theme-aware custom tooltip */
const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;
  const p = payload[0].payload;
  const scoreColor =
    p.danger_score >= 75 ? 'var(--accent-red)'
    : p.danger_score >= 50 ? 'var(--accent-amber)'
    : 'var(--accent-teal)';
  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border-default)',
      padding: '12px 14px',
      borderRadius: 2,
      minWidth: 200,
    }}>
      <div style={{ color: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--mono)', marginBottom: 8, letterSpacing: '0.06em' }}>
        {label}
      </div>
      <div style={{ color: 'var(--text-primary)', fontSize: 14, fontWeight: 700, fontFamily: 'var(--mono)' }}>
        ₹{p.price?.toLocaleString('en-IN')}
      </div>
      <div style={{ color: scoreColor, fontSize: 13, fontWeight: 700, fontFamily: 'var(--mono)', marginTop: 4 }}>
        SCENARIO SCORE: {p.danger_score}
      </div>
      {p.flags && p.flags.length > 0 && (
        <div style={{ marginTop: 8 }}>
          {p.flags.map((f, i) => (
            <div key={i} style={{ color: 'var(--accent-red)', fontSize: 10, fontFamily: 'var(--sans)', marginTop: 2 }}>• {f}</div>
          ))}
        </div>
      )}
    </div>
  );
};

export default function Backtest() {
  const [activeWorkspaceTab, setActiveWorkspaceTab] = useState('research'); // 'research' | 'replay'
  const [data, setData] = useState(null);
  const [events, setEvents] = useState(null);
  const [metadata, setMetadata] = useState(null);
  const [loading, setLoading] = useState(true);
  const [fetchProgress, setFetchProgress] = useState(0);
  const progressRef = useRef(null);
  const [scrubIndex, setScrubIndex] = useState(0);

  useEffect(() => {
    let active = true;
    setFetchProgress(0.15);
    safeFetch('/warning/api/backtest/hindenburg', { root: true, timeout: 20000 }).then(resp => {
      if (!active) return;
      // Do not present older, assumption-unlabelled payloads as verified backtests.
      if (Array.isArray(resp?.data) && resp.data.length && resp.methodology && resp.as_of) {
        const rows = resp.data.filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d?.raw_date || "")
          && Number.isFinite(d.price) && d.price > 0 && Number.isFinite(d.danger_score));
        if (rows.length) {
          setData(rows);
          setEvents(Array.isArray(resp.events) ? resp.events : []);
          setScrubIndex(rows.length - 1);
          setMetadata({ source: resp.source, asOf: rows[rows.length - 1].raw_date, method: resp.methodology });
        }
      }
      setFetchProgress(0.95);
    }).catch(() => {})
      .finally(() => {
        if (!active) return;
        setFetchProgress(1);
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  /* Sync progress to sakuga-progress element */
  useEffect(() => {
    if (progressRef.current && typeof progressRef.current.set === "function") {
      progressRef.current.set(fetchProgress);
    }
  }, [fetchProgress]);

  if (loading) {
    return (
      <Layout>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "60vh", gap: 16 }}>
          <sakuga-progress ref={progressRef} label="Running historical backtest" style={{ "--sk-progress-width": "280px" }} />
          <span style={{ color: "var(--text-muted)", fontFamily: "var(--mono)", fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", marginTop: 16 }}>
            LOADING BACKTEST DATA
          </span>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Workspace Mode Bar with Sliding Pill */}
        <div className="terminal-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{
              fontSize: 10,
              fontFamily: 'var(--mono)',
              color: 'var(--text-muted)',
              letterSpacing: '0.12em',
              textTransform: 'uppercase'
            }}>
              View
            </span>
            <div style={{ display: 'flex', gap: 6, position: 'relative' }}>
              <button data-terminal-control="tab" type="button" aria-pressed={activeWorkspaceTab === 'research'}
                className="tactile-press"
                onClick={() => setActiveWorkspaceTab('research')}
                style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6, zIndex: 1 }}
              >
                {activeWorkspaceTab === 'research' && (
                  <motion.div
                    layoutId="activeBacktestWorkspacePill"
                    transition={{ type: "spring", damping: 30, stiffness: 400 }}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'var(--accent-teal)',
                      borderRadius: 1,
                      zIndex: -1,
                    }}
                  />
                )}
                <span style={{ fontSize: 9, opacity: 0.8 }}>REV-11</span>
                <span>RESEARCH & RISK EVALUATION DESK</span>
              </button>
              <button data-terminal-control="tab" type="button" aria-pressed={activeWorkspaceTab === 'replay'}
                className="tactile-press"
                onClick={() => setActiveWorkspaceTab('replay')}
                style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6, zIndex: 1 }}
              >
                {activeWorkspaceTab === 'replay' && (
                  <motion.div
                    layoutId="activeBacktestWorkspacePill"
                    transition={{ type: "spring", damping: 30, stiffness: 400 }}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      background: 'var(--accent-teal)',
                      borderRadius: 1,
                      zIndex: -1,
                    }}
                  />
                )}
                <span style={{ fontSize: 9, opacity: 0.8 }}>ADB-01</span>
                <span>ADANI CRASH & FORENSIC REPLAY</span>
              </button>
            </div>
          </div>
          <div style={{
            fontSize: 10,
            fontFamily: 'var(--mono)',
            color: 'var(--text-muted)',
            display: 'flex',
            alignItems: 'center',
            gap: 6
          }}>
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent-green)' }} />
            <span>HISTORICAL RESEARCH · NOT PREDICTIVE VALIDATION</span>
          </div>
        </div>

        {/* TAB 1: PHASE 11 RESEARCH EVALUATION DESK */}
        {activeWorkspaceTab === 'research' && (
          <ResearchDesk />
        )}

        {/* TAB 2: ADANI FORENSIC REPLAY */}
        {activeWorkspaceTab === 'replay' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* ── HEADER ── */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-default)',
              borderLeft: '4px solid var(--accent-teal)',
              borderRadius: 2,
              padding: '16px 20px',
            }}>
              <div style={{ color: 'var(--text-primary)', fontSize: 16, fontWeight: 700, fontFamily: 'var(--mono)', marginBottom: 6, letterSpacing: '0.02em' }}>
                HISTORICAL SCENARIO REPLAY: ADANIENT.NS
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: 12, lineHeight: 1.5, margin: 0, maxWidth: 800, fontFamily: 'var(--sans)' }}>
                Retrospective Yahoo Finance daily price and volume history with fixed macro, news and flow assumptions. It is not a historical measurement of those inputs or evidence of forecasting skill.
              </p>

              {data && (
                <div style={{ marginTop: 12, background: 'var(--bg-inset)', padding: '8px 14px', borderRadius: 2, border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ color: 'var(--accent-teal)', fontWeight: 700, fontSize: 11, fontFamily: 'var(--mono)' }}>HISTORICAL SCENARIO</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 11.5, fontFamily: 'var(--sans)' }}>
                    Displaying <span style={{ color: 'var(--accent-teal)', fontWeight: 700 }}>{data.length} sampled observations</span> from {data[0].raw_date} through {metadata?.asOf || "unavailable"}.
                    Source: {metadata?.source || "Unavailable"}.
                  </span>
                </div>
              )}
            </div>

            {/* ── CHART OR STATE ── */}
            {loading ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: 400, gap: 14 }}>
                <div style={{ display: 'flex', gap: 6 }}>
                  {[0, 1, 2].map(i => (
                    <span key={i} style={{
                      width: 8, height: 8, borderRadius: '50%',
                      background: 'var(--accent-teal)', display: 'inline-block',
                      animation: `_pulse 1.2s ease-in-out ${i * 0.2}s infinite`,
                    }} />
                  ))}
                </div>
                <span style={{ color: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--mono)', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                  Simulating Danger Scores
                </span>
              </div>
            ) : !data || data.length === 0 ? (
              <div style={{
                background: 'var(--bg-card)', border: '1px solid var(--border-default)',
                borderRadius: 2, padding: 40, textAlign: 'center',
              }}>
                <div style={{ color: 'var(--text-muted)', fontSize: 13, fontFamily: 'var(--mono)' }}>Historical replay unavailable.</div>
                <div style={{ color: 'var(--text-micro)', fontSize: 10, fontFamily: 'var(--sans)', marginTop: 6 }}>No validated dated replay was returned. Retry when the data source is available.</div>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {/* B1: INTERACTIVE SCENARIO TIMELINE SCRUBBER */}
                {data && data.length > 0 && (() => {
                  const cur = data[scrubIndex] || data[data.length - 1];
                  const curScoreColor = (cur?.danger_score || 0) >= 75 ? 'var(--accent-red)' : (cur?.danger_score || 0) >= 50 ? 'var(--accent-amber)' : 'var(--accent-teal)';
                  return (
                    <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-default)', borderLeft: '3px solid var(--accent-teal)', borderRadius: 2, padding: '10px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 10, fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--accent-teal)', letterSpacing: '0.06em' }}>
                            HISTORICAL SCENARIO TIMELINE
                          </span>
                          <span style={{ fontSize: 9, fontFamily: 'var(--mono)', color: 'var(--text-muted)' }}>
                            [{scrubIndex + 1} / {data.length} SAMPLED OBSERVATIONS]
                          </span>
                        </div>

                        {/* Presets */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span style={{ fontSize: 8.5, fontFamily: 'var(--mono)', color: 'var(--text-muted)', marginRight: 4 }}>KEY EVENTS:</span>
                          {[
                            { label: 'HINDENBURG (JAN 2023)', match: '2023-01-24' },
                            { label: 'DOJ INDICT (NOV 2024)', match: '2024-11-20' },
                            { label: 'LAST OBSERVATION', index: data.length - 1 }
                          ].map((p, idx) => {
                            const targetIdx = p.index !== undefined ? p.index : data.findIndex(d => d.raw_date === p.match);
                            const isCurrent = targetIdx === scrubIndex;
                            return (
                              <button data-terminal-control="secondary" type="button"
                                key={idx}
                                className="tactile-press"
                                disabled={targetIdx < 0}
                                onClick={() => {
                                  if (targetIdx >= 0) setScrubIndex(targetIdx);
                                }}
                              >
                                {p.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Scrubber Range Input */}
                      <input
                        type="range"
                        min="0"
                        max={data.length - 1}
                        value={scrubIndex}
                        onChange={(e) => setScrubIndex(Number(e.target.value))}
                        style={{
                          width: '100%',
                          accentColor: 'var(--accent-teal)',
                          cursor: 'ew-resize',
                          height: 4,
                          background: 'var(--border-subtle)',
                        }}
                      />

                      {/* Real-time Point Telemetry Readout */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 8, fontSize: 9, fontFamily: 'var(--mono)' }}>
                        <div style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-subtle)', padding: '4px 8px', borderRadius: 2 }}>
                          <span style={{ color: 'var(--text-muted)' }}>INSPECTION DATE: </span>
                          <strong style={{ color: 'var(--text-primary)' }}>{cur?.date || '—'}</strong>
                        </div>
                        <div style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-subtle)', padding: '4px 8px', borderRadius: 2 }}>
                          <span style={{ color: 'var(--text-muted)' }}>PRICE: </span>
                          <strong style={{ color: 'var(--accent-teal)' }}>₹{cur?.price?.toLocaleString('en-IN')}</strong>
                        </div>
                        <div style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-subtle)', padding: '4px 8px', borderRadius: 2 }}>
                          <span style={{ color: 'var(--text-muted)' }}>SCENARIO SCORE: </span>
                          <strong style={{ color: curScoreColor }}>{cur?.danger_score}/100</strong>
                        </div>
                        <div style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-subtle)', padding: '4px 8px', borderRadius: 2 }}>
                          <span style={{ color: 'var(--text-muted)' }}>FLAGS: </span>
                          <span style={{ color: cur?.flags?.length ? 'var(--accent-red)' : 'var(--accent-green)' }}>
                            {cur?.flags?.length ? cur.flags.join(' · ') : 'No threshold triggered under assumptions'}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-default)', borderRadius: 2, padding: '16px 16px 16px 0' }}>
                  <ResponsiveContainer width="100%" height={460}>
                    <ComposedChart data={data}>
                      <defs>
                        <linearGradient id="colorScore" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%"  stopColor="var(--accent-red)" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="var(--accent-red)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-default)" vertical={false} />
                      <XAxis dataKey="date" stroke="var(--text-micro)" tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--mono)' }} tickMargin={10} minTickGap={60} />
                      <YAxis yAxisId="left"  stroke="var(--text-micro)" domain={['auto', 'auto']} tick={{ fill: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--mono)' }} tickFormatter={v => `₹${v}`} />
                      <YAxis yAxisId="right" orientation="right" stroke="var(--accent-red)" domain={[0, 100]} tick={{ fill: 'var(--accent-red)', fontSize: 10, fontFamily: 'var(--mono)' }} />
                      <Tooltip content={<CustomTooltip />} />
                      <ReferenceLine yAxisId="left" x="24 Jan 2023" stroke="var(--accent-red)" strokeDasharray="3 3" label={{ position: 'top', value: 'Hindenburg Report', fill: 'var(--accent-red)', fontSize: 10, fontFamily: 'var(--mono)' }} />
                      <ReferenceLine yAxisId="left" x="20 Nov 2024" stroke="var(--accent-red)" strokeDasharray="3 3" label={{ position: 'top', value: 'DoJ Indictment', fill: 'var(--accent-red)', fontSize: 10, fontFamily: 'var(--mono)' }} />
                      {data?.[scrubIndex]?.date && (
                        <ReferenceLine yAxisId="left" x={data[scrubIndex].date} stroke="var(--accent-teal)" strokeWidth={2} />
                      )}
                      <Area yAxisId="right" type="monotone" dataKey="danger_score" stroke="var(--accent-red)" fillOpacity={1} fill="url(#colorScore)" />
                      <Line yAxisId="left"  type="monotone" dataKey="price" stroke="var(--accent-teal)" dot={false} strokeWidth={2} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* ── FORENSIC EVENTS ── */}
            {events && events.length > 0 && (
              <div>
                <div style={{ color: 'var(--text-muted)', fontSize: 10, fontFamily: 'var(--mono)', marginBottom: 12, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                  FORENSIC VALIDATION — MODEL BLOCK D
                </div>
                <div className="anomalies-clusters-grid">
                  {events.map((ev, i) => (
                    <div key={i} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-default)', borderRadius: 2, padding: 16 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                        <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--sans)' }}>{ev.event}</div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'var(--mono)' }}>{ev.event_date}</div>
                      </div>

                      {ev.error ? (
                        <div style={{ color: 'var(--accent-red)', fontSize: 12, fontFamily: 'var(--sans)' }}>Error: {ev.error}</div>
                      ) : (
                        <>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
                            <div style={{ background: 'rgba(245, 158, 11, 0.08)', borderLeft: '3px solid var(--accent-amber)', padding: '8px 12px', fontSize: 12, color: 'var(--text-secondary)', fontFamily: 'var(--sans)', borderRadius: '0 2px 2px 0' }}>
                              {ev.reduce_signal}
                            </div>
                            <div style={{ background: 'rgba(239, 68, 68, 0.08)', borderLeft: '3px solid var(--accent-red)', padding: '8px 12px', fontSize: 12, color: 'var(--text-secondary)', fontFamily: 'var(--sans)', borderRadius: '0 2px 2px 0' }}>
                              {ev.exit_signal}
                            </div>
                          </div>
                          <div style={{ fontSize: 9, color: 'var(--text-micro)', marginBottom: 8, fontFamily: 'var(--mono)', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                            Post-event close-to-close returns (observed sessions)
                          </div>
                          <div style={{ display: 'flex', gap: 10 }}>
                            {[['1 DAY', ev.drawdown_1d], ['5 DAYS', ev.drawdown_5d], ['10 DAYS', ev.drawdown_10d]].map(([period, val]) => (
                              <div key={period} style={{ background: 'var(--bg-base)', padding: '8px 12px', borderRadius: 2, flex: 1, textAlign: 'center', border: '1px solid var(--border-default)' }}>
                                <div style={{ fontSize: 9, color: 'var(--text-micro)', marginBottom: 4, fontFamily: 'var(--mono)', textTransform: 'uppercase' }}>{period}</div>
                                <div style={{ fontSize: 13, fontWeight: 700, fontFamily: 'var(--mono)', color: (val || '').includes('+') ? 'var(--accent-teal)' : 'var(--accent-red)' }}>{val ?? "Unavailable"}</div>
                              </div>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
