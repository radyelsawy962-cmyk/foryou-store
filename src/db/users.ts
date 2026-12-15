import crypto from 'node:crypto';
import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { adminInvitations, users } from './schema.ts';
import { ensureSeeded } from './seed.ts';
import {
  computePasswordVersion,
  hashPassword,
  verifyOwnerSetupSecret,
  verifyPassword,
  verifyPasswordVersion,
} from '../lib/local-auth.ts';

export const PRIMARY_OWNER_EMAIL = 'radyelsawy962@gmail.com';
export const INITIAL_ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL?.trim() || PRIMARY_OWNER_EMAIL
).toLowerCase();

export function isOwnerEmail(email: string | null | undefined): boolean {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return false;
  return normalized === PRIMARY_OWNER_EMAIL || normalized === INITIAL_ADMIN_EMAIL;
}

export class AuthActionError extends Error {
  statusCode: number;
  requiresOwnerCode?: boolean;

  constructor(message: string, statusCode = 400, requiresOwnerCode = false) {
    super(message);
    this.statusCode = statusCode;
    this.requiresOwnerCode = requiresOwnerCode;
  }
}

function toSafeUser(row: typeof users.$inferSelect) {
  const { passwordHash, ...rest } = row;
  return {
    ...rest,
    hasPassword: Boolean(passwordHash),
    isOwner: isOwnerEmail(row.email),
  };
}

export function normalizePlatformCodeInput(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '');
  if (!cleaned) return '';
  if (/^\d{5,8}$/.test(cleaned)) {
    return `FY-${cleaned}`;
  }
  return cleaned;
}

async function generateUniquePlatformCode(): Promise<string> {
  for (let attempt = 0; attempt < 15; attempt++) {
    const code = `FY-${crypto.randomInt(100000, 999999)}`;
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.platformCode, code))
      .limit(1);
    if (existing.length === 0) {
      return code;
    }
  }
  return `FY-${crypto.randomInt(1000000, 9999999)}`;
}

async function refreshExistingUserOnSignIn(
  current: typeof users.$inferSelect,
  email: string,
  displayName?: string,
  overrideUid?: string
) {
  const normalizedEmail = email.toLowerCase();
  const isInitialAdmin = isOwnerEmail(normalizedEmail);
  const nextRole = isInitialAdmin ? 'admin' : current.role;
  const needsCode = !current.platformCode;
  const platformCode = needsCode
    ? await generateUniquePlatformCode()
    : current.platformCode;

  const banExpired =
    current.isBanned &&
    current.bannedUntil !== null &&
    new Date(current.bannedUntil) <= new Date();

  const shouldClearBan = isInitialAdmin || banExpired;

  const [updated] = await db
    .update(users)
    .set({
      ...(overrideUid ? { uid: overrideUid } : {}),
      email: normalizedEmail,
      displayName: displayName ?? current.displayName,
      role: nextRole,
      platformCode,
      ...(shouldClearBan && current.isBanned
        ? {
            isBanned: false,
            bannedUntil: null,
            banReason: null,
            bannedByUserId: null,
          }
        : {}),
    })
    .where(eq(users.id, current.id))
    .returning();

  return toSafeUser(updated);
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string,
  options?: { emailVerified?: boolean }
) {
  try {
    await ensureSeeded();
    const normalizedEmail = email.trim().toLowerCase();
    const isVerified = options?.emailVerified === true;
    const isInitialAdmin = isVerified && isOwnerEmail(normalizedEmail);

    const existingByUid = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existingByUid.length > 0) {
      return refreshExistingUserOnSignIn(existingByUid[0], normalizedEmail, displayName);
    }

    if (normalizedEmail && isVerified) {
      const existingByEmail = await db
        .select()
        .from(users)
        .where(sql`lower(${users.email}) = ${normalizedEmail}`)
        .limit(1);

      if (existingByEmail.length > 0) {
        return refreshExistingUserOnSignIn(
          existingByEmail[0],
          normalizedEmail,
          displayName,
          uid
        );
      }
    }

    const platformCode = await generateUniquePlatformCode();

    const [created] = await db
      .insert(users)
      .values({
        uid,
        platformCode,
        email: normalizedEmail,
        displayName: displayName ?? null,
        role: isInitialAdmin ? 'admin' : 'customer',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          displayName: displayName ?? null,
          ...(isInitialAdmin ? { role: 'admin' } : {}),
        },
      })
      .returning();

    if (!created.platformCode) {
      const fallbackCode = await generateUniquePlatformCode();
      const [patched] = await db
        .update(users)
        .set({ platformCode: fallbackCode })
        .where(eq(users.id, created.id))
        .returning();
      return toSafeUser(patched);
    }

    return toSafeUser(created);
  } catch (error) {
    console.error('Failed to sync user profile:', error);
    throw new Error('تعذر مزامنة بيانات المستخدم.', { cause: error });
  }
}

