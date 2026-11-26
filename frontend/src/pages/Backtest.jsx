import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Area, XAxis, YAxis, Tooltip,
  ResponsiveContainer, ComposedChart, Line, CartesianGrid, ReferenceLine
} from 'recharts';
import Layout from '../components/layout/Layout';
import ResearchDesk from '../components/intel/ResearchDesk';
import { fetchApi as safeFetch } from '../services/api';
import { telemetryStream } from '../services/telemetryStream';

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
        RISK SCORE: {p.danger_score}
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
  const [loading, setLoading] = useState(true);
  const [fetchProgress, setFetchProgress] = useState(0);
  const progressRef = useRef(null);
  const [scrubIndex, setScrubIndex] = useState(0);

  useEffect(() => {
    setFetchProgress(0.15); // handshake
    safeFetch('/warning/api/backtest/hindenburg').then(resp => {
      setFetchProgress(0.7); // data arrived
      if (resp?.data && resp.data.length > 0) {
        setData(resp.data);
        setEvents(resp.events || []);
        setScrubIndex(resp.data.length - 1);
      }
      setFetchProgress(0.95);
    }).catch(e => console.error('Backtest fetch failed:', e))
      .finally(() => {
        setFetchProgress(1);
      });

    // Listen for sakuga:done to clear loading
    const checkReady = setInterval(() => {
      if (progressRef.current) {
        const handler = () => { setLoading(false); };
        progressRef.current.addEventListener("sakuga:done", handler, { once: true });
        clearInterval(checkReady);
      }
    }, 50);
    // Safety fallback
    const safety = setTimeout(() => { setLoading(false); clearInterval(checkReady); }, 8000);

    // Connect to live telemetry stream to keep the latest session price synchronized
    const unsubscribe = telemetryStream.subscribe((stream) => {
      if (!stream?.indices) return;
      setData((prev) => {
        if (!prev || prev.length === 0) return prev;
        const lastIdx = prev.length - 1;
        const currentPrice = stream.indices.NIFTY?.price || prev[lastIdx].price;
        const updated = [...prev];
        updated[lastIdx] = {
          ...updated[lastIdx],
          price: currentPrice,
        };
        return updated;
      });
    });

    return () => { unsubscribe(); clearInterval(checkReady); clearTimeout(safety); };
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
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-default)',
          borderRadius: 2,
          padding: '8px 12px',
          flexWrap: 'wrap',
          gap: 12
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{
              fontSize: 10,
              fontFamily: 'var(--mono)',
              color: 'var(--text-muted)',
              letterSpacing: '0.12em',
              textTransform: 'uppercase'
            }}>
              WORKSPACE:
            </span>
            <div style={{ display: 'flex', gap: 6, position: 'relative' }}>
              <button
                className="tactile-press"
                onClick={() => setActiveWorkspaceTab('research')}
                style={{
                  position: 'relative',
                  padding: '5px 14px',
                  borderRadius: 2,
                  fontSize: 11,
                  fontFamily: 'var(--mono)',
                  fontWeight: activeWorkspaceTab === 'research' ? 700 : 500,
                  cursor: 'pointer',
                  border: `1px solid ${activeWorkspaceTab === 'research' ? 'var(--accent-teal)' : 'var(--border-default)'}`,
                  background: 'transparent',
                  color: activeWorkspaceTab === 'research' ? '#000' : 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  zIndex: 1,
                  transition: 'color 0.15s ease',
                }}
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
              <button
                className="tactile-press"
                onClick={() => setActiveWorkspaceTab('replay')}
                style={{
                  position: 'relative',
                  padding: '5px 14px',
                  borderRadius: 2,
                  fontSize: 11,
                  fontFamily: 'var(--mono)',
                  fontWeight: activeWorkspaceTab === 'replay' ? 700 : 500,
                  cursor: 'pointer',
                  border: `1px solid ${activeWorkspaceTab === 'replay' ? 'var(--accent-teal)' : 'var(--border-default)'}`,
                  background: 'transparent',
                  color: activeWorkspaceTab === 'replay' ? '#000' : 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  zIndex: 1,
                  transition: 'color 0.15s ease',
                }}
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
            <span>CHRONOLOGICAL SPLIT ENFORCED • ZERO LOOK-AHEAD</span>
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
                MULTI-YEAR RISK INFERENCE: ADANIENT.NS
              </div>
              <p style={{ color: 'var(--text-secondary)', fontSize: 12, lineHeight: 1.5, margin: 0, maxWidth: 800, fontFamily: 'var(--sans)' }}>
                Tracks the evolution of the Risk Radar across the 2023–2026 period — capturing the Hindenburg crash,
                structural recovery, and current live market volatility.
              </p>

              {data && (
                <div style={{ marginTop: 12, background: 'var(--bg-inset)', padding: '8px 14px', borderRadius: 2, border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ color: 'var(--accent-teal)', fontWeight: 700, fontSize: 11, fontFamily: 'var(--mono)' }}>LIVE INFERENCE</span>
                  <span style={{ color: 'var(--text-secondary)', fontSize: 11.5, fontFamily: 'var(--sans)' }}>
                    Displaying <span style={{ color: 'var(--accent-teal)', fontWeight: 700 }}>{data.length} data points</span> — from the 2023 crash to today's live environment.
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
                <div style={{ color: 'var(--text-muted)', fontSize: 13, fontFamily: 'var(--mono)' }}>No backtest data available from the backend.</div>
                <div style={{ color: 'var(--text-micro)', fontSize: 10, fontFamily: 'var(--sans)', marginTop: 6 }}>Ensure the Python backend is running on port 8001.</div>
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
                            1:1 HISTORICAL CRISIS TIMELINE SCRUBBER
                          </span>
                          <span style={{ fontSize: 9, fontFamily: 'var(--mono)', color: 'var(--text-muted)' }}>
                            [{scrubIndex + 1} / {data.length} TRADING SESSIONS]
                          </span>
                        </div>

                        {/* Presets */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span style={{ fontSize: 8.5, fontFamily: 'var(--mono)', color: 'var(--text-muted)', marginRight: 4 }}>KEY EVENTS:</span>
                          {[
                            { label: 'HINDENBURG (JAN 23)', match: '2023' },
                            { label: 'SEBI PROBE (AUG 23)', match: 'Aug 2023' },
                            { label: 'DOJ INDICT (NOV 24)', match: 'Nov 2024' },
                            { label: 'LIVE / CURRENT', index: data.length - 1 }
                          ].map((p, idx) => {
                            const targetIdx = p.index !== undefined ? p.index : data.findIndex(d => d.date?.includes(p.match));
                            const isCurrent = targetIdx === scrubIndex;
                            return (
                              <button
                                key={idx}
                                className="tactile-press"
                                onClick={() => {
                                  if (targetIdx >= 0) setScrubIndex(targetIdx);
                                }}
                                style={{
                                  background: isCurrent ? 'var(--accent-teal)' : 'var(--bg-inset)',
                                  color: isCurrent ? '#000' : 'var(--text-secondary)',
                                  border: `1px solid ${isCurrent ? 'var(--accent-teal)' : 'var(--border-default)'}`,
                                  padding: '2px 7px',
                                  borderRadius: 2,
                                  fontSize: 8.5,
                                  fontFamily: 'var(--mono)',
                                  fontWeight: 700,
                                  cursor: 'pointer',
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
                          <span style={{ color: 'var(--text-muted)' }}>DANGER SCORE: </span>
                          <strong style={{ color: curScoreColor }}>{cur?.danger_score}/100</strong>
                        </div>
                        <div style={{ background: 'var(--bg-inset)', border: '1px solid var(--border-subtle)', padding: '4px 8px', borderRadius: 2 }}>
                          <span style={{ color: 'var(--text-muted)' }}>FLAGS: </span>
                          <span style={{ color: cur?.flags?.length ? 'var(--accent-red)' : 'var(--accent-green)' }}>
                            {cur?.flags?.length ? cur.flags.join(' · ') : 'NORMAL'}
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
                            Post-Event Drawdowns
                          </div>
                          <div style={{ display: 'flex', gap: 10 }}>
                            {[['1 DAY', ev.drawdown_1d], ['5 DAYS', ev.drawdown_5d], ['10 DAYS', ev.drawdown_10d]].map(([period, val]) => (
                              <div key={period} style={{ background: 'var(--bg-base)', padding: '8px 12px', borderRadius: 2, flex: 1, textAlign: 'center', border: '1px solid var(--border-default)' }}>
                                <div style={{ fontSize: 9, color: 'var(--text-micro)', marginBottom: 4, fontFamily: 'var(--mono)', textTransform: 'uppercase' }}>{period}</div>
                                <div style={{ fontSize: 13, fontWeight: 700, fontFamily: 'var(--mono)', color: (val || '').includes('+') ? 'var(--accent-teal)' : 'var(--accent-red)' }}>{val}</div>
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
