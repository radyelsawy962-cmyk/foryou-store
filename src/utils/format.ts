import {
  DepositMethod,
  DepositStatus,
  OrderStatus,
  PaymentMethod,
} from '../types/store';

export function formatPriceUsd(cents: number): string {
  const prefix = cents < 0 ? '-' : '';
  return `${prefix}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

export function formatNumber(val: number): string {
  return new Intl.NumberFormat('en-US').format(val);
}

export function calculateCustomCoinsPriceCents(
  coinsAmount: number,
  rateCoins: number,
  ratePriceCents: number
): number {
  if (
    !Number.isFinite(coinsAmount) ||
    coinsAmount <= 0 ||
    !Number.isFinite(rateCoins) ||
    rateCoins <= 0 ||
    !Number.isFinite(ratePriceCents) ||
    ratePriceCents <= 0
  ) {
    return 0;
  }
  return Math.max(1, Math.round((coinsAmount * ratePriceCents) / rateCoins));
}

export function formatDateTimeAr(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('ar-SA', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; textClass: string; surfaceClass: string }
> = {
  pending: {
    label: 'قيد المراجعة',
    textClass: 'text-amber-300',
    surfaceClass: 'bg-amber-500/10 border-amber-500/25',
  },
  processing: {
    label: 'جاري الشحن',
    textClass: 'text-violet-300',
    surfaceClass: 'bg-violet-500/10 border-violet-500/25',
  },
  completed: {
    label: 'مكتمل',
    textClass: 'text-emerald-300',
    surfaceClass: 'bg-emerald-500/10 border-emerald-500/25',
  },
  rejected: {
    label: 'مرفوض',
    textClass: 'text-rose-300',
    surfaceClass: 'bg-rose-500/10 border-rose-500/25',
  },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  wallet: 'رصيد المحفظة بالمنصة',
  card: 'دفع إلكتروني',
  bank_transfer: 'تحويل مباشر',
};

export const DEPOSIT_METHOD_LABELS: Record<string, string> = {
  vodafone_cash: 'فودافون كاش',
  instapay: 'إنستا باي (InstaPay)',
  orange_cash: 'أورنج كاش',
  etisalat_cash: 'اتصالات كاش',
  bank_transfer: 'تحويل مباشر',
};

export const DEPOSIT_STATUS_META: Record<
  DepositStatus,
  { label: string; textClass: string; surfaceClass: string }
> = {
  pending: {
    label: 'قيد المراجعة',
    textClass: 'text-amber-300',
    surfaceClass: 'bg-amber-500/10 border-amber-500/25',
  },
  approved: {
    label: 'تم القبول وإضافة الرصيد',
    textClass: 'text-emerald-300',
    surfaceClass: 'bg-emerald-500/10 border-emerald-500/25',
  },
  rejected: {
    label: 'مرفوض',
    textClass: 'text-rose-300',
    surfaceClass: 'bg-rose-500/10 border-rose-500/25',
  },
};
