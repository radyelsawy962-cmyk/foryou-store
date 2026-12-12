import type { ProfitTierRule, PublicPriceTier } from '../types/store';

export function computeSellRateFromCostAndMargin(
  costRatePriceCents: number,
  marginBps: number
): number {
  const safeCost = Math.max(0, Math.round(costRatePriceCents));
  if (safeCost <= 0) return 0;
  const clampedBps = Math.max(-9000, Math.min(500_000, Math.round(marginBps)));
  return Math.max(1, Math.round((safeCost * (10000 + clampedBps)) / 10000));
}

export function computeMarginBpsFromCostAndSell(
  costRatePriceCents: number,
  sellRatePriceCents: number
): number {
  if (costRatePriceCents <= 0 || sellRatePriceCents <= 0) return 0;
  return Math.round(((sellRatePriceCents - costRatePriceCents) * 10000) / costRatePriceCents);
}

export function parseProfitTiersJson(raw?: string | null): ProfitTierRule[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned: ProfitTierRule[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const minCoins = Math.round(Number((item as Record<string, unknown>).minCoins));
      const marginBps = Math.round(Number((item as Record<string, unknown>).marginBps));
      const rawSell = (item as Record<string, unknown>).sellRatePriceCents;
      const sellRatePriceCents =
        rawSell !== undefined && rawSell !== null && Number.isFinite(Number(rawSell))
          ? Math.max(1, Math.round(Number(rawSell)))
          : null;
      const rawLabel = (item as Record<string, unknown>).label;
      const label = typeof rawLabel === 'string' ? rawLabel.trim().slice(0, 40) : '';
      if (!Number.isFinite(minCoins) || minCoins < 1 || minCoins > 100_000_000) continue;
      if (!Number.isFinite(marginBps) || marginBps < -9000 || marginBps > 500_000) continue;
      cleaned.push({
        minCoins,
        marginBps,
        ...(sellRatePriceCents ? { sellRatePriceCents } : {}),
        ...(label ? { label } : {}),
      });
    }
    cleaned.sort((a, b) => a.minCoins - b.minCoins);
    // Deduplicate identical minCoins keeping last
    const deduped = new Map<number, ProfitTierRule>();
    for (const tier of cleaned) {
      deduped.set(tier.minCoins, tier);
    }
    return Array.from(deduped.values()).slice(0, 12);
  } catch {
    return [];
  }
}

export function resolveTierSellRateCents(
  tier: ProfitTierRule,
  costRatePriceCents: number,
  baseRatePriceCents: number
): number {
  if (costRatePriceCents > 0) {
    return computeSellRateFromCostAndMargin(costRatePriceCents, tier.marginBps);
  }
  if (tier.sellRatePriceCents && tier.sellRatePriceCents > 0) {
    return tier.sellRatePriceCents;
  }
  return Math.max(1, Math.round((Math.max(1, baseRatePriceCents) * (10000 + tier.marginBps)) / 10000));
}

export function buildPublicSellTiers(input: {
  tieredPricingEnabled?: boolean | null;
  profitTiersJson?: string | null;
  costRatePriceCents?: number | null;
  ratePriceCents: number;
}): PublicPriceTier[] {
  if (!input.tieredPricingEnabled) return [];
  const rules = parseProfitTiersJson(input.profitTiersJson);
  const cost = Math.max(0, Math.round(input.costRatePriceCents ?? 0));
  const baseRate = Math.max(1, Math.round(input.ratePriceCents || 100));
  return rules.map((tier) => ({
    minCoins: tier.minCoins,
    sellRatePriceCents: resolveTierSellRateCents(tier, cost, baseRate),
    ...(tier.label ? { label: tier.label } : {}),
  }));
}

export function resolvePriceForCoinsWithTiers(input: {
  coinsAmount: number;
  rateCoins: number;
  ratePriceCents: number;
  tieredPricingEnabled?: boolean | null;
  sellTiers?: PublicPriceTier[] | null;
}): {
  priceCents: number;
  basePriceCents: number;
  appliedSellRateCents: number;
  matchedTier: PublicPriceTier | null;
} {
  const safeCoins = Math.max(0, Math.round(input.coinsAmount || 0));
  const safeRateCoins = Math.max(1, Math.round(input.rateCoins || 1000));
  const baseRateCents = Math.max(1, Math.round(input.ratePriceCents || 100));

  if (safeCoins <= 0) {
    return {
      priceCents: 0,
      basePriceCents: 0,
      appliedSellRateCents: baseRateCents,
      matchedTier: null,
    };
  }

  const basePriceCents = Math.max(1, Math.round((safeCoins * baseRateCents) / safeRateCoins));
  const tiers = input.tieredPricingEnabled && Array.isArray(input.sellTiers) ? input.sellTiers : [];

  let matchedTier: PublicPriceTier | null = null;
  for (const tier of tiers) {
    if (safeCoins >= tier.minCoins) {
      if (!matchedTier || tier.minCoins >= matchedTier.minCoins) {
        matchedTier = tier;
      }
    }
  }

  const appliedSellRateCents = matchedTier ? matchedTier.sellRatePriceCents : baseRateCents;
  const priceCents = Math.max(1, Math.round((safeCoins * appliedSellRateCents) / safeRateCoins));

  return {
    priceCents,
    basePriceCents,
    appliedSellRateCents,
    matchedTier,
  };
}

export function formatMarginPercent(marginBps: number): string {
  const pct = marginBps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2).replace(/\.?0+$/, '')}%`;
}
