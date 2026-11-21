export const API_BASE = 'https://learning-english-tools.vercel.app';

function authHeaders(token?: string): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  return headers;
}

async function parse<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error(`API error ${res.status}`);
  return (await res.json()) as T;
}

export async function translateText(
  text: string,
  from?: string,
  to = 'vi'
): Promise<{ translation: string }> {
  const res = await fetch(`${API_BASE}/api/dictionary/translate`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify({ text, from, to }),
  });
  return parse<{ translation: string }>(res);
}

export async function defineWord(word: string, token: string): Promise<unknown> {
  const res = await fetch(`${API_BASE}/api/dictionary`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ word }),
  });
  return parse<unknown>(res);
}

export async function saveEntry(word: string, result: unknown, token: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/dictionary/entry`, {
    method: 'POST',
    headers: authHeaders(token),
    body: JSON.stringify({ word, result }),
  });
  await parse<unknown>(res);
}

export async function getCache(): Promise<{ entries: unknown[] }> {
  const res = await fetch(`${API_BASE}/api/dictionary/cache`);
  return parse<{ entries: unknown[] }>(res);
}
