# Firebase → MongoDB Atlas Migration Design Spec

> **Goal:** Chuyển toàn bộ dữ liệu ứng dụng từ Firestore sang MongoDB Atlas, **giữ nguyên Firebase Auth** (Google sign-in + ID token verify). Frontend không còn dùng Firestore SDK; mọi đọc/ghi data đi qua Vercel serverless functions dùng `mongodb` driver.
>
> **Approach được chọn:** Phương án A — Vercel serverless API layer + MongoDB driver.

## 1. Bối cảnh & lý do

- App hiện tại dùng `@angular/fire` cho Auth + Firestore. Dev env còn placeholder `INSERT_YOUR_KEY_HERE` → dev local không fetch được data. User muốn chuyển data sang Mongo Atlas để ổn định & kiểm soát backend.
- Quyết định: **giữ Firebase Auth**, chỉ migrate data layer. Auth token verify ở serverless (`api/lib/auth.js` dùng `jose`) giữ nguyên, chỉ đổi nguồn data từ Firestore → Mongo.

## 2. Goals / Non-goals / Anti-goals

**Goals**
- Toàn bộ data người dùng & content chuyển sang Mongo Atlas (database `proenglish`).
- Frontend services không import `@angular/fire/firestore`.
- Seed scripts & migration script chạy trên Mongo.
- Unit tests pass (cập nhật spy pattern từ Firestore → HttpClient/mock API).

**Non-goals**
- Không thay đổi Firebase Auth (login Google, UID, token).
- Không thay đổi UI/UX, routing, business logic SM-2.
- Không migrate dữ liệu Firestore production tự động trong scope này (cung cấp script one-time; chạy thủ công).

**Anti-goals**
- Không expose `MONGODB_URI` ra client.
- Không để 2 backend data song song (sau migration, Firestore chỉ còn auth-related? Firestore không còn dùng cho data).

## 3. Constraints

- Vercel serverless (Node 24.x), rootDirectory `web/`. Functions trong `web/api/`.
- Mongo driver `mongodb` ^7 (latest 7.9.0, engines `>=20.19.0`) — tương thích Node 24.x Vercel. Dùng singleton client cached trên global để tránh connection leak.
- Auth: Firebase ID token (RS256) verify bằng `jose` (đã có).
- Zero-cost ưu tiên: Mongo Atlas free tier (M0) đủ cho app nhỏ. Connection pooling qua singleton client trong function.
- CORS: Hub-embedded sub-apps gọi API cross-origin → endpoints set `Access-Control-Allow-Origin` theo whitelist `ALLOWED_HUB_ORIGINS` + `Vary: Origin`; preflight OPTIONS handled. Main app same-origin (Vercel) không cần CORS.
- Tests: Karma/Jasmine, spy pattern instance-level (vì module re-export non-configurable getters). Với HttpClient, dùng `HttpTestingController` hoặc spy service.

## 4. Architecture tổng quan

```
Angular (HttpClient)  --Bearer Firebase ID token-->  Vercel /api/*  --mongodb driver-->  Mongo Atlas
                                                          |
                                                          +-- verifyFirebaseToken (jose)  --> Firebase Auth (certs)
```

- Shared content (chunks/templates/scenarios) → GET public endpoints, cache localStorage TTL 24h.
- User data → endpoints yêu cầu Bearer token; `authenticate(req)` trả `{uid}`.

## 5. Mongo Schema

Database: `proenglish`. Collections:

| Collection | `_id` | Key fields | Index |
|---|---|---|---|
| `users` | uid (string) | displayName, photoURL, xp, rank, flashcardsStudied, gamesPlayed, bossWins, speakingSessions, streak, lastActiveDate, lastSpeakDate, createdAt, updatedAt | `_id` |
| `dictionary_entries` | auto | uid, word (lowercase), result (DictionaryResult), timestamp | unique (uid, word); (uid) |
| `user_vocabulary` | auto | uid, word, timestamp | unique (uid, word); (uid) |
| `phrase_progress` | uid (string) | uid, masteredChunks, masteredTemplates, reviews, streak{current,lastDay}, totalPoints, updatedAt | `_id` |
| `phrase_chunks` | chunk id (string) | (full PhraseChunk) | `_id` |
| `phrase_templates` | template id (string) | (full PhraseTemplate) | `_id` |
| `phrase_scenarios` | scenario id (string) or 'meta' | (Scenario) / {version} | `_id` |
| `dictionary_cache` | word (lowercase) | word, result (DictionaryResult), timestamp | `_id` |

