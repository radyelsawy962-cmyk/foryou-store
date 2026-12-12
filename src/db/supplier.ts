import crypto from 'node:crypto';
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import { assertSafePublicHttpsUrl } from '../lib/safe-http.ts';
import { db } from './index.ts';
import {
  apps,
  notifications,
  orders,
  supplierProviders,
  users,
  walletTransactions,
} from './schema.ts';

export type SupplierAdapter = 'generic_json' | 'smm_v2' | 'form_action';
export type SupplierAuth = 'bearer' | 'x_api_key' | 'body_key' | 'basic';

const VALID_ADAPTERS: SupplierAdapter[] = ['generic_json', 'smm_v2', 'form_action'];
const VALID_AUTHS: SupplierAuth[] = ['bearer', 'x_api_key', 'body_key', 'basic'];
const FORBIDDEN_HEADER_NAMES = new Set([
  'host',
  'content-length',
  'connection',
  'cookie',
  'transfer-encoding',
  'upgrade',
]);

function serializeSafeProvider(row: typeof supplierProviders.$inferSelect) {
  const { apiKey, apiSecret, ...safe } = row;
  return {
    ...safe,
    hasApiKey: Boolean(apiKey),
    hasApiSecret: Boolean(apiSecret),
  };
}

function sanitizeEndpointPath(raw: string | undefined, fallback: string): string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return fallback;
  if (/[\r\n\0]/.test(trimmed)) {
    throw new Error('مسار نقطة الاتصال يحتوي على أحرف غير صالحة.');
  }
  if (trimmed.length > 320) {
    throw new Error('مسار نقطة الاتصال طويل جداً.');
  }
  if (trimmed.startsWith('http://')) {
    throw new Error('يجب استخدام مسار نسبي أو رابط https:// آمن فقط.');
  }
  return trimmed;
}

function parseAndValidateExtraHeaders(raw?: string | null): Record<string, string> {
  if (!raw || !raw.trim()) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('ترويسات HTTP الإضافية يجب أن تكون بصيغة JSON صالحة (Key/Value).');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('ترويسات HTTP الإضافية يجب أن تكون كائن JSON بسيط.');
  }
  const clean: Record<string, string> = {};
  const entries = Object.entries(parsed as Record<string, unknown>);
  if (entries.length > 12) {
    throw new Error('الحد الأقصى للترويسات الإضافية هو 12 ترويسة.');
  }
  for (const [k, v] of entries) {
    const key = k.trim();
    if (!/^[A-Za-z0-9-]{1,60}$/.test(key)) {
      throw new Error(`اسم الترويسة غير صالح: ${key}`);
    }
    if (FORBIDDEN_HEADER_NAMES.has(key.toLowerCase())) {
      throw new Error(`غير مسموح بتعديل الترويسة المحجوزة: ${key}`);
    }
    if (typeof v !== 'string' || /[\r\n\0]/.test(v) || v.length > 400) {
      throw new Error(`قيمة الترويسة ${key} غير صالحة.`);
    }
    clean[key] = v;
  }
  return clean;
}

async function resolveEndpointUrl(baseUrl: string, endpoint: string): Promise<URL> {
  const safeBase = await assertSafePublicHttpsUrl(baseUrl);
  const cleanEndpoint = endpoint.trim();
  if (!cleanEndpoint || cleanEndpoint === '/') {
    return safeBase;
  }
  if (cleanEndpoint.startsWith('https://')) {
    return assertSafePublicHttpsUrl(cleanEndpoint);
  }
  const normalizedRel = cleanEndpoint.replace(/^\/+/, '');
  const baseWithSlash = safeBase.toString().endsWith('/')
    ? safeBase.toString()
    : `${safeBase.toString()}/`;
  const combined = new URL(normalizedRel, baseWithSlash);
  return assertSafePublicHttpsUrl(combined.toString());
}

function resolveProviderCredentials(row: typeof supplierProviders.$inferSelect) {
  return {
    apiKey: row.apiKey?.trim() || '',
    apiSecret: row.apiSecret?.trim() || '',
    baseUrl: row.baseUrl?.trim() || '',
  };
}

