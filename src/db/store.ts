import crypto from 'node:crypto';
import { and, asc, desc, eq, gte, inArray, isNull, lt, ne, sql } from 'drizzle-orm';
import { assertSafePublicHttpsUrl } from '../lib/safe-http.ts';
import type {
  AdminProfitReport,
  AppProfitBreakdown,
  DailyProfitRow,
  ProfitPeriodSummary,
  ProfitTierRule,
  VipCandidateCustomer,
} from '../types/store.ts';
import {
  buildPublicSellTiers,
  computeMarginBpsFromCostAndSell,
  computeSellRateFromCostAndMargin,
  parseProfitTiersJson,
  resolvePriceForCoinsWithTiers,
  resolveTierSellRateCents,
} from '../utils/pricing.ts';
import { db, pool } from './index.ts';
import {
  dispatchOrderToSupplier,
  listSafeSupplierProviders,
} from './supplier.ts';
import {
  adminAuditLogs,
  adminInvitations,
  appFrames,
  apps,
  banners,
  customSectionItems,
  customSections,
  depositMethods,
  notifications,
  orders,
  packages,
  storeSettings,
  supportTickets,
  users,
  verifiedAppAccounts,
  vipSpotlights,
  walletDeposits,
  walletTransactions,
} from './schema.ts';
import { ensureSeeded } from './seed.ts';
import {
  INITIAL_ADMIN_EMAIL,
  isOwnerEmail,
  normalizePlatformCodeInput,
} from './users.ts';

export const MAX_INVITED_ADMINS = 10;

const VALID_STATUSES = ['pending', 'processing', 'completed', 'rejected'] as const;
const VALID_PAYMENT_METHODS = ['wallet'] as const;

export type OrderStatusValue = (typeof VALID_STATUSES)[number];
export type PaymentMethodValue = (typeof VALID_PAYMENT_METHODS)[number];

type DbExecutor = Pick<typeof db, 'select' | 'insert' | 'update'>;

async function insertNotification(
  executor: DbExecutor,
  input: {
    userId: number;
    type: string;
    title: string;
    body: string;
    linkPath?: string | null;
  }
) {
  await executor.insert(notifications).values({
    userId: input.userId,
    type: input.type,
    title: input.title.slice(0, 140),
    body: input.body.slice(0, 320),
    linkPath: input.linkPath ?? null,
    isRead: false,
  });
}

async function notifyActiveAdmins(
  executor: DbExecutor,
  input: {
    type: string;
    title: string;
    body: string;
    linkPath?: string | null;
  }
) {
  const admins = await executor
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.role, 'admin'), eq(users.isBanned, false)));

  if (admins.length === 0) return;

  await executor.insert(notifications).values(
    admins.map((adm) => ({
      userId: adm.id,
      type: input.type,
      title: input.title.slice(0, 140),
      body: input.body.slice(0, 320),
      linkPath: input.linkPath ?? '/admin',
      isRead: false,
    }))
  );
}

function hasValidImageMagicBytes(mimeRaw: string, buf: Buffer): boolean {
  if (buf.length < 4) return false;
  const mime = mimeRaw.toLowerCase();
  if (mime === 'image/png') {
    return (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg' || mime === 'image/pjpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/gif') {
    const sig = buf.subarray(0, 6).toString('ascii');
    return sig === 'GIF87a' || sig === 'GIF89a';
  }
  if (mime === 'image/webp') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mime === 'image/bmp') {
    return buf[0] === 0x42 && buf[1] === 0x4d;
  }
  if (mime === 'image/avif') {
    return buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (mime === 'image/x-icon' || mime === 'image/vnd.microsoft.icon') {
    return buf[0] === 0x00 && buf[1] === 0x00 && (buf[2] === 0x01 || buf[2] === 0x02) && buf[3] === 0x00;
  }
  return false;
}

function hasValidAudioMagicBytes(canonicalMime: string, buf: Buffer): boolean {
  if (buf.length < 4) return false;
  if (canonicalMime === 'audio/mpeg') {
    const isId3 = buf.subarray(0, 3).toString('ascii') === 'ID3';
    const isFrameSync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
    return isId3 || isFrameSync;
  }
  if (canonicalMime === 'audio/wav') {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WAVE'
    );
  }
  if (canonicalMime === 'audio/ogg') {
    return buf.subarray(0, 4).toString('ascii') === 'OggS';
  }
  if (canonicalMime === 'audio/flac') {
    return buf.subarray(0, 4).toString('ascii') === 'fLaC';
  }
  if (canonicalMime === 'audio/mp4') {
    return buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (canonicalMime === 'audio/webm') {
    return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
  }
  if (canonicalMime === 'audio/aac') {
    const isAdts = buf[0] === 0xff && (buf[1] & 0xf0) === 0xf0;
    const isAdif = buf.subarray(0, 4).toString('ascii') === 'ADIF';
    const isFtyp = buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
    return isAdts || isAdif || isFtyp;
  }
  if (canonicalMime === 'audio/amr') {
    return buf.subarray(0, 5).toString('ascii') === '#!AMR';
  }
  if (canonicalMime === 'audio/3gpp' || canonicalMime === 'audio/3gpp2') {
    return buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp';
  }
  if (canonicalMime === 'audio/x-ms-wma') {
    return buf[0] === 0x30 && buf[1] === 0x26 && buf[2] === 0xb2 && buf[3] === 0x75;
  }
  return false;
}

function validateImageUrlOrDataUrl(
  raw?: string | null,
  fallback = 'svg:default'
): string {
  if (!raw || !raw.trim()) return fallback;
  const trimmed = raw.trim();

  if (trimmed.startsWith('data:')) {
    const normalized = trimmed.replace(/\s+/g, '');
    if (normalized.length > 3_200_000) {
      throw new Error('حجم الصورة المرفوعة يتجاوز الحد المسموح.');
    }
    const match = normalized.match(
      /^data:(image\/(?:png|jpeg|jpg|pjpeg|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon))(?:;[a-z0-9._-]+=[a-z0-9._-]+)*;base64,([A-Za-z0-9+/=]+)$/i
    );
    if (!match) {
      throw new Error('صيغة الصورة غير مدعومة. يرجى اختيار صورة صالحة.');
    }
    const headBytes = Buffer.from(match[2].slice(0, 64), 'base64');
    if (!hasValidImageMagicBytes(match[1], headBytes)) {
      throw new Error('محتوى ملف الصورة غير صالح أو تالف.');
    }
    return normalized;
  }

  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('/assets/apps/') ||
    trimmed.startsWith('/assets/aistudio/') ||
    trimmed === '/icon.svg' ||
    trimmed.startsWith('/pwa-') ||
    (trimmed.startsWith('badge:') && trimmed.length <= 120) ||
    trimmed === 'svg:tiktok' ||
    trimmed === 'svg:default' ||
    trimmed === 'icon:wallet' ||
    trimmed === 'icon:smartphone' ||
    trimmed === 'icon:zap' ||
    trimmed === 'icon:credit'
  ) {
    return trimmed;
  }

  if (/^https:\/\/[^\s]+$/i.test(trimmed) && trimmed.length <= 1024) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) {
        return parsed.toString();
      }
    } catch {
      // Fall through to throw
    }
  }

  throw new Error('رابط أو مسار الصورة غير صالح.');
}

function validateOptionalImageUrlOrDataUrl(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  return validateImageUrlOrDataUrl(raw, '');
}

function validateOptionalHttpsUrl(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  const trimmed = raw.trim();
  if (trimmed.length > 1024 || /[\r\n\0]/.test(trimmed)) {
    throw new Error('يجب أن يبدأ الرابط الخارجي بـ https:// ويكون صحيحاً.');
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === 'https:' &&
      !parsed.username &&
      !parsed.password &&
      parsed.hostname &&
      parsed.hostname !== 'localhost' &&
      !parsed.hostname.endsWith('.local') &&
      !parsed.hostname.endsWith('.internal')
    ) {
      return parsed.toString();
    }
  } catch {
    // Fall through
  }
  throw new Error('يجب أن يبدأ الرابط الخارجي بـ https:// ويكون صحيحاً.');
}

function sanitizeWhatsappPhone(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = raw.replace(/[^\d+]/g, '').slice(0, 24);
  return cleaned;
}

function validateReceiptDataUrl(dataUrl?: string | null): string | null {
  if (!dataUrl) return null;
  const trimmed = dataUrl.trim();
  if (!trimmed) return null;

  const normalized = trimmed.replace(/\s+/g, '');
  if (normalized.length > 3_200_000) {
    throw new Error('حجم صورة الإيصال يتجاوز الحد المسموح.');
  }

  const match = normalized.match(
    /^data:(image\/(?:png|jpeg|jpg|pjpeg|webp|gif|avif|bmp))(?:;[a-z0-9._-]+=[a-z0-9._-]+)*;base64,([A-Za-z0-9+/=]+)$/i
  );
  if (!match) {
    throw new Error('صيغة صورة الإيصال غير صالحة. يرجى اختيار صورة صالحة.');
  }

  const headBytes = Buffer.from(match[2].slice(0, 64), 'base64');
  if (!hasValidImageMagicBytes(match[1], headBytes)) {
    throw new Error('ملف الإيصال المرفوع ليس صورة حقيقية صالحة.');
  }

  return normalized;
}

const CANONICAL_AUDIO_MIMES: Record<string, string> = {
  'audio/mpeg': 'audio/mpeg',
  'audio/mp3': 'audio/mpeg',
  'audio/x-mpeg': 'audio/mpeg',
  'audio/mpeg3': 'audio/mpeg',
  'audio/x-mpeg-3': 'audio/mpeg',
  'audio/wav': 'audio/wav',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/ogg': 'audio/ogg',
  'audio/x-ogg': 'audio/ogg',
  'application/ogg': 'audio/ogg',
  'audio/opus': 'audio/ogg',
  'audio/webm': 'audio/webm',
  'audio/mp4': 'audio/mp4',
  'audio/m4a': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'audio/mp4a-latm': 'audio/mp4',
  'audio/aac': 'audio/aac',
  'audio/x-aac': 'audio/aac',
  'audio/aacp': 'audio/aac',
  'audio/flac': 'audio/flac',
  'audio/x-flac': 'audio/flac',
  'audio/amr': 'audio/amr',
  'audio/3gpp': 'audio/3gpp',
  'audio/3gpp2': 'audio/3gpp2',
  'audio/mp4a': 'audio/mp4',
  'audio/x-ms-wma': 'audio/x-ms-wma',
};

function validateAudioDataUrl(dataUrl?: string | null): string | null {
  if (!dataUrl) return null;
  const normalized = dataUrl.trim().replace(/\s+/g, '');
  if (!normalized) return null;

  if (normalized.length > 6_200_000) {
    throw new Error('حجم الملف الصوتي يتجاوز الحد المسموح (4.2 ميجابايت).');
  }

  const match = normalized.match(
    /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)(?:;[a-z0-9._-]+=[a-z0-9._-]+)*;base64,([A-Za-z0-9+/=]+)$/i
  );
  if (!match) {
    throw new Error(
      'صيغة الملف الصوتي غير مدعومة. المسموح: MP3 أو M4A أو WAV أو OGG أو AAC.'
    );
  }

  const rawMime = match[1].toLowerCase();
  const canonicalMime = CANONICAL_AUDIO_MIMES[rawMime] || '';
  if (!canonicalMime) {
    throw new Error(
      'صيغة الملف الصوتي غير مدعومة. المسموح: MP3 أو M4A أو WAV أو OGG أو AAC.'
    );
  }

  const headBytes = Buffer.from(match[2].slice(0, 64), 'base64');
  if (!hasValidAudioMagicBytes(canonicalMime, headBytes)) {
    throw new Error('محتوى الملف الصوتي غير صالح أو تالف.');
  }

  return `data:${canonicalMime};base64,${match[2]}`;
}

function validateAudioExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 1024 && !/[\r\n\0]/.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.protocol === 'https:' &&
        !parsed.username &&
        !parsed.password &&
        parsed.hostname &&
        parsed.hostname !== 'localhost' &&
        !parsed.hostname.endsWith('.local') &&
        !parsed.hostname.endsWith('.internal')
      ) {
        return parsed.toString();
      }
    } catch {
      // Fall through to throw
    }
  }
  throw new Error('يجب أن يبدأ رابط الصوت بـ https:// ويكون صحيحاً.');
}

async function getSafeMainStoreSettings(includeInternalBankFields = false) {
  const rows = await db
    .select({
      id: storeSettings.id,
      key: storeSettings.key,
      announcementText: storeSettings.announcementText,
      announcementEnabled: storeSettings.announcementEnabled,
      entryCardTitle: storeSettings.entryCardTitle,
      entryCardSubtitle: storeSettings.entryCardSubtitle,
      entryCardImageUrl: storeSettings.entryCardImageUrl,
      appsCardFrameUrl: storeSettings.appsCardFrameUrl,
      depositCardTitle: storeSettings.depositCardTitle,
      depositCardSubtitle: storeSettings.depositCardSubtitle,
      depositCardImageUrl: storeSettings.depositCardImageUrl,
      depositCardFrameUrl: storeSettings.depositCardFrameUrl,
      activeAppFrameId: storeSettings.activeAppFrameId,
      whatsappEnabled: storeSettings.whatsappEnabled,
      whatsappNumber1: storeSettings.whatsappNumber1,
      whatsappNumber2: storeSettings.whatsappNumber2,
      whatsappChannelUrl: storeSettings.whatsappChannelUrl,
      whatsappChannelLabel: storeSettings.whatsappChannelLabel,
      ...(includeInternalBankFields
        ? {
            bankAccountName: storeSettings.bankAccountName,
            bankIban: storeSettings.bankIban,
          }
        : {}),
      vodafoneCashNumber: storeSettings.vodafoneCashNumber,
      instapayHandle: storeSettings.instapayHandle,
      etisalatOrangeNumber: storeSettings.etisalatOrangeNumber,
      egpExchangeRate: storeSettings.egpExchangeRate,
      musicMode: storeSettings.musicMode,
      musicPreset: storeSettings.musicPreset,
      musicUrl: storeSettings.musicUrl,
      musicFileName: storeSettings.musicFileName,
      hasCustomMusicFile: sql<boolean>`(${storeSettings.musicFileData} is not null and ${storeSettings.musicFileData} <> '')`,
      musicVolume: storeSettings.musicVolume,
      fallingGemsEnabled: storeSettings.fallingGemsEnabled,
      maintenanceMode: storeSettings.maintenanceMode,
      maintenanceMessage: storeSettings.maintenanceMessage,
      betaNoticeEnabled: storeSettings.betaNoticeEnabled,
      betaNoticeMessage: storeSettings.betaNoticeMessage,
      updatedAt: storeSettings.updatedAt,
    })
    .from(storeSettings)
    .where(eq(storeSettings.key, 'main'))
    .limit(1);

  return rows[0] ?? null;
}

export async function getCustomMusicAudioPayload() {
  const [row] = await db
    .select({
      musicFileData: storeSettings.musicFileData,
    })
    .from(storeSettings)
    .where(eq(storeSettings.key, 'main'))
    .limit(1);

  if (!row?.musicFileData) return null;
  const normalized = row.musicFileData.trim().replace(/\s+/g, '');
  const match = normalized.match(
    /^data:([a-z0-9.+-]+\/[a-z0-9.+-]+)(?:;[a-z0-9._-]+=[a-z0-9._-]+)*;base64,([A-Za-z0-9+/=]+)$/i
  );
  if (!match) return null;

  const rawMime = match[1].toLowerCase();
  const mimeType = CANONICAL_AUDIO_MIMES[rawMime] || null;
  if (!mimeType) return null;

  const buffer = Buffer.from(match[2], 'base64');
  return { mimeType, buffer };
}

async function safeFetchPublicHttps(
  rawUrl: string,
  init: Omit<RequestInit, 'redirect'>,
  maxRedirects = 2
): Promise<Response> {
  let currentUrl = await assertSafePublicHttpsUrl(rawUrl);
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const res = await fetch(currentUrl.toString(), {
      ...init,
      redirect: 'manual',
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location || hop === maxRedirects) {
        return res;
      }
      const nextUrl = new URL(location, currentUrl);
      currentUrl = await assertSafePublicHttpsUrl(nextUrl.toString());
      continue;
    }
    return res;
  }
  throw new Error('تجاوز عدد مرات إعادة التوجيه المسموح.');
}

const TIKTOK_CDN_HOST_SUFFIXES = [
  '.tiktokcdn.com',
  '.tiktokcdn-eu.com',
  '.tiktokcdn-us.com',
  '.muscdn.com',
  '.byteoversea.com',
  '.ibytedtos.com',
];

async function fetchSafeAvatarDataUrl(
  rawImageUrl: string,
  allowAnyPublicHttpsHost: boolean
): Promise<string | null> {
  try {
    const trimmed = rawImageUrl.trim();
    if (trimmed.startsWith('data:image/')) {
      const valid = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(
        trimmed
      );
      return valid && trimmed.length <= 600_000 ? trimmed : null;
    }
    const url = await assertSafePublicHttpsUrl(
      trimmed,
      allowAnyPublicHttpsHost ? undefined : TIKTOK_CDN_HOST_SUFFIXES
    );
    const res = await fetch(url.toString(), {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(4000),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ForYouStore/1.0)',
      },
    });
    if (!res.ok) return null;
    const rawContentType = (res.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    const mime =
      rawContentType === 'image/jpg' ? 'image/jpeg' : rawContentType;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) {
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0 || buf.length > 400_000) {
      return null;
    }
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

export async function listActiveAppsWithPackages() {
  try {
    await ensureSeeded();

    const activeApps = await db
      .select({
        id: apps.id,
        slug: apps.slug,
        name: apps.name,
        nameAr: apps.nameAr,
        category: apps.category,
        currencyUnit: apps.currencyUnit,
        descriptionAr: apps.descriptionAr,
        idHelperAr: apps.idHelperAr,
        imageUrl: apps.imageUrl,
        trackStock: apps.trackStock,
        coinStock: apps.coinStock,
        rateCoins: apps.rateCoins,
        ratePriceCents: apps.ratePriceCents,
        minCoins: apps.minCoins,
        tieredPricingEnabled: apps.tieredPricingEnabled,
        profitTiersJson: apps.profitTiersJson,
        costRatePriceCents: apps.costRatePriceCents,
        isActive: apps.isActive,
        sortOrder: apps.sortOrder,
        createdAt: apps.createdAt,
      })
      .from(apps)
      .where(eq(apps.isActive, true))
      .orderBy(asc(apps.sortOrder), asc(apps.id));

    if (activeApps.length === 0) return [];

    const appIds = activeApps.map((a) => a.id);
    const activePackages = await db
      .select()
      .from(packages)
      .where(and(inArray(packages.appId, appIds), eq(packages.isActive, true)))
      .orderBy(asc(packages.sortOrder), asc(packages.coinsAmount));

    const pkgByApp = new Map<number, typeof activePackages>();
    for (const pkg of activePackages) {
      const list = pkgByApp.get(pkg.appId) ?? [];
      list.push(pkg);
      pkgByApp.set(pkg.appId, list);
    }

    return activeApps.map(
      ({ profitTiersJson, costRatePriceCents, tieredPricingEnabled, ...safeApp }) => ({
        ...safeApp,
        tieredPricingEnabled: Boolean(tieredPricingEnabled),
        sellTiers: buildPublicSellTiers({
          tieredPricingEnabled,
          profitTiersJson,
          costRatePriceCents,
          ratePriceCents: safeApp.ratePriceCents,
        }),
        packages: pkgByApp.get(safeApp.id) ?? [],
      })
    );
  } catch (error) {
    console.error('Failed to list active apps:', error);
    throw new Error('تعذر تحميل قائمة التطبيقات المتاحة حالياً.', { cause: error });
  }
}