Ghi chú: `serverTimestamp()` Firestore → dùng `new Date()` (ISO) ở server. Client cache dùng `Date.now()`.

## 6. API Endpoints

Tất cả handler Node (default export async function(req,res)), dùng `nodeJson`. Pattern giống `api/dictionary.js`.

**Shared content (public, no auth)**
- `GET /api/phrase-chunks` → `{ chunks: PhraseChunk[] }`
- `GET /api/phrase-templates` → `{ templates: PhraseTemplate[] }`
- `GET /api/phrase-scenarios` → `{ scenarios: Scenario[], version: number }` (meta doc included as version)

**Hub session (origin-gated, no Bearer)**
- `POST /api/hub/session` body `{uid,email?,name?,image?}` → `{token, expiresIn}`

**User profile (auth)**
- `GET /api/profile` → get-or-create profile (200)
- `POST /api/profile/xp` body `{ amount }` → increment xp + recompute rank
- `POST /api/profile/activity` body `{ type }` → increment field + streak logic

**Phrase progress (auth)**
- `GET /api/phrase-progress` → get-or-create
- `PUT /api/phrase-progress` body `{ progress }` → upsert full document

**Dictionary per-user (auth)**
- `GET /api/dictionary/entry?word=` → cached entry or 404
- `POST /api/dictionary/entry` body `{ word, result }` → upsert
- `GET /api/dictionary/saved?limit=` → saved words list (sorted desc timestamp)
- `GET /api/dictionary/personal` → personal word list
- `POST /api/dictionary/personal` body `{ word }` → add

**Shared dictionary cache (auth? originally no auth for read in Firestore rules allow read true for `dictionary`? Actually rules only specify phrase_* and users. `dictionary` collection not in rules → default deny. But code reads it when authenticated. Keep auth required to match.)**
- `GET /api/dictionary-cache` → all entries (auth)
- (write happens via `/api/dictionary/entry`? No — shared cache written by DictionaryAiService? Actually `dictionary` collection is written by? Search: only reads in dictionary-storage & dictionary-ai? dictionary-ai writes `users/{uid}/dictionary`. Shared `dictionary` collection read by dictionary-storage for vocab list. No writer in frontend except maybe seed. Keep GET only; writes via seed/migration.)

**Rate limiting:** reuse `checkRateLimit` per uid for mutating endpoints; reads có thể skip hoặc nhẹ.

## 7. Frontend refactor

- `app.config.ts`: bỏ `provideFirestore`, giữ `provideFirebaseApp` + `provideAuth`. Bỏ import firestore.
- Services:
  - `UserProfileService`: dùng `HttpClient` gọi `/api/profile`, `/api/profile/xp`, `/api/profile/activity`. Giữ BehaviorSubject profile$. Giữ `docFn`-style indirection? Đổi sang method injection để test spy. Có thể giữ interface `HttpClient` injection.
  - `PhraseProgressService`: dùng HttpClient gọi `/api/phrase-progress`. Giữ signal + localStorage merge logic (mergeLocal vẫn client-side, sau đó PUT merged).
  - `PhraseContentService`: GET `/api/phrase-chunks`, `/api/phrase-templates` với cache TTL.
  - `ScenarioService`: GET `/api/phrase-scenarios` với version check.
  - `DictionaryService`: GET/POST `/api/dictionary/*`.
  - `DictionaryAiService`: thay Firestore cache bằng `/api/dictionary/entry`.
  - `DictionaryStorageService`: GET `/api/dictionary-cache` (hoặc `/api/dictionary/saved`?). Giữ fallback localStorage.
- `firebase-token.ts`: giữ (buildAuthHeaders) — dùng cho /api calls.
- Xóa `@angular/fire/firestore` import; giữ `@angular/fire/auth`.

## 8. Auth

**Main app (Firebase Auth)** — unchanged:
- Firebase Auth Google popup, `AuthService.user$`, `authGuard`.
- Vercel `api/lib/auth.js` verify ID token (RS256, jose) → `{uid, source:'firebase'}`.

