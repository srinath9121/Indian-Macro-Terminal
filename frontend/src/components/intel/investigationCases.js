/**
 * investigationCases.js
 *
 * Structured case files for the Investigation Desk.
 * Shape mirrors the planned /api/investigate response so the backend agent
 * can replace this module without UI changes.
 *
 * Source reliability uses the Admiralty grading (A–F source, 1–6 information).
 * Confidence language follows ICD-203 estimative probability bands.
 */

export const ESTIMATIVE_BANDS = [
  { max: 0.05, word: "ALMOST NO CHANCE" },
  { max: 0.2,  word: "VERY UNLIKELY" },
  { max: 0.45, word: "UNLIKELY" },
  { max: 0.55, word: "ROUGHLY EVEN" },
  { max: 0.8,  word: "LIKELY" },
  { max: 0.95, word: "VERY LIKELY" },
  { max: 1.0,  word: "ALMOST CERTAIN" },
];

export const estimativeWord = (p) => ESTIMATIVE_BANDS.find((b) => p <= b.max)?.word ?? "—";

export const CASE_QUEUE = [
  { id: "INV-2026-1005-014", title: "ADANIPOWER volume anomaly (3.4×)", status: "ASSESSED", age: "45m", loaded: true },
  { id: "INV-2026-1005-013", title: "Bank NIFTY FII outflow attribution", status: "RUNNING",  age: "1h",  loaded: false },
  { id: "INV-2026-1005-011", title: "INR weakness vs DXY divergence",     status: "QUEUED",   age: "2h",  loaded: false },
  { id: "INV-2026-1004-009", title: "OMC under-recovery & Brent spike",   status: "CLOSED",   age: "1d",  loaded: false },
  { id: "INV-2026-1003-006", title: "TATAMOTORS delivery accumulation",   status: "CLOSED",   age: "2d",  loaded: false },
];

