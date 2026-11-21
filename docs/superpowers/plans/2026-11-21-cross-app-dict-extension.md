# Cross-app Dictionary Extension Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Chrome/Edge MV3 extension that reuses the ProEnglish Gemini+Firebase+Mongo backend to translate or define text selected anywhere, with a signed-in full mode and a signed-out read-only mode.

**Architecture:** Add a `translate` op plus anonymous `cache` GET inside the existing `web/api/dictionary/[op].js` handler (no new Vercel function — Hobby cap is 12). A tiny Angular postMessage bridge exposes the short-lived Firebase ID token to an injected content script; the extension stores only that token in `chrome.storage.local`. A Vite-built vanilla-TS MV3 extension under `extension/` provides context menu, selection popup and panel.

**Tech Stack:** Node 24 / Vercel serverless (`node:test`), TypeScript 5.5 (web), MV3 + Vite + vanilla TypeScript (extension), Gemini 3.1 Flash Lite, MongoDB driver 7, Firebase Auth v10.

**Spec:** `docs/superpowers/specs/2026-11-21-cross-app-dict-extension-design.md`

## Global Constraints

- No new `.js` file under `web/api/` — Vercel Hobby is at the 12-function cap.
- `translate` is stateless: no Mongo reads/writes; only the `define` path may write `dictionary_entries`.
- `entry`, `saved`, `personal` remain authenticated; only `cache` GET and `translate` are public.
- `text` length 1–2,000 characters; strip control chars; default `to='vi'`, `from` auto-detected.
- Firebase ID token only — never store refresh token or password in the extension.
- Extension folder is top-level `extension/`, separate Vite build; do not add Angular build into it.
- Extension README must be bilingual EN + VI (repo convention).
- Production API base is `https://learning-english-tools.vercel.app`; dev is `http://localhost:4200`.

## Review Focus

- **Overlong or empty selected text** must return 400 without calling Gemini — Task 1 test `rejects empty and 2001-char text` in `dictionary-op.test.js`.
- **Anonymous caller** on `cache` GET must succeed while `entry` GET stays 401 — Task 1 test `isPublicRoute allows only translate and cache GET` in `dictionary-op.test.js`.
- **Missing/expired ID token** must put the extension in read-only mode and never open a sign-in prompt — Task 3 test `token older than 50 minutes is treated as absent` in `auth.test.ts`.
- **Signed-out single-word selection** must use translate, never define/save — Task 3 test `decideMode returns translate for signed-out single word` in `mode.test.ts`.
- **Gemini returns no text / invalid JSON** on translate must yield 502, never an unhandled exception — Task 1 test `returns 502 when Gemini text is empty` in `dictionary-op.test.js`.

---

## Task 1: Backend — translate op and anonymous cache

**Files:**
- Modify: `web/api-lib/validate.js`
- Modify: `web/api/dictionary/[op].js`
- Create: `web/api-lib/dictionary-op.test.js`
- Modify: `web/package.json` (test:api glob already `api-lib/*.test.js`, no change needed)

**Interfaces:**
- Consumes: `nodeJson(res, status, body)` from `api-lib/http.js`; `sanitizeWord` pattern in `validate.js`.
- Produces: `sanitizeTranslateInput(body): { ok: boolean, text?, from?, to? }` in `api-lib/validate.js`; `isPublicRoute(op, method): boolean`, `translate(req, res, user, db)` and existing route handlers exported from `api/dictionary/[op].js`.

- [ ] **Step 1: Write the failing validator tests**

