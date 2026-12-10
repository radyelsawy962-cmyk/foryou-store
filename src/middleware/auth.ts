import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUser } from '../db/users.ts';

export interface AuthUserRecord {
  id: number;
  uid: string;
  platformCode: string | null;
  email: string;
  displayName: string | null;
  role: string;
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
  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decodedToken;
    const dbUser = await getOrCreateUser(
      decodedToken.uid,
      decodedToken.email || '',
      decodedToken.name || undefined
    );
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return res.status(401).json({ error: 'انتهت صلاحية الجلسة أو الرمز غير صالح.' });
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
    const decodedToken = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decodedToken;
    const dbUser = await getOrCreateUser(
      decodedToken.uid,
      decodedToken.email || '',
      decodedToken.name || undefined
    );
    req.dbUser = dbUser;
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
