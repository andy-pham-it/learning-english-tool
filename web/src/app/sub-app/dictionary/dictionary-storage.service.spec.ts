import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DictionaryStorageService } from './dictionary-storage.service';
import { HubAuthService, type HubUser } from '../auth/hub-auth.service';
import { HubApiTokenService } from '../../core/services/hub-api-token.service';
import type { DictionaryResult } from './models';

describe('DictionaryStorageService', () => {
  let service: DictionaryStorageService;
  let httpMock: HttpTestingController;

  const user: HubUser = { id: 'hub-1', email: 'a@b.com', name: 'A', image: null };
  const result: DictionaryResult = {
    word: 'hello',
    phonetic: '/həˈloʊ/',
    entries: [],
    collocations: [],
  };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: HubAuthService, useValue: { requestUserInfo: () => Promise.resolve(user) } },
        { provide: HubApiTokenService, useValue: { getToken: () => Promise.resolve('tok-1') } },
      ],
    });
    service = TestBed.inject(DictionaryStorageService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('authenticated saveWord posts the definition to the shared Mongo cache', fakeAsync(() => {
    service.setAuthState(true);
    service.saveWord('Hello', '', result);
    tick();

    const post = httpMock.expectOne('/api/dictionary/cache');
    expect(post.request.method).toBe('POST');
    expect(post.request.headers.get('Authorization')).toBe('Bearer tok-1');
    expect(post.request.body).toEqual({ word: 'hello', result });
    post.flush({ ok: true });
    tick();

    const get = httpMock.expectOne('/api/dictionary/cache');
    expect(get.request.method).toBe('GET');
    get.flush({ entries: [] });
    tick();
  }));
});