In `web/api-lib/dictionary-op.test.js`, write tests importing `sanitizeTranslateInput` from `./validate.js`:
- `accepts text, defaults to='vi' and from undefined`: input `{ text: '  hello  ' }` → `{ ok: true, text: 'hello', to: 'vi', from: undefined }`.
- `rejects empty and 2001-char text`: `sanitizeTranslateInput({ text: '' }).ok === false`; `sanitizeTranslateInput({ text: 'a'.repeat(2001) }).ok === false`.
- `strips control chars but keeps newlines`: `'a\u0000b\nc'` → `'ab\nc'`.
- `rejects invalid from/to`: `{ text:'hi', from:'fr' }` → `ok:false`; `{ text:'hi', to:'fr' }` → `ok:false`.

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cd web && node --test api-lib/dictionary-op.test.js`
Expected: FAIL — `sanitizeTranslateInput is not a function`.

- [ ] **Step 3: Implement the validator**

In `web/api-lib/validate.js`, export `sanitizeTranslateInput(body)`:
- `text` must be a string; `text.replace(/[\u0000-\u0009\u000B-\u001F]/g, '').trim()`; length 1–2000.
- `from` ∈ `{'en','vi'}` or undefined; `to` ∈ `{'en','vi'}` else `'vi'`.
- Return `{ ok: false }` on any validation failure.

- [ ] **Step 4: Re-run to confirm validator green**

Run: `cd web && node --test api-lib/dictionary-op.test.js`
Expected: the four validator tests PASS.

- [ ] **Step 5: Write failing tests for the route dispatcher and translate handler**

Append to `web/api-lib/dictionary-op.test.js`:
- `isPublicRoute allows only translate and cache GET`: `isPublicRoute('translate','POST')===true`, `isPublicRoute('cache','GET')===true`, `isPublicRoute('cache','POST')===false`, `isPublicRoute('entry','GET')===false`, `isPublicRoute('personal','GET')===false`.
- `returns 502 when Gemini text is empty`: stub `globalThis.fetch` to resolve a response with `candidates:[{content:{parts:[{text:''}]}}]`; call `translate({ method:'POST', body:{text:'hello',to:'vi'} }, fakeRes, null, null)`; assert status 502.
- `translates using the fixed prompt`: stub fetch to return a Gemini JSON text `'{"translation":"xin chào"}'` (or plain text if prompt asks plain); assert status 200 and body `translation` is `'xin chào'`; assert fetch URL includes `gemini-3.1-flash-lite` and prompt contains `'hello'` and `'Vietnamese'`.
- `rejects empty and 2001-char text`: call `translate` with those bodies; assert 400 and that `fetch` was NOT called.
- Fake res: `{ status(s){ this.code=s; return this; }, json(b){ this.body=b; return this; } }`.

- [ ] **Step 6: Run the tests to verify they fail**

Run: `cd web && node --test api-lib/dictionary-op.test.js`
Expected: FAIL — `isPublicRoute is not a function` / `translate is not a function`.

- [ ] **Step 7: Implement the handler changes**

In `web/api/dictionary/[op].js`:
- Export `isPublicRoute(op, method)` as above.
- Export `translate(req, res, _user, _db)`: validate with `sanitizeTranslateInput`; on failure `nodeJson(res,400,{error:'text must be 1-2000 characters'})`. Build the Gemini URL with `process.env.GEMINI_API_KEY` (same model and fetch/parse shape as `web/api/dictionary.js`), prompt: "Translate the following text between English and Vietnamese. Return ONLY the translation, no explanation, no quotes. Target language: <to>. Text: <text>". Parse `candidates[0].content.parts` text; trim; if empty → 502. Strip surrounding quotes from the result if both ends are quotes. Return `nodeJson(res, 200, { translation })`. Do not call `getDb()`.
- Export `cache` (already a local function) and `entry`/`saved`/`personal` for tests.
- In the default handler: compute `const isPublic = isPublicRoute(op, req.method)`; call `authenticate(req)` only when `!isPublic`; return 401 if no user; call `getDb()` only when `op !== 'translate'`; then dispatch `route(req, res, user, db)`.

- [ ] **Step 8: Run all API tests to verify green**

Run: `cd web && npm run test:api`
Expected: PASS (all `api-lib/*.test.js`, including the new 9 tests).

- [ ] **Step 9: Commit**

```bash
git add web/api-lib/validate.js web/api/dictionary/'[op].js' web/api-lib/dictionary-op.test.js
git commit -m "feat(api): add stateless translate op and anonymous cache read"
```

## Task 2: Angular token bridge

**Files:**
- Create: `web/src/app/core/services/extension-token-bridge.service.ts`
- Create: `web/src/app/core/services/extension-token-bridge.service.spec.ts`
- Modify: `web/src/app/app.component.ts` (start the bridge on init)

**Interfaces:**
- Consumes: `Auth` from `@angular/fire/auth` (`auth.currentUser.getIdToken()`).
- Produces: `ExtensionTokenBridgeService.start(): void` — registers a `window.addEventListener('message', ...)` that answers only messages with `data.type === 'proenglish:requestToken'` and a string `requestId`, replying via `window.postMessage({ type:'proenglish:token', requestId, token }, window.location.origin)`. Replies `token: null` when signed out or `getIdToken()` throws.

- [ ] **Step 1: Write the failing spec**

In `extension-token-bridge.service.spec.ts` (TestBed with an `Auth` stub: `currentUser = { getIdToken: () => Promise.resolve('fresh-token') }`):
- `replies with the ID token to a bridge request`: dispatch a `MessageEvent` with `{ type:'proenglish:requestToken', requestId:'r1' }` and `origin: window.location.origin`; spy on `window.postMessage`; after `await fixture.whenStable()`, assert called with `{ type:'proenglish:token', requestId:'r1', token:'fresh-token' }` and `window.location.origin`.
- `replies with null when signed out`: stub `currentUser = null`; assert `token: null`.
- `ignores messages from other origins`: dispatch with `origin:'https://evil.example'`; assert `postMessage` not called.

- [ ] **Step 2: Run the spec to verify it fails**

Run: `cd web && npm test -- --watch=false --browsers=ChromeHeadless --include='src/app/core/services/extension-token-bridge.service.spec.ts'`
Expected: FAIL — service file does not exist / TS error.

- [ ] **Step 3: Implement the service**

Create `ExtensionTokenBridgeService` (`providedIn:'root'`), inject `Auth`, implement `start()` as described in Interfaces. Guard `window !== undefined` and check `event.source === window` plus `event.origin === window.location.origin`. Listen once (idempotent via a boolean flag).

- [ ] **Step 4: Wire it into the app**

In `web/src/app/app.component.ts`, inject `ExtensionTokenBridgeService` and call `start()` in `ngOnInit`.

- [ ] **Step 5: Run the spec to verify green**

Run: same command as Step 2.
Expected: PASS (3 specs).

- [ ] **Step 6: Commit**

```bash
git add web/src/app/core/services/extension-token-bridge.service.ts web/src/app/core/services/extension-token-bridge.service.spec.ts web/src/app/app.component.ts
git commit -m "feat(web): add postMessage bridge for extension token sync"
```

## Task 3: Extension scaffold, API client and pure logic

**Files:**
- Create: `extension/package.json`, `extension/tsconfig.json`, `extension/vite.config.ts`, `extension/manifest.json`, `extension/index.html`
- Create: `extension/src/api.ts`, `extension/src/auth.ts`, `extension/src/mode.ts`
- Create: `extension/src/mode.test.ts`, `extension/src/auth.test.ts`

**Interfaces:**
- Consumes: Task 1 endpoints `POST /api/dictionary/{translate,entry}`, `GET /api/dictionary/cache`; Task 2 bridge message contract.
- Produces: `API_BASE = 'https://learning-english-tools.vercel.app'`; `translateText(text, from?, to?): Promise<{translation:string}>`; `defineWord(word, token): Promise<unknown>`; `saveEntry(word, result, token): Promise<void>`; `getToken(): Promise<string|null>`; `tokenIsFresh(ts: number): boolean`; `decideMode(text:string, signedIn:boolean): 'define'|'translate'`.

- [ ] **Step 1: Write failing pure-logic tests**

`extension/src/mode.test.ts`:
- `decideMode returns define only for a signed-in single word`: `decideMode('serendipity', true)==='define'`; `decideMode('serendipity', false)==='translate'`; `decideMode('a wonderful sentence', true)==='translate'`.

`extension/src/auth.test.ts`:
- `token older than 50 minutes is treated as absent`: `tokenIsFresh(Date.now()-51*60*1000)===false`; `tokenIsFresh(Date.now()-10*60*1000)===true`.

Use `node:test` + `node:assert/strict`; `extension/package.json` scripts: `"test": "tsx --test src/*.test.ts"`, `"build": "vite build"`, devDeps `vite`, `typescript`, `tsx`, `@types/chrome`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd extension && npm install && npm test`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement scaffold and pure logic**

- `manifest.json`: MV3, `name:"ProEnglish Dictionary"`, `permissions:["contextMenus","storage","activeTab","scripting"]`, `host_permissions:["<all_urls>","https://learning-english-tools.vercel.app/*","http://localhost:4200/*"]`, `background.service_worker:"background.js"`, `action.default_popup:"index.html"`. `<all_urls>` is required for the selection popup on arbitrary pages; the two app origins are required for the token bridge.
- `mode.ts`: `decideMode` trims; single word = no whitespace and length ≤ 100; signed-in required for `define`.
- `auth.ts`: `getToken()` reads `chrome.storage.local` key `proenglishToken` `{token, savedAt}`; if `!tokenIsFresh(savedAt)` or missing → attempt a bridge request then return token or null. `tokenIsFresh(ts)` = `Date.now()-ts < 50*60*1000`. Bridge request: `chrome.tabs.sendMessage(tabId, {type:'proenglish:requestToken'})` to the web app tab; content script performs the postMessage handshake and replies with the token. Never store refresh token.
- `api.ts`: `API_BASE` as above; `translateText` POSTs `{text, from, to}` to `/api/dictionary/translate`; `defineWord` POSTs `{word}` to `/api/dictionary` with `Authorization: Bearer <token>`; `saveEntry` POSTs `{word, result}` to `/api/dictionary/entry`; `getCache` GETs `/api/dictionary/cache`. All parse JSON, throw on non-OK.

- [ ] **Step 4: Run tests to verify green**

Run: `cd extension && npm test`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add extension/
git commit -m "feat(extension): scaffold MV3 app with API client and token store"
```

## Task 4: Extension UI — context menu, selection popup and panel

**Files:**
- Create: `extension/src/background.ts`, `extension/src/content.ts`, `extension/src/webapp-bridge.ts`, `extension/src/panel.ts`, `extension/src/styles.css`
- Modify: `extension/index.html`, `extension/vite.config.ts` (multi-entry build)

**Interfaces:**
- Consumes: Task 3 `decideMode`, `getToken`, `translateText`, `defineWord`, `saveEntry`, `getCache`; Task 2 bridge contract.
- Produces: `panel.ts` renders source text, result, Copy button, Save button (visible only when signed-in and mode was `define`), and "Mở trong web app" link to `API_BASE` root.

- [ ] **Step 1: Write a failing DOM test for the panel**

Create `extension/src/panel.test.ts` with `node:test`:
- `hides Save when signed out`: call `renderPanel(container, { source:'serendipity', result:{...}, signedIn:false, mode:'translate' })`; assert `container.querySelector('[data-action=save]') === null`.
- `shows Save for signed-in define`: `renderPanel(container, { source:'serendipity', result:{...}, signedIn:true, mode:'define' })`; assert the save button exists and a "Mở trong web app" anchor's `href === API_BASE`.

Use `jsdom` for the DOM; add it in this step with `cd extension && npm install -D jsdom`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `cd extension && npm test`
Expected: FAIL — `renderPanel is not a function`.

- [ ] **Step 3: Implement UI modules**

- `background.ts`: on install, create context menu `proenglish-translate` titled "Dịch với ProEnglish"; on click, send the `selectionText` plus tab id to the popup via `chrome.storage.session` and open the action popup. Also listen for `chrome.runtime.onMessage` with `{type:'openPanel', text}`.
- `webapp-bridge.ts`: injected only into the two web-app origins; on `window` message `proenglish:requestToken`, forwards via `chrome.runtime.sendMessage` and posts the reply back with `type:'proenglish:token'`.
- `content.ts`: injected into all pages on selection; shows a small floating "Dịch" button near the selection; clicking it sends `{type:'openPanel', text}` to background. Also relays the token handshake between the page and extension when on the web app origin.
- `panel.ts`: `renderPanel(container, state)` as specified; on load, read pending text from storage, resolve token, pick mode with `decideMode`, call `translateText` or `defineWord`, render, wire Copy and Save (Save calls `saveEntry` then disables itself), wire the "Mở trong web app" link. Show a read-only banner when no token.
- `styles.css`: neutral dark/light glass panel, two tabs Text (active) / Image (`disabled`, `aria-disabled="true"`).
- `index.html`: panel shell with tab bar, `#source`, `#result`, actions container; loads `panel.js` and `styles.css`.
- `vite.config.ts`: Rollup inputs `index.html`, `background.ts`, `content.ts`, `webapp-bridge.ts` so all emit JS into `dist/`.

- [ ] **Step 4: Run the test and build to verify green**

Run: `cd extension && npm test && npm run build`
Expected: PASS; `dist/manifest.json` and the four JS entry files exist.

- [ ] **Step 5: Commit**

```bash
git add extension/
git commit -m "feat(extension): add context menu, selection popup and result panel"
```

## Task 5: Docs and end-to-end verification

**Files:**
- Create: `extension/README.md` (bilingual EN + VI)
- No product code changes expected; fix only what verification exposes.

**Interfaces:**
- Consumes: all previous tasks.

- [ ] **Step 1: Write the bilingual README**

`extension/README.md` must contain: what it does; **Install (EN) / Cài đặt (VI)** steps: `cd extension && npm install && npm run build`, open `chrome://extensions`, enable Developer mode, "Load unpacked" → select `extension/dist`; **Sign-in (EN/VI)**: open the web app signed in once so the bridge can supply the token; signed-out mode is read-only; **Permissions (EN/VI)**: why contextMenus/storage/activeTab and the two host permissions are needed.

- [ ] **Step 2: Run the full verification set**

Run from `web/`:
- `npx tsc --noEmit` → exit 0
- `npm run build` → exit 0
- `npm run test:api` → PASS
- `npm test -- --watch=false --browsers=ChromeHeadless` → only the known pre-existing `AppComponent should render title` failure
Run from `extension/`:
- `npm test && npm run build` → PASS

- [ ] **Step 3: Deploy the backend change**

Run: `cd <repo root> && vercel --prod --yes`
Expected: status ok / Ready, aliased to `https://learning-english-tools.vercel.app`.

- [ ] **Step 4: Smoke-test the new public endpoints**

Run: `vercel curl /api/dictionary/cache` → 200 with entries; `vercel curl -X POST /api/dictionary/translate -d '{"text":"hello"}'` → 200 with `{translation:...}`; `vercel curl /api/dictionary/entry?word=test` → 401. Record results in the commit description.

- [ ] **Step 5: Commit and report**

```bash
git add extension/README.md
git commit -m "docs(extension): bilingual load-unpacked guide"
```

Report to Andy: load-unpacked path, signed-in vs signed-out behavior, and the production URLs.
