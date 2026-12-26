# DARK × Sarvam — Integration Map

This document tracks the real code paths for the Sarvam products used by DARK. A product is marked **implemented** only where the repository contains a caller and an application path. A dashboard-only setup or an environment placeholder is not counted as a finished integration.

## Product matrix

| Sarvam product | DARK use | Code location | Status |
|---|---|---|---|
| Sarvam 105B | Main financial companion; answers with deterministic finance tools and user-approved write actions | `src/lib/sarvam/client.ts`, `src/lib/agent/engine.ts`, `src/lib/actions/assistant.ts` | Implemented in existing assistant |
| Token Factory | GLM-5.3 second opinion; EmbeddingGemma 2 semantic ranking over caller-supplied snippets | `/api/token-factory`, `/api/semantic-search` | Implemented; requires SARVAM_API_KEY |
| Sarvam Prism | Probability-backed triage of ambiguity and missing information in a financial note; not fraud or credit scoring | `/api/prism/review`, assistant Prism Check | Implemented; requires SARVAM_API_KEY |
| Saaras | Voice question transcription | `/api/stt`, assistant microphone control | Existing integration |
| Bulbul | Read an assistant answer aloud | `/api/tts`, assistant Listen control | Existing integration |
| Dictate | Clean a voice note into text for the user to review as a draft; no automatic transaction write | `/api/dictate`, assistant Dictate microphone control | Implemented; requires SARVAM_API_KEY |
| Mayura / Translate | Translate financial explanations and educational copy into Indian languages | `/api/translate`, Content Studio translation panel | Implemented; requires SARVAM_API_KEY |
| Document AI / Sarvam Vision | Parse a PDF, PNG or JPEG statement/receipt via an asynchronous job and extract text for review | `/api/documents`, `extractDocumentText()` | Implemented; requires SARVAM_API_KEY and usage migration |
| Content Studio | Upload a permitted media asset, create multilingual dubbing job, poll progress and get per-format download links | `/api/content-studio/dubbing`, `/api/content-studio/dubbing/status`, `/studio` | Implemented in code; requires working Sarvam account credits and live API validation |
| Voice Agents | A voice assistant session powered by Sarvam's agent workspace | [Voice Agent workspace blueprint](SARVAM_VOICE_AGENT_BLUEPRINT.md); `SARVAM_VOICE_ORG_ID`, `SARVAM_VOICE_WORKSPACE_ID`, `SARVAM_VOICE_APP_ID` placeholders | **Not yet live in DARK.** Requires an agent created and committed in the Sarvam workspace, SDK package/lockfile integration and a secure WebSocket proxy. Do not claim this product works in-app yet. |
| Cowork | A human-approved finance operations workflow using user-supplied exports and reports | `docs/SARVAM_COWORK_AGENT.md` | **Workspace setup required.** Cowork agents are built and run in Sarvam Cowork; this repository does not call a public Cowork runtime API. |

## New application routes

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/dictate` | Convert short audio into cleaned speech text |
| POST | `/api/prism/review` | Triage a financial note with typed Prism decisions |
| POST | `/api/token-factory` | Request a separate GLM-5.3 second opinion |
| POST | `/api/semantic-search` | Embed query/snippets and rank by cosine similarity |
| POST | `/api/translate` | Translate a short text |
| POST | `/api/content-studio/dubbing` | Create and start a dubbing job |
| POST | `/api/content-studio/dubbing/status` | Read job progress and export links using a user-bound signed status token |

The existing `/api/stt`, `/api/tts`, `/api/documents`, and assistant routes continue to support Saaras, Bulbul, Document AI and Sarvam 105B respectively.

## Environment

The existing server-side `SARVAM_API_KEY` is shared by the Sarvam API products and must stay out of client bundles and mobile app assets.

Optional Token Factory model:

```dotenv
SARVAM_TOKEN_FACTORY_MODEL=glm5.3
```

Voice Agents identifiers (not secrets):

```dotenv
SARVAM_VOICE_ORG_ID=
SARVAM_VOICE_WORKSPACE_ID=
SARVAM_VOICE_APP_ID=
```

A Voice Agents app ID must refer to a configured and committed agent version. The environment variables only identify the agent; they do not create or publish one.

## Usage, data and consent

- The new Sarvam routes authenticate the user and reserve a per-user usage event before calling the provider.
- The committed SQL migration extends the usage-action allowlist. It has **not** been applied to any Supabase project.
- Document files, Dictate recordings, Content Studio media, translation text, Prism notes, and prompts/context sent to Token Factory are processed by Sarvam. The user must choose to invoke those actions and should avoid uploading information they do not have permission to share.
- Dictate only prepares a draft. It never persists a transaction automatically.
- Prism is used for review prioritisation and missing-information checks. It is not a credit decision, fraud determination, or financial recommendation.
- EmbeddingGemma semantic-search currently ranks text supplied in the request. It does not read all of a user's financial records or persist vectors.
- Content Studio signed download URLs are short-lived. Persist the job ID, re-poll export status for fresh links, and do not store a download URL as a permanent asset reference. Status tokens use a dedicated DARK_SIGNING_SECRET, and polling is rate-limited separately.
- Keep voice recording, media upload, and any voice cloning permission-based. Use only recordings/media you are entitled to process.

DARK also has a dedicated internal [hackathon evidence scorecard](SARVAM_HACKATHON_SCORECARD.md) with a reproducible demo flow, evaluation metrics and minimum pre-demo gates. It is an internal preparation rubric, not an official judging rubric.

## Verification checklist before calling the integrations production-ready

1. Set a private Sarvam API key in a local development environment.
2. Apply and review the platform readiness migration in a disposable test project only after explicit approval.
3. Run typecheck, lint, unit tests and production build.
4. Test each API route with a real authorised test account and low-risk sample data.
5. Verify request/response shapes against Sarvam API docs for the exact model/version available to the account.
6. Confirm errors, rate limits, usage events, privacy and cost behaviour.
7. Complete Voice Agents workspace provisioning and SDK/WebSocket proxy before calling Voice Agents an in-app integration.
8. Create the Cowork agent following `SARVAM_COWORK_AGENT.md`; test it with redacted sample exports only.

## Official references

- [Sarvam model catalogue](https://docs.sarvam.ai/api/getting-started/models)
- [Token Factory](https://docs.sarvam.ai/api/token-factory)
- [Voice Agents web SDK](https://docs.sarvam.ai/voice-agents/deploy/sdks/web)
- [Cowork chat](https://docs.sarvam.ai/cowork/build/chat)
- [Cowork use cases](https://docs.sarvam.ai/cowork/use-cases/overview)
- [Document AI parse job](https://docs.sarvam.ai/api-reference/doc-ai/job/parse)
- [Content Studio dubbing](https://docs.sarvam.ai/creative/api/dubbing/overview)