export const ACTIVE_CASE = {
  id: "INV-2026-1005-014",
  opened: "05 OCT 2026 · 16:02 IST",
  agent: "INVESTIGATOR v0.1 · retrieval + rule chain",
  status: "ASSESSED",
  question:
    "What explains ADANIPOWER's 3.4× volume spike with a −1.6% decline on 05 Oct 2026, and is it company-specific or sector-driven?",
  scope: {
    entities: ["ADANIPOWER", "NIFTY ENERGY", "NTPC", "TATAPOWER"],
    window: "01 OCT – 05 OCT 2026",
    corpus: ["NSE", "BSE", "CEA", "Reuters", "Social"],
  },
  retrieval: { retrieved: 37, cited: 8, discarded: 3 },

  evidence: [
    { id: "E1", ts: "05 OCT 15:30", source: "NSE Bhavcopy",        type: "MARKET",  excerpt: "Traded qty 8.42 Cr vs 20D avg 2.48 Cr; delivery 31.4% vs 20D avg 46.2%.", relevance: 0.96, grade: "A1" },
    { id: "E2", ts: "05 OCT 14:52", source: "NSE Bulk/Block Deals", type: "FLOW",    excerpt: "Block: 1.12 Cr shares @ ₹594.10. Seller: Category-I FPI.", relevance: 0.91, grade: "A1" },
    { id: "E3", ts: "04 OCT 19:40", source: "BSE Corporate Filing", type: "FILING",  excerpt: "Unit-3 Mundra (660 MW) forced outage; restoration expected in 9–12 days.", relevance: 0.84, grade: "A2" },
    { id: "E4", ts: "05 OCT 08:00", source: "CEA Daily Gen Report", type: "MACRO",   excerpt: "All-India thermal PLF 68.1%; pithead coal stock 14.2 days.", relevance: 0.52, grade: "A2" },
    { id: "E5", ts: "05 OCT 11:20", source: "Reuters",              type: "NEWS",    excerpt: "Indonesian 4200 GAR coal +7% w/w on export curbs.", relevance: 0.71, grade: "B2" },
    { id: "E6", ts: "05 OCT 15:30", source: "NSE F&O OI",           type: "DERIV",   excerpt: "Futures OI +18.6% with falling price (short build-up); options PCR 0.62.", relevance: 0.88, grade: "A1" },
    { id: "E7", ts: "05 OCT 10:05", source: "Social aggregation",   type: "SOCIAL",  excerpt: "Unverified claims of a regulatory notice. No corroborating filing found.", relevance: 0.22, grade: "E5" },
    { id: "E8", ts: "05 OCT 15:30", source: "NSE Index Data",       type: "MARKET",  excerpt: "NIFTY ENERGY −1.05%; NTPC −0.4%, TATAPOWER −0.7%.", relevance: 0.79, grade: "A1" },
  ],

  timeline: [
    { ts: "04 OCT 19:40", kind: "FILING", event: "Unit-3 outage disclosed after market close", refs: ["E3"] },
    { ts: "05 OCT 08:00", kind: "MACRO",  event: "CEA reports thermal PLF 68.1%, coal stocks adequate", refs: ["E4"] },
    { ts: "05 OCT 09:15", kind: "MARKET", event: "Opens −0.6% on elevated pre-open quantity", refs: ["E1"] },
    { ts: "05 OCT 10:05", kind: "SOCIAL", event: "Unverified regulatory-notice claims circulate", refs: ["E7"] },
    { ts: "05 OCT 11:20", kind: "NEWS",   event: "Imported coal +7% w/w reported", refs: ["E5"] },
    { ts: "05 OCT 14:52", kind: "FLOW",   event: "Block deal: 1.12 Cr shares by FPI", refs: ["E2"] },
    { ts: "05 OCT 15:30", kind: "MARKET", event: "Closes −1.6%; futures OI +18.6%", refs: ["E1", "E6"] },
  ],

  observations: [
    { metric: "Volume",                   observed: "8.42 Cr",  baseline: "2.48 Cr (20D)", deviation: "3.4× · +3.8σ", flag: "high",   refs: ["E1"] },
    { metric: "Delivery %",               observed: "31.4%",    baseline: "46.2% (20D)",   deviation: "−14.8 pp",     flag: "high",   refs: ["E1"] },
    { metric: "Price return",             observed: "−1.60%",   baseline: "σ 1.9% (20D)",  deviation: "−0.8σ",        flag: "normal", refs: ["E1"] },
    { metric: "Return vs NIFTY ENERGY",   observed: "−0.55%",   baseline: "—",             deviation: "−0.5σ",        flag: "normal", refs: ["E8"] },
    { metric: "Futures OI change",        observed: "+18.6%",   baseline: "+2.1% (20D)",   deviation: "+3.1σ",        flag: "high",   refs: ["E6"] },
    { metric: "Block deal share of vol.", observed: "13.3%",    baseline: "—",             deviation: "single seller", flag: "watch", refs: ["E2", "E1"] },
    { metric: "Capacity offline",         observed: "660 MW",   baseline: "15.25 GW",      deviation: "4.3% · 9–12d", flag: "watch",  refs: ["E3"] },
  ],

  steps: [
    {
      title: "Confirm the anomaly is statistically real",
      detail: "Volume is +3.8σ above its 20-day baseline while the price move is only −0.8σ. The anomaly is driven by volume, not price.",
      refs: ["E1"], status: "SUPPORTED", conf: 0.95,
    },
    {
      title: "Test the sector-driven hypothesis",
      detail: "Peers fell 0.4–0.7% and the sector index fell 1.05%. Underperformance vs sector is only −0.55%. The sector explains part of the price move but not the volume.",
      refs: ["E8", "E4", "E5"], status: "PARTIAL", conf: 0.6,
    },
    {
      title: "Identify a company-specific catalyst",
      detail: "660 MW outage (≈4.3% of capacity) disclosed post-market on 04 Oct. Estimated FY EBITDA impact <0.5%: material to sentiment, minor to fundamentals.",
      refs: ["E3"], status: "SUPPORTED", conf: 0.78,
    },
    {
      title: "Decompose volume composition",
      detail: "A single FPI block accounts for 13% of volume. Delivery fell to 31.4%, so most turnover was intraday or speculative rather than accumulation or distribution.",
      refs: ["E2", "E1"], status: "SUPPORTED", conf: 0.81,
    },
    {
      title: "Read derivatives positioning",
      detail: "Futures OI +18.6% into a falling price indicates short build-up; PCR 0.62 is bearish. Directional shorting clustered around the outage news.",
      refs: ["E6"], status: "SUPPORTED", conf: 0.83,
    },
    {
      title: "Evaluate the regulatory-notice rumour",
      detail: "No exchange filing and no SEBI order; source graded E5. Rejected as the driver, although its 10:05 timing coincides with an intraday volume burst.",
      refs: ["E7"], status: "REJECTED", conf: 0.12,
    },
  ],

  contradictions: [
    {
      claim: "The outage drove the move.",
      counter: "Estimated earnings impact (<0.5%) is too small to justify 3.4× volume.",
      resolution: "The outage was the trigger; the magnitude came from the FPI block exit and futures short build-up.",
      refs: ["E3", "E1", "E6"], state: "RECONCILED",
    },
    {
      claim: "FPI selling indicates institutional distribution.",
      counter: "Delivery % fell, so most turnover did not change hands for delivery.",
      resolution: "One block seller; the remaining volume was non-delivery speculation.",
      refs: ["E2", "E1"], state: "PARTIAL",
    },
    {
      claim: "A regulatory notice was issued.",
      counter: "No filing, order or exchange circular exists in the corpus.",
      resolution: "Unverified. Monitor SEBI and NSE circulars for 48h.",
      refs: ["E7"], state: "UNRESOLVED",
    },
  ],

  hypotheses: [
    { label: "H1", text: "Company-specific outage trigger, amplified by positioning", p: 0.62 },
    { label: "H2", text: "Sector-wide thermal / coal-cost repricing",               p: 0.21 },
    { label: "H3", text: "Single FPI rebalancing unrelated to news",                p: 0.12 },
    { label: "H4", text: "Undisclosed regulatory event",                            p: 0.05 },
  ],

  assessment: {
    verdict: "COMPANY-SPECIFIC · POSITIONING-AMPLIFIED",
    confidence: 0.68,
    analyticConfidence: "MODERATE",
    summary:
      "The anomaly was likely triggered by the Unit-3 outage disclosure and amplified by a single FPI block exit and a futures short build-up. Sector-wide coal-cost pressure explains roughly a third of the price decline but not the volume. No evidence supports the regulatory-notice rumour.",
    implications: [
      "Short build-up raises squeeze risk on restoration news (expected in 9–12 days).",
      "No delivery-led selling, so no evidence of institutional distribution.",
      "Watch imported coal prices for spillover into TATAPOWER and JSWENERGY.",
    ],
    gaps: [
      "Identity and mandate of the block seller (Category-I FPI).",
      "Confirmed restoration date for Unit-3.",
      "Rumour verification against SEBI orders over the next 48h.",
    ],
  },
};
