import React, { useMemo, useState } from 'react';
import { ArrowRight, Search, Zap } from 'lucide-react';
import { StoreApp } from '../types/store';
import { AppArtwork } from './AppArtwork';
import { formatNumber, formatPriceUsd } from '../utils/format';

interface AppsViewProps {
  apps: StoreApp[];
  loading: boolean;
  error: string | null;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  onRetry: () => void;
  onSelectApp: (slug: string) => void;
  onBackHome: () => void;
}

export function AppsView({
  apps,
  loading,
  error,
  searchInputRef,
  onRetry,
  onSelectApp,
  onBackHome,
}: AppsViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'voice' | 'live'>('all');

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return apps.filter((app) => {
      const matchesCategory =
        categoryFilter === 'all' || app.category === categoryFilter;
      const matchesSearch =
        !q ||
        app.name.toLowerCase().includes(q) ||
        app.nameAr.toLowerCase().includes(q) ||
        app.currencyUnit.toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [apps, categoryFilter, searchQuery]);

  return (
    <main className="w-full min-w-0 max-w-6xl mx-auto px-3.5 sm:px-6 pt-5 sm:pt-8 pb-24 md:pb-14 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى الرئيسية</span>
          </button>
          <h1 className="font-display text-xl sm:text-3xl font-bold text-white flex items-center gap-2">
            <Zap className="w-5 h-5 sm:w-6 sm:h-6 text-[#FACC15]" />
            <span>شحن تطبيقات الدردشة والبث المباشر</span>
          </h1>
        </div>

        <span className="font-mono-tabular text-xs sm:text-sm text-slate-400">
          {filteredApps.length} تطبيق متاح
        </span>
      </div>

      {/* Prominent Search Bar & Category Filter */}
      <div className="shimmer-surface rounded-2xl bg-[#12121F]/90 border border-purple-400/20 p-3.5 sm:p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-5 h-5 text-[#FACC15]/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث في شحن تطبيقات (Poppo، Bigo، SoulChill، SUGO، Sahra...)"
            aria-label="بحث في شحن تطبيقات"
            className="w-full h-11 sm:h-12 pr-4 pl-11 rounded-xl bg-[#07070D]/90 border border-purple-400/30 text-white placeholder:text-slate-400 text-sm focus:outline-none focus:border-[#FACC15]/75 transition-colors"
          />
        </div>

        <div className="inline-flex items-center gap-1.5 p-1 rounded-xl bg-[#07070D]/80 border border-white/10 self-start">
          <button
            type="button"
            onClick={() => setCategoryFilter('all')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              categoryFilter === 'all'
                ? 'shimmer-btn bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            الكل
          </button>
          <button
            type="button"
            onClick={() => setCategoryFilter('voice')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              categoryFilter === 'voice'
                ? 'shimmer-btn bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            دردشة صوتية
          </button>
          <button
            type="button"
            onClick={() => setCategoryFilter('live')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              categoryFilter === 'live'
                ? 'shimmer-btn bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            بث مباشر
          </button>
        </div>
      </div>

      {/* 2-Column Mobile / Multi-Column Desktop Square Showcase Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 sm:gap-5">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="aspect-[4/5] rounded-2xl bg-[#12121F] border border-purple-400/15 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="shimmer-surface rounded-2xl bg-[#12121F] border border-rose-500/30 p-8 text-center space-y-4">
          <p className="text-rose-300 text-sm">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="shimmer-btn px-5 py-2.5 rounded-xl bg-gradient-to-l from-[#7C3AED] to-[#9333EA] text-white text-sm font-medium transition-all cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      ) : filteredApps.length === 0 ? (
        <div className="shimmer-surface rounded-2xl bg-[#12121F] border border-purple-400/20 p-10 text-center space-y-3">
          <p className="text-white font-semibold">لا توجد تطبيقات مطابقة لبحثك</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setCategoryFilter('all');
            }}
            className="px-4 py-2 rounded-lg bg-white/8 hover:bg-white/12 text-sm text-white transition-colors cursor-pointer"
          >
            عرض كل التطبيقات
          </button>
        </div>
      ) : (
        <div className="white-sheen-grid grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 sm:gap-5">
          {filteredApps.map((app) => {
            const outOfStock = app.trackStock && app.coinStock <= 0;

            return (
              <button
                key={app.id}
                type="button"
                onClick={() => onSelectApp(app.slug)}
                className="group flex flex-col items-center gap-2 text-center transition-transform duration-200 hover:-translate-y-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FACC15] rounded-2xl"
              >
                <div className="white-sheen-card relative w-full aspect-square rounded-2xl overflow-hidden border border-purple-400/20 group-hover:border-[#FACC15]/70 transition-colors shadow-[0_10px_24px_-12px_rgba(0,0,0,0.8)]">
                  <AppArtwork
                    imageUrl={app.imageUrl}
                    name={app.name}
                    variant="tile"
                    className="w-full h-full"
                  />
                  {outOfStock && (
                    <div className="absolute inset-x-0 bottom-0 bg-black/80 py-1 px-2 text-[11px] font-bold text-rose-300 text-center">
                      نفد المخزون مؤقتاً
                    </div>
                  )}
                </div>

                <div className="w-full px-1 space-y-0.5">
                  <h2 className="font-display font-bold text-sm sm:text-base text-white group-hover:text-[#FACC15] transition-colors truncate">
                    {app.name}
                  </h2>
                  <p className="text-[11px] sm:text-xs text-slate-400 flex items-center justify-center gap-1.5 truncate">
                    {app.nameAr !== app.name && (
                      <>
                        <span className="truncate">{app.nameAr}</span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span dir="ltr" className="font-mono-tabular text-[#FACC15]/90 shrink-0">
                      {formatNumber(app.rateCoins)} = {formatPriceUsd(app.ratePriceCents)}
                    </span>
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </main>
  );
}