**Hub-embedded sub-apps (Hub auth)** — new path:
- Sub-app lấy identity từ Hub qua postMessage (`HubAuthService`) → `{uid, email, name, image}`.
- Sub-app gọi `POST /api/hub/session` với payload identity đó. Endpoint verify request `Origin` nằm trong `ALLOWED_HUB_ORIGINS` (env, comma-separated whitelist). Nếu hợp lệ → issue short-lived JWT (1h) signed với `HUB_JWT_SECRET` chứa `{uid, origin}`. Trả `{token}`.
- Sub-app lưu token (memory + sessionStorage) và gửi `Authorization: Bearer <hub-jwt>` cho data endpoints.
- `authenticate(req)` thử Firebase verify trước; nếu fail → thử Hub JWT verify (HMAC, HUB_JWT_SECRET). Trả `{uid, source:'hub'}` hoặc null.
- Data keyed theo uid string (Firebase uid hoặc Hub uid) trong cùng collection — không namespace vì mỗi collection đã có ngữ nghĩa riêng.

**Endpoints auth mới:**
- `POST /api/hub/session` body `{uid,email?,name?,image?}` → `{token, expiresIn}` (public nhưng origin-gated).
- (Optional) `POST /api/hub/refresh` → renew token.

**Env mới:** `HUB_JWT_SECRET`, `ALLOWED_HUB_ORIGINS`.

## 9. Seeding & Migration

- `scripts/seed-phrase-lab.ts`, `seed-phrase-scenarios.ts`: đổi sang `mongodb` driver, dùng `MONGODB_URI`. Upsert by `_id`.
- Migration script `scripts/migrate-firestore-to-mongo.mjs`: đọc Firestore (firebase-admin) → ghi Mongo. Chạy thủ công, idempotent (upsert by `_id`/compound key).
  - **Migrate (user data + dictionary đầy đủ):** `users`, `dictionary_entries`, `user_vocabulary`, `phrase_progress`, `dictionary_cache`.
  - **Re-seed (không migrate, seed lại từ seed data):** `phrase_chunks`, `phrase_templates`, `phrase_scenarios` (để đảm bảo data sạch & version mới).
- Chuyển đổi timestamp: Firestore `Timestamp` → `Date` (`.toDate()`); client code dùng `new Date(ts).getTime()` thay `.toMillis()`.
- Env: `MONGODB_URI`, `GOOGLE_APPLICATION_CREDENTIALS` (cho migration), `MONGODB_DB` (optional, default `proenglish`).

## 10. Testing

- Services dùng HttpClient → tests dùng `HttpTestingController` hoặc spy `HttpClient`. Cập nhật spec files.
- API functions: thêm test trong `api/lib/*.test.js` style (node --test) cho handler? Optional; ưu tiên service tests.
- Gates: `tsc --noEmit` EXIT 0; `ng test --watch=false`; `npm run build` EXIT 0; `npm run test:api`.

## 11. Phasing / Rollout

Phase 1: Infra + shared content
- Add `mongodb` dep, `MONGODB_URI` env.
- Create `api/lib/mongo.js` (singleton client + db helper).
- Endpoints: phrase-chunks, phrase-templates, phrase-scenarios.
- Refactor PhraseContentService, ScenarioService. Update tests.
- Update seed scripts. Seed Mongo.

Phase 2: User profile + phrase progress
- Endpoints: profile, phrase-progress.
- Refactor UserProfileService, PhraseProgressService. Update tests.

Phase 3: Dictionary
- Endpoints: dictionary/entry, saved, personal, dictionary-cache.
- Refactor DictionaryService, DictionaryAiService, DictionaryStorageService.

Phase 4: Migration + cleanup
- Migration script. Run on production data.
- Remove `@angular/fire/firestore` dep & unused imports. Remove firestore.rules/indexes (optional).
- Update AGENTS.md.

## 12. Risks & open questions

- Mongo Atlas free tier connection limits (max 500 connections) — singleton client per function instance mitigates; Vercel may create many instances. Monitor.
- Cold start latency for Mongo connection. Use cached client global.
- Data consistency: phrase progress merge logic stays client-side; concurrent tabs could overwrite. Acceptable for now (same as Firestore).
- `serverTimestamp` → `new Date()`; timestamp fields become Date objects in Mongo. Client code expecting `.toMillis()` (Firestore Timestamp) must change to `new Date(ts).getTime()`. Handle in DictionaryStorageService.

## 13. Success criteria

- `npm run build` passes.
- All unit tests pass.
- App runs locally with Mongo Atlas (dev env points to a dev DB).
- Profile/progress/dictionary persist and reload from Mongo.
- No Firestore SDK import in `web/src`.

---
*Design approved by user: Phương án A, giữ Firebase Auth.*