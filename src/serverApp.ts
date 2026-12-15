import dotenv from 'dotenv';
import express from 'express';
import {
  type AuthRequest,
  formatBanErrorMessage,
  optionalAuth,
  requireAdmin,
  requireAuth,
  requireOwner,
} from './middleware/auth.ts';
import {
  AuthActionError,
  adminResetUserPassword,
  getPendingAdminInvitationsForUser,
  getUserPasswordVersion,
  loginLocalUser,
  registerLocalUser,
  updateUserPassword,
} from './db/users.ts';
import { signLocalSessionToken } from './lib/local-auth.ts';
import {
  adminAdjustUserWalletBalance,
  adminDeleteVerifiedAppAccount,
  adminUpsertVerifiedAppAccount,
  applyUserBan,
  backfillUncostedOrdersFromCurrentRates,
  bulkUpdateAppsProfitMargins,
  cancelAdminInvitation,
  createAppFrame,
  createAppPackage,
  createCustomSection,
  createCustomSectionItem,
  createDepositMethod,
  createStoreApp,
  createStoreBanner,
  createSupportTicket,
  createTopUpOrder,
  createVipSpotlight,
  createWalletDepositRequest,
  deleteAppFrame,
  deleteAppPackage,
  deleteCustomSection,
  deleteCustomSectionItem,
  deleteDepositMethod,
  deleteStoreApp,
  deleteStoreBanner,
  deleteVipSpotlight,
  getAdminOverview,
  getCustomMusicAudioPayload,
  getCustomerWalletOverview,
  getPublicStorefront,
  listActiveAppsWithPackages,
  listMySupportTickets,
  listOrdersForUser,
  listUserNotifications,
  markUserNotificationsRead,
  recordAdminAuditLog,
  removeAdminMember,
  reorderStoreApp,
  replySupportTicket,
  respondToAdminInvitation,
  reviewWalletDepositRequest,
  sendAdminInvitation,
  trackOrderByNumber,
  updateAppCoinVault,
  updateAppFrame,
  updateAppPackage,
  updateAppProfitConfig,
  updateCustomSection,
  updateCustomSectionItem,
  updateDepositMethod,
  updateMainStoreSettings,
  updateOrderCostSnapshot,
  updateOrderStatus,
  updateStoreApp,
  updateStoreBanner,
  updateVipSpotlight,
  verifyTargetIdForApp,
} from './db/store.ts';
import {
  deleteSupplierProvider,
  dispatchOrderToSupplier,
  handleSupplierWebhook,
  listSafeSupplierProviders,
  syncOrderWithSupplier,
  testSupplierProviderBalance,
  upsertSupplierProvider,
} from './db/supplier.ts';

dotenv.config();

export const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use((req, res, next) => {
  if (req.url.startsWith('/.netlify/functions/api')) {
    req.url = req.url.replace(/^\/\.netlify\/functions\/api/, '/api') || '/api/health';
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  next();
});
app.use(
  express.json({
    limit: '10mb',
    verify: (req, _res, buf) => {
      (req as AuthRequest & { rawBody?: string }).rawBody = buf.toString('utf8');
    },
  })
);

function getClientIp(req: AuthRequest): string {
  const nfIp = req.headers['x-nf-client-connection-ip'];
  if (typeof nfIp === 'string' && nfIp.trim()) {
    return nfIp.trim();
  }
  if (Array.isArray(nfIp) && nfIp[0]?.trim()) {
    return nfIp[0].trim();
  }
  return req.ip || 'unknown';
}

function createRateLimiter(
  maxRequests: number,
  windowMs: number,
  keyExtractor?: (req: AuthRequest) => string
) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
    const key = keyExtractor ? keyExtractor(req) : getClientIp(req);
    const now = Date.now();
    const current = buckets.get(key);
    if (!current || now >= current.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      if (buckets.size > 5000) {
        for (const [k, v] of buckets) {
          if (now >= v.resetAt) buckets.delete(k);
        }
      }
      return next();
    }
    if (current.count >= maxRequests) {
      return res
        .status(429)
        .json({ error: 'طلبات كثيرة متتالية. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.' });
    }
    current.count += 1;
    return next();
  };
}

const publicLookupLimiter = createRateLimiter(30, 60_000);
const supportTicketLimiter = createRateLimiter(6, 10 * 60_000);
const authEndpointLimiter = createRateLimiter(20, 10 * 60_000);
const loginAccountLimiter = createRateLimiter(12, 15 * 60_000, (req) => {
  const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return rawEmail ? `acct:${rawEmail}` : `ip:${getClientIp(req)}`;
});
const mutationLimiter = createRateLimiter(30, 60_000);