export async function getUserByUid(uid: string) {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    const user = rows[0] ?? null;
    return user ? toSafeUser(user) : null;
  } catch (error) {
    console.error('Failed to query user by uid:', error);
    throw new Error('تعذر جلب بيانات المستخدم.', { cause: error });
  }
}

export async function getUserById(userId: number, expectedPwv?: string) {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    const user = rows[0] ?? null;
    if (!user) return null;

    if (user.passwordHash) {
      if (!expectedPwv || !verifyPasswordVersion(expectedPwv, user.passwordHash)) {
        return null;
      }
    } else if (expectedPwv) {
      return null;
    }

    const banExpired =
      user.isBanned &&
      user.bannedUntil !== null &&
      new Date(user.bannedUntil) <= new Date();
    const isInitialAdmin = isOwnerEmail(user.email);

    if ((isInitialAdmin || banExpired) && user.isBanned) {
      const [cleared] = await db
        .update(users)
        .set({
          isBanned: false,
          bannedUntil: null,
          banReason: null,
          bannedByUserId: null,
        })
        .where(eq(users.id, user.id))
        .returning();
      return toSafeUser(cleared);
    }

    return toSafeUser(user);
  } catch (error) {
    console.error('Failed to query user by id:', error);
    throw new Error('تعذر جلب بيانات المستخدم.', { cause: error });
  }
}

export async function getUserPasswordVersion(userId: number): Promise<string | undefined> {
  const [row] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return computePasswordVersion(row?.passwordHash);
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function registerLocalUser(input: {
  email: string;
  password: string;
  displayName?: string;
  ownerSetupCode?: string;
}) {
  await ensureSeeded();

  const normalizedEmail = input.email.trim().toLowerCase();
  const displayName = input.displayName?.trim() || normalizedEmail.split('@')[0];
  const password = input.password;

  if (!EMAIL_REGEX.test(normalizedEmail)) {
    throw new AuthActionError('يرجى إدخال بريد إلكتروني صحيح.', 400);
  }
  if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
    throw new AuthActionError('كلمة المرور يجب أن تكون 6 أحرف على الأقل.', 400);
  }

  const isInitialAdmin = isOwnerEmail(normalizedEmail);
  const existingRows = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${normalizedEmail}`)
    .limit(1);
  const existing = existingRows[0];

  if (existing && existing.passwordHash) {
    throw new AuthActionError('هذا البريد مسجل بالفعل. قم بتسجيل الدخول.', 409);
  }

  if (isInitialAdmin) {
    const setupCode = (input.ownerSetupCode || '').trim();
    if (!setupCode || !verifyOwnerSetupSecret(setupCode)) {
      throw new AuthActionError(
        'لتفعيل حساب الإدارة لأول مرة عبر البريد وكلمة المرور، يرجى إدخال رمز التحقق الخاص بالمالك.',
        403,
        true
      );
    }

    const passwordHash = hashPassword(password);
    if (existing) {
      const [updated] = await db
        .update(users)
        .set({
          passwordHash,
          displayName: existing.displayName || displayName,
          role: 'admin',
        })
        .where(eq(users.id, existing.id))
        .returning();
      return toSafeUser(updated);
    }

    const platformCode = await generateUniquePlatformCode();
    const uid = `local:${crypto.randomUUID()}`;
    const [created] = await db
      .insert(users)
      .values({
        uid,
        platformCode,
        email: normalizedEmail,
        displayName,
        passwordHash,
        role: 'admin',
      })
      .returning();
    return toSafeUser(created);
  }

  if (existing) {
    throw new AuthActionError(
      'هذا البريد مسجل بالفعل عبر Google. سجّل الدخول عبر Google ثم يمكنك إضافة كلمة مرور من صفحة حسابي.',
      409
    );
  }

  const passwordHash = hashPassword(password);
  const platformCode = await generateUniquePlatformCode();
  const uid = `local:${crypto.randomUUID()}`;
  const [created] = await db
    .insert(users)
    .values({
      uid,
      platformCode,
      email: normalizedEmail,
      displayName,
      passwordHash,
      role: 'customer',
    })
    .returning();

  return toSafeUser(created);
}

export async function loginLocalUser(input: {
  email: string;
  password: string;
}) {
  await ensureSeeded();

  const normalizedEmail = input.email.trim().toLowerCase();
  const password = input.password;

  if (!EMAIL_REGEX.test(normalizedEmail) || typeof password !== 'string' || !password) {
    throw new AuthActionError('يرجى إدخال البريد الإلكتروني وكلمة المرور.', 400);
  }

  const rows = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${normalizedEmail}`)
    .limit(1);
  const user = rows[0];

  if (!user) {
    throw new AuthActionError('البريد الإلكتروني غير مسجل. أنشئ حساباً جديداً أولاً.', 401);
  }

  if (!user.passwordHash) {
    if (isOwnerEmail(normalizedEmail)) {
      throw new AuthActionError(
        'لم يتم تعيين كلمة مرور لحساب المالك بعد. اضغط تبويب «حساب جديد» لتفعيل كلمة المرور.',
        401,
        true
      );
    }
    throw new AuthActionError(
      'هذا الحساب مسجل عبر Google ولا يملك كلمة مرور بعد. سجّل الدخول عبر Google.',
      401
    );
  }

  if (!verifyPassword(password, user.passwordHash)) {
    throw new AuthActionError('كلمة المرور غير صحيحة.', 401);
  }

  return refreshExistingUserOnSignIn(user, normalizedEmail);
}

