# Firebase → MongoDB Atlas Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chuyển toàn bộ data layer từ Firestore sang MongoDB Atlas, giữ Firebase Auth + thêm Hub-trust path cho sub-apps embed.

**Architecture:** Vercel serverless functions dùng `mongodb` driver (singleton client) làm API layer. Angular services dùng `HttpClient` gọi `/api/*` với Bearer token (Firebase ID token hoặc Hub JWT). Shared content re-seed; user data + dictionary migrate idempotent.

**Tech Stack:** Angular 18, RxJS, Vercel serverless (Node 24), MongoDB driver ^7, jose (existing), firebase-admin (migration/seed).

**Spec:** `docs/superpowers/specs/2026-11-19-firebase-to-mongo-migration-design.md`

## Global Constraints

- mongodb ^7.0.0 (engines >=20.19.0), Vercel Node 24.x.
- Auth: Firebase ID token (RS256 via jose) OR Hub JWT (HMAC via HUB_JWT_SECRET).
- Secrets (MONGODB_URI, HUB_JWT_SECRET, etc.) chỉ server-side (env), không expose client.
- Unit tests gate: `tsc --noEmit` EXIT 0, `ng test --watch=false`, `npm run build` EXIT 0, `npm run test:api`.
- Shared content re-seed; user data + dictionary migrate idempotent.
- Timestamps: Mongo Date; client dùng `new Date(ts).getTime()` (không `.toMillis()`).

## Review Focus

1. Hub-embedded sub-app receives a Hub JWT but the token is stored in sessionStorage and could be stolen by XSS in the parent frame — ensure token TTL short (1h) and no sensitive data in payload.
2. Mongo connection singleton must not leak across Vercel cold starts / hot reloads — use global cache pattern.
3. Dictionary migration must preserve ALL cached definitions (per-user + shared) — verify counts match post-migration.
4. Concurrent tabs writing phrase progress could overwrite — last-write-wins acceptable but mergeLocal must still run before PUT.
5. Origin whitelist for Hub session must reject unknown origins with 403, not issue token.

---

### Task 1: Mongo singleton helper + dependency

**Files:**
- Modify: `web/package.json`
- Create: `web/api/lib/mongo.js`
- Create: `web/api/lib/mongo.test.js`

**Interfaces:**
- Produces: `getDb()` → `Promise<Db>` (default db from `MONGODB_DB` or `proenglish`); `getClient()` → `Promise<MongoClient>`.

- [ ] **Step 1: Add dependency**
  Run: `cd web && npm install mongodb@^7`
  Expected: package.json updated, node_modules/mongodb present.

- [ ] **Step 2: Write failing test** `web/api/lib/mongo.test.js`
  Test: `getDb()` returns a Db whose `databaseName` is `proenglish` when `MONGODB_DB` unset; second call returns same client instance (global cache).

- [ ] **Step 3: Implement** `web/api/lib/mongo.js`
  Singleton on `globalThis.__mongoClient`; connect with `process.env.MONGODB_URI`; db name from `process.env.MONGODB_DB || 'proenglish'`. Export `getClient`, `getDb`.

- [ ] **Step 4: Run test** `node --test api/lib/mongo.test.js` → PASS.

- [ ] **Step 5: Commit** `feat(api): add mongodb singleton helper`.

---

### Task 2: Hub JWT helper

**Files:**
- Create: `web/api/lib/hub-jwt.js`
- Create: `web/api/lib/hub-jwt.test.js`

**Interfaces:**
- Produces: `issueHubToken(payload)` → `string`; `verifyHubToken(token)` → `{uid, origin}` | null.

- [ ] **Step 1: Write failing tests** — issue returns JWT; verify valid returns payload; verify tampered/invalid returns null; expired returns null.

- [ ] **Step 2: Implement** using `jose` `SignJWT`/`jwtVerify` with `HUB_JWT_SECRET` (HS256), expiry 1h, issuer/audience `proenglish-hub`.

- [ ] **Step 3: Run tests** → PASS.

- [ ] **Step 4: Commit** `feat(api): add hub jwt helper`.

---

### Task 3: Update `authenticate()` to support Hub JWT

**Files:**
- Modify: `web/api/lib/auth.js`
- Modify: `web/api/lib/auth.test.js` (if exists) or create

**Interfaces:**
- Consumes: `verifyHubToken` from Task 2.
- Produces: `authenticate(req)` → `{uid, source:'firebase'|'hub'}` | null.

- [ ] **Step 1: Write failing test** — Firebase token returns firebase source; Hub token returns hub source; invalid returns null.

- [ ] **Step 2: Implement** — try Firebase verify first; on fail try Hub verify; return tagged object. Keep `verifyFirebaseToken` export.

- [ ] **Step 3: Run tests** → PASS.

