import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { HubUser } from '../../sub-app/auth/hub-auth.service';

const TOKEN_KEY = 'hub_api_token';
const EXP_KEY = 'hub_api_token_exp';

@Injectable({ providedIn: 'root' })
export class HubApiTokenService {
  constructor(private http: HttpClient) {}

  async getToken(user: HubUser): Promise<string | null> {
    const cached = sessionStorage.getItem(TOKEN_KEY);
    const exp = Number(sessionStorage.getItem(EXP_KEY) || 0);
    if (cached && Date.now() < exp) return cached;

    try {
      const res = await firstValueFrom(
        this.http.post<{ token: string; expiresIn: number }>('/api/hub/session', {
          uid: user.id,
          email: user.email,
          name: user.name,
          image: user.image,
        })
      );
      if (!res?.token) return null;
      const expiresAt = Date.now() + (res.expiresIn ?? 3600) * 1000 - 30000;
      sessionStorage.setItem(TOKEN_KEY, res.token);
      sessionStorage.setItem(EXP_KEY, String(expiresAt));
      return res.token;
    } catch {
      return null;
    }
  }

  clear(): void {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EXP_KEY);
  }
}