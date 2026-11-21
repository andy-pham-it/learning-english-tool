import { Injectable, inject } from '@angular/core';
import { Auth } from '@angular/fire/auth';

interface TokenRequest {
  type: 'proenglish:requestToken';
  requestId: string;
}

/**
 * Answers token requests from the ProEnglish browser extension's content
 * script. The script is injected into this same page, so the message must
 * come from this window and this origin. No refresh token is ever stored.
 */
@Injectable({ providedIn: 'root' })
export class ExtensionTokenBridgeService {
  private auth = inject(Auth);
  private started = false;

  start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;
    window.addEventListener('message', (event: MessageEvent) => {
      if (event.source !== window) return;
      if (event.origin !== window.location.origin) return;
      const data = event.data as Partial<TokenRequest> | null;
      if (!data || data.type !== 'proenglish:requestToken' || typeof data.requestId !== 'string') return;
      const requestId = data.requestId;
      void this.reply(requestId);
    });
  }

  private async reply(requestId: string): Promise<void> {
    let token: string | null = null;
    try {
      const user = this.auth.currentUser;
      if (user) token = await user.getIdToken();
    } catch {
      token = null;
    }
    window.postMessage(
      { type: 'proenglish:token', requestId, token },
      window.location.origin
    );
  }
}
