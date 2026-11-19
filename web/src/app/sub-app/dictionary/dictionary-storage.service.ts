import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { HubAuthService } from '../auth/hub-auth.service';
import { HubApiTokenService } from '../../core/services/hub-api-token.service';
import { DictionaryResult, VocabItem } from './models';

const LS_VOCAB_KEY = 'dictionary_vocabulary';

@Injectable({ providedIn: 'root' })
export class DictionaryStorageService {
  private http = inject(HttpClient);
  private hubAuth = inject(HubAuthService);
  private hubApiToken = inject(HubApiTokenService);

  private _isAuthenticated = false;

  setAuthState(authed: boolean): void {
    this._isAuthenticated = authed;
    console.log('[dictionary-sub-app] storage.setAuthState(', authed, ')');
  }

  async getVocabulary(): Promise<Record<string, VocabItem>> {
    if (this._isAuthenticated) {
      try {
        const user = await this.hubAuth.requestUserInfo();
        if (user) {
          const token = await this.hubApiToken.getToken(user);
          const headers: Record<string, string> = {};
          if (token) headers['Authorization'] = `Bearer ${token}`;
          const res = (await firstValueFrom(
            this.http.get<any>('/api/dictionary/cache', { headers })
          )) as unknown as { entries: any[] };
          const vocab: Record<string, VocabItem> = {};
          for (const e of res?.entries ?? []) {
            const word = String(e.word || e._id || '').toLowerCase();
            if (!word) continue;
            const ts = e.timestamp;
            vocab[word] = {
              note: '',
              savedAt: ts ? new Date(ts).getTime() : Date.now(),
            };
          }
          console.log('[dictionary-sub-app] Mongo read OK —', Object.keys(vocab).length, 'words');
          return vocab;
        }
      } catch (err) {
        console.error('[dictionary-sub-app] Mongo read FAILED:', err);
      }
    } else {
      console.log('[dictionary-sub-app] not authenticated — skipping Mongo, using localStorage');
    }
    const local = this.loadLocal();
    console.log('[dictionary-sub-app] loaded', Object.keys(local).length, 'words from localStorage');
    return local;
  }

  async saveWord(word: string, note = '', result?: DictionaryResult): Promise<void> {
    const normalized = word.trim().toLowerCase();

    if (this._isAuthenticated) {
      const user = await this.hubAuth.requestUserInfo();
      if (user) {
        const token = await this.hubApiToken.getToken(user);
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;
        if (result) {
          await firstValueFrom(
            this.http.post('/api/dictionary/cache', { word: normalized, result }, { headers })
          ).catch((err) => console.error('[dictionary-sub-app] Mongo cache write FAILED:', err));
        }
      }
      // Mirror into localStorage for offline fallback.
      const vocab = await this.getVocabulary();
      vocab[normalized] = { note, savedAt: Date.now() };
      this.saveLocal(vocab);
      return;
    }

    const local = this.loadLocal();
    local[normalized] = { note, savedAt: Date.now() };
    this.saveLocal(local);
  }

  private loadLocal(): Record<string, VocabItem> {
    try {
      return JSON.parse(localStorage.getItem(LS_VOCAB_KEY) || '{}');
    } catch {
      return {};
    }
  }

  private saveLocal(vocab: Record<string, VocabItem>): void {
    try {
      localStorage.setItem(LS_VOCAB_KEY, JSON.stringify(vocab));
    } catch { /* localStorage full */ }
  }
}