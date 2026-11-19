import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { PhraseContentService } from './phrase-content.service';
import { PhraseChunk, PhraseTemplate } from '../models/phrase.model';

describe('PhraseContentService', () => {
  let service: PhraseContentService;
  let httpMock: HttpTestingController;

  const chunk: PhraseChunk = { id: 'c1', domain: 'it', context: 'meeting', level: 'B2', english: 'take into consideration', vietnamese: 'x', phonetic: '/x/', role: 'linker', examples: [{ en: 'e', vi: 'v' }] };
  const template: PhraseTemplate = { id: 't1', domain: 'it', context: 'meeting', level: 'B2', english: 'e', vietnamese: 'v', structure: '{a}', slots: [{ name: 'a', role: null, options: ['x'] }], example: { en: 'e', vi: 'v' } };

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PhraseContentService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches from API when cache is empty and populates the cache', async () => {
    const p = service.loadAll();
    const chunkReq = httpMock.expectOne('/api/phrase-chunks');
    chunkReq.flush({ chunks: [chunk] });
    const templateReq = httpMock.expectOne('/api/phrase-templates');
    templateReq.flush({ templates: [template] });
    await p;

    expect(service.chunks()).toEqual([chunk]);
    expect(service.templates()).toEqual([template]);
    expect(service.domains()).toEqual(['it']);
    expect(localStorage.getItem('phrase_lab_chunks')).toBeTruthy();
  });

  it('uses the 24h cache and does not hit API on a fresh cache', async () => {
    localStorage.setItem('phrase_lab_chunks', JSON.stringify([{ id: 'c1' }]));
    localStorage.setItem('phrase_lab_chunks_ts', String(Date.now()));
    localStorage.setItem('phrase_lab_templates', JSON.stringify([{ id: 't1' }]));
    localStorage.setItem('phrase_lab_templates_ts', String(Date.now()));

    await service.loadAll();

    httpMock.expectNone('/api/phrase-chunks');
    httpMock.expectNone('/api/phrase-templates');
    expect(service.chunks()).toEqual([{ id: 'c1' }] as any);
    expect(service.templates()).toEqual([{ id: 't1' }] as any);
  });

  it('sets offline and keeps stale cache when API fails', async () => {
    localStorage.setItem('phrase_lab_chunks', JSON.stringify([{ id: 'c1' }]));
    localStorage.setItem('phrase_lab_chunks_ts', String(Date.now() - 25 * 60 * 60 * 1000)); // stale
    localStorage.setItem('phrase_lab_templates', JSON.stringify([{ id: 't1' }]));
    localStorage.setItem('phrase_lab_templates_ts', String(Date.now() - 25 * 60 * 60 * 1000));

    const p = service.loadAll();
    const chunkReq = httpMock.expectOne('/api/phrase-chunks');
    chunkReq.flush('err', { status: 500, statusText: 'Server Error' });
    const templateReq = httpMock.expectOne('/api/phrase-templates');
    templateReq.flush('err', { status: 500, statusText: 'Server Error' });
    await p;

    expect(service.offline()).toBeTrue();
    expect(service.chunks()).toEqual([{ id: 'c1' }] as any);
  });

  it('loadCollection resets offline(false) when serving a fresh cache', async () => {
    const key = 'phrase_lab_chunks';
    const tsKey = 'phrase_lab_chunks_ts';
    localStorage.setItem(key, JSON.stringify([{ id: 'c1' }]));
    localStorage.setItem(tsKey, String(Date.now()));
    service.offline.set(true);
    await service['loadCollection']('phrase_chunks', key, tsKey, () => undefined);
    expect(service.offline()).toBeFalse();
  });
});