# Lingo Bridge

> **Live Demo:** https://lingo-bridge-271272218381.us-central1.run.app/  
> **Published Agent Network URL:** `https://lingo-bridge-271272218381.us-central1.run.app/lingo_bridge`

**Lingo Bridge** is an open agentic website built to **Open Agentic Web MVP Profile 0.3** for the [Open Agentic Web Challenge](https://cognizant-agenticweb.devpost.com/). It provides a multilingual translation and cultural localization workbench (with emphasis on Chinese ⇄ English, plus Japanese, Korean, Spanish, French, German, and Portuguese), a local browser phrase-card deck, and a CORS-enabled peer agent network + action bridge callable by any other agentic site.

## What It Does

- **For Visitors:** Translate and localize phrases across 8 languages with register/cultural nuance notes (`casual`, `business`, `idiomatic`, `technical`), save phrase cards into a persistent browser-local deck (`localStorage`), or clear the deck with an explicit browser confirmation dialog.
- **For Peer Agent Websites:** Other agent networks can call `https://lingo-bridge-271272218381.us-central1.run.app/lingo_bridge` to localize replies or query supported languages and register styles through the read-only `get_supported_languages` bridge action (allowed for `"*"`).
- **Publisher-Funded by Default (with BYOK):** Visitors and hackathon judges can chat immediately with no API key via the site's same-origin proxy (`llm_router.publisher_funded: true`), or switch to their own provider key (`byok_router`: hosted Otari / OpenRouter / custom OpenAI-compatible router) in **⚙ AI model settings**.

## Architecture

- **Static Agentic Frontend (`site/`):**
  - `site/lingo_bridge.hocon` → compiled into `site/lingo_bridge.network.json` via `build_network.mjs`
  - 3 agents: `lingo_bridge` (front agent), `localizer` (faithful localization), `nuance_coach` (register & idiom analysis)
  - 4 site actions (`site/site-actions.js`): `get_supported_languages` (`read`), `get_deck` (`read`), `save_phrase_card` (`write`), `clear_deck` (`irreversible`)
  - Action bridge (`site/bridge/bridge-actions.js`): shares only `get_supported_languages` (`read`, `callerOrigins: ["*"]`); never exposes write actions to peers
  - Unchanged browser runtime in `site/runtime/` (Apache 2.0)
- **Node 22 Server & Rate-Limited Proxy (`server/index.mjs`):**
  - Serves `site/` with `Access-Control-Allow-Origin: *` on public agent/discovery files, worker CSP on `/runtime/sandbox-worker.js`, and Trusted Types CSP on HTML pages
  - Exposes same-origin `POST /llm/v1/chat/completions` & `GET /llm/v1/models`
  - **Dual-Upstream Cutover:**
    - **Before `2026-12-11T00:00:00+08:00`:** Vertex AI OpenAI-compatible endpoint (`google/gemini-3.8-flash`) via Cloud Run service account ADC
    - **From `2026-12-11` onward:** Gemini Developer API free-tier OpenAI-compatible endpoint (`gemini-3.5-flash-lite`) via Secret Manager (`GEMINI_FREE_KEY`) so the public demo stays $0/mo after promotional credits expire

## Cost Controls

- Same-origin CORS enforcement on `/llm/*` (rejects foreign `Origin` headers with `403`)
- Client `model` field ignored and forced server-side (`google/gemini-3.8-flash` / `gemini-3.5-flash-lite`)
- Request body capped at `200 KB`; `max_tokens` / `max_completion_tokens` capped at `2048`
- Per-IP rate limit: `30` requests per `10 minutes` (`429 text/plain`)
- Global daily cap: `3000` requests/day (`429 text/plain`)
- Cloud Run bounded to `--min-instances=0 --max-instances=2 --memory=512Mi`

## Linked Site

Lingo Bridge links to **Deadline Desk** as a cross-origin peer network:

- **Partner Network URL:** `https://deadline-desk-agent.pages.dev/deadline_desk`
- **Consent Card:** Before any contact with Deadline Desk, the browser runtime displays a consent card naming **Deadline Desk**, its host (`deadline-desk-agent.pages.dev`), and the first 140 characters of the request. Choosing **Always allow** skips the consent card for that host until the page is reloaded.
- **Request Content:** The assistant is instructed never to include personal names, emails, phone numbers, or private codes in partner requests. Because the runtime does not strip text from requests, visitors should review the preview on the consent card.
- **Execution & Credentials:** Deadline Desk's network runs inside your browser using the active LLM router (the site's default proxy or your own BYOK key), with only the read-only actions Deadline Desk's bridge exposes. Partner calls consume additional tokens beyond the card's request estimate.

## Privacy Note

The manual card form saves phrase cards in your browser's `localStorage`. Chat sends your messages and tool results to the selected model provider. When the assistant saves a card, the result includes that card. When it reads your deck, including before clearing it, the result includes every saved card. By default, chat uses this site's rate-limited model proxy. You can choose your own provider in **⚙ AI model settings**.

## Local Development & Verification

Requires **Node.js 22+**.

```bash
# Install server dependency
npm install

# Rebuild and validate network + discovery + bridge files
npm run build:network
npm run check:network

# Run all 17 integration tests
npm test

# Serve locally with CORS/CSP headers (without Vertex ADC, set FORCE_UPSTREAM=free and GEMINI_FREE_KEY)
PORT=8080 FORCE_UPSTREAM=free GEMINI_FREE_KEY=your_key npm start
```

Check peer interoperability against a running instance:

```bash
node tools/agentify-website/scripts/check_partner.mjs https://lingo-bridge-271272218381.us-central1.run.app/lingo_bridge
```

## License

Apache-2.0 (see [LICENSE](LICENSE); the embedded browser runtime in `site/runtime/` is also licensed under Apache-2.0 per `site/runtime/LICENSE.txt`).