export async function updateUserPassword(input: {
  userId: number;
  currentPassword?: string;
  newPassword: string;
  verifiedViaGoogle?: boolean;
}) {
  await ensureSeeded();
  if (
    typeof input.newPassword !== 'string' ||
    input.newPassword.length < 6 ||
    input.newPassword.length > 128
  ) {
    throw new AuthActionError('كلمة المرور الجديدة يجب أن تكون 6 أحرف على الأقل.', 400);
  }

  const rows = await db
    .select()
    .from(users)
    .where(eq(users.id, input.userId))
    .limit(1);
  const user = rows[0];
  if (!user) {
    throw new AuthActionError('الحساب غير موجود.', 404);
  }

  if (user.passwordHash && !input.verifiedViaGoogle) {
    if (!input.currentPassword || !verifyPassword(input.currentPassword, user.passwordHash)) {
      throw new AuthActionError('كلمة المرور الحالية غير صحيحة.', 400);
    }
  }

  const passwordHash = hashPassword(input.newPassword);
  const [updated] = await db
    .update(users)
    .set({ passwordHash })
    .where(eq(users.id, user.id))
    .returning();

  return toSafeUser(updated);
}

const TEMP_PASSWORD_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

function generateReadableTempPassword(length = 10): string {
  const chars: string[] = [];
  for (let i = 0; i < length; i++) {
    const idx = crypto.randomInt(0, TEMP_PASSWORD_CHARSET.length);
    chars.push(TEMP_PASSWORD_CHARSET[idx]);
  }
  return `FY-${chars.slice(0, 5).join('')}-${chars.slice(5).join('')}`;
}

export async function adminResetUserPassword(input: {
  actorUserId: number;
  actorIsOwner: boolean;
  targetUserId: number;
  newPassword?: string;
}) {
  await ensureSeeded();

  if (!Number.isInteger(input.targetUserId) || input.targetUserId <= 0) {
    throw new AuthActionError('معرف المستخدم غير صالح.', 400);
  }

  const [targetRow] = await db
    .select()
    .from(users)
    .where(eq(users.id, input.targetUserId))
    .limit(1);

  if (!targetRow) {
    throw new AuthActionError('لم يتم العثور على حساب العميل.', 404);
  }

  if (isOwnerEmail(targetRow.email)) {
    throw new AuthActionError('لا يمكن تغيير كلمة مرور مالك المنصة من قائمة العملاء.', 403);
  }

  if (targetRow.id === input.actorUserId) {
    throw new AuthActionError('لتغيير كلمة مرور حسابك الشخصي، استخدم صفحة «حسابي».', 400);
  }

  if (!input.actorIsOwner && targetRow.role === 'admin') {
    throw new AuthActionError('يمكن لمالك المنصة فقط إعادة تعيين كلمة مرور المديرين.', 403);
  }

  let plainTempPassword: string;
  if (typeof input.newPassword === 'string' && input.newPassword.trim().length > 0) {
    const trimmed = input.newPassword.trim();
    if (trimmed.length < 6 || trimmed.length > 128) {
      throw new AuthActionError('كلمة المرور المؤقتة يجب أن تكون 6 أحرف على الأقل (حتى 128 حرفاً).', 400);
    }
    plainTempPassword = trimmed;
  } else {
    plainTempPassword = generateReadableTempPassword(10);
  }

  const passwordHash = hashPassword(plainTempPassword);
  const [updated] = await db
    .update(users)
    .set({ passwordHash })
    .where(eq(users.id, targetRow.id))
    .returning();

  return {
    user: toSafeUser(updated),
    temporaryPassword: plainTempPassword,
  };
}


export async function getPendingAdminInvitationsForUser(targetUserId: number) {
  try {
    const rows = await db
      .select({
        id: adminInvitations.id,
        message: adminInvitations.message,
        status: adminInvitations.status,
        createdAt: adminInvitations.createdAt,
        inviterName: users.displayName,
        inviterPlatformCode: users.platformCode,
      })
      .from(adminInvitations)
      .innerJoin(users, eq(adminInvitations.inviterUserId, users.id))
      .where(
        and(
          eq(adminInvitations.targetUserId, targetUserId),
          eq(adminInvitations.status, 'pending')
        )
      )
      .orderBy(desc(adminInvitations.createdAt));

    return rows;
  } catch (error) {
    console.error('Failed to fetch pending invitations:', error);
    return [];
  }
}
