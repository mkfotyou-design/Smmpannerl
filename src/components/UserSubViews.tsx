import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, ArrowRight, Check, ChevronDown, ExternalLink, Moon, Search, Sparkles, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../context/AppContext.tsx';
import { apiFetch } from '../lib/apiClient.ts';
import { BrandGlassIcon, IosGatewayLogo, IosGlassIcon, type GlassTone, type IosIconName } from './IosIcons.tsx';
import type {
  BankAccountItem,
  ChildPanelItem,
  DepositItem,
  LoginHistoryItem,
  NotificationItem,
  OrderItem,
  PaymentGatewayItem,
  TransactionItem,
} from '../types/smm.ts';

export function UserStatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    completed: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30',
    active: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30',
    answered: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30',
    verified: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30',
    success: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30',
    processing: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-500/15 border-sky-200 dark:border-sky-500/30',
    in_progress: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30',
    pending: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30',
    open: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30',
    partial: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30',
    paused: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30',
    canceled: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/10 border-slate-200 dark:border-white/15',
    closed: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-white/10 border-slate-200 dark:border-white/15',
    refunded: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-white/10 border-slate-200 dark:border-white/15',
    rejected: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30',
    blocked: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30',
    suspended: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30',
    error: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/15 border-red-200 dark:border-red-500/30',
  };
  const cls = map[status] ?? 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-white/10 border-slate-200 dark:border-white/15';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-semibold border rounded-full capitalize ${cls}`}>
      {status.replace(/_/g, ' ')}
    </span>
  );
}

/* ==================== 1. DASHBOARD VIEW ==================== */
export const UserDashboardView: React.FC<{
  orders: OrderItem[];
  transactions: TransactionItem[];
  notifications: NotificationItem[];
  dailySeries: Array<{ day: string; count: number; spent: string }>;
  onNavigateTab: (tab: string) => void;
}> = ({ orders, transactions, notifications, dailySeries, onNavigateTab }) => {
  const { user, formatMoney, bootstrap } = useApp();
  const [rangeDays, setRangeDays] = useState<7 | 30>(7);

  const completedCount = orders.filter((o) => o.status === 'completed').length;
  const pendingCount = orders.filter((o) => ['pending', 'processing', 'in_progress'].includes(o.status)).length;

  const chartPoints = useMemo(() => {
    const days: Array<{ label: string; count: number }> = [];
    const seriesMap = new Map(dailySeries.map((d) => [d.day, Number(d.count)]));
    for (let i = rangeDays - 1; i >= 0; i--) {
      const dt = new Date(Date.now() - i * 86400000);
      const iso = dt.toISOString().slice(0, 10);
      const short = dt.toLocaleDateString(undefined, {
        weekday: rangeDays === 7 ? 'short' : undefined,
        month: rangeDays === 30 ? 'short' : undefined,
        day: rangeDays === 30 ? 'numeric' : undefined,
      });
      days.push({ label: short, count: seriesMap.get(iso) ?? 0 });
    }
    return days;
  }, [dailySeries, rangeDays]);

  const maxCount = Math.max(4, ...chartPoints.map((p) => p.count));
  const svgW = 540;
  const svgH = 180;
  const padX = 24;
  const padY = 18;
  const pts = chartPoints.map((p, i) => {
    const x = padX + (i * (svgW - padX * 2)) / Math.max(1, chartPoints.length - 1);
    const y = svgH - padY - (p.count / maxCount) * (svgH - padY * 2);
    return { x, y, ...p };
  });
  const linePath = pts.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${pts[pts.length - 1]?.x.toFixed(1) ?? padX} ${svgH - padY} L ${padX} ${svgH - padY} Z`;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">Overview</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Welcome back, {user?.fullName || user?.username}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateTab('new-order')}
          className="inline-flex items-center gap-2 px-4 py-2.5 ios-glass-btn text-white text-xs font-semibold rounded-[12px] cursor-pointer"
        >
          <IosGlassIcon name="plus_circle" size="xs" surface="dark" /> Quick Order
        </button>
      </div>

      {/* 2x2 / 4-Column Squircle Summary Cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="ios-glass-card ios-soft-glow rounded-[16px] p-4 sm:p-5 flex items-center gap-3.5">
          <IosGlassIcon name="user_filled" alt="Username" size="lg" tone="sky" />
          <div className="min-w-0">
            <p className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">{user?.username}</p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Username</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('add-funds')}
          className="ios-glass-card ios-soft-glow rounded-[16px] p-4 sm:p-5 flex items-center gap-3.5 text-left hover:border-emerald-400 transition-all cursor-pointer"
        >
          <IosGlassIcon name="wallet" alt="Balance" size="lg" tone="amber" />
          <div className="min-w-0">
            <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums truncate">
              {formatMoney(user?.balance ?? 0, 2)}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Balance</p>
          </div>
        </button>

        <div className="ios-glass-card ios-soft-glow rounded-[16px] p-4 sm:p-5 flex items-center gap-3.5">
          <IosGlassIcon name="dollar_up" alt="Total Spent" size="lg" tone="emerald" />
          <div className="min-w-0">
            <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums truncate">
              {formatMoney(user?.spent ?? 0, 2)}
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Spent</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateTab('orders')}
          className="ios-glass-card ios-soft-glow rounded-[16px] p-4 sm:p-5 flex items-center gap-3.5 text-left hover:border-emerald-400 transition-all cursor-pointer"
        >
          <IosGlassIcon name="briefcase" alt="Your Orders" size="lg" tone="emerald" />
          <div className="min-w-0">
            <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums">
              {orders.length}{' '}
              <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                ({completedCount} done · {pendingCount} active)
              </span>
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Your Orders</p>
          </div>
        </button>
      </div>

      {/* Chart + Quick Actions Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 ios-glass-card ios-soft-glow rounded-[16px] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white font-display">Order Velocity</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Daily order volume</p>
            </div>
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 rounded-xl p-1">
              <button
                type="button"
                onClick={() => setRangeDays(7)}
                className={`px-3 py-1 text-xs font-bold rounded-lg cursor-pointer transition-all ${
                  rangeDays === 7 ? 'bg-white dark:bg-emerald-600 text-emerald-700 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                7 Days
              </button>
              <button
                type="button"
                onClick={() => setRangeDays(30)}
                className={`px-3 py-1 text-xs font-bold rounded-lg cursor-pointer transition-all ${
                  rangeDays === 30 ? 'bg-white dark:bg-emerald-600 text-emerald-700 dark:text-white shadow-xs' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                30 Days
              </button>
            </div>
          </div>

          <div className="w-full overflow-hidden">
            <svg viewBox={`0 0 ${svgW} ${svgH + 22}`} className="w-full h-52">
              <defs>
                <linearGradient id="smmEmeraldFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10B981" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#10B981" stopOpacity="0.02" />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75, 1].map((g) => {
                const gy = svgH - padY - g * (svgH - padY * 2);
                return <line key={g} x1={padX} y1={gy} x2={svgW - padX} y2={gy} stroke="rgba(148,163,184,0.22)" strokeDasharray="3 3" />;
              })}
              <path d={areaPath} fill="url(#smmEmeraldFill)" />
              <path d={linePath} fill="none" stroke="#10B981" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
              {pts.map((pt, i) => (
                <g key={i}>
                  {(rangeDays === 7 || i % 5 === 0 || i === pts.length - 1) && (
                    <>
                      <circle cx={pt.x} cy={pt.y} r="4" fill="#FFFFFF" stroke="#059669" strokeWidth="2.4" />
                      <text x={pt.x} y={svgH + 14} textAnchor="middle" fontSize="10" fill="#94A3B8">
                        {pt.label}
                      </text>
                    </>
                  )}
                </g>
              ))}
            </svg>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4">
          <div className="ios-glass-card ios-soft-glow rounded-[16px] p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900 dark:text-white font-display">Quick Shortcuts</h2>
            <div className="space-y-2">
              {(
                [
                  { label: 'Place New Order', tab: 'new-order', icon: 'plus_circle', tone: 'emerald' },
                  { label: 'Add Wallet Funds', tab: 'add-funds', icon: 'wallet', tone: 'amber' },
                  { label: 'Support Box', tab: 'tickets', icon: 'chats', tone: 'sky' },
                  { label: 'Order History', tab: 'orders', icon: 'list', tone: 'emerald' },
                ] as Array<{ label: string; tab: string; icon: IosIconName; tone: GlassTone }>
              ).map((qa) => (
                <button
                  key={qa.tab}
                  type="button"
                  onClick={() => onNavigateTab(qa.tab)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-[12px] border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.04] hover:border-emerald-400 dark:hover:border-emerald-500 transition-all cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                    <IosGlassIcon name={qa.icon} alt={qa.label} size="sm" tone={qa.tone} />
                    {qa.label}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-[16px] bg-gradient-to-br from-[#071913] via-emerald-900 to-emerald-700 text-white p-5 relative overflow-hidden ios-soft-glow">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                <IosGlassIcon name="gift" size="xs" surface="dark" /> Partner Program
              </span>
              <h3 className="text-base font-bold font-display">
                Earn {bootstrap?.settings?.referral_commission_rate || '10'}% Referral Bonus
              </h3>
              <p className="text-xs text-emerald-100/85">Share your invite link to earn commission on deposits.</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('referrals')}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-white/90 text-emerald-950 hover:bg-white text-xs font-bold transition-colors cursor-pointer"
            >
              Open Referrals <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom 3-Column Clean Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="ios-glass-card ios-soft-glow rounded-[16px] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Recent Orders</h3>
            <button type="button" onClick={() => onNavigateTab('orders')} className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
              View All →
            </button>
          </div>
          <div className="divide-y divide-slate-200/70 dark:divide-white/10">
            {orders.slice(0, 5).map((o) => (
              <div key={o.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white truncate">
                    #{o.orderNumber} · {o.serviceName}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">Qty: {o.quantity.toLocaleString()}</div>
                </div>
                <UserStatusBadge status={o.status} />
              </div>
            ))}
            {orders.length === 0 && <p className="py-6 text-center text-xs text-slate-400">No orders placed yet.</p>}
          </div>
        </div>

        <div className="ios-glass-card ios-soft-glow rounded-[16px] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Recent Transactions</h3>
            <button type="button" onClick={() => onNavigateTab('transactions')} className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
              Ledger →
            </button>
          </div>
          <div className="divide-y divide-slate-200/70 dark:divide-white/10">
            {transactions.slice(0, 5).map((t) => {
              const positive = Number(t.amount) >= 0;
              return (
                <div key={t.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">{t.description}</div>
                    <div className="text-slate-500 dark:text-slate-400 capitalize">{t.type.replace(/_/g, ' ')}</div>
                  </div>
                  <span className={`font-mono font-bold shrink-0 ${positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-200'}`}>
                    {positive ? '+' : ''}
                    {formatMoney(t.amount)}
                  </span>
                </div>
              );
            })}
            {transactions.length === 0 && <p className="py-6 text-center text-xs text-slate-400">No transactions recorded yet.</p>}
          </div>
        </div>

        <div className="ios-glass-card ios-soft-glow rounded-[16px] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Alerts</h3>
            <span className="text-xs text-slate-400">{notifications.length} items</span>
          </div>
          <div className="divide-y divide-slate-200/70 dark:divide-white/10">
            {notifications.slice(0, 5).map((n) => (
              <div key={n.id} className="py-2.5 text-xs space-y-0.5">
                <div className="font-semibold text-slate-900 dark:text-white">{n.title}</div>
                <p className="text-slate-500 dark:text-slate-400 line-clamp-2">{n.message}</p>
              </div>
            ))}
            {notifications.length === 0 && <p className="py-6 text-center text-xs text-slate-400">All caught up.</p>}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

