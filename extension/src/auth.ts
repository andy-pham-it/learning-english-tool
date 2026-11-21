import { API_BASE } from './api';

const STORE_KEY = 'proenglishToken';
const FRESH_MS = 50 * 60 * 1000;
const BRIDGE_REQUEST = 'proenglish:requestToken';

export function tokenIsFresh(ts: number): boolean {
  return Date.now() - ts < FRESH_MS;
}

/** Read a cached Firebase ID token, refreshing it through the web-app bridge when stale. */
export async function getToken(): Promise<string | null> {
  const stored = await chrome.storage.local.get(STORE_KEY);
  const entry = stored?.[STORE_KEY] as { token?: string; savedAt?: number } | undefined;
  if (entry?.token && typeof entry.savedAt === 'number' && tokenIsFresh(entry.savedAt)) {
    return entry.token;
  }
  const token = await requestTokenFromWebApp();
  if (token) {
    await chrome.storage.local.set({ [STORE_KEY]: { token, savedAt: Date.now() } });
    return token;
  }
  return null;
}

/** Ask a web-app tab (prefer active) to run the same-origin postMessage handshake. */
async function requestTokenFromWebApp(): Promise<string | null> {
  try {
    const tabs = await chrome.tabs.query({
      url: [`${API_BASE}/*`, 'http://localhost:4200/*'],
    });
    const candidates = tabs.filter((t) => t.id != null);
    const tab = candidates.find((t) => t.active) ?? candidates[0];
    if (!tab?.id) return null;
    const response = await chrome.tabs.sendMessage(tab.id, { type: BRIDGE_REQUEST }) as
      | { token?: string | null }
      | undefined;
    const token = response?.token;
    return typeof token === 'string' && token.length > 0 ? token : null;
  } catch {
    return null; // no web-app tab / content script → read-only mode
  }
}