function parsePositiveIntId(raw: unknown): number | null {
  const num = Number(raw);
  return Number.isInteger(num) && num > 0 ? num : null;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Register with Email + Password (works independently on Netlify & Supabase)
app.post('/api/auth/register', authEndpointLimiter, async (req, res) => {
  try {
    const { email, password, displayName, ownerSetupCode } = req.body ?? {};
    const user = await registerLocalUser({
      email: typeof email === 'string' ? email : '',
      password: typeof password === 'string' ? password : '',
      displayName: typeof displayName === 'string' ? displayName : undefined,
      ownerSetupCode: typeof ownerSetupCode === 'string' ? ownerSetupCode : undefined,
    });
    const pwv = await getUserPasswordVersion(user.id);
    const token = signLocalSessionToken({
      uid: user.uid,
      userId: user.id,
      email: user.email,
      pwv,
    });
    const pendingInvitations = user.isBanned
      ? []
      : await getPendingAdminInvitationsForUser(user.id);
    res.status(201).json({
      token,
      user: {
        ...user,
        pendingInvitations,
      },
    });
  } catch (error: unknown) {
    if (error instanceof AuthActionError) {
      return res.status(error.statusCode).json({
        error: error.message,
        ...(error.requiresOwnerCode ? { requiresOwnerCode: true } : {}),
      });
    }
    const msg = error instanceof Error ? error.message : 'تعذر إنشاء الحساب.';
    res.status(500).json({ error: msg });
  }
});

// Login with Email + Password (works independently on Netlify & Supabase)
app.post('/api/auth/login', authEndpointLimiter, loginAccountLimiter, async (req, res) => {
  try {
    const { email, password } = req.body ?? {};
    const user = await loginLocalUser({
      email: typeof email === 'string' ? email : '',
      password: typeof password === 'string' ? password : '',
    });
    const pwv = await getUserPasswordVersion(user.id);
    const token = signLocalSessionToken({
      uid: user.uid,
      userId: user.id,
      email: user.email,
      pwv,
    });
    const pendingInvitations = user.isBanned
      ? []
      : await getPendingAdminInvitationsForUser(user.id);
    res.json({
      token,
      user: {
        ...user,
        pendingInvitations,
      },
    });
  } catch (error: unknown) {
    if (error instanceof AuthActionError) {
      return res.status(error.statusCode).json({
        error: error.message,
        ...(error.requiresOwnerCode ? { requiresOwnerCode: true } : {}),
      });
    }
    const msg = error instanceof Error ? error.message : 'تعذر تسجيل الدخول.';
    res.status(500).json({ error: msg });
  }
});

// Set or update account password while signed in
app.post('/api/account/password', authEndpointLimiter, requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    if (req.dbUser.isBanned) {
      return res.status(403).json({ error: formatBanErrorMessage(req.dbUser) });
    }
    const { currentPassword, newPassword } = req.body ?? {};
    const updatedUser = await updateUserPassword({
      userId: req.dbUser.id,
      currentPassword: typeof currentPassword === 'string' ? currentPassword : undefined,
      newPassword: typeof newPassword === 'string' ? newPassword : '',
      verifiedViaGoogle: Boolean(req.firebaseUser),
    });
    const pwv = await getUserPasswordVersion(updatedUser.id);
    const refreshedToken = signLocalSessionToken({
      uid: updatedUser.uid,
      userId: updatedUser.id,
      email: updatedUser.email,
      pwv,
    });
    const pendingInvitations = updatedUser.isBanned
      ? []
      : await getPendingAdminInvitationsForUser(updatedUser.id);
    res.json({
      ok: true,
      token: refreshedToken,
      user: {
        ...updatedUser,
        pendingInvitations,
      },
    });
  } catch (error: unknown) {
    if (error instanceof AuthActionError) {
      return res.status(error.statusCode).json({ error: error.message });
    }
    const msg = error instanceof Error ? error.message : 'تعذر تحديث كلمة المرور.';
    res.status(500).json({ error: msg });
  }
});

// Current signed-in user profile, role & pending admin invitations
app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    const pendingInvitations = req.dbUser.isBanned
      ? []
      : await getPendingAdminInvitationsForUser(req.dbUser.id);
    res.json({
      user: {
        ...req.dbUser,
        pendingInvitations,
      },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحميل بيانات الحساب.';
    res.status(500).json({ error: msg });
  }
});

// Accept or decline an in-platform admin team invitation
app.post(
  '/api/account/invitations/:id/respond',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      if (!req.dbUser) {
        return res.status(401).json({ error: 'غير مصرح.' });
      }
      if (req.dbUser.isBanned) {
        return res.status(403).json({ error: formatBanErrorMessage(req.dbUser) });
      }
      const invitationId = parsePositiveIntId(req.params.id);
      const { action } = req.body ?? {};
      if (!invitationId || (action !== 'accept' && action !== 'decline')) {
        return res.status(400).json({ error: 'طلب الرد على الدعوة غير صالح.' });
      }
      const result = await respondToAdminInvitation({
        invitationId,
        userId: req.dbUser.id,
        action,
      });
      res.json(result);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'تعذر معالجة الدعوة.';
      res.status(400).json({ error: msg });
    }
  }
);

// Signed-in customer's own order history
app.get('/api/orders/my', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    const orders = await listOrdersForUser(req.dbUser.id);
    res.json({ orders });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر جلب الطلبات.';
    res.status(500).json({ error: msg });
  }
});

// Signed-in customer's wallet balance, deposits, and transaction ledger
app.get('/api/wallet/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    const wallet = await getCustomerWalletOverview(req.dbUser.id);
    res.json(wallet);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر جلب بيانات المحفظة.';
    res.status(500).json({ error: msg });
  }
});

// Signed-in user notifications
app.get('/api/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    const result = await listUserNotifications(req.dbUser.id);
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر جلب الإشعارات.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/notifications/read', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    const { id } = req.body ?? {};
    const parsedId =
      id !== undefined && Number.isInteger(Number(id)) ? Number(id) : undefined;
    const result = await markUserNotificationsRead(req.dbUser.id, parsedId);
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث الإشعارات.';
    res.status(400).json({ error: msg });
  }
});

// Support / Complaints inbox
app.post(
  '/api/support/tickets',
  supportTicketLimiter,
  optionalAuth,
  async (req: AuthRequest, res) => {
    try {
      if (req.dbUser?.isBanned) {
        return res.status(403).json({ error: formatBanErrorMessage(req.dbUser) });
      }
      const { senderName, senderContact, subject, orderNumber, message } =
        req.body ?? {};
      if (
        typeof senderName !== 'string' ||
        typeof senderContact !== 'string' ||
        typeof message !== 'string'
      ) {
        return res
          .status(400)
          .json({ error: 'يرجى استكمال الاسم ووسيلة التواصل وتفاصيل الرسالة.' });
      }
      const ticket = await createSupportTicket({
        userId: req.dbUser?.id ?? null,
        senderName,
        senderContact,
        subject: typeof subject === 'string' ? subject : undefined,
        orderNumber: typeof orderNumber === 'string' ? orderNumber : null,
        message,
      });
      res.status(201).json({ ticket });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'تعذر إرسال الرسالة.';
      res.status(400).json({ error: msg });
    }
  }
);

app.get('/api/support/my', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    const tickets = await listMySupportTickets(req.dbUser.id);
    res.json({ tickets });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر جلب الشكاوى والرسائل.';
    res.status(500).json({ error: msg });
  }
});

// Submit a new wallet deposit request
app.post('/api/wallet/deposits', mutationLimiter, requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    if (req.dbUser.isBanned) {
      return res.status(403).json({ error: formatBanErrorMessage(req.dbUser) });
    }

    const {
      method,
      amountCents,
      localAmountText,
      senderReference,
      receiptImageData,
      customerNote,
    } = req.body ?? {};

    if (
      typeof method !== 'string' ||
      typeof senderReference !== 'string' ||
      typeof receiptImageData !== 'string'
    ) {
      return res.status(400).json({ error: 'يرجى استكمال كافة بيانات الإيداع والإيصال.' });
    }

    const deposit = await createWalletDepositRequest({
      userId: req.dbUser.id,
      isAdmin: req.dbUser.role === 'admin' && !req.dbUser.isBanned,
      method,
      amountCents: Number(amountCents),
      localAmountText: typeof localAmountText === 'string' ? localAmountText : null,
      senderReference,
      receiptImageData,
      customerNote: typeof customerNote === 'string' ? customerNote : null,
    });

    res.status(201).json({ deposit });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إرسال طلب الإيداع.';
    res.status(400).json({ error: msg });
  }
});

