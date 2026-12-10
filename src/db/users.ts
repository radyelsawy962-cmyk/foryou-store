import crypto from 'node:crypto';
import { and, desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { adminInvitations, users } from './schema.ts';

export const INITIAL_ADMIN_EMAIL = (
  process.env.ADMIN_EMAIL || 'radyelsawy962@gmail.com'
).toLowerCase();

export function isOwnerEmail(email: string | null | undefined): boolean {
  return (email || '').toLowerCase() === INITIAL_ADMIN_EMAIL;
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

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string
) {
  try {
    const normalizedEmail = email.toLowerCase();
    const isInitialAdmin = isOwnerEmail(normalizedEmail);

    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existing.length > 0) {
      const current = existing[0];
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
        .where(eq(users.uid, uid))
        .returning();

      return {
        ...updated,
        isOwner: isInitialAdmin,
      };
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
      return {
        ...patched,
        isOwner: isInitialAdmin,
      };
    }

    return {
      ...created,
      isOwner: isInitialAdmin,
    };
  } catch (error) {
    console.error('Failed to sync user profile:', error);
    throw new Error('تعذر مزامنة بيانات المستخدم.', { cause: error });
  }
}

export async function getUserByUid(uid: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    const user = rows[0] ?? null;
    if (!user) return null;
    return {
      ...user,
      isOwner: isOwnerEmail(user.email),
    };
  } catch (error) {
    console.error('Failed to query user by uid:', error);
    throw new Error('تعذر جلب بيانات المستخدم.', { cause: error });
  }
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
