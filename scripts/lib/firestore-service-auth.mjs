/**
 * Server-account authentication for CI operations that use Firestore REST.
 *
 * Set GOOGLE_APPLICATION_CREDENTIALS_JSON to the existing FIREBASE_SERVICE_ACCOUNT Actions
 * secret, or set GOOGLE_APPLICATION_CREDENTIALS to a service-account JSON file path. Unlike
 * anonymous Firebase Auth, this bypasses client rules only for trusted CI scripts and keeps the
 * account private from app users. Tokens are short lived and refreshed before expiry.
 */
import { readFile } from 'node:fs/promises';
import { createSign } from 'node:crypto';
import { installFirestoreAuthFetch } from '../../src/core/app-auth.js';

const TOKEN_URI = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/datastore';
let tokenState = null;
let pending = null;
let credentialsPromise = null;

function base64url(value) {
  return Buffer.from(value).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function loadCredentials() {
  if (!credentialsPromise) {
    credentialsPromise = (async () => {
      const inline = String(process.env.GOOGLE_APPLICATION_CREDENTIALS_JSON || '').trim();
      let json = inline;
      if (!json && process.env.GOOGLE_APPLICATION_CREDENTIALS) {
        json = await readFile(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8');
      }
      if (!json) throw new Error('FIREBASE_SERVICE_ACCOUNT is required for authenticated Firestore operations');
      const credentials = JSON.parse(json);
      if (typeof credentials.client_email !== 'string' || typeof credentials.private_key !== 'string') {
        throw new Error('The Firebase service account JSON is missing client_email or private_key');
      }
      return credentials;
    })();
  }
  return credentialsPromise;
}

async function createToken() {
  const credentials = await loadCredentials();
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64url(JSON.stringify({
    iss: credentials.client_email,
    scope: SCOPE,
    aud: TOKEN_URI,
    iat: now,
    exp: now + 3600
  }));
  const unsigned = `${header}.${claim}`;
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  const assertion = `${unsigned}.${base64url(signer.sign(credentials.private_key))}`;
  const response = await fetch(TOKEN_URI, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.access_token !== 'string') {
    throw new Error(`Service account token request failed: ${response.status} ${String(result.error_description || result.error || '').slice(0, 300)}`);
  }
  tokenState = { accessToken: result.access_token, expiresAt: Date.now() + Number(result.expires_in || 3600) * 1000 };
  return tokenState.accessToken;
}

async function getServiceAccessToken() {
  if (tokenState && Date.now() < tokenState.expiresAt - 5 * 60 * 1000) return tokenState.accessToken;
  if (!pending) pending = createToken().finally(() => { pending = null; });
  return pending;
}

if (process.env.FIRESTORE_SERVICE_AUTH !== '0' && typeof globalThis.fetch === 'function') {
  installFirestoreAuthFetch(globalThis, getServiceAccessToken);
}
