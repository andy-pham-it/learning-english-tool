import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Auth } from '@angular/fire/auth';
import { firstValueFrom } from 'rxjs';
import { buildAuthHeaders } from './firebase-token';

export interface DictionaryEntry {
  partOfSpeech: string;
  definitions: {
    en: string;
    vi: string;
    example: string;
    exampleVi: string;
  }[];
  synonyms: string[];
  antonyms: string[];
}

export interface DictionaryResult {
  word: string;
  phonetic: string;
  audioUrl?: string;
  entries: DictionaryEntry[];
  collocations?: {
    phrase: string;
    meaning: string;
    exampleEn: string;
    exampleVi: string;
  }[];
  error?: string;
}

@Injectable({
  providedIn: 'root'
})
export class DictionaryService {
  private http = inject(HttpClient);
  private auth = inject(Auth);
  private readonly apiUrl = '/api/dictionary';

  async lookup(word: string): Promise<DictionaryResult> {
    const normalizedWord = word.trim().toLowerCase();
    const user = this.auth.currentUser;

    // 1. Check per-user Mongo cache
    if (user) {
      const headers = await buildAuthHeaders(this.auth);
      try {
        const cached = await firstValueFrom(
          this.http.get<DictionaryResult>(`/api/dictionary/entry?word=${encodeURIComponent(normalizedWord)}`, { headers })
        );
        if (cached && !cached.error) {
          return cached;
        }
      } catch {
        // miss
      }
    }

    // 2. Call API (Gemini proxy)
    try {
      const headers = await buildAuthHeaders(this.auth);
      const result = await firstValueFrom(
        this.http.post<DictionaryResult>(this.apiUrl, { word: normalizedWord }, { headers })
      );

      // 3. Save to Mongo cache
      if (!result.error && user) {
        const headers2 = await buildAuthHeaders(this.auth);
        await firstValueFrom(
          this.http.post('/api/dictionary/entry', { word: normalizedWord, result }, { headers: headers2 })
        ).catch(() => undefined);
      }
      return result;
    } catch (apiErr) {
      console.error('[DictionaryService] Dictionary API call failed:', apiErr);
      return { word: normalizedWord, phonetic: '', entries: [], error: 'Could not fetch definition. Please try again.' } as DictionaryResult;
    }
  }

  async getCommunityWords(): Promise<any[]> {
    const user = this.auth.currentUser;
    if (!user) return [];
    const headers = await buildAuthHeaders(this.auth);
    try {
      const res = await firstValueFrom(
        this.http.get<{ entries: any[] }>('/api/dictionary/cache', { headers })
      );
      return res?.entries ?? [];
    } catch (err) {
      console.error('[DictionaryService] Error fetching community words:', err);
      return [];
    }
  }

  async getSavedWords(limitCount: number = 50): Promise<any[]> {
    const user = this.auth.currentUser;
    if (!user) return [];
    const headers = await buildAuthHeaders(this.auth);
    try {
      const res = await firstValueFrom(
        this.http.get<{ words: any[] }>(`/api/dictionary/saved?limit=${limitCount}`, { headers })
      );
      return res?.words ?? [];
    } catch (err) {
      console.error('[DictionaryService] Error fetching saved words:', err);
      return [];
    }
  }

  async getPersonalWords(): Promise<string[]> {
    const user = this.auth.currentUser;
    if (!user) return [];
    const headers = await buildAuthHeaders(this.auth);
    try {
      const res = await firstValueFrom(
        this.http.get<{ words: string[] }>('/api/dictionary/personal', { headers })
      );
      return (res?.words ?? []).map((w) => String(w).toLowerCase());
    } catch (err) {
      console.error('[DictionaryService] Error fetching personal words:', err);
      return [];
    }
  }

  async addToPersonal(word: string): Promise<void> {
    const user = this.auth.currentUser;
    if (!user) return;
    const normalizedWord = word.trim().toLowerCase();
    const headers = await buildAuthHeaders(this.auth);
    await firstValueFrom(
      this.http.post('/api/dictionary/personal', { word: normalizedWord }, { headers })
    ).catch(() => undefined);
  }

  async migrateOldHistory(): Promise<void> {
    // No-op after migration; kept for API compatibility.
    console.log('[Migration] migrateOldHistory is no longer needed (Mongo backend).');
  }
}