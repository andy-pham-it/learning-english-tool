import { API_BASE } from './api';

const BRIDGE_REQUEST = 'proenglish:requestToken';
const BRIDGE_TOKEN = 'proenglish:token';

const WEB_APP_ORIGINS = [API_BASE, 'http://localhost:4200'];

function isWebAppOrigin(origin: string): boolean {
  return WEB_APP_ORIGINS.some((app) => origin === app || origin.startsWith(app + ':'));
}

/** Ask the page (Angular bridge) for the Firebase ID token via a same-origin postMessage handshake. */
function requestTokenFromPage(): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !isWebAppOrigin(window.location.origin)) {
      resolve(null);
      return;
    }
    const requestId = crypto.randomUUID();
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window || !isWebAppOrigin(event.origin)) return;
      const data = event.data as { type?: string; requestId?: string; token?: string | null } | null;
      if (data?.type !== BRIDGE_TOKEN || data.requestId !== requestId) return;
      window.removeEventListener('message', onMessage);
      resolve(typeof data.token === 'string' && data.token ? data.token : null);
    };
    window.addEventListener('message', onMessage);
    window.postMessage({ type: BRIDGE_REQUEST, requestId }, window.location.origin);
    setTimeout(() => {
      window.removeEventListener('message', onMessage);
      resolve(null);
    }, 3000);
  });
}

// A content script injected only into the web-app origins. auth.ts asks us for
// a token over chrome.runtime messaging; we relay it to the page's bridge.
if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener(
    (message: { type?: string }, _sender: unknown, sendResponse: (r: { token?: string | null }) => void) => {
      if (message?.type !== BRIDGE_REQUEST) return false;
      void requestTokenFromPage().then((token) => sendResponse({ token }));
      return true; // keep the channel open for the async reply
    }
  );
}

export {};