function getGatewayAccent(code: string, name: string) {
  const c = `${code} ${name}`.toLowerCase();
  if (c.includes('bkash')) return { ring: 'ring-rose-500 border-rose-300 dark:border-rose-500/40', tint: 'from-rose-50/90 to-pink-50/70 dark:from-rose-950/35 dark:to-pink-950/25' };
  if (c.includes('nagad')) return { ring: 'ring-orange-500 border-orange-300 dark:border-orange-500/40', tint: 'from-orange-50/90 to-amber-50/70 dark:from-orange-950/35 dark:to-amber-950/25' };
  if (c.includes('rocket')) return { ring: 'ring-purple-500 border-purple-300 dark:border-purple-500/40', tint: 'from-purple-50/90 to-fuchsia-50/70 dark:from-purple-950/35 dark:to-fuchsia-950/25' };
  if (c.includes('bank')) return { ring: 'ring-sky-500 border-sky-300 dark:border-sky-500/40', tint: 'from-sky-50/90 to-blue-50/70 dark:from-sky-950/35 dark:to-blue-950/25' };
  return { ring: 'ring-emerald-500 border-emerald-300 dark:border-emerald-500/40', tint: 'from-emerald-50/90 to-teal-50/70 dark:from-emerald-950/35 dark:to-teal-950/25' };
}

type GatewayGroupKey = 'crypto' | 'online' | 'local' | 'manual';

function classifyGatewayGroup(g: PaymentGatewayItem): GatewayGroupKey {
  const s = `${g.code} ${g.name} ${g.displayName || ''}`.toLowerCase();
  if (
    s.includes('binance') ||
    s.includes('usdt') ||
    s.includes('tether') ||
    s.includes('btc') ||
    s.includes('bitcoin') ||
    s.includes('trx') ||
    s.includes('eth') ||
    s.includes('ltc') ||
    s.includes('coinbase') ||
    s.includes('crypto')
  ) {
    return 'crypto';
  }
  if (
    s.includes('bkash') ||
    s.includes('nagad') ||
    s.includes('rocket') ||
    s.includes('upay') ||
    s.includes('uddoktapay') ||
    s.includes('zinepay') ||
    s.includes('bangla')
  ) {
    return 'local';
  }
  if (g.type === 'automatic' || s.includes('visa') || s.includes('master') || s.includes('card') || s.includes('stripe') || s.includes('paypal') || s.includes('payeer') || s.includes('wise')) {
    return 'online';
  }
  return 'manual';
}

const GATEWAY_GROUP_LABELS: Record<GatewayGroupKey, string> = {
  crypto: 'Crypto & Binance Pay',
  local: 'Local Mobile Banking',
  online: 'Online Payment',
  manual: 'Bank & Manual Transfer',
};

