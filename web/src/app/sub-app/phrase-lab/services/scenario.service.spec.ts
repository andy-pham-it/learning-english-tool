import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ScenarioService } from './scenario.service';
import type { Scenario } from '../models/scenario.model';

describe('ScenarioService', () => {
  let service: ScenarioService;
  let httpMock: HttpTestingController;

  const scenario = (id: string): Scenario => ({
    id,
    level: 'A2',
    context: 'meeting',
    title: 'T',
    turns: [{ speakerLine: 'Hi', answers: [{ ids: ['x'] }], replyLine: 'Ok' }],
  });

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(ScenarioService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetch scenarios khi cache rỗng và populate cache', async () => {
    const p = service.loadScenarios();
    const req = httpMock.expectOne('/api/phrase-scenarios');
    req.flush({ scenarios: [scenario('scn-1')], version: 1 });
    const result = await p;
    expect(result.map((s) => s.id)).toEqual(['scn-1']);
    expect(service.scenarios().map((s) => s.id)).toEqual(['scn-1']);
    expect(localStorage.getItem('phrase_lab_scenarios')).toContain('scn-1');
    expect(service.offline()).toBe(false);
  });

  it('loại doc meta khỏi danh sách scenario', async () => {
    const p = service.loadScenarios();
    const req = httpMock.expectOne('/api/phrase-scenarios');
    req.flush({ scenarios: [scenario('scn-1')], version: 1 });
    const result = await p;
    expect(result.map((s) => s.id)).not.toContain('meta');
  });

  it('dùng cache 24h, không gọi API trên fresh cache', async () => {
    localStorage.setItem('phrase_lab_scenarios', JSON.stringify([scenario('scn-1')]));
    localStorage.setItem('phrase_lab_scenarios_ts', String(Date.now()));
    localStorage.setItem('phrase_lab_scenarios_version', '1');
    const result = await service.loadScenarios();
    httpMock.expectNone('/api/phrase-scenarios');
    expect(result.map((s) => s.id)).toEqual(['scn-1']);
  });

  it('version lệch -> refetch (bỏ cache)', async () => {
    localStorage.setItem('phrase_lab_scenarios', JSON.stringify([scenario('scn-1')]));
    localStorage.setItem('phrase_lab_scenarios_ts', String(Date.now() - 25 * 60 * 60 * 1000)); // stale
    localStorage.setItem('phrase_lab_scenarios_version', '0');
    const p = service.loadScenarios();
    const req = httpMock.expectOne('/api/phrase-scenarios');
    req.flush({ scenarios: [scenario('scn-2')], version: 1 });
    const result = await p;
    expect(result.map((s) => s.id)).toEqual(['scn-2']);
  });

  it('offline + không có cache -> offline signal true, trả []', async () => {
    const p = service.loadScenarios();
    const req = httpMock.expectOne('/api/phrase-scenarios');
    req.flush('err', { status: 500, statusText: 'Server Error' });
    const result = await p;
    expect(service.offline()).toBe(true);
    expect(result).toEqual([]);
  });
});