'use strict';

const project = process.env.GCLOUD_PROJECT || 'demo-moyeora';
const host = process.env.FIRESTORE_EMULATOR_HOST;
if (!host) throw new Error('FIRESTORE_EMULATOR_HOST is required for rule-test auth contexts.');
const documents = `http://${host}/v1/projects/${project}/databases/(default)/documents`;
const uid = 'registered-rules-test-user';

const b64url = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function mockRegisteredIdToken(userId = uid, email = '') {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url({ alg: 'none', typ: 'JWT' });
  const claims = b64url({
    iss: `https://securetoken.google.com/${project}`,
    aud: project,
    auth_time: now,
    user_id: userId,
    sub: userId,
    iat: now,
    exp: now + 3600,
    ...(email ? { email, email_verified: true } : {}),
    firebase: { sign_in_provider: 'password', identities: { email: email ? [email] : [] } }
  });
  return `${header}.${claims}.`;
}

async function ensureActiveTestAccount(userId = uid) {
  const response = await fetch(`${documents}/accountAccess/${userId}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { active: { booleanValue: true }, fullAccess: { booleanValue: true } } })
  });
  if (!response.ok) throw new Error(`Could not seed active emulator test account (${response.status}).`);
}

function authenticatedFetch(input, init = {}, userId = uid, { email = '' } = {}) {
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${mockRegisteredIdToken(userId, email)}`);
  return fetch(input, { ...init, headers });
}

module.exports = { ensureActiveTestAccount, authenticatedFetch };