export async function getPublicStorefront() {
  try {
    await ensureSeeded();

    const [
      activeApps,
      activeBanners,
      settings,
      activeDepositMethods,
      allFrames,
      activeSections,
      activeSectionItems,
      activeVipRows,
    ] = await Promise.all([
      listActiveAppsWithPackages(),
      db
        .select()
        .from(banners)
        .where(eq(banners.isActive, true))
        .orderBy(asc(banners.sortOrder), asc(banners.id)),
      getSafeMainStoreSettings(false),
      db
        .select()
        .from(depositMethods)
        .where(
          and(
            eq(depositMethods.isActive, true),
            ne(depositMethods.slug, 'bank_transfer'),
            ne(depositMethods.imageUrl, 'icon:bank')
          )
        )
        .orderBy(asc(depositMethods.sortOrder), asc(depositMethods.id)),
      db
        .select()
        .from(appFrames)
        .orderBy(asc(appFrames.sortOrder), asc(appFrames.id)),
      db
        .select()
        .from(customSections)
        .where(eq(customSections.isActive, true))
        .orderBy(asc(customSections.sortOrder), asc(customSections.id)),
      db
        .select()
        .from(customSectionItems)
        .where(eq(customSectionItems.isActive, true))
        .orderBy(asc(customSectionItems.sortOrder), asc(customSectionItems.id)),
      db
        .select({
          id: vipSpotlights.id,
          kind: vipSpotlights.kind,
          title: vipSpotlights.title,
          subtitle: vipSpotlights.subtitle,
          badgeText: vipSpotlights.badgeText,
          avatarUrl: vipSpotlights.avatarUrl,
          frameStyle: vipSpotlights.frameStyle,
          totalSpentCents: vipSpotlights.totalSpentCents,
          showAmount: vipSpotlights.showAmount,
          locationText: vipSpotlights.locationText,
          displayDays: vipSpotlights.displayDays,
          startsAt: vipSpotlights.startsAt,
          expiresAt: vipSpotlights.expiresAt,
          isActive: vipSpotlights.isActive,
          sortOrder: vipSpotlights.sortOrder,
        })
        .from(vipSpotlights)
        .where(
          and(
            eq(vipSpotlights.isActive, true),
            sql`(${vipSpotlights.expiresAt} is null or ${vipSpotlights.expiresAt} > now())`
          )
        )
        .orderBy(asc(vipSpotlights.sortOrder), asc(vipSpotlights.id)),
    ]);

    const activeAppFrame =
      settings?.activeAppFrameId !== null && settings?.activeAppFrameId !== undefined
        ? allFrames.find((f) => f.id === settings.activeAppFrameId) ?? null
        : null;

    const itemsBySection = new Map<number, typeof activeSectionItems>();
    for (const item of activeSectionItems) {
      const list = itemsBySection.get(item.sectionId) ?? [];
      list.push(item);
      itemsBySection.set(item.sectionId, list);
    }

    return {
      apps: activeApps,
      banners: activeBanners,
      settings,
      activeAppFrame,
      appFrames: allFrames,
      customSections: activeSections.map((sec) => ({
        ...sec,
        items: itemsBySection.get(sec.id) ?? [],
      })),
      vipSpotlights: activeVipRows,
      depositMethods: activeDepositMethods.filter(
        (m) => !m.nameAr.includes('بنك') && !m.accountLabelAr.includes('بنك')
      ),
    };
  } catch (error) {
    console.error('Failed to load storefront data:', error);
    throw new Error('تعذر تحميل بيانات المتجر.', { cause: error });
  }
}

function normalizeAccountKey(appSlug: string, rawTargetId: string): string {
  const trimmed = rawTargetId.trim();
  if (appSlug === 'tiktok') {
    return trimmed.replace(/^@+/, '').toLowerCase();
  }
  return trimmed.toLowerCase();
}

async function upsertVerifiedAccountCache(input: {
  appId: number;
  appSlug: string;
  targetUserId: string;
  displayName: string;
  avatarUrl: string | null;
  source: 'tiktok' | 'live_api' | 'admin';
}) {
  const cleanTargetId = input.targetUserId.trim().slice(0, 80);
  const normalizedKey = normalizeAccountKey(input.appSlug, cleanTargetId);
  const cleanName = input.displayName.trim().slice(0, 80);
  if (!cleanTargetId || !normalizedKey || !cleanName) return null;

  const [existing] = await db
    .select()
    .from(verifiedAppAccounts)
    .where(
      and(
        eq(verifiedAppAccounts.appId, input.appId),
        eq(verifiedAppAccounts.normalizedKey, normalizedKey)
      )
    )
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(verifiedAppAccounts)
      .set({
        targetUserId: cleanTargetId,
        displayName: cleanName,
        avatarUrl: input.avatarUrl ?? existing.avatarUrl,
        source: input.source,
        verifiedAt: new Date(),
      })
      .where(eq(verifiedAppAccounts.id, existing.id))
      .returning();
    return updated;
  }

  const [created] = await db
    .insert(verifiedAppAccounts)
    .values({
      appId: input.appId,
      targetUserId: cleanTargetId,
      normalizedKey,
      displayName: cleanName,
      avatarUrl: input.avatarUrl,
      source: input.source,
    })
    .returning();
  return created;
}

async function lookupLiveTikTokProfile(handle: string): Promise<{
  found: boolean;
  notFoundConfirmed: boolean;
  uniqueId?: string;
  displayName?: string;
  avatarUrl?: string | null;
}> {
  const safeHandle = handle.replace(/^@+/, '').trim();
  if (!/^[A-Za-z0-9._]{2,30}$/.test(safeHandle)) {
    return { found: false, notFoundConfirmed: true };
  }

  try {
    const res = await safeFetchPublicHttps(
      `https://www.tiktok.com/@${encodeURIComponent(safeHandle)}`,
      {
        method: 'GET',
        signal: AbortSignal.timeout(5500),
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
        },
      }
    );

    if (res.ok) {
      const html = await res.text();
      const match = html.match(
        /<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application\/json">([\s\S]*?)<\/script>/
      );
      if (match?.[1]) {
        const parsed = JSON.parse(match[1]) as {
          __DEFAULT_SCOPE__?: {
            'webapp.user-detail'?: {
              statusCode?: number;
              userInfo?: {
                user?: {
                  uniqueId?: string;
                  nickname?: string;
                  avatarMedium?: string;
                  avatarThumb?: string;
                  avatarLarger?: string;
                };
              };
            };
          };
        };
        const detail = parsed.__DEFAULT_SCOPE__?.['webapp.user-detail'];
        const user = detail?.userInfo?.user;
        if (detail?.statusCode === 10221 || detail?.statusCode === 10202) {
          return { found: false, notFoundConfirmed: true };
        }
        if (user && (user.nickname || user.uniqueId)) {
          const rawAvatar =
            user.avatarMedium || user.avatarThumb || user.avatarLarger || '';
          const avatarUrl = rawAvatar
            ? await fetchSafeAvatarDataUrl(rawAvatar, false)
            : null;
          return {
            found: true,
            notFoundConfirmed: false,
            uniqueId: user.uniqueId || safeHandle,
            displayName: (user.nickname || `@${user.uniqueId || safeHandle}`).trim(),
            avatarUrl,
          };
        }
        if (detail) {
          return { found: false, notFoundConfirmed: true };
        }
      }
    }
  } catch {
    // Fall through to oEmbed fallback
  }

  try {
    const oembedRes = await safeFetchPublicHttps(
      `https://www.tiktok.com/oembed?url=${encodeURIComponent(
        `https://www.tiktok.com/@${safeHandle}`
      )}`,
      {
        method: 'GET',
        signal: AbortSignal.timeout(4000),
      }
    );
    if (oembedRes.ok) {
      const ojson = (await oembedRes.json()) as {
        author_name?: string;
        author_unique_id?: string;
      };
      if (ojson?.author_name) {
        return {
          found: true,
          notFoundConfirmed: false,
          uniqueId: ojson.author_unique_id || safeHandle,
          displayName: ojson.author_name.trim(),
          avatarUrl: null,
        };
      }
    }
  } catch {
    // Ignored
  }

  return { found: false, notFoundConfirmed: false };
}

async function lookupExternalVerificationApi(input: {
  endpointUrl: string;
  apiKey: string | null;
  appSlug: string;
  targetUserId: string;
}): Promise<{
  found: boolean;
  notFoundConfirmed: boolean;
  errorMessage?: string;
  displayName?: string;
  avatarUrl?: string | null;
}> {
  try {
    let rawTargetUrl = input.endpointUrl.trim();
    if (rawTargetUrl.includes('{id}') || rawTargetUrl.includes('{slug}')) {
      rawTargetUrl = rawTargetUrl
        .replace(/\{id\}/g, encodeURIComponent(input.targetUserId))
        .replace(/\{slug\}/g, encodeURIComponent(input.appSlug));
    } else {
      const sep = rawTargetUrl.includes('?') ? '&' : '?';
      rawTargetUrl = `${rawTargetUrl}${sep}id=${encodeURIComponent(
        input.targetUserId
      )}&app=${encodeURIComponent(input.appSlug)}`;
    }

    const safeUrl = await assertSafePublicHttpsUrl(rawTargetUrl);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'ForYouStore-IDVerifier/1.0',
    };
    if (input.apiKey) {
      headers.Authorization = `Bearer ${input.apiKey}`;
      headers['X-Api-Key'] = input.apiKey;
    }

    const res = await fetch(safeUrl.toString(), {
      method: 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(5500),
      headers,
    });

    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (
      res.status === 404 ||
      data?.valid === false ||
      data?.found === false
    ) {
      return {
        found: false,
        notFoundConfirmed: true,
        errorMessage:
          typeof data?.message === 'string' && data.message.trim()
            ? data.message.trim()
            : undefined,
      };
    }

    if (!res.ok || !data) {
      return { found: false, notFoundConfirmed: false };
    }

    const payload =
      (data.user as Record<string, unknown> | undefined) ??
      (data.data as Record<string, unknown> | undefined) ??
      data;

    const rawName =
      payload.displayName ??
      payload.nickname ??
      payload.name ??
      payload.username ??
      payload.accountName;

    if (typeof rawName !== 'string' || !rawName.trim()) {
      return { found: false, notFoundConfirmed: false };
    }

    const rawAvatar =
      payload.avatarUrl ??
      payload.avatar ??
      payload.photo ??
      payload.headImg ??
      payload.img ??
      payload.picture;

    const avatarUrl =
      typeof rawAvatar === 'string' && rawAvatar.trim()
        ? await fetchSafeAvatarDataUrl(rawAvatar.trim(), true)
        : null;

    return {
      found: true,
      notFoundConfirmed: false,
      displayName: rawName.trim().slice(0, 80),
      avatarUrl,
    };
  } catch {
    return { found: false, notFoundConfirmed: false };
  }
}

export async function verifyTargetIdForApp(appSlug: string, rawTargetId: string) {
  try {
    await ensureSeeded();

    const cleanId = rawTargetId.trim();
    const [app] = await db
      .select()
      .from(apps)
      .where(and(eq(apps.slug, appSlug), eq(apps.isActive, true)))
      .limit(1);

    if (!app) {
      return { valid: false, message: 'التطبيق المحدد غير متاح حالياً.' };
    }

    if (cleanId.length < 3 || cleanId.length > 32) {
      return {
        valid: false,
        message: 'يجب أن يتراوح طول رقم المعرف (ID) بين 4 و 32 خانة.',
      };
    }

    if (app.slug === 'tiktok') {
      const handleValid = /^@?[A-Za-z0-9._]{2,30}$/.test(cleanId);
      if (!handleValid) {
        return {
          valid: false,
          message: 'يرجى إدخال اسم مستخدم TikTok صحيح (أحرف إنجليزية وأرقام فقط).',
        };
      }
      const normalizedHandle = cleanId.replace(/^@+/, '');
      const normalizedDisplayId = `@${normalizedHandle}`;
      const liveProfile = await lookupLiveTikTokProfile(normalizedHandle);
      if (liveProfile.notFoundConfirmed) {
        return {
          valid: false,
          message: 'لم يتم العثور على حساب TikTok بهذا اليوزر. تأكد من صحة المعرف.',
        };
      }
      if (liveProfile.found && liveProfile.displayName) {
        const finalId = `@${liveProfile.uniqueId || normalizedHandle}`;
        await upsertVerifiedAccountCache({
          appId: app.id,
          appSlug: app.slug,
          targetUserId: finalId,
          displayName: liveProfile.displayName,
          avatarUrl: liveProfile.avatarUrl ?? null,
          source: 'tiktok',
        });
        return {
          valid: true,
          profileFound: true,
          normalizedId: finalId,
          displayName: liveProfile.displayName,
          avatarUrl: liveProfile.avatarUrl ?? null,
          source: 'tiktok',
          accountHint: `حساب موثق: ${liveProfile.displayName}`,
        };
      }
      // Fallback to verified directory cache if live lookup temporarily throttled
      const [cachedTikTok] = await db
        .select()
        .from(verifiedAppAccounts)
        .where(
          and(
            eq(verifiedAppAccounts.appId, app.id),
            eq(verifiedAppAccounts.normalizedKey, normalizedHandle.toLowerCase())
          )
        )
        .limit(1);
      if (cachedTikTok) {
        return {
          valid: true,
          profileFound: true,
          normalizedId: cachedTikTok.targetUserId,
          displayName: cachedTikTok.displayName,
          avatarUrl: cachedTikTok.avatarUrl,
          source: cachedTikTok.source,
          accountHint: `حساب موثق: ${cachedTikTok.displayName}`,
        };
      }
      return {
        valid: true,
        profileFound: false,
        normalizedId: normalizedDisplayId,
        displayName: null,
        avatarUrl: null,
        source: 'format',
        accountHint: `تنسيق حساب TikTok صحيح (${normalizedDisplayId})`,
      };
    }

    if (cleanId.length < 4) {
      return {
        valid: false,
        message: 'يجب أن يتراوح طول رقم المعرف (ID) بين 4 و 32 خانة.',
      };
    }

    const numericValid = /^[A-Za-z0-9._-]{4,32}$/.test(cleanId);
    if (!numericValid) {
      return {
        valid: false,
        message: `يرجى إدخال معرف صحيح لتطبيق ${app.name} (أرقام أو أحرف إنجليزية).`,
      };
    }

    // Check Admin-configured external lookup API if present
    if (app.verifyEndpointUrl) {
      const apiResult = await lookupExternalVerificationApi({
        endpointUrl: app.verifyEndpointUrl,
        apiKey: app.verifyApiKey ?? null,
        appSlug: app.slug,
        targetUserId: cleanId,
      });
      if (apiResult.notFoundConfirmed) {
        return {
          valid: false,
          message:
            apiResult.errorMessage ||
            `لم يتم العثور على حساب بهذا المعرف داخل ${app.name}.`,
        };
      }
      if (apiResult.found && apiResult.displayName) {
        await upsertVerifiedAccountCache({
          appId: app.id,
          appSlug: app.slug,
          targetUserId: cleanId,
          displayName: apiResult.displayName,
          avatarUrl: apiResult.avatarUrl ?? null,
          source: 'live_api',
        });
        return {
          valid: true,
          profileFound: true,
          normalizedId: cleanId,
          displayName: apiResult.displayName,
          avatarUrl: apiResult.avatarUrl ?? null,
          source: 'live_api',
          accountHint: `حساب موثق: ${apiResult.displayName}`,
        };
      }
    }

    // Built-in public live lookup for popular platforms when no custom endpoint overrides it
    if (!app.verifyEndpointUrl && (app.slug === 'bigo-live' || app.slug === 'likee')) {
      const publicProfile = await lookupPublicPlatformProfile(app.slug, cleanId);
      if (publicProfile?.found && publicProfile.displayName) {
        await upsertVerifiedAccountCache({
          appId: app.id,
          appSlug: app.slug,
          targetUserId: cleanId,
          displayName: publicProfile.displayName,
          avatarUrl: publicProfile.avatarUrl ?? null,
          source: 'live_api',
        });
        return {
          valid: true,
          profileFound: true,
          normalizedId: cleanId,
          displayName: publicProfile.displayName,
          avatarUrl: publicProfile.avatarUrl ?? null,
          source: 'live_api',
          accountHint: `حساب موثق: ${publicProfile.displayName}`,
        };
      }
    }

    // Check PostgreSQL verified accounts directory (populated by Admin or previous API checks)
    const normalizedKey = normalizeAccountKey(app.slug, cleanId);
    const [knownAccount] = await db
      .select()
      .from(verifiedAppAccounts)
      .where(
        and(
          eq(verifiedAppAccounts.appId, app.id),
          eq(verifiedAppAccounts.normalizedKey, normalizedKey)
        )
      )
      .limit(1);

    if (knownAccount) {
      return {
        valid: true,
        profileFound: true,
        normalizedId: knownAccount.targetUserId,
        displayName: knownAccount.displayName,
        avatarUrl: knownAccount.avatarUrl,
        source: knownAccount.source,
        accountHint: `حساب موثق: ${knownAccount.displayName}`,
      };
    }

    return {
      valid: true,
      profileFound: false,
      normalizedId: cleanId,
      displayName: null,
      avatarUrl: null,
      source: 'format',
      accountHint: `معرف ${app.name} صالح ومؤهل للشحن الفوري`,
    };
  } catch (error) {
    console.error('Error verifying target ID:', error);
    throw new Error('تعذر التحقق من رقم المعرف حالياً.', { cause: error });
  }
}

async function lookupPublicPlatformProfile(
  appSlug: string,
  targetUserId: string
): Promise<{ found: boolean; displayName?: string; avatarUrl?: string | null } | null> {
  try {
    let targetUrl: string | null = null;
    if (appSlug === 'bigo-live') {
      targetUrl = `https://www.bigo.tv/user/${encodeURIComponent(targetUserId)}`;
    } else if (appSlug === 'likee') {
      targetUrl = `https://likee.video/@${encodeURIComponent(targetUserId.replace(/^@+/, ''))}`;
    }
    if (!targetUrl) return null;

    const res = await safeFetchPublicHttps(targetUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(3800),
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        'Accept-Language': 'ar,en-US;q=0.9,en;q=0.8',
      },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const ogTitle =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1] ??
      null;
    const ogImage =
      html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1] ??
      null;

    if (!ogTitle) return null;
    const cleanedTitle = ogTitle
      .replace(/\s*[-|•].*?(Bigo|BIGO|Likee).*$/i, '')
      .trim()
      .slice(0, 80);

    if (
      !cleanedTitle ||
      /^(BIGO LIVE|Bigo Live|Likee|Login|Sign In)$/i.test(cleanedTitle)
    ) {
      return null;
    }

    const avatarUrl =
      ogImage && /^https:\/\//.test(ogImage)
        ? await fetchSafeAvatarDataUrl(ogImage, true)
        : null;

    return {
      found: true,
      displayName: cleanedTitle,
      avatarUrl,
    };
  } catch {
    return null;
  }
}

