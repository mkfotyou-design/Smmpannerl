import React, { useMemo, useState } from 'react';
import { Check, Search, Star, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { IosGlassIcon, IosPlatformLogo } from './IosIcons.tsx';
import type { Category, ServiceItem } from '../types/smm.ts';

export const IosCategoryPickerModal: React.FC<{
  open: boolean;
  onClose: () => void;
  categories: Category[];
  selectedValue: number | 'all' | 'favorites' | 'recent' | string;
  onSelect: (value: string) => void;
  totalCategoriesCount: number;
  favoritesCount?: number;
  recentCount?: number;
  includeSpecialTabs?: boolean;
}> = ({
  open,
  onClose,
  categories,
  selectedValue,
  onSelect,
  totalCategoriesCount,
  favoritesCount = 0,
  recentCount = 0,
  includeSpecialTabs = true,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter(
      (c) => c.name.toLowerCase().includes(q) || c.platform.toLowerCase().includes(q),
    );
  }, [categories, query]);

  const activeStr = String(selectedValue);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-5"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: 'spring', damping: 28, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl max-h-[85vh] flex flex-col rounded-t-[26px] sm:rounded-[24px] overflow-hidden bg-[#F5F7FD]/95 dark:bg-[#151329]/95 backdrop-blur-2xl border border-white/80 dark:border-white/15 shadow-2xl"
          >
            {/* iPhone sheet grab handle on mobile */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20" />
            </div>

            <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <IosGlassIcon name="layers" size="md" tone="violet" />
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white font-display">
                    Select Category
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Choose a network or collection ({totalCategoriesCount} categories)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close category box"
                className="w-9 h-9 rounded-[14px] bg-slate-200/70 dark:bg-white/10 hover:bg-slate-300/70 dark:hover:bg-white/20 text-slate-700 dark:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-4 pb-3 border-b border-slate-200/60 dark:border-white/10">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search category or platform..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-[16px] bg-white/90 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Quick Collection Boxes */}
              {!query.trim() && (
                <div className={`grid gap-2.5 ${includeSpecialTabs ? 'grid-cols-3' : 'grid-cols-1'}`}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect('all');
                      onClose();
                    }}
                    className={`rounded-[18px] p-3.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 min-h-[82px] ${
                      activeStr === 'all'
                        ? 'smm-violet-gradient text-white shadow-lg shadow-violet-600/25 ring-2 ring-violet-400/50'
                        : 'ios-glass-card hover:border-violet-400 text-slate-900 dark:text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <IosGlassIcon name="globe" size="sm" surface={activeStr === 'all' ? 'dark' : undefined} tone="violet" />
                      {activeStr === 'all' && <Check className="w-4 h-4 text-white" />}
                    </div>
                    <div>
                      <div className="text-xs font-extrabold truncate">All Categories</div>
                      <div className={`text-[11px] font-semibold ${activeStr === 'all' ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}`}>
                        {totalCategoriesCount} active
                      </div>
                    </div>
                  </button>

                  {includeSpecialTabs && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onSelect('favorites');
                          onClose();
                        }}
                        className={`rounded-[18px] p-3.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 min-h-[82px] ${
                          activeStr === 'favorites'
                            ? 'smm-violet-gradient text-white shadow-lg shadow-violet-600/25 ring-2 ring-violet-400/50'
                            : 'ios-glass-card hover:border-amber-400 text-slate-900 dark:text-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <IosGlassIcon name="star" size="sm" surface={activeStr === 'favorites' ? 'dark' : undefined} tone="amber" />
                          {activeStr === 'favorites' && <Check className="w-4 h-4 text-white" />}
                        </div>
                        <div>
                          <div className="text-xs font-extrabold truncate">Favorites</div>
                          <div className={`text-[11px] font-semibold ${activeStr === 'favorites' ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}`}>
                            {favoritesCount} saved
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          onSelect('recent');
                          onClose();
                        }}
                        className={`rounded-[18px] p-3.5 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 min-h-[82px] ${
                          activeStr === 'recent'
                            ? 'smm-violet-gradient text-white shadow-lg shadow-violet-600/25 ring-2 ring-violet-400/50'
                            : 'ios-glass-card hover:border-sky-400 text-slate-900 dark:text-white'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <IosGlassIcon name="clock" size="sm" surface={activeStr === 'recent' ? 'dark' : undefined} tone="sky" />
                          {activeStr === 'recent' && <Check className="w-4 h-4 text-white" />}
                        </div>
                        <div>
                          <div className="text-xs font-extrabold truncate">Recent</div>
                          <div className={`text-[11px] font-semibold ${activeStr === 'recent' ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}`}>
                            {recentCount} used
                          </div>
                        </div>
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Squircle Category Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filtered.map((c) => {
                  const active = activeStr === String(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onSelect(String(c.id));
                        onClose();
                      }}
                      className={`rounded-[18px] p-3.5 text-left transition-all cursor-pointer flex items-center gap-3.5 min-h-[68px] ${
                        active
                          ? 'bg-violet-600/12 dark:bg-violet-500/20 border-2 border-violet-500 shadow-md shadow-violet-600/10'
                          : 'ios-glass-card hover:border-violet-400/80'
                      }`}
                    >
                      <IosPlatformLogo platform={c.platform || c.name} size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2">
                          {c.name}
                        </div>
                        <div className="text-[11px] font-bold text-violet-600 dark:text-violet-300 mt-0.5">
                          {c.platform}
                        </div>
                      </div>
                      <div
                        className={`w-6 h-6 rounded-[10px] flex items-center justify-center shrink-0 transition-colors ${
                          active
                            ? 'smm-violet-gradient text-white shadow-sm'
                            : 'bg-slate-200/70 dark:bg-white/10 text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    </button>
                  );
                })}
                {filtered.length === 0 && (
                  <div className="sm:col-span-2 py-10 text-center text-xs font-semibold text-slate-400">
                    No categories match "{query}".
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export const IosServicePickerModal: React.FC<{
  open: boolean;
  onClose: () => void;
  services: ServiceItem[];
  categoryMap: Map<number, Category>;
  selectedServiceId?: number;
  favoriteIds: number[];
  onSelectService: (serviceId: number) => void;
  onToggleFavorite: (serviceId: number) => void;
  formatMoney: (usd: number | string, decimals?: number) => string;
}> = ({
  open,
  onClose,
  services,
  categoryMap,
  selectedServiceId,
  favoriteIds,
  onSelectService,
  onToggleFavorite,
  formatMoney,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return services;
    return services.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        String(s.id).includes(q) ||
        (categoryMap.get(s.categoryId)?.platform ?? '').toLowerCase().includes(q),
    );
  }, [services, query, categoryMap]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-5"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: 'spring', damping: 28, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-3xl max-h-[86vh] flex flex-col rounded-t-[26px] sm:rounded-[24px] overflow-hidden bg-[#F5F7FD]/95 dark:bg-[#151329]/95 backdrop-blur-2xl border border-white/80 dark:border-white/15 shadow-2xl"
          >
            <div className="sm:hidden flex justify-center pt-2.5 pb-1">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20" />
            </div>

            <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <IosGlassIcon name="sparkles" size="md" tone="violet" />
                <div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white font-display">
                    Services Box
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Tap any service box below to load it into your order ({services.length} available)
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close services picker box"
                className="w-9 h-9 rounded-[14px] bg-slate-200/70 dark:bg-white/10 hover:bg-slate-300/70 dark:hover:bg-white/20 text-slate-700 dark:text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-4 pb-3 border-b border-slate-200/60 dark:border-white/10">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search service by ID, name, or platform..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-[16px] bg-white/90 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-violet-500"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {filtered.map((s) => {
                  const cat = categoryMap.get(s.categoryId);
                  const active = selectedServiceId === s.id;
                  const isFav = favoriteIds.includes(s.id);
                  return (
                    <div
                      key={s.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        onSelectService(s.id);
                        onClose();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectService(s.id);
                          onClose();
                        }
                      }}
                      className={`rounded-[20px] p-4 text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                        active
                          ? 'bg-violet-600/12 dark:bg-violet-500/20 border-2 border-violet-500 shadow-lg shadow-violet-600/10'
                          : 'ios-glass-card hover:border-violet-400/80 hover:-translate-y-0.5'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <IosPlatformLogo platform={cat?.platform || s.name} size="md" />
                          <div className="min-w-0">
                            <div className="text-[11px] font-extrabold text-violet-600 dark:text-violet-300 truncate">
                              {cat?.platform || 'Social'} · #{s.id}
                            </div>
                            <div className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug line-clamp-2 mt-0.5">
                              {s.name}
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(s.id);
                          }}
                          aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
                          className="p-1.5 rounded-[10px] hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer shrink-0"
                        >
                          <Star className={`w-4 h-4 ${isFav ? 'fill-amber-400 text-amber-500' : 'text-slate-300 dark:text-slate-600'}`} />
                        </button>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10 text-[11px]">
                        <div className="text-slate-500 dark:text-slate-400 font-medium truncate">
                          Min {s.minQuantity.toLocaleString()}–{s.maxQuantity.toLocaleString()} · {s.avgTime}
                          {s.refillEnabled ? ` · Refill ${s.refillDays}d` : ''}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-black text-sm text-violet-700 dark:text-violet-300 tabular-nums">
                            {formatMoney(s.ratePer1000, 2)}
                          </span>
                          {active && (
                            <span className="w-5 h-5 rounded-[8px] smm-violet-gradient text-white flex items-center justify-center">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {filtered.length === 0 && (
                  <div className="sm:col-span-2 py-12 text-center text-xs font-semibold text-slate-400">
                    No services match your current filter.
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