// Public storefront catalog + banners + UI settings + frames + custom sections
app.get('/api/storefront', async (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const data = await getPublicStorefront();
    res.json(data);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحميل المتجر.';
    res.status(500).json({ error: msg });
  }
});

// Public custom storefront background audio stream
app.get('/api/storefront/music', async (req, res) => {
  try {
    const payload = await getCustomMusicAudioPayload();
    if (!payload) {
      return res.status(404).end();
    }

    const total = payload.buffer.length;
    const range = req.headers.range;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Disposition', 'inline');

    if (range) {
      const match = range.match(/^bytes=(\d*)-(\d*)$/);
      if (!match) {
        return res.status(416).end();
      }
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      if (start >= total || end >= total || start > end) {
        return res.status(416).end();
      }
      const chunk = payload.buffer.subarray(start, end + 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', String(chunk.length));
      res.setHeader('Content-Type', payload.mimeType);
      return res.send(chunk);
    }

    res.setHeader('Content-Length', String(total));
    res.setHeader('Content-Type', payload.mimeType);
    return res.send(payload.buffer);
  } catch (error) {
    console.error('Failed to stream storefront music:', error);
    return res.status(500).end();
  }
});

// Public catalog: active apps and their active packages
app.get('/api/apps', async (_req, res) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const data = await listActiveAppsWithPackages();
    res.json({ apps: data });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحميل التطبيقات.';
    res.status(500).json({ error: msg });
  }
});

// Public User ID format & account check for a given app (rate-limited)
app.post('/api/verify-id', publicLookupLimiter, async (req, res) => {
  try {
    const { appSlug, targetUserId } = req.body ?? {};
    if (typeof appSlug !== 'string' || typeof targetUserId !== 'string') {
      return res.status(400).json({ valid: false, message: 'بيانات التحقق غير مكتملة.' });
    }
    const result = await verifyTargetIdForApp(appSlug, targetUserId);
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'فشل التحقق من المعرف.';
    res.status(500).json({ valid: false, message: msg });
  }
});

// Create a top-up order (authenticated users paying from platform wallet only)
app.post('/api/orders', mutationLimiter, requireAuth, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    if (req.dbUser.isBanned) {
      return res.status(403).json({ error: formatBanErrorMessage(req.dbUser) });
    }
    const {
      appId,
      packageId,
      coinsAmount,
      targetUserId,
      targetAccountName,
      paymentMethod,
      receiptImageData,
      customerNote,
    } = req.body ?? {};

    const parsedAppId = Number(appId);
    const parsedCoinsAmount =
      coinsAmount !== undefined && coinsAmount !== null ? Number(coinsAmount) : null;
    const parsedPkgId =
      packageId !== undefined && packageId !== null ? Number(packageId) : null;

    if (
      !Number.isInteger(parsedAppId) ||
      (parsedCoinsAmount === null && parsedPkgId === null) ||
      (parsedCoinsAmount !== null && !Number.isInteger(parsedCoinsAmount)) ||
      (parsedPkgId !== null && !Number.isInteger(parsedPkgId)) ||
      typeof targetUserId !== 'string' ||
      typeof paymentMethod !== 'string'
    ) {
      return res.status(400).json({ error: 'يرجى استكمال كافة الحقول المطلوبة للطلب.' });
    }

    const order = await createTopUpOrder({
      userId: req.dbUser?.id ?? null,
      isAdmin: Boolean(req.dbUser?.role === 'admin' && !req.dbUser?.isBanned),
      appId: parsedAppId,
      packageId: parsedPkgId,
      coinsAmount: parsedCoinsAmount,
      targetUserId,
      targetAccountName:
        typeof targetAccountName === 'string' ? targetAccountName : null,
      paymentMethod,
      receiptImageData:
        typeof receiptImageData === 'string' ? receiptImageData : null,
      customerNote: typeof customerNote === 'string' ? customerNote : null,
    });

    res.status(201).json({ order });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إنشاء الطلب.';
    res.status(400).json({ error: msg });
  }
});

// Public order tracking by Order ID
app.get(
  '/api/orders/track/:orderNumber',
  publicLookupLimiter,
  optionalAuth,
  async (req: AuthRequest, res) => {
    try {
      const order = await trackOrderByNumber(req.params.orderNumber || '', {
        viewerUserId: req.dbUser?.id ?? null,
        viewerIsAdmin: Boolean(req.dbUser?.role === 'admin' && !req.dbUser?.isBanned),
      });
      if (!order) {
        return res
          .status(404)
          .json({ error: 'لم يتم العثور على طلب بهذا الرقم. تأكد من رقم الطلب.' });
      }
      res.json({ order });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'تعذر البحث عن الطلب.';
      res.status(500).json({ error: msg });
    }
  }
);

// Admin endpoints
app.get('/api/admin/overview', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const overview = await getAdminOverview(Boolean(req.dbUser?.isOwner));
    res.json(overview);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحميل لوحة الإدارة.';
    res.status(500).json({ error: msg });
  }
});

app.patch('/api/admin/orders/:id', requireAdmin, mutationLimiter, async (req: AuthRequest, res) => {
  try {
    const orderId = parsePositiveIntId(req.params.id);
    const { status, adminNote } = req.body ?? {};
    if (!orderId || typeof status !== 'string') {
      return res.status(400).json({ error: 'بيانات تحديث الطلب غير صالحة.' });
    }
    const updated = await updateOrderStatus(
      orderId,
      status,
      typeof adminNote === 'string' ? adminNote : undefined
    );
    if (req.dbUser) {
      void recordAdminAuditLog({
        actor: req.dbUser,
        actionType: 'order_status',
        targetType: 'order',
        targetId: updated.orderNumber,
        summaryAr: `تغيير حالة الطلب ${updated.orderNumber} (${updated.appNameSnapshot}) إلى "${status}"`,
        details: { status, priceCents: updated.priceCentsSnapshot },
      });
    }
    if (req.dbUser?.isOwner) {
      return res.json({ order: updated });
    }
    const { costCentsSnapshot: _c, profitCentsSnapshot: _p, ...safeOrder } = updated;
    res.json({ order: safeOrder });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث حالة الطلب.';
    res.status(400).json({ error: msg });
  }
});

// Apps CRUD + Auto-Sequential Reorder
app.post('/api/admin/apps/reorder', requireAdmin, async (req, res) => {
  try {
    const { appId, direction, orderedIds } = req.body ?? {};
    const updatedOrder = await reorderStoreApp({
      appId: Number.isInteger(Number(appId)) ? Number(appId) : undefined,
      direction: direction === 'up' || direction === 'down' ? direction : undefined,
      orderedIds: Array.isArray(orderedIds)
        ? orderedIds.map(Number).filter(Number.isInteger)
        : undefined,
    });
    res.json({ appsOrder: updatedOrder });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إعادة ترتيب التطبيقات.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/admin/apps', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const {
      name,
      nameAr,
      category,
      currencyUnit,
      descriptionAr,
      idHelperAr,
      imageUrl,
      rateCoins,
      ratePriceCents,
      minCoins,
      sortOrder,
    } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'اسم التطبيق مطلوب.' });
    }
    const created = await createStoreApp({
      name,
      nameAr: typeof nameAr === 'string' ? nameAr : undefined,
      category: category === 'voice' ? 'voice' : 'live',
      currencyUnit: typeof currencyUnit === 'string' ? currencyUnit : 'كوينز',
      descriptionAr: typeof descriptionAr === 'string' ? descriptionAr : '',
      idHelperAr: typeof idHelperAr === 'string' ? idHelperAr : '',
      imageUrl: typeof imageUrl === 'string' ? imageUrl : undefined,
      rateCoins: Number.isFinite(Number(rateCoins)) ? Number(rateCoins) : undefined,
      ratePriceCents: Number.isFinite(Number(ratePriceCents))
        ? Number(ratePriceCents)
        : undefined,
      minCoins: Number.isFinite(Number(minCoins)) ? Number(minCoins) : undefined,
      sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : undefined,
    });
    if (req.dbUser) {
      void recordAdminAuditLog({
        actor: req.dbUser,
        actionType: 'catalog_change',
        targetType: 'app',
        targetId: created.id,
        summaryAr: `إضافة تطبيق جديد: ${created.name} (${created.nameAr})`,
      });
    }
    res.status(201).json({ app: created });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إضافة التطبيق.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/admin/apps/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const appId = Number(req.params.id);
    if (!Number.isInteger(appId)) {
      return res.status(400).json({ error: 'معرف التطبيق غير صالح.' });
    }
    const updated = await updateStoreApp(appId, req.body ?? {});
    if (req.dbUser) {
      void recordAdminAuditLog({
        actor: req.dbUser,
        actionType: 'catalog_change',
        targetType: 'app',
        targetId: updated.id,
        summaryAr: `تعديل بيانات أو تسعير التطبيق: ${updated.name}`,
      });
    }
    res.json({ app: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث التطبيق.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/admin/apps/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const appId = Number(req.params.id);
    if (!Number.isInteger(appId)) {
      return res.status(400).json({ error: 'معرف التطبيق غير صالح.' });
    }
    const deleted = await deleteStoreApp(appId);
    if (req.dbUser) {
      void recordAdminAuditLog({
        actor: req.dbUser,
        actionType: 'catalog_change',
        targetType: 'app',
        targetId: appId,
        summaryAr: `حذف التطبيق: ${deleted.name}`,
      });
    }
    res.json({ app: deleted });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حذف التطبيق.';
    res.status(400).json({ error: msg });
  }
});