export async function adminUpsertVerifiedAppAccount(input: {
  appId: number;
  targetUserId: string;
  displayName: string;
  avatarUrl?: string | null;
}) {
  try {
    const [appRow] = await db
      .select({ id: apps.id, slug: apps.slug })
      .from(apps)
      .where(eq(apps.id, input.appId))
      .limit(1);
    if (!appRow) {
      throw new Error('التطبيق المختار غير موجود.');
    }
    const cleanTargetId = input.targetUserId.trim().slice(0, 80);
    const cleanName = input.displayName.trim().slice(0, 80);
    if (cleanTargetId.length < 3) {
      throw new Error('رقم الـ ID يجب أن لا يقل عن 3 خانات.');
    }
    if (cleanName.length < 2) {
      throw new Error('اسم الشخص يجب أن لا يقل عن حرفين.');
    }

    let safeAvatar: string | null = null;
    if (input.avatarUrl && input.avatarUrl.trim()) {
      const validated = validateImageUrlOrDataUrl(input.avatarUrl, '');
      safeAvatar = validated || null;
    }

    return await upsertVerifiedAccountCache({
      appId: appRow.id,
      appSlug: appRow.slug,
      targetUserId: cleanTargetId,
      displayName: cleanName,
      avatarUrl: safeAvatar,
      source: 'admin',
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to save verified app account:', error);
    throw new Error('تعذر حفظ بيانات الحساب الموثق.', { cause: error });
  }
}

export async function adminDeleteVerifiedAppAccount(accountId: number) {
  try {
    const [deleted] = await db
      .delete(verifiedAppAccounts)
      .where(eq(verifiedAppAccounts.id, accountId))
      .returning();
    if (!deleted) {
      throw new Error('سجل الحساب الموثق غير موجود.');
    }
    return deleted;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to delete verified app account:', error);
    throw new Error('تعذر حذف سجل الحساب.', { cause: error });
  }
}

export interface CreateOrderInput {
  userId?: number | null;
  isAdmin?: boolean;
  appId: number;
  packageId?: number | null;
  coinsAmount?: number | null;
  targetUserId: string;
  targetAccountName?: string | null;
  paymentMethod: string;
  receiptImageData?: string | null;
  customerNote?: string | null;
}

export async function createTopUpOrder(input: CreateOrderInput) {
  try {
    await ensureSeeded();

    const cleanTargetId = input.targetUserId.trim();
    if (
      cleanTargetId.length < 4 ||
      cleanTargetId.length > 32 ||
      /[\r\n\t\0<>]/.test(cleanTargetId)
    ) {
      throw new Error('رقم المعرف (ID) غير صالح.');
    }

    if (!VALID_PAYMENT_METHODS.includes(input.paymentMethod as PaymentMethodValue)) {
      throw new Error('الدفع متاح عبر رصيد المحفظة بالمنصة فقط. يرجى شحن المحفظة أولاً.');
    }

    if (!input.userId) {
      throw new Error('يجب تسجيل الدخول بحسابك أولاً للدفع من رصيد المحفظة.');
    }

    const createdOrder = await db.transaction(async (tx) => {
      const [settingsRow] = await tx
        .select({
          maintenanceMode: storeSettings.maintenanceMode,
          maintenanceMessage: storeSettings.maintenanceMessage,
        })
        .from(storeSettings)
        .where(eq(storeSettings.key, 'main'))
        .limit(1);

      if (settingsRow?.maintenanceMode && !input.isAdmin) {
        throw new Error(
          settingsRow.maintenanceMessage ||
            'عذراً، جاري تحديث المنصة حالياً. يرجى المحاولة بعد دقائق.'
        );
      }

      const [app] = await tx
        .select()
        .from(apps)
        .where(and(eq(apps.id, input.appId), eq(apps.isActive, true)))
        .limit(1);

      if (!app) {
        throw new Error('التطبيق المطلوب غير متاح للشحن حالياً.');
      }

      let resolvedPackageId: number | null = null;
      let orderTitle = '';
      let coinsAmount = 0;
      let bonusCoins = 0;
      let priceCents = 0;

      const requestedCoins =
        input.coinsAmount !== undefined && input.coinsAmount !== null
          ? Number(input.coinsAmount)
          : null;

      if (requestedCoins !== null) {
        if (
          !Number.isInteger(requestedCoins) ||
          requestedCoins < 1 ||
          requestedCoins > 50_000_000
        ) {
          throw new Error('يرجى إدخال كمية كوينز صحيحة.');
        }

        const minAllowed = Math.max(1, app.minCoins || 1);
        if (requestedCoins < minAllowed) {
          throw new Error(
            `الحد الأدنى للشحن في ${app.name} هو ${new Intl.NumberFormat('en-US').format(minAllowed)} ${app.currencyUnit}.`
          );
        }

        const safeRateCoins = Math.max(1, app.rateCoins || 1000);
        const safeRatePriceCents = Math.max(1, app.ratePriceCents || 100);
        coinsAmount = requestedCoins;
        bonusCoins = 0;
        const sellTiers = buildPublicSellTiers({
          tieredPricingEnabled: app.tieredPricingEnabled,
          profitTiersJson: app.profitTiersJson,
          costRatePriceCents: app.costRatePriceCents,
          ratePriceCents: safeRatePriceCents,
        });
        const computedPrice = resolvePriceForCoinsWithTiers({
          coinsAmount,
          rateCoins: safeRateCoins,
          ratePriceCents: safeRatePriceCents,
          tieredPricingEnabled: app.tieredPricingEnabled,
          sellTiers,
        }).priceCents;
        if (!Number.isSafeInteger(computedPrice) || computedPrice > 100_000_000) {
          throw new Error('قيمة الطلب تتجاوز الحد المسموح للطلب الواحد.');
        }
        priceCents = Math.max(1, computedPrice);
        orderTitle = `${new Intl.NumberFormat('en-US').format(coinsAmount)} ${app.currencyUnit}`;
      } else if (input.packageId !== undefined && input.packageId !== null) {
        const [pkg] = await tx
          .select()
          .from(packages)
          .where(
            and(
              eq(packages.id, input.packageId),
              eq(packages.appId, app.id),
              eq(packages.isActive, true)
            )
          )
          .limit(1);

        if (!pkg) {
          throw new Error('الكمية أو الباقة المختارة غير متاحة حالياً.');
        }

        resolvedPackageId = pkg.id;
        orderTitle = pkg.title;
        coinsAmount = pkg.coinsAmount;
        bonusCoins = pkg.bonusCoins;
        priceCents = pkg.priceCents;
      } else {
        throw new Error('يرجى تحديد كمية الكوينز المطلوبة للشحن.');
      }

      const safeRateCoinsForCost = Math.max(1, app.rateCoins || 1000);
      const totalDeliveredCoins = coinsAmount + bonusCoins;
      const costCentsSnapshot =
        app.costRatePriceCents > 0
          ? Math.max(0, Math.round((totalDeliveredCoins * app.costRatePriceCents) / safeRateCoinsForCost))
          : null;
      const profitCentsSnapshot =
        costCentsSnapshot !== null ? priceCents - costCentsSnapshot : null;

      const neededCoins = coinsAmount + bonusCoins;
      if (app.trackStock) {
        const [updatedStockApp] = await tx
          .update(apps)
          .set({
            coinStock: sql`${apps.coinStock} - ${neededCoins}`,
          })
          .where(and(eq(apps.id, app.id), gte(apps.coinStock, neededCoins)))
          .returning({ coinStock: apps.coinStock });

        if (!updatedStockApp) {
          throw new Error(
            `عذراً، المخزون المتاح من ${app.currencyUnit} لتطبيق ${app.name} لا يكفي حالياً لهذه الكمية.`
          );
        }
      }

      const randomDigits = crypto.randomInt(10_000_000, 99_999_999);
      const orderNumber = `FY-${randomDigits}`;
      const initialStatus: OrderStatusValue = 'processing';

      let balanceAfterDeduction: number | null = null;
      if (input.paymentMethod === 'wallet' && input.userId) {
        const [updatedUser] = await tx
          .update(users)
          .set({
            walletBalanceCents: sql`${users.walletBalanceCents} - ${priceCents}`,
          })
          .where(
            and(
              eq(users.id, input.userId),
              gte(users.walletBalanceCents, priceCents)
            )
          )
          .returning({ walletBalanceCents: users.walletBalanceCents });

        if (!updatedUser) {
          throw new Error(
            'رصيد محفظتك غير كافٍ لإتمام هذه العملية. يرجى إيداع رصيد في المحفظة أولاً.'
          );
        }
        balanceAfterDeduction = updatedUser.walletBalanceCents;
      }

      const [created] = await tx
        .insert(orders)
        .values({
          orderNumber,
          userId: input.userId ?? null,
          appId: app.id,
          packageId: resolvedPackageId,
          appNameSnapshot: app.name,
          packageTitleSnapshot: orderTitle,
          coinsAmountSnapshot: coinsAmount,
          bonusCoinsSnapshot: bonusCoins,
          priceCentsSnapshot: priceCents,
          costCentsSnapshot,
          profitCentsSnapshot,
          targetUserId: cleanTargetId,
          targetAccountName: input.targetAccountName?.trim().slice(0, 80) || null,
          paymentMethod: input.paymentMethod,
          receiptImageData: null,
          customerNote: input.customerNote?.trim().slice(0, 300) || null,
          status: initialStatus,
        })
        .returning();

      if (
        input.paymentMethod === 'wallet' &&
        input.userId &&
        balanceAfterDeduction !== null
      ) {
        await tx.insert(walletTransactions).values({
          userId: input.userId,
          type: 'order_payment',
          amountCents: -priceCents,
          balanceAfterCents: balanceAfterDeduction,
          descriptionAr: `شحن ${app.name} — ${orderTitle} (حساب ${cleanTargetId})`,
          referenceCode: orderNumber,
        });
      }

      await notifyActiveAdmins(tx, {
        type: 'order_new',
        title: `طلب شحن جديد ${orderNumber}`,
        body: `${app.name} — ${orderTitle} ($${(priceCents / 100).toFixed(2)}) للمعرف ${cleanTargetId}`,
        linkPath: '/admin',
      });

      return created;
    });

    let finalOrder = createdOrder;
    try {
      const dispatched = await dispatchOrderToSupplier(createdOrder.id, {
        isAuto: true,
      });
      if (dispatched) {
        finalOrder = dispatched;
      }
    } catch (dispatchErr) {
      console.warn('Auto supplier dispatch skipped/deferred:', dispatchErr);
    }

    const { costCentsSnapshot: _c, profitCentsSnapshot: _p, ...publicOrder } = finalOrder;
    return publicOrder;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Create order failed:', error);
    throw new Error('تعذر إنشاء الطلب في قاعدة البيانات.', { cause: error });
  }
}

function maskIdentifier(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length <= 2) return '**';
  if (trimmed.length <= 5) {
    return `${trimmed[0]}${'*'.repeat(trimmed.length - 2)}${trimmed[trimmed.length - 1]}`;
  }
  const prefix = trimmed.slice(0, 2);
  const suffix = trimmed.slice(-2);
  const stars = '*'.repeat(Math.min(6, trimmed.length - 4));
  return `${prefix}${stars}${suffix}`;
}

export async function trackOrderByNumber(
  rawOrderNumber: string,
  viewer?: { viewerUserId?: number | null; viewerIsAdmin?: boolean }
) {
  try {
    await ensureSeeded();

    const normalized = rawOrderNumber.trim().toUpperCase();
    if (!normalized || normalized.length < 4 || normalized.length > 32) {
      return null;
    }

    const [order] = await db
      .select({
        id: orders.id,
        userId: orders.userId,
        orderNumber: orders.orderNumber,
        appNameSnapshot: orders.appNameSnapshot,
        packageTitleSnapshot: orders.packageTitleSnapshot,
        coinsAmountSnapshot: orders.coinsAmountSnapshot,
        bonusCoinsSnapshot: orders.bonusCoinsSnapshot,
        priceCentsSnapshot: orders.priceCentsSnapshot,
        targetUserId: orders.targetUserId,
        paymentMethod: orders.paymentMethod,
        status: orders.status,
        adminNote: orders.adminNote,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
      })
      .from(orders)
      .where(eq(orders.orderNumber, normalized))
      .limit(1);

    if (!order) return null;

    const isOwnerOfOrder =
      Boolean(viewer?.viewerUserId) &&
      order.userId !== null &&
      order.userId === viewer?.viewerUserId;
    const canSeePrivateFields = Boolean(viewer?.viewerIsAdmin) || isOwnerOfOrder;

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      appNameSnapshot: order.appNameSnapshot,
      packageTitleSnapshot: order.packageTitleSnapshot,
      coinsAmountSnapshot: order.coinsAmountSnapshot,
      bonusCoinsSnapshot: order.bonusCoinsSnapshot,
      priceCentsSnapshot: order.priceCentsSnapshot,
      targetUserId: canSeePrivateFields
        ? order.targetUserId
        : maskIdentifier(order.targetUserId),
      paymentMethod: order.paymentMethod,
      status: order.status,
      adminNote: canSeePrivateFields ? order.adminNote : null,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    };
  } catch (error) {
    console.error('Track order query failed:', error);
    throw new Error('تعذر تتبع حالة الطلب حالياً.', { cause: error });
  }
}

export async function listOrdersForUser(userId: number) {
  try {
    const rows = await db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        appNameSnapshot: orders.appNameSnapshot,
        packageTitleSnapshot: orders.packageTitleSnapshot,
        coinsAmountSnapshot: orders.coinsAmountSnapshot,
        bonusCoinsSnapshot: orders.bonusCoinsSnapshot,
        priceCentsSnapshot: orders.priceCentsSnapshot,
        targetUserId: orders.targetUserId,
        paymentMethod: orders.paymentMethod,
        status: orders.status,
        adminNote: orders.adminNote,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
      })
      .from(orders)
      .where(eq(orders.userId, userId))
      .orderBy(desc(orders.createdAt));

    return rows;
  } catch (error) {
    console.error('Failed to fetch user orders:', error);
    throw new Error('تعذر جلب سجل طلباتك.', { cause: error });
  }
}

export async function getAdminOverview(currentUserIsOwner = false) {
  try {
    await ensureSeeded();

    // Auto-clear expired temporary bans before listing
    const now = new Date();
    await db
      .update(users)
      .set({
        isBanned: false,
        bannedUntil: null,
        banReason: null,
        bannedByUserId: null,
      })
      .where(and(eq(users.isBanned, true), lt(users.bannedUntil, now)));

    const tzRes = await pool.query<{
      today_start: Date;
      month_start: Date;
    }>(
      `SELECT (date_trunc('day', now() AT TIME ZONE 'Africa/Cairo') AT TIME ZONE 'Africa/Cairo') AS today_start,
              (date_trunc('month', now() AT TIME ZONE 'Africa/Cairo') AT TIME ZONE 'Africa/Cairo') AS month_start`
    );
    const startOfToday = tzRes.rows[0]?.today_start
      ? new Date(tzRes.rows[0].today_start)
      : (() => {
          const d = new Date();
          d.setHours(0, 0, 0, 0);
          return d;
        })();
    const startOfMonth = tzRes.rows[0]?.month_start
      ? new Date(tzRes.rows[0].month_start)
      : (() => {
          const d = new Date();
          d.setUTCDate(1);
          d.setUTCHours(0, 0, 0, 0);
          return d;
        })();

    const [salesRow] = await db
      .select({
        totalSalesCents: sql<number>`coalesce(sum(case when ${orders.status} = 'completed' then ${orders.priceCentsSnapshot} else 0 end), 0)::int`,
        pendingOrdersCount: sql<number>`coalesce(sum(case when ${orders.status} in ('pending', 'processing') then 1 else 0 end), 0)::int`,
        totalOrdersCount: sql<number>`count(*)::int`,
      })
      .from(orders);

    const [todayRow] = await db
      .select({
        todayOrdersCount: sql<number>`count(*)::int`,
        todaySalesCents: sql<number>`coalesce(sum(case when ${orders.status} = 'completed' then ${orders.priceCentsSnapshot} else 0 end), 0)::int`,
      })
      .from(orders)
      .where(gte(orders.createdAt, startOfToday));

    const [monthRow] = await db
      .select({
        monthOrdersCount: sql<number>`count(*)::int`,
        monthSalesCents: sql<number>`coalesce(sum(case when ${orders.status} = 'completed' then ${orders.priceCentsSnapshot} else 0 end), 0)::int`,
      })
      .from(orders)
      .where(gte(orders.createdAt, startOfMonth));

    const [
      allOrders,
      allApps,
      allPackages,
      allBanners,
      safeSettings,
      customerRows,
      invitationRows,
      depositRows,
      allDepositMethods,
      ticketRows,
      verifiedAccountRows,
      allFrames,
      allSections,
      allSectionItems,
      safeSuppliers,
      auditLogRows,
      allVipSpotlights,
    ] = await Promise.all([
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(apps).orderBy(asc(apps.sortOrder), asc(apps.id)),
      db
        .select()
        .from(packages)
        .orderBy(asc(packages.appId), asc(packages.sortOrder), asc(packages.coinsAmount)),
      db.select().from(banners).orderBy(asc(banners.sortOrder), asc(banners.id)),
      getSafeMainStoreSettings(),
      db
        .select({
          id: users.id,
          platformCode: users.platformCode,
          email: users.email,
          displayName: users.displayName,
          role: users.role,
          walletBalanceCents: users.walletBalanceCents,
          hasPassword: sql<boolean>`(${users.passwordHash} is not null)`,
          isBanned: users.isBanned,
          bannedUntil: users.bannedUntil,
          banReason: users.banReason,
          createdAt: users.createdAt,
          ordersCount: sql<number>`(select count(*)::int from orders where orders.user_id = users.id)`,
        })
        .from(users)
        .orderBy(desc(users.createdAt)),
      db
        .select({
          id: adminInvitations.id,
          message: adminInvitations.message,
          status: adminInvitations.status,
          createdAt: adminInvitations.createdAt,
          respondedAt: adminInvitations.respondedAt,
          targetUserId: users.id,
          targetPlatformCode: users.platformCode,
          targetName: users.displayName,
          targetEmail: users.email,
        })
        .from(adminInvitations)
        .innerJoin(users, eq(adminInvitations.targetUserId, users.id))
        .orderBy(desc(adminInvitations.createdAt))
        .limit(50),
      db
        .select({
          id: walletDeposits.id,
          depositNumber: walletDeposits.depositNumber,
          userId: walletDeposits.userId,
          method: walletDeposits.method,
          methodNameSnapshot: walletDeposits.methodNameSnapshot,
          amountCents: walletDeposits.amountCents,
          localAmountText: walletDeposits.localAmountText,
          senderReference: walletDeposits.senderReference,
          receiptImageData: walletDeposits.receiptImageData,
          customerNote: walletDeposits.customerNote,
          status: walletDeposits.status,
          adminNote: walletDeposits.adminNote,
          createdAt: walletDeposits.createdAt,
          reviewedAt: walletDeposits.reviewedAt,
          userPlatformCode: users.platformCode,
          userName: users.displayName,
          userEmail: users.email,
        })
        .from(walletDeposits)
        .innerJoin(users, eq(walletDeposits.userId, users.id))
        .orderBy(desc(walletDeposits.createdAt))
        .limit(100),
      db
        .select()
        .from(depositMethods)
        .orderBy(asc(depositMethods.sortOrder), asc(depositMethods.id)),
      db
        .select({
          id: supportTickets.id,
          ticketNumber: supportTickets.ticketNumber,
          userId: supportTickets.userId,
          senderName: supportTickets.senderName,
          senderContact: supportTickets.senderContact,
          subject: supportTickets.subject,
          orderNumber: supportTickets.orderNumber,
          message: supportTickets.message,
          status: supportTickets.status,
          adminReply: supportTickets.adminReply,
          repliedAt: supportTickets.repliedAt,
          createdAt: supportTickets.createdAt,
          userPlatformCode: users.platformCode,
          userEmail: users.email,
        })
        .from(supportTickets)
        .leftJoin(users, eq(supportTickets.userId, users.id))
        .orderBy(desc(supportTickets.createdAt))
        .limit(100),
      db
        .select({
          id: verifiedAppAccounts.id,
          appId: verifiedAppAccounts.appId,
          appName: apps.name,
          appSlug: apps.slug,
          targetUserId: verifiedAppAccounts.targetUserId,
          displayName: verifiedAppAccounts.displayName,
          avatarUrl: verifiedAppAccounts.avatarUrl,
          source: verifiedAppAccounts.source,
          verifiedAt: verifiedAppAccounts.verifiedAt,
          createdAt: verifiedAppAccounts.createdAt,
        })
        .from(verifiedAppAccounts)
        .innerJoin(apps, eq(verifiedAppAccounts.appId, apps.id))
        .orderBy(desc(verifiedAppAccounts.verifiedAt))
        .limit(100),
      db
        .select()
        .from(appFrames)
        .orderBy(asc(appFrames.sortOrder), asc(appFrames.id)),
      db
        .select()
        .from(customSections)
        .orderBy(asc(customSections.sortOrder), asc(customSections.id)),
      db
        .select()
        .from(customSectionItems)
        .orderBy(asc(customSectionItems.sortOrder), asc(customSectionItems.id)),
      listSafeSupplierProviders(),
      currentUserIsOwner
        ? db
            .select()
            .from(adminAuditLogs)
            .orderBy(desc(adminAuditLogs.createdAt))
            .limit(250)
        : Promise.resolve([]),
      currentUserIsOwner
        ? db
            .select()
            .from(vipSpotlights)
            .orderBy(asc(vipSpotlights.sortOrder), asc(vipSpotlights.id))
        : Promise.resolve([]),
    ]);

    const pkgByApp = new Map<number, typeof allPackages>();
    for (const pkg of allPackages) {
      const list = pkgByApp.get(pkg.appId) ?? [];
      list.push(pkg);
      pkgByApp.set(pkg.appId, list);
    }

    const itemsBySection = new Map<number, typeof allSectionItems>();
    for (const item of allSectionItems) {
      const list = itemsBySection.get(item.sectionId) ?? [];
      list.push(item);
      itemsBySection.set(item.sectionId, list);
    }

    const enrichedCustomers = customerRows.map((c) => ({
      ...c,
      isOwner: isOwnerEmail(c.email),
    }));

    const teamAdmins = enrichedCustomers
      .filter((c) => c.role === 'admin' && !c.isOwner)
      .map((c) => ({
        id: c.id,
        platformCode: c.platformCode,
        email: c.email,
        displayName: c.displayName,
        createdAt: c.createdAt,
      }));

    const pendingDepositsCount = depositRows.filter(
      (d) => d.status === 'pending'
    ).length;
    const openTicketsCount = ticketRows.filter((t) => t.status === 'open').length;

    const profitReport: AdminProfitReport | null = currentUserIsOwner
      ? buildOwnerProfitReport({
          allOrders,
          allApps,
          startOfToday,
          startOfMonth,
        })
      : null;

    const serializedOrders = allOrders.map((ord) => {
      if (currentUserIsOwner) {
        return ord;
      }
      const { costCentsSnapshot: _c, profitCentsSnapshot: _p, ...safeOrder } = ord;
      return safeOrder;
    });

    const serializedApps = allApps.map((rawApp) => {
      const {
        verifyApiKey,
        costRatePriceCents,
        profitMarginBps,
        profitTiersJson,
        tieredPricingEnabled,
        ...safeApp
      } = rawApp;

      const sellTiers = buildPublicSellTiers({
        tieredPricingEnabled,
        profitTiersJson,
        costRatePriceCents,
        ratePriceCents: safeApp.ratePriceCents,
      });

      return {
        ...safeApp,
        tieredPricingEnabled: Boolean(tieredPricingEnabled),
        sellTiers,
        ...(currentUserIsOwner
          ? {
              costRatePriceCents,
              profitMarginBps,
              profitTiers: parseProfitTiersJson(profitTiersJson),
            }
          : {}),
        hasVerifyApiKey: Boolean(verifyApiKey),
        packages: pkgByApp.get(safeApp.id) ?? [],
      };
    });

    let vipCandidates: VipCandidateCustomer[] = [];
    if (currentUserIsOwner) {
      const spendByUser = new Map<number, { spentCents: number; count: number }>();
      for (const ord of allOrders) {
        if (ord.status !== 'completed' || !ord.userId) continue;
        const cur = spendByUser.get(ord.userId) ?? { spentCents: 0, count: 0 };
        cur.spentCents += Math.max(0, ord.priceCentsSnapshot || 0);
        cur.count += 1;
        spendByUser.set(ord.userId, cur);
      }
      const featuredUserIds = new Set(
        allVipSpotlights
          .filter((v) => v.linkedUserId && v.isActive)
          .map((v) => v.linkedUserId as number)
      );
      vipCandidates = enrichedCustomers
        .map((c) => {
          const stat = spendByUser.get(c.id);
          return {
            userId: c.id,
            platformCode: c.platformCode,
            displayName: c.displayName,
            email: c.email,
            completedSpentCents: stat?.spentCents ?? 0,
            completedOrdersCount: stat?.count ?? 0,
            alreadyFeatured: featuredUserIds.has(c.id),
          };
        })
        .filter((c) => c.completedSpentCents > 0)
        .sort((a, b) => b.completedSpentCents - a.completedSpentCents)
        .slice(0, 60);
    }

    return {
      stats: {
        totalSalesCents: salesRow?.totalSalesCents ?? 0,
        todaySalesCents: todayRow?.todaySalesCents ?? 0,
        monthSalesCents: monthRow?.monthSalesCents ?? 0,
        todayOrdersCount: todayRow?.todayOrdersCount ?? 0,
        monthOrdersCount: monthRow?.monthOrdersCount ?? 0,
        pendingOrdersCount: salesRow?.pendingOrdersCount ?? 0,
        pendingDepositsCount,
        openTicketsCount,
        totalOrdersCount: salesRow?.totalOrdersCount ?? 0,
        registeredUsersCount: enrichedCustomers.length,
      },
      profitReport,
      auditLogs: currentUserIsOwner ? auditLogRows : [],
      vipSpotlights: currentUserIsOwner ? allVipSpotlights : [],
      vipCandidates,
      orders: serializedOrders,
      deposits: depositRows,
      depositMethods: allDepositMethods,
      supportTickets: ticketRows,
      verifiedAccounts: verifiedAccountRows,
      appFrames: allFrames,
      customSections: allSections.map((sec) => ({
        ...sec,
        items: itemsBySection.get(sec.id) ?? [],
      })),
      apps: serializedApps,
      banners: allBanners,
      supplierProviders: safeSuppliers,
      settings: safeSettings,
      customers: enrichedCustomers,
      adminTeam: {
        maxAdmins: MAX_INVITED_ADMINS,
        currentUserIsOwner,
        admins: teamAdmins,
        invitations: invitationRows,
      },
    };
  } catch (error) {
    console.error('Admin overview query failed:', error);
    throw new Error('تعذر تحميل بيانات لوحة الإدارة.', { cause: error });
  }
}