- [ ] **Step 4: Commit** `feat(api): authenticate supports hub jwt`.

---

### Task 4: Hub session endpoint

**Files:**
- Create: `web/api/hub/session.js`
- Create: `web/api/hub/session.test.js`

**Interfaces:**
- Consumes: `issueHubToken`, origin whitelist.
- Produces: `POST /api/hub/session` body `{uid,...}` → `{token, expiresIn}` (origin-gated).

- [ ] **Step 1: Write failing tests** — valid origin + uid → 200 token; unknown origin → 403; missing uid → 400.

- [ ] **Step 2: Implement** — check `Origin`/`Referer` against `ALLOWED_HUB_ORIGINS`; validate uid string; issue token; CORS headers; OPTIONS preflight.

- [ ] **Step 3: Run tests** → PASS.

- [ ] **Step 4: Commit** `feat(api): add hub session endpoint`.

---

### Task 5: Shared content endpoints (chunks, templates, scenarios)

**Files:**
- Create: `web/api/phrase-chunks.js`
- Create: `web/api/phrase-templates.js`
- Create: `web/api/phrase-scenarios.js`

**Interfaces:**
- Produces: `GET /api/phrase-chunks` → `{chunks}`; `GET /api/phrase-templates` → `{templates}`; `GET /api/phrase-scenarios` → `{scenarios, version}` (filters out `meta` doc, reads its version).

- [ ] **Step 1: Implement** each endpoint: GET only, `getDb()`, find all, return JSON. Scenarios: query collection, separate `meta` doc for version. Handle CORS (public, allow *).

- [ ] **Step 2: Smoke test** via local Vercel dev or node handler invocation.

- [ ] **Step 3: Commit** `feat(api): add shared content endpoints`.

---

### Task 6: Seed scripts migration to Mongo

**Files:**
- Modify: `web/scripts/seed-phrase-lab.ts`
- Modify: `web/scripts/seed-phrase-scenarios.ts`
- Create: `web/scripts/seed-data` unchanged

**Interfaces:**
- Consumes: `MONGODB_URI`, `MONGODB_DB`.

- [ ] **Step 1: Rewrite** seed scripts to use `mongodb` driver: connect, upsert by `_id` (use `replaceOne` with upsert). Scenarios: upsert each + meta doc.

- [ ] **Step 2: Run** `MONGODB_URI=... npm run seed:scenarios` (and phrase-lab seed) → verify counts in Mongo.

- [ ] **Step 3: Commit** `chore(scripts): seed to mongodb`.

---

### Task 7: Frontend shared content services refactor

**Files:**
- Modify: `web/src/app/sub-app/phrase-lab/services/phrase-content.service.ts`
- Modify: `web/src/app/sub-app/phrase-lab/services/scenario.service.ts`
- Modify: `web/src/app/sub-app/phrase-lab/services/phrase-content.service.spec.ts`
- Modify: `web/src/app/sub-app/phrase-lab/services/scenario.service.spec.ts`

**Interfaces:**
- Consumes: `HttpClient`.
- Produces: same public signals/API (`loadAll`, `loadScenarios`, `chunks`, `templates`, `scenarios`, `offline`, `loading`).

- [ ] **Step 1: Update tests** to use `HttpTestingController`, expect GET `/api/phrase-chunks` etc. Keep cache TTL logic.

- [ ] **Step 2: Run tests** → verify FAIL (service still uses Firestore).

- [ ] **Step 3: Implement** — inject HttpClient; replace Firestore calls with http.get; keep localStorage cache; set offline on error.

- [ ] **Step 4: Run tests** → PASS.

- [ ] **Step 5: Commit** `refactor(phrase-lab): content services use mongo api`.

---

### Task 8: Hub API token service (frontend)

**Files:**
- Create: `web/src/app/core/services/hub-api-token.service.ts`
- Create: `web/src/app/core/services/hub-api-token.service.spec.ts`

**Interfaces:**
- Consumes: `HttpClient`, `HubUser`.
- Produces: `getToken(user)` → `Promise<string | null>` (cached in sessionStorage, refresh on expiry).

- [ ] **Step 1: Write tests** — calls /api/hub/session when no cached token; reuses cached valid token; refreshes expired.

- [ ] **Step 2: Implement** — check sessionStorage `hub_api_token` + `hub_api_token_exp`; if valid return; else POST /api/hub/session with user payload, store token+exp, return.

- [ ] **Step 3: Run tests** → PASS.

- [ ] **Step 4: Commit** `feat(core): hub api token service`.

---

### Task 9: Profile API endpoints

**Files:**
- Create: `web/api/profile/index.js`? Vercel path: `web/api/profile.js` (single file handles GET/POST via method). Use one file `web/api/profile.js` with method routing.
- Actually create `web/api/profile.js` handling GET (get-or-create), and `web/api/profile/xp.js`, `web/api/profile/activity.js`.

