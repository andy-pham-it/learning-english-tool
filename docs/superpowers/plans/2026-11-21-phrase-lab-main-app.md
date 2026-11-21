# Phrase Lab trong Main App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Expose the existing Phrase Lab sub-app as a normal `/phrase-lab` feature in the main app, reachable under a "Khác" nav menu, without duplicating code.

**Architecture:** Add one lazy route under `MainLayoutComponent` + `authGuard` that loads the existing `PhraseLabPageComponent` directly. Replace the `/minigames` tab in `BottomNavComponent` with a "Khác" disclosure containing `Phrases` (`/phrase-lab`) and `Minigames` (`/minigames`). Keep `/sub-app/phrase-lab` for The Hub. `PhraseProgressService` currently only uses the cloud API when a Hub user exists — add a Firebase-user path so progress syncs in the main app without changing Hub behavior.

**Tech Stack:** Angular 18 standalone, Router, RxJS, Tailwind, Jasmine/Karma.

**Spec:** `docs/superpowers/specs/2026-11-21-phrase-lab-main-app-design.md`

## Global Constraints
- Standalone components only; no NgModules.
- Every main-app route must be a child of `MainLayoutComponent` with `canActivate: [authGuard]`.
- Do not modify `web/src/app/sub-app/phrase-lab/**` EXCEPT `services/phrase-progress.service.ts` and its spec (Firebase standalone auth path).
- Do not change Hub behavior or route `/sub-app/phrase-lab` (Hub embed).
- Mobile-first: bottom-nav keeps 5 visible items (Vocabulary, Think, Dict, Khác, Exit).
- No new Vercel serverless functions.

## Review Focus
- Hub iframe must keep working: `/sub-app/phrase-lab` still loads outside `authGuard`.
- Logged-out user hitting `/phrase-lab` must be redirected to `/login` by `authGuard`.
- "Khác" menu must expose both Phrases and Minigames; Minigames must remain reachable.
- Nav active state must highlight "Khác" on both `/phrase-lab` and `/minigames`.
- Standalone Firebase user must get cloud progress sync (GET/PUT `/api/phrase-progress` with Firebase Bearer token), not localStorage.
- Hub iframe path must remain unchanged and still take precedence over Firebase.
- Seed data is absent on production; page may render empty — this is expected, not a regression. Test the GET/PUT contract, not seeded content.

---

### Task 1: Route + "Khác" nav menu

**Files:**
- Modify: `web/src/app/app.routes.ts`
- Modify: `web/src/app/core/layout/bottom-nav/bottom-nav.component.ts`
- Test: `web/src/app/core/layout/bottom-nav/bottom-nav.component.spec.ts`
- Create: `web/src/app/app.routes.spec.ts`

**Interfaces:**
- Consumes: `PhraseLabPageComponent` from `./sub-app/phrase-lab/pages/phrase-lab-page.component` (existing export).
- Produces: route `phrase-lab` in `routes[].children`; `BottomNavComponent.moreOpen: boolean`, `moreActive: boolean`, `toggleMore(): void`.

- [ ] **Step 0: Commit the approved design docs**

```bash
git add docs/superpowers/specs/2026-11-21-phrase-lab-main-app-design.md \
  docs/superpowers/plans/2026-11-21-phrase-lab-main-app.md
git commit -m "docs: phrase lab main app design and plan"
```

- [ ] **Step 1: Write failing tests for route and nav**

In `web/src/app/app.routes.spec.ts`:
```ts
import { routes } from './app.routes';
import { authGuard } from './core/guards/auth.guard';
import { MainLayoutComponent } from './core/layout/main-layout/main-layout.component';

describe('app routes', () => {
  it('exposes /phrase-lab as an auth-guarded main-app route', () => {
    const layout = routes.find(r => r.component === MainLayoutComponent);
    expect(layout).toBeDefined();
    expect(layout?.canActivate).toContain(authGuard);
    const child = layout?.children?.find(r => r.path === 'phrase-lab');
    expect(child).toBeDefined();
    expect(child?.loadComponent).toBeDefined();
  });

  it('still exposes /sub-app/phrase-lab outside the layout', () => {
    expect(routes.some(r => r.path === 'sub-app/phrase-lab')).toBeTrue();
  });
});
```