export async function updateOrderStatus(
  orderId: number,
  status: string,
  adminNote?: string | null
) {
  try {
    if (!VALID_STATUSES.includes(status as OrderStatusValue)) {
      throw new Error('حالة الطلب غير صالحة.');
    }

    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(orders)
        .where(eq(orders.id, orderId))
        .limit(1);

      if (!existing) {
        throw new Error('الطلب غير موجود.');
      }

      if (existing.status === 'rejected' && status !== 'rejected') {
        throw new Error('لا يمكن إعادة فتح طلب مرفوض بعد استرداد قيمته للمحفظة.');
      }

      const updateValues: Record<string, unknown> = {
        status,
        updatedAt: new Date(),
      };
      if (adminNote !== undefined) {
        updateValues.adminNote =
          typeof adminNote === 'string' ? adminNote.trim().slice(0, 300) || null : null;
      }

      const [updated] = await tx
        .update(orders)
        .set(updateValues)
        .where(
          and(
            eq(orders.id, orderId),
            status === 'rejected'
              ? ne(orders.status, 'rejected')
              : eq(orders.status, existing.status)
          )
        )
        .returning();

      if (!updated) {
        throw new Error('تم تحديث حالة هذا الطلب بالفعل في عملية متزامنة أخرى.');
      }

      // Refund wallet and tracked coin stock atomically (and only once per orderNumber)
      if (existing.status !== 'rejected' && status === 'rejected') {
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
                descriptionAr: `استرداد قيمة طلب مرفوض (${existing.orderNumber})`,
                referenceCode: existing.orderNumber,
              });
            }
          }
        }
      }

      if (existing.userId) {
        const statusAr =
          status === 'completed'
            ? 'مكتمل — تم تنفيذ الشحن بنجاح'
            : status === 'processing'
              ? 'جاري الشحن والتنفيذ الآن'
              : status === 'rejected'
                ? existing.paymentMethod === 'wallet'
                  ? 'مرفوض — وتم استرداد المبلغ لمحفظتك'
                  : 'مرفوض — راجع تفاصيل الطلب'
                : 'قيد المراجعة';

        await insertNotification(tx, {
          userId: existing.userId,
          type: 'order_update',
          title: `تحديث حالة الطلب ${existing.orderNumber}`,
          body: `${existing.appNameSnapshot} (${existing.packageTitleSnapshot}): ${statusAr}`,
          linkPath: `/track?order=${encodeURIComponent(existing.orderNumber)}`,
        });
      }

      return updated;
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update order status:', error);
    throw new Error('تعذر تحديث حالة الطلب.', { cause: error });
  }
}

export async function normalizeAppSortOrders(
  executor: DbExecutor = db,
  moveApp?: { appId: number; targetPosition: number }
) {
  const rows = await executor
    .select({ id: apps.id, sortOrder: apps.sortOrder })
    .from(apps)
    .orderBy(asc(apps.sortOrder), asc(apps.id));

  const orderedIds = rows.map((r) => r.id);

  if (moveApp) {
    const currentIdx = orderedIds.indexOf(moveApp.appId);
    if (currentIdx !== -1) {
      orderedIds.splice(currentIdx, 1);
      const boundedIdx = Math.max(
        0,
        Math.min(orderedIds.length, Math.round(moveApp.targetPosition) - 1)
      );
      orderedIds.splice(boundedIdx, 0, moveApp.appId);
    }
  }

  for (let idx = 0; idx < orderedIds.length; idx++) {
    const expectedOrder = idx + 1;
    const rowId = orderedIds[idx];
    const currentRow = rows.find((r) => r.id === rowId);
    if (moveApp || !currentRow || currentRow.sortOrder !== expectedOrder) {
      await executor
        .update(apps)
        .set({ sortOrder: expectedOrder })
        .where(eq(apps.id, rowId));
    }
  }
}

export async function reorderStoreApp(input: {
  appId?: number;
  direction?: 'up' | 'down';
  orderedIds?: number[];
}) {
  try {
    await db.transaction(async (tx) => {
      const currentRows = await tx
        .select({ id: apps.id })
        .from(apps)
        .orderBy(asc(apps.sortOrder), asc(apps.id));

      const ids = currentRows.map((r) => r.id);
      if (ids.length === 0) return;

      if (Array.isArray(input.orderedIds) && input.orderedIds.length > 0) {
        const requested = input.orderedIds.filter((id) => ids.includes(id));
        const remaining = ids.filter((id) => !requested.includes(id));
        const finalOrder = [...requested, ...remaining];
        for (let i = 0; i < finalOrder.length; i++) {
          await tx
            .update(apps)
            .set({ sortOrder: i + 1 })
            .where(eq(apps.id, finalOrder[i]));
        }
        return;
      }

      if (input.appId && (input.direction === 'up' || input.direction === 'down')) {
        const index = ids.indexOf(input.appId);
        if (index !== -1) {
          const targetIdx = input.direction === 'up' ? index - 1 : index + 1;
          if (targetIdx >= 0 && targetIdx < ids.length) {
            const temp = ids[index];
            ids[index] = ids[targetIdx];
            ids[targetIdx] = temp;
          }
        }
        for (let i = 0; i < ids.length; i++) {
          await tx
            .update(apps)
            .set({ sortOrder: i + 1 })
            .where(eq(apps.id, ids[i]));
        }
        return;
      }

      await normalizeAppSortOrders(tx);
    });

    const refreshed = await db
      .select({
        id: apps.id,
        sortOrder: apps.sortOrder,
      })
      .from(apps)
      .orderBy(asc(apps.sortOrder), asc(apps.id));
    return refreshed;
  } catch (error) {
    console.error('Failed to reorder apps:', error);
    throw new Error('تعذر إعادة ترتيب التطبيقات.', { cause: error });
  }
}

export interface CreateAppInput {
  name: string;
  nameAr?: string;
  category: 'voice' | 'live';
  currencyUnit: string;
  descriptionAr: string;
  idHelperAr: string;
  imageUrl?: string;
  rateCoins?: number;
  ratePriceCents?: number;
  minCoins?: number;
  sortOrder?: number;
}

export async function createStoreApp(input: CreateAppInput) {
  try {
    const cleanName = input.name.trim();
    const cleanNameAr = (input.nameAr ?? '').trim() || cleanName;
    if (!cleanName) {
      throw new Error('يرجى إدخال اسم التطبيق.');
    }

    const baseSlug = cleanName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const slug = baseSlug
      ? `${baseSlug}-${crypto.randomInt(100, 999)}`
      : `app-${crypto.randomInt(10000, 99999)}`;

    const safeImage = validateImageUrlOrDataUrl(input.imageUrl, 'svg:default');

    const rateCoins =
      input.rateCoins !== undefined && Number.isFinite(Number(input.rateCoins))
        ? Math.min(100_000_000, Math.max(1, Math.round(Number(input.rateCoins))))
        : 1000;
    const ratePriceCents =
      input.ratePriceCents !== undefined && Number.isFinite(Number(input.ratePriceCents))
        ? Math.min(10_000_000, Math.max(1, Math.round(Number(input.ratePriceCents))))
        : 100;
    const minCoins =
      input.minCoins !== undefined && Number.isFinite(Number(input.minCoins))
        ? Math.min(50_000_000, Math.max(1, Math.round(Number(input.minCoins))))
        : 100;

    return await db.transaction(async (tx) => {
      const hasRequestedOrder =
        input.sortOrder !== undefined && Number.isFinite(Number(input.sortOrder));
      const desiredOrder = hasRequestedOrder
        ? Math.max(1, Math.round(Number(input.sortOrder)))
        : 999999;

      const [created] = await tx
        .insert(apps)
        .values({
          slug,
          name: cleanName.slice(0, 80),
          nameAr: cleanNameAr.slice(0, 80),
          category: input.category === 'voice' ? 'voice' : 'live',
          currencyUnit: input.currencyUnit.trim().slice(0, 30) || 'كوينز',
          descriptionAr:
            input.descriptionAr.trim().slice(0, 260) ||
            `شحن ${cleanName} الفوري والمضمون برقم المعرف.`,
          idHelperAr:
            input.idHelperAr.trim().slice(0, 320) ||
            `افتح ملفك الشخصي داخل ${cleanName} وانسخ رقم الـ ID الظاهر أسفل اسمك.`,
          imageUrl: safeImage,
          rateCoins,
          ratePriceCents,
          minCoins,
          isActive: true,
          sortOrder: desiredOrder,
        })
        .returning();

      await normalizeAppSortOrders(
        tx,
        hasRequestedOrder ? { appId: created.id, targetPosition: desiredOrder } : undefined
      );

      const [normalized] = await tx
        .select()
        .from(apps)
        .where(eq(apps.id, created.id))
        .limit(1);

      const resultRow = normalized ?? created;
      const {
        verifyApiKey,
        costRatePriceCents: _cost,
        profitMarginBps: _bps,
        profitTiersJson: _tiers,
        ...safeApp
      } = resultRow;
      return {
        ...safeApp,
        hasVerifyApiKey: Boolean(verifyApiKey),
      };
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to create app:', error);
    throw new Error('تعذر إضافة التطبيق الجديد.', { cause: error });
  }
}

export async function updateStoreApp(
  appId: number,
  patch: {
    name?: string;
    nameAr?: string;
    category?: 'voice' | 'live';
    currencyUnit?: string;
    descriptionAr?: string;
    idHelperAr?: string;
    imageUrl?: string;
    isActive?: boolean;
    trackStock?: boolean;
    coinStock?: number;
    rateCoins?: number;
    ratePriceCents?: number;
    minCoins?: number;
    verifyEndpointUrl?: string | null;
    verifyApiKey?: string | null;
    clearVerifyApiKey?: boolean;
    supplierProviderId?: number | null;
    supplierServiceId?: string | null;
    supplierAutoEnabled?: boolean;
    sortOrder?: number;
  }
) {
  try {
    const updateSet: Record<string, unknown> = {};
    if (patch.name !== undefined && patch.name.trim()) {
      updateSet.name = patch.name.trim().slice(0, 80);
    }
    if (patch.nameAr !== undefined && patch.nameAr.trim()) {
      updateSet.nameAr = patch.nameAr.trim().slice(0, 80);
    }
    if (patch.category === 'voice' || patch.category === 'live') {
      updateSet.category = patch.category;
    }
    if (patch.currencyUnit !== undefined && patch.currencyUnit.trim()) {
      updateSet.currencyUnit = patch.currencyUnit.trim().slice(0, 30);
    }
    if (patch.descriptionAr !== undefined) {
      updateSet.descriptionAr = patch.descriptionAr.trim().slice(0, 260);
    }
    if (patch.idHelperAr !== undefined) {
      updateSet.idHelperAr = patch.idHelperAr.trim().slice(0, 320);
    }
    if (patch.imageUrl !== undefined && patch.imageUrl.trim()) {
      updateSet.imageUrl = validateImageUrlOrDataUrl(patch.imageUrl, 'svg:default');
    }
    if (patch.isActive !== undefined) {
      updateSet.isActive = Boolean(patch.isActive);
    }
    if (patch.trackStock !== undefined) {
      updateSet.trackStock = Boolean(patch.trackStock);
    }
    if (patch.coinStock !== undefined && Number.isFinite(Number(patch.coinStock))) {
      updateSet.coinStock = Math.max(0, Math.round(Number(patch.coinStock)));
    }
    if (patch.rateCoins !== undefined) {
      const parsed = Math.round(Number(patch.rateCoins));
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 100_000_000) {
        throw new Error('كمية الكوينز في التسعير غير صالحة (يجب أن تكون 1 أو أكثر).');
      }
      updateSet.rateCoins = parsed;
    }
    if (patch.ratePriceCents !== undefined) {
      const parsed = Math.round(Number(patch.ratePriceCents));
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 10_000_000) {
        throw new Error('السعر المقابل في التسعير غير صالح (الحد الأدنى $0.01).');
      }
      updateSet.ratePriceCents = parsed;
    }
    if (patch.minCoins !== undefined) {
      const parsed = Math.round(Number(patch.minCoins));
      if (!Number.isFinite(parsed) || parsed < 1 || parsed > 50_000_000) {
        throw new Error('الحد الأدنى للشحن غير صالح.');
      }
      updateSet.minCoins = parsed;
    }
    if (patch.verifyEndpointUrl !== undefined) {
      const trimmedUrl = (patch.verifyEndpointUrl ?? '').trim();
      if (!trimmedUrl) {
        updateSet.verifyEndpointUrl = null;
      } else {
        const testTarget = trimmedUrl
          .replace(/\{id\}/g, '100001')
          .replace(/\{slug\}/g, 'app');
        await assertSafePublicHttpsUrl(testTarget);
        updateSet.verifyEndpointUrl = trimmedUrl.slice(0, 600);
      }
    }
    if (patch.clearVerifyApiKey) {
      updateSet.verifyApiKey = null;
    } else if (typeof patch.verifyApiKey === 'string' && patch.verifyApiKey.trim()) {
      updateSet.verifyApiKey = patch.verifyApiKey.trim().slice(0, 400);
    }
    if (patch.supplierProviderId !== undefined) {
      updateSet.supplierProviderId =
        patch.supplierProviderId !== null && Number.isInteger(Number(patch.supplierProviderId))
          ? Number(patch.supplierProviderId)
          : null;
    }
    if (patch.supplierServiceId !== undefined) {
      const cleanedCode = (patch.supplierServiceId ?? '').trim().slice(0, 120);
      updateSet.supplierServiceId = cleanedCode || null;
    }
    if (patch.supplierAutoEnabled !== undefined) {
      updateSet.supplierAutoEnabled = Boolean(patch.supplierAutoEnabled);
    }
    const desiredOrder =
      patch.sortOrder !== undefined && Number.isFinite(Number(patch.sortOrder))
        ? Math.max(1, Math.round(Number(patch.sortOrder)))
        : null;
    if (desiredOrder !== null) {
      updateSet.sortOrder = desiredOrder;
    }

    return await db.transaction(async (tx) => {
      if (Object.keys(updateSet).length > 0) {
        const [updated] = await tx
          .update(apps)
          .set(updateSet)
          .where(eq(apps.id, appId))
          .returning();
        if (!updated) throw new Error('التطبيق غير موجود.');
      }

      if (desiredOrder !== null) {
        await normalizeAppSortOrders(tx, { appId, targetPosition: desiredOrder });
      }

      const [refreshed] = await tx
        .select()
        .from(apps)
        .where(eq(apps.id, appId))
        .limit(1);
      if (!refreshed) throw new Error('التطبيق غير موجود.');

      const {
        verifyApiKey,
        costRatePriceCents: _cost,
        profitMarginBps: _bps,
        profitTiersJson: _tiers,
        ...safeUpdated
      } = refreshed;
      return {
        ...safeUpdated,
        hasVerifyApiKey: Boolean(verifyApiKey),
      };
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update app:', error);
    throw new Error('تعذر تحديث بيانات التطبيق.', { cause: error });
  }
}

export async function updateAppCoinVault(
  appId: number,
  input: {
    trackStock?: boolean;
    mode?: 'set' | 'add' | 'deduct';
    amount?: number;
  }
) {
  try {
    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(apps)
        .where(eq(apps.id, appId))
        .limit(1);

      if (!existing) {
        throw new Error('التطبيق غير موجود.');
      }

      const nextTrack =
        input.trackStock !== undefined ? Boolean(input.trackStock) : existing.trackStock;
      let nextStock = existing.coinStock;

      if (input.mode && input.amount !== undefined) {
        const parsedAmount = Math.round(Number(input.amount));
        if (!Number.isFinite(parsedAmount) || parsedAmount < 0 || parsedAmount > 500_000_000) {
          throw new Error('كمية الكوينز غير صالحة.');
        }

        if (input.mode === 'set') {
          nextStock = parsedAmount;
        } else if (input.mode === 'add') {
          nextStock = existing.coinStock + parsedAmount;
        } else if (input.mode === 'deduct') {
          nextStock = Math.max(0, existing.coinStock - parsedAmount);
        }
      }

      const [updated] = await tx
        .update(apps)
        .set({
          trackStock: nextTrack,
          coinStock: nextStock,
        })
        .where(eq(apps.id, appId))
        .returning();

      const {
        verifyApiKey,
        costRatePriceCents: _cost,
        profitMarginBps: _bps,
        profitTiersJson: _tiers,
        ...safeUpdated
      } = updated;
      return {
        ...safeUpdated,
        hasVerifyApiKey: Boolean(verifyApiKey),
      };
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update app coin vault:', error);
    throw new Error('تعذر تحديث خزنة الكوينز.', { cause: error });
  }
}

export async function createDepositMethod(input: {
  nameAr: string;
  accountLabelAr: string;
  accountValue: string;
  instructionsAr?: string;
  imageUrl?: string;
  isActive?: boolean;
  sortOrder?: number;
}) {
  try {
    const cleanName = input.nameAr.trim();
    const cleanLabel = input.accountLabelAr.trim();
    const cleanValue = input.accountValue.trim();

    if (!cleanName || !cleanLabel || !cleanValue) {
      throw new Error('يرجى إدخال اسم الطريقة واسم الحساب ورقم/بيانات التحويل.');
    }

    const safeImage = validateImageUrlOrDataUrl(input.imageUrl, 'icon:wallet');
    const slug = `dep_${crypto.randomBytes(4).toString('hex')}`;

    const [created] = await db
      .insert(depositMethods)
      .values({
        slug,
        nameAr: cleanName.slice(0, 80),
        accountLabelAr: cleanLabel.slice(0, 80),
        accountValue: cleanValue.slice(0, 180),
        instructionsAr: (input.instructionsAr ?? '').trim().slice(0, 300),
        imageUrl: safeImage,
        isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
        sortOrder: Number.isFinite(Number(input.sortOrder)) ? Math.round(Number(input.sortOrder)) : 20,
      })
      .returning();

    return created;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to create deposit method:', error);
    throw new Error('تعذر إضافة طريقة الإيداع.', { cause: error });
  }
}

export async function updateDepositMethod(
  methodId: number,
  patch: {
    nameAr?: string;
    accountLabelAr?: string;
    accountValue?: string;
    instructionsAr?: string;
    imageUrl?: string;
    isActive?: boolean;
    sortOrder?: number;
  }
) {
  try {
    const updateSet: Record<string, unknown> = {};
    if (patch.nameAr !== undefined && patch.nameAr.trim()) {
      updateSet.nameAr = patch.nameAr.trim().slice(0, 80);
    }
    if (patch.accountLabelAr !== undefined && patch.accountLabelAr.trim()) {
      updateSet.accountLabelAr = patch.accountLabelAr.trim().slice(0, 80);
    }
    if (patch.accountValue !== undefined && patch.accountValue.trim()) {
      updateSet.accountValue = patch.accountValue.trim().slice(0, 180);
    }
    if (patch.instructionsAr !== undefined) {
      updateSet.instructionsAr = patch.instructionsAr.trim().slice(0, 300);
    }
    if (patch.imageUrl !== undefined && patch.imageUrl.trim()) {
      updateSet.imageUrl = validateImageUrlOrDataUrl(patch.imageUrl, 'icon:wallet');
    }
    if (patch.isActive !== undefined) {
      updateSet.isActive = Boolean(patch.isActive);
    }
    if (patch.sortOrder !== undefined && Number.isFinite(Number(patch.sortOrder))) {
      updateSet.sortOrder = Math.round(Number(patch.sortOrder));
    }

    const [updated] = await db
      .update(depositMethods)
      .set(updateSet)
      .where(eq(depositMethods.id, methodId))
      .returning();

    if (!updated) throw new Error('طريقة الإيداع غير موجودة.');
    return updated;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update deposit method:', error);
    throw new Error('تعذر تحديث طريقة الإيداع.', { cause: error });
  }
}

export async function deleteDepositMethod(methodId: number) {
  try {
    const [deleted] = await db
      .delete(depositMethods)
      .where(eq(depositMethods.id, methodId))
      .returning();

    if (!deleted) throw new Error('طريقة الإيداع غير موجودة.');
    return deleted;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to delete deposit method:', error);
    throw new Error('تعذر حذف طريقة الإيداع.', { cause: error });
  }
}

export async function deleteStoreApp(appId: number) {
  try {
    const linkedOrders = await db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.appId, appId))
      .limit(1);

    if (linkedOrders.length > 0) {
      throw new Error(
        'لا يمكن حذف هذا التطبيق لوجود طلبات سابقة مرتبطة به؛ يمكنك إيقافه مؤقتاً بدلاً من ذلك.'
      );
    }

    return await db.transaction(async (tx) => {
      const [deleted] = await tx.delete(apps).where(eq(apps.id, appId)).returning();
      if (!deleted) throw new Error('التطبيق غير موجود.');
      await normalizeAppSortOrders(tx);
      return deleted;
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to delete app:', error);
    throw new Error('تعذر حذف التطبيق.', { cause: error });
  }
}

export async function createAppPackage(input: {
  appId: number;
  title: string;
  coinsAmount: number;
  bonusCoins: number;
  priceCents: number;
  isPopular?: boolean;
}) {
  try {
    const coins = Math.round(Number(input.coinsAmount));
    const bonus = Math.max(0, Math.round(Number(input.bonusCoins || 0)));
    const price = Math.round(Number(input.priceCents));
    if (
      !input.title.trim() ||
      !Number.isFinite(coins) ||
      coins < 1 ||
      coins > 100_000_000 ||
      !Number.isFinite(bonus) ||
      bonus > 100_000_000 ||
      !Number.isFinite(price) ||
      price < 1 ||
      price > 10_000_000
    ) {
      throw new Error('بيانات الباقة غير مكتملة أو غير صالحة.');
    }

    const [created] = await db
      .insert(packages)
      .values({
        appId: input.appId,
        title: input.title.trim().slice(0, 60),
        coinsAmount: coins,
        bonusCoins: bonus,
        priceCents: price,
        isActive: true,
        isPopular: Boolean(input.isPopular),
        sortOrder: 10,
      })
      .returning();

    return created;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to create package:', error);
    throw new Error('تعذر إضافة الباقة الجديدة.', { cause: error });
  }
}

export async function updateAppPackage(
  packageId: number,
  patch: {
    title?: string;
    coinsAmount?: number;
    bonusCoins?: number;
    priceCents?: number;
    isActive?: boolean;
    isPopular?: boolean;
  }
) {
  try {
    const updateSet: Record<string, unknown> = {};
    if (patch.title !== undefined && patch.title.trim()) {
      updateSet.title = patch.title.trim().slice(0, 60);
    }
    if (patch.coinsAmount !== undefined) {
      const coins = Math.round(Number(patch.coinsAmount));
      if (!Number.isFinite(coins) || coins < 1 || coins > 100_000_000) {
        throw new Error('كمية الكوينز في الباقة غير صالحة.');
      }
      updateSet.coinsAmount = coins;
    }
    if (patch.bonusCoins !== undefined) {
      const bonus = Math.round(Number(patch.bonusCoins));
      if (!Number.isFinite(bonus) || bonus < 0 || bonus > 100_000_000) {
        throw new Error('كمية البونص غير صالحة.');
      }
      updateSet.bonusCoins = bonus;
    }
    if (patch.priceCents !== undefined) {
      const price = Math.round(Number(patch.priceCents));
      if (!Number.isFinite(price) || price < 1 || price > 10_000_000) {
        throw new Error('سعر الباقة غير صالح.');
      }
      updateSet.priceCents = price;
    }
    if (patch.isActive !== undefined) {
      updateSet.isActive = Boolean(patch.isActive);
    }
    if (patch.isPopular !== undefined) {
      updateSet.isPopular = Boolean(patch.isPopular);
    }

    const [updated] = await db
      .update(packages)
      .set(updateSet)
      .where(eq(packages.id, packageId))
      .returning();

    if (!updated) throw new Error('الباقة غير موجودة.');
    return updated;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update package:', error);
    throw new Error('تعذر تحديث بيانات الباقة.', { cause: error });
  }
}

export async function deleteAppPackage(packageId: number) {
  try {
    const linkedOrders = await db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.packageId, packageId))
      .limit(1);

    if (linkedOrders.length > 0) {
      throw new Error(
        'لا يمكن حذف هذه الباقة لوجود طلبات مرتبطة بها؛ يمكنك إيقافها مؤقتاً.'
      );
    }

    const [deleted] = await db
      .delete(packages)
      .where(eq(packages.id, packageId))
      .returning();
    if (!deleted) throw new Error('الباقة غير موجودة.');
    return deleted;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to delete package:', error);
    throw new Error('تعذر حذف الباقة.', { cause: error });
  }
}

