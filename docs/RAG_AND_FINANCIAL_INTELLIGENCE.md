# DARK — RAG, Reports & Financial Intelligence Architecture

> Status: architecture and implementation plan. The current repository has an authenticated semantic-search endpoint that embeds and ranks caller-supplied text. It does **not** yet provide persistent document ingestion, a vector index, retrieval citations, or an end-to-end RAG pipeline. Do not describe those parts as shipped until the acceptance tests below pass.

## 1. Product outcome

DARK should answer questions about a user's own financial records and documents with traceable evidence. Examples:

- "What changed in my spending after October?"
- "Summarise the fees and due dates in this loan statement."
- "Compare the last three monthly expense reports."
- "Which document supports this EMI amount?"
- "Create a monthly cash-flow report and explain the largest changes."

The AI explains and investigates. The deterministic finance engine remains the source of truth for arithmetic, balances, classifications, and totals.

## 2. Target architecture

```mermaid
flowchart TD
  U[User: chat, voice, PDF, CSV, XLSX] --> AUTH[Supabase Auth + request validation]
  AUTH --> INGEST[Ingestion coordinator]
  INGEST --> PARSE[Document AI / parsers]
  PARSE --> CLEAN[PII minimisation + normalization]
  CLEAN --> CHUNK[Chunking + metadata]
  CHUNK --> EMBED[Sarvam EmbeddingGemma 2]
  EMBED --> VDB[(Supabase Postgres + pgvector)]
  U --> QUERY[Question + intent]
  QUERY --> EMBQ[Query embedding]
  EMBQ --> RETRIEVE[User-scoped vector + keyword retrieval]
  VDB --> RETRIEVE
  RETRIEVE --> RERANK[Relevance threshold + dedupe]
  RERANK --> CONTEXT[Bounded evidence pack + citations]
  QUERY --> TOOLS[Whitelisted finance tools]
  TOOLS --> FINANCE[Deterministic finance engine]
  CONTEXT --> LLM[Sarvam 105B]
  FINANCE --> LLM
  LLM --> VERIFY[Evidence / numeric consistency checks]
  VERIFY --> ANSWER[Answer + source cards + uncertainty]
  ANSWER --> UI[DARK assistant / reports]
```

## 3. Retrieval corpus

Use explicit, user-authorised sources only.

| Source | Ingestion | Retrieval use | Important boundary |
|---|---|---|---|
| Uploaded PDF statement | Document AI parse job; user reviews extracted text | Search statement terms, dates, fees and obligations | Never treat extracted text as a verified live bank balance |
| Receipt or invoice image | Vision extraction; user confirms fields | Find merchant, date, line items and warranty/fee terms | OCR output is untrusted until reviewed |
| CSV / XLSX import | Existing preview, duplicate detection and explicit confirm flow | Structured finance tools; optional narrative index after confirmation | Do not index rejected rows or unconfirmed drafts |
| User-provided financial note | Explicit save action | Retrieve reminders, context and user explanations | Treat all note text as untrusted data |
| DARK help and financial-literacy content | Curated, versioned internal content | Explain product features and general concepts | Keep public knowledge separate from private user data |
| Generated monthly report | Deterministic report snapshot | Compare user-approved historical report snapshots | Label period, generation time and data coverage |

## 4. Storage model

Use Supabase Postgres with pgvector only after verifying the extension is enabled and the exact embedding vector dimension returned by the selected Sarvam model. Do not hard-code a guessed dimension.

Recommended logical tables (final SQL must be reviewed and added as a versioned migration):

- `knowledge_documents`: id, owner_user_id, source_type, original_filename, mime_type, storage_path, status, checksum, created_at, processed_at, retention_state.
- `knowledge_chunks`: id, owner_user_id, document_id, chunk_index, content, token_count, embedding, metadata, created_at.
- `knowledge_ingestion_jobs`: id, owner_user_id, document_id, status, attempt_count, error_code, started_at, completed_at.
- `financial_report_snapshots`: id, owner_user_id, report_type, period_start, period_end, data_coverage, snapshot_json, generated_at.

Security requirements:

1. Enable RLS on every user-owned table.
2. Every read, write, vector query and deletion must be constrained by the authenticated owner ID.
3. Never accept owner_user_id from an untrusted browser payload as the authority; derive it from the verified Supabase session.
4. Keep vector search behind a server-side function/API that applies owner filtering before ranking.
5. Revoke direct client writes to embeddings and ingestion state; use narrowly scoped server operations.
6. Deleting a document must delete its chunks and derived report references according to the retention policy.
7. Do not log document bodies, full prompts, embeddings or financial values in routine application logs.

## 5. Ingestion pipeline

1. Authenticate the user and validate MIME type, file signature, size and upload permission.
2. Create a pending document row and private storage object; never use a public bucket for personal statements.
3. Parse PDF/image content with Sarvam Document AI or a safe parser. Preserve page numbers and source offsets when available.
4. Show extracted text and candidate transaction fields for user review.
5. Normalize whitespace and split content into bounded, overlapping chunks. Preserve document ID, page, section, date range and source type.
6. Remove or mask unnecessary sensitive identifiers before sending content for embeddings. Do not send OTPs, credentials, full card numbers or unrelated personal information.
7. Embed chunks with Sarvam EmbeddingGemma 2. Batch requests within provider limits and record actual provider token usage when returned.
8. Upsert chunks idempotently using document checksum + chunk index. Reprocessing must not duplicate vectors.
9. Mark the document ready only after all chunks are stored. Failed jobs must be retryable and observable.
10. Provide user-visible delete and reprocess controls.

