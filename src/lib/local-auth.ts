import crypto from 'node:crypto';

export interface LocalSessionPayload {
  typ: 'fy_local';
  sub: string;
  userId: number;
  email: string;
  pwv?: string;
  iat: number;
  exp: number;
}

const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function fromBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padding = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + padding, 'base64');
}

function sha256TimingSafeEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getSessionSigningKey(): string {
  const explicit = process.env.AUTH_SECRET?.trim();
  if (explicit) return explicit;
  const dbPass = process.env.SQL_PASSWORD || '';
  const dbHost = process.env.SQL_HOST?.trim() || '';
  const dbUser = process.env.SQL_USER?.trim() || '';
  if (!dbPass) {
    throw new Error('تعذر توقيع جلسة الدخول: كلمة مرور قاعدة البيانات غير مضبوطة.');
  }
  return crypto
    .createHmac('sha256', `fy_local_session_v1:${dbHost}:${dbUser}`)
    .update(dbPass)
    .digest('hex');
}

export function computePasswordVersion(passwordHash: string | null | undefined): string | undefined {
  if (!passwordHash) return undefined;
  return crypto
    .createHmac('sha256', getSessionSigningKey())
    .update(`pwv:${passwordHash}`)
    .digest('hex')
    .slice(0, 16);
}

export function verifyPasswordVersion(
  tokenPwv: string | undefined,
  currentPasswordHash: string | null | undefined
): boolean {
  if (!tokenPwv) return true;
  const expected = computePasswordVersion(currentPasswordHash);
  if (!expected) return false;
  return sha256TimingSafeEqual(tokenPwv, expected);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyOwnerSetupSecret(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed) return false;

  const adminPass = process.env.ADMIN_PASSWORD?.trim();
  const sqlPass = process.env.SQL_PASSWORD;
  const sqlAdminPass = process.env.SQL_ADMIN_PASSWORD;

  if (adminPass && sha256TimingSafeEqual(trimmed, adminPass)) {
    return true;
  }
  if (sqlPass && sha256TimingSafeEqual(trimmed, sqlPass)) {
    return true;
  }
  if (sqlAdminPass && sha256TimingSafeEqual(trimmed, sqlAdminPass)) {
    return true;
  }
  return false;
}

export function signLocalSessionToken(input: {
  uid: string;
  userId: number;
  email: string;
  pwv?: string;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'fy_local' }));
  const payload: LocalSessionPayload = {
    typ: 'fy_local',
    sub: input.uid,
    userId: input.userId,
    email: input.email,
    ...(input.pwv ? { pwv: input.pwv } : {}),
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const body = toBase64Url(JSON.stringify(payload));
  const data = `${header}.${body}`;
  const sig = toBase64Url(
    crypto.createHmac('sha256', getSessionSigningKey()).update(data).digest()
  );
  return `${data}.${sig}`;
}

export function isLocalSessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const header = JSON.parse(fromBase64Url(parts[0]).toString('utf8')) as {
      typ?: string;
    };
    return header?.typ === 'fy_local';
  } catch {
    return false;
  }
}

export function verifyLocalSessionToken(token: string): LocalSessionPayload {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('رمز الجلسة غير صالح.');
  }
  const [headerPart, bodyPart, sigPart] = parts;
  const data = `${headerPart}.${bodyPart}`;
  const expectedSig = toBase64Url(
    crypto.createHmac('sha256', getSessionSigningKey()).update(data).digest()
  );
  const sigBuf = Buffer.from(sigPart, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    throw new Error('توقيع الجلسة غير صالح.');
  }

  const payload = JSON.parse(fromBase64Url(bodyPart).toString('utf8')) as LocalSessionPayload;
  if (
    payload.typ !== 'fy_local' ||
    !Number.isInteger(payload.userId) ||
    typeof payload.sub !== 'string' ||
    typeof payload.exp !== 'number'
  ) {
    throw new Error('بيانات الجلسة غير صالحة.');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.exp <= nowSec) {
    throw new Error('انتهت صلاحية الجلسة.');
  }
  return payload;
}