const VALID_BANNER_TARGETS = ['apps', 'app', 'wallet', 'contact', 'section', 'url'] as const;

export async function createStoreBanner(input: {
  title: string;
  subtitle?: string;
  badge?: string;
  imageUrl?: string;
  targetAppSlug?: string | null;
  targetType?: string;
  targetUrl?: string | null;
  sortOrder?: number;
}) {
  try {
    if (!input.title.trim()) {
      throw new Error('عنوان البنر مطلوب.');
    }

    const safeImage = validateImageUrlOrDataUrl(
      input.imageUrl,
      '/src/assets/images/banner_instant_topup_1796612637572.jpg'
    );

    const rawType = (input.targetType || (input.targetAppSlug ? 'app' : 'apps')).trim();
    const targetType = VALID_BANNER_TARGETS.includes(
      rawType as (typeof VALID_BANNER_TARGETS)[number]
    )
      ? rawType
      : 'apps';

    const targetUrl =
      targetType === 'url'
        ? validateOptionalHttpsUrl(input.targetUrl)
        : input.targetUrl?.trim().slice(0, 120) || null;

    const [created] = await db
      .insert(banners)
      .values({
        title: input.title.trim().slice(0, 120),
        subtitle: (input.subtitle ?? '').trim().slice(0, 200),
        badge: (input.badge ?? '').trim().slice(0, 40) || 'FOR YOU STORE',
        imageUrl: safeImage,
        targetAppSlug: input.targetAppSlug?.trim() || null,
        targetType,
        targetUrl,
        isActive: true,
        sortOrder: Number.isFinite(input.sortOrder) ? Number(input.sortOrder) : 10,
      })
      .returning();

    return created;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to create banner:', error);
    throw new Error('تعذر إضافة البنر.', { cause: error });
  }
}

export async function updateStoreBanner(
  bannerId: number,
  patch: {
    title?: string;
    subtitle?: string;
    badge?: string;
    imageUrl?: string;
    targetAppSlug?: string | null;
    targetType?: string;
    targetUrl?: string | null;
    isActive?: boolean;
    sortOrder?: number;
  }
) {
  try {
    const updateSet: Record<string, unknown> = {};
    if (patch.title !== undefined && patch.title.trim()) {
      updateSet.title = patch.title.trim().slice(0, 120);
    }
    if (patch.subtitle !== undefined) {
      updateSet.subtitle = patch.subtitle.trim().slice(0, 200);
    }
    if (patch.badge !== undefined) {
      updateSet.badge = patch.badge.trim().slice(0, 40) || 'FOR YOU STORE';
    }
    if (patch.imageUrl !== undefined && patch.imageUrl.trim()) {
      updateSet.imageUrl = validateImageUrlOrDataUrl(
        patch.imageUrl,
        '/src/assets/images/banner_instant_topup_1796612637572.jpg'
      );
    }
    if (patch.targetAppSlug !== undefined) {
      updateSet.targetAppSlug = patch.targetAppSlug?.trim() || null;
    }
    if (patch.targetType !== undefined) {
      if (
        !VALID_BANNER_TARGETS.includes(
          patch.targetType as (typeof VALID_BANNER_TARGETS)[number]
        )
      ) {
        throw new Error('وجهة البنر المختارة غير صالحة.');
      }
      updateSet.targetType = patch.targetType;
    }
    if (patch.targetUrl !== undefined) {
      const effectiveType = (patch.targetType ?? updateSet.targetType) as string | undefined;
      updateSet.targetUrl =
        effectiveType === 'url'
          ? validateOptionalHttpsUrl(patch.targetUrl)
          : patch.targetUrl?.trim().slice(0, 120) || null;
    }
    if (patch.isActive !== undefined) {
      updateSet.isActive = Boolean(patch.isActive);
    }
    if (patch.sortOrder !== undefined && Number.isFinite(Number(patch.sortOrder))) {
      updateSet.sortOrder = Math.round(Number(patch.sortOrder));
    }

    const [updated] = await db
      .update(banners)
      .set(updateSet)
      .where(eq(banners.id, bannerId))
      .returning();

    if (!updated) throw new Error('البنر غير موجود.');
    return updated;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update banner:', error);
    throw new Error('تعذر تحديث البنر.', { cause: error });
  }
}

export async function deleteStoreBanner(bannerId: number) {
  try {
    const [deleted] = await db
      .delete(banners)
      .where(eq(banners.id, bannerId))
      .returning();
    if (!deleted) throw new Error('البنر غير موجود.');
    return deleted;
  } catch (error) {
    console.error('Failed to delete banner:', error);
    throw new Error('تعذر حذف البنر.', { cause: error });
  }
}

export async function updateMainStoreSettings(patch: {
  announcementText?: string;
  announcementEnabled?: boolean;
  entryCardTitle?: string;
  entryCardSubtitle?: string;
  entryCardImageUrl?: string;
  appsCardFrameUrl?: string | null;
  depositCardTitle?: string;
  depositCardSubtitle?: string;
  depositCardImageUrl?: string;
  depositCardFrameUrl?: string | null;
  activeAppFrameId?: number | null;
  whatsappEnabled?: boolean;
  whatsappNumber1?: string;
  whatsappNumber2?: string;
  whatsappChannelUrl?: string;
  whatsappChannelLabel?: string;
  bankAccountName?: string;
  bankIban?: string;
  vodafoneCashNumber?: string;
  instapayHandle?: string;
  etisalatOrangeNumber?: string;
  egpExchangeRate?: number;
  musicMode?: string;
  musicPreset?: string;
  musicUrl?: string | null;
  musicFileData?: string | null;
  musicFileName?: string | null;
  musicVolume?: number;
  clearMusic?: boolean;
  fallingGemsEnabled?: boolean;
  maintenanceMode?: boolean;
  maintenanceMessage?: string;
  betaNoticeEnabled?: boolean;
  betaNoticeMessage?: string;
}) {
  try {
    await ensureSeeded();

    const updateSet: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.announcementText !== undefined) {
      updateSet.announcementText = patch.announcementText.trim().slice(0, 240);
    }
    if (patch.announcementEnabled !== undefined) {
      updateSet.announcementEnabled = Boolean(patch.announcementEnabled);
    }
    if (patch.entryCardTitle !== undefined && patch.entryCardTitle.trim()) {
      updateSet.entryCardTitle = patch.entryCardTitle.trim().slice(0, 60);
    }
    if (patch.entryCardSubtitle !== undefined) {
      updateSet.entryCardSubtitle = patch.entryCardSubtitle.trim().slice(0, 100);
    }
    if (patch.entryCardImageUrl !== undefined && patch.entryCardImageUrl.trim()) {
      updateSet.entryCardImageUrl = validateImageUrlOrDataUrl(
        patch.entryCardImageUrl,
        '/src/assets/images/card_apps_showcase_1796612637758.jpg'
      );
    }
    if (patch.appsCardFrameUrl !== undefined) {
      updateSet.appsCardFrameUrl = validateOptionalImageUrlOrDataUrl(
        patch.appsCardFrameUrl
      );
    }
    if (patch.depositCardTitle !== undefined && patch.depositCardTitle.trim()) {
      updateSet.depositCardTitle = patch.depositCardTitle.trim().slice(0, 60);
    }
    if (patch.depositCardSubtitle !== undefined) {
      updateSet.depositCardSubtitle = patch.depositCardSubtitle.trim().slice(0, 100);
    }
    if (patch.depositCardImageUrl !== undefined && patch.depositCardImageUrl.trim()) {
      updateSet.depositCardImageUrl = validateImageUrlOrDataUrl(
        patch.depositCardImageUrl,
        '/src/assets/images/card_deposit_showcase_1796692342429.jpg'
      );
    }
    if (patch.depositCardFrameUrl !== undefined) {
      updateSet.depositCardFrameUrl = validateOptionalImageUrlOrDataUrl(
        patch.depositCardFrameUrl
      );
    }
    if (patch.activeAppFrameId !== undefined) {
      if (patch.activeAppFrameId === null || patch.activeAppFrameId === 0) {
        updateSet.activeAppFrameId = null;
      } else {
        const parsedId = Number(patch.activeAppFrameId);
        if (!Number.isInteger(parsedId) || parsedId <= 0) {
          throw new Error('معرف الإطار غير صالح.');
        }
        const [frameRow] = await db
          .select({ id: appFrames.id })
          .from(appFrames)
          .where(eq(appFrames.id, parsedId))
          .limit(1);
        if (!frameRow) {
          throw new Error('الإطار المختار غير موجود.');
        }
        updateSet.activeAppFrameId = parsedId;
      }
      updateSet.framesInitialized = true;
    }
    if (patch.whatsappEnabled !== undefined) {
      updateSet.whatsappEnabled = Boolean(patch.whatsappEnabled);
    }
    if (patch.whatsappNumber1 !== undefined) {
      updateSet.whatsappNumber1 = sanitizeWhatsappPhone(patch.whatsappNumber1);
    }
    if (patch.whatsappNumber2 !== undefined) {
      updateSet.whatsappNumber2 = sanitizeWhatsappPhone(patch.whatsappNumber2);
    }
    if (patch.whatsappChannelUrl !== undefined) {
      updateSet.whatsappChannelUrl =
        validateOptionalHttpsUrl(patch.whatsappChannelUrl) ?? '';
    }
    if (patch.whatsappChannelLabel !== undefined) {
      updateSet.whatsappChannelLabel =
        patch.whatsappChannelLabel.trim().slice(0, 120) ||
        'انضم لقناة الواتساب لمتابعة كل جديد';
    }
    if (patch.bankAccountName !== undefined && patch.bankAccountName.trim()) {
      updateSet.bankAccountName = patch.bankAccountName.trim().slice(0, 100);
    }
    if (patch.bankIban !== undefined && patch.bankIban.trim()) {
      updateSet.bankIban = patch.bankIban.trim().slice(0, 80);
    }
    if (patch.vodafoneCashNumber !== undefined && patch.vodafoneCashNumber.trim()) {
      updateSet.vodafoneCashNumber = patch.vodafoneCashNumber.trim().slice(0, 40);
    }
    if (patch.instapayHandle !== undefined && patch.instapayHandle.trim()) {
      updateSet.instapayHandle = patch.instapayHandle.trim().slice(0, 80);
    }
    if (patch.etisalatOrangeNumber !== undefined && patch.etisalatOrangeNumber.trim()) {
      updateSet.etisalatOrangeNumber = patch.etisalatOrangeNumber.trim().slice(0, 40);
    }
    if (
      patch.egpExchangeRate !== undefined &&
      Number.isFinite(Number(patch.egpExchangeRate))
    ) {
      updateSet.egpExchangeRate = Math.min(
        1000,
        Math.max(1, Math.round(Number(patch.egpExchangeRate)))
      );
    }

    if (patch.clearMusic) {
      updateSet.musicMode = 'none';
      updateSet.musicUrl = null;
      updateSet.musicFileData = null;
      updateSet.musicFileName = null;
    } else {
      if (patch.musicMode !== undefined) {
        if (!['none', 'preset', 'custom_url', 'custom_file'].includes(patch.musicMode)) {
          throw new Error('وضع الموسيقى غير صالح.');
        }
        updateSet.musicMode = patch.musicMode;
      }
      if (patch.musicPreset !== undefined) {
        if (!['warm_piano', 'luxury_lounge', 'gentle_harp'].includes(patch.musicPreset)) {
          throw new Error('المقطع الافتراضي غير صالح.');
        }
        updateSet.musicPreset = patch.musicPreset;
      }
      if (patch.musicUrl !== undefined) {
        updateSet.musicUrl = validateAudioExternalUrl(patch.musicUrl);
      }
      if (patch.musicFileData) {
        updateSet.musicFileData = validateAudioDataUrl(patch.musicFileData);
        updateSet.musicFileName =
          patch.musicFileName?.trim().slice(0, 120) || 'ملف صوتي مخصص';
      } else if (patch.musicFileData === null) {
        updateSet.musicFileData = null;
        updateSet.musicFileName = null;
      }
    }

    if (patch.musicVolume !== undefined && Number.isFinite(Number(patch.musicVolume))) {
      updateSet.musicVolume = Math.min(100, Math.max(0, Math.round(Number(patch.musicVolume))));
    }

    if (patch.fallingGemsEnabled !== undefined) {
      updateSet.fallingGemsEnabled = Boolean(patch.fallingGemsEnabled);
    }

    if (patch.maintenanceMode !== undefined) {
      updateSet.maintenanceMode = Boolean(patch.maintenanceMode);
    }

    if (patch.maintenanceMessage !== undefined && patch.maintenanceMessage.trim()) {
      updateSet.maintenanceMessage = patch.maintenanceMessage.trim().slice(0, 320);
    }

    if (patch.betaNoticeEnabled !== undefined) {
      updateSet.betaNoticeEnabled = Boolean(patch.betaNoticeEnabled);
    }

    if (patch.betaNoticeMessage !== undefined && patch.betaNoticeMessage.trim()) {
      updateSet.betaNoticeMessage = patch.betaNoticeMessage.trim().slice(0, 600);
    }

    await db
      .update(storeSettings)
      .set(updateSet)
      .where(eq(storeSettings.key, 'main'));

    return await getSafeMainStoreSettings();
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update store settings:', error);
    throw new Error('تعذر حفظ إعدادات الواجهة.', { cause: error });
  }
}

const BAN_DURATION_DAYS: Record<string, number | null> = {
  '1d': 1,
  '1w': 7,
  '2w': 14,
  '1m': 30,
  '3m': 90,
  permanent: null,
};

export async function applyUserBan(input: {
  actorUserId: number;
  actorIsOwner: boolean;
  targetUserId?: number;
  platformCode?: string;
  duration: string;
  reason?: string;
}) {
  try {
    const validDurations = ['1d', '1w', '2w', '1m', '3m', 'permanent', 'unban'];
    if (!validDurations.includes(input.duration)) {
      throw new Error('مدة الحظر المختارة غير صالحة.');
    }

    let targetRow = null;
    if (Number.isInteger(input.targetUserId) && Number(input.targetUserId) > 0) {
      const [found] = await db
        .select()
        .from(users)
        .where(eq(users.id, Number(input.targetUserId)))
        .limit(1);
      targetRow = found ?? null;
    } else if (input.platformCode && input.platformCode.trim()) {
      const normalized = normalizePlatformCodeInput(input.platformCode);
      const [found] = await db
        .select()
        .from(users)
        .where(eq(users.platformCode, normalized))
        .limit(1);
      targetRow = found ?? null;
    }

    if (!targetRow) {
      throw new Error('لم يتم العثور على المستخدم المطلوب. تأكد من الـ ID.');
    }

    if (isOwnerEmail(targetRow.email)) {
      throw new Error('لا يمكن حظر حساب مالك المنصة الرئيسي.');
    }

    if (targetRow.id === input.actorUserId) {
      throw new Error('لا يمكنك تطبيق الحظر على حسابك الشخصي.');
    }

    if (!input.actorIsOwner && targetRow.role === 'admin') {
      throw new Error('يمكن لمالك المنصة فقط حظر أو تعديل حسابات المديرين.');
    }

    if (input.duration === 'unban') {
      const [unbanned] = await db
        .update(users)
        .set({
          isBanned: false,
          bannedUntil: null,
          banReason: null,
          bannedByUserId: null,
        })
        .where(eq(users.id, targetRow.id))
        .returning();
      const { passwordHash: _ph1, ...safeUnbanned } = unbanned;
      return safeUnbanned;
    }

    const days = BAN_DURATION_DAYS[input.duration];
    const bannedUntil =
      days === null ? null : new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    const [banned] = await db
      .update(users)
      .set({
        isBanned: true,
        bannedUntil,
        banReason: input.reason?.trim().slice(0, 200) || null,
        bannedByUserId: input.actorUserId,
      })
      .where(eq(users.id, targetRow.id))
      .returning();

    const { passwordHash: _ph2, ...safeBanned } = banned;
    return safeBanned;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to apply user ban:', error);
    throw new Error('تعذر تنفيذ إجراء الحظر.', { cause: error });
  }
}

