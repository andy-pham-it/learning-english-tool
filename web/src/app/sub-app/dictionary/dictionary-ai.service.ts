import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Auth } from '@angular/fire/auth';
import { firstValueFrom } from 'rxjs';
import { buildAuthHeaders } from '../../core/services/firebase-token';
import { DictionaryResult } from './models';

const SYSTEM_PROMPT = `You are a professional English-Vietnamese dictionary AI.
Given a word or phrase, return a strict JSON object with this exact structure:
{
  "word": "the requested word",
  "phonetic": "/ipa_pronunciation/",
  "entries": [
    {
      "partOfSpeech": "noun | verb | adjective | adverb | etc.",
      "definitions": [
        {
          "en": "English definition",
          "vi": "Vietnamese translation/definition",
          "example": "English example sentence",
          "exampleVi": "Vietnamese translation of example"
        }
      ]
    }
  ],
  "collocations": [
    {
      "phrase": "common phrase with this word",
      "meaning": "meaning of the phrase",
      "exampleEn": "example in English",
      "exampleVi": "example in Vietnamese"
    }
  ]
}
Rules:
1. Group multiple meanings by part of speech entries.
2. 1-3 definitions per entry, most common first.
3. 2-4 collocations if applicable.
4. Phonetic in IPA format.
5. Return ONLY the JSON object -- no markdown, no other text.
6. If the word doesn't exist, return { "error": "Word not found", "word": "the word" }`;

@Injectable({ providedIn: 'root' })
export class DictionaryAiService {
  private http = inject(HttpClient);
  private auth = inject(Auth);
  private cache = new Map<string, { data: DictionaryResult; cachedAt: number }>();
  private readonly CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

  async lookupWord(word: string): Promise<DictionaryResult> {
    const cached = this.cache.get(word);
    if (cached && Date.now() - cached.cachedAt < this.CACHE_TTL_MS) {
      return cached.data;
    }

    const user = this.auth.currentUser;
    const normalizedWord = word.trim().toLowerCase();

    // Check Mongo cache (per-user)
    if (user) {
      const headers = await buildAuthHeaders(this.auth);
      try {
        const mongoCached = await firstValueFrom(
          this.http.get<DictionaryResult>(`/api/dictionary/entry?word=${encodeURIComponent(normalizedWord)}`, { headers })
        );
        if (mongoCached && !mongoCached.error) {
          this.cache.set(word, { data: mongoCached, cachedAt: Date.now() });
          return mongoCached;
        }
      } catch {
        // miss
      }
    }

    // Call Vercel API (Gemini)
    const result = await this.callApi(word);

    this.cache.set(word, { data: result, cachedAt: Date.now() });

    // Save to Mongo
    if (!result.error && user) {
      const headers = await buildAuthHeaders(this.auth);
      await firstValueFrom(
        this.http.post('/api/dictionary/entry', { word: normalizedWord, result }, { headers })
      ).catch(() => undefined);
    }

    return result;
  }

  private async callApi(word: string): Promise<DictionaryResult> {
    try {
      const res = await fetch('/api/dictionary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ word }),
      });
      if (!res.ok) {
        const errText = await res.text();
        return { word, entries: [], collocations: [], error: `API error: ${res.status} - ${errText}` };
      }
      return await res.json();
    } catch (err) {
      return { word, entries: [], collocations: [], error: 'Failed to look up word. Please try again.' };
    }
  }
}