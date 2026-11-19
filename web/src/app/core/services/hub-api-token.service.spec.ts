import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { HubApiTokenService } from './hub-api-token.service';
import type { HubUser } from '../../sub-app/auth/hub-auth.service';

describe('HubApiTokenService', () => {
  let service: HubApiTokenService;
  let httpMock: HttpTestingController;

  const user: HubUser = { id: 'hub-1', email: 'a@b.com', name: 'A', image: null };

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(HubApiTokenService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('calls /api/hub/session when no cached token', async () => {
    const p = service.getToken(user);
    const req = httpMock.expectOne('/api/hub/session');
    expect(req.request.body).toEqual({ uid: 'hub-1', email: 'a@b.com', name: 'A', image: null });
    req.flush({ token: 'tok-1', expiresIn: 3600 });
    const tok = await p;
    expect(tok).toBe('tok-1');
    expect(sessionStorage.getItem('hub_api_token')).toBe('tok-1');
  });

  it('reuses cached valid token', async () => {
    sessionStorage.setItem('hub_api_token', 'cached-tok');
    sessionStorage.setItem('hub_api_token_exp', String(Date.now() + 60000));
    const tok = await service.getToken(user);
    expect(tok).toBe('cached-tok');
    httpMock.expectNone('/api/hub/session');
  });

  it('refreshes expired token', async () => {
    sessionStorage.setItem('hub_api_token', 'old-tok');
    sessionStorage.setItem('hub_api_token_exp', String(Date.now() - 1000));
    const p = service.getToken(user);
    const req = httpMock.expectOne('/api/hub/session');
    req.flush({ token: 'new-tok', expiresIn: 3600 });
    const tok = await p;
    expect(tok).toBe('new-tok');
  });
});