In `web/src/app/core/layout/bottom-nav/bottom-nav.component.spec.ts` add `import { Router } from '@angular/router';` and the tests:
```ts
it('exposes Phrases and Minigames through the Khác menu', () => {
  const el = fixture.nativeElement as HTMLElement;
  const moreBtn = Array.from(el.querySelectorAll('button'))
    .find(b => (b.textContent || '').includes('Khác'));
  expect(moreBtn).toBeDefined();
  moreBtn!.click();
  fixture.detectChanges();
  const links = Array.from(el.querySelectorAll('a'))
    .map(a => ({ text: a.textContent || '', href: a.getAttribute('href') }));
  expect(links.some(l => l.text.includes('Phrases') && l.href === '/phrase-lab')).toBeTrue();
  expect(links.some(l => l.text.includes('Minigames') && l.href === '/minigames')).toBeTrue();
});

it('marks the Khác menu active on phrase-lab and minigames', () => {
  const router = TestBed.inject(Router);
  const spy = spyOn(router, 'isActive').and.callFake((url: string) => url === '/phrase-lab');
  expect(fixture.componentInstance.moreActive).toBeTrue();
  spy.and.callFake((url: string) => url === '/minigames');
  expect(fixture.componentInstance.moreActive).toBeTrue();
  spy.and.returnValue(false);
  expect(fixture.componentInstance.moreActive).toBeFalse();
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd web && npm test -- --watch=false --browsers=ChromeHeadless`
Expected: FAIL — no `/phrase-lab` child route; no "Khác" button.

- [ ] **Step 3: Add the route**

In `web/src/app/app.routes.ts`, inside `MainLayoutComponent.children`, after `dictionary`:
```ts
{ path: 'phrase-lab', loadComponent: () => import('./sub-app/phrase-lab/pages/phrase-lab-page.component').then(m => m.PhraseLabPageComponent) },
```
Leave the top-level `sub-app/phrase-lab` route unchanged.

- [ ] **Step 4: Replace the Drills tab with a Khác menu**

In `web/src/app/core/layout/bottom-nav/bottom-nav.component.ts`:
- Add fields `moreOpen = false;` and getter `moreActive(): boolean { return this.router.isActive('/phrase-lab', false) || this.router.isActive('/minigames', false); }`.
- Add method `toggleMore(): void { this.moreOpen = !this.moreOpen; }`.
- Replace the `<a routerLink="/minigames" ...>...</a>` block with a `<button (click)="toggleMore()">` labelled **Khác**, with `[class.text-indigo-600]="moreActive"`, followed by a conditional sheet:
```html
<div *ngIf="moreOpen" class="absolute bottom-14 right-2 w-44 rounded-2xl bg-white/95 backdrop-blur-xl border border-slate-200 shadow-xl p-2 z-50">
  <a routerLink="/phrase-lab" (click)="moreOpen = false" class="block px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-600">Phrases</a>
  <a routerLink="/minigames" (click)="moreOpen = false" class="block px-3 py-2 rounded-xl text-sm font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-600">Minigames</a>
</div>
```
Keep the Exit button unchanged. Add `relative` to the nav's inner tab container so the sheet anchors correctly.

- [ ] **Step 5: Run tests to verify they pass**

Run: `cd web && npm test -- --watch=false --browsers=ChromeHeadless`
Expected: PASS (the pre-existing `AppComponent should render title` failure may remain — report it, do not fix).

- [ ] **Step 6: Commit**

```bash
git add web/src/app/app.routes.ts web/src/app/app.routes.spec.ts \
  web/src/app/core/layout/bottom-nav/bottom-nav.component.ts \
  web/src/app/core/layout/bottom-nav/bottom-nav.component.spec.ts
git commit -m "feat: expose phrase lab in main app under Khác menu"
```

### Task 2: Cloud progress for standalone Firebase user

**Files:**
- Modify: `web/src/app/sub-app/phrase-lab/services/phrase-progress.service.ts`
- Test: `web/src/app/sub-app/phrase-lab/services/phrase-progress.service.spec.ts`

**Interfaces:**
- Consumes: `Auth` from `@angular/fire/auth` (already injected as `@Optional() private auth`), `buildAuthHeaders(auth)` from `core/services/firebase-token.ts` (already used by `authedHeaders()`).
- Produces: `firebaseUid: string | null` internal field; `authed()` true when a Firebase user is present and Hub user is absent; `read()`/`write()` use `/api/phrase-progress` when `hubUserId || firebaseUid`.

