import { issueHubToken } from '../lib/hub-jwt.js';
import { nodeJson } from '../lib/http.js';

function allowedOrigins() {
  return (process.env.ALLOWED_HUB_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function requestOrigin(req) {
  const raw =
    (typeof req.headers?.get === 'function' ? req.headers.get('origin') : null) ||
    req.headers?.origin ||
    (typeof req.headers?.get === 'function' ? req.headers.get('referer') : null) ||
    req.headers?.referer;
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return raw;
  }
}

function isAllowed(origin) {
  return !!origin && allowedOrigins().includes(origin);
}

export default async function handler(req, res) {
  const origin = requestOrigin(req);

  // CORS headers
  if (origin && isAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return nodeJson(res, 405, { error: 'Method Not Allowed' });
  }
  if (!isAllowed(origin)) {
    return nodeJson(res, 403, { error: 'Origin not allowed' });
  }
  const body = req.body || {};
  const uid = typeof body.uid === 'string' ? body.uid.trim() : '';
  if (!uid) {
    return nodeJson(res, 400, { error: 'uid is required' });
  }
  const token = issueHubToken({ uid, origin, email: body.email, name: body.name, image: body.image });
  return nodeJson(res, 200, { token, expiresIn: 3600 });
}