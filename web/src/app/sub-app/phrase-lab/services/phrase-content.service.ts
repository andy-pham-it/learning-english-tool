import { Injectable, Signal, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { PhraseChunk, PhraseTemplate } from '../models/phrase.model';

const CHUNKS_KEY = 'phrase_lab_chunks';
const CHUNKS_TS = 'phrase_lab_chunks_ts';
const TEMPLATES_KEY = 'phrase_lab_templates';
const TEMPLATES_TS = 'phrase_lab_templates_ts';
const TTL_MS = 24 * 60 * 60 * 1000;

@Injectable({ providedIn: 'root' })
export class PhraseContentService {
  readonly chunks = signal<PhraseChunk[]>([]);
  readonly templates = signal<PhraseTemplate[]>([]);
  readonly loading = signal(false);
  readonly offline = signal(false);

  readonly domains: Signal<string[]> = computed(() =>
    [...new Set(this.chunks().map((c) => c.domain))].sort()
  );
  readonly contexts: Signal<string[]> = computed(() =>
    [...new Set(this.chunks().map((c) => c.context))].sort()
  );
  readonly levels: Signal<string[]> = computed(() =>
    [...new Set(this.chunks().map((c) => c.level))].sort()
  );

  constructor(private http: HttpClient) {}

  async loadAll(): Promise<void> {
    this.loading.set(true);
    await Promise.all([
      this.loadCollection<PhraseChunk>('phrase_chunks', CHUNKS_KEY, CHUNKS_TS, (v) => this.chunks.set(v)),
      this.loadCollection<PhraseTemplate>('phrase_templates', TEMPLATES_KEY, TEMPLATES_TS, (v) => this.templates.set(v)),
    ]);
    this.loading.set(false);
  }

  private readCache<T>(key: string): T[] | null {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T[];
    } catch {
      return null;
    }
  }

  private urlFor(name: string): string {
    if (name === 'phrase_chunks') return '/api/phrase-chunks';
    if (name === 'phrase_templates') return '/api/phrase-templates';
    return `/api/${name}`;
  }

  private extract<T>(name: string, res: any): T[] {
    if (name === 'phrase_chunks') return (res?.chunks ?? []) as T[];
    if (name === 'phrase_templates') return (res?.templates ?? []) as T[];
    return (Array.isArray(res) ? res : (res?.data ?? [])) as T[];
  }

  private async loadCollection<T>(
    name: string,
    key: string,
    tsKey: string,
    sink: (v: T[]) => void
  ): Promise<T[]> {
    const freshCache = this.readCache<T>(key);
    const ts = Number(localStorage.getItem(tsKey) ?? 0);
    if (freshCache && Date.now() - ts <= TTL_MS) {
      this.offline.set(false);
      sink(freshCache);
      return freshCache;
    }
    try {
      const res = await firstValueFrom(this.http.get<any>(this.urlFor(name)));
      const data = this.extract<T>(name, res);
      localStorage.setItem(key, JSON.stringify(data));
      localStorage.setItem(tsKey, String(Date.now()));
      this.offline.set(false);
      sink(data);
      return data;
    } catch {
      this.offline.set(true);
      const stale = this.readCache<T>(key);
      if (stale) sink(stale);
      return stale ?? [];
    }
  }
}