- [ ] **Step 1: Write the failing test**

In `web/src/app/sub-app/phrase-lab/services/phrase-progress.service.spec.ts`, add `import { Auth } from '@angular/fire/auth';` and register a stub provider:
```ts
const firebaseAuth: { currentUser: any } = { currentUser: null };
// in TestBed providers:
{ provide: Auth, useValue: firebaseAuth },
// in beforeEach, before configureTestingModule:
firebaseAuth.currentUser = null;
```
Then add the test:
```ts
it('syncs progress through the API for a standalone Firebase user', async () => {
  firebaseAuth.currentUser = { uid: 'fb-uid', getIdToken: () => Promise.resolve('fb-token') };
  hubAuth.requestUserInfo.and.returnValue(Promise.resolve(null));
  const initPromise = service.init();
  await tick();
  httpMock.expectOne('/api/phrase-progress').flush({ progress: emptyCloud('fb-uid') });
  await initPromise;
  expect(service.authed()).toBeTrue();
  expect(service.uid()).toBe('fb-uid');

  const writePromise = service.markChunkLearned('c1');
  await tick();
  const req = httpMock.expectOne('/api/phrase-progress');
  expect(req.request.method).toBe('PUT');
  expect(req.request.headers.get('Authorization')).toBe('Bearer fb-token');
  expect(req.request.body.progress.uid).toBe('fb-uid');
  req.flush({ ok: true });
  await writePromise;
});
```
All pre-existing tests keep their localStorage behavior because `firebaseAuth.currentUser` is reset to `null` in `beforeEach`. Do not change them.

- [ ] **Step 2: Run the spec to verify it fails**

Run: `cd web && npm test -- --watch=false --browsers=ChromeHeadless --include=src/app/sub-app/phrase-lab/services/phrase-progress.service.spec.ts`
Expected: FAIL — `authed()` false and no `/api/phrase-progress` request occurs.

- [ ] **Step 3: Implement the Firebase path**

In `web/src/app/sub-app/phrase-lab/services/phrase-progress.service.ts`:
- Add field `private firebaseUid: string | null = null;`.
- In `init()`, after the Hub-user branch, when no Hub user: read `this.auth?.currentUser`; if present set `this.firebaseUid = user.uid`, `this.authed.set(true)`, `this.uid.set(user.uid)`.
- Change `emptyProgress()` uid to `this.hubUserId ?? this.firebaseUid ?? 'local'`.
- Change `read()` and `write()` conditions from `if (this.hubUserId)` to `if (this.hubUserId || this.firebaseUid)`.
- Leave `authedHeaders()` as-is: it already prefers Hub JWT, else uses `buildAuthHeaders(this.auth)`.

- [ ] **Step 4: Run the spec and the full suite**

Run: `cd web && npm test -- --watch=false --browsers=ChromeHeadless --include=src/app/sub-app/phrase-lab/services/phrase-progress.service.spec.ts`
Expected: PASS, including all pre-existing Hub-path tests.

Then run the full suite per Task 3 Step 2.

- [ ] **Step 5: Commit**

```bash
git add web/src/app/sub-app/phrase-lab/services/phrase-progress.service.ts \
  web/src/app/sub-app/phrase-lab/services/phrase-progress.service.spec.ts
git commit -m "fix(phrase-lab): cloud progress for standalone Firebase users"
```

### Task 3: Verify and deploy

**Files:** none (verification only)

- [ ] **Step 1: Typecheck and build**

Run: `cd web && npx tsc --noEmit && npm run build`
Expected: both EXIT 0.

- [ ] **Step 2: Full test suite**

Run: `cd web && npm test -- --watch=false --browsers=ChromeHeadless`
Expected: all new tests pass; only the pre-existing AppComponent title failure remains.

- [ ] **Step 3: Deploy to production**

Run: `vercel --prod --yes`
Expected: deployment status Ready, aliased to `https://learning-english-tools.vercel.app`.

- [ ] **Step 4: Smoke test the new route**

Run: `vercel curl /phrase-lab` and `vercel curl /sub-app/phrase-lab`
Expected: HTTP 200 for both (Angular SPA shell); Hub embed unaffected.
