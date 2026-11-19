import { createHmac, timingSafeEqual } from 'node:crypto';

const ISSUER = 'proenglish-hub';
const AUDIENCE = 'proenglish-hub';
const TTL_SECONDS = 60 * 60;

function secret() {
  const s = process.env.HUB_JWT_SECRET;
  if (!s) throw new Error('HUB_JWT_SECRET is not configured.');
  return s;
}

function b64url(buf) {
  return Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  return Buffer.from(str.replace(/-/g, '+').replace(/_/g, '/') + pad, 'base64');
}

export function issueHubToken(payload, ttlSeconds = TTL_SECONDS) {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = {
    ...payload,
    iss: ISSUER,
    aud: AUDIENCE,
    iat: now,
    exp: now + ttlSeconds,
  };
  const header = { alg: 'HS256', typ: 'JWT' };
  const signingInput = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(fullPayload))}`;
  const sig = createHmac('sha256', secret()).update(signingInput).digest();
  return `${signingInput}.${b64url(sig)}`;
}

export async function verifyHubToken(token) {
  try {
    if (typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [h, p, s] = parts;
    const signingInput = `${h}.${p}`;
    const expected = createHmac('sha256', secret()).update(signingInput).digest();
    const actual = b64urlDecode(s);
    if (expected.length !== actual.length) return null;
    if (!timingSafeEqual(expected, actual)) return null;
    const payload = JSON.parse(b64urlDecode(p).toString('utf8'));
    if (payload.iss !== ISSUER || payload.aud !== AUDIENCE) return null;
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp < now) return null;
    if (typeof payload.iat === 'number' && payload.iat > now + 60) return null;
    return { uid: payload.uid, origin: payload.origin };
  } catch {
    return null;
  }
}