// App Icon Frames CRUD
app.post('/api/admin/frames', requireAdmin, async (req, res) => {
  try {
    const created = await createAppFrame(req.body ?? {});
    res.status(201).json({ frame: created });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إضافة الإطار.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/admin/frames/:id', requireAdmin, async (req, res) => {
  try {
    const frameId = Number(req.params.id);
    if (!Number.isInteger(frameId)) {
      return res.status(400).json({ error: 'معرف الإطار غير صالح.' });
    }
    const updated = await updateAppFrame(frameId, req.body ?? {});
    res.json({ frame: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث الإطار.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/admin/frames/:id', requireAdmin, async (req, res) => {
  try {
    const frameId = Number(req.params.id);
    if (!Number.isInteger(frameId)) {
      return res.status(400).json({ error: 'معرف الإطار غير صالح.' });
    }
    const deleted = await deleteAppFrame(frameId);
    res.json({ frame: deleted });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حذف الإطار.';
    res.status(400).json({ error: msg });
  }
});

// Custom Homepage Sections & Internal Items CRUD
app.post('/api/admin/sections', requireAdmin, async (req, res) => {
  try {
    const created = await createCustomSection(req.body ?? {});
    res.status(201).json({ section: created });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إنشاء القسم.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/admin/sections/:id', requireAdmin, async (req, res) => {
  try {
    const sectionId = Number(req.params.id);
    if (!Number.isInteger(sectionId)) {
      return res.status(400).json({ error: 'معرف القسم غير صالح.' });
    }
    const updated = await updateCustomSection(sectionId, req.body ?? {});
    res.json({ section: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث القسم.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/admin/sections/:id', requireAdmin, async (req, res) => {
  try {
    const sectionId = Number(req.params.id);
    if (!Number.isInteger(sectionId)) {
      return res.status(400).json({ error: 'معرف القسم غير صالح.' });
    }
    const deleted = await deleteCustomSection(sectionId);
    res.json({ section: deleted });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حذف القسم.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/admin/section-items', requireAdmin, async (req, res) => {
  try {
    const body = req.body ?? {};
    const parsedSectionId = parsePositiveIntId(body.sectionId);
    if (!parsedSectionId || typeof body.titleAr !== 'string') {
      return res.status(400).json({ error: 'يرجى تحديد القسم التابع له العنصر وعنوانه.' });
    }
    const created = await createCustomSectionItem({
      sectionId: parsedSectionId,
      titleAr: body.titleAr,
      subtitleAr: typeof body.subtitleAr === 'string' ? body.subtitleAr : undefined,
      badgeText: typeof body.badgeText === 'string' ? body.badgeText : undefined,
      priceText: typeof body.priceText === 'string' ? body.priceText : undefined,
      imageUrl: typeof body.imageUrl === 'string' ? body.imageUrl : undefined,
      targetType: typeof body.targetType === 'string' ? body.targetType : undefined,
      targetValue: typeof body.targetValue === 'string' ? body.targetValue : null,
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : undefined,
      sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : undefined,
    });
    res.status(201).json({ item: created });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إضافة العنصر.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/admin/section-items/:id', requireAdmin, async (req, res) => {
  try {
    const itemId = Number(req.params.id);
    if (!Number.isInteger(itemId)) {
      return res.status(400).json({ error: 'معرف العنصر غير صالح.' });
    }
    const updated = await updateCustomSectionItem(itemId, req.body ?? {});
    res.json({ item: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث العنصر.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/admin/section-items/:id', requireAdmin, async (req, res) => {
  try {
    const itemId = Number(req.params.id);
    if (!Number.isInteger(itemId)) {
      return res.status(400).json({ error: 'معرف العنصر غير صالح.' });
    }
    const deleted = await deleteCustomSectionItem(itemId);
    res.json({ item: deleted });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حذف العنصر.';
    res.status(400).json({ error: msg });
  }
});

// Admin Verified App Accounts Directory
app.post('/api/admin/verified-accounts', requireAdmin, async (req, res) => {
  try {
    const { appId, targetUserId, displayName, avatarUrl } = req.body ?? {};
    const parsedAppId = Number(appId);
    if (
      !Number.isInteger(parsedAppId) ||
      typeof targetUserId !== 'string' ||
      typeof displayName !== 'string'
    ) {
      return res
        .status(400)
        .json({ error: 'يرجى تحديد التطبيق وإدخال رقم المعرف واسم الشخص.' });
    }
    const saved = await adminUpsertVerifiedAppAccount({
      appId: parsedAppId,
      targetUserId,
      displayName,
      avatarUrl: typeof avatarUrl === 'string' ? avatarUrl : null,
    });
    res.status(201).json({ account: saved });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حفظ الحساب الموثق.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/admin/verified-accounts/:id', requireAdmin, async (req, res) => {
  try {
    const accountId = Number(req.params.id);
    if (!Number.isInteger(accountId)) {
      return res.status(400).json({ error: 'معرف السجل غير صالح.' });
    }
    const deleted = await adminDeleteVerifiedAppAccount(accountId);
    res.json({ account: deleted });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حذف الحساب الموثق.';
    res.status(400).json({ error: msg });
  }
});

// App Coin Vault / Stock Management
app.post('/api/admin/apps/:id/stock', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const appId = Number(req.params.id);
    if (!Number.isInteger(appId)) {
      return res.status(400).json({ error: 'معرف التطبيق غير صالح.' });
    }
    const { trackStock, mode, amount } = req.body ?? {};
    const updated = await updateAppCoinVault(appId, {
      trackStock: trackStock !== undefined ? Boolean(trackStock) : undefined,
      mode: mode === 'set' || mode === 'add' || mode === 'deduct' ? mode : undefined,
      amount: amount !== undefined ? Number(amount) : undefined,
    });
    if (req.dbUser) {
      void recordAdminAuditLog({
        actor: req.dbUser,
        actionType: 'catalog_change',
        targetType: 'app',
        targetId: updated.id,
        summaryAr: `تحديث مخزون الكوينز لتطبيق ${updated.name} (المتوفر: ${updated.coinStock})`,
      });
    }
    res.json({ app: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث مخزون الكوينز.';
    res.status(400).json({ error: msg });
  }
});

// Deposit Methods CRUD
app.post('/api/admin/deposit-methods', requireAdmin, async (req, res) => {
  try {
    const {
      nameAr,
      accountLabelAr,
      accountValue,
      instructionsAr,
      imageUrl,
      isActive,
      sortOrder,
    } = req.body ?? {};
    if (
      typeof nameAr !== 'string' ||
      typeof accountLabelAr !== 'string' ||
      typeof accountValue !== 'string'
    ) {
      return res.status(400).json({ error: 'يرجى استكمال بيانات طريقة الإيداع.' });
    }
    const created = await createDepositMethod({
      nameAr,
      accountLabelAr,
      accountValue,
      instructionsAr: typeof instructionsAr === 'string' ? instructionsAr : '',
      imageUrl: typeof imageUrl === 'string' ? imageUrl : undefined,
      isActive: isActive !== undefined ? Boolean(isActive) : true,
      sortOrder: Number.isFinite(Number(sortOrder)) ? Number(sortOrder) : undefined,
    });
    res.status(201).json({ depositMethod: created });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إضافة طريقة الإيداع.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/admin/deposit-methods/:id', requireAdmin, async (req, res) => {
  try {
    const methodId = Number(req.params.id);
    if (!Number.isInteger(methodId)) {
      return res.status(400).json({ error: 'معرف طريقة الإيداع غير صالح.' });
    }
    const updated = await updateDepositMethod(methodId, req.body ?? {});
    res.json({ depositMethod: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث طريقة الإيداع.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/admin/deposit-methods/:id', requireAdmin, async (req, res) => {
  try {
    const methodId = Number(req.params.id);
    if (!Number.isInteger(methodId)) {
      return res.status(400).json({ error: 'معرف طريقة الإيداع غير صالح.' });
    }
    const deleted = await deleteDepositMethod(methodId);
    res.json({ depositMethod: deleted });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حذف طريقة الإيداع.';
    res.status(400).json({ error: msg });
  }
});

// Packages CRUD
app.post('/api/admin/packages', requireAdmin, async (req, res) => {
  try {
    const { appId, title, coinsAmount, bonusCoins, priceCents, isPopular } =
      req.body ?? {};
    const parsedAppId = Number(appId);
    const parsedCoins = Number(coinsAmount);
    const parsedBonus = Number(bonusCoins || 0);
    const parsedPrice = Number(priceCents);

    if (
      !Number.isInteger(parsedAppId) ||
      typeof title !== 'string' ||
      !Number.isFinite(parsedCoins) ||
      !Number.isFinite(parsedPrice)
    ) {
      return res.status(400).json({ error: 'بيانات الباقة غير صالحة.' });
    }

    const created = await createAppPackage({
      appId: parsedAppId,
      title,
      coinsAmount: parsedCoins,
      bonusCoins: parsedBonus,
      priceCents: parsedPrice,
      isPopular: Boolean(isPopular),
    });
    res.status(201).json({ package: created });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إنشاء الباقة.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/admin/packages/:id', requireAdmin, async (req, res) => {
  try {
    const packageId = Number(req.params.id);
    if (!Number.isInteger(packageId)) {
      return res.status(400).json({ error: 'معرف الباقة غير صالح.' });
    }
    const updated = await updateAppPackage(packageId, req.body ?? {});
    res.json({ package: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث الباقة.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/admin/packages/:id', requireAdmin, async (req, res) => {
  try {
    const packageId = Number(req.params.id);
    if (!Number.isInteger(packageId)) {
      return res.status(400).json({ error: 'معرف الباقة غير صالح.' });
    }
    const deleted = await deleteAppPackage(packageId);
    res.json({ package: deleted });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حذف الباقة.';
    res.status(400).json({ error: msg });
  }
});

// Banners CRUD
app.post('/api/admin/banners', requireAdmin, async (req, res) => {
  try {
    const created = await createStoreBanner(req.body ?? {});
    res.status(201).json({ banner: created });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إضافة البنر.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/admin/banners/:id', requireAdmin, async (req, res) => {
  try {
    const bannerId = Number(req.params.id);
    if (!Number.isInteger(bannerId)) {
      return res.status(400).json({ error: 'معرف البنر غير صالح.' });
    }
    const updated = await updateStoreBanner(bannerId, req.body ?? {});
    res.json({ banner: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث البنر.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/admin/banners/:id', requireAdmin, async (req, res) => {
  try {
    const bannerId = Number(req.params.id);
    if (!Number.isInteger(bannerId)) {
      return res.status(400).json({ error: 'معرف البنر غير صالح.' });
    }
    const deleted = await deleteStoreBanner(bannerId);
    res.json({ banner: deleted });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حذف البنر.';
    res.status(400).json({ error: msg });
  }
});

// Storefront UI, Frames, WhatsApp & Deposit Settings
app.patch('/api/admin/settings', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const updated = await updateMainStoreSettings(req.body ?? {});
    if (req.dbUser) {
      void recordAdminAuditLog({
        actor: req.dbUser,
        actionType: 'settings_change',
        targetType: 'settings',
        targetId: 'main',
        summaryAr: 'تحديث إعدادات المتجر والواجهة أو الصيانة',
      });
    }
    res.json({ settings: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث إعدادات الواجهة.';
    res.status(400).json({ error: msg });
  }
});

// User Ban / Unban management
app.post('/api/admin/users/ban', requireAdmin, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    const { targetUserId, platformCode, duration, reason } = req.body ?? {};
    if (typeof duration !== 'string') {
      return res.status(400).json({ error: 'يرجى تحديد مدة الحظر.' });
    }
    const updated = await applyUserBan({
      actorUserId: req.dbUser.id,
      actorIsOwner: req.dbUser.isOwner,
      targetUserId: Number.isInteger(Number(targetUserId))
        ? Number(targetUserId)
        : undefined,
      platformCode: typeof platformCode === 'string' ? platformCode : undefined,
      duration,
      reason: typeof reason === 'string' ? reason : undefined,
    });
    void recordAdminAuditLog({
      actor: req.dbUser,
      actionType: 'user_ban',
      targetType: 'user',
      targetId: updated.platformCode || updated.id,
      summaryAr:
        duration === 'unban'
          ? `فك حظر الحساب ${updated.platformCode || updated.email}`
          : `حظر الحساب ${updated.platformCode || updated.email} (المدة: ${duration})`,
      details: reason ? { reason } : null,
    });
    res.json({ user: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث حالة الحظر.';
    res.status(400).json({ error: msg });
  }
});

// Admin approve/reject wallet deposit request
app.patch('/api/admin/deposits/:id', requireAdmin, mutationLimiter, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    const depositId = parsePositiveIntId(req.params.id);
    const { action, adminNote } = req.body ?? {};
    if (!depositId || (action !== 'approve' && action !== 'reject')) {
      return res.status(400).json({ error: 'طلب مراجعة الإيداع غير صالح.' });
    }
    const deposit = await reviewWalletDepositRequest({
      depositId,
      actorUserId: req.dbUser.id,
      action,
      adminNote: typeof adminNote === 'string' ? adminNote : null,
    });
    void recordAdminAuditLog({
      actor: req.dbUser,
      actionType: 'deposit_review',
      targetType: 'deposit',
      targetId: deposit.depositNumber,
      summaryAr: `${action === 'approve' ? 'قبول' : 'رفض'} طلب إيداع ${deposit.depositNumber} بقيمة $${(deposit.amountCents / 100).toFixed(2)}`,
      details: { action, amountCents: deposit.amountCents },
    });
    res.json({ deposit });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر مراجعة طلب الإيداع.';
    res.status(400).json({ error: msg });
  }
});

// Admin manual wallet balance credit/debit
app.post('/api/admin/users/wallet', requireAdmin, mutationLimiter, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    const { targetUserId, platformCode, action, amountCents, reason } = req.body ?? {};
    if (action !== 'credit' && action !== 'debit') {
      return res.status(400).json({ error: 'نوع العملية غير صالح.' });
    }
    const parsedTargetId = parsePositiveIntId(targetUserId);
    const updated = await adminAdjustUserWalletBalance({
      actorUserId: req.dbUser.id,
      actorIsOwner: req.dbUser.isOwner,
      actorPlatformCode: req.dbUser.platformCode,
      targetUserId: parsedTargetId ?? undefined,
      platformCode: typeof platformCode === 'string' ? platformCode : undefined,
      action,
      amountCents: Number(amountCents),
      reason: typeof reason === 'string' ? reason : undefined,
    });
    void recordAdminAuditLog({
      actor: req.dbUser,
      actionType: 'wallet_adjust',
      targetType: 'user',
      targetId: updated.platformCode || updated.id,
      summaryAr: `${action === 'credit' ? 'إضافة رصيد +' : 'خصم رصيد -'}$${(Number(amountCents) / 100).toFixed(2)} لحساب ${updated.platformCode || updated.email}`,
      details: { action, amountCents: Number(amountCents), reason: reason || null },
    });
    res.json({ user: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تعديل رصيد المحفظة.';
    res.status(400).json({ error: msg });
  }
});

// Admin issue temporary password for customer recovery (returns temporaryPassword once, never stores plaintext)
app.post(
  '/api/admin/users/:id/password',
  requireAdmin,
  mutationLimiter,
  async (req: AuthRequest, res) => {
    try {
      if (!req.dbUser) {
        return res.status(401).json({ error: 'غير مصرح.' });
      }
      const targetUserId = Number(req.params.id);
      if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
        return res.status(400).json({ error: 'معرف العميل غير صالح.' });
      }
      const { newPassword } = req.body ?? {};
      const result = await adminResetUserPassword({
        actorUserId: req.dbUser.id,
        actorIsOwner: req.dbUser.isOwner,
        targetUserId,
        newPassword: typeof newPassword === 'string' ? newPassword : undefined,
      });
      void recordAdminAuditLog({
        actor: req.dbUser,
        actionType: 'password_reset',
        targetType: 'user',
        targetId: result.user.platformCode || targetUserId,
        summaryAr: `إصدار كلمة مرور مؤقتة للعميل ${result.user.platformCode || result.user.email}`,
      });
      res.json({
        ok: true,
        user: result.user,
        temporaryPassword: result.temporaryPassword,
      });
    } catch (error: unknown) {
      if (error instanceof AuthActionError) {
        return res.status(error.statusCode).json({ error: error.message });
      }
      const msg =
        error instanceof Error ? error.message : 'تعذر تعيين كلمة مرور مؤقتة للعميل.';
      res.status(400).json({ error: msg });
    }
  }
);

// Owner-only Admin Team management
app.post('/api/admin/team/invite', requireOwner, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    const { platformCode, message } = req.body ?? {};
    if (typeof platformCode !== 'string' || !platformCode.trim()) {
      return res.status(400).json({ error: 'يرجى إدخال معرف المستخدم (ID) في المنصة.' });
    }
    const invitation = await sendAdminInvitation({
      inviterUserId: req.dbUser.id,
      platformCode,
      message: typeof message === 'string' ? message : undefined,
    });
    res.status(201).json({ invitation });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إرسال دعوة الإدارة.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/admin/team/invitations/:id', requireOwner, async (req, res) => {
  try {
    const invitationId = Number(req.params.id);
    if (!Number.isInteger(invitationId)) {
      return res.status(400).json({ error: 'معرف الدعوة غير صالح.' });
    }
    const cancelled = await cancelAdminInvitation(invitationId);
    res.json({ invitation: cancelled });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إلغاء الدعوة.';
    res.status(400).json({ error: msg });
  }
});

app.delete(
  '/api/admin/team/members/:id',
  requireOwner,
  async (req: AuthRequest, res) => {
    try {
      if (!req.dbUser) {
        return res.status(401).json({ error: 'غير مصرح.' });
      }
      const targetUserId = Number(req.params.id);
      if (!Number.isInteger(targetUserId)) {
        return res.status(400).json({ error: 'معرف العضو غير صالح.' });
      }
      const updated = await removeAdminMember(targetUserId, req.dbUser.id);
      res.json({ user: updated });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'تعذر سحب صلاحية الإدارة.';
      res.status(400).json({ error: msg });
    }
  }
);

app.patch('/api/admin/support/:id', requireAdmin, async (req: AuthRequest, res) => {
  try {
    if (!req.dbUser) {
      return res.status(401).json({ error: 'غير مصرح.' });
    }
    const ticketId = Number(req.params.id);
    const { status, adminReply } = req.body ?? {};
    if (!Number.isInteger(ticketId) || (status !== 'replied' && status !== 'closed')) {
      return res.status(400).json({ error: 'بيانات الرد على الشكوى غير صالحة.' });
    }
    const updated = await replySupportTicket({
      ticketId,
      actorUserId: req.dbUser.id,
      status,
      adminReply: typeof adminReply === 'string' ? adminReply : null,
    });
    void recordAdminAuditLog({
      actor: req.dbUser,
      actionType: 'support_reply',
      targetType: 'ticket',
      targetId: updated.ticketNumber,
      summaryAr: `${status === 'closed' ? 'إغلاق' : 'الرد على'} تذكرة الدعم ${updated.ticketNumber}`,
    });
    res.json({ ticket: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إرسال الرد.';
    res.status(400).json({ error: msg });
  }
});

// Authorized Coins Distributor API Management & Order Dispatch
app.get('/api/admin/suppliers', requireAdmin, async (_req, res) => {
  try {
    const providers = await listSafeSupplierProviders();
    res.json({ providers });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر جلب بيانات الموزعين.';
    res.status(500).json({ error: msg });
  }
});

app.post('/api/admin/suppliers', requireAdmin, async (req, res) => {
  try {
    const provider = await upsertSupplierProvider(req.body ?? {});
    res.status(201).json({ provider });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حفظ بيانات الموزع.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/admin/suppliers/:id', requireAdmin, async (req, res) => {
  try {
    const providerId = Number(req.params.id);
    if (!Number.isInteger(providerId)) {
      return res.status(400).json({ error: 'معرف الموزع غير صالح.' });
    }
    const provider = await upsertSupplierProvider({
      ...(req.body ?? {}),
      id: providerId,
    });
    res.json({ provider });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث بيانات الموزع.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/admin/suppliers/:id', requireAdmin, async (req, res) => {
  try {
    const providerId = Number(req.params.id);
    if (!Number.isInteger(providerId)) {
      return res.status(400).json({ error: 'معرف الموزع غير صالح.' });
    }
    const provider = await deleteSupplierProvider(providerId);
    res.json({ provider });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حذف الموزع.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/admin/suppliers/:id/test', requireAdmin, async (req, res) => {
  try {
    const providerId = Number(req.params.id);
    if (!Number.isInteger(providerId)) {
      return res.status(400).json({ error: 'معرف الموزع غير صالح.' });
    }
    const result = await testSupplierProviderBalance(providerId);
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'فشل اختبار الاتصال بالموزع.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/admin/orders/:id/dispatch', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const orderId = parsePositiveIntId(req.params.id);
    if (!orderId) {
      return res.status(400).json({ error: 'معرف الطلب غير صالح.' });
    }
    const order = await dispatchOrderToSupplier(orderId, { isAuto: false });
    if (order && !req.dbUser?.isOwner) {
      const { costCentsSnapshot: _c, profitCentsSnapshot: _p, ...safeOrder } = order;
      return res.json({ order: safeOrder });
    }
    res.json({ order });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إرسال الطلب للموزع.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/admin/orders/:id/sync-supplier', requireAdmin, async (req: AuthRequest, res) => {
  try {
    const orderId = parsePositiveIntId(req.params.id);
    if (!orderId) {
      return res.status(400).json({ error: 'معرف الطلب غير صالح.' });
    }
    const order = await syncOrderWithSupplier(orderId);
    if (order && !req.dbUser?.isOwner) {
      const { costCentsSnapshot: _c, profitCentsSnapshot: _p, ...safeOrder } = order;
      return res.json({ order: safeOrder });
    }
    res.json({ order });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث حالة الطلب من الموزع.';
    res.status(400).json({ error: msg });
  }
});

// Owner-only Profit Margin, Wholesale Cost & Tiered Pricing API
app.patch('/api/admin/profits/app/:id', requireOwner, mutationLimiter, async (req, res) => {
  try {
    const appId = parsePositiveIntId(req.params.id);
    if (!appId) {
      return res.status(400).json({ error: 'معرف التطبيق غير صالح.' });
    }
    const body = req.body ?? {};
    const updated = await updateAppProfitConfig(appId, {
      costRatePriceCents: Number(body.costRatePriceCents ?? 0),
      profitMarginBps: Number(body.profitMarginBps ?? 0),
      tieredPricingEnabled: Boolean(body.tieredPricingEnabled),
      profitTiers: Array.isArray(body.profitTiers) ? body.profitTiers : [],
      syncSellRate: Boolean(body.syncSellRate),
      syncPackages: Boolean(body.syncPackages),
      backfillUncostedOrders: Boolean(body.backfillUncostedOrders),
    });
    res.json({ app: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حفظ إعدادات الربح والشرائح.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/admin/profits/bulk', requireOwner, mutationLimiter, async (req, res) => {
  try {
    const body = req.body ?? {};
    const result = await bulkUpdateAppsProfitMargins({
      profitMarginBps: Number(body.profitMarginBps ?? 0),
      tieredPricingEnabled:
        body.tieredPricingEnabled !== undefined ? Boolean(body.tieredPricingEnabled) : undefined,
      profitTiers: Array.isArray(body.profitTiers) ? body.profitTiers : undefined,
      applyTiersToo: Boolean(body.applyTiersToo),
      syncSellRate: Boolean(body.syncSellRate),
      syncPackages: Boolean(body.syncPackages),
      appIds: Array.isArray(body.appIds)
        ? body.appIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
        : undefined,
    });
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تطبيق نسبة الربح على التطبيقات.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/admin/profits/orders/:id', requireOwner, mutationLimiter, async (req, res) => {
  try {
    const orderId = parsePositiveIntId(req.params.id);
    if (!orderId) {
      return res.status(400).json({ error: 'معرف الطلب غير صالح.' });
    }
    const costCents = Number(req.body?.costCents);
    const updated = await updateOrderCostSnapshot(orderId, costCents);
    res.json({ order: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث تكلفة الطلب.';
    res.status(400).json({ error: msg });
  }
});

app.post('/api/admin/profits/backfill', requireOwner, mutationLimiter, async (_req, res) => {
  try {
    const result = await backfillUncostedOrdersFromCurrentRates();
    res.json(result);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر احتساب تكلفة الطلبات السابقة.';
    res.status(400).json({ error: msg });
  }
});

// Owner-only VIP Customers & Featured Agencies Spotlight Management
app.post('/api/admin/vip-spotlights', requireOwner, mutationLimiter, async (req: AuthRequest, res) => {
  try {
    const body = req.body ?? {};
    const created = await createVipSpotlight({
      kind: typeof body.kind === 'string' ? body.kind : 'vip_customer',
      title: typeof body.title === 'string' ? body.title : '',
      subtitle: typeof body.subtitle === 'string' ? body.subtitle : '',
      badgeText: typeof body.badgeText === 'string' ? body.badgeText : '',
      avatarUrl: typeof body.avatarUrl === 'string' ? body.avatarUrl : '',
      frameStyle: typeof body.frameStyle === 'string' ? body.frameStyle : 'imperial_gold',
      linkedUserId:
        body.linkedUserId !== undefined && body.linkedUserId !== null
          ? Number(body.linkedUserId)
          : null,
      totalSpentCents: Number(body.totalSpentCents ?? 0),
      showAmount: Boolean(body.showAmount),
      locationText: typeof body.locationText === 'string' ? body.locationText : '',
      displayDays:
        body.displayDays === null || body.displayDays === undefined || body.displayDays === ''
          ? null
          : Number(body.displayDays),
      isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
    });
    if (req.dbUser) {
      void recordAdminAuditLog({
        actor: req.dbUser,
        actionType: 'vip_change',
        targetType: 'vip',
        targetId: created.id,
        summaryAr: `إضافة ${created.kind === 'featured_agency' ? 'وكالة بارزة' : 'عميل VIP'}: ${created.title}`,
      });
    }
    res.status(201).json({ spotlight: created });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر إضافة العنصر.';
    res.status(400).json({ error: msg });
  }
});

app.patch('/api/admin/vip-spotlights/:id', requireOwner, mutationLimiter, async (req: AuthRequest, res) => {
  try {
    const spotlightId = parsePositiveIntId(req.params.id);
    if (!spotlightId) {
      return res.status(400).json({ error: 'معرف السجل غير صالح.' });
    }
    const body = req.body ?? {};
    const updated = await updateVipSpotlight(spotlightId, body);
    if (req.dbUser) {
      void recordAdminAuditLog({
        actor: req.dbUser,
        actionType: 'vip_change',
        targetType: 'vip',
        targetId: updated.id,
        summaryAr: `تحديث ${updated.kind === 'featured_agency' ? 'الوكالة' : 'العميل المميز'}: ${updated.title}`,
      });
    }
    res.json({ spotlight: updated });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر تحديث العنصر.';
    res.status(400).json({ error: msg });
  }
});

app.delete('/api/admin/vip-spotlights/:id', requireOwner, mutationLimiter, async (req: AuthRequest, res) => {
  try {
    const spotlightId = parsePositiveIntId(req.params.id);
    if (!spotlightId) {
      return res.status(400).json({ error: 'معرف السجل غير صالح.' });
    }
    const deleted = await deleteVipSpotlight(spotlightId);
    if (req.dbUser) {
      void recordAdminAuditLog({
        actor: req.dbUser,
        actionType: 'vip_change',
        targetType: 'vip',
        targetId: spotlightId,
        summaryAr: `إزالة ${deleted.kind === 'featured_agency' ? 'الوكالة' : 'العميل المميز'}: ${deleted.title}`,
      });
    }
    res.json({ spotlight: deleted });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'تعذر حذف العنصر.';
    res.status(400).json({ error: msg });
  }
});

// Signed / Secret-Verified Webhook for Distributor Status Updates
app.post('/api/webhooks/supplier', mutationLimiter, async (req, res) => {
  try {
    const rawBody = (req as AuthRequest & { rawBody?: string }).rawBody || '';
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const order = await handleSupplierWebhook({
      rawBody,
      body,
      headers: req.headers,
    });
    res.json({ ok: true, orderNumber: order.orderNumber, status: order.status });
  } catch (error: unknown) {
    const statusCode =
      typeof (error as { statusCode?: number })?.statusCode === 'number'
        ? (error as { statusCode: number }).statusCode
        : 400;
    const msg = error instanceof Error ? error.message : 'تعذر معالجة Webhook الموزع.';
    res.status(statusCode).json({ error: msg });
  }
});
