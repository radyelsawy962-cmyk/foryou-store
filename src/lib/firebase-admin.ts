import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export interface VerifiedFirebaseToken {
  uid: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  [key: string]: unknown;
}

function resolveFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }

  const candidatePaths = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    new URL('../../firebase-applet-config.json', import.meta.url),
  ];

  for (const candidate of candidatePaths) {
    try {
      const raw = fs.readFileSync(candidate, 'utf8');
      const parsed = JSON.parse(raw) as { projectId?: string };
      if (parsed.projectId?.trim()) {
        return parsed.projectId.trim();
      }
    } catch {
      // Try next candidate path
    }
  }

  throw new Error('FIREBASE_PROJECT_ID or firebase-applet-config.json projectId is required.');
}

const FIREBASE_CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

function base64UrlToBuffer(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCerts.expiresAt) {
    return cachedCerts.certs;
  }

  const response = await fetch(FIREBASE_CERT_URL);
  if (!response.ok) {
    throw new Error(`Failed to fetch Google Firebase certs (${response.status})`);
  }

  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeSeconds = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  const certs = (await response.json()) as Record<string, string>;

  cachedCerts = {
    certs,
    expiresAt: now + Math.max(60, maxAgeSeconds) * 1000,
  };
  return certs;
}

async function verifyIdTokenWithGoogleCerts(
  token: string,
  projectId: string
): Promise<VerifiedFirebaseToken> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid Firebase ID token format.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid Firebase ID token header.');
  }

  let certs = await getGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await getGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Unknown Firebase signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValidSig = verifier.verify(certPem, base64UrlToBuffer(signatureB64));
  if (!isValidSig) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8')) as {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
    name?: string;
    [key: string]: unknown;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.iss !== expectedIssuer) {
    throw new Error('Invalid Firebase ID token issuer.');
  }
  if (payload.aud !== projectId) {
    throw new Error('Invalid Firebase ID token audience.');
  }
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Invalid Firebase ID token subject.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase ID token expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Invalid Firebase ID token issued-at time.');
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
    throw new Error('Invalid Firebase ID token auth_time.');
  }

  return {
    ...payload,
    uid: payload.sub,
  };
}

let lazyAdminVerifyPromise:
  | Promise<(token: string) => Promise<VerifiedFirebaseToken>>
  | null = null;
let adminLoadDisabled = false;

async function tryVerifyWithFirebaseAdmin(
  token: string,
  projectId: string
): Promise<VerifiedFirebaseToken | null> {
  if (adminLoadDisabled) return null;

  try {
    if (!lazyAdminVerifyPromise) {
      lazyAdminVerifyPromise = (async () => {
        const [{ initializeApp, getApps }, { getAuth }] = await Promise.all([
          import('firebase-admin/app'),
          import('firebase-admin/auth'),
        ]);
        if (!getApps().length) {
          initializeApp({ projectId });
        }
        const auth = getAuth();
        return async (idToken: string) => (await auth.verifyIdToken(idToken)) as VerifiedFirebaseToken;
      })();
    }

    const verifier = await lazyAdminVerifyPromise;
    return await verifier(token);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ERR_REQUIRE_ESM' || code === 'ERR_MODULE_NOT_FOUND') {
      adminLoadDisabled = true;
      lazyAdminVerifyPromise = null;
      return null;
    }
    throw err;
  }
}

export async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseToken> {
  const projectId = resolveFirebaseProjectId();
  const adminResult = await tryVerifyWithFirebaseAdmin(token, projectId);
  if (adminResult) {
    return adminResult;
  }
  return verifyIdTokenWithGoogleCerts(token, projectId);
}