**Interfaces:**
- `GET /api/profile` → profile JSON (get-or-create by uid).
- `POST /api/profile/xp` body `{amount}` → `{ok}`.
- `POST /api/profile/activity` body `{type}` → `{ok}`.

- [ ] **Step 1: Implement** `web/api/profile.js` GET: authenticate; find users doc by _id=uid; if missing create default; return.
- [ ] **Step 2: Implement** `web/api/profile/xp.js` POST: authenticate; increment xp; recompute rank; update; return.
- [ ] **Step 3: Implement** `web/api/profile/activity.js` POST: authenticate; field increment + streak logic (port from UserProfileService); update; return.
- [ ] **Step 4: Smoke test** handlers.

- [ ] **Step 5: Commit** `feat(api): profile endpoints`.

---

### Task 10: UserProfileService refactor

**Files:**
- Modify: `web/src/app/core/services/user-profile.service.ts`
- Modify: `web/src/app/core/services/user-profile.service.spec.ts`

**Interfaces:**
- Consumes: `HttpClient`, `Auth`, `buildAuthHeaders`.
- Produces: same (`profile$`, `loadOrCreateProfile`, `addXP`, `recordActivity`, `getProfile`).

- [ ] **Step 1: Update tests** to HttpTestingController.
- [ ] **Step 2: Verify FAIL.**
- [ ] **Step 3: Implement** — GET /api/profile on loadOrCreateProfile; POST xp/activity; keep BehaviorSubject + rank calc client-side for optimistic update? Keep server as source; update local on response.
- [ ] **Step 4: Run tests** → PASS.
- [ ] **Step 5: Commit** `refactor(core): user profile service uses mongo api`.

---

### Task 11: Phrase progress API endpoints

**Files:**
- Create: `web/api/phrase-progress.js` (GET get-or-create, PUT upsert).

**Interfaces:**
- `GET /api/phrase-progress` → `{progress}`.
- `PUT /api/phrase-progress` body `{progress}` → `{ok}`.

- [ ] **Step 1: Implement** GET: authenticate; find phrase_progress by _id=uid; if missing create empty; return. PUT: authenticate; replace document (upsert).

- [ ] **Step 2: Smoke test.**

- [ ] **Step 3: Commit** `feat(api): phrase progress endpoints`.

---

### Task 12: PhraseProgressService refactor

**Files:**
- Modify: `web/src/app/sub-app/phrase-lab/services/phrase-progress.service.ts`
- Modify: `web/src/app/sub-app/phrase-lab/services/phrase-progress.service.spec.ts`

**Interfaces:**
- Consumes: `HttpClient`, `HubAuthService`, `HubApiTokenService` (Task 8), `UserProfileService`.
- Produces: same signals/methods.

- [ ] **Step 1: Update tests** to HttpTestingController + hub token mock.
- [ ] **Step 2: Verify FAIL.**
- [ ] **Step 3: Implement** — `read()`: if hubUserId, get token via HubApiTokenService, GET /api/phrase-progress with Bearer; mergeLocal; PUT merged. If no hubUserId, localStorage (unchanged). `write()`: PUT with token if hubUserId.
- [ ] **Step 4: Run tests** → PASS.
- [ ] **Step 5: Commit** `refactor(phrase-lab): progress service uses mongo api`.

---

### Task 13: Dictionary entry endpoints

**Files:**
- Create: `web/api/dictionary/entry.js` (GET ?word=, POST {word,result}).
- Create: `web/api/dictionary/saved.js` (GET ?limit=).
- Create: `web/api/dictionary/personal.js` (GET list, POST {word}).
- Create: `web/api/dictionary/cache.js` (GET all, auth).

**Interfaces:**
- Consumes: authenticate (firebase or hub).
- Produces: JSON as described in spec section 6.

- [ ] **Step 1: Implement** all four handlers with Mongo collections `dictionary_entries`, `user_vocabulary`, `dictionary_cache`.

- [ ] **Step 2: Smoke test.**

- [ ] **Step 3: Commit** `feat(api): dictionary endpoints`.

---

### Task 14: DictionaryService refactor

**Files:**
- Modify: `web/src/app/core/services/dictionary.service.ts`
- Modify: `web/src/app/core/services/dictionary.service.spec.ts`

**Interfaces:**
- Consumes: `HttpClient`, `Auth`, `buildAuthHeaders`.
- Produces: same methods (`lookup`, `getSavedWords`, `getPersonalWords`, `addToPersonal`, `migrateOldHistory`).