function buildAuthHeaders(
  authType: string,
  apiKey: string,
  extraHeadersJson?: string | null
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json, text/plain, */*',
    'User-Agent': 'ForYouStore-DistributorGateway/1.0',
    ...parseAndValidateExtraHeaders(extraHeadersJson),
  };
  if (apiKey) {
    if (authType === 'bearer') {
      headers.Authorization = `Bearer ${apiKey}`;
    } else if (authType === 'x_api_key') {
      headers['X-API-Key'] = apiKey;
    } else if (authType === 'basic') {
      headers.Authorization = `Basic ${Buffer.from(apiKey).toString('base64')}`;
    }
  }
  return headers;
}

function sanitizeSupplierMessage(raw: unknown): string {
  const text =
    typeof raw === 'string'
      ? raw
      : raw && typeof raw === 'object'
        ? JSON.stringify(raw)
        : String(raw ?? '');
  return text.replace(/[\r\n\t\0]+/g, ' ').trim().slice(0, 280);
}

function extractNestedValue(obj: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
      return obj[key];
    }
  }
  if (obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)) {
    const dataObj = obj.data as Record<string, unknown>;
    for (const key of keys) {
      if (dataObj[key] !== undefined && dataObj[key] !== null && dataObj[key] !== '') {
        return dataObj[key];
      }
    }
  }
  return undefined;
}

function normalizeRemoteOrderStatus(rawStatus: unknown): 'completed' | 'processing' | 'rejected' {
  const s = String(rawStatus ?? '')
    .trim()
    .toLowerCase();
  if (
    s === 'completed' ||
    s === 'complete' ||
    s === 'success' ||
    s === 'done' ||
    s === 'delivered' ||
    s === 'finished' ||
    s === 'fulfilled'
  ) {
    return 'completed';
  }
  if (
    s === 'rejected' ||
    s === 'failed' ||
    s === 'fail' ||
    s === 'error' ||
    s === 'canceled' ||
    s === 'cancelled' ||
    s === 'refunded'
  ) {
    return 'rejected';
  }
  return 'processing';
}

export async function listSafeSupplierProviders() {
  const rows = await db
    .select()
    .from(supplierProviders)
    .orderBy(asc(supplierProviders.id));
  return rows.map(serializeSafeProvider);
}

export async function upsertSupplierProvider(input: {
  id?: number | null;
  name: string;
  adapterType?: string;
  baseUrl: string;
  authType?: string;
  apiKey?: string | null;
  clearApiKey?: boolean;
  apiSecret?: string | null;
  clearApiSecret?: boolean;
  balanceEndpoint?: string;
  orderEndpoint?: string;
  statusEndpoint?: string;
  extraHeadersJson?: string | null;
  autoDispatchOnOrder?: boolean;
  isActive?: boolean;
}) {
  const name = input.name.trim().slice(0, 80);
  if (!name) {
    throw new Error('اسم الموزع المعتمد مطلوب.');
  }

  const adapterType = (input.adapterType || 'generic_json') as SupplierAdapter;
  if (!VALID_ADAPTERS.includes(adapterType)) {
    throw new Error('نوع بروتوكول الموزع غير صالح.');
  }

  const authType = (input.authType || 'bearer') as SupplierAuth;
  if (!VALID_AUTHS.includes(authType)) {
    throw new Error('طريقة المصادقة مع الموزع غير صالحة.');
  }

  const parsedBase = await assertSafePublicHttpsUrl(input.baseUrl);
  const normalizedBaseUrl = parsedBase.toString().replace(/\/+$/, '');

  const balanceEndpoint = sanitizeEndpointPath(
    input.balanceEndpoint,
    adapterType === 'smm_v2' ? '/' : '/balance'
  );
  const orderEndpoint = sanitizeEndpointPath(
    input.orderEndpoint,
    adapterType === 'smm_v2' ? '/' : '/orders'
  );
  const statusEndpoint = sanitizeEndpointPath(
    input.statusEndpoint,
    adapterType === 'smm_v2' ? '/' : '/orders/{externalOrderId}'
  );

  // Pre-validate endpoint URLs against SSRF rules
  await resolveEndpointUrl(normalizedBaseUrl, balanceEndpoint);
  await resolveEndpointUrl(normalizedBaseUrl, orderEndpoint);
  await resolveEndpointUrl(
    normalizedBaseUrl,
    statusEndpoint.replace(/\{externalOrderId\}|\{orderId\}/g, 'TEST_123')
  );

  let validatedHeadersJson: string | null = null;
  if (input.extraHeadersJson && input.extraHeadersJson.trim()) {
    const cleanHeaders = parseAndValidateExtraHeaders(input.extraHeadersJson);
    validatedHeadersJson =
      Object.keys(cleanHeaders).length > 0 ? JSON.stringify(cleanHeaders) : null;
  }

  const baseValues = {
    name,
    adapterType,
    baseUrl: normalizedBaseUrl,
    authType,
    balanceEndpoint,
    orderEndpoint,
    statusEndpoint,
    extraHeadersJson: validatedHeadersJson,
    autoDispatchOnOrder: Boolean(input.autoDispatchOnOrder),
    isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
    updatedAt: new Date(),
  };

  if (input.id && Number.isInteger(input.id)) {
    const updateSet: Record<string, unknown> = { ...baseValues };
    if (input.clearApiKey) {
      updateSet.apiKey = null;
    } else if (typeof input.apiKey === 'string' && input.apiKey.trim()) {
      updateSet.apiKey = input.apiKey.trim().slice(0, 512);
    }

    if (input.clearApiSecret) {
      updateSet.apiSecret = null;
    } else if (typeof input.apiSecret === 'string' && input.apiSecret.trim()) {
      updateSet.apiSecret = input.apiSecret.trim().slice(0, 512);
    }

    const [updated] = await db
      .update(supplierProviders)
      .set(updateSet)
      .where(eq(supplierProviders.id, input.id))
      .returning();

    if (!updated) {
      throw new Error('سجل الموزع المطلوب غير موجود.');
    }
    return serializeSafeProvider(updated);
  }

  const [created] = await db
    .insert(supplierProviders)
    .values({
      ...baseValues,
      apiKey:
        typeof input.apiKey === 'string' && input.apiKey.trim()
          ? input.apiKey.trim().slice(0, 512)
          : null,
      apiSecret:
        typeof input.apiSecret === 'string' && input.apiSecret.trim()
          ? input.apiSecret.trim().slice(0, 512)
          : null,
    })
    .returning();

  return serializeSafeProvider(created);
}

export async function deleteSupplierProvider(providerId: number) {
  const [deleted] = await db
    .delete(supplierProviders)
    .where(eq(supplierProviders.id, providerId))
    .returning();
  if (!deleted) {
    throw new Error('الموزع غير موجود.');
  }
  return serializeSafeProvider(deleted);
}

export async function testSupplierProviderBalance(providerId: number) {
  const [provider] = await db
    .select()
    .from(supplierProviders)
    .where(eq(supplierProviders.id, providerId))
    .limit(1);

  if (!provider) {
    throw new Error('الموزع غير موجود.');
  }

  const creds = resolveProviderCredentials(provider);
  const url = await resolveEndpointUrl(creds.baseUrl, provider.balanceEndpoint);
  const headers = buildAuthHeaders(provider.authType, creds.apiKey, provider.extraHeadersJson);

  let res: Response;
  try {
    if (provider.adapterType === 'smm_v2') {
      const form = new URLSearchParams();
      if (creds.apiKey) form.set('key', creds.apiKey);
      form.set('action', 'balance');
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      res = await fetch(url.toString(), {
        method: 'POST',
        headers,
        body: form.toString(),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
    } else if (provider.adapterType === 'form_action') {
      const form = new URLSearchParams();
      if (provider.authType === 'body_key' && creds.apiKey) {
        form.set('api_key', creds.apiKey);
      }
      form.set('action', 'balance');
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      res = await fetch(url.toString(), {
        method: 'POST',
        headers,
        body: form.toString(),
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
    } else {
      if (provider.authType === 'body_key' && creds.apiKey) {
        url.searchParams.set('api_key', creds.apiKey);
      }
      res = await fetch(url.toString(), {
        method: 'GET',
        headers,
        redirect: 'error',
        signal: AbortSignal.timeout(8000),
      });
    }
  } catch (err) {
    const errMsg = sanitizeSupplierMessage(
      err instanceof Error ? err.message : 'تعذر الوصول إلى خادم الموزع.'
    );
    await db
      .update(supplierProviders)
      .set({ lastSyncAt: new Date(), lastError: errMsg, updatedAt: new Date() })
      .where(eq(supplierProviders.id, provider.id));
    throw new Error(`فشل الاتصال بالموزع: ${errMsg}`);
  }

  const rawText = await res.text();
  let jsonBody: Record<string, unknown> | null = null;
  try {
    const parsed = JSON.parse(rawText);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      jsonBody = parsed as Record<string, unknown>;
    }
  } catch {
    jsonBody = null;
  }

  if (!res.ok) {
    const errDetail = sanitizeSupplierMessage(
      (jsonBody && extractNestedValue(jsonBody, ['error', 'message', 'msg'])) ||
        `HTTP ${res.status}`
    );
    await db
      .update(supplierProviders)
      .set({ lastSyncAt: new Date(), lastError: errDetail, updatedAt: new Date() })
      .where(eq(supplierProviders.id, provider.id));
    throw new Error(`استجاب الموزع بخطأ (${res.status}): ${errDetail}`);
  }

  const errorText = jsonBody
    ? extractNestedValue(jsonBody, ['error', 'err'])
    : undefined;
  if (errorText) {
    const errDetail = sanitizeSupplierMessage(errorText);
    await db
      .update(supplierProviders)
      .set({ lastSyncAt: new Date(), lastError: errDetail, updatedAt: new Date() })
      .where(eq(supplierProviders.id, provider.id));
    throw new Error(`رفض الموزع الطلب: ${errDetail}`);
  }

  const balanceVal = jsonBody
    ? extractNestedValue(jsonBody, ['balance', 'wallet', 'credit', 'amount', 'funds'])
    : undefined;
  const currencyVal = jsonBody
    ? extractNestedValue(jsonBody, ['currency', 'unit'])
    : undefined;
  const balanceText =
    balanceVal !== undefined
      ? `${String(balanceVal)}${currencyVal ? ` ${String(currencyVal)}` : ''}`.slice(0, 80)
      : 'متصل بنجاح (OK)';

  const [updated] = await db
    .update(supplierProviders)
    .set({
      lastSyncAt: new Date(),
      lastBalanceText: balanceText,
      lastError: null,
      updatedAt: new Date(),
    })
    .where(eq(supplierProviders.id, provider.id))
    .returning();

  return {
    provider: serializeSafeProvider(updated),
    balanceText,
  };
}

async function applySupplierOutcomeToOrder(input: {
  orderId: number;
  targetStatus: 'completed' | 'processing' | 'rejected';
  supplierStatus: 'sent' | 'processing' | 'completed' | 'failed';
  supplierOrderId?: string | null;
  supplierResponseMessage?: string | null;
  adminNoteIfChanged?: string;
}) {
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(orders)
      .where(eq(orders.id, input.orderId))
      .limit(1);

    if (!existing) {
      throw new Error('الطلب غير موجود.');
    }

    const updateSet: Record<string, unknown> = {
      supplierStatus: input.supplierStatus,
      supplierLastSyncAt: new Date(),
      updatedAt: new Date(),
    };
    if (input.supplierOrderId !== undefined) {
      updateSet.supplierOrderId = input.supplierOrderId;
    }
    if (input.supplierResponseMessage !== undefined) {
      updateSet.supplierResponseMessage = input.supplierResponseMessage;
    }

    const shouldTransitionOrder =
      existing.status !== input.targetStatus &&
      existing.status !== 'completed' &&
      existing.status !== 'rejected';

    if (shouldTransitionOrder) {
      updateSet.status = input.targetStatus;
      if (input.adminNoteIfChanged && !existing.adminNote) {
        updateSet.adminNote = input.adminNoteIfChanged.slice(0, 300);
      }
    }

    const [updated] = await tx
      .update(orders)
      .set(updateSet)
      .where(
        shouldTransitionOrder
          ? and(
              eq(orders.id, existing.id),
              ne(orders.status, 'completed'),
              ne(orders.status, 'rejected')
            )
          : eq(orders.id, existing.id)
      )
      .returning();

    if (!updated) {
      throw new Error('تم تحديث حالة الطلب مسبقاً.');
    }

    // Atomic refund if supplier explicitly rejected/cancelled the order (only once per orderNumber)
    if (shouldTransitionOrder && input.targetStatus === 'rejected') {
      const [existingRefund] = await tx
        .select({ id: walletTransactions.id })
        .from(walletTransactions)
        .where(
          and(
            eq(walletTransactions.type, 'refund'),
            eq(walletTransactions.referenceCode, existing.orderNumber)
          )
        )
        .limit(1);

      if (!existingRefund) {
        const refundCoins = existing.coinsAmountSnapshot + existing.bonusCoinsSnapshot;
        await tx
          .update(apps)
          .set({
            coinStock: sql`${apps.coinStock} + ${refundCoins}`,
          })
          .where(and(eq(apps.id, existing.appId), eq(apps.trackStock, true)));

        if (existing.paymentMethod === 'wallet' && existing.userId) {
          const [refundedUser] = await tx
            .update(users)
            .set({
              walletBalanceCents: sql`${users.walletBalanceCents} + ${existing.priceCentsSnapshot}`,
            })
            .where(eq(users.id, existing.userId))
            .returning({ walletBalanceCents: users.walletBalanceCents });

          if (refundedUser) {
            await tx.insert(walletTransactions).values({
              userId: existing.userId,
              type: 'refund',
              amountCents: existing.priceCentsSnapshot,
              balanceAfterCents: refundedUser.walletBalanceCents,
              descriptionAr: `استرداد تلقائي لطلب مرفوض من الموزع (${existing.orderNumber})`,
              referenceCode: existing.orderNumber,
            });
          }
        }
      }
    }

    if (shouldTransitionOrder && existing.userId && input.targetStatus !== 'processing') {
      const title = `تحديث حالة الطلب ${existing.orderNumber}`;
      const body =
        input.targetStatus === 'completed'
          ? `${existing.appNameSnapshot} (${existing.packageTitleSnapshot}): مكتمل — تم تنفيذ الشحن بنجاح`
          : `${existing.appNameSnapshot} (${existing.packageTitleSnapshot}): تعذر التنفيذ لدى الموزع وتم رد المبلغ لمحفظتك`;

      await tx.insert(notifications).values({
        userId: existing.userId,
        type: 'order_update',
        title,
        body: body.slice(0, 320),
        linkPath: `/track?order=${encodeURIComponent(existing.orderNumber)}`,
        isRead: false,
      });
    }

    return updated;
  });
}

export async function dispatchOrderToSupplier(
  orderId: number,
  options?: { isAuto?: boolean }
) {
  const isAuto = Boolean(options?.isAuto);

  const [orderRow] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);

  if (!orderRow) {
    throw new Error('الطلب غير موجود.');
  }

  if (orderRow.status === 'completed' || orderRow.status === 'rejected') {
    throw new Error('لا يمكن إرسال طلب مكتمل أو مرفوض إلى الموزع.');
  }

  const [appRow] = await db
    .select()
    .from(apps)
    .where(eq(apps.id, orderRow.appId))
    .limit(1);

  if (!appRow) {
    throw new Error('التطبيق الخاص بالطلب غير موجود.');
  }

  let provider: typeof supplierProviders.$inferSelect | undefined;
  if (appRow.supplierProviderId) {
    const [matched] = await db
      .select()
      .from(supplierProviders)
      .where(and(eq(supplierProviders.id, appRow.supplierProviderId), eq(supplierProviders.isActive, true)))
      .limit(1);
    provider = matched;
  } else {
    const [firstActive] = await db
      .select()
      .from(supplierProviders)
      .where(eq(supplierProviders.isActive, true))
      .orderBy(asc(supplierProviders.id))
      .limit(1);
    provider = firstActive;
  }

  if (!provider) {
    if (isAuto) return null;
    throw new Error('لا يوجد موزع API مفعّل حالياً. أضف بيانات الموزع من تبويب «الموزع والـ API».');
  }

  if (isAuto && (!provider.autoDispatchOnOrder || !appRow.supplierAutoEnabled)) {
    return null;
  }

  const serviceCode = appRow.supplierServiceId?.trim();
  if (!serviceCode) {
    if (isAuto) return null;
    throw new Error(`لم يتم ربط تطبيق ${appRow.name} بكود الخدمة لدى الموزع المعتمد بعد.`);
  }

  // Atomically claim dispatch lock so duplicate parallel clicks cannot double-order
  const [claimed] = await db
    .update(orders)
    .set({
      supplierProviderId: provider.id,
      supplierStatus: 'queued',
      supplierAttempts: sql`${orders.supplierAttempts} + 1`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(orders.id, orderRow.id),
        inArray(orders.supplierStatus, ['manual', 'failed'])
      )
    )
    .returning();

  if (!claimed) {
    if (isAuto) return null;
    throw new Error('تم إرسال هذا الطلب للموزع بالفعل أو أنه قيد التنفيذ حالياً.');
  }

  const creds = resolveProviderCredentials(provider);
  const url = await resolveEndpointUrl(creds.baseUrl, provider.orderEndpoint);
  const headers = buildAuthHeaders(provider.authType, creds.apiKey, provider.extraHeadersJson);
  const totalCoins = orderRow.coinsAmountSnapshot + orderRow.bonusCoinsSnapshot;

  let res: Response;
  try {
    if (provider.adapterType === 'smm_v2') {
      const form = new URLSearchParams();
      if (creds.apiKey) form.set('key', creds.apiKey);
      form.set('action', 'add');
      form.set('service', serviceCode);
      form.set('link', orderRow.targetUserId);
      form.set('quantity', String(totalCoins));
      form.set('reference', orderRow.orderNumber);
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      res = await fetch(url.toString(), {
        method: 'POST',
        headers,
        body: form.toString(),
        redirect: 'error',
        signal: AbortSignal.timeout(8500),
      });
    } else if (provider.adapterType === 'form_action') {
      const form = new URLSearchParams();
      if (provider.authType === 'body_key' && creds.apiKey) {
        form.set('api_key', creds.apiKey);
      }
      form.set('service_id', serviceCode);
      form.set('user_id', orderRow.targetUserId);
      form.set('quantity', String(totalCoins));
      form.set('order_ref', orderRow.orderNumber);
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
      res = await fetch(url.toString(), {
        method: 'POST',
        headers,
        body: form.toString(),
        redirect: 'error',
        signal: AbortSignal.timeout(8500),
      });
    } else {
      const payload: Record<string, unknown> = {
        orderNumber: orderRow.orderNumber,
        appSlug: appRow.slug,
        serviceId: serviceCode,
        service: serviceCode,
        targetUserId: orderRow.targetUserId,
        targetAccountName: orderRow.targetAccountName,
        quantity: totalCoins,
        coinsAmount: orderRow.coinsAmountSnapshot,
        bonusCoins: orderRow.bonusCoinsSnapshot,
      };
      if (provider.authType === 'body_key' && creds.apiKey) {
        payload.api_key = creds.apiKey;
      }
      headers['Content-Type'] = 'application/json';
      res = await fetch(url.toString(), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        redirect: 'error',
        signal: AbortSignal.timeout(8500),
      });
    }
  } catch (err) {
    const errMsg = sanitizeSupplierMessage(
      err instanceof Error ? err.message : 'تعذر الاتصال بخادم الموزع.'
    );
    const failedOrder = await applySupplierOutcomeToOrder({
      orderId: orderRow.id,
      targetStatus: 'processing',
      supplierStatus: 'failed',
      supplierResponseMessage: errMsg,
    });
    if (isAuto) return failedOrder;
    throw new Error(`تعذر إرسال الطلب للموزع: ${errMsg}`);
  }

  const rawText = await res.text();
  let jsonBody: Record<string, unknown> | null = null;
  try {
    const parsed = JSON.parse(rawText);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      jsonBody = parsed as Record<string, unknown>;
    }
  } catch {
    jsonBody = null;
  }

  const errorText = jsonBody
    ? extractNestedValue(jsonBody, ['error', 'err'])
    : undefined;

  if (!res.ok || errorText) {
    const errMsg = sanitizeSupplierMessage(
      errorText ||
        (jsonBody && extractNestedValue(jsonBody, ['message', 'msg'])) ||
        `HTTP ${res.status}`
    );
    const failedOrder = await applySupplierOutcomeToOrder({
      orderId: orderRow.id,
      targetStatus: 'processing',
      supplierStatus: 'failed',
      supplierResponseMessage: errMsg,
    });
    if (isAuto) return failedOrder;
    throw new Error(`رفض الموزع تنفيذ الطلب: ${errMsg}`);
  }

  const externalIdRaw = jsonBody
    ? extractNestedValue(jsonBody, [
        'order',
        'orderId',
        'order_id',
        'id',
        'reference',
        'trx_id',
      ])
    : undefined;
  const externalOrderId = externalIdRaw !== undefined ? String(externalIdRaw).slice(0, 120) : null;

  const remoteStatusRaw = jsonBody
    ? extractNestedValue(jsonBody, ['status', 'state'])
    : undefined;
  const normalizedRemote = remoteStatusRaw
    ? normalizeRemoteOrderStatus(remoteStatusRaw)
    : 'processing';

  const msgText = sanitizeSupplierMessage(
    (jsonBody && extractNestedValue(jsonBody, ['message', 'msg'])) ||
      (externalOrderId ? `تم الإرسال للموزع (#${externalOrderId})` : 'تم إرسال الطلب للموزع بنجاح')
  );

  return applySupplierOutcomeToOrder({
    orderId: orderRow.id,
    targetStatus: normalizedRemote === 'completed' ? 'completed' : 'processing',
    supplierStatus: normalizedRemote === 'completed' ? 'completed' : 'sent',
    supplierOrderId: externalOrderId,
    supplierResponseMessage: msgText,
    adminNoteIfChanged:
      normalizedRemote === 'completed'
        ? 'تم الشحن تلقائياً عبر الموزع المعتمد'
        : undefined,
  });
}

export async function syncOrderWithSupplier(orderId: number) {
  const [orderRow] = await db
    .select()
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);

  if (!orderRow) {
    throw new Error('الطلب غير موجود.');
  }
  if (!orderRow.supplierProviderId || !orderRow.supplierOrderId) {
    throw new Error('لم يُرسل هذا الطلب إلى الموزع بعد.');
  }

  const [provider] = await db
    .select()
    .from(supplierProviders)
    .where(eq(supplierProviders.id, orderRow.supplierProviderId))
    .limit(1);

  if (!provider) {
    throw new Error('الموزع المرتبط بهذا الطلب غير موجود.');
  }

  const creds = resolveProviderCredentials(provider);
  const endpointWithId = provider.statusEndpoint
    .replace(/\{externalOrderId\}/g, encodeURIComponent(orderRow.supplierOrderId))
    .replace(/\{orderId\}/g, encodeURIComponent(orderRow.orderNumber));

  const url = await resolveEndpointUrl(creds.baseUrl, endpointWithId);
  const headers = buildAuthHeaders(provider.authType, creds.apiKey, provider.extraHeadersJson);

  let res: Response;
  if (provider.adapterType === 'smm_v2') {
    const form = new URLSearchParams();
    if (creds.apiKey) form.set('key', creds.apiKey);
    form.set('action', 'status');
    form.set('order', orderRow.supplierOrderId);
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    res = await fetch(url.toString(), {
      method: 'POST',
      headers,
      body: form.toString(),
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
  } else if (provider.adapterType === 'form_action') {
    const form = new URLSearchParams();
    if (provider.authType === 'body_key' && creds.apiKey) {
      form.set('api_key', creds.apiKey);
    }
    form.set('action', 'status');
    form.set('order_id', orderRow.supplierOrderId);
    headers['Content-Type'] = 'application/x-www-form-urlencoded';
    res = await fetch(url.toString(), {
      method: 'POST',
      headers,
      body: form.toString(),
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
  } else {
    if (provider.authType === 'body_key' && creds.apiKey) {
      url.searchParams.set('api_key', creds.apiKey);
    }
    res = await fetch(url.toString(), {
      method: 'GET',
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
  }

  const rawText = await res.text();
  let jsonBody: Record<string, unknown> | null = null;
  try {
    const parsed = JSON.parse(rawText);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      jsonBody = parsed as Record<string, unknown>;
    }
  } catch {
    jsonBody = null;
  }

  if (!res.ok || !jsonBody) {
    throw new Error(`تعذر تحديث الحالة من الموزع (HTTP ${res.status}).`);
  }

  const rawStatus = extractNestedValue(jsonBody, ['status', 'state']);
  const normalized = normalizeRemoteOrderStatus(rawStatus);
  const msg = sanitizeSupplierMessage(
    extractNestedValue(jsonBody, ['message', 'msg', 'status']) || 'تمت المزامنة مع الموزع'
  );

  return applySupplierOutcomeToOrder({
    orderId: orderRow.id,
    targetStatus: normalized,
    supplierStatus:
      normalized === 'completed'
        ? 'completed'
        : normalized === 'rejected'
          ? 'failed'
          : 'processing',
    supplierResponseMessage: msg,
    adminNoteIfChanged:
      normalized === 'completed'
        ? 'تم التأكيد من الموزع المعتمد'
        : normalized === 'rejected'
          ? 'تم رفض أو إلغاء الطلب من الموزع ورد الرصيد'
          : undefined,
  });
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export async function handleSupplierWebhook(input: {
  rawBody: string;
  body: Record<string, unknown>;
  headers: Record<string, string | string[] | undefined>;
}) {
  const signatureHeader = String(
    input.headers['x-supplier-signature'] || input.headers['x-webhook-signature'] || ''
  ).trim();
  const secretHeader = String(
    input.headers['x-webhook-secret'] ||
      (typeof input.headers.authorization === 'string' &&
      input.headers.authorization.startsWith('Bearer ')
        ? input.headers.authorization.slice(7)
        : '') ||
      ''
  ).trim();

  const providers = await db
    .select()
    .from(supplierProviders)
    .where(eq(supplierProviders.isActive, true));

  const candidateSecrets = new Set<string>();
  for (const p of providers) {
    if (p.apiSecret?.trim()) candidateSecrets.add(p.apiSecret.trim());
  }

  if (candidateSecrets.size === 0) {
    const authErr = new Error('توقيع Webhook الموزع غير صالح.');
    (authErr as Error & { statusCode?: number }).statusCode = 401;
    throw authErr;
  }

  let authorized = false;
  for (const secret of candidateSecrets) {
    if (secretHeader && timingSafeCompareStrings(secretHeader, secret)) {
      authorized = true;
      break;
    }
    if (signatureHeader) {
      const cleanSig = signatureHeader.replace(/^sha256=/i, '');
      const expectedSig = crypto
        .createHmac('sha256', secret)
        .update(input.rawBody)
        .digest('hex');
      if (timingSafeCompareStrings(cleanSig, expectedSig)) {
        authorized = true;
        break;
      }
    }
  }

  if (!authorized) {
    const authErr = new Error('توقيع Webhook الموزع غير صالح.');
    (authErr as Error & { statusCode?: number }).statusCode = 401;
    throw authErr;
  }

  const externalOrderId = extractNestedValue(input.body, [
    'order',
    'orderId',
    'order_id',
    'externalOrderId',
    'id',
  ]);
  const orderNumber = extractNestedValue(input.body, ['orderNumber', 'reference', 'order_ref']);

  let orderRow: typeof orders.$inferSelect | undefined;
  if (externalOrderId !== undefined) {
    const [matched] = await db
      .select()
      .from(orders)
      .where(eq(orders.supplierOrderId, String(externalOrderId)))
      .limit(1);
    orderRow = matched;
  }
  if (!orderRow && orderNumber !== undefined) {
    const [matched] = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, String(orderNumber)))
      .limit(1);
    orderRow = matched;
  }

  if (!orderRow) {
    const notFoundErr = new Error('لم يتم العثور على طلب مطابق لبيانات Webhook.');
    (notFoundErr as Error & { statusCode?: number }).statusCode = 404;
    throw notFoundErr;
  }

  const rawStatus = extractNestedValue(input.body, ['status', 'state']);
  const normalized = normalizeRemoteOrderStatus(rawStatus);
  const msg = sanitizeSupplierMessage(
    extractNestedValue(input.body, ['message', 'msg', 'note']) ||
      `تحديث تلقائي من الموزع (${String(rawStatus ?? normalized)})`
  );

  return applySupplierOutcomeToOrder({
    orderId: orderRow.id,
    targetStatus: normalized,
    supplierStatus:
      normalized === 'completed'
        ? 'completed'
        : normalized === 'rejected'
          ? 'failed'
          : 'processing',
    supplierResponseMessage: msg,
    adminNoteIfChanged:
      normalized === 'completed'
        ? 'تم التأكيد تلقائياً عبر الموزع المعتمد'
        : normalized === 'rejected'
          ? 'تم رفض الطلب لدى الموزع ورد الرصيد تلقائياً'
          : undefined,
  });
}