export async function sendAdminInvitation(input: {
  inviterUserId: number;
  platformCode: string;
  message?: string;
}) {
  try {
    const normalized = normalizePlatformCodeInput(input.platformCode);
    if (!normalized) {
      throw new Error('يرجى إدخال معرف المستخدم (ID) في المنصة.');
    }

    const [target] = await db
      .select()
      .from(users)
      .where(eq(users.platformCode, normalized))
      .limit(1);

    if (!target) {
      throw new Error('لم يتم العثور على مستخدم يحمل هذا الـ ID في المنصة.');
    }

    if (target.id === input.inviterUserId || isOwnerEmail(target.email)) {
      throw new Error('لا يمكنك إرسال دعوة إدارة إلى حساب المالك.');
    }

    if (target.isBanned) {
      throw new Error('لا يمكن ترقية مستخدم محظور إلى الإدارة. يرجى فك الحظر أولاً.');
    }

    if (target.role === 'admin') {
      throw new Error('هذا المستخدم عضو في فريق الإدارة بالفعل.');
    }

    // Count active non-owner admins + pending invitations to enforce max 10 limit
    const [{ count: activeAdminCount }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(
        and(
          eq(users.role, 'admin'),
          ne(sql`lower(${users.email})`, INITIAL_ADMIN_EMAIL)
        )
      );

    if (activeAdminCount >= MAX_INVITED_ADMINS) {
      throw new Error(
        `تم الوصول للحد الأقصى لفريق الإدارة (${MAX_INVITED_ADMINS} مدراء). قم بإزالة مدير حالي أولاً.`
      );
    }

    const [{ count: pendingCount }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(adminInvitations)
      .where(eq(adminInvitations.status, 'pending'));

    if (activeAdminCount + pendingCount >= MAX_INVITED_ADMINS) {
      throw new Error(
        `عدد المديرين الحاليين والدعوات المعلقة بلغ الحد الأقصى (${MAX_INVITED_ADMINS}). يمكنك إلغاء دعوة معلقة أولاً.`
      );
    }

    const [existingPending] = await db
      .select()
      .from(adminInvitations)
      .where(
        and(
          eq(adminInvitations.targetUserId, target.id),
          eq(adminInvitations.status, 'pending')
        )
      )
      .limit(1);

    if (existingPending) {
      throw new Error('توجد دعوة إدارية معلقة بالفعل لهذا المستخدم بانتظار موافقته.');
    }

    const inviteMessage =
      input.message?.trim().slice(0, 300) ||
      'يريد مالك المنصة إضافتك كمدير لإدارة المنصة معه.';

    const [created] = await db
      .insert(adminInvitations)
      .values({
        inviterUserId: input.inviterUserId,
        targetUserId: target.id,
        message: inviteMessage,
        status: 'pending',
      })
      .returning();

    await insertNotification(db, {
      userId: target.id,
      type: 'admin_invite',
      title: 'دعوة للانضمام إلى فريق الإدارة',
      body: inviteMessage,
      linkPath: '/account',
    });

    return {
      ...created,
      targetPlatformCode: target.platformCode,
      targetName: target.displayName,
      targetEmail: target.email,
    };
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to send admin invitation:', error);
    throw new Error('تعذر إرسال دعوة الإدارة.', { cause: error });
  }
}

export async function cancelAdminInvitation(invitationId: number) {
  try {
    const [updated] = await db
      .update(adminInvitations)
      .set({ status: 'cancelled', respondedAt: new Date() })
      .where(
        and(
          eq(adminInvitations.id, invitationId),
          eq(adminInvitations.status, 'pending')
        )
      )
      .returning();

    if (!updated) {
      throw new Error('الدعوة غير موجودة أو لم تعد قيد الانتظار.');
    }
    return updated;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to cancel admin invitation:', error);
    throw new Error('تعذر إلغاء الدعوة.', { cause: error });
  }
}

export async function removeAdminMember(targetUserId: number, ownerUserId: number) {
  try {
    const [target] = await db
      .select()
      .from(users)
      .where(eq(users.id, targetUserId))
      .limit(1);

    if (!target) {
      throw new Error('المستخدم غير موجود.');
    }
    if (target.id === ownerUserId || isOwnerEmail(target.email)) {
      throw new Error('لا يمكن سحب صلاحيات مالك المنصة الرئيسي.');
    }

    const [updated] = await db
      .update(users)
      .set({ role: 'customer' })
      .where(eq(users.id, target.id))
      .returning();

    const { passwordHash: _ph, ...safeUpdated } = updated;
    return safeUpdated;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to remove admin member:', error);
    throw new Error('تعذر سحب صلاحية الإدارة.', { cause: error });
  }
}

export async function respondToAdminInvitation(input: {
  invitationId: number;
  userId: number;
  action: 'accept' | 'decline';
}) {
  try {
    return await db.transaction(async (tx) => {
      const [inv] = await tx
        .select()
        .from(adminInvitations)
        .where(
          and(
            eq(adminInvitations.id, input.invitationId),
            eq(adminInvitations.targetUserId, input.userId)
          )
        )
        .limit(1);

      if (!inv) {
        throw new Error('الدعوة غير موجودة أو لا تخص حسابك.');
      }
      if (inv.status !== 'pending') {
        throw new Error('تم الرد على هذه الدعوة مسبقاً.');
      }

      const [userRow] = await tx
        .select()
        .from(users)
        .where(eq(users.id, input.userId))
        .limit(1);

      if (!userRow || userRow.isBanned) {
        throw new Error('لا يمكن تنفيذ الإجراء لأن الحساب غير متاح أو محظور.');
      }

      if (input.action === 'decline') {
        const [declined] = await tx
          .update(adminInvitations)
          .set({ status: 'declined', respondedAt: new Date() })
          .where(eq(adminInvitations.id, inv.id))
          .returning();
        return { invitation: declined, promoted: false };
      }

      const [{ count: activeAdminCount }] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(users)
        .where(
          and(
            eq(users.role, 'admin'),
            ne(sql`lower(${users.email})`, INITIAL_ADMIN_EMAIL)
          )
        );

      if (activeAdminCount >= MAX_INVITED_ADMINS) {
        throw new Error(
          `عذراً، اكتمل الحد الأقصى لفريق الإدارة (${MAX_INVITED_ADMINS} مدراء).`
        );
      }

      const [accepted] = await tx
        .update(adminInvitations)
        .set({ status: 'accepted', respondedAt: new Date() })
        .where(eq(adminInvitations.id, inv.id))
        .returning();

      await tx
        .update(users)
        .set({ role: 'admin' })
        .where(eq(users.id, input.userId));

      return { invitation: accepted, promoted: true };
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to respond to admin invitation:', error);
    throw new Error('تعذر معالجة الرد على الدعوة.', { cause: error });
  }
}

export async function getCustomerWalletOverview(userId: number) {
  try {
    const [[userRow], deposits, transactions] = await Promise.all([
      db
        .select({ walletBalanceCents: users.walletBalanceCents })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1),
      db
        .select()
        .from(walletDeposits)
        .where(eq(walletDeposits.userId, userId))
        .orderBy(desc(walletDeposits.createdAt))
        .limit(50),
      db
        .select()
        .from(walletTransactions)
        .where(eq(walletTransactions.userId, userId))
        .orderBy(desc(walletTransactions.createdAt))
        .limit(50),
    ]);

    return {
      walletBalanceCents: userRow?.walletBalanceCents ?? 0,
      deposits,
      transactions,
    };
  } catch (error) {
    console.error('Failed to load customer wallet overview:', error);
    throw new Error('تعذر تحميل بيانات المحفظة.', { cause: error });
  }
}

export async function createWalletDepositRequest(input: {
  userId: number;
  isAdmin?: boolean;
  method: string;
  amountCents: number;
  localAmountText?: string | null;
  senderReference: string;
  receiptImageData: string;
  customerNote?: string | null;
}) {
  try {
    await ensureSeeded();

    const [settingsRow] = await db
      .select({
        maintenanceMode: storeSettings.maintenanceMode,
        maintenanceMessage: storeSettings.maintenanceMessage,
      })
      .from(storeSettings)
      .where(eq(storeSettings.key, 'main'))
      .limit(1);

    if (settingsRow?.maintenanceMode && !input.isAdmin) {
      throw new Error(
        settingsRow.maintenanceMessage ||
          'عذراً، جاري تحديث المنصة حالياً. يرجى المحاولة بعد دقائق.'
      );
    }

    const [methodRow] = await db
      .select()
      .from(depositMethods)
      .where(
        and(
          eq(depositMethods.slug, input.method),
          eq(depositMethods.isActive, true),
          ne(depositMethods.slug, 'bank_transfer'),
          ne(depositMethods.imageUrl, 'icon:bank')
        )
      )
      .limit(1);

    if (
      !methodRow ||
      methodRow.nameAr.includes('بنك') ||
      methodRow.accountLabelAr.includes('بنك')
    ) {
      throw new Error('طريقة الإيداع المختارة غير متاحة أو موقفة حالياً.');
    }

    const parsedAmountCents = Math.round(Number(input.amountCents));
    if (!Number.isFinite(parsedAmountCents) || parsedAmountCents < 50 || parsedAmountCents > 500_000) {
      throw new Error('يجب أن يتراوح مبلغ الإيداع بين $0.50 و $5,000.00.');
    }

    const cleanSender = input.senderReference.trim();
    if (cleanSender.length < 3 || cleanSender.length > 80) {
      throw new Error('يرجى إدخال رقم المحوّل أو معرف الحساب المرسل بشكل صحيح.');
    }

    const sanitizedReceipt = validateReceiptDataUrl(input.receiptImageData);
    if (!sanitizedReceipt) {
      throw new Error('يرجى إرفاق صورة إيصال التحويل لإرسال طلب الإيداع.');
    }

    const receiptMd5 = crypto.createHash('md5').update(sanitizedReceipt).digest('hex');

    return await db.transaction(async (tx) => {
      const [{ pendingCount }] = await tx
        .select({ pendingCount: sql<number>`count(*)::int` })
        .from(walletDeposits)
        .where(
          and(
            eq(walletDeposits.userId, input.userId),
            eq(walletDeposits.status, 'pending')
          )
        );

      if (pendingCount >= 5) {
        throw new Error(
          'لديك 5 طلبات إيداع قيد المراجعة حالياً. يرجى انتظار مراجعة الطلبات السابقة أولاً.'
        );
      }

      const [duplicateReceipt] = await tx
        .select({ id: walletDeposits.id })
        .from(walletDeposits)
        .where(
          and(
            inArray(walletDeposits.status, ['pending', 'approved']),
            sql`md5(${walletDeposits.receiptImageData}) = ${receiptMd5}`
          )
        )
        .limit(1);

      if (duplicateReceipt) {
        throw new Error(
          'صورة الإيصال هذه مستخدمة بالفعل في طلب إيداع سابق أو قيد المراجعة. يرجى رفع صورة إيصال التحويل الجديد.'
        );
      }

      const depositNumber = `DEP-${crypto.randomInt(10_000_000, 99_999_999)}`;

      const [created] = await tx
        .insert(walletDeposits)
        .values({
          depositNumber,
          userId: input.userId,
          method: methodRow.slug,
          methodNameSnapshot: methodRow.nameAr,
          amountCents: parsedAmountCents,
          localAmountText: input.localAmountText?.trim().slice(0, 60) || null,
          senderReference: cleanSender,
          receiptImageData: sanitizedReceipt,
          customerNote: input.customerNote?.trim().slice(0, 300) || null,
          status: 'pending',
        })
        .returning();

      await notifyActiveAdmins(tx, {
        type: 'deposit_new',
        title: `طلب إيداع محفظة جديد ${depositNumber}`,
        body: `مبلغ $${(parsedAmountCents / 100).toFixed(2)} عبر ${methodRow.nameAr} — بانتظار المراجعة`,
        linkPath: '/admin',
      });

      return created;
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to create wallet deposit request:', error);
    throw new Error('تعذر إرسال طلب الإيداع.', { cause: error });
  }
}

const DEPOSIT_METHOD_AR: Record<string, string> = {
  vodafone_cash: 'فودافون كاش',
  instapay: 'إنستا باي',
  orange_cash: 'أورنج كاش',
  etisalat_cash: 'اتصالات كاش',
  bank_transfer: 'تحويل مباشر',
};

export async function reviewWalletDepositRequest(input: {
  depositId: number;
  actorUserId: number;
  action: 'approve' | 'reject';
  adminNote?: string | null;
}) {
  try {
    return await db.transaction(async (tx) => {
      const nextStatus = input.action === 'approve' ? 'approved' : 'rejected';

      const [updatedDeposit] = await tx
        .update(walletDeposits)
        .set({
          status: nextStatus,
          adminNote: input.adminNote?.trim().slice(0, 300) || null,
          reviewedByUserId: input.actorUserId,
          reviewedAt: new Date(),
        })
        .where(
          and(
            eq(walletDeposits.id, input.depositId),
            eq(walletDeposits.status, 'pending')
          )
        )
        .returning();

      if (!updatedDeposit) {
        const [exists] = await tx
          .select({ status: walletDeposits.status })
          .from(walletDeposits)
          .where(eq(walletDeposits.id, input.depositId))
          .limit(1);
        if (!exists) {
          throw new Error('طلب الإيداع غير موجود.');
        }
        throw new Error('تمت مراجعة طلب الإيداع هذا مسبقاً.');
      }

      if (input.action === 'approve') {
        const [creditedUser] = await tx
          .update(users)
          .set({
            walletBalanceCents: sql`${users.walletBalanceCents} + ${updatedDeposit.amountCents}`,
          })
          .where(eq(users.id, updatedDeposit.userId))
          .returning({ walletBalanceCents: users.walletBalanceCents });

        if (!creditedUser) {
          throw new Error('حساب المستخدم غير موجود.');
        }

        const methodLabel =
          updatedDeposit.methodNameSnapshot ||
          DEPOSIT_METHOD_AR[updatedDeposit.method] ||
          updatedDeposit.method;

        await tx.insert(walletTransactions).values({
          userId: updatedDeposit.userId,
          type: 'deposit',
          amountCents: updatedDeposit.amountCents,
          balanceAfterCents: creditedUser.walletBalanceCents,
          descriptionAr: `إيداع رصيد مقبول عبر ${methodLabel}`,
          referenceCode: updatedDeposit.depositNumber,
        });

        await insertNotification(tx, {
          userId: updatedDeposit.userId,
          type: 'deposit_update',
          title: `تمت الموافقة على الإيداع ${updatedDeposit.depositNumber}`,
          body: `تمت إضافة $${(updatedDeposit.amountCents / 100).toFixed(2)} إلى محفظتك بالمنصة بنجاح.`,
          linkPath: '/wallet',
        });
      } else {
        await insertNotification(tx, {
          userId: updatedDeposit.userId,
          type: 'deposit_update',
          title: `تم رفض طلب الإيداع ${updatedDeposit.depositNumber}`,
          body: updatedDeposit.adminNote
            ? `السبب: ${updatedDeposit.adminNote}`
            : 'يرجى مراجعة بيانات الإيصال والتواصل مع الدعم إذا لزم الأمر.',
          linkPath: '/wallet',
        });
      }

      return updatedDeposit;
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to review wallet deposit:', error);
    throw new Error('تعذر مراجعة طلب الإيداع.', { cause: error });
  }
}

export async function adminAdjustUserWalletBalance(input: {
  actorUserId: number;
  actorIsOwner: boolean;
  actorPlatformCode?: string | null;
  targetUserId?: number;
  platformCode?: string;
  action: 'credit' | 'debit';
  amountCents: number;
  reason?: string;
}) {
  try {
    const parsedCents = Math.round(Number(input.amountCents));
    if (!Number.isFinite(parsedCents) || parsedCents < 1 || parsedCents > 1_000_000) {
      throw new Error('يجب أن يكون المبلغ بين $0.01 و $10,000.00.');
    }

    return await db.transaction(async (tx) => {
      let targetRow = null;
      if (Number.isInteger(input.targetUserId) && Number(input.targetUserId) > 0) {
        const [found] = await tx
          .select()
          .from(users)
          .where(eq(users.id, Number(input.targetUserId)))
          .limit(1);
        targetRow = found ?? null;
      } else if (input.platformCode && input.platformCode.trim()) {
        const normalized = normalizePlatformCodeInput(input.platformCode);
        const [found] = await tx
          .select()
          .from(users)
          .where(eq(users.platformCode, normalized))
          .limit(1);
        targetRow = found ?? null;
      }

      if (!targetRow) {
        throw new Error('لم يتم العثور على المستخدم المطلوب. تأكد من الـ ID.');
      }

      if (!input.actorIsOwner) {
        if (isOwnerEmail(targetRow.email) || targetRow.role === 'admin' || targetRow.id === input.actorUserId) {
          throw new Error('يمكن لمالك المنصة الرئيسي فقط تعديل أرصدة حسابات الإدارة أو حسابه الشخصي.');
        }
      }

      const actorTag = input.actorPlatformCode ? ` [${input.actorPlatformCode}]` : '';
      const cleanReason =
        typeof input.reason === 'string' && input.reason.trim()
          ? input.reason.trim().slice(0, 180)
          : '';

      if (input.action === 'credit') {
        const [updated] = await tx
          .update(users)
          .set({
            walletBalanceCents: sql`${users.walletBalanceCents} + ${parsedCents}`,
          })
          .where(eq(users.id, targetRow.id))
          .returning();

        const { passwordHash: _ph, ...safeUpdated } = updated;

        await tx.insert(walletTransactions).values({
          userId: targetRow.id,
          type: 'admin_credit',
          amountCents: parsedCents,
          balanceAfterCents: updated.walletBalanceCents,
          descriptionAr:
            (cleanReason || 'إضافة رصيد إدارية إلى المحفظة') + actorTag,
          referenceCode: targetRow.platformCode,
        });

        await insertNotification(tx, {
          userId: targetRow.id,
          type: 'wallet_adjust',
          title: `تمت إضافة +$${(parsedCents / 100).toFixed(2)} إلى محفظتك`,
          body: cleanReason || 'إضافة رصيد إدارية إلى محفظتك بالمنصة.',
          linkPath: '/wallet',
        });

        return safeUpdated;
      }

      const [updated] = await tx
        .update(users)
        .set({
          walletBalanceCents: sql`${users.walletBalanceCents} - ${parsedCents}`,
        })
        .where(
          and(
            eq(users.id, targetRow.id),
            gte(users.walletBalanceCents, parsedCents)
          )
        )
        .returning();

      if (!updated) {
        throw new Error('رصيد محفظة المستخدم الحالي أقل من المبلغ المطلوب خصمه.');
      }

      const { passwordHash: _ph, ...safeUpdated } = updated;

      await tx.insert(walletTransactions).values({
        userId: targetRow.id,
        type: 'admin_debit',
        amountCents: -parsedCents,
        balanceAfterCents: updated.walletBalanceCents,
        descriptionAr: (cleanReason || 'خصم رصيد إداري من المحفظة') + actorTag,
        referenceCode: targetRow.platformCode,
      });

      await insertNotification(tx, {
        userId: targetRow.id,
        type: 'wallet_adjust',
        title: `تم خصم -$${(parsedCents / 100).toFixed(2)} من محفظتك`,
        body: cleanReason || 'تعديل رصيد إداري على محفظتك بالمنصة.',
        linkPath: '/wallet',
      });

      return safeUpdated;
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to adjust user wallet balance:', error);
    throw new Error('تعذر تعديل رصيد المحفظة.', { cause: error });
  }
}

export async function listUserNotifications(userId: number) {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(30);

    const unreadCount = rows.filter((n) => !n.isRead).length;
    return { notifications: rows, unreadCount };
  } catch (error) {
    console.error('Failed to fetch notifications:', error);
    throw new Error('تعذر جلب الإشعارات.', { cause: error });
  }
}

export async function markUserNotificationsRead(userId: number, notificationId?: number) {
  try {
    if (Number.isInteger(notificationId) && Number(notificationId) > 0) {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(
          and(
            eq(notifications.id, Number(notificationId)),
            eq(notifications.userId, userId)
          )
        );
    } else {
      await db
        .update(notifications)
        .set({ isRead: true })
        .where(
          and(eq(notifications.userId, userId), eq(notifications.isRead, false))
        );
    }
    return await listUserNotifications(userId);
  } catch (error) {
    console.error('Failed to mark notifications read:', error);
    throw new Error('تعذر تحديث حالة الإشعارات.', { cause: error });
  }
}

export async function createSupportTicket(input: {
  userId?: number | null;
  senderName: string;
  senderContact: string;
  subject?: string;
  orderNumber?: string | null;
  message: string;
}) {
  try {
    const cleanName = input.senderName.trim().slice(0, 80);
    const cleanContact = input.senderContact.trim().slice(0, 120);
    const cleanSubject = (input.subject?.trim() || 'شكوى أو استفسار دعم').slice(0, 120);
    const cleanMessage = input.message.trim().slice(0, 1500);
    const cleanOrderNumber = input.orderNumber?.trim().slice(0, 40) || null;

    if (cleanName.length < 2) {
      throw new Error('يرجى كتابة الاسم بشكل صحيح.');
    }
    if (cleanContact.length < 3) {
      throw new Error('يرجى إدخال وسيلة تواصل واضحة (بريد إلكتروني أو رقم هاتف).');
    }
    if (cleanMessage.length < 5) {
      throw new Error('يرجى كتابة تفاصيل الشكوى أو الرسالة بوضوح (5 أحرف على الأقل).');
    }

    const ticketNumber = `SUP-${crypto.randomInt(100000, 999999)}`;

    return await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(supportTickets)
        .values({
          ticketNumber,
          userId: input.userId ?? null,
          senderName: cleanName,
          senderContact: cleanContact,
          subject: cleanSubject,
          orderNumber: cleanOrderNumber,
          message: cleanMessage,
          status: 'open',
        })
        .returning();

      await notifyActiveAdmins(tx, {
        type: 'ticket_new',
        title: `شكوى / رسالة جديدة ${ticketNumber}`,
        body: `${cleanName} — ${cleanSubject}: ${cleanMessage.slice(0, 140)}`,
        linkPath: '/admin?tab=support',
      });

      return created;
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to create support ticket:', error);
    throw new Error('تعذر إرسال رسالتك حالياً.', { cause: error });
  }
}

export async function listMySupportTickets(userId: number) {
  try {
    return await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.userId, userId))
      .orderBy(desc(supportTickets.createdAt))
      .limit(50);
  } catch (error) {
    console.error('Failed to fetch user support tickets:', error);
    throw new Error('تعذر جلب سجل رسائلك.', { cause: error });
  }
}

export async function replySupportTicket(input: {
  ticketId: number;
  actorUserId: number;
  status: 'replied' | 'closed';
  adminReply?: string | null;
}) {
  try {
    const cleanReply = input.adminReply?.trim().slice(0, 1500) || null;
    if (input.status === 'replied' && !cleanReply) {
      throw new Error('يرجى كتابة نص الرد للعميل أولاً.');
    }

    return await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.id, input.ticketId))
        .limit(1);

      if (!existing) {
        throw new Error('التذكرة أو الشكوى غير موجودة.');
      }

      const [updated] = await tx
        .update(supportTickets)
        .set({
          status: input.status,
          adminReply: cleanReply ?? existing.adminReply,
          repliedByUserId: input.actorUserId,
          repliedAt: new Date(),
        })
        .where(eq(supportTickets.id, input.ticketId))
        .returning();

      if (existing.userId) {
        await insertNotification(tx, {
          userId: existing.userId,
          type: 'ticket_reply',
          title:
            input.status === 'replied'
              ? `رد الإدارة على رسالتك ${existing.ticketNumber}`
              : `تم إغلاق الشكوى ${existing.ticketNumber}`,
          body:
            cleanReply ||
            'تمت مراجعة شكواك وإغلاقها من فريق الدعم. يمكنك التواصل معنا في أي وقت.',
          linkPath: '/contact',
        });
      }

      return updated;
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to reply to support ticket:', error);
    throw new Error('تعذر حفظ الرد على الشكوى.', { cause: error });
  }
}

function clampPct(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

export async function createAppFrame(input: {
  name: string;
  imageUrl: string;
  isTransparentCenter?: boolean;
  insetShape?: string;
  insetTopPct?: number;
  insetLeftPct?: number;
  insetSizePct?: number;
  activateImmediately?: boolean;
}) {
  try {
    const cleanName = input.name.trim().slice(0, 80);
    if (!cleanName) throw new Error('اسم الإطار مطلوب.');
    const safeImage = validateImageUrlOrDataUrl(input.imageUrl, '');
    if (!safeImage) throw new Error('صورة الإطار مطلوبة.');

    const insetShape = input.insetShape === 'circle' ? 'circle' : 'rounded';
    const [created] = await db
      .insert(appFrames)
      .values({
        name: cleanName,
        imageUrl: safeImage,
        isTransparentCenter: Boolean(input.isTransparentCenter),
        insetShape,
        insetTopPct: clampPct(input.insetTopPct, 4, 42, 18),
        insetLeftPct: clampPct(input.insetLeftPct, 4, 42, 18),
        insetSizePct: clampPct(input.insetSizePct, 30, 88, 64),
        sortOrder: 50,
      })
      .returning();

    if (input.activateImmediately) {
      await db
        .update(storeSettings)
        .set({ activeAppFrameId: created.id, framesInitialized: true, updatedAt: new Date() })
        .where(eq(storeSettings.key, 'main'));
    }

    return created;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to create app frame:', error);
    throw new Error('تعذر إضافة الإطار.', { cause: error });
  }
}

export async function updateAppFrame(
  frameId: number,
  patch: {
    name?: string;
    imageUrl?: string;
    isTransparentCenter?: boolean;
    insetShape?: string;
    insetTopPct?: number;
    insetLeftPct?: number;
    insetSizePct?: number;
    sortOrder?: number;
  }
) {
  try {
    const updateSet: Record<string, unknown> = {};
    if (patch.name !== undefined && patch.name.trim()) {
      updateSet.name = patch.name.trim().slice(0, 80);
    }
    if (patch.imageUrl !== undefined && patch.imageUrl.trim()) {
      updateSet.imageUrl = validateImageUrlOrDataUrl(patch.imageUrl, '');
    }
    if (patch.isTransparentCenter !== undefined) {
      updateSet.isTransparentCenter = Boolean(patch.isTransparentCenter);
    }
    if (patch.insetShape !== undefined) {
      updateSet.insetShape = patch.insetShape === 'circle' ? 'circle' : 'rounded';
    }
    if (patch.insetTopPct !== undefined) {
      updateSet.insetTopPct = clampPct(patch.insetTopPct, 4, 42, 18);
    }
    if (patch.insetLeftPct !== undefined) {
      updateSet.insetLeftPct = clampPct(patch.insetLeftPct, 4, 42, 18);
    }
    if (patch.insetSizePct !== undefined) {
      updateSet.insetSizePct = clampPct(patch.insetSizePct, 30, 88, 64);
    }
    if (patch.sortOrder !== undefined && Number.isFinite(Number(patch.sortOrder))) {
      updateSet.sortOrder = Math.round(Number(patch.sortOrder));
    }

    const [updated] = await db
      .update(appFrames)
      .set(updateSet)
      .where(eq(appFrames.id, frameId))
      .returning();

    if (!updated) throw new Error('الإطار غير موجود.');
    return updated;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update app frame:', error);
    throw new Error('تعذر تحديث بيانات الإطار.', { cause: error });
  }
}

export async function deleteAppFrame(frameId: number) {
  try {
    return await db.transaction(async (tx) => {
      await tx
        .update(storeSettings)
        .set({ activeAppFrameId: null, updatedAt: new Date() })
        .where(
          and(
            eq(storeSettings.key, 'main'),
            eq(storeSettings.activeAppFrameId, frameId)
          )
        );

      const [deleted] = await tx
        .delete(appFrames)
        .where(eq(appFrames.id, frameId))
        .returning();
      if (!deleted) throw new Error('الإطار غير موجود.');
      return deleted;
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to delete app frame:', error);
    throw new Error('تعذر حذف الإطار.', { cause: error });
  }
}

async function normalizeCustomSectionsOrder(executor: DbExecutor = db) {
  const rows = await executor
    .select({ id: customSections.id, sortOrder: customSections.sortOrder })
    .from(customSections)
    .orderBy(asc(customSections.sortOrder), asc(customSections.id));

  for (let i = 0; i < rows.length; i++) {
    if (rows[i].sortOrder !== i + 1) {
      await executor
        .update(customSections)
        .set({ sortOrder: i + 1 })
        .where(eq(customSections.id, rows[i].id));
    }
  }
}

async function normalizeSectionItemsOrder(sectionId: number, executor: DbExecutor = db) {
  const rows = await executor
    .select({ id: customSectionItems.id, sortOrder: customSectionItems.sortOrder })
    .from(customSectionItems)
    .where(eq(customSectionItems.sectionId, sectionId))
    .orderBy(asc(customSectionItems.sortOrder), asc(customSectionItems.id));

  for (let i = 0; i < rows.length; i++) {
    if (rows[i].sortOrder !== i + 1) {
      await executor
        .update(customSectionItems)
        .set({ sortOrder: i + 1 })
        .where(eq(customSectionItems.id, rows[i].id));
    }
  }
}

export async function createCustomSection(input: {
  titleAr: string;
  subtitleAr?: string;
  imageUrl?: string;
  frameImageUrl?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}) {
  try {
    const cleanTitle = input.titleAr.trim().slice(0, 80);
    if (!cleanTitle) throw new Error('اسم القسم مطلوب.');
    const safeImage = validateImageUrlOrDataUrl(
      input.imageUrl,
      '/src/assets/images/hero_coins_showcase_1796611289282.jpg'
    );
    const safeFrame = validateOptionalImageUrlOrDataUrl(input.frameImageUrl);

    return await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(customSections)
        .values({
          titleAr: cleanTitle,
          subtitleAr: (input.subtitleAr ?? '').trim().slice(0, 140),
          imageUrl: safeImage,
          frameImageUrl: safeFrame,
          isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
          sortOrder: Number.isFinite(Number(input.sortOrder))
            ? Math.max(1, Math.round(Number(input.sortOrder)))
            : 999,
        })
        .returning();

      await normalizeCustomSectionsOrder(tx);
      return { ...created, items: [] };
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to create custom section:', error);
    throw new Error('تعذر إنشاء القسم الإضافي.', { cause: error });
  }
}

export async function updateCustomSection(
  sectionId: number,
  patch: {
    titleAr?: string;
    subtitleAr?: string;
    imageUrl?: string;
    frameImageUrl?: string | null;
    isActive?: boolean;
    sortOrder?: number;
  }
) {
  try {
    const updateSet: Record<string, unknown> = {};
    if (patch.titleAr !== undefined && patch.titleAr.trim()) {
      updateSet.titleAr = patch.titleAr.trim().slice(0, 80);
    }
    if (patch.subtitleAr !== undefined) {
      updateSet.subtitleAr = patch.subtitleAr.trim().slice(0, 140);
    }
    if (patch.imageUrl !== undefined && patch.imageUrl.trim()) {
      updateSet.imageUrl = validateImageUrlOrDataUrl(
        patch.imageUrl,
        '/src/assets/images/hero_coins_showcase_1796611289282.jpg'
      );
    }
    if (patch.frameImageUrl !== undefined) {
      updateSet.frameImageUrl = validateOptionalImageUrlOrDataUrl(patch.frameImageUrl);
    }
    if (patch.isActive !== undefined) {
      updateSet.isActive = Boolean(patch.isActive);
    }
    if (patch.sortOrder !== undefined && Number.isFinite(Number(patch.sortOrder))) {
      updateSet.sortOrder = Math.max(1, Math.round(Number(patch.sortOrder)));
    }

    const [updated] = await db
      .update(customSections)
      .set(updateSet)
      .where(eq(customSections.id, sectionId))
      .returning();
    if (!updated) throw new Error('القسم غير موجود.');
    return updated;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update custom section:', error);
    throw new Error('تعذر تحديث القسم.', { cause: error });
  }
}

export async function deleteCustomSection(sectionId: number) {
  try {
    return await db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(customSections)
        .where(eq(customSections.id, sectionId))
        .returning();
      if (!deleted) throw new Error('القسم غير موجود.');
      await normalizeCustomSectionsOrder(tx);
      return deleted;
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to delete custom section:', error);
    throw new Error('تعذر حذف القسم.', { cause: error });
  }
}

const VALID_SECTION_ITEM_TARGETS = ['app', 'apps', 'wallet', 'contact', 'url'] as const;

export async function createCustomSectionItem(input: {
  sectionId: number;
  titleAr: string;
  subtitleAr?: string;
  badgeText?: string;
  priceText?: string;
  imageUrl?: string;
  targetType?: string;
  targetValue?: string | null;
  isActive?: boolean;
  sortOrder?: number;
}) {
  try {
    const cleanTitle = input.titleAr.trim().slice(0, 80);
    if (!cleanTitle) throw new Error('عنوان العنصر مطلوب.');

    const [sectionRow] = await db
      .select({ id: customSections.id })
      .from(customSections)
      .where(eq(customSections.id, input.sectionId))
      .limit(1);
    if (!sectionRow) throw new Error('القسم المختار غير موجود.');

    const safeImage = validateImageUrlOrDataUrl(
      input.imageUrl,
      '/src/assets/images/hero_coins_showcase_1796611289282.jpg'
    );
    const targetType = VALID_SECTION_ITEM_TARGETS.includes(
      (input.targetType || 'apps') as (typeof VALID_SECTION_ITEM_TARGETS)[number]
    )
      ? (input.targetType as string)
      : 'apps';

    const targetValue =
      targetType === 'url'
        ? validateOptionalHttpsUrl(input.targetValue)
        : input.targetValue?.trim().slice(0, 120) || null;

    return await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(customSectionItems)
        .values({
          sectionId: input.sectionId,
          titleAr: cleanTitle,
          subtitleAr: (input.subtitleAr ?? '').trim().slice(0, 140),
          badgeText: (input.badgeText ?? '').trim().slice(0, 40),
          priceText: (input.priceText ?? '').trim().slice(0, 40),
          imageUrl: safeImage,
          targetType,
          targetValue,
          isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
          sortOrder: Number.isFinite(Number(input.sortOrder))
            ? Math.max(1, Math.round(Number(input.sortOrder)))
            : 999,
        })
        .returning();

      await normalizeSectionItemsOrder(input.sectionId, tx);
      return created;
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to create custom section item:', error);
    throw new Error('تعذر إضافة العنصر للقسم.', { cause: error });
  }
}

export async function updateCustomSectionItem(
  itemId: number,
  patch: {
    titleAr?: string;
    subtitleAr?: string;
    badgeText?: string;
    priceText?: string;
    imageUrl?: string;
    targetType?: string;
    targetValue?: string | null;
    isActive?: boolean;
    sortOrder?: number;
  }
) {
  try {
    const updateSet: Record<string, unknown> = {};
    if (patch.titleAr !== undefined && patch.titleAr.trim()) {
      updateSet.titleAr = patch.titleAr.trim().slice(0, 80);
    }
    if (patch.subtitleAr !== undefined) {
      updateSet.subtitleAr = patch.subtitleAr.trim().slice(0, 140);
    }
    if (patch.badgeText !== undefined) {
      updateSet.badgeText = patch.badgeText.trim().slice(0, 40);
    }
    if (patch.priceText !== undefined) {
      updateSet.priceText = patch.priceText.trim().slice(0, 40);
    }
    if (patch.imageUrl !== undefined && patch.imageUrl.trim()) {
      updateSet.imageUrl = validateImageUrlOrDataUrl(
        patch.imageUrl,
        '/src/assets/images/hero_coins_showcase_1796611289282.jpg'
      );
    }
    if (patch.targetType !== undefined) {
      if (
        !VALID_SECTION_ITEM_TARGETS.includes(
          patch.targetType as (typeof VALID_SECTION_ITEM_TARGETS)[number]
        )
      ) {
        throw new Error('نوع الوجهة غير صالح.');
      }
      updateSet.targetType = patch.targetType;
    }
    if (patch.targetValue !== undefined) {
      const effectiveType = (patch.targetType ?? updateSet.targetType) as string | undefined;
      updateSet.targetValue =
        effectiveType === 'url'
          ? validateOptionalHttpsUrl(patch.targetValue)
          : patch.targetValue?.trim().slice(0, 120) || null;
    }
    if (patch.isActive !== undefined) {
      updateSet.isActive = Boolean(patch.isActive);
    }
    if (patch.sortOrder !== undefined && Number.isFinite(Number(patch.sortOrder))) {
      updateSet.sortOrder = Math.max(1, Math.round(Number(patch.sortOrder)));
    }

    const [updated] = await db
      .update(customSectionItems)
      .set(updateSet)
      .where(eq(customSectionItems.id, itemId))
      .returning();
    if (!updated) throw new Error('العنصر غير موجود.');
    return updated;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update custom section item:', error);
    throw new Error('تعذر تحديث العنصر.', { cause: error });
  }
}

export async function deleteCustomSectionItem(itemId: number) {
  try {
    return await db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(customSectionItems)
        .where(eq(customSectionItems.id, itemId))
        .returning();
      if (!deleted) throw new Error('العنصر غير موجود.');
      await normalizeSectionItemsOrder(deleted.sectionId, tx);
      return deleted;
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to delete custom section item:', error);
    throw new Error('تعذر حذف العنصر.', { cause: error });
  }
}

const CAIRO_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Cairo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const CAIRO_LABEL_FORMATTER = new Intl.DateTimeFormat('ar-EG', {
  timeZone: 'Africa/Cairo',
  month: 'short',
  day: 'numeric',
});

function summarizeOrderProfitBucket(
  bucketOrders: Array<typeof orders.$inferSelect>
): ProfitPeriodSummary {
  let ordersCount = 0;
  let costedOrdersCount = 0;
  let revenueCents = 0;
  let costCents = 0;
  let profitCents = 0;
  let costedRevenueCents = 0;

  for (const ord of bucketOrders) {
    ordersCount += 1;
    revenueCents += ord.priceCentsSnapshot;
    if (ord.costCentsSnapshot !== null && ord.costCentsSnapshot !== undefined) {
      costedOrdersCount += 1;
      costCents += ord.costCentsSnapshot;
      const computedProfit =
        ord.profitCentsSnapshot !== null && ord.profitCentsSnapshot !== undefined
          ? ord.profitCentsSnapshot
          : ord.priceCentsSnapshot - ord.costCentsSnapshot;
      profitCents += computedProfit;
      costedRevenueCents += ord.priceCentsSnapshot;
    }
  }

  const marginBps =
    costCents > 0
      ? Math.round((profitCents * 10000) / costCents)
      : costedRevenueCents > 0
        ? Math.round((profitCents * 10000) / costedRevenueCents)
        : 0;

  return {
    ordersCount,
    costedOrdersCount,
    revenueCents,
    costCents,
    profitCents,
    marginBps,
  };
}

function buildOwnerProfitReport(input: {
  allOrders: Array<typeof orders.$inferSelect>;
  allApps: Array<typeof apps.$inferSelect>;
  startOfToday: Date;
  startOfMonth: Date;
}): AdminProfitReport {
  const completedOrders = input.allOrders.filter((o) => o.status === 'completed');
  const pendingOrders = input.allOrders.filter(
    (o) => o.status === 'pending' || o.status === 'processing'
  );

  const todayOrders = completedOrders.filter(
    (o) => new Date(o.createdAt).getTime() >= input.startOfToday.getTime()
  );
  const monthOrders = completedOrders.filter(
    (o) => new Date(o.createdAt).getTime() >= input.startOfMonth.getTime()
  );

  const today = summarizeOrderProfitBucket(todayOrders);
  const month = summarizeOrderProfitBucket(monthOrders);
  const allTime = summarizeOrderProfitBucket(completedOrders);
  const pendingPipeline = summarizeOrderProfitBucket(pendingOrders);

  const uncostedCompletedCount = completedOrders.filter(
    (o) => o.costCentsSnapshot === null || o.costCentsSnapshot === undefined
  ).length;
  const unconfiguredAppsCount = input.allApps.filter(
    (a) => a.isActive && (!a.costRatePriceCents || a.costRatePriceCents <= 0)
  ).length;

  const appLookup = new Map(input.allApps.map((a) => [a.id, a]));
  const appAgg = new Map<
    number,
    {
      appId: number;
      appName: string;
      appNameAr: string;
      imageUrl: string;
      currencyUnit: string;
      completedOrdersCount: number;
      costedOrdersCount: number;
      coinsSold: number;
      revenueCents: number;
      costCents: number;
      profitCents: number;
    }
  >();

  for (const ord of completedOrders) {
    const appRow = appLookup.get(ord.appId);
    const current = appAgg.get(ord.appId) ?? {
      appId: ord.appId,
      appName: appRow?.name ?? ord.appNameSnapshot,
      appNameAr: appRow?.nameAr ?? ord.appNameSnapshot,
      imageUrl: appRow?.imageUrl ?? 'svg:default',
      currencyUnit: appRow?.currencyUnit ?? 'كوينز',
      completedOrdersCount: 0,
      costedOrdersCount: 0,
      coinsSold: 0,
      revenueCents: 0,
      costCents: 0,
      profitCents: 0,
    };

    current.completedOrdersCount += 1;
    current.coinsSold += ord.coinsAmountSnapshot + ord.bonusCoinsSnapshot;
    current.revenueCents += ord.priceCentsSnapshot;
    if (ord.costCentsSnapshot !== null && ord.costCentsSnapshot !== undefined) {
      current.costedOrdersCount += 1;
      current.costCents += ord.costCentsSnapshot;
      current.profitCents +=
        ord.profitCentsSnapshot !== null && ord.profitCentsSnapshot !== undefined
          ? ord.profitCentsSnapshot
          : ord.priceCentsSnapshot - ord.costCentsSnapshot;
    }
    appAgg.set(ord.appId, current);
  }

  const byApp: AppProfitBreakdown[] = Array.from(appAgg.values())
    .map((entry) => ({
      ...entry,
      marginBps:
        entry.costCents > 0
          ? Math.round((entry.profitCents * 10000) / entry.costCents)
          : 0,
    }))
    .sort((a, b) => b.profitCents - a.profitCents || b.revenueCents - a.revenueCents);

  // Last 14 days in Cairo timezone
  const dailyMap = new Map<
    string,
    { dateKey: string; labelAr: string; ordersCount: number; revenueCents: number; costCents: number; profitCents: number }
  >();
  const nowMs = Date.now();
  for (let offset = 13; offset >= 0; offset--) {
    const dt = new Date(nowMs - offset * 24 * 60 * 60 * 1000);
    const key = CAIRO_DATE_FORMATTER.format(dt);
    if (!dailyMap.has(key)) {
      dailyMap.set(key, {
        dateKey: key,
        labelAr: CAIRO_LABEL_FORMATTER.format(dt),
        ordersCount: 0,
        revenueCents: 0,
        costCents: 0,
        profitCents: 0,
      });
    }
  }

  for (const ord of completedOrders) {
    const key = CAIRO_DATE_FORMATTER.format(new Date(ord.createdAt));
    const bucket = dailyMap.get(key);
    if (!bucket) continue;
    bucket.ordersCount += 1;
    bucket.revenueCents += ord.priceCentsSnapshot;
    if (ord.costCentsSnapshot !== null && ord.costCentsSnapshot !== undefined) {
      bucket.costCents += ord.costCentsSnapshot;
      bucket.profitCents +=
        ord.profitCentsSnapshot !== null && ord.profitCentsSnapshot !== undefined
          ? ord.profitCentsSnapshot
          : ord.priceCentsSnapshot - ord.costCentsSnapshot;
    }
  }

  const dailySeries: DailyProfitRow[] = Array.from(dailyMap.values());

  return {
    timezoneLabel: 'توقيت القاهرة (مصر)',
    today,
    month,
    allTime,
    pendingPipeline,
    uncostedCompletedCount,
    unconfiguredAppsCount,
    byApp,
    dailySeries,
  };
}

function sanitizeTierRulesInput(rawTiers: unknown): ProfitTierRule[] {
  if (!Array.isArray(rawTiers)) return [];
  const cleaned: ProfitTierRule[] = [];
  for (const item of rawTiers) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const minCoins = Math.round(Number(obj.minCoins));
    const marginBps = Math.round(Number(obj.marginBps));
    const rawSell = obj.sellRatePriceCents;
    const sellRatePriceCents =
      rawSell !== undefined && rawSell !== null && Number.isFinite(Number(rawSell))
        ? Math.max(1, Math.min(10_000_000, Math.round(Number(rawSell))))
        : null;
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 40) : '';

    if (!Number.isFinite(minCoins) || minCoins < 1 || minCoins > 100_000_000) {
      throw new Error('الحد الأدنى للكمية في الشريحة يجب أن يكون رقماً صحيحاً أكبر من 0.');
    }
    if (!Number.isFinite(marginBps) || marginBps < -9000 || marginBps > 500_000) {
      throw new Error('نسبة الربح في الشريحة غير صالحة.');
    }

    cleaned.push({
      minCoins,
      marginBps,
      ...(sellRatePriceCents ? { sellRatePriceCents } : {}),
      ...(label ? { label } : {}),
    });
  }

  cleaned.sort((a, b) => a.minCoins - b.minCoins);
  const deduped = new Map<number, ProfitTierRule>();
  for (const tier of cleaned) {
    deduped.set(tier.minCoins, tier);
  }
  const finalList = Array.from(deduped.values());
  if (finalList.length > 12) {
    throw new Error('الحد الأقصى للشرائح لكل تطبيق هو 12 شريحة.');
  }
  return finalList;
}

export async function updateAppProfitConfig(
  appId: number,
  input: {
    costRatePriceCents: number;
    profitMarginBps: number;
    tieredPricingEnabled: boolean;
    profitTiers: ProfitTierRule[];
    syncSellRate?: boolean;
    syncPackages?: boolean;
    backfillUncostedOrders?: boolean;
  }
) {
  try {
    await ensureSeeded();

    const costRatePriceCents = Math.round(Number(input.costRatePriceCents));
    if (
      !Number.isFinite(costRatePriceCents) ||
      costRatePriceCents < 0 ||
      costRatePriceCents > 10_000_000
    ) {
      throw new Error('سعر التكلفة غير صالح.');
    }

    const profitMarginBps = Math.round(Number(input.profitMarginBps));
    if (
      !Number.isFinite(profitMarginBps) ||
      profitMarginBps < -9000 ||
      profitMarginBps > 500_000
    ) {
      throw new Error('نسبة الربح الافتراضية غير صالحة.');
    }

    const tieredPricingEnabled = Boolean(input.tieredPricingEnabled);
    const cleanTiers = sanitizeTierRulesInput(input.profitTiers);

    return await db.transaction(async (tx) => {
      const [existingApp] = await tx
        .select()
        .from(apps)
        .where(eq(apps.id, appId))
        .limit(1);

      if (!existingApp) {
        throw new Error('التطبيق غير موجود.');
      }

      const safeRateCoins = Math.max(1, existingApp.rateCoins || 1000);
      let nextRatePriceCents = existingApp.ratePriceCents;
      let nextMarginBps = profitMarginBps;

      if (input.syncSellRate && costRatePriceCents > 0) {
        nextRatePriceCents = computeSellRateFromCostAndMargin(
          costRatePriceCents,
          profitMarginBps
        );
      } else if (
        costRatePriceCents > 0 &&
        profitMarginBps === 0 &&
        existingApp.profitMarginBps === 0 &&
        existingApp.costRatePriceCents === 0
      ) {
        // Compute effective current margin when owner first enters wholesale cost without syncing sell price
        nextMarginBps = computeMarginBpsFromCostAndSell(
          costRatePriceCents,
          existingApp.ratePriceCents
        );
      }

      const normalizedTiers = cleanTiers.map((tier) => ({
        ...tier,
        sellRatePriceCents: resolveTierSellRateCents(
          tier,
          costRatePriceCents,
          nextRatePriceCents
        ),
      }));

      const [updatedApp] = await tx
        .update(apps)
        .set({
          costRatePriceCents,
          profitMarginBps: nextMarginBps,
          tieredPricingEnabled,
          profitTiersJson:
            normalizedTiers.length > 0 ? JSON.stringify(normalizedTiers) : null,
          ratePriceCents: nextRatePriceCents,
        })
        .where(eq(apps.id, appId))
        .returning();

      if (input.syncPackages) {
        const appPackages = await tx
          .select()
          .from(packages)
          .where(eq(packages.appId, appId));
        const sellTiers = buildPublicSellTiers({
          tieredPricingEnabled,
          profitTiersJson: updatedApp.profitTiersJson,
          costRatePriceCents,
          ratePriceCents: nextRatePriceCents,
        });

        for (const pkg of appPackages) {
          const pkgSellCents = resolvePriceForCoinsWithTiers({
            coinsAmount: pkg.coinsAmount,
            rateCoins: safeRateCoins,
            ratePriceCents: nextRatePriceCents,
            tieredPricingEnabled,
            sellTiers,
          }).priceCents;

          await tx
            .update(packages)
            .set({ priceCents: Math.max(1, pkgSellCents) })
            .where(eq(packages.id, pkg.id));
        }
      }

      if (input.backfillUncostedOrders && costRatePriceCents > 0) {
        const uncosted = await tx
          .select()
          .from(orders)
          .where(
            and(
              eq(orders.appId, appId),
              isNull(orders.costCentsSnapshot),
              ne(orders.status, 'rejected')
            )
          );

        for (const ord of uncosted) {
          const deliveredCoins = ord.coinsAmountSnapshot + ord.bonusCoinsSnapshot;
          const computedCost = Math.max(
            0,
            Math.round((deliveredCoins * costRatePriceCents) / safeRateCoins)
          );
          await tx
            .update(orders)
            .set({
              costCentsSnapshot: computedCost,
              profitCentsSnapshot: ord.priceCentsSnapshot - computedCost,
            })
            .where(eq(orders.id, ord.id));
        }
      }

      return updatedApp;
    });
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update app profit config:', error);
    throw new Error('تعذر حفظ إعدادات الربح والشرائح.', { cause: error });
  }
}

export async function bulkUpdateAppsProfitMargins(input: {
  profitMarginBps: number;
  tieredPricingEnabled?: boolean;
  profitTiers?: ProfitTierRule[];
  applyTiersToo?: boolean;
  syncSellRate?: boolean;
  syncPackages?: boolean;
  appIds?: number[];
}) {
  try {
    await ensureSeeded();

    const profitMarginBps = Math.round(Number(input.profitMarginBps));
    if (
      !Number.isFinite(profitMarginBps) ||
      profitMarginBps < -9000 ||
      profitMarginBps > 500_000
    ) {
      throw new Error('نسبة الربح العامة غير صالحة.');
    }

    const cleanTiers = input.applyTiersToo
      ? sanitizeTierRulesInput(input.profitTiers ?? [])
      : null;

    const targetApps =
      Array.isArray(input.appIds) && input.appIds.length > 0
        ? await db.select().from(apps).where(inArray(apps.id, input.appIds))
        : await db.select().from(apps);

    let updatedCount = 0;
    for (const appRow of targetApps) {
      const tiersForApp =
        cleanTiers !== null
          ? cleanTiers
          : parseProfitTiersJson(appRow.profitTiersJson);
      const tieredFlag =
        input.applyTiersToo && input.tieredPricingEnabled !== undefined
          ? Boolean(input.tieredPricingEnabled)
          : appRow.tieredPricingEnabled;

      await updateAppProfitConfig(appRow.id, {
        costRatePriceCents: appRow.costRatePriceCents,
        profitMarginBps,
        tieredPricingEnabled: tieredFlag,
        profitTiers: tiersForApp,
        syncSellRate: Boolean(input.syncSellRate && appRow.costRatePriceCents > 0),
        syncPackages: Boolean(input.syncPackages && appRow.costRatePriceCents > 0),
        backfillUncostedOrders: false,
      });
      updatedCount += 1;
    }

    return { updatedCount };
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Bulk update profit margins failed:', error);
    throw new Error('تعذر تطبيق نسبة الربح على التطبيقات.', { cause: error });
  }
}

export async function updateOrderCostSnapshot(orderId: number, costCents: number) {
  try {
    await ensureSeeded();

    const parsedCost = Math.round(Number(costCents));
    if (!Number.isFinite(parsedCost) || parsedCost < 0 || parsedCost > 100_000_000) {
      throw new Error('قيمة التكلفة غير صالحة.');
    }

    const [existing] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, orderId))
      .limit(1);

    if (!existing) {
      throw new Error('الطلب غير موجود.');
    }

    const [updated] = await db
      .update(orders)
      .set({
        costCentsSnapshot: parsedCost,
        profitCentsSnapshot: existing.priceCentsSnapshot - parsedCost,
      })
      .where(eq(orders.id, orderId))
      .returning();

    return updated;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update order cost snapshot:', error);
    throw new Error('تعذر تحديث تكلفة الطلب.', { cause: error });
  }
}

export async function backfillUncostedOrdersFromCurrentRates() {
  try {
    await ensureSeeded();

    return await db.transaction(async (tx) => {
      const configuredApps = await tx
        .select()
        .from(apps)
        .where(sql`${apps.costRatePriceCents} > 0`);

      const appMap = new Map(configuredApps.map((a) => [a.id, a]));
      if (appMap.size === 0) {
        return { updatedCount: 0 };
      }

      const uncostedOrders = await tx
        .select()
        .from(orders)
        .where(and(isNull(orders.costCentsSnapshot), ne(orders.status, 'rejected')));

      let updatedCount = 0;
      for (const ord of uncostedOrders) {
        const appRow = appMap.get(ord.appId);
        if (!appRow) continue;
        const safeRateCoins = Math.max(1, appRow.rateCoins || 1000);
        const deliveredCoins = ord.coinsAmountSnapshot + ord.bonusCoinsSnapshot;
        const computedCost = Math.max(
          0,
          Math.round((deliveredCoins * appRow.costRatePriceCents) / safeRateCoins)
        );
        await tx
          .update(orders)
          .set({
            costCentsSnapshot: computedCost,
            profitCentsSnapshot: ord.priceCentsSnapshot - computedCost,
          })
          .where(eq(orders.id, ord.id));
        updatedCount += 1;
      }

      return { updatedCount };
    });
  } catch (error) {
    console.error('Backfill uncosted orders failed:', error);
    throw new Error('تعذر احتساب تكلفة الطلبات السابقة.', { cause: error });
  }
}

export async function recordAdminAuditLog(input: {
  actor: {
    id: number;
    email: string;
    displayName?: string | null;
    platformCode?: string | null;
    isOwner?: boolean;
  };
  actionType: string;
  targetType?: string | null;
  targetId?: string | number | null;
  summaryAr: string;
  details?: Record<string, unknown> | null;
}) {
  try {
    await db.insert(adminAuditLogs).values({
      actorUserId: input.actor.id,
      actorEmail: input.actor.email,
      actorDisplayName: input.actor.displayName ?? null,
      actorPlatformCode: input.actor.platformCode ?? null,
      actorIsOwner: Boolean(input.actor.isOwner),
      actionType: input.actionType.slice(0, 60),
      targetType: input.targetType ? input.targetType.slice(0, 60) : null,
      targetId:
        input.targetId !== undefined && input.targetId !== null
          ? String(input.targetId).slice(0, 80)
          : null,
      summaryAr: input.summaryAr.trim().slice(0, 280),
      detailsJson: input.details ? JSON.stringify(input.details).slice(0, 2000) : null,
    });
  } catch (err) {
    console.error('Failed to write admin audit log:', err);
  }
}

const VALID_VIP_KINDS = ['vip_customer', 'featured_agency'] as const;
const VALID_IMPERIAL_FRAMES = [
  'imperial_gold',
  'royal_amethyst',
  'emerald_crown',
  'crimson_ruby',
] as const;

function parseDisplayDays(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '' || raw === 0 || raw === '0') {
    return null;
  }
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n) || n < 1 || n > 3650) {
    throw new Error('مدة العرض بالأيام يجب أن تكون بين 1 و 3650 يوماً أو دائمة.');
  }
  return n;
}