- [ ] **Step 1: Update tests.**
- [ ] **Step 2: Verify FAIL.**
- [ ] **Step 3: Implement** — replace Firestore with HttpClient calls to new endpoints; keep API call to /api/dictionary for Gemini.
- [ ] **Step 4: Run tests** → PASS.
- [ ] **Step 5: Commit** `refactor(core): dictionary service uses mongo api`.

---

### Task 15: DictionaryAiService refactor

**Files:**
- Modify: `web/src/app/sub-app/dictionary/dictionary-ai.service.ts`
- (spec file if exists) modify.

**Interfaces:**
- Consumes: `HttpClient`, `Auth`, `buildAuthHeaders`.
- Produces: same `lookupWord`.

- [ ] **Step 1: Implement** — replace Firestore cache read/write with GET/POST `/api/dictionary/entry`.

- [ ] **Step 2: Run tests/build.**

- [ ] **Step 3: Commit** `refactor(dictionary): ai service uses mongo api`.

---

### Task 16: DictionaryStorageService refactor

**Files:**
- Modify: `web/src/app/sub-app/dictionary/dictionary-storage.service.ts`
- Modify spec if exists.

**Interfaces:**
- Consumes: `HttpClient`, `HubApiTokenService` (for hub mode), auth state.
- Produces: same `getVocabulary`, `saveWord`.

- [ ] **Step 1: Implement** — GET `/api/dictionary/cache` (hub token if hub-authed) for vocab list; fallback localStorage.

- [ ] **Step 2: Run tests/build.**

- [ ] **Step 3: Commit** `refactor(dictionary): storage service uses mongo api`.

---

### Task 17: app.config.ts cleanup

**Files:**
- Modify: `web/src/app/app.config.ts`

- [ ] **Step 1: Remove** `provideFirestore` + firestore import; keep Firebase app + auth.

- [ ] **Step 2: Build** → PASS.

- [ ] **Step 3: Commit** `chore(app): remove firestore provider`.

---

### Task 18: Migration script (user data + dictionary fully)

**Files:**
- Create: `web/scripts/migrate-firestore-to-mongo.mjs`

**Interfaces:**
- Consumes: `GOOGLE_APPLICATION_CREDENTIALS`, `MONGODB_URI`.

- [ ] **Step 1: Implement** — firebase-admin read collections `users`, `users/{uid}/dictionary`, `users/{uid}/vocabulary`, `phrase_progress`, `dictionary`; write to Mongo upsert. Convert Timestamp→Date. Log counts.

- [ ] **Step 2: Dry-run** on staging/dev Firestore; verify counts.

- [ ] **Step 3: Commit** `chore(scripts): firestore to mongo migration`.

---

### Task 19: Remove Firestore dependency + update docs

**Files:**
- Modify: `web/package.json` (remove @angular/fire/firestore? keep @angular/fire for auth; firebase core needed for auth)
- Modify: `web/AGENTS.md`? (root AGENTS; update tech stack Firebase→Mongo for data)
- Modify: `web/src/environments/*` (no firestore config needed; keep firebase auth config)

- [ ] **Step 1: Remove unused imports** across touched files (grep `@angular/fire/firestore`).

- [ ] **Step 2: Uninstall** `@angular/fire` firestore is part of @angular/fire package; cannot uninstall subpath. Keep package. Remove `firebase` if unused? Auth uses @angular/fire/auth which needs firebase. Keep.

- [ ] **Step 3: Update AGENTS.md** tech stack line: data storage Mongo Atlas; Firestore removed.

- [ ] **Step 4: Build + tests** → PASS.

- [ ] **Step 5: Commit** `chore: remove firestore usage`.

---

### Task 20: Final verification

- [ ] **Step 1: Run** `cd web && npx tsc --noEmit` → EXIT 0.
- [ ] **Step 2: Run** `npm run test:api` → PASS.
- [ ] **Step 3: Run** `npm run build` → EXIT 0.
- [ ] **Step 4: Run** `npx ng test --watch=false` → PASS (except pre-existing AppComponent title failure if any).
- [ ] **Step 5: Grep** `@angular/fire/firestore` in src → 0 matches.

---

## Self-Review (done)

- Spec coverage: all collections, endpoints, services, seed, migration, cleanup covered by tasks.
- Type consistency: `authenticate` returns `{uid, source}`; services consume via buildAuthHeaders (unchanged signature).
- Review Focus items mapped: token TTL (Task 2), Mongo singleton (Task 1), dictionary counts (Task 18), mergeLocal before PUT (Task 12), origin whitelist (Task 4).

Plan complete. Please review. Execution approach? Subagent-driven or Native? Given 20 tasks with inter-task interface dependencies, I recommend **Subagent-driven** (fresh reviewer per task) because interface drift across this many tasks is the main risk. Does the plan capture what you want, and which approach should we use?