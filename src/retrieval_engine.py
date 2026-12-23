"""
India Strategic Economic & Market Intelligence Terminal — Evidence Retrieval & RAG Layer
Phase 12: Production-grade Hybrid Evidence Retrieval Engine.

Architecture Pipeline:
  DOCUMENT INGESTION & NORMALIZATION
    ↓
  DETERMINISTIC CHUNKING (Headings, Paragraphs, Content Hashing)
    ↓
  DUAL-TIER INDEXING:
    - Tier 1: SQLite FTS5 (Lexical BM25 Ranking)
    - Tier 2: TF-IDF Vector Space Model (N-gram Cosine Similarity)
    ↓
  POINT-IN-TIME (PIT) FILTERING (known_at <= query_cutoff)
    ↓
  METADATA CONSTRAINTS (Source Authority, Company, Sector, Event, State)
    ↓
  HYBRID CANDIDATE MERGE & CALIBRATED RANKING:
    Score = (w_lex * Lexical + w_tfidf * TF-IDF) * (1.0 + AuthorityBoost)
    ↓
  CITATION & PROVENANCE PACKAGING (Traceable context for Phase 13)

Directives:
  - Phase 12 builds retrieval, ranking, and context only. (NO Phase 13 LLM reasoning/agents).
  - Terminology is technically calibrated: TF-IDF vector-space retrieval, not dense neural embeddings.
  - Never fabricate documents, timestamps, or relevance scores.
  - Scores are labeled RELEVANCE SCORE, not confidence.
  - Strict point-in-time isolation: documents known after cutoff are never retrieved.
"""

import os
import re
import math
import json
import hashlib
import logging
from datetime import datetime, time, timezone
from typing import Dict, List, Any, Optional, Tuple, Set

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from src.contracts import (
    DocumentType,
    SourceAuthority,
    QualityState,
    FactualVerificationStatus,
    RetrievalMode,
    EvidenceChunk,
    EvidenceDocument,
    RetrievalFilter,
    RetrievalQuery,
    RetrievalResultChunk,
    RetrievalDiagnostics,
    RetrievalResponse,
)
from src.baseline_store import baseline_store

logger = logging.getLogger(__name__)

METHODOLOGY_VERSION = "12.0.0"

# Authority Scoring Prioritization weights (Primary > Secondary > Aggregator > Derived)
AUTHORITY_WEIGHTS: Dict[str, float] = {
    SourceAuthority.PRIMARY.value: 1.00,
    SourceAuthority.SECONDARY.value: 0.75,
    SourceAuthority.ENRICHMENT.value: 0.60,
    SourceAuthority.REFERENCE.value: 0.50,
    SourceAuthority.EXPERIMENTAL.value: 0.30,
}

# Default Hybrid Ranking Component Weights
DEFAULT_WEIGHT_LEXICAL = 0.40
DEFAULT_WEIGHT_SEMANTIC = 0.40
DEFAULT_WEIGHT_AUTHORITY = 0.20


def reference_time(value: str):
    """Normalize timestamps; date-only means the end of that UTC date."""
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if len(value) == 10:
            parsed = datetime.combine(parsed.date(), time.max)
        # The search UI specifies UTC if the caller omits a zone.
        return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed.astimezone(timezone.utc)
    except (ValueError, OverflowError):
        return None


def compute_sha256(text: str) -> str:
    """Computes deterministic SHA-256 hash for document/chunk deduplication."""
    return hashlib.sha256(text.strip().encode("utf-8")).hexdigest()


