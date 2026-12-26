# DARK — Hackathon Evidence & Demo Scorecard

This is an internal preparation rubric, not an official Sarvam judging rubric. Use it to make the demo measurable and easy to evaluate. Never present targets as measured results.

## One-sentence product story

DARK is a multilingual personal-finance intelligence companion that turns user-owned transaction records and financial documents into explainable cash-flow insights, while keeping deterministic calculations and user approval in control.

## Demo narrative (5–6 minutes)

| Time | Demonstration | Evidence to show |
|---|---|---|
| 0:00–0:40 | State the problem: fragmented transaction records, language barriers and low trust in black-box financial AI. | One clear user persona and one concrete pain point. |
| 0:40–1:30 | Import a synthetic CSV and show preview, duplicate detection and explicit confirmation. | Rows read, duplicates detected, rows selected and rows actually committed. |
| 1:30–2:30 | Ask the assistant about income, spending, borrowing and transfers. | Cite the recorded data and show that borrowing/transfers are not misreported as earned income or consumption. |
| 2:30–3:20 | Ask for a Hindi/Marathi translation or voice-note draft. | Original, generated output and user review step; do not claim an unconfirmed transaction was saved. |
| 3:20–4:10 | Run Prism on an ambiguous synthetic note. | Typed decision, confidence/probabilities where returned, and the missing information that needs human confirmation. |
| 4:10–5:00 | Show document extraction or Content Studio dubbing if the live Sarvam account is configured. | Provider response, latency, usage and failure handling. If unavailable, show the integration map and label it as untested. |
| 5:00–6:00 | Explain security and architecture. | Server-side API key, RLS-scoped customer data, approval gates, usage quota, audit log and no automatic payments. |

## Internal evidence rubric

Score each dimension from 0 to 5 only after collecting evidence. Multiply by its weight to calculate a weighted score out of 100.

| Dimension | Weight | What earns a 5 |
|---|---:|---|
| Problem clarity and user value | 15 | A specific Indian household/small-business finance workflow, pain point and measurable benefit are demonstrated. |
| AI product innovation | 20 | Multiple Sarvam capabilities are used in a coherent workflow, not as disconnected demos; model outputs are evaluated and tied to user outcomes. |
| Technical execution | 20 | End-to-end flow works, deterministic finance math is separated from LLM reasoning, errors/timeouts are handled, and CI is green. |
| Responsible AI and privacy | 20 | Explicit consent, user-scoped data, no secret exposure, prompt-injection resistance, human approval and auditability are demonstrated. |
| UX and accessibility | 10 | A first-time user can complete the main flow on mobile and desktop with clear language, keyboard access and understandable errors. |
| Evidence and demo quality | 15 | Reproducible test cases, real measured latency/accuracy, clear architecture and honest limitations are shown. |

Calculation: `weighted score = Σ(dimension score ÷ 5 × dimension weight)`.

## Metrics to collect (do not invent)

| Metric | How to measure | Record |
|---|---|---|
| Import precision | Correctly parsed transaction candidates ÷ all imported candidates, on a labelled synthetic test set | Actual numerator / denominator |
| Duplicate detection | True duplicates identified and false duplicates, separately | Precision and recall |
| Financial arithmetic | Compare deterministic summaries against hand-calculated fixtures | Exact pass rate |
| Language quality | Native-speaker review of Hindi and Marathi translation/voice-note output | Reviewer, sample count and issue rate |
| Prism calibration | Compare predicted class probabilities with a labelled review set | Brier score / calibration plot when enough samples exist |
| Provider latency | Measure end-to-end server latency by route and model | p50 / p95, sample count |
| Reliability | Successful requests ÷ all valid test requests | Rate and error breakdown |
| Safety | Prompt-injection, approval-bypass and credential-request test cases | Passed / total |
| Accessibility | Keyboard-only path, labels, focus, contrast and screen-reader spot checks | Checklist and findings |

Do not report accuracy or calibration from a handful of cherry-picked examples. Keep the evaluation dataset synthetic or fully redacted and publish the test methodology.

## Minimum pre-demo gate

- [ ] Latest GitHub Actions typecheck, lint, tests and production build all pass on the exact demo commit.
- [ ] CodeQL analysis completes; review any alerts rather than suppressing them.
- [ ] Dependency advisories are triaged; unresolved critical/high findings are disclosed.
- [ ] Run a clean-user demo from an empty account using synthetic data.
- [ ] Verify import preview does not write data and confirmation writes only selected rows.
- [ ] Verify borrowed money, lending, refunds and own-account transfers are classified correctly.
- [ ] Test prompt injection embedded in merchant names, notes and uploaded documents.
- [ ] Test expired/altered status tokens, MIME spoofing and rate-limit behaviour.
- [ ] Confirm Sarvam provider calls work with the actual account/model and log real latency/usage.
- [ ] Confirm no API keys or service-role credentials appear in browser bundles, mobile assets or logs.
- [ ] Have a fallback demo recording or screenshots for any workspace product that is not live.

## Claims that must stay honest

- Voice Agents is not a live in-app integration until the committed Sarvam agent and secure WebSocket SDK path are tested.
- Cowork is a separate workspace agent; the repository currently contains its configuration blueprint, not a runtime API integration.
- Content Studio, Document AI, Prism, Token Factory and translation routes require live provider testing with the target account.
- A green CI run validates the code checks, not production data security, provider availability, model quality or deployment readiness.
- DARK does not access bank accounts or initiate transfers/payments.
