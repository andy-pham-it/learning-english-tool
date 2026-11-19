import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { Scenario } from '../models/scenario.model';

const SCENARIOS_KEY = 'phrase_lab_scenarios';
const SCENARIOS_TS = 'phrase_lab_scenarios_ts';
const SCENARIOS_VERSION = 'phrase_lab_scenarios_version';
const TTL_MS = 24 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class ScenarioService {
  readonly scenarios = signal<Scenario[]>([]);
  readonly loading = signal(false);
  readonly offline = signal(false);

  constructor(private http: HttpClient) {}

  async loadScenarios(): Promise<Scenario[]> {
    const cache = this.readCache<Scenario[]>(SCENARIOS_KEY);
    const ts = this.readNumber(SCENARIOS_TS);
    if (cache && ts !== null && Date.now() - ts <= TTL_MS) {
      this.offline.set(false);
      this.scenarios.set(cache);
      return cache;
    }
    this.loading.set(true);
    try {
      const res = await firstValueFrom(this.http.get<{ scenarios: Scenario[]; version: number }>('/api/phrase-scenarios'));
      const version = res?.version ?? 0;
      if (cache && this.readNumber(SCENARIOS_VERSION) === version) {
        this.offline.set(false);
        this.scenarios.set(cache);
        return cache;
      }
      const docs = res?.scenarios ?? [];
      localStorage.setItem(SCENARIOS_KEY, JSON.stringify(docs));
      localStorage.setItem(SCENARIOS_TS, String(Date.now()));
      localStorage.setItem(SCENARIOS_VERSION, String(version));
      this.offline.set(false);
      this.scenarios.set(docs);
      return docs;
    } catch {
      this.offline.set(true);
      if (cache) {
        this.scenarios.set(cache);
        return cache;
      }
      this.scenarios.set([]);
      return [];
    } finally {
      this.loading.set(false);
    }
  }

  private readCache<T>(key: string): T | null {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  private readNumber(key: string): number | null {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    const n = Number(raw);
    return Number.isNaN(n) ? null : n;
  }
}