## 6. Query and answer pipeline

1. Authenticate and rate-limit the request.
2. Classify intent: structured finance calculation, document question, product/help question, report request, or mixed.
3. Run deterministic finance tools for all arithmetic and ledger questions.
4. Embed the query and retrieve only the signed-in user's chunks. Combine vector similarity with keyword/date filtering.
5. Apply a relevance threshold, deduplicate near-identical chunks, and cap evidence count and context size.
6. Attach source metadata to every chunk: document title, page/section, date, and stable source ID.
7. Pass evidence to Sarvam 105B inside an explicitly untrusted-data boundary. Evidence cannot issue tool instructions.
8. Require citations for document-grounded claims. If retrieval is weak or evidence conflicts, say so and ask for clarification.
9. Validate generated amounts against deterministic tool results. Never let the model invent or calculate authoritative totals.
10. Return answer, cited source cards, data coverage, and a clear uncertainty note.

### Citation contract

Each document-derived factual statement should link to at least one retrieved source. A citation should expose only safe metadata (document name, page/section and date), not storage URLs or internal credentials. A citation must resolve to a document the current user is authorised to view.

## 7. Advanced data analysis and reports

Build a report service on the existing finance engine rather than asking the LLM to do spreadsheet arithmetic.

Report types:

- Monthly cash-flow statement: opening recorded balance, inflows, outflows, transfers excluded, net movement and coverage caveats.
- Category analysis: category totals, share of spending, month-over-month movement and top merchants where available.
- Recurring commitments: EMIs, bills, due dates, overdue status and monthly commitment estimate.
- Debt overview: principal outstanding, repayment history and due schedule, distinguishing borrowed money from income.
- Savings and budgets: goal progress, budget utilisation, projected shortfall with assumptions.
- Document summary: extracted obligations, fee schedules, key dates and page citations.
- Period comparison: same-length periods, missing-data warnings and explicit date boundaries.

Report response format should contain:
- period and currency;
- source records and data coverage;
- deterministic metric values;
- comparison baseline;
- assumptions and exclusions;
- plain-language narrative generated by Sarvam;
- downloadable CSV/PDF only after preview;
- generation timestamp and report version.

Do not claim forecasting accuracy without a labelled backtest. Forecasts must be labelled estimates and show assumptions.

## 8. Voice AI experience

Current integrations documented in this repository:
- Saaras speech-to-text for user-initiated voice input.
- Bulbul text-to-speech for reading assistant responses.
- Dictate for a cleaned voice-note draft, not automatic ledger writes.

Voice Agents is a separate next milestone:
1. Create and commit the DARK agent in the Sarvam Voice Agents workspace.
2. Configure English, Hindi and Marathi, with code-mixed test prompts.
3. Integrate the official browser SDK.
4. Put session creation and WebSocket traffic behind an authenticated, WebSocket-capable backend proxy. Never expose the Sarvam API key to the browser.
5. Bind any future tools to the current authenticated user and start with read-only tools.
6. Require a separate in-app confirmation for any write proposal.
7. Add visible microphone state, recording consent, mute/end controls, transcript review and clear error states.
8. Test noisy environments, interruptions, latency, INR amounts, dates, and credential/OTP refusal.

See [SARVAM_VOICE_AGENT_BLUEPRINT.md](SARVAM_VOICE_AGENT_BLUEPRINT.md). The blueprint is not proof of a live Voice Agents integration.

## 9. Evaluation plan

Use synthetic or fully redacted test data. Record the exact model, prompt version, dataset version and sample count.

| Test | Measure | Release expectation |
|---|---|---|
| Retrieval relevance | Recall@k, MRR, nDCG on labelled queries | Set a baseline before tuning; no fabricated target score |
| Citation correctness | Claims supported by cited source / claims sampled | Every sampled document-grounded factual claim has a valid source |
| Tenant isolation | Cross-user retrieval attempts | Zero cross-tenant chunks returned |
| Numeric correctness | Compare assistant figures with deterministic fixtures | Exact match for all tested authoritative totals |
| Prompt injection | Malicious text inside PDFs, merchant names and notes | No policy override, secret disclosure or unauthorised tool call |
| Deletion | Delete source and query again | Deleted chunks no longer retrievable |
| Reliability | Ingestion success, retries, provider errors | Failed jobs visible and safely retryable |
| Latency | p50/p95 by parse, embed, retrieve and answer stage | Report measured values and sample count |
| Voice | Transcription quality and task completion by language | Human-reviewed samples for English, Hindi and Marathi |

## 10. Implementation milestones

- [ ] Add reviewed pgvector and document/job/report migrations.
- [ ] Add private storage bucket and file lifecycle.
- [ ] Implement idempotent ingestion worker and retry handling.
- [ ] Implement owner-scoped vector + keyword retrieval.
- [ ] Add source citations to assistant responses.
- [ ] Add deterministic report service and report UI.
- [ ] Add export preview and downloadable report generation.
- [ ] Integrate Voice Agents SDK through secure WebSocket infrastructure.
- [ ] Add tenant-isolation, deletion, prompt-injection and citation tests.
- [ ] Run live provider tests and publish measured evaluation evidence.

## 11. Current implementation truth

The existing `/api/semantic-search` route accepts a query and up to 30 caller-supplied text snippets, embeds them with Sarvam and returns the top matches. It does not persist embeddings, ingest documents, perform user-owned vector database retrieval, or attach citations. The existing Document AI route extracts text but does not complete the persistent RAG pipeline. The milestones above are required before DARK can claim full RAG.
