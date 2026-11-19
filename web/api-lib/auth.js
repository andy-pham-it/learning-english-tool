// Firebase ID-token verification for Vercel serverless functions.
// jose is ESM-only, so it is loaded via dynamic import: Vercel compiles
// Node functions to CommonJS, where a static import becomes a failing require().
import { verifyHubToken } from './hub-jwt.js';

let joseModule = null;
async function loadJose() {
  if (!joseModule) joseModule = await import('jose');
  return joseModule;
}

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'learning-english-tool';

const CERTS_URI =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const CERTS_TTL_MS = 60 * 60 * 1000; // Google rotates signing certs ~hourly

let certsCache = {}; // kid -> PEM certificate
let certsFetchedAt = 0;

async function refreshCerts() {
  const res = await fetch(CERTS_URI, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error('Failed to fetch Firebase signing certificates');
  }
  certsCache = await res.json(); // { kid: PEM-cert-string }
  certsFetchedAt = Date.now();
}

async function getKey(header) {
  if (!header.kid) throw new Error('ID token missing kid');
  if (!certsCache[header.kid]) {
    // Unknown/rotated key: force a refresh, bounded to misses.
    await refreshCerts();
  }
  const pem = certsCache[header.kid];
  if (!pem) throw new Error('Unknown Firebase signing key');
  const { importX509 } = await loadJose();
  return importX509(pem, 'RS256');
}

async function refreshCertsIfStale() {
  if (Date.now() - certsFetchedAt > CERTS_TTL_MS) {
    await refreshCerts();
  }
}

export async function verifyFirebaseToken(idToken) {
  await refreshCertsIfStale();
  const { jwtVerify } = await loadJose();
  const { payload } = await jwtVerify(idToken, getKey, {
    issuer: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
    audience: FIREBASE_PROJECT_ID,
    algorithms: ['RS256'],
  });
  if (!payload.sub) {
    throw new Error('ID token missing subject');
  }
  return { uid: payload.sub };
}

// Returns { uid, source } for a valid Bearer token, otherwise null.
export async function authenticate(req) {
  const header = req.headers.get?.('authorization') || req.headers['authorization'];
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  if (!token) return null;
  // 1. Try Firebase ID token.
  try {
    const fb = await verifyFirebaseToken(token);
    if (fb && fb.uid) return { uid: fb.uid, source: 'firebase' };
  } catch (err) {
    // fall through to Hub JWT
  }
  // 2. Try Hub JWT.
  const hub = await verifyHubToken(token);
  if (hub && hub.uid) return { uid: hub.uid, source: 'hub' };
  return null;
}
