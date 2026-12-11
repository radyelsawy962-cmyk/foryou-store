import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser, getUserById } from '../db/users.ts';
import {
  isLocalSessionToken,
  verifyLocalSessionToken,
} from '../lib/local-auth.ts';

export interface AuthUserRecord {
  id: number;
  uid: string;
  platformCode: string | null;
  email: string;
  displayName: string | null;
  role: string;
  hasPassword?: boolean;
  isOwner: boolean;
  isBanned: boolean;
  bannedUntil: Date | null;
  banReason: string | null;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: AuthUserRecord;
}

export function formatBanErrorMessage(user: AuthUserRecord): string {
  const reasonPart = user.banReason ? ` — السبب: ${user.banReason}` : '';
  if (user.bannedUntil) {
    const untilText = new Intl.DateTimeFormat('ar-EG', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(user.bannedUntil));
    return `تم تعليق حسابك مؤقتاً حتى ${untilText}${reasonPart}`;
  }
  return `تم حظر حسابك بشكل دائم من استخدام المنصة${reasonPart}`;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'غير مصرح: يرجى تسجيل الدخول أولاً.' });
  }

  const token = authHeader.split('Bearer ')[1];

  if (isLocalSessionToken(token)) {
    let payload;
    try {
      payload = verifyLocalSessionToken(token);
    } catch {
      return res.status(401).json({ error: 'انتهت صلاحية الجلسة. يرجى تسجيل الدخول مجدداً.' });
    }

    try {
      const dbUser = await getUserById(payload.userId, payload.pwv);
      if (!dbUser) {
        return res.status(401).json({ error: 'الحساب غير موجود أو انتهت صلاحية الجلسة.' });
      }
      req.dbUser = dbUser;
      return next();
    } catch (error) {
      console.error('Database error while fetching local session user:', error);
      return res.status(500).json({
        error: 'تعذر الاتصال بالخادم حالياً. يرجى المحاولة مرة أخرى بعد قليل.',
      });
    }
  }

  let decodedToken: DecodedIdToken;
  try {
    decodedToken = await adminAuth.verifyIdToken(token);
    if (!decodedToken.email || decodedToken.email_verified !== true) {
      return res.status(401).json({ error: 'يرجى تأكيد البريد الإلكتروني للحساب أولاً.' });
    }
    req.firebaseUser = decodedToken;
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'انتهت صلاحية الجلسة أو الرمز غير صالح.' });
  }

  try {
    const dbUser = await getOrCreateUser(
      decodedToken.uid,
      decodedToken.email,
      decodedToken.name || undefined,
      { emailVerified: decodedToken.email_verified === true }
    );
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Database error while syncing user profile:', error);
    return res.status(500).json({
      error: 'تعذر حفظ بيانات الحساب حالياً. يرجى المحاولة مرة أخرى بعد قليل.',
    });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  const token = authHeader.split('Bearer ')[1];
  try {
    if (isLocalSessionToken(token)) {
      const payload = verifyLocalSessionToken(token);
      const dbUser = await getUserById(payload.userId, payload.pwv);
      if (dbUser) {
        req.dbUser = dbUser;
      }
    } else {
      const decodedToken = await adminAuth.verifyIdToken(token);
      if (decodedToken.email && decodedToken.email_verified === true) {
        req.firebaseUser = decodedToken;
        const dbUser = await getOrCreateUser(
          decodedToken.uid,
          decodedToken.email,
          decodedToken.name || undefined,
          { emailVerified: true }
        );
        req.dbUser = dbUser;
      }
    }
  } catch {
    // Proceed as guest if optional token is invalid/expired
  }
  next();
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  await requireAuth(req, res, async () => {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    if (req.dbUser.isBanned) {
      return res.status(403).json({ error: formatBanErrorMessage(req.dbUser) });
    }
    if (req.dbUser.role !== 'admin') {
      return res
        .status(403)
        .json({ error: 'صلاحيات غير كافية: هذه الصفحة مخصصة للمدير فقط.' });
    }
    next();
  });
};

export const requireOwner = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  await requireAdmin(req, res, async () => {
    if (!req.dbUser?.isOwner) {
      return res
        .status(403)
        .json({ error: 'هذا الإجراء متاح لمالك المنصة الرئيسي فقط.' });
    }
    next();
  });
};