export async function createVipSpotlight(input: {
  kind?: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  avatarUrl?: string | null;
  frameStyle?: string;
  linkedUserId?: number | null;
  totalSpentCents?: number;
  showAmount?: boolean;
  locationText?: string;
  displayDays?: number | null;
  isActive?: boolean;
}) {
  try {
    await ensureSeeded();

    const kind = VALID_VIP_KINDS.includes(input.kind as (typeof VALID_VIP_KINDS)[number])
      ? (input.kind as (typeof VALID_VIP_KINDS)[number])
      : 'vip_customer';

    const title = String(input.title || '').trim().slice(0, 60);
    if (title.length < 2) {
      throw new Error('يرجى إدخال اسم العميل أو اسم الوكالة (حرفين على الأقل).');
    }

    const subtitle = String(input.subtitle || '').trim().slice(0, 90);
    const badgeText =
      String(input.badgeText || '').trim().slice(0, 40) ||
      (kind === 'featured_agency' ? 'وكالة معتمدة' : 'VIP الإمبراطور');
    const locationText = String(input.locationText || '').trim().slice(0, 60);

    const frameStyle = VALID_IMPERIAL_FRAMES.includes(
      input.frameStyle as (typeof VALID_IMPERIAL_FRAMES)[number]
    )
      ? (input.frameStyle as (typeof VALID_IMPERIAL_FRAMES)[number])
      : 'imperial_gold';

    const cleanAvatar = input.avatarUrl?.trim()
      ? validateOptionalImageUrlOrDataUrl(input.avatarUrl.trim()) ?? ''
      : '';

    const parsedDays = parseDisplayDays(input.displayDays);
    const startsAt = new Date();
    const expiresAt =
      parsedDays !== null
        ? new Date(startsAt.getTime() + parsedDays * 24 * 60 * 60 * 1000)
        : null;

    const totalSpentCents = Math.max(0, Math.round(Number(input.totalSpentCents || 0)));
    const linkedUserId =
      Number.isInteger(Number(input.linkedUserId)) && Number(input.linkedUserId) > 0
        ? Number(input.linkedUserId)
        : null;

    const [{ maxSort }] = await db
      .select({ maxSort: sql<number>`coalesce(max(${vipSpotlights.sortOrder}), 0)::int` })
      .from(vipSpotlights);

    const [created] = await db
      .insert(vipSpotlights)
      .values({
        kind,
        title,
        subtitle,
        badgeText,
        avatarUrl: cleanAvatar,
        frameStyle,
        linkedUserId,
        totalSpentCents,
        showAmount: Boolean(input.showAmount),
        locationText,
        displayDays: parsedDays,
        startsAt,
        expiresAt,
        isActive: input.isActive !== undefined ? Boolean(input.isActive) : true,
        sortOrder: (maxSort ?? 0) + 1,
      })
      .returning();

    return created;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to create VIP spotlight:', error);
    throw new Error('تعذر إضافة العنصر إلى واجهة VIP والوكالات.', { cause: error });
  }
}

