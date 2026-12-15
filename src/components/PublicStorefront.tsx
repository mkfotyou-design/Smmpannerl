import React, { useMemo, useState } from 'react';
import { Search, ArrowRight, ChevronDown, Menu, X, CheckCircle2, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useApp } from '../context/AppContext.tsx';
import { CurrencySelector } from './CurrencySelector.tsx';
import {
  BrandGlassIcon,
  IosBrandMark,
  IosGatewayLogo,
  IosGlassIcon,
  IosPlatformLogo,
  type GlassTone,
  type IosIconName,
} from './IosIcons.tsx';

export type PublicPage = 'home' | 'services' | 'how-it-works' | 'api-docs' | 'faq' | 'blog' | 'contact' | 'terms' | 'privacy';

interface PublicStorefrontProps {
  page: PublicPage;
  onNavigate: (page: PublicPage) => void;
  onOpenAuth: (mode?: 'login' | 'register' | 'claim-admin') => void;
  onOpenConsole: (serviceId?: number) => void;
}

export function SmmGenBrandMark({ size = 'md', surface }: { size?: 'sm' | 'md' | 'lg' | 'xl'; surface?: 'auto' | 'dark' }) {
  return <IosBrandMark size={size} surface={surface} />;
}

export function PlatformLogo({ platform, size = 'md' }: { platform: string; size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' }) {
  return <IosPlatformLogo platform={platform} size={size} />;
}

const HERO_PHRASES_TOP = ['Elevate', 'Every', 'Social', 'Channel'];
const HERO_PHRASES_ACCENT = ['Faster,', 'Smarter,', 'Reliable'];

export const PublicStorefront: React.FC<PublicStorefrontProps> = ({
  page,
  onNavigate,
  onOpenAuth,
  onOpenConsole,
}) => {
  const { bootstrap, user, formatMoney, darkMode, toggleDarkMode, notify } = useApp();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('All');
  const [refillOnly, setRefillOnly] = useState(false);
  const [expandedServiceId, setExpandedServiceId] = useState<number | null>(null);
  const [servicesBoxOpen, setServicesBoxOpen] = useState(false);
  const [servicesBoxLimit, setServicesBoxLimit] = useState(36);
  const [openFaqId, setOpenFaqId] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');

  const siteName = bootstrap?.settings?.site_name || 'family Smm';
  const categories = bootstrap?.categories ?? [];
  const services = bootstrap?.services ?? [];
  const stats = bootstrap?.stats ?? { totalUsers: 0, totalOrders: 0, activeServices: services.length };
  const gateways = bootstrap?.paymentGateways ?? [];

  const platforms = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const c of categories) set.add(c.platform);
    return Array.from(set);
  }, [categories]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      const cat = categoryMap.get(s.categoryId);
      if (selectedPlatform !== 'All' && cat?.platform !== selectedPlatform) return false;
      if (refillOnly && !s.refillEnabled) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          s.name.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          String(s.id).includes(q) ||
          (cat?.name.toLowerCase().includes(q) ?? false) ||
          (cat?.platform.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [services, categoryMap, selectedPlatform, refillOnly, searchQuery]);

  const termsPage = bootstrap?.customPages.find((p) => p.slug === 'terms');
  const privacyPage = bootstrap?.customPages.find((p) => p.slug === 'privacy');

  const navItems: Array<{ id: PublicPage; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'services', label: 'Services' },
    { id: 'how-it-works', label: 'How It Works' },
    { id: 'faq', label: 'FAQ' },
    { id: 'contact', label: 'Contact' },
  ];

  const openServicesBox = (platform = 'All') => {
    setSelectedPlatform(platform);
    setServicesBoxLimit(36);
    setServicesBoxOpen(true);
    setMobileMenuOpen(false);
  };

  const handleGo = (target: PublicPage) => {
    if (target === 'services') {
      openServicesBox('All');
      return;
    }
    setServicesBoxOpen(false);
    onNavigate(target);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOrderService = (serviceId: number) => {
    setServicesBoxOpen(false);
    if (user) {
      onOpenConsole(serviceId);
    } else {
      onOpenAuth('register');
    }
  };

  const popularPlatforms: Array<{ name: string; accent: string }> = [
    { name: 'YouTube', accent: 'hover:border-rose-400/70 hover:shadow-rose-500/10' },
    { name: 'Instagram', accent: 'hover:border-pink-400/70 hover:shadow-pink-500/10' },
    { name: 'TikTok', accent: 'hover:border-emerald-400/70 hover:shadow-emerald-500/10' },
    { name: 'Facebook', accent: 'hover:border-blue-400/70 hover:shadow-blue-500/10' },
    { name: 'Telegram', accent: 'hover:border-sky-400/70 hover:shadow-sky-500/10' },
    { name: 'X / Twitter', accent: 'hover:border-emerald-500/70 hover:shadow-emerald-500/10' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#0A0F14] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Crisp iPhone-inspired Top Navigation */}
      <header className="sticky top-0 z-40 ios-glass-header border-b border-slate-200/80 dark:border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => handleGo('home')}
            className="flex items-center gap-2.5 text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white font-display whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SmmGenBrandMark size="md" />
            <span>{siteName}</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300">
            {navItems.map((item) => {
              const active = item.id === 'services' ? servicesBoxOpen || page === 'services' : page === item.id && !servicesBoxOpen;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleGo(item.id)}
                  className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'text-emerald-600 dark:text-emerald-400 font-bold'
                      : 'hover:text-emerald-600 dark:hover:text-emerald-400'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <CurrencySelector />

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle Light/Dark Theme"
              className="p-2 rounded-[12px] hover:bg-slate-200/70 dark:hover:bg-white/10 hover:scale-105 transition-all cursor-pointer"
            >
              <IosGlassIcon
                name={darkMode ? 'sun' : 'moon'}
                alt={darkMode ? 'Light mode' : 'Dark mode'}
                size="sm"
                tone={darkMode ? 'amber' : 'emerald'}
              />
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => onOpenConsole()}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-[12px] transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
              >
                Dashboard ({formatMoney(user.balance)})
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/15 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-white/10 rounded-[12px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-[12px] transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                >
                  Register
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle menu"
              className="md:hidden p-2 rounded-[12px] border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] px-4 py-3 space-y-1.5">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleGo(item.id)}
                className={`block w-full text-left px-3.5 py-2.5 rounded-[12px] text-sm font-semibold cursor-pointer ${
                  page === item.id
                    ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {page === 'home' && (
          <>
            {/* Green Abstract Wave Hero matching the reference composition */}
            <section className="smm-wave-bg border-b border-slate-200/80 dark:border-white/10 relative overflow-hidden">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-14 lg:pb-16 relative z-10">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
                  {/* Left Hero Copy & CTAs */}
                  <div className="lg:col-span-6 space-y-6">
                    <h1
                      className="font-display font-bold text-slate-900 dark:text-white tracking-tight leading-[1.06] text-balance"
                      style={{ fontSize: 'clamp(2.25rem, 4.4vw, 3.7rem)' }}
                    >
                      <span className="inline-flex flex-wrap gap-x-2.5">
                        {HERO_PHRASES_TOP.map((word, idx) => (
                          <motion.span
                            key={word}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.34, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                            className="inline-block"
                          >
                            {word}
                          </motion.span>
                        ))}
                      </span>
                      <span className="inline-flex flex-wrap gap-x-2.5 mt-1 text-emerald-600 dark:text-emerald-400">
                        {HERO_PHRASES_ACCENT.map((word, idx) => (
                          <motion.span
                            key={word}
                            initial={{ opacity: 0, y: 14 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.36,
                              delay: (HERO_PHRASES_TOP.length + idx) * 0.05,
                              ease: [0.16, 1, 0.3, 1],
                            }}
                            className="inline-block"
                          >
                            {word}
                          </motion.span>
                        ))}
                      </span>
                    </h1>

                    <motion.p
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.36, delay: 0.28, ease: [0.16, 1, 0.3, 1] }}
                      className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl font-normal"
                    >
                      {bootstrap?.settings?.site_description ||
                        'High-velocity SMM automation, wholesale reseller pricing, real-time API fulfillment, and verified wallet top-ups across every major network.'}
                    </motion.p>

                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.32, delay: 0.36 }}
                      className="flex flex-wrap items-center gap-3.5 pt-1"
                    >
                      <button
                        type="button"
                        onClick={() => (user ? onOpenConsole() : onOpenAuth('register'))}
                        className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] rounded-[14px] shadow-lg shadow-emerald-600/25 transition-all cursor-pointer"
                      >
                        {user ? 'Open My Console' : 'Start Growing Free'}
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openServicesBox('All')}
                        className="inline-flex items-center gap-2.5 px-5 py-3.5 text-sm font-semibold text-slate-800 dark:text-white ios-glass-card rounded-[14px] hover:border-emerald-500 transition-all cursor-pointer"
                      >
                        <IosGlassIcon name="sparkles" size="xs" tone="emerald" />
                        Explore Services Box
                      </button>
                      {bootstrap && !bootstrap.hasSuperAdmin && !user && (
                        <button
                          type="button"
                          onClick={() => onOpenAuth('claim-admin')}
                          className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 underline underline-offset-4 hover:opacity-80 cursor-pointer"
                        >
                          Owner Admin Setup
                        </button>
                      )}
                    </motion.div>

                    {/* 3 Clean Trust Highlights */}
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.32, delay: 0.44 }}
                      className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      <span className="inline-flex items-center gap-2">
                        <IosGlassIcon name="zap_sparkle" size="xs" tone="amber" /> Instant API Dispatch
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <IosGlassIcon name="star_refresh" size="xs" tone="emerald" /> 1-Tap Refill Guarantee
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <IosGlassIcon name="shield_check" size="xs" tone="emerald" /> Verified TrxID Billing
                      </span>
                    </motion.div>
                  </div>

                  {/* Right Hero Composition: Reclining Suited Man + Floating Social Icons + Live Network Card */}
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: 0.08 }}
                    className="lg:col-span-6 relative pt-20 sm:pt-28 lg:pt-24"
                  >
                    {/* Floating Social Icons in soft rounded iOS squircle badges */}
                    <div className="pointer-events-none select-none">
                      <div className="hidden sm:flex items-center justify-center p-2.5 rounded-[22px] bg-white/90 dark:bg-[#131C26]/90 border border-slate-200/80 dark:border-white/15 shadow-lg absolute top-8 left-4 z-20 animate-smm-float">
                        <BrandGlassIcon name="instagram" size="lg" />
                      </div>
                      <div className="hidden sm:flex items-center justify-center p-2.5 rounded-[22px] bg-white/90 dark:bg-[#131C26]/90 border border-slate-200/80 dark:border-white/15 shadow-lg absolute top-14 right-8 z-20 animate-smm-float" style={{ animationDelay: '0.8s' }}>
                        <BrandGlassIcon name="telegram" size="lg" />
                      </div>
                      <div className="hidden sm:flex items-center justify-center p-2 rounded-[18px] bg-white/90 dark:bg-[#131C26]/90 border border-slate-200/80 dark:border-white/15 shadow-md absolute top-0 left-1/3 z-10 opacity-95 animate-smm-float" style={{ animationDelay: '1.4s' }}>
                        <BrandGlassIcon name="youtube" size="md" />
                      </div>
                      <div className="hidden sm:flex items-center justify-center p-2 rounded-[18px] bg-white/90 dark:bg-[#131C26]/90 border border-slate-200/80 dark:border-white/15 shadow-md absolute top-2 right-1/4 z-10 opacity-95 animate-smm-float" style={{ animationDelay: '2s' }}>
                        <BrandGlassIcon name="tiktok" size="md" />
                      </div>
                    </div>

                    {/* Reclining Suited Character resting cleanly atop the card */}
                    <div className="relative z-20 -mb-6 sm:-mb-8 px-4 flex justify-center pointer-events-none select-none">
                      <img
                        src="/assets/aistudio/file_00000000c18c82108734f959f2881e8b_7fab501a.png"
                        alt="family Smm Growth Specialist"
                        className="w-[290px] sm:w-[370px] max-w-full h-auto object-contain drop-shadow-[0_14px_26px_rgba(15,23,42,0.18)]"
                      />
                    </div>

                    {/* Crisp Squircle Live Network Coverage Card */}
                    <div className="ios-glass-card rounded-[22px] p-5 sm:p-7 relative z-10">
                      <div className="flex items-center justify-between gap-3 mb-6">
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                            LIVE NETWORK COVERAGE
                          </div>
                          <div className="text-base sm:text-lg font-bold font-display text-slate-900 dark:text-white">
                            Multi-Platform Delivery Velocity
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openServicesBox('All')}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-[14px] shadow-sm cursor-pointer transition-colors shrink-0"
                        >
                          {services.length} Services →
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-3 sm:gap-4 items-end">
                        <button
                          type="button"
                          onClick={() => openServicesBox('YouTube')}
                          className="space-y-3 text-center group cursor-pointer"
                        >
                          <div className="bg-slate-50 dark:bg-[#16202C] border border-slate-200 dark:border-white/10 rounded-[20px] p-3.5 sm:p-4 shadow-xs group-hover:border-rose-400 group-hover:-translate-y-0.5 transition-all flex flex-col items-center gap-2">
                            <PlatformLogo platform="YouTube" size="lg" />
                            <span className="text-xs font-semibold text-slate-900 dark:text-white">YouTube</span>
                          </div>
                          <div className="h-14 rounded-[14px] bg-gradient-to-t from-rose-600 to-rose-400 shadow-sm shadow-rose-500/20" />
                        </button>

                        <button
                          type="button"
                          onClick={() => openServicesBox('Instagram')}
                          className="space-y-3 text-center group cursor-pointer"
                        >
                          <div className="bg-slate-50 dark:bg-[#16202C] border border-slate-200 dark:border-white/10 rounded-[20px] p-3.5 sm:p-4 shadow-xs group-hover:border-pink-400 group-hover:-translate-y-0.5 transition-all flex flex-col items-center gap-2">
                            <PlatformLogo platform="Instagram" size="lg" />
                            <span className="text-xs font-semibold text-slate-900 dark:text-white">Instagram</span>
                          </div>
                          <div className="h-20 rounded-[14px] bg-gradient-to-t from-orange-500 to-pink-500 shadow-sm shadow-pink-500/20" />
                        </button>

                        <button
                          type="button"
                          onClick={() => openServicesBox('TikTok')}
                          className="space-y-3 text-center group cursor-pointer"
                        >
                          <div className="bg-slate-50 dark:bg-[#16202C] border border-slate-200 dark:border-white/10 rounded-[20px] p-3.5 sm:p-4 shadow-xs group-hover:border-emerald-400 group-hover:-translate-y-0.5 transition-all flex flex-col items-center gap-2">
                            <PlatformLogo platform="TikTok" size="lg" />
                            <span className="text-xs font-semibold text-slate-900 dark:text-white">TikTok</span>
                          </div>
                          <div className="h-28 rounded-[14px] bg-gradient-to-t from-emerald-700 to-emerald-400 shadow-sm shadow-emerald-500/25" />
                        </button>
                      </div>

                      <div className="mt-5 flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-slate-200/80 dark:border-white/10 text-xs">
                        <span className="flex items-center gap-2 font-semibold text-emerald-600 dark:text-emerald-400">
                          <IosGlassIcon name="verified" size="xs" tone="emerald" /> API v2 Synchronized
                        </span>
                        <span className="font-mono font-semibold text-slate-600 dark:text-slate-300">
                          bKash · Nagad · Rocket · Bank
                        </span>
                      </div>
                    </div>
                  </motion.div>
                </div>

                {/* 4 Balanced Squircle Stat Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-12">
                  {(
                    [
                      {
                        icon: 'users_group',
                        tone: 'emerald',
                        value: `${Math.max(stats.totalUsers, 1).toLocaleString()}+`,
                        label: 'Registered Users',
                      },
                      {
                        icon: 'zap_sparkle',
                        tone: 'amber',
                        value: `${stats.totalOrders.toLocaleString()}`,
                        label: 'Orders Processed',
                      },
                      {
                        icon: 'sparkles',
                        tone: 'emerald',
                        value: `${stats.activeServices}`,
                        label: 'Active Services',
                      },
                      {
                        icon: 'chats',
                        tone: 'sky',
                        value: '24/7',
                        label: 'Live Support Desk',
                      },
                    ] as Array<{ icon: IosIconName; tone: GlassTone; value: string; label: string }>
                  ).map((stat, idx) => (
                    <motion.div
                      key={stat.label}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: idx * 0.05 }}
                      className="ios-glass-card rounded-[20px] p-5 flex items-center gap-4 hover:-translate-y-0.5 transition-transform"
                    >
                      <IosGlassIcon name={stat.icon} alt={stat.label} size="lg" tone={stat.tone} />
                      <div>
                        <p className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                          {stat.value}
                        </p>
                        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{stat.label}</p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            </section>

            {/* Popular Platforms */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-7">
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white font-display">
                    Popular Networks
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Tap any network icon to browse live packages inside the Services Explorer
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openServicesBox('All')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-[14px] shadow-sm cursor-pointer transition-colors"
                >
                  Open Services Box <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {popularPlatforms.map((plat) => (
                  <button
                    key={plat.name}
                    type="button"
                    onClick={() => openServicesBox(plat.name)}
                    className={`ios-glass-card rounded-[22px] aspect-[5/4] p-4 flex flex-col items-center justify-center gap-3 hover:shadow-lg transition-all cursor-pointer group ${plat.accent}`}
                  >
                    <div className="group-hover:scale-110 transition-transform duration-150">
                      <PlatformLogo platform={plat.name} size="xl" />
                    </div>
                    <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">{plat.name}</span>
                  </button>
                ))}
              </div>
            </section>

            {/* How It Works */}
            <section className="border-y border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D131A] py-14">
              <div className="max-w-7xl mx-auto px-4 sm:px-6">
                <div className="text-center max-w-2xl mx-auto mb-10">
                  <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white font-display">
                    How {siteName} Works
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                    Four streamlined stages engineered for wholesale velocity, real billing verification, and 1-tap refills.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {(
                    [
                      {
                        step: '01',
                        icon: 'user_plus',
                        tone: 'emerald',
                        title: 'Create Account',
                        desc: 'Register with email, username, or 1-tap Google Sign-In in seconds.',
                      },
                      {
                        step: '02',
                        icon: 'wallet',
                        tone: 'amber',
                        title: 'Add Real Funds',
                        desc: 'Deposit via bKash, Nagad, Rocket, or online checkout with verified TrxID.',
                      },
                      {
                        step: '03',
                        icon: 'zap_sparkle',
                        tone: 'emerald',
                        title: 'Launch Campaign',
                        desc: 'Pick any service inside our inline selector and launch Single, Mass, or Drip-Feed.',
                      },
                      {
                        step: '04',
                        icon: 'star_refresh',
                        tone: 'emerald',
                        title: 'Track & Refill',
                        desc: 'Monitor real-time delivery counts and request instant 1-click refills anytime.',
                      },
                    ] as Array<{ step: string; icon: IosIconName; tone: GlassTone; title: string; desc: string }>
                  ).map((item) => (
                    <div key={item.step} className="ios-glass-card rounded-[16px] p-6 space-y-3.5">
                      <div className="flex items-center justify-between">
                        <IosGlassIcon name={item.icon} alt={item.title} size="lg" tone={item.tone} />
                        <span className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          STEP {item.step}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white font-display">{item.title}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Live Service Preview Table — ZERO provider details exposed */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white font-display">
                    Live Service Rates
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Direct catalog pricing per 1,000 units — click any service or open the full explorer box
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => openServicesBox('All')}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 ios-glass-card rounded-[12px] hover:border-emerald-500 cursor-pointer"
                >
                  Open All {services.length} Services in Box →
                </button>
              </div>
              <div className="ios-glass-card rounded-[16px] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] text-xs font-semibold text-slate-600 dark:text-slate-300">
                        <th className="py-3.5 px-4">ID</th>
                        <th className="py-3.5 px-4">Service</th>
                        <th className="py-3.5 px-4">Platform</th>
                        <th className="py-3.5 px-4 text-right">Rate / 1k</th>
                        <th className="py-3.5 px-4 text-right">Min / Max</th>
                        <th className="py-3.5 px-4">Delivery</th>
                        <th className="py-3.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/5 text-sm">
                      {services.slice(0, 6).map((svc) => {
                        const cat = categoryMap.get(svc.categoryId);
                        return (
                          <tr key={svc.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors">
                            <td className="py-3.5 px-4 font-mono text-xs text-emerald-600 dark:text-emerald-400 font-bold">#{svc.id}</td>
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-900 dark:text-white">{svc.name}</div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                                <PlatformLogo platform={cat?.platform ?? svc.name} size="xs" />
                                {cat?.platform ?? 'Social'}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-300">
                              {formatMoney(svc.ratePer1000, 2)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-500 dark:text-slate-400">
                              {svc.minQuantity.toLocaleString()} / {svc.maxQuantity.toLocaleString()}
                            </td>
                            <td className="py-3.5 px-4 text-xs text-slate-500 dark:text-slate-400 font-medium">{svc.avgTime}</td>
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleOrderService(svc.id)}
                                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-[10px] cursor-pointer shadow-sm"
                              >
                                Order Now
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>

            {/* Supported Payment Gateways Showcase */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
              <div className="ios-glass-card rounded-[16px] p-6 sm:p-7 flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="space-y-1.5 text-center md:text-left">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white font-display flex items-center justify-center md:justify-start gap-2.5">
                    <IosGlassIcon name="wallet" size="md" tone="amber" /> Verified Payment Methods
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    Automatic checkout & manual TrxID verification for bKash, Nagad, Rocket, cards & crypto.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  {gateways.map((g) => (
                    <span
                      key={g.id}
                      className="inline-flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold rounded-[12px] bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100"
                    >
                      <IosGatewayLogo code={g.code} name={g.displayName || g.name} logoUrl={g.logoUrl} size="sm" />
                      {(g.displayName || g.name).split(' (')[0]}
                    </span>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        {page === 'how-it-works' && (
          <section className="max-w-6xl mx-auto px-4 sm:px-6 py-12 space-y-8">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-white font-display">How {siteName} Works</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Complete order lifecycle, API v2 reseller sync, and deposit verification.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="ios-glass-card rounded-[16px] p-6 space-y-3">
                <IosGlassIcon name="shield_check" size="lg" tone="emerald" />
                <h2 className="text-lg font-bold font-display">Real Deposit Verification</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Every local deposit via bKash, Nagad, Rocket, or Bank Transfer stays pending until your Transaction ID and receipt are verified or settled via signed webhook.
                </p>
              </div>
              <div className="ios-glass-card rounded-[16px] p-6 space-y-3">
                <IosGlassIcon name="zap_sparkle" size="lg" tone="amber" />
                <h2 className="text-lg font-bold font-display">Automated Redundancy</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Orders route through high-availability fulfillment nodes with automatic fallback protection and scheduled status synchronization.
                </p>
              </div>
              <div className="ios-glass-card rounded-[16px] p-6 space-y-3">
                <IosGlassIcon name="code" size="lg" tone="sky" />
                <h2 className="text-lg font-bold font-display">Child Panels & API v2</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Resellers can connect external panels via POST /api/v2 or order managed child panels directly inside the user dashboard.
                </p>
              </div>
            </div>
          </section>
        )}

        {page === 'api-docs' && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-6">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-white font-display">API Documentation</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Endpoint:{' '}
                <code className="font-mono bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 px-2 py-0.5 rounded text-emerald-700 dark:text-emerald-300">
                  {window.location.origin}/api/v2
                </code>
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {[
                { title: '1. Balance', payload: '{ "key": "YOUR_API_KEY", "action": "balance" }' },
                { title: '2. Services', payload: '{ "key": "YOUR_API_KEY", "action": "services" }' },
                {
                  title: '3. New Order',
                  payload: '{ "key": "YOUR_API_KEY", "action": "add", "service": 1, "link": "https://...", "quantity": 1000 }',
                },
                { title: '4. Order Status', payload: '{ "key": "YOUR_API_KEY", "action": "status", "order": 100001 }' },
              ].map((block) => (
                <div key={block.title} className="ios-glass-card rounded-[16px] p-5 space-y-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">{block.title}</h3>
                  <pre className="p-3.5 bg-[#0A0F14] text-emerald-300 text-xs rounded-[12px] overflow-x-auto font-mono">
                    {block.payload}
                  </pre>
                </div>
              ))}
            </div>
          </section>
        )}

        {page === 'faq' && (
          <section className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-white font-display">Frequently Asked Questions</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Answers about billing verification, orders, and refills.</p>
            </div>
            <div className="divide-y divide-slate-200 dark:divide-white/10 ios-glass-card rounded-[16px] overflow-hidden">
              {(bootstrap?.faqs ?? []).map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div key={faq.id} className="p-5">
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="w-full flex items-center justify-between text-left gap-4 cursor-pointer"
                    >
                      <div>
                        <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">{faq.category}</span>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{faq.question}</h3>
                      </div>
                      <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {isOpen && <p className="text-sm text-slate-600 dark:text-slate-300 mt-3 leading-relaxed">{faq.answer}</p>}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {page === 'blog' && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-6">
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white font-display">Blog & Updates</h1>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {(bootstrap?.blogPosts ?? []).map((post) => (
                <article key={post.id} className="ios-glass-card rounded-[16px] p-6 space-y-3">
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                    {post.category} · {post.authorName} · {new Date(post.publishedAt).toLocaleDateString()}
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white font-display">{post.title}</h2>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">{post.content}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        {page === 'contact' && (
          <section className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-6">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-white font-display">Contact Support</h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Email: {bootstrap?.settings?.contact_email || 'support@familysmm.com'} · Telegram:{' '}
                {bootstrap?.settings?.contact_telegram || '@familysmm_support'}
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                notify('For tracked support tickets, please sign in and create a ticket in your dashboard.', 'info');
                setContactName('');
                setContactEmail('');
                setContactMessage('');
              }}
              className="ios-glass-card rounded-[16px] p-6 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Your Name</label>
                  <input
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-white/10 rounded-[12px] bg-white dark:bg-[#16202C]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Email</label>
                  <input
                    type="email"
                    required
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-white/10 rounded-[12px] bg-white dark:bg-[#16202C]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Message</label>
                <textarea
                  rows={4}
                  required
                  value={contactMessage}
                  onChange={(e) => setContactMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 dark:border-white/10 rounded-[12px] bg-white dark:bg-[#16202C]"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-[12px] cursor-pointer shadow-sm"
              >
                <BrandGlassIcon name="gmail" size="xs" /> Send Inquiry
              </button>
            </form>
          </section>
        )}

        {(page === 'terms' || page === 'privacy') && (
          <section className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-4">
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white font-display">
              {page === 'terms' ? termsPage?.title ?? 'Terms and Conditions' : privacyPage?.title ?? 'Privacy Policy'}
            </h1>
            <div className="ios-glass-card rounded-[16px] p-6 text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {page === 'terms' ? termsPage?.content : privacyPage?.content}
            </div>
          </section>
        )}
      </main>

      {/* INTERACTIVE ALL-SERVICES SHOWCASE BOX MODAL (Zero Provider Info, Instant GPU Smooth Open!) */}
      <AnimatePresence>
        {servicesBoxOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-6"
            onClick={() => setServicesBoxOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.98, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 8 }}
              transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-6xl max-h-[88vh] flex flex-col rounded-[22px] overflow-hidden bg-[#F8FAFC] dark:bg-[#0A0F14] border border-slate-200 dark:border-white/15 shadow-2xl"
            >
              <div className="px-6 py-5 bg-emerald-600 text-white flex flex-wrap items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3.5">
                  <IosGlassIcon name="sparkles" size="lg" surface="dark" />
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-100">
                      Interactive Service Explorer
                    </div>
                    <h2 className="text-xl sm:text-2xl font-bold font-display tracking-tight">
                      All {services.length} Verified SMM Services
                    </h2>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="hidden sm:flex items-center gap-3 text-xs font-semibold bg-white/15 px-3.5 py-2 rounded-[12px]">
                    <span>Showing {Math.min(servicesBoxLimit, filteredServices.length)} of {filteredServices.length}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setServicesBoxOpen(false)}
                    aria-label="Close Services Box"
                    className="w-9 h-9 rounded-[12px] bg-white/20 hover:bg-white/30 text-white flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-[#111827] space-y-3 shrink-0">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setServicesBoxLimit(36);
                      }}
                      placeholder="Search service name, category, platform, or ID..."
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-[14px] bg-slate-50 dark:bg-[#16202C] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRefillOnly((r) => !r);
                      setServicesBoxLimit(36);
                    }}
                    className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-[14px] text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                      refillOnly
                        ? 'smm-refill-gradient text-white shadow-sm'
                        : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-white/10'
                    }`}
                  >
                    <IosGlassIcon name="star_refresh" size="xs" surface={refillOnly ? 'dark' : undefined} tone="emerald" />
                    Refill Guaranteed Only
                  </button>
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {platforms.map((p) => {
                    const active = selectedPlatform === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => {
                          setSelectedPlatform(p);
                          setServicesBoxLimit(36);
                        }}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[12px] text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-slate-50 dark:bg-[#16202C] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
                        }`}
                      >
                        {p === 'All' ? (
                          <IosGlassIcon name="globe" size="xs" surface={active ? 'dark' : undefined} tone="emerald" />
                        ) : (
                          <PlatformLogo platform={p} size="xs" />
                        )}
                        <span>{p}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 sm:p-6">
                {filteredServices.length === 0 ? (
                  <div className="py-16 text-center space-y-3">
                    <IosGlassIcon name="search" size="xl" tone="emerald" className="mx-auto" />
                    <div className="text-base font-bold text-slate-900 dark:text-white">No services match your filters</div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Try clearing your search query or switching back to All platforms.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlatform('All');
                        setSearchQuery('');
                        setRefillOnly(false);
                        setServicesBoxLimit(36);
                      }}
                      className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-[12px] cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {filteredServices.slice(0, servicesBoxLimit).map((svc) => {
                        const cat = categoryMap.get(svc.categoryId);
                        const isExpanded = expandedServiceId === svc.id;
                        return (
                          <div
                            key={svc.id}
                            className="bg-white dark:bg-[#131C26] border border-slate-200/90 dark:border-white/10 shadow-sm rounded-[20px] p-5 flex flex-col justify-between gap-4 hover:border-emerald-400 dark:hover:border-emerald-500/60 transition-colors"
                          >
                            <div className="space-y-3">
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <PlatformLogo platform={cat?.platform || svc.name} size="md" />
                                  <div className="min-w-0">
                                    <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400 truncate">
                                      {cat?.platform || 'Social'}
                                    </div>
                                    <div className="font-mono text-[11px] font-semibold text-slate-400">ID #{svc.id}</div>
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-300 tabular-nums">
                                    {formatMoney(svc.ratePer1000, 2)}
                                  </div>
                                  <div className="text-[10px] font-medium text-slate-400">per 1,000</div>
                                </div>
                              </div>

                              <div>
                                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug">{svc.name}</h3>
                                <p className={`text-xs text-slate-500 dark:text-slate-400 mt-1.5 ${isExpanded ? '' : 'line-clamp-2'}`}>
                                  {svc.description}
                                </p>
                                {svc.instructions && isExpanded && (
                                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-medium mt-1.5 bg-emerald-50 dark:bg-emerald-500/10 p-2.5 rounded-[10px]">
                                    {svc.instructions}
                                  </p>
                                )}
                              </div>

                              <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                                <div className="px-2.5 py-1.5 rounded-[10px] bg-slate-100 dark:bg-white/5 font-mono font-semibold text-slate-700 dark:text-slate-200">
                                  Min {svc.minQuantity.toLocaleString()} – Max {svc.maxQuantity.toLocaleString()}
                                </div>
                                <div className="px-2.5 py-1.5 rounded-[10px] bg-slate-100 dark:bg-white/5 font-semibold text-slate-700 dark:text-slate-200 truncate">
                                  Speed: {svc.avgTime}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
                                <span className={svc.refillEnabled ? 'text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1' : 'text-slate-400 inline-flex items-center gap-1'}>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {svc.refillEnabled ? `Refill ${svc.refillDays}d` : 'No Refill'}
                                </span>
                                <span className={svc.cancelEnabled ? 'text-sky-600 dark:text-sky-400 inline-flex items-center gap-1' : 'text-slate-400 inline-flex items-center gap-1'}>
                                  <Sparkles className="w-3.5 h-3.5" />
                                  {svc.cancelEnabled ? 'Cancelable' : 'Locked'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setExpandedServiceId(isExpanded ? null : svc.id)}
                                  className="ml-auto text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {isExpanded ? 'Less info' : 'Details'}
                                </button>
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleOrderService(svc.id)}
                              className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-[12px] shadow-sm cursor-pointer flex items-center justify-center gap-2 transition-colors"
                            >
                              <IosGlassIcon name="send" size="xs" surface="dark" />
                              Order This Service
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {filteredServices.length > servicesBoxLimit && (
                      <div className="flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => setServicesBoxLimit((prev) => prev + 48)}
                          className="px-6 py-2.5 rounded-[14px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer transition-colors"
                        >
                          Load More Services ({filteredServices.length - servicesBoxLimit} remaining)
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className="border-t border-slate-200 dark:border-white/10 bg-white dark:bg-[#0D131A] py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400 font-medium">
          <div>
            © {new Date().getFullYear()} {siteName}. {bootstrap?.settings?.contact_email || 'support@familysmm.com'}
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <button type="button" onClick={() => openServicesBox('All')} className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer">
              Services
            </button>
            <button type="button" onClick={() => handleGo('api-docs')} className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer">
              API Docs
            </button>
            <button type="button" onClick={() => handleGo('blog')} className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer">
              Blog
            </button>
            <button type="button" onClick={() => handleGo('terms')} className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer">
              Terms
            </button>
            <button type="button" onClick={() => handleGo('privacy')} className="hover:text-emerald-600 dark:hover:text-emerald-400 cursor-pointer">
              Privacy
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
