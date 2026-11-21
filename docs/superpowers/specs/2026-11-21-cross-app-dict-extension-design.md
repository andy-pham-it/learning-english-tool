# Cross-app Dictionary — Chrome Extension Design

**Date:** 2026-11-21
**Status:** awaiting approval
**Scope:** Chrome/Edge extension first; Tauri desktop later (shared backend).

## Intent

Andy wants the dictionary that currently lives inside the ProEnglish web app to work
everywhere on his machine: select text on any webpage → a panel shows a translation
and/or dictionary result, like Google Translate's Chrome side panel. The goal is to
reuse the existing Gemini + Firebase + Mongo backend instead of building a second
standalone product.

## Goals

- Select text on any page → context menu or selection popup → panel with EN↔VI result.
- Support words, phrases, sentences and short paragraphs.
- Reuse existing `/api/dictionary/*` handlers, Gemini key and shared `dictionary_cache`.
- Work signed-in (full features) and signed-out (read-only fallback).
- Keep the desktop (Tauri) phase possible without rewriting the backend.

## Non-goals / anti-goals

- No image translation in this phase (screenshot's Image tab is out of scope).
- No new Vercel serverless function file — the Hobby plan is at its 12-function cap.
- No writes to Mongo from the `translate` path; translation is stateless.
  The `define` path may write to Mongo (see Response for words).
- No separate Firebase project; same `learning-english-tool` project and same user identity.
- No offline ML model / local dictionary bundle.

## Constraints discovered

- Vercel Hobby: every `.js` under `web/api/` counts as a function; currently 12.
- `/api/dictionary/[op].js` routes `entry|saved|personal|cache`; all require `authenticate()`.
- `entry` validates `word` 1–100 chars and returns a structured definition.
- `cache` GET returns all shared entries from `dictionary_cache` (150+ seeded words).
- Firebase Web API key is public in `web/src/environments/environment.ts`.
- A Chrome extension cannot read another origin's localStorage directly.

## Approaches considered

1. **Chrome MV3 extension (chosen for phase 1).** Context menu + selection popup + side
   panel. Reuses the web backend with minimal change. Browser-only, ~1–2 days.
2. **Tauri 2 desktop app (phase 2).** Global hotkey, simulated Cmd+C, popup near cursor;
   works in native apps but needs macOS Accessibility permission, signing, auto-update.
3. **macOS Quick Action / Automator.** Native and cheap, but macOS-only and skills do not
   transfer; rejected.

## Decisions (mine unless marked otherwise)

- **Auth: (a) + (c).** Signed-in: full access. Signed-out: read-only shared cache +
  translation. A content script on `learning-english-tools.vercel.app` obtains the
  Firebase ID token through a `postMessage` handshake and stores it in
  `chrome.storage.local`. Firebase Auth v10 keeps tokens in IndexedDB, not localStorage,
  so the handshake is the only token source; a tiny bridge in the Angular app may be
  added for it. If no token is available, the extension stays in read-only mode; it never
  silently prompts for a second Google sign-in in phase 1. (User chose both a and c.)
- **Translate is a new op inside the existing handler**, not a new file:
  keep the existing URL shape `/api/dictionary/{op}` and add `translate` to `ROUTES`.
  Body: `{ text: string, from?: 'en'|'vi', to?: 'en'|'vi' }`.
  Response: `{ translation: string, detectedSource?: string }`.
  Limit `text` to 2,000 chars; call Gemini with a fixed "translate only, no explanation"
  prompt; no Mongo reads/writes.
- **Public reads:** `cache` GET and `translate` skip `authenticate()`; `entry`, `saved`,
  `personal` keep requiring a valid Firebase ID token.
- **Extension UI:** MV3, vanilla TypeScript + Vite (no Angular build inside the extension),
  dark/light neutral panel matching the app's soft glass style. Tabs: Text (active) and
  a disabled Image tab placeholder. Selection popup shows Translate / Define; context
  menu has "Dịch với ProEnglish". Panel shows source on top, result below, Copy button,
  and a "Mở trong web app" link.
- **Response for words (user chose B, with save):** if signed-in and the selection is a
  single word, call `POST /api/dictionary` (the existing authenticated Gemini proxy) to
  generate the full definition, render it structured, and persist it with
  `POST /api/dictionary/entry` so later lookups hit `entry` GET. Signed-out or multi-word
  selections fall back to `translate` only. The `define` path is authorized and may write
  to `dictionary_entries`; the `translate` op itself stays stateless.
- **Token sync:** when the token is absent or older than ~50 minutes, the content script
  asks the web app page for a fresh token via a `postMessage` handshake. The extension
  never stores the refresh token or password — only the short-lived ID token.

## What's left to the builder

- Implement the `translate` op and anonymous cache GET in `web/api/dictionary/[op].js`,
  with unit tests for both. Public routes are checked before `authenticate()`/`getDb()`.
- For single-word define: call `POST /api/dictionary`, render the structured result, then
  persist via `POST /api/dictionary/entry` with `{ word, result }`; test both calls.
- Implement the MV3 extension under a new top-level `extension/` directory, with a tiny
  Angular postMessage bridge for token sync and `localhost:4200` in `host_permissions`.
- Document load-unpacked steps in `extension/README.md` (EN + VI per repo convention).
- Do not touch the Angular app except if the content script needs a tiny bridge.

## Later (phase 2, separate design)

Tauri 2 desktop shell with global hotkey and system popup, reusing the same endpoints and
token store contract.