export async function updateVipSpotlight(
  id: number,
  patch: {
    kind?: string;
    title?: string;
    subtitle?: string;
    badgeText?: string;
    avatarUrl?: string | null;
    frameStyle?: string;
    totalSpentCents?: number;
    showAmount?: boolean;
    locationText?: string;
    displayDays?: number | null;
    extendDays?: number;
    resetTimer?: boolean;
    isActive?: boolean;
    sortOrder?: number;
  }
) {
  try {
    await ensureSeeded();

    const [existing] = await db
      .select()
      .from(vipSpotlights)
      .where(eq(vipSpotlights.id, id))
      .limit(1);

    if (!existing) {
      throw new Error('السجل غير موجود في قائمة VIP والوكالات.');
    }

    const updateSet: Record<string, unknown> = {
      updatedAt: new Date(),
    };

    if (patch.kind !== undefined) {
      if (!VALID_VIP_KINDS.includes(patch.kind as (typeof VALID_VIP_KINDS)[number])) {
        throw new Error('النوع المحدد غير صالح.');
      }
      updateSet.kind = patch.kind;
    }
    if (patch.title !== undefined) {
      const t = patch.title.trim().slice(0, 60);
      if (t.length < 2) {
        throw new Error('الاسم يجب أن لا يقل عن حرفين.');
      }
      updateSet.title = t;
    }
    if (patch.subtitle !== undefined) {
      updateSet.subtitle = patch.subtitle.trim().slice(0, 90);
    }
    if (patch.badgeText !== undefined) {
      updateSet.badgeText = patch.badgeText.trim().slice(0, 40) || 'VIP';
    }
    if (patch.locationText !== undefined) {
      updateSet.locationText = patch.locationText.trim().slice(0, 60);
    }
    if (patch.frameStyle !== undefined) {
      if (
        !VALID_IMPERIAL_FRAMES.includes(
          patch.frameStyle as (typeof VALID_IMPERIAL_FRAMES)[number]
        )
      ) {
        throw new Error('نمط الإطار غير صالح.');
      }
      updateSet.frameStyle = patch.frameStyle;
    }
    if (patch.avatarUrl !== undefined) {
      updateSet.avatarUrl = patch.avatarUrl?.trim()
        ? validateOptionalImageUrlOrDataUrl(patch.avatarUrl.trim()) ?? ''
        : '';
    }
    if (patch.totalSpentCents !== undefined) {
      updateSet.totalSpentCents = Math.max(0, Math.round(Number(patch.totalSpentCents || 0)));
    }
    if (patch.showAmount !== undefined) {
      updateSet.showAmount = Boolean(patch.showAmount);
    }
    if (patch.isActive !== undefined) {
      updateSet.isActive = Boolean(patch.isActive);
    }
    if (patch.sortOrder !== undefined && Number.isInteger(Number(patch.sortOrder))) {
      updateSet.sortOrder = Math.max(1, Number(patch.sortOrder));
    }

    if (patch.extendDays !== undefined) {
      const ext = Math.round(Number(patch.extendDays));
      if (!Number.isFinite(ext) || ext < 1 || ext > 365) {
        throw new Error('مدة التمديد غير صالحة.');
      }
      const baseTime =
        existing.expiresAt && new Date(existing.expiresAt).getTime() > Date.now()
          ? new Date(existing.expiresAt).getTime()
          : Date.now();
      const newExpires = new Date(baseTime + ext * 24 * 60 * 60 * 1000);
      updateSet.expiresAt = newExpires;
      updateSet.displayDays = (existing.displayDays ?? 0) + ext;
      updateSet.isActive = true;
    } else if (patch.displayDays !== undefined || patch.resetTimer) {
      const days =
        patch.displayDays !== undefined
          ? parseDisplayDays(patch.displayDays)
          : existing.displayDays;
      const now = new Date();
      updateSet.displayDays = days;
      updateSet.startsAt = now;
      updateSet.expiresAt =
        days !== null ? new Date(now.getTime() + days * 24 * 60 * 60 * 1000) : null;
    }

    const [updated] = await db
      .update(vipSpotlights)
      .set(updateSet)
      .where(eq(vipSpotlights.id, id))
      .returning();

    return updated;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to update VIP spotlight:', error);
    throw new Error('تعذر تحديث بيانات العنصر.', { cause: error });
  }
}

export async function deleteVipSpotlight(id: number) {
  try {
    await ensureSeeded();
    const [deleted] = await db
      .delete(vipSpotlights)
      .where(eq(vipSpotlights.id, id))
      .returning();
    if (!deleted) {
      throw new Error('العنصر غير موجود.');
    }
    return deleted;
  } catch (error) {
    if (error instanceof Error && error.message && !error.message.includes('Failed')) {
      throw error;
    }
    console.error('Failed to delete VIP spotlight:', error);
    throw new Error('تعذر حذف العنصر.', { cause: error });
  }
}