/* ==================== 2. CLEAN ADD FUNDS & AUTO CHECKOUT PAGE ==================== */
export const UserAddFundsView: React.FC<{
  gateways: PaymentGatewayItem[];
  bankAccounts: BankAccountItem[];
  deposits: DepositItem[];
  transactions?: TransactionItem[];
  onDepositCreated: () => Promise<void>;
  onNavigateTab?: (tab: string) => void;
}> = ({ gateways, bankAccounts, deposits, transactions = [], onDepositCreated, onNavigateTab }) => {
  const { bootstrap, activeCurrency, formatMoney, refreshBootstrap, notify } = useApp();
  const [subView, setSubView] = useState<'add-fund' | 'transactions'>('add-fund');
  const [selectedGatewayId, setSelectedGatewayId] = useState<number>(gateways[0]?.id ?? 0);
  const [methodPickerOpen, setMethodPickerOpen] = useState(false);
  const [methodSearch, setMethodSearch] = useState('');
  const [guideLang, setGuideLang] = useState<'en' | 'bn'>('en');
  const [amount, setAmount] = useState('25');
  const [localInput, setLocalInput] = useState('');
  const [senderNumber, setSenderNumber] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState('');
  const [receiptName, setReceiptName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [previewReceipt, setPreviewReceipt] = useState<string | null>(null);
  const [txnSearch, setTxnSearch] = useState('');
  const [pendingCheckout, setPendingCheckout] = useState<{
    paymentUrl: string;
    invoiceId?: string;
    gatewayName: string;
    referenceCode: string;
  } | null>(null);
  const methodDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (gateways.length > 0 && !gateways.some((g) => g.id === selectedGatewayId)) {
      setSelectedGatewayId(gateways[0].id);
    }
  }, [gateways, selectedGatewayId]);

  useEffect(() => {
    if (!methodPickerOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (methodDropdownRef.current && !methodDropdownRef.current.contains(e.target as Node)) {
        setMethodPickerOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMethodPickerOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [methodPickerOpen]);

  const activeGw = gateways.find((g) => g.id === selectedGatewayId) ?? gateways[0];
  const activeAccent = activeGw ? getGatewayAccent(activeGw.code, activeGw.name) : getGatewayAccent('default', '');

  const secondaryCurrency = useMemo(() => {
    const all = bootstrap?.currencies ?? [];
    if (activeCurrency.code !== 'USD') return activeCurrency;
    return all.find((c) => c.code === 'BDT') || all.find((c) => c.code !== 'USD') || activeCurrency;
  }, [bootstrap?.currencies, activeCurrency]);

  const fxRate = Number(secondaryCurrency.rateToUsd) || 1;
  const showDualCurrency = secondaryCurrency.code !== 'USD' && fxRate > 0;

  useEffect(() => {
    const usdNum = Number(amount);
    if (!Number.isFinite(usdNum) || amount.trim() === '') {
      setLocalInput('');
    } else {
      setLocalInput((usdNum * fxRate).toFixed(2));
    }
  }, [amount, fxRate]);

  const handleUsdChange = (val: string) => {
    setAmount(val);
    const num = Number(val);
    if (!val.trim() || !Number.isFinite(num)) {
      setLocalInput('');
    } else {
      setLocalInput((num * fxRate).toFixed(2));
    }
  };

  const handleLocalChange = (val: string) => {
    setLocalInput(val);
    const num = Number(val);
    if (!val.trim() || !Number.isFinite(num) || fxRate <= 0) {
      setAmount('');
    } else {
      setAmount((num / fxRate).toFixed(2));
    }
  };

  const groupedGateways = useMemo(() => {
    const q = methodSearch.trim().toLowerCase();
    const list = q
      ? gateways.filter(
          (g) =>
            g.name.toLowerCase().includes(q) ||
            (g.displayName || '').toLowerCase().includes(q) ||
            g.code.toLowerCase().includes(q),
        )
      : gateways;

    const groups: Array<{ key: GatewayGroupKey; label: string; items: PaymentGatewayItem[] }> = [
      { key: 'crypto', label: GATEWAY_GROUP_LABELS.crypto, items: [] },
      { key: 'local', label: GATEWAY_GROUP_LABELS.local, items: [] },
      { key: 'online', label: GATEWAY_GROUP_LABELS.online, items: [] },
      { key: 'manual', label: GATEWAY_GROUP_LABELS.manual, items: [] },
    ];
    for (const g of list) {
      const grp = classifyGatewayGroup(g);
      groups.find((x) => x.key === grp)?.items.push(g);
    }
    return groups.filter((grp) => grp.items.length > 0);
  }, [gateways, methodSearch]);

  const handleReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      notify('Receipt image must be under 1MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptDataUrl(reader.result);
        setReceiptName(file.name);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGw) return;
    setSubmitting(true);
    setPendingCheckout(null);
    try {
      const res = await apiFetch<{
        deposit: DepositItem;
        paymentUrl?: string;
        invoiceId?: string;
        gatewayMessage?: string;
      }>(
        '/api/user/deposits',
        {
          method: 'POST',
          body: JSON.stringify({
            gatewayId: activeGw.id,
            amount: Number(amount),
            senderNumber,
            proofNote,
            receiptImageUrl: receiptDataUrl || undefined,
          }),
        },
        true,
      );

      if (res.paymentUrl) {
        setPendingCheckout({
          paymentUrl: res.paymentUrl,
          invoiceId: res.invoiceId,
          gatewayName: activeGw.displayName || activeGw.name,
          referenceCode: res.deposit.referenceCode,
        });
        notify('Payment checkout invoice generated! Click "Proceed to Payment" to complete.', 'success');
      } else {
        notify(
          res.gatewayMessage || 'Deposit submitted! Status stays PENDING until owner verifies your TrxID.',
          'success',
        );
      }

      setSenderNumber('');
      setProofNote('');
      setReceiptDataUrl('');
      setReceiptName('');
      await onDepositCreated();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Deposit submission failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRedeemCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch<{ code: string; amountCredited: number }>(
        '/api/user/coupons/redeem',
        { method: 'POST', body: JSON.stringify({ code: couponCode }) },
        true,
      );
      notify(`Coupon ${res.code} redeemed! +$${res.amountCredited.toFixed(2)} credited.`, 'success');
      setCouponCode('');
      await refreshBootstrap();
      await onDepositCreated();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Invalid coupon.', 'error');
    }
  };

  const numAmt = Number(amount) || 0;
  const estFee = activeGw ? numAmt * (Number(activeGw.feePercent) / 100) : 0;
  const estBonus = activeGw ? numAmt * (Number(activeGw.bonusPercent) / 100) : 0;
  const estTotalPayable = Math.max(0, numAmt + estFee);
  const estNetCredit = Math.max(0, numAmt - estFee + estBonus);

  const isBinanceOrCrypto = Boolean(
    activeGw &&
      (activeGw.code.toLowerCase().includes('binance') ||
        activeGw.code.toLowerCase().includes('usdt') ||
        activeGw.name.toLowerCase().includes('binance')),
  );

  const inputCls =
    'w-full px-3.5 py-2.5 text-sm rounded-[14px] bg-white dark:bg-[#16202C] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all';

  const filteredTxns = useMemo(() => {
    const q = txnSearch.trim().toLowerCase();
    if (!q) return transactions;
    return transactions.filter(
      (t) =>
        t.description.toLowerCase().includes(q) ||
        t.type.toLowerCase().includes(q) ||
        (t.referenceId || '').toLowerCase().includes(q),
    );
  }, [transactions, txnSearch]);

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      {/* Header + Segmented Add Fund | Transactions Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">Wallet & Add Funds</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Instant invoices, local banking, and live transactions.
          </p>
        </div>

        <div className="inline-flex items-center p-1 rounded-[16px] bg-slate-200/80 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 ios-soft-glow">
          <button
            type="button"
            onClick={() => setSubView('add-fund')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-[12px] cursor-pointer ${
              subView === 'add-fund'
                ? 'ios-glass-btn text-white'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <IosGlassIcon name="wallet" size="xs" surface={subView === 'add-fund' ? 'dark' : undefined} tone="emerald" />
            Add Fund
          </button>
          <button
            type="button"
            onClick={() => setSubView('transactions')}
            className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-[12px] cursor-pointer ${
              subView === 'transactions'
                ? 'ios-glass-btn text-white'
                : 'text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <IosGlassIcon name="history" size="xs" surface={subView === 'transactions' ? 'dark' : undefined} tone="emerald" />
            Transactions ({transactions.length})
          </button>
        </div>
      </div>

      {subView === 'transactions' ? (
        <div className="space-y-5">
          <div className="ios-glass-card ios-soft-glow rounded-[20px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white font-display">
                  Transactions & Deposit Ledger
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Deposits, bonus credits, and order charges.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={txnSearch}
                  onChange={(e) => setTxnSearch(e.target.value)}
                  placeholder="Filter by TrxID or type..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-[12px] bg-white dark:bg-[#16202C] border border-slate-200 dark:border-white/10 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="overflow-x-auto rounded-[14px] border border-slate-200/80 dark:border-white/10">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50/90 dark:bg-white/5 border-b border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400 font-semibold">
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Description</th>
                    <th className="py-3 px-4 text-right">Amount</th>
                    <th className="py-3 px-4 text-right">Balance After</th>
                    <th className="py-3 px-4">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                  {filteredTxns.map((t) => {
                    const pos = Number(t.amount) >= 0;
                    return (
                      <tr key={t.id} className="hover:bg-emerald-50/40 dark:hover:bg-white/[0.03]">
                        <td className="py-3 px-4 capitalize font-semibold text-slate-800 dark:text-slate-200">
                          {t.type.replace(/_/g, ' ')}
                        </td>
                        <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{t.description}</td>
                        <td
                          className={`py-3 px-4 text-right font-mono font-bold ${
                            pos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {pos ? '+' : ''}
                          {formatMoney(t.amount, 3)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-700 dark:text-slate-300">
                          {formatMoney(t.balanceAfter, 2)}
                        </td>
                        <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {new Date(t.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredTxns.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-400">
                        No transactions recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="ios-glass-card ios-soft-glow rounded-[20px] p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
              Recent Deposit Invoices ({deposits.length})
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {deposits.map((d) => (
                <div
                  key={d.id}
                  className="p-4 rounded-[16px] bg-white/75 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">{d.referenceCode}</span>
                    <UserStatusBadge status={d.status} />
                  </div>
                  <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 font-medium">
                    <span>{d.gatewayName}</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-300">
                      {formatMoney(d.netCredited, 2)}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {d.senderNumber ? `From: ${d.senderNumber} · ` : ''}TrxID: {d.proofNote || 'Auto Checkout'}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left 7 Columns: Quick Gateway Squircle Grid + Grouped Method Box + Guided Instructions + Converter & Pay */}
          <div className="lg:col-span-7 space-y-5">
            {/* 3-Column Quick Gateway Icon Selector Grid */}
            <div className="ios-glass-card ios-soft-glow rounded-[22px] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Payment Methods
                </span>
                <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                  {gateways.length} Available
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                {gateways.map((g) => {
                  const active = activeGw?.id === g.id;
                  const shortTitle = (g.displayName || g.name).split(' (')[0].split(' —')[0];
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setSelectedGatewayId(g.id);
                        setPendingCheckout(null);
                      }}
                      className={`relative rounded-[18px] px-3 py-3.5 flex flex-col items-center justify-center gap-2 transition-all cursor-pointer border ${
                        active
                          ? 'bg-emerald-50/90 dark:bg-emerald-500/20 border-emerald-500 ring-2 ring-emerald-500/30 shadow-md -translate-y-0.5'
                          : 'bg-white/85 dark:bg-[#131C26]/90 border-slate-200/80 dark:border-white/10 hover:border-emerald-400 hover:-translate-y-0.5'
                      }`}
                    >
                      {Number(g.bonusPercent) > 0 && (
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-[7px] bg-emerald-600 text-white text-[9px] font-bold leading-none">
                          +{Number(g.bonusPercent).toFixed(0)}%
                        </span>
                      )}
                      <IosGatewayLogo code={g.code} name={shortTitle} logoUrl={g.logoUrl} size="lg" />
                      <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate max-w-full">
                        {shortTitle}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Grouped Method Selector Box */}
              <div ref={methodDropdownRef} className="relative pt-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">Method</label>
                <button
                  type="button"
                  onClick={() => setMethodPickerOpen((p) => !p)}
                  className={`w-full px-3.5 py-3 rounded-[16px] bg-white dark:bg-[#131C26] border transition-all flex items-center justify-between gap-3 text-left cursor-pointer ${
                    methodPickerOpen
                      ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                      : 'border-slate-200 dark:border-white/15 hover:border-emerald-400'
                  }`}
                >
                  {activeGw ? (
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <IosGatewayLogo
                        code={activeGw.code}
                        name={activeGw.displayName || activeGw.name}
                        logoUrl={activeGw.logoUrl}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {activeGw.displayName || activeGw.name}{' '}
                          {Number(activeGw.bonusPercent) > 0 ? `[+${Number(activeGw.bonusPercent).toFixed(0)}% Bonus]` : ''}
                        </div>
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2">
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {activeGw.type === 'automatic' ? 'Auto Pay' : 'Manual Verify'}
                          </span>
                          <span>· Min {formatMoney(activeGw.minAmount, 2)}</span>
                          <span>· Fee {activeGw.feePercent}%</span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400">Select payment method...</span>
                  )}
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${methodPickerOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {methodPickerOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white dark:bg-[#131C26] rounded-[18px] shadow-2xl border border-slate-200 dark:border-white/15 overflow-hidden">
                    {gateways.length > 4 && (
                      <div className="p-2.5 border-b border-slate-200/70 dark:border-white/10 bg-slate-50/80 dark:bg-white/[0.03]">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={methodSearch}
                            onChange={(e) => setMethodSearch(e.target.value)}
                            placeholder="Search payment method..."
                            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[10px] bg-white dark:bg-[#0D141C] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>
                    )}
                    <div className="max-h-72 overflow-y-auto p-2 space-y-3">
                      {groupedGateways.map((grp) => (
                        <div key={grp.key} className="space-y-1">
                          <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {grp.label}
                          </div>
                          {grp.items.map((gw) => {
                            const selected = activeGw?.id === gw.id;
                            return (
                              <button
                                key={gw.id}
                                type="button"
                                onClick={() => {
                                  setSelectedGatewayId(gw.id);
                                  setPendingCheckout(null);
                                  setMethodPickerOpen(false);
                                }}
                                className={`w-full px-3 py-2.5 rounded-[12px] text-left flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                                  selected
                                    ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-200'
                                    : 'hover:bg-slate-100/80 dark:hover:bg-white/[0.05] text-slate-800 dark:text-slate-100'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <IosGatewayLogo
                                    code={gw.code}
                                    name={gw.displayName || gw.name}
                                    logoUrl={gw.logoUrl}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-bold truncate">{gw.displayName || gw.name}</div>
                                    <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                      {gw.type === 'automatic' ? 'Auto Pay' : 'Manual'} · Min {formatMoney(gw.minAmount, 2)}
                                      {Number(gw.bonusPercent) > 0 ? ` · +${Number(gw.bonusPercent).toFixed(0)}% Bonus` : ''}
                                    </div>
                                  </div>
                                </div>
                                {selected && <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Active Checkout Redirect Card */}
            {pendingCheckout && (
              <div className="ios-glass-card ios-soft-glow rounded-[20px] p-5 bg-emerald-50/90 dark:bg-emerald-950/50 border border-emerald-400/60 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                    {pendingCheckout.gatewayName} Invoice Ready
                  </span>
                  <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    {pendingCheckout.referenceCode}
                  </span>
                </div>
                <p className="text-xs text-emerald-800 dark:text-emerald-200/90">
                  Complete checkout on the payment gateway. Funds credit automatically once verified.
                </p>
                {/^(https?:\/\/|\/)/i.test(pendingCheckout.paymentUrl) ? (
                  <a
                    href={pendingCheckout.paymentUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3 ios-glass-btn text-white text-sm font-bold rounded-[14px] flex items-center justify-center gap-2"
                  >
                    <span>Proceed to Payment</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                ) : (
                  <div className="p-3 rounded-[12px] bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300">
                    Invalid checkout URL returned by gateway. Contact support with reference {pendingCheckout.referenceCode}.
                  </div>
                )}
              </div>
            )}

            {/* Guided Instruction Box with English / বাংলা Switcher */}
            {activeGw && (
              <div className="ios-glass-card ios-soft-glow rounded-[22px] p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Instructions</div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white font-display">
                      {activeGw.displayName || activeGw.name}
                    </h2>
                  </div>

                  {/* English | বাংলা Segmented Toggle */}
                  <div className="inline-flex items-center p-0.5 rounded-[12px] bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setGuideLang('en')}
                      className={`px-3 py-1 rounded-[10px] text-xs font-bold cursor-pointer ${
                        guideLang === 'en'
                          ? 'ios-glass-btn text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => setGuideLang('bn')}
                      className={`px-3 py-1 rounded-[10px] text-xs font-bold cursor-pointer ${
                        guideLang === 'bn'
                          ? 'ios-glass-btn text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      বাংলা
                    </button>
                  </div>
                </div>

                {(isBinanceOrCrypto || Number(activeGw.bonusPercent) > 0) && (
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                    {isBinanceOrCrypto
                      ? `Deposit Bonus: ${Math.max(5, Number(activeGw.bonusPercent || 5)).toFixed(0)}% on $100+ · Up to 10% on $50k+`
                      : `Deposit Bonus: +${Number(activeGw.bonusPercent).toFixed(0)}% added automatically`}
                  </div>
                )}

                <p className="text-xs text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                  {activeGw.instructions ||
                    (guideLang === 'bn'
                      ? `সর্বনিম্ন ডিপোজিট ${formatMoney(activeGw.minAmount, 2)} — পেমেন্টের পর ব্যালেন্স ডলারে যোগ হবে।`
                      : `Min deposit ${formatMoney(activeGw.minAmount, 2)} · Fee ${activeGw.feePercent}%`)}
                </p>

                <div className="p-3 rounded-[14px] bg-rose-50/85 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-500/25 text-xs text-rose-800 dark:text-rose-200 font-medium leading-relaxed">
                  <strong>{guideLang === 'bn' ? 'সতর্কতা: ' : 'Note: '}</strong>
                  {guideLang === 'bn'
                    ? 'সঠিক Total পরিমাণ পাঠান এবং সঠিক TrxID ব্যবহার করুন।'
                    : 'Send the exact Total amount and enter your valid TrxID or order reference.'}
                </div>

                <ol className="space-y-2 text-xs text-slate-700 dark:text-slate-200">
                  {(guideLang === 'bn'
                    ? [
                        showDualCurrency
                          ? `USD বা ${secondaryCurrency.code} ঘরে পরিমাণ লিখুন।`
                          : 'নিচে ডিপোজিটের পরিমাণ (USD) লিখুন।',
                        'Extra fee ও Total দেখে Pay-তে ক্লিক করুন।',
                        activeGw.type === 'automatic'
                          ? 'পেমেন্ট গেটওয়েতে গিয়ে পেমেন্ট সম্পন্ন করুন।'
                          : 'সেন্ড মানি করে Sender Number ও TrxID দিন।',
                        'ভেরিফিকেশন শেষে ব্যালেন্স যোগ হবে।',
                      ]
                    : [
                        showDualCurrency
                          ? `Enter amount in USD or ${secondaryCurrency.code}.`
                          : 'Enter your deposit amount below.',
                        'Review any fee, bonus, and total credit.',
                        activeGw.type === 'automatic'
                          ? 'Click Pay to open your checkout invoice.'
                          : 'Complete transfer and submit your TrxID.',
                        'Balance updates right after verification.',
                      ]
                  ).map((stepText, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{stepText}</span>
                    </li>
                  ))}
                </ol>

                {activeGw.configSummary?.receiverNumber && (
                  <div className="p-3.5 rounded-[14px] bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {activeGw.configSummary.walletType || 'Wallet'}:{' '}
                      <code className="font-mono font-bold text-emerald-700 dark:text-emerald-300 select-all">
                        {activeGw.configSummary.receiverNumber}
                      </code>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(activeGw.configSummary?.receiverNumber || '');
                        notify('Receiver number copied.', 'success');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] ios-glass-btn-secondary text-[11px] font-bold cursor-pointer"
                    >
                      <IosGlassIcon name="copy" size="xs" tone="emerald" /> Copy
                    </button>
                  </div>
                )}

                {activeGw.code === 'bank_transfer' && bankAccounts.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {bankAccounts.map((b) => (
                      <div
                        key={b.id}
                        className="p-3.5 rounded-[14px] border border-sky-200/80 dark:border-sky-500/20 bg-sky-50/50 dark:bg-white/5 text-xs space-y-1"
                      >
                        <div className="font-bold text-slate-900 dark:text-white">{b.bankName}</div>
                        <div className="text-slate-600 dark:text-slate-300 font-medium">{b.accountName}</div>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="font-mono font-bold text-sky-700 dark:text-sky-300 select-all">{b.accountNumber}</span>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(b.accountNumber);
                              notify('Account number copied.', 'success');
                            }}
                            className="p-1.5 rounded-[8px] ios-glass-btn-secondary cursor-pointer"
                            title="Copy Account Number"
                          >
                            <IosGlassIcon name="copy" size="xs" tone="sky" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Amount Converter & Pay Card */}
            <form onSubmit={handleSubmitDeposit} className="ios-glass-card ios-soft-glow rounded-[22px] p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Amount & Checkout
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {['10', '25', '50', '100', '250'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleUsdChange(preset)}
                      className={`px-3 py-1.5 rounded-[10px] text-xs font-mono font-bold cursor-pointer ${
                        amount === preset
                          ? 'ios-glass-btn text-white'
                          : 'ios-glass-btn-secondary'
                      }`}
                    >
                      ${preset}
                    </button>
                  ))}
                </div>
              </div>

              {showDualCurrency ? (
                <div className="grid grid-cols-1 sm:grid-cols-11 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">Amount , USD</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.1"
                      required
                      value={amount}
                      onChange={(e) => handleUsdChange(e.target.value)}
                      placeholder="25.00"
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                  <div className="hidden sm:flex sm:col-span-1 justify-center pb-2.5 text-emerald-600 dark:text-emerald-400">
                    <ArrowLeftRight className="w-4 h-4" />
                  </div>
                  <div className="sm:col-span-5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      Amount , {secondaryCurrency.code}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      value={localInput}
                      onChange={(e) => handleLocalChange(e.target.value)}
                      placeholder={(25 * fxRate).toFixed(2)}
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">Amount , USD</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    required
                    value={amount}
                    onChange={(e) => handleUsdChange(e.target.value)}
                    placeholder="25.00"
                    className={`${inputCls} font-mono tabular-nums`}
                  />
                </div>
              )}

              {/* Read-only Extra fee & Total breakdown */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-[14px] bg-slate-100/90 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
                  <div className="text-slate-500 dark:text-slate-400 font-semibold mb-0.5">
                    Extra fee ({activeGw?.feePercent ?? 0}%)
                  </div>
                  <div className="font-mono font-bold text-sm text-slate-900 dark:text-white">
                    {formatMoney(estFee, 2)}
                  </div>
                </div>
                <div className="p-3 rounded-[14px] bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20">
                  <div className="text-emerald-700 dark:text-emerald-300 font-semibold mb-0.5">
                    Bonus (+{activeGw?.bonusPercent ?? 0}%)
                  </div>
                  <div className="font-mono font-bold text-sm text-emerald-700 dark:text-emerald-300">
                    +{formatMoney(estBonus, 2)}
                  </div>
                </div>
                <div className="p-3 rounded-[14px] bg-slate-100/90 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
                  <div className="text-slate-600 dark:text-slate-300 font-semibold mb-0.5">Total Credit</div>
                  <div className="font-mono font-bold text-sm text-emerald-700 dark:text-emerald-300">
                    {formatMoney(estNetCredit, 2)}
                    {estTotalPayable > 0 && estFee > 0 ? (
                      <span className="text-[10px] font-normal text-slate-400 ml-1">
                        (Pay {formatMoney(estTotalPayable, 2)})
                      </span>
                    ) : null}
                  </div>
                </div>
              </div>

              {activeGw?.type !== 'automatic' && (
                <div className="space-y-4 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        {['bkash', 'nagad', 'rocket'].includes(activeGw?.code ?? '')
                          ? 'Sender Wallet Number'
                          : 'Sender Account / Wallet'}
                      </label>
                      <input
                        type="text"
                        required={activeGw?.type === 'manual' && ['bkash', 'nagad', 'rocket'].includes(activeGw?.code ?? '')}
                        value={senderNumber}
                        onChange={(e) => setSenderNumber(e.target.value)}
                        placeholder="017XXXXXXXX or wallet ID"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Transaction ID (TrxID) / Hash *
                      </label>
                      <input
                        type="text"
                        required
                        value={proofNote}
                        onChange={(e) => setProofNote(e.target.value)}
                        placeholder="e.g. BKH9A82KLM or TXID"
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Payment Receipt Screenshot (PNG/JPG/WEBP, max 1MB)
                    </label>
                    <label className="flex items-center justify-between px-4 py-3 border-2 border-dashed border-slate-300 dark:border-white/20 rounded-[14px] bg-slate-50/70 dark:bg-white/[0.03] hover:border-emerald-500 cursor-pointer text-xs text-slate-600 dark:text-slate-200 transition-colors">
                      <span className="flex items-center gap-3 truncate">
                        <IosGlassIcon name="upload" size="sm" tone="emerald" />
                        <span className="truncate font-medium">
                          {receiptName ? receiptName : 'Upload PNG/JPG payment screenshot...'}
                        </span>
                      </span>
                      <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleReceiptChange} className="hidden" />
                    </label>
                    {receiptDataUrl && (
                      <div className="mt-2.5 flex items-center justify-between gap-3 p-2.5 rounded-[14px] bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10">
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={receiptDataUrl}
                            alt="Uploaded proof preview"
                            className="w-12 h-12 rounded-[10px] object-cover border border-slate-200 dark:border-white/10"
                          />
                          <div className="text-xs truncate">
                            <div className="font-semibold text-slate-900 dark:text-white truncate">{receiptName}</div>
                            <div className="text-emerald-600 dark:text-emerald-400 font-medium">Ready for verification</div>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setReceiptDataUrl('');
                            setReceiptName('');
                          }}
                          className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline px-2 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !activeGw}
                className="w-full py-3.5 ios-glass-btn text-white text-sm font-bold rounded-[14px] disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2.5"
              >
                <IosGlassIcon name="lock" size="xs" surface="dark" />
                {submitting
                  ? 'Processing Invoice...'
                  : activeGw?.type === 'automatic'
                    ? `Pay via ${(activeGw.displayName || activeGw.name).split(' (')[0]}`
                    : `Submit ${activeGw ? (activeGw.displayName || activeGw.name).split(' (')[0] : ''} Deposit`}
              </button>
            </form>
          </div>

          {/* Right 5 Columns: Verification Notice + Promo Coupon + Verification Queue */}
          <div className="lg:col-span-5 space-y-5">
            <div className={`ios-glass-card ios-soft-glow rounded-[20px] p-5 bg-gradient-to-br ${activeAccent.tint} flex items-start gap-3 text-xs`}>
              <IosGlassIcon name="shield_check" size="md" tone="emerald" />
              <div className="space-y-1">
                <div className="font-bold text-slate-900 dark:text-white">Verified Settlement</div>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Deposits credit automatically after gateway settlement or TrxID verification.
                </p>
              </div>
            </div>

            <div className="ios-glass-card ios-soft-glow rounded-[20px] p-6 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display flex items-center gap-2.5">
                <IosGlassIcon name="gift" size="sm" tone="amber" /> Redeem Promo Coupon
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Apply a gift voucher to your balance.
              </p>
              <form onSubmit={handleRedeemCoupon} className="flex gap-2">
                <input
                  required
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="FAMILY10"
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono uppercase rounded-[12px] bg-white dark:bg-[#16202C] border border-slate-200 dark:border-white/10 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 ios-glass-btn text-white text-xs font-bold rounded-[12px] cursor-pointer"
                >
                  Redeem
                </button>
              </form>
            </div>

            <div className="ios-glass-card ios-soft-glow rounded-[20px] p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Verification Timeline</h3>
                <span className="text-[11px] font-semibold text-slate-400">{deposits.length} requests</span>
              </div>
              <div className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-96 overflow-y-auto">
                {deposits.map((d) => (
                  <div key={d.id} className="py-3.5 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-slate-900 dark:text-white">{d.referenceCode}</span>
                      <UserStatusBadge status={d.status} />
                    </div>
                    <div className="flex items-center justify-between text-slate-600 dark:text-slate-300 font-medium">
                      <span>{d.gatewayName}</span>
                      <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">
                        {formatMoney(d.netCredited)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {d.senderNumber ? `From: ${d.senderNumber} · ` : ''}Ref: {d.proofNote || 'Gateway Invoice'}
                    </div>
                    {d.status === 'rejected' && d.rejectionReason && (
                      <div className="p-2.5 rounded-[10px] bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800/50 text-[11px] text-red-700 dark:text-red-300 font-medium">
                        Rejected reason: {d.rejectionReason}
                      </div>
                    )}
                    {d.receiptImageUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewReceipt(d.receiptImageUrl || null)}
                        className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                      >
                        View Uploaded Receipt →
                      </button>
                    )}
                  </div>
                ))}
                {deposits.length === 0 && (
                  <p className="py-8 text-center text-xs text-slate-400">No deposits submitted yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {previewReceipt && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4"
          onClick={() => setPreviewReceipt(null)}
        >
          <div className="bg-white dark:bg-[#131C26] border border-slate-200 dark:border-white/15 rounded-[20px] p-5 max-w-md w-full space-y-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center">
              <span className="text-sm font-bold text-slate-900 dark:text-white">Payment Receipt</span>
              <button
                type="button"
                onClick={() => setPreviewReceipt(null)}
                className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
            <img
              src={previewReceipt}
              alt="Receipt proof"
              className="w-full max-h-96 object-contain rounded-[12px] border border-slate-200 dark:border-white/10"
            />
          </div>
        </div>
      )}
    </motion.div>
  );
};

/* ==================== 3. CHILD PANELS VIEW ==================== */
export const UserChildPanelsView: React.FC<{
  panels: ChildPanelItem[];
  monthlyPrice: number;
  onRefresh: () => Promise<void>;
}> = ({ panels, monthlyPrice, onRefresh }) => {
  const { bootstrap, formatMoney, refreshBootstrap, notify } = useApp();
  const [domain, setDomain] = useState('');
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [adminUsername, setAdminUsername] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleOrderPanel = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch(
        '/api/user/child-panels',
        { method: 'POST', body: JSON.stringify({ domain, currencyCode, adminUsername }) },
        true,
      );
      notify('Child panel order placed! DNS verification is pending.', 'success');
      setDomain('');
      setAdminUsername('');
      await refreshBootstrap();
      await onRefresh();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Child panel request failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 text-sm rounded-[12px] bg-white dark:bg-[#16202C] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500';

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">Child Panels</h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Launch your own branded white-label reseller panel.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleOrderPanel} className="lg:col-span-5 ios-glass-card ios-soft-glow rounded-[16px] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold font-display flex items-center gap-2.5 text-slate-900 dark:text-white">
              <IosGlassIcon name="monitor" size="sm" tone="emerald" /> Order Child Panel
            </h2>
            <span className="px-2.5 py-1 text-xs font-mono font-bold bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 rounded-[10px]">
              {formatMoney(monthlyPrice)} / mo
            </span>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Your Custom Domain</label>
            <input required value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="panel.yourbrand.com" className={inputCls} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Panel Currency</label>
            <select value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value)} className={inputCls}>
              {(bootstrap?.currencies ?? []).map((c) => (
                <option key={c.code} value={c.code} className="text-slate-900">
                  {c.code} ({c.symbol})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Panel Admin Username</label>
            <input required value={adminUsername} onChange={(e) => setAdminUsername(e.target.value)} placeholder="admin" className={inputCls} />
          </div>
          <div className="p-3 rounded-[12px] bg-slate-50 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400">
            Billed monthly. Rejected domains are refunded automatically.
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 ios-glass-btn text-white text-sm font-bold rounded-[12px] cursor-pointer"
          >
            {submitting ? 'Submitting...' : `Order Child Panel (${formatMoney(monthlyPrice)})`}
          </button>
        </form>

        <div className="lg:col-span-7 ios-glass-card ios-soft-glow rounded-[16px] p-6 space-y-3">
          <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">Your Child Panels</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3">Domain</th>
                  <th className="py-2.5 pr-3">Admin</th>
                  <th className="py-2.5 pr-3">Rate</th>
                  <th className="py-2.5 pr-3">Status</th>
                  <th className="py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                {panels.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 pr-3 font-mono font-bold text-emerald-700 dark:text-emerald-300">{p.domain}</td>
                    <td className="py-3 pr-3">{p.adminUsername}</td>
                    <td className="py-3 pr-3 font-mono">{formatMoney(p.pricePerMonth)}/mo</td>
                    <td className="py-3 pr-3">
                      <UserStatusBadge status={p.status} />
                    </td>
                    <td className="py-3 text-slate-500 dark:text-slate-400">{p.notes}</td>
                  </tr>
                ))}
                {panels.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No child panels ordered yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

/* ==================== 4. PROFILE, APPEARANCE (LIGHT/DARK + LIQUID GLASS), API KEY & LOGIN HISTORY ==================== */
export const UserProfileSecurityView: React.FC<{
  loginHistory: LoginHistoryItem[];
  onRefresh: () => Promise<void>;
}> = ({ loginHistory, onRefresh }) => {
  const { user, bootstrap, darkMode, liquidGlass, setAppearance, refreshBootstrap, notify } = useApp();
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [languageCode, setLanguageCode] = useState(user?.languageCode ?? 'en');
  const [timezone, setTimezone] = useState(user?.timezone ?? 'UTC');
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(Boolean(user?.twoFactorEnabled));

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

  const [verifyChannel, setVerifyChannel] = useState<'email' | 'sms' | null>(null);
  const [verifyCode, setVerifyCode] = useState('');
  const [previewVerifyHint, setPreviewVerifyHint] = useState('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        '/api/user/profile',
        { method: 'PATCH', body: JSON.stringify({ fullName, phone, languageCode, timezone, twoFactorEnabled }) },
        true,
      );
      await refreshBootstrap();
      notify('Profile updated.', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/user/change-password', { method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) }, true);
      setCurrentPassword('');
      setNewPassword('');
      notify('Password updated successfully.', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Password change failed.', 'error');
    }
  };

  const handleRotateKey = async () => {
    try {
      const res = await apiFetch<{ apiKey: string }>('/api/user/api-key/rotate', { method: 'POST', body: JSON.stringify({ name: 'Primary Key' }) }, true);
      setRevealedKey(res.apiKey);
      await refreshBootstrap();
      notify('New API key generated. Copy it now!', 'success');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to rotate API key.', 'error');
    }
  };

  const handleRequestVerification = async (channel: 'email' | 'sms') => {
    try {
      const res = await apiFetch<{ message: string; previewCode?: string }>(
        '/api/user/verifications/request',
        { method: 'POST', body: JSON.stringify({ channel, target: channel === 'sms' ? phone : user?.email }) },
        true,
      );
      setVerifyChannel(channel);
      setPreviewVerifyHint(res.previewCode || '');
      notify(res.message, 'info');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Verification request failed.', 'error');
    }
  };

  const handleConfirmVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyChannel) return;
    try {
      await apiFetch('/api/user/verifications/verify', { method: 'POST', body: JSON.stringify({ channel: verifyChannel, code: verifyCode }) }, true);
      notify(`${verifyChannel.toUpperCase()} verified successfully!`, 'success');
      setVerifyChannel(null);
      setVerifyCode('');
      setPreviewVerifyHint('');
      await refreshBootstrap();
      await onRefresh();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Verification failed.', 'error');
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 text-sm rounded-[12px] bg-white dark:bg-[#16202C] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500';

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">Profile & Appearance</h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Manage theme, security, and API credentials.
        </p>
      </div>

      {/* Appearance Settings Card (Light/Dark + iOS Liquid Glass Default ON) */}
      <div className="ios-glass-card ios-soft-glow rounded-[16px] p-6 grid grid-cols-1 md:grid-cols-2 gap-5 items-center">
        <div className="space-y-2">
          <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">Theme Mode</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Choose Light or Dark appearance.
          </p>
          <div className="inline-flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                void setAppearance('light', liquidGlass);
                notify('Light theme applied.', 'success');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-[12px] cursor-pointer ${
                !darkMode
                  ? 'ios-glass-btn text-white'
                  : 'ios-glass-btn-secondary'
              }`}
            >
              <Sun className="w-3.5 h-3.5" /> Light Mode
            </button>
            <button
              type="button"
              onClick={() => {
                void setAppearance('dark', liquidGlass);
                notify('Dark theme applied.', 'success');
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-[12px] cursor-pointer ${
                darkMode
                  ? 'ios-glass-btn text-white'
                  : 'ios-glass-btn-secondary'
              }`}
            >
              <Moon className="w-3.5 h-3.5" /> Dark Mode
            </button>
          </div>
        </div>

        <div className="p-4 rounded-[14px] bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              iOS Liquid Glass Effect
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Frosted translucent iPhone card glass ON by default. Toggle OFF anytime for solid high-contrast surfaces.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={liquidGlass}
            onClick={() => {
              const next = !liquidGlass;
              void setAppearance(darkMode ? 'dark' : 'light', next);
              notify(next ? 'Liquid Glass effect enabled.' : 'Clean solid surfaces restored.', 'success');
            }}
            className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
              liquidGlass ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                liquidGlass ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleSaveProfile} className="ios-glass-card ios-soft-glow rounded-[16px] p-6 space-y-4">
          <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">Account Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1">Full Name</label>
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Phone Number</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+8801XXXXXXXXX" className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Language</label>
              <select value={languageCode} onChange={(e) => setLanguageCode(e.target.value)} className={inputCls}>
                {(bootstrap?.languages ?? []).map((l) => (
                  <option key={l.code} value={l.code} className="text-slate-900">
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Timezone</label>
              <input value={timezone} onChange={(e) => setTimezone(e.target.value)} className={inputCls} />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
            <input type="checkbox" checked={twoFactorEnabled} onChange={(e) => setTwoFactorEnabled(e.target.checked)} className="accent-emerald-600" />
            Enable Two-Factor Security Preference
          </label>

          <button type="submit" className="px-5 py-2.5 ios-glass-btn text-white text-xs font-bold rounded-[12px] cursor-pointer">
            Save Profile Settings
          </button>
        </form>

        <div className="space-y-5">
          <div className="ios-glass-card ios-soft-glow rounded-[16px] p-6 space-y-3">
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">Email & SMS Verification</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-[12px] border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold flex items-center gap-1.5"><BrandGlassIcon name="gmail" size="xs" tone="glass" /> Email</div>
                  <div className="text-slate-500 dark:text-slate-400 truncate mt-0.5">{user?.email}</div>
                </div>
                {user?.emailVerified ? (
                  <UserStatusBadge status="verified" />
                ) : (
                  <button type="button" onClick={() => handleRequestVerification('email')} className="px-2.5 py-1 ios-glass-btn text-white rounded-[10px] font-semibold cursor-pointer">
                    Verify
                  </button>
                )}
              </div>

              <div className="p-3 rounded-[12px] border border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold flex items-center gap-1.5"><IosGlassIcon name="phone" size="xs" tone="emerald" /> SMS</div>
                  <div className="text-slate-500 dark:text-slate-400 truncate mt-0.5">{user?.phone || 'Not set'}</div>
                </div>
                {user?.smsVerified ? (
                  <UserStatusBadge status="verified" />
                ) : (
                  <button type="button" onClick={() => handleRequestVerification('sms')} className="px-2.5 py-1 ios-glass-btn text-white rounded-[10px] font-semibold cursor-pointer">
                    Verify
                  </button>
                )}
              </div>
            </div>

            {verifyChannel && (
              <form onSubmit={handleConfirmVerification} className="p-3 rounded-[12px] bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/40 space-y-2 text-xs">
                {previewVerifyHint && (
                  <div>
                    Verification Code: <code className="font-mono font-bold text-emerald-700 dark:text-emerald-300">{previewVerifyHint}</code>
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    required
                    value={verifyCode}
                    onChange={(e) => setVerifyCode(e.target.value)}
                    placeholder="Enter 6-digit code"
                    className="flex-1 px-3 py-1.5 bg-white dark:bg-white/10 border border-emerald-200 dark:border-white/15 rounded-[10px] font-mono"
                  />
                  <button type="submit" className="px-3 py-1.5 ios-glass-btn text-white font-bold rounded-[10px] cursor-pointer">
                    Confirm
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="ios-glass-card ios-soft-glow rounded-[16px] p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold font-display flex items-center gap-2 text-slate-900 dark:text-white">
                <IosGlassIcon name="lock_star" size="sm" tone="emerald" /> API Key Management
              </h2>
              <button type="button" onClick={handleRotateKey} className="px-3 py-1.5 ios-glass-btn text-white text-xs font-bold rounded-[10px] cursor-pointer flex items-center gap-1.5">
                <IosGlassIcon name="refresh" size="xs" surface="dark" /> New Key
              </button>
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Active key: <code className="font-mono bg-slate-100 dark:bg-white/10 px-2 py-1 rounded-lg text-slate-900 dark:text-white">{user?.apiKeyPreview || 'Not generated'}</code>
            </div>
            {revealedKey && (
              <div className="p-3 rounded-[12px] bg-[#0A0F14] text-emerald-300 font-mono text-xs flex items-center justify-between gap-2">
                <span className="truncate">{revealedKey}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(revealedKey);
                    notify('API key copied.', 'success');
                  }}
                  className="px-2 py-1 bg-white/10 rounded-lg text-white shrink-0 cursor-pointer"
                >
                  <IosGlassIcon name="copy" size="xs" surface="dark" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Password & Login History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleChangePassword} className="lg:col-span-4 ios-glass-card ios-soft-glow rounded-[16px] p-6 space-y-3">
          <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">Change Password</h2>
          <div>
            <label className="block text-xs font-semibold mb-1">Current Password</label>
            <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">New Password (min 8 chars)</label>
            <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputCls} />
          </div>
          <button type="submit" className="w-full py-2.5 ios-glass-btn text-white text-xs font-bold rounded-[12px] cursor-pointer">
            Update Password
          </button>
        </form>

        <div className="lg:col-span-8 ios-glass-card ios-soft-glow rounded-[16px] p-6 space-y-3">
          <h2 className="text-base font-bold font-display flex items-center gap-2 text-slate-900 dark:text-white">
            <IosGlassIcon name="shield_check" size="sm" tone="emerald" /> Login History & IP Audit
          </h2>
          <div className="overflow-x-auto max-h-64 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3">Date & Time</th>
                  <th className="py-2 pr-3">IP Address</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Device / Agent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                {loginHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 pr-3 whitespace-nowrap">{new Date(h.createdAt).toLocaleString()}</td>
                    <td className="py-2 pr-3 font-mono">{h.ipAddress}</td>
                    <td className="py-2 pr-3 capitalize">{h.method.replace('_', ' ')}</td>
                    <td className="py-2 pr-3"><UserStatusBadge status={h.status} /></td>
                    <td className="py-2 text-slate-500 dark:text-slate-400 max-w-xs truncate">{h.userAgent || 'Browser'}</td>
                  </tr>
                ))}
                {loginHistory.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">No recent logins logged yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

/* ==================== 5. API DOCUMENTATION VIEW ==================== */
export const UserApiDocsView: React.FC<{ onGoProfile: () => void }> = ({ onGoProfile }) => {
  const { user, notify } = useApp();
  const [docTab, setDocTab] = useState<'endpoints' | 'examples' | 'codes'>('endpoints');
  const baseUrl = `${window.location.origin}/api/v2`;

  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">API Documentation</h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Connect your application or child panel via API v2.</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="ios-glass-card ios-soft-glow rounded-[16px] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <IosGlassIcon name="code" size="md" tone="emerald" />
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400">API Base URL</div>
              <div className="text-sm font-mono font-bold text-slate-900 dark:text-white truncate">{baseUrl}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(baseUrl);
              notify('API Base URL copied.', 'success');
            }}
            className="px-3 py-1.5 ios-glass-btn-secondary rounded-[10px] text-xs font-semibold cursor-pointer shrink-0"
          >
            Copy
          </button>
        </div>

        <div className="ios-glass-card ios-soft-glow rounded-[16px] p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <IosGlassIcon name="lock_star" size="md" tone="sky" />
            <div className="min-w-0">
              <div className="text-xs text-slate-500 dark:text-slate-400">Your API Key</div>
              <div className="text-sm font-mono font-bold text-slate-900 dark:text-white truncate">
                {user?.apiKeyPreview || 'Generate inside Profile'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onGoProfile}
            className="px-3.5 py-1.5 ios-glass-btn text-white rounded-[10px] text-xs font-bold cursor-pointer shrink-0"
          >
            Manage
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200/70 dark:border-white/10">
        {[
          { id: 'endpoints', label: 'Endpoints' },
          { id: 'examples', label: 'Examples' },
          { id: 'codes', label: 'Response Codes' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setDocTab(t.id as 'endpoints' | 'examples' | 'codes')}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer ${
              docTab === t.id
                ? 'border-emerald-600 text-emerald-700 dark:text-emerald-300'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {docTab === 'endpoints' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 ios-glass-card rounded-[16px] p-6">
          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 text-xs font-mono font-bold rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">POST</span>
              <code className="text-sm font-mono font-bold text-slate-900 dark:text-white">/api/v2</code>
            </div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Supported Actions & Parameters</h3>
            <div className="space-y-2 text-xs">
              {[
                ['key', '(required)', 'Your API secret key'],
                ['action', '(required)', 'balance | services | add | status | refill | cancel'],
                ['service', '(for add)', 'Service ID'],
                ['link', '(for add)', 'Target social URL or username'],
                ['quantity', '(for add)', 'Quantity inside min/max bounds'],
                ['runs / interval', '(drip-feed)', 'Optional batch runs & interval in minutes'],
              ].map(([k, req, desc]) => (
                <div key={k} className="grid grid-cols-12 gap-2 py-1.5 border-b border-slate-200/70 dark:border-white/10">
                  <code className="col-span-4 font-mono font-bold text-slate-900 dark:text-white">{k}</code>
                  <span className="col-span-3 text-rose-600 dark:text-rose-400 font-medium">{req}</span>
                  <span className="col-span-5 text-slate-500 dark:text-slate-400">{desc}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Example Request</h3>
            <pre className="p-4 rounded-[12px] bg-[#0A0F14] text-emerald-300 text-xs font-mono overflow-x-auto leading-relaxed">
{`POST ${baseUrl}
Content-Type: application/json

{
  "key": "YOUR_API_KEY",
  "action": "add",
  "service": "1",
  "link": "https://youtube.com/channel/...",
  "quantity": 1000
}`}
            </pre>
            <pre className="p-4 rounded-[12px] bg-[#0A0F14] text-sky-300 text-xs font-mono overflow-x-auto leading-relaxed">
{`// Response:
{
  "order": 100024
}`}
            </pre>
          </div>
        </div>
      )}

      {docTab === 'examples' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { title: 'Check Wallet Balance', body: '{ "key": "YOUR_API_KEY", "action": "balance" }' },
            { title: 'Fetch Services List', body: '{ "key": "YOUR_API_KEY", "action": "services" }' },
            { title: 'Multi-Order Status Poll', body: '{ "key": "YOUR_API_KEY", "action": "status", "orders": "100001,100002" }' },
            { title: 'Request Order Refill', body: '{ "key": "YOUR_API_KEY", "action": "refill", "order": 100001 }' },
          ].map((ex) => (
            <div key={ex.title} className="ios-glass-card rounded-[16px] p-5 space-y-2">
              <div className="text-sm font-bold text-slate-900 dark:text-white">{ex.title}</div>
              <pre className="p-3 rounded-[12px] bg-[#0A0F14] text-emerald-300 text-xs font-mono overflow-x-auto">{ex.body}</pre>
            </div>
          ))}
        </div>
      )}

      {docTab === 'codes' && (
        <div className="ios-glass-card rounded-[16px] p-6">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-4">HTTP / Error Code</th>
                <th className="py-2">Meaning</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
              {[
                ['200 OK', 'Action completed successfully'],
                ['400 Bad Request', 'Invalid action, out-of-bounds quantity, or insufficient wallet funds'],
                ['401 Unauthorized', 'Missing or invalid API key'],
                ['429 Too Many Requests', 'Per-minute API rate limit exceeded'],
              ].map(([c, m]) => (
                <tr key={c}>
                  <td className="py-2.5 pr-4 font-mono font-bold text-emerald-700 dark:text-emerald-300">{c}</td>
                  <td className="py-2.5 text-slate-500 dark:text-slate-400">{m}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </motion.div>
  );
};