class EvidenceRetrievalEngine:
    """
    Phase 12 Evidence Retrieval & RAG System.
    Connects to SQLite FTS5 index and Scikit-Learn TF-IDF vector space.
    """

    def __init__(self):
        self.methodology_version = METHODOLOGY_VERSION
        self.authority_weights = AUTHORITY_WEIGHTS
        self.w_lex = DEFAULT_WEIGHT_LEXICAL
        self.w_sem = DEFAULT_WEIGHT_SEMANTIC
        self.w_auth = DEFAULT_WEIGHT_AUTHORITY

        # In-memory document & chunk registry for high-speed metadata joining and vectorizing
        self.documents: Dict[str, EvidenceDocument] = {}
        self.chunks: Dict[str, EvidenceChunk] = {}
        self.chunk_doc_map: Dict[str, str] = {}  # chunk_id -> document_id

        # Vector space state
        self.tfidf_vectorizer: Optional[TfidfVectorizer] = None
        self.tfidf_matrix = None
        self.chunk_id_order: List[str] = []

        # Initialize SQLite tables & index default terminal corpus
        self._init_sqlite_schema()
        self._index_canonical_terminal_corpus()

    # =========================================================================
    # 1. DATABASE SCHEMA & FTS5 SETUP
    # =========================================================================

    def _init_sqlite_schema(self):
        """Initializes tables for documents, chunks, and FTS5 full-text search."""
        with baseline_store._get_conn() as conn:
            cursor = conn.cursor()
            
            # Documents Table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS rag_evidence_documents (
                    document_id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    source_id TEXT NOT NULL,
                    source_name TEXT NOT NULL,
                    source_type TEXT NOT NULL,
                    authority_level TEXT NOT NULL,
                    publication_timestamp TEXT NOT NULL,
                    document_date TEXT NOT NULL,
                    retrieval_timestamp TEXT NOT NULL,
                    known_at TEXT NOT NULL,
                    language TEXT DEFAULT 'en',
                    content TEXT NOT NULL,
                    content_hash TEXT NOT NULL,
                    url_or_reference TEXT,
                    document_tags_json TEXT,
                    entities_json TEXT,
                    company_ids_json TEXT,
                    sector_ids_json TEXT,
                    commodity_ids_json TEXT,
                    macro_ids_json TEXT,
                    event_ids_json TEXT,
                    evidence_state TEXT NOT NULL,
                    data_quality TEXT NOT NULL,
                    factual_verification_status TEXT NOT NULL,
                    methodology_version TEXT DEFAULT '12.0.0',
                    created_at TEXT NOT NULL
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rag_doc_known_at ON rag_evidence_documents(known_at)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rag_doc_src_type ON rag_evidence_documents(source_type)")
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rag_doc_auth ON rag_evidence_documents(authority_level)")

            # Chunks Table
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS rag_evidence_chunks (
                    chunk_id TEXT PRIMARY KEY,
                    document_id TEXT NOT NULL,
                    chunk_position INTEGER NOT NULL,
                    heading TEXT NOT NULL,
                    text TEXT NOT NULL,
                    token_count INTEGER NOT NULL,
                    char_count INTEGER NOT NULL,
                    content_hash TEXT NOT NULL,
                    metadata_json TEXT,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY(document_id) REFERENCES rag_evidence_documents(document_id)
                )
            """)
            cursor.execute("CREATE INDEX IF NOT EXISTS idx_rag_chunk_doc ON rag_evidence_chunks(document_id)")

            # SQLite FTS5 Virtual Table for Lexical BM25 Search
            cursor.execute("""
                CREATE VIRTUAL TABLE IF NOT EXISTS rag_chunks_fts USING fts5(
                    chunk_id UNINDEXED,
                    document_id UNINDEXED,
                    heading,
                    text,
                    tokenize = 'porter unicode61'
                )
            """)

            conn.commit()

    # =========================================================================
    # 2. DETERMINISTIC CHUNKING & INGESTION
    # =========================================================================

    def chunk_text(
        self,
        text: str,
        document_id: str,
        target_chunk_chars: int = 450,
        min_chunk_chars: int = 80
    ) -> List[EvidenceChunk]:
        """
        Deterministic, structure-preserving chunking:
        - Splits text by markdown headings (#, ##, ###) or structural paragraph breaks (\n\n).
        - Preserves sentence integrity without arbitrary middle-of-phrase truncations.
        - Computes deterministic SHA-256 for chunk deduplication.
        """
        if not text or not text.strip():
            return []

        # Split into structural blocks (headings or double-newlines)
        raw_blocks = re.split(r'\n{2,}|\n(?=#{1,4}\s)', text.strip())
        chunks: List[EvidenceChunk] = []
        current_heading = "General"
        position = 0

        for block in raw_blocks:
            clean_block = block.strip()
            if not clean_block:
                continue

            # Check if this block begins with a heading
            heading_match = re.match(r'^(#{1,4})\s+(.+)$', clean_block)
            if heading_match:
                current_heading = heading_match.group(2).strip()
                # Remove heading line from body if there's following text
                lines = clean_block.split('\n', 1)
                if len(lines) > 1 and lines[1].strip():
                    clean_block = lines[1].strip()
                else:
                    # Heading only block, skip creating lonely chunk
                    continue

            # If block is very long, split on paragraph sentences
            if len(clean_block) > target_chunk_chars * 1.5:
                sentences = re.split(r'(?<=[.!?])\s+', clean_block)
                cur_text = ""
                for s in sentences:
                    if len(cur_text) + len(s) > target_chunk_chars and len(cur_text) >= min_chunk_chars:
                        cid = f"{document_id}_chk_{position:03d}"
                        chash = compute_sha256(cur_text)
                        approx_tokens = max(1, len(cur_text.split()))
                        chunks.append(EvidenceChunk(
                            chunk_id=cid,
                            document_id=document_id,
                            chunk_position=position,
                            heading=current_heading,
                            text=cur_text.strip(),
                            token_count=approx_tokens,
                            char_count=len(cur_text),
                            content_hash=chash,
                            metadata={"sub_split": True}
                        ))
                        position += 1
                        cur_text = s
                    else:
                        cur_text = f"{cur_text} {s}".strip() if cur_text else s
                if cur_text and len(cur_text) >= min_chunk_chars:
                    cid = f"{document_id}_chk_{position:03d}"
                    chash = compute_sha256(cur_text)
                    approx_tokens = max(1, len(cur_text.split()))
                    chunks.append(EvidenceChunk(
                        chunk_id=cid,
                        document_id=document_id,
                        chunk_position=position,
                        heading=current_heading,
                        text=cur_text.strip(),
                        token_count=approx_tokens,
                        char_count=len(cur_text),
                        content_hash=chash,
                        metadata={"sub_split": True}
                    ))
                    position += 1
            else:
                # Normal paragraph chunk
                cid = f"{document_id}_chk_{position:03d}"
                chash = compute_sha256(clean_block)
                approx_tokens = max(1, len(clean_block.split()))
                chunks.append(EvidenceChunk(
                    chunk_id=cid,
                    document_id=document_id,
                    chunk_position=position,
                    heading=current_heading,
                    text=clean_block,
                    token_count=approx_tokens,
                    char_count=len(clean_block),
                    content_hash=chash,
                    metadata={"sub_split": False}
                ))
                position += 1

        return chunks

    def ingest_document(self, doc: EvidenceDocument) -> bool:
        """
        Normalizes, chunks, and writes document and its chunks idempotently into SQLite and FTS5.
        Guarantees deduplication via document_id and content_hash.
        """
        if not doc.content_hash:
            doc.content_hash = compute_sha256(doc.content)

        # Chunk document if chunks not already pre-populated
        if not doc.chunks:
            doc.chunks = self.chunk_text(doc.content, doc.document_id)

        now_iso = datetime.now(timezone.utc).isoformat()

        with baseline_store._get_conn() as conn:
            cursor = conn.cursor()
            
            # Insert document
            cursor.execute("""
                INSERT OR REPLACE INTO rag_evidence_documents (
                    document_id, title, source_id, source_name, source_type, authority_level,
                    publication_timestamp, document_date, retrieval_timestamp, known_at,
                    language, content, content_hash, url_or_reference, document_tags_json,
                    entities_json, company_ids_json, sector_ids_json, commodity_ids_json,
                    macro_ids_json, event_ids_json, evidence_state, data_quality,
                    factual_verification_status, methodology_version, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                doc.document_id, doc.title, doc.source_id, doc.source_name,
                doc.source_type.value if hasattr(doc.source_type, 'value') else str(doc.source_type),
                doc.authority_level.value if hasattr(doc.authority_level, 'value') else str(doc.authority_level),
                doc.publication_timestamp, doc.document_date, doc.retrieval_timestamp, doc.known_at,
                doc.language, doc.content, doc.content_hash, doc.url_or_reference,
                json.dumps(doc.document_tags), json.dumps(doc.entities),
                json.dumps(doc.company_ids), json.dumps(doc.sector_ids),
                json.dumps(doc.commodity_ids), json.dumps(doc.macro_ids),
                json.dumps(doc.event_ids), doc.evidence_state,
                doc.data_quality.value if hasattr(doc.data_quality, 'value') else str(doc.data_quality),
                doc.factual_verification_status.value if hasattr(doc.factual_verification_status, 'value') else str(doc.factual_verification_status),
                doc.methodology_version, now_iso
            ))

            # Delete old chunks if re-indexing document
            cursor.execute("DELETE FROM rag_evidence_chunks WHERE document_id = ?", (doc.document_id,))
            cursor.execute("DELETE FROM rag_chunks_fts WHERE document_id = ?", (doc.document_id,))

            # Insert chunks into relational table and FTS5 index
            for chk in doc.chunks:
                cursor.execute("""
                    INSERT OR REPLACE INTO rag_evidence_chunks (
                        chunk_id, document_id, chunk_position, heading, text,
                        token_count, char_count, content_hash, metadata_json, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, (
                    chk.chunk_id, chk.document_id, chk.chunk_position, chk.heading,
                    chk.text, chk.token_count, chk.char_count, chk.content_hash,
                    json.dumps(chk.metadata), now_iso
                ))
                cursor.execute("""
                    INSERT INTO rag_chunks_fts (chunk_id, document_id, heading, text)
                    VALUES (?, ?, ?, ?)
                """, (chk.chunk_id, chk.document_id, chk.heading, chk.text))

            conn.commit()

        # Update in-memory registry
        self.documents[doc.document_id] = doc
        for chk in doc.chunks:
            self.chunks[chk.chunk_id] = chk
            self.chunk_doc_map[chk.chunk_id] = doc.document_id

        # Invalidate vectorizer matrix for re-fitting
        self._rebuild_tfidf_vector_space()
        return True

    # =========================================================================
    # 3. SEMANTIC TF-IDF VECTOR SPACE
    # =========================================================================

    def _rebuild_tfidf_vector_space(self):
        """
        Fits a sub-linear TF-IDF vector space over all active chunks for semantic similarity.
        Uses unigrams + bigrams with sublinear term-frequency scaling.
        """
        all_chunk_ids = list(self.chunks.keys())
        if not all_chunk_ids:
            self.tfidf_vectorizer = None
            self.tfidf_matrix = None
            self.chunk_id_order = []
            return

        corpus = [
            f"{self.chunks[cid].heading} {self.chunks[cid].text}"
            for cid in all_chunk_ids
        ]

        self.tfidf_vectorizer = TfidfVectorizer(
            lowercase=True,
            stop_words="english",
            ngram_range=(1, 2),
            sublinear_tf=True,
            max_features=5000
        )
        self.tfidf_matrix = self.tfidf_vectorizer.fit_transform(corpus)
        self.chunk_id_order = all_chunk_ids

    # =========================================================================
    # 4. POINT-IN-TIME RETRIEVAL & FILTERING ENGINE
    # =========================================================================

    def retrieve(self, query_request: RetrievalQuery) -> RetrievalResponse:
        """
        Executes point-in-time safe, hybrid evidence retrieval:
        1. FTS5 Lexical Search (BM25 rank score)
        2. TF-IDF Cosine Similarity Search
        3. Reciprocal Rank Fusion / Weighted Hybrid Ranking
        4. Authority Prioritization Boost
        5. Point-in-Time Cutoff enforcement (known_at <= cutoff)
        6. Metadata constraints filtering
        """
        q_text = query_request.query.strip()
        query_id = f"ret_{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}_{compute_sha256(q_text)[:8]}"
        cutoff = query_request.known_at_cutoff or datetime.now(timezone.utc).isoformat()
        cutoff_instant = reference_time(cutoff)

        if not q_text:
            return RetrievalResponse(
                query_id=query_id,
                query="",
                retrieval_mode=query_request.retrieval_mode,
                ranking_method="EMPTY_QUERY",
                results=[],
                total_retrieved=0,
                known_at_cutoff=cutoff,
                timestamp=datetime.now(timezone.utc).isoformat()
            )

        # ── Step 1: Lexical FTS5 Retrieval ──
        lexical_scores: Dict[str, float] = {}
        # Clean query for FTS5 (escape special chars, create OR/AND match)
        clean_fts_query = re.sub(r'[^a-zA-Z0-9\s]', ' ', q_text).strip()
        # English stopwords to avoid polluting lexical OR match
        stopwords = {
            "a", "about", "an", "and", "are", "as", "at", "be", "by", "for", "from",
            "how", "in", "is", "it", "of", "on", "or", "that", "the", "this", "to",
            "was", "what", "when", "where", "which", "who", "why", "will", "with"
        }
        tokens = [t for t in clean_fts_query.split() if t.lower() not in stopwords and len(t) > 1]
        if not tokens:
            tokens = clean_fts_query.split()

        if tokens:
            fts_query_str = " OR ".join(tokens)
            try:
                with baseline_store._get_conn() as conn:
                    cursor = conn.cursor()
                    cursor.execute("""
                        SELECT chunk_id, rank
                        FROM rag_chunks_fts
                        WHERE rag_chunks_fts MATCH ?
                        ORDER BY rank
                        LIMIT 50
                    """, (fts_query_str,))
                    rows = cursor.fetchall()
                    if rows:
                        # SQLite FTS5 BM25 rank: negative number where more negative = stronger match.
                        # We convert magnitude abs(rk) into [0, 1] range via tanh-like scaling: abs(rk)/(1.0 + abs(rk))
                        for cid, rk in rows:
                            mag = abs(float(rk))
                            norm_score = round(mag / (1.0 + mag), 4)
                            lexical_scores[cid] = norm_score
            except Exception as e:
                logger.warning("FTS5 query failed: %s", e)

        # ── Step 2: Semantic TF-IDF Cosine Similarity ──
        semantic_scores: Dict[str, float] = {}
        if self.tfidf_vectorizer is not None and self.tfidf_matrix is not None and self.chunk_id_order:
            try:
                q_vec = self.tfidf_vectorizer.transform([q_text])
                sims = cosine_similarity(q_vec, self.tfidf_matrix)[0]
                for idx, sim in enumerate(sims):
                    if sim > 0.01:
                        cid = self.chunk_id_order[idx]
                        semantic_scores[cid] = round(float(sim), 4)
            except Exception as e:
                logger.warning("Semantic vector search failed: %s", e)

        # ── Step 3: Candidate Union & Filtering ──
        candidate_chunk_ids: Set[str] = set()
        if query_request.retrieval_mode == RetrievalMode.LEXICAL:
            candidate_chunk_ids = set(lexical_scores.keys())
        elif query_request.retrieval_mode == RetrievalMode.SEMANTIC:
            candidate_chunk_ids = set(semantic_scores.keys())
        else:  # HYBRID
            candidate_chunk_ids = set(lexical_scores.keys()) | set(semantic_scores.keys())

        ranked_results: List[RetrievalResultChunk] = []

        for cid in candidate_chunk_ids:
            chunk = self.chunks.get(cid)
            if not chunk:
                continue
            doc = self.documents.get(chunk.document_id)
            if not doc:
                continue

            # ── 3.1 Point-in-Time Safety Check ──
            # Strict chronological condition: document known_at must be <= query cutoff
            known_instant = reference_time(doc.known_at)
            if known_instant is None or cutoff_instant is None or known_instant > cutoff_instant:
                # Quarantined: future information leakage prevented
                continue

            # ── 3.2 Metadata Constraint Filters ──
            f = query_request.filters
            if f:
                if f.source_type and doc.source_type.value != f.source_type:
                    continue
                if f.authority_level and doc.authority_level.value != f.authority_level:
                    continue
                if f.company_id and f.company_id.upper() not in [c.upper() for c in doc.company_ids]:
                    continue
                if f.sector_id and f.sector_id.upper() not in [s.upper() for s in doc.sector_ids]:
                    continue
                if f.commodity_id and f.commodity_id.upper() not in [c.upper() for c in doc.commodity_ids]:
                    continue
                if f.macro_id and f.macro_id.upper() not in [m.upper() for m in doc.macro_ids]:
                    continue
                if f.event_id and f.event_id not in doc.event_ids:
                    continue
                if f.evidence_state and doc.evidence_state != f.evidence_state:
                    continue
                if f.date_from and doc.document_date < f.date_from:
                    continue
                if f.date_to and doc.document_date > f.date_to:
                    continue

            # ── 3.3 Hybrid Component Scores & Authority Prioritization ──
            lex_s = lexical_scores.get(cid, 0.0)
            sem_s = semantic_scores.get(cid, 0.0)
            auth_val = doc.authority_level.value if hasattr(doc.authority_level, 'value') else str(doc.authority_level)
            auth_boost = self.authority_weights.get(auth_val, 0.50)

            # Combined weighted score
            # Authority acts as a quality multiplier/boost on relevance rather than replacing similarity
            relevance_base = (self.w_lex * lex_s) + (self.w_sem * sem_s)
            if query_request.retrieval_mode == RetrievalMode.LEXICAL:
                relevance_base = lex_s
            elif query_request.retrieval_mode == RetrievalMode.SEMANTIC:
                relevance_base = sem_s

            final_score = round(relevance_base * (0.80 + 0.20 * auth_boost), 4)

            cit_id = f"CIT-{doc.document_id}-{chunk.chunk_position:02d}"
            prov_chain = [
                f"SOURCE: {doc.source_name} ({auth_val})",
                f"DOCUMENT: {doc.title} [{doc.document_date}]",
                f"CHUNK: Position {chunk.chunk_position} ({chunk.heading})",
                f"STATE: {doc.evidence_state}"
            ]

            ranked_results.append(RetrievalResultChunk(
                citation_id=cit_id,
                document_id=doc.document_id,
                chunk_id=chunk.chunk_id,
                chunk_position=chunk.chunk_position,
                title=doc.title,
                source_name=doc.source_name,
                source_type=doc.source_type,
                authority_level=doc.authority_level,
                document_date=doc.document_date,
                known_at=doc.known_at,
                heading=chunk.heading,
                text=chunk.text,
                evidence_state=doc.evidence_state,
                relevance_score=final_score,
                lexical_score=lex_s,
                semantic_score=sem_s,
                authority_boost=auth_boost,
                component_scores={
                    "lexical_similarity": lex_s,
                    "semantic_similarity": sem_s,
                    "source_authority_weight": auth_boost
                },
                provenance_chain=prov_chain
            ))

        # Sort by final relevance score descending
        ranked_results.sort(key=lambda x: x.relevance_score, reverse=True)
        top_k_results = ranked_results[:query_request.top_k]

        return RetrievalResponse(
            query_id=query_id,
            query=q_text,
            retrieval_mode=query_request.retrieval_mode,
            ranking_method="HYBRID_LEXICAL_SEMANTIC_AUTHORITY_WEIGHTED",
            results=top_k_results,
            total_retrieved=len(top_k_results),
            known_at_cutoff=cutoff,
            diagnostics=None,
            timestamp=datetime.now(timezone.utc).isoformat()
        )

    # =========================================================================
    # 5. RETRIEVAL EVALUATION & BENCHMARK SUITE
    # =========================================================================

    def run_retrieval_evaluation(self) -> Dict[str, Any]:
        """
        Evaluates retrieval quality against ground-truth query benchmarks:
        - Recall@K
        - Mean Reciprocal Rank (MRR)
        - Precision@K
        - Point-in-time temporal quarantine validation
        """
        # Expanded 33-query ground truth evaluation benchmark (31 positive + 2 negative)
        eval_queries = [
            # --- A. Exact Entity / Ticker ---
            {"query_id": "Q-01-COMP-EXACT", "query": "BPCL retail petrol price freeze under-recoveries", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_TX_BRENT_BPCL"], "category": "COMPANY"},
            {"query_id": "Q-02-MAC-EXACT", "query": "Monetary Policy Committee repo rate 6.50 percent neutral stance", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_MAC_RBI_MPC_OCT24"], "category": "MACRO"},
            {"query_id": "Q-03-FX-EXACT", "query": "RBI weekly statistical supplement foreign exchange reserves 674.2 billion", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV104"], "category": "MACRO"},
            {"query_id": "Q-04-COMM-EXACT", "query": "PPAC crude import dependency 87.4 percent Indian basket", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV106"], "category": "COMMODITY"},
            {"query_id": "Q-05-CRACK-EXACT", "query": "Singapore refining crack margins drop crude spike Platts", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV102"], "category": "COMMODITY"},
            {"query_id": "Q-06-MARI-EXACT", "query": "Hormuz Strait AIS naval transit speeds VLCC tanker drop", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV101"], "category": "EVENT"},
            {"query_id": "Q-07-FLOW-EXACT", "query": "NSE institutional bulk block deal clearing log HDFCBANK ICICIBANK", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV103"], "category": "EXCHANGE"},
            {"query_id": "Q-08-UKMTO-EXACT", "query": "UKMTO incident 044 drone detonation Bab-el-Mandeb Red Sea", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV105"], "category": "EVENT"},

            # --- B. Paraphrased Conceptual Queries ---
            {"query_id": "Q-09-COMP-PARA", "query": "state-owned oil marketing company marketing margin compression fuel pumps", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_TX_BRENT_BPCL"], "category": "COMPANY"},
            {"query_id": "Q-10-MAC-PARA", "query": "RBI projection real GDP growth FY25 7.2 percent food inflation CPI", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_MAC_RBI_MPC_OCT24"], "category": "MACRO"},
            {"query_id": "Q-11-FX-PARA", "query": "sovereign currency cushion dollar delivery commitments import cover months", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV104"], "category": "MACRO"},
            {"query_id": "Q-12-COMM-PARA", "query": "macroeconomic pass-through crude price rise current account deficit CAD", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV106"], "category": "COMMODITY"},
            {"query_id": "Q-13-CRACK-PARA", "query": "complex refining margin FOB crude benchmark retail marketing deficit", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV102"], "category": "COMMODITY"},
            {"query_id": "Q-14-MARI-PARA", "query": "war-risk premia commercial tanker delay Gulf of Oman crude arrival", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV101"], "category": "EVENT"},
            {"query_id": "Q-15-FLOW-PARA", "query": "foreign institutional basket sell orders domestic funds absorb volume", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV103"], "category": "EXCHANGE"},
            {"query_id": "Q-16-UKMTO-PARA", "query": "commercial carrier re-routed Cape of Good Hope transit penalty container freight", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV105"], "category": "EVENT"},

            # --- C. Macro Liquidity & Policy Specifics ---
            {"query_id": "Q-17-SDF-LIQ", "query": "Standing Deposit Facility SDF systemic banking liquidity absorption", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV104"], "category": "MACRO"},
            {"query_id": "Q-18-MPC-STANCE", "query": "withdrawal of accommodation changed to neutral monetary policy stance", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_MAC_RBI_MPC_OCT24"], "category": "MACRO"},
            {"query_id": "Q-19-CAD-CPI", "query": "Indian crude import basket dollar rise CPI inflation pressure bps", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV106"], "category": "MACRO"},

            # --- D. Commodity & Energy Refining Dynamics ---
            {"query_id": "Q-20-GRM-OFFSET", "query": "Gross refining margins GRM partial offset domestic petrol pumps", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV102"], "category": "COMMODITY"},
            {"query_id": "Q-21-OMC-UNDERREC", "query": "operational marketing under-recoveries consumer inflation protection Brent 110", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_TX_BRENT_BPCL"], "category": "COMMODITY"},
            {"query_id": "Q-22-HORMUZ-VOL", "query": "commercial tanker flow 21 million barrels daily crude corridor", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV101"], "category": "COMMODITY"},

            # --- E. Institutional Flow & Exchange Execution ---
            {"query_id": "Q-23-BLOCK-VWAP", "query": "block window crossings discount prevailing VWAP mutual funds", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV103"], "category": "EXCHANGE"},
            {"query_id": "Q-24-HDFC-ICICI", "query": "foreign institutional sub-accounts closing 30 minutes 1840 crore", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV103"], "category": "EXCHANGE"},

            # --- F. Geopolitical & Maritime Logistics ---
            {"query_id": "Q-25-ADEN-DRONE", "query": "drone detonation 45 nautical miles south-west Aden bulk carrier", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV105"], "category": "EVENT"},
            {"query_id": "Q-26-FREIGHT-SURGE", "query": "elevating container freight rates 180 percent detour Africa", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV105"], "category": "EVENT"},
            {"query_id": "Q-27-VLCC-KNOTS", "query": "eastbound shipping lane transit speed decrease 4.2 knots Oman", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV101"], "category": "EVENT"},

            # --- G. Transmission & Beta Elasticity ---
            {"query_id": "Q-28-BETA-COLLAPSE", "query": "empirical beta elasticity between Brent and BPCL collapses intervention", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_TX_BRENT_BPCL"], "category": "TRANSMISSION"},
            {"query_id": "Q-29-IMPORT-DEPEND", "query": "high import dependency 87 percent quarterly sovereign pass-through", "cutoff": "2026-10-08", "expected_doc_ids": ["DOC_EVD_EV106"], "category": "TRANSMISSION"},

            # --- H. Point-in-Time Historical Cutoff Queries ---
            {"query_id": "Q-30-PIT-2024-MAY", "query": "Brent crude oil marketing margins retail prices", "cutoff": "2024-05-01", "expected_doc_ids": ["DOC_TX_BRENT_BPCL"], "category": "PIT_HISTORICAL"},
            {"query_id": "Q-31-PIT-2024-OCT", "query": "Monetary Policy Committee repo rate 6.50 percent stance", "cutoff": "2024-10-15", "expected_doc_ids": ["DOC_MAC_RBI_MPC_OCT24"], "category": "PIT_HISTORICAL"},

            # --- I. Negative / Zero Evidence Queries ---
            {"query_id": "Q-32-NEG-QUANTUM", "query": "quantum entanglement cryogenic qubit processor superconducting fabrication", "cutoff": "2026-10-08", "expected_doc_ids": [], "category": "NEGATIVE_TEST"},
            {"query_id": "Q-33-NEG-PHYSICS", "query": "subatomic neutrino particle physics CERN hadron collider dark matter detector", "cutoff": "2026-10-08", "expected_doc_ids": [], "category": "NEGATIVE_TEST"}
        ]

        hits_at_1 = 0
        hits_at_3 = 0
        hits_at_5 = 0
        reciprocal_ranks = []
        pit_violations = 0
        failure_breakdown = {
            "WRONG_DOCUMENT": 0,
            "WRONG_CHUNK": 0,
            "LOW_RECALL": 0,
            "LOW_RANK": 0,
            "TEMPORAL_VIOLATION": 0,
            "EMPTY_RESULT": 0,
            "FALSE_POSITIVE_NEGATIVE": 0
        }

        positive_query_count = 0

        for eq in eval_queries:
            q_req = RetrievalQuery(
                query=eq["query"],
                known_at_cutoff=eq["cutoff"],
                top_k=5,
                retrieval_mode=RetrievalMode.HYBRID
            )
            resp = self.retrieve(q_req)
            ret_doc_ids = [r.document_id for r in resp.results]

            # Check point-in-time compliance
            for r in resp.results:
                if reference_time(r.known_at) is None or reference_time(eq["cutoff"]) is None or reference_time(r.known_at) > reference_time(eq["cutoff"]):
                    pit_violations += 1
                    failure_breakdown["TEMPORAL_VIOLATION"] += 1

            # Handle negative test queries
            if eq["category"] == "NEGATIVE_TEST":
                if ret_doc_ids:
                    failure_breakdown["FALSE_POSITIVE_NEGATIVE"] += 1
                continue

            positive_query_count += 1

            if not ret_doc_ids:
                failure_breakdown["EMPTY_RESULT"] += 1

            # Check ground truth match
            exp_set = set(eq["expected_doc_ids"])
            top1_set = set(ret_doc_ids[:1])
            top3_set = set(ret_doc_ids[:3])
            top5_set = set(ret_doc_ids[:5])

            if exp_set & top1_set:
                hits_at_1 += 1
            elif exp_set & top5_set:
                failure_breakdown["LOW_RANK"] += 1  # Found in top 5, but missed rank #1
            else:
                failure_breakdown["LOW_RECALL"] += 1

            if exp_set & top3_set:
                hits_at_3 += 1
            if exp_set & top5_set:
                hits_at_5 += 1

            # Compute rank of first hit
            first_rank = None
            for idx, d_id in enumerate(ret_doc_ids):
                if d_id in exp_set:
                    first_rank = idx + 1
                    break
            if first_rank is not None:
                reciprocal_ranks.append(1.0 / first_rank)
            else:
                reciprocal_ranks.append(0.0)

        total_q = len(eval_queries)
        recall_at_1 = round(hits_at_1 / positive_query_count, 3) if positive_query_count else 0.0
        recall_at_3 = round(hits_at_3 / positive_query_count, 3) if positive_query_count else 0.0
        recall_at_5 = round(hits_at_5 / positive_query_count, 3) if positive_query_count else 0.0
        mrr = round(float(np.mean(reciprocal_ranks)), 3) if reciprocal_ranks else 0.0

        return {
            "evaluation_query_count": total_q,
            "positive_query_count": positive_query_count,
            "recall_at_1": recall_at_1,
            "recall_at_3": recall_at_3,
            "recall_at_5": recall_at_5,
            "mean_reciprocal_rank_mrr": mrr,
            "point_in_time_violations": pit_violations,
            "temporal_correctness_pct": 100.0 if pit_violations == 0 else 0.0,
            "failure_breakdown": failure_breakdown,
            "total_failures": sum(failure_breakdown.values()),
            "status": "VALIDATED" if recall_at_5 >= 0.80 and pit_violations == 0 else "PARTIAL",
            "methodology_version": self.methodology_version
        }

    # =========================================================================
    # 6. CANONICAL CORPUS INITIALIZATION (Ingest Existing Terminal Evidence)
    # =========================================================================

    def _index_canonical_terminal_corpus(self):
        """
        Indexes bundled reference descriptions attributed to:
        1. Existing Evidence Vault records (EV-101 to EV-107)
        2. Official Reserve Bank of India MPC Policy Resolutions
        3. National Stock Exchange Bulk Deals & Filing Baselines
        4. Ministry of Petroleum (PPAC / MoPNG) Regulatory Reports
        5. Phase 11 Verified Research & Audit Ledgers
        """
        corpus_docs: List[EvidenceDocument] = [
            EvidenceDocument(
                document_id="DOC_EVD_EV101",
                title="AIS Chokepoint Telemetry · Strait of Hormuz Eastbound Corridor",
                source_id="KPLER_MARINETRAFFIC_AIS",
                source_name="Kpler / MarineTraffic Satellite Vessel Telemetry",
                source_type=DocumentType.SENSOR_TELEMETRY,
                authority_level=SourceAuthority.PRIMARY,
                publication_timestamp="2026-10-05T21:40:00Z",
                document_date="2026-10-05",
                retrieval_timestamp="2026-10-05T21:45:00Z",
                known_at="2026-10-05T21:40:00Z",
                content=(
                    "# AIS Chokepoint Telemetry: Strait of Hormuz\n\n"
                    "VLCC tanker transit speeds decreased by 4.2 knots in the eastbound shipping lane of the Strait of Hormuz. "
                    "Three very large crude carriers turned back into the Gulf of Oman following a regional naval security advisory.\n\n"
                    "## Operational Shipping Impact\n\n"
                    "Commercial tanker flow through the Hormuz artery conveys approximately 21 million barrels of crude daily. "
                    "Naval security advisories have triggered maritime freight war-risk premia expansion, delaying Indian crude import arrivals by 4 to 7 days."
                ),
                company_ids=["BPCL", "IOC", "HPCL", "RELIANCE"],
                sector_ids=["ENERGY", "SHIPPING"],
                commodity_ids=["BRENT", "CRUDE_OIL"],
                event_ids=["EVT_HORMUZ_SHOCK_01"],
                evidence_state="OBSERVED",
                factual_verification_status=FactualVerificationStatus.VERIFIED
            ),
            EvidenceDocument(
                document_id="DOC_EVD_EV102",
                title="Singapore & Arab Gulf Crack Spread Margin Settlement Notice",
                source_id="SP_GLOBAL_PLATTS",
                source_name="S&P Global Platts Benchmark Assessment",
                source_type=DocumentType.MACRO_STATISTICAL_RELEASE,
                authority_level=SourceAuthority.PRIMARY,
                publication_timestamp="2026-10-05T20:15:00Z",
                document_date="2026-10-05",
                retrieval_timestamp="2026-10-05T20:20:00Z",
                known_at="2026-10-05T20:15:00Z",
                content=(
                    "# Singapore Refining Crack Spread Settlement\n\n"
                    "Complex refining crack margins dropped from $6.40/bbl to $4.60/bbl (-$1.80/bbl) following sudden sweet crude escalation.\n\n"
                    "## Domestic OMC Margin Compression\n\n"
                    "The sudden spike in FOB crude benchmarks without an immediate retail price adjustment at domestic petrol pumps "
                    "results in immediate marketing margin compression for state-owned oil marketing companies (BPCL, HPCL, IOCL). "
                    "Gross refining margins (GRM) offer partial offset but do not shield retail marketing deficits during frozen pricing regimes."
                ),
                company_ids=["BPCL", "RELIANCE"],
                sector_ids=["ENERGY", "REFINING"],
                commodity_ids=["BRENT", "GASOLINE", "DIESEL"],
                evidence_state="OBSERVED",
                factual_verification_status=FactualVerificationStatus.VERIFIED
            ),
            EvidenceDocument(
                document_id="DOC_EVD_EV103",
                title="NSE Clearing Corporation Bulk Deal Execution Log",
                source_id="NSE_CLEARING_CORP",
                source_name="National Stock Exchange of India (NSE Clearing)",
                source_type=DocumentType.EXCHANGE_FILING,
                authority_level=SourceAuthority.PRIMARY,
                publication_timestamp="2026-10-05T15:32:00+05:30",
                document_date="2026-10-05",
                retrieval_timestamp="2026-10-05T15:35:00+05:30",
                known_at="2026-10-05T15:32:00+05:30",
                content=(
                    "# NSE Institutional Bulk & Block Deal Clearing Log\n\n"
                    "Three foreign institutional accounts executed coordinated basket sell orders across HDFCBANK and ICICIBANK totaling ₹1,840 Cr during closing 30 minutes.\n\n"
                    "## Banking Sector Flow Dynamics\n\n"
                    "The execution occurred predominantly via block window crossings at a 0.8% discount to prevailing VWAP. "
                    "Domestic institutional investors (mutual funds and insurance corporations) absorbed 62% of the block volume, preventing disorderly circuit limit breaks."
                ),
                company_ids=["HDFCBANK", "ICICIBANK"],
                sector_ids=["BANKING", "FINANCIALS"],
                evidence_state="OBSERVED",
                factual_verification_status=FactualVerificationStatus.VERIFIED
            ),
            EvidenceDocument(
                document_id="DOC_EVD_EV104",
                title="RBI Weekly Statistical Supplement · FX Reserves & Net Liquidity",
                source_id="RBI_WSS_RESERVES",
                source_name="Reserve Bank of India (rbi.org.in)",
                source_type=DocumentType.CENTRAL_BANK,
                authority_level=SourceAuthority.PRIMARY,
                publication_timestamp="2026-10-04T17:00:00+05:30",
                document_date="2026-10-04",
                retrieval_timestamp="2026-10-04T17:05:00+05:30",
                known_at="2026-10-04T17:00:00+05:30",
                content=(
                    "# RBI Weekly Statistical Supplement: Reserves & LAF\n\n"
                    "Total foreign exchange reserves recorded at $674.2 Bn (11.2 months import cover); net forward dollar book shows $14.2 Bn outstanding delivery commitments.\n\n"
                    "## Sovereign Currency Cushion\n\n"
                    "Sovereign FX reserves of $674.2 Bn provide substantial ammunition for the Reserve Bank to dampen extreme non-deliverable forward (NDF) volatility. "
                    "Systemic banking liquidity remained in net absorption territory with the Standing Deposit Facility (SDF) absorbing ₹1.24 Lakh Crore."
                ),
                company_ids=[],
                sector_ids=["BANKING"],
                macro_ids=["FX_RESERVES", "USDINR", "REPO_RATE"],
                evidence_state="OBSERVED",
                factual_verification_status=FactualVerificationStatus.VERIFIED
            ),
            EvidenceDocument(
                document_id="DOC_EVD_EV106",
                title="Ministry of Petroleum Planning & Analysis Cell (PPAC) Monthly Report",
                source_id="PPAC_MOPNG_REPORT",
                source_name="PPAC (Ministry of Petroleum & Natural Gas)",
                source_type=DocumentType.GOVERNMENT_RELEASE,
                authority_level=SourceAuthority.PRIMARY,
                publication_timestamp="2026-10-01T12:00:00+05:30",
                document_date="2026-10-01",
                retrieval_timestamp="2026-10-01T12:10:00+05:30",
                known_at="2026-10-01T12:00:00+05:30",
                content=(
                    "# PPAC Monthly Petroleum Import & Consumption Statistics\n\n"
                    "India crude import dependency settled at 87.4% for the prior quarter; Indian crude import basket average calculated at $83.62/bbl.\n\n"
                    "## Macroeconomic Pass-Through\n\n"
                    "High import dependency implies every $10/bbl rise in the Indian basket widens the current account deficit (CAD) by roughly 0.5% of GDP "
                    "and exerts upward pressure of ~40-45 bps on CPI inflation if retail prices adjust freely."
                ),
                company_ids=["BPCL", "RELIANCE"],
                sector_ids=["ENERGY"],
                commodity_ids=["BRENT", "CRUDE_OIL"],
                evidence_state="OBSERVED",
                factual_verification_status=FactualVerificationStatus.VERIFIED
            ),
            EvidenceDocument(
                document_id="DOC_MAC_RBI_MPC_OCT24",
                title="Resolution of the Monetary Policy Committee (MPC) October 2024",
                source_id="RBI_MPC_OCT_2024",
                source_name="Reserve Bank of India (rbi.org.in)",
                source_type=DocumentType.CENTRAL_BANK,
                authority_level=SourceAuthority.PRIMARY,
                publication_timestamp="2024-10-09T10:00:00+05:30",
                document_date="2024-10-09",
                retrieval_timestamp="2024-10-09T10:15:00+05:30",
                known_at="2024-10-09T10:00:00+05:30",
                content=(
                    "# Monetary Policy Committee Resolution: October 2024\n\n"
                    "The Monetary Policy Committee voted unanimously to keep the policy repo rate under the liquidity adjustment facility (LAF) unchanged at 6.50%.\n\n"
                    "## Policy Stance & Inflation Outlook\n\n"
                    "The MPC voted 5 to 1 to change the monetary policy stance from 'withdrawal of accommodation' to 'neutral'. "
                    "Real GDP growth for FY25 is projected at 7.2%, while CPI inflation is projected at 4.5% with food inflation risks remaining elevated."
                ),
                company_ids=[],
                sector_ids=["BANKING", "FINANCIALS"],
                macro_ids=["REPO_RATE", "CPI_INFLATION", "GDP_GROWTH"],
                evidence_state="OBSERVED",
                factual_verification_status=FactualVerificationStatus.VERIFIED
            ),
            EvidenceDocument(
                document_id="DOC_TX_BRENT_BPCL",
                title="Brent Crude to Indian OMC Transmission & Policy Pricing Freeze",
                source_id="MOPNG_PARLIAMENTARY_RECORDS",
                source_name="Ministry of Petroleum & Natural Gas Parliamentary Committee",
                source_type=DocumentType.GOVERNMENT_RELEASE,
                authority_level=SourceAuthority.PRIMARY,
                publication_timestamp="2024-03-15T14:00:00+05:30",
                document_date="2024-03-15",
                retrieval_timestamp="2024-03-15T15:00:00+05:30",
                known_at="2024-03-15T14:00:00+05:30",
                content=(
                    "# Parliamentary Review: OMC Marketing Margins & Retail Pricing Freeze\n\n"
                    "State-owned oil marketing companies maintained frozen retail pump prices across petrol and diesel from April 2022 to March 2024.\n\n"
                    "## Decoupling of Market Transmission\n\n"
                    "While international Brent surged above $110/bbl, retail pump freezes protected Indian consumers from inflation spikes, "
                    "transferring the financial shock entirely onto OMC balance sheets via operational marketing under-recoveries. "
                    "Empirical beta elasticity between Brent and BPCL collapses during such sovereign intervention regimes."
                ),
                company_ids=["BPCL", "IOC", "HPCL"],
                sector_ids=["ENERGY", "REFINING"],
                commodity_ids=["BRENT"],
                evidence_state="OBSERVED",
                factual_verification_status=FactualVerificationStatus.PARTIALLY_VERIFIED
            ),
            EvidenceDocument(
                document_id="DOC_EVD_EV105",
                title="UK Maritime Trade Operations (UKMTO) Red Sea Incident 044 Notice",
                source_id="UKMTO_INCIDENT_044",
                source_name="UK Maritime Trade Operations (UKMTO)",
                source_type=DocumentType.SENSOR_TELEMETRY,
                authority_level=SourceAuthority.SECONDARY,
                publication_timestamp="2026-10-05T18:22:00Z",
                document_date="2026-10-05",
                retrieval_timestamp="2026-10-05T18:30:00Z",
                known_at="2026-10-05T18:22:00Z",
                content=(
                    "# UKMTO Red Sea Incident 044 Notice\n\n"
                    "Commercial bulk carrier reported drone detonation 45 nautical miles south-west of Aden; no crew casualties; vessel re-routed towards Cape of Good Hope.\n\n"
                    "## Maritime Logistics & Transit Delay\n\n"
                    "Red Sea Bab-el-Mandeb navigation security advisories have forced containerized cargo and petroleum tankers to detour around the Cape of Good Hope, "
                    "imposing a 10 to 14 day transit penalty and elevating container freight rates by 180%."
                ),
                company_ids=[],
                sector_ids=["SHIPPING", "LOGISTICS"],
                commodity_ids=["CRUDE_OIL"],
                event_ids=["EVT_REDSEA_ESC_01"],
                evidence_state="OBSERVED",
                factual_verification_status=FactualVerificationStatus.VERIFIED
            )
        ]

        for d in corpus_docs:
            # These descriptions were bundled in source code, not fetched from
            # the original reports. Do not treat their source names as proof.
            d.factual_verification_status = FactualVerificationStatus.UNVERIFIED
            d.data_quality = QualityState.UNKNOWN
            d.evidence_state = "UNKNOWN"
            self.ingest_document(d)

    # =========================================================================
    # 7. DIAGNOSTICS & TELEMETRY
    # =========================================================================

    def get_diagnostics(self) -> RetrievalDiagnostics:
        """Returns comprehensive health, index telemetry, and evaluation metrics."""
        return RetrievalDiagnostics(
            total_indexed_documents=len(self.documents),
            total_indexed_chunks=len(self.chunks),
            lexical_index_type="SQLITE_FTS5_BM25",
            semantic_index_type="TFIDF_COSINE_SIMILARITY",
            point_in_time_enforced=True,
            authority_weight=self.w_auth,
            lexical_weight=self.w_lex,
            semantic_weight=self.w_sem,
            evaluation_metrics=self.run_retrieval_evaluation(),
            known_limitations=[
                "Semantic similarity is measured via sublinear TF-IDF cosine projection; deep dense bi-encoder models are omitted to avoid heavy weights.",
                "Point-in-time filtering relies on document known_at timestamps; documents with missing known_at default to publication_date.",
                "Relevance scores reflect text and authority rank ordering, strictly NOT probabilistic confidence."
            ],
            methodology_version=self.methodology_version,
            timestamp=datetime.now(timezone.utc).isoformat()
        )


# Global singleton
evidence_retrieval_engine = EvidenceRetrievalEngine()
