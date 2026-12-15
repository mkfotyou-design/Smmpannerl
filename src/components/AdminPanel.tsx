import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Menu, Plus, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useApp } from '../context/AppContext.tsx';
import { apiFetch, getActiveBearerToken } from '../lib/apiClient.ts';
import { IosGatewayLogo, IosGlassIcon, IosPlatformLogo, type IosIconName } from './IosIcons.tsx';
import { SmmGenBrandMark } from './PublicStorefront.tsx';
import {
  AdminAdvancedView,
  AdminCmsView,
  AdminCronAndTasksView,
  AdminOwnerDatabaseView,
  AdminReportsView,
  AdminWebsiteSettingsView,
  type AdminAdvancedData,
  type AdminCmsData,
  type AdminOwnerSecurityData,
  type AdminReportsData,
} from './AdminSubModules.tsx';
import { UserStatusBadge } from './UserSubViews.tsx';
import type {
  AdminTaskItem,
  BankAccountItem,
  Category,
  ChildPanelItem,
  CronJobItem,
  CronLogItem,
  DepositItem,
  LoginHistoryItem,
  OrderItem,
  PaymentGatewayItem,
  ServiceItem,
  TicketItem,
  TicketMessageItem,
  TransactionItem,
} from '../types/smm.ts';

type AdminTab =
  | 'overview'
  | 'users'
  | 'orders'
  | 'services'
  | 'providers'
  | 'finance'
  | 'child-panels'
  | 'tickets'
  | 'cron'
  | 'reports'
  | 'website'
  | 'cms'
  | 'owner-db'
  | 'advanced';

interface AdminUserRow {
  id: number;
  username: string;
  email: string;
  fullName: string;
  phone?: string;
  role: string;
  status: string;
  balance: string;
  spent: string;
  discountRate: string;
  referralCode: string;
  referralEarnings: string;
  createdAt: string;
}

interface ProviderRow {
  id: number;
  name: string;
  apiUrl: string;
  apiKeyMasked: string;
  hasApiSecret?: boolean;
  apiSecretMasked?: string;
  balance: string;
  currency: string;
  status: string;
  markupType?: 'percent' | 'fixed' | string;
  markupValue?: string;
  minProfitMargin?: string;
  autoSyncRates?: boolean;
  priority?: number;
  lastSyncAt: string | null;
  lastError: string | null;
  syncedServicesCount?: number;
  publishedServicesCount?: number;
}

interface ProviderServiceRow {
  id: number;
  externalServiceId: string;
  name: string;
  categoryName: string;
  rate: string;
  minOrder: number;
  maxOrder: number;
}

interface AdminPanelProps {
  onBackToUser: () => void;
}

const inputCls =
  'px-3.5 py-2 text-xs rounded-[12px] bg-slate-50 dark:bg-[#16202C] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-500 transition-colors';

const primaryBtnCls =
  'ios-glass-btn text-white font-semibold rounded-[12px] cursor-pointer';

const modalCardCls =
  'ios-glass-card ios-soft-glow rounded-[16px] shadow-2xl border border-slate-200 dark:border-white/15';

export const AdminPanel: React.FC<AdminPanelProps> = ({ onBackToUser }) => {
  const { user, formatMoney, notify, refreshBootstrap, darkMode, toggleDarkMode, logout } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // Overview analytics
  const [chartDays, setChartDays] = useState<7 | 30>(30);
  const [dashboard, setDashboard] = useState<{
    totalUsers: number;
    totalOrders: number;
    totalRevenue: string;
    totalProfit: string;
    statusCounts: Record<string, number>;
    pendingDeposits: number;
    openTickets: number;
    recentActivities: Array<{ id: number; action: string; details: string; username: string | null; createdAt: string }>;
    chartSeries: Array<{ day: string; orders: number; revenue: string; profit: string }>;
    periodRevenue?: { today_revenue: string; week_revenue: string; month_revenue: string };
  } | null>(null);

  // Reports
  const [reports, setReports] = useState<AdminReportsData | null>(null);

  // Users
  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [balanceModalUser, setBalanceModalUser] = useState<AdminUserRow | null>(null);
  const [balanceDelta, setBalanceDelta] = useState('25');
  const [balanceReason, setBalanceReason] = useState('Manual wallet credit');
  const [inspectUser, setInspectUser] = useState<{
    user: AdminUserRow;
    orders: OrderItem[];
    transactions: TransactionItem[];
    loginHistory?: LoginHistoryItem[];
    serviceOverrides?: Array<{ serviceId: number; customRatePer1000: string | null; isHidden: boolean }>;
  } | null>(null);
  const [overrideServiceId, setOverrideServiceId] = useState('');
  const [overrideCustomRate, setOverrideCustomRate] = useState('');
  const [overrideHidden, setOverrideHidden] = useState(false);

  // Orders & Refills
  const [adminOrders, setAdminOrders] = useState<OrderItem[]>([]);
  const [refills, setRefills] = useState<Array<{ id: number; orderNumber: number; username: string; status: string; createdAt: string }>>([]);
  const [orderFilter, setOrderFilter] = useState('all');
  const [orderModeFilter, setOrderModeFilter] = useState('all');
  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);
  const [orderLogsModal, setOrderLogsModal] = useState<{
    orderNumber: number;
    logs: Array<{ id: number; action: string; previousStatus: string; newStatus: string; details: string; createdAt: string }>;
  } | null>(null);
  const [manualOrderOpen, setManualOrderOpen] = useState(false);
  const [manualUserId, setManualUserId] = useState('');
  const [manualServiceId, setManualServiceId] = useState('');
  const [manualLink, setManualLink] = useState('');
  const [manualQty, setManualQty] = useState('1000');

  // Services & Categories
  const [cats, setCats] = useState<Category[]>([]);
  const [svcs, setSvcs] = useState<ServiceItem[]>([]);
  const [selectedSvcIds, setSelectedSvcIds] = useState<number[]>([]);
  const [newCatName, setNewCatName] = useState('');
  const [newCatPlatform, setNewCatPlatform] = useState('Instagram');
  const [importJsonOpen, setImportJsonOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [svcModalOpen, setSvcModalOpen] = useState(false);
  const [svcForm, setSvcForm] = useState({
    id: 0,
    categoryId: 0,
    providerId: 0,
    fallbackProviderId: 0,
    externalServiceId: '',
    name: '',
    description: '',
    ratePer1000: '2.50',
    providerRatePer1000: '1.20',
    pricingMode: 'auto' as 'auto' | 'manual_override',
    markupType: 'percent' as 'percent' | 'fixed',
    markupValue: '50',
    minProfit: '0',
    priority: '1',
    minQuantity: '50',
    maxQuantity: '100000',
    avgTime: '15 minutes',
    refillEnabled: true,
    cancelEnabled: true,
    dripfeedEnabled: true,
  });

  // Providers
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [providerLogs, setProviderLogs] = useState<Array<{ id: number; action: string; status: string; errorMessage: string | null; createdAt: string }>>([]);
  const [provName, setProvName] = useState('');
  const [provUrl, setProvUrl] = useState('');
  const [provKey, setProvKey] = useState('');
  const [provSecret, setProvSecret] = useState('');
  const [provMarkupType, setProvMarkupType] = useState<'percent' | 'fixed'>('percent');
  const [provMarkup, setProvMarkup] = useState('50');
  const [provMinProfit, setProvMinProfit] = useState('0');
  const [provPriority, setProvPriority] = useState('1');
  const [provAutoSync, setProvAutoSync] = useState(true);
  const [provSyncMarkup, setProvSyncMarkup] = useState('50');
  const [syncingProvId, setSyncingProvId] = useState<number | null>(null);
  const [editProvForm, setEditProvForm] = useState<{
    id: number;
    name: string;
    apiUrl: string;
    apiKey: string;
    apiSecret: string;
    currency: string;
    status: 'active' | 'inactive';
    markupType: 'percent' | 'fixed';
    markupValue: string;
    minProfitMargin: string;
    autoSyncRates: boolean;
    priority: string;
  } | null>(null);
  const [savingProv, setSavingProv] = useState(false);
  const [importProviderId, setImportProviderId] = useState<number | null>(null);
  const [importCatalog, setImportCatalog] = useState<ProviderServiceRow[]>([]);
  const [importSelectedExtIds, setImportSelectedExtIds] = useState<string[]>([]);
  const [importCategoryId, setImportCategoryId] = useState<number>(0);
  const [importMarkup, setImportMarkup] = useState('50');

  // Finance & Bank Accounts
  const [finance, setFinance] = useState<{
    gateways: PaymentGatewayItem[];
    deposits: DepositItem[];
    payments: Array<{ id: number; username: string; gatewayCode: string; externalTxnId: string; amount: string; status: string; createdAt: string }>;
    transactions: TransactionItem[];
    bankAccounts?: BankAccountItem[];
    coupons?: Array<{
      id: number;
      code: string;
      type: string;
      value: string;
      minDeposit: string;
      maxUses: number;
      usedCount: number;
      isActive?: boolean;
      expiresAt?: string | null;
      createdAt?: string;
    }>;
    gatewayStats?: {
      totalPayments: number;
      successfulPayments: number;
      pendingPayments: number;
      failedPayments: number;
      totalApprovedVolume: string;
    };
  } | null>(null);
  const [gatewayModalOpen, setGatewayModalOpen] = useState(false);
  const [gwForm, setGwForm] = useState({
    id: 0,
    code: '',
    name: '',
    displayName: '',
    logoUrl: '',
    currency: 'USD',
    type: 'manual' as 'manual' | 'automatic',
    adapter: 'manual',
    minAmount: '1',
    maxAmount: '10000',
    feePercent: '0',
    bonusPercent: '0',
    instructions: '',
    isActive: true,
    apiBaseUrl: '',
    apiKey: '',
    apiSecret: '',
    merchantId: '',
    createInvoiceUrl: '',
    verifyUrl: '',
    statusCheckUrl: '',
    callbackWebhookUrl: '',
    successUrl: '',
    cancelUrl: '',
    webhookSecret: '',
    receiverNumber: '',
    walletType: '',
    extraConfigJson: '',
    autoSettle: false,
    hasApiKey: false,
    apiKeyMasked: '',
    hasApiSecret: false,
    apiSecretMasked: '',
    hasWebhookSecret: false,
    webhookSecretMasked: '',
  });
  const [savingGw, setSavingGw] = useState(false);
  const [rejectModalDeposit, setRejectModalDeposit] = useState<DepositItem | null>(null);
  const [rejectReasonText, setRejectReasonText] = useState('Transaction ID (TrxID) did not match merchant statement.');
  const [receiptModalUrl, setReceiptModalUrl] = useState<string | null>(null);
  const [bankName, setBankName] = useState('');
  const [bankAccName, setBankAccName] = useState('');
  const [bankAccNum, setBankAccNum] = useState('');
  const [bankBranch, setBankBranch] = useState('');
  const [bankRouting, setBankRouting] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoType, setPromoType] = useState<'bonus_credit' | 'percent_discount'>('bonus_credit');
  const [promoValue, setPromoValue] = useState('10');
  const [promoMinDeposit, setPromoMinDeposit] = useState('0');
  const [promoMaxUses, setPromoMaxUses] = useState('100');
  const [promoExpiresAt, setPromoExpiresAt] = useState('');

  // Child Panels
  const [adminChildPanels, setAdminChildPanels] = useState<ChildPanelItem[]>([]);

  // Tickets
  const [adminTickets, setAdminTickets] = useState<TicketItem[]>([]);
  const [activeAdminTicket, setActiveAdminTicket] = useState<{ ticket: TicketItem; messages: TicketMessageItem[] } | null>(null);
  const [adminReplyText, setAdminReplyText] = useState('');
  const [adminReplyStatus, setAdminReplyStatus] = useState('answered');

  // Cron & Tasks
  const [cronJobs, setCronJobs] = useState<CronJobItem[]>([]);
  const [cronLogs, setCronLogs] = useState<CronLogItem[]>([]);
  const [adminTasks, setAdminTasks] = useState<AdminTaskItem[]>([]);

  // CMS, Owner Security & Advanced
  const [cmsData, setCmsData] = useState<AdminCmsData | null>(null);
  const [advData, setAdvData] = useState<AdminAdvancedData | null>(null);
  const [ownerSecurityData, setOwnerSecurityData] = useState<AdminOwnerSecurityData | null>(null);

  const loadAllAdminData = useCallback(async () => {
    setRefreshing(true);
    try {
      const [
        dashRes,
        repRes,
        usersRes,
        ordersRes,
        catRes,
        provRes,
        finRes,
        cpRes,
        tktRes,
        cronRes,
        taskRes,
        cmsRes,
        advRes,
        ownerSecRes,
      ] = await Promise.all([
        apiFetch<NonNullable<typeof dashboard>>(`/api/admin/dashboard?days=${chartDays}`, {}, true),
        apiFetch<AdminReportsData>('/api/admin/reports', {}, true),
        apiFetch<{ users: AdminUserRow[] }>('/api/admin/users', {}, true),
        apiFetch<{ orders: OrderItem[]; refills: typeof refills }>('/api/admin/orders', {}, true),
        apiFetch<{ categories: Category[]; services: ServiceItem[] }>('/api/admin/catalog', {}, true),
        apiFetch<{ providers: ProviderRow[]; logs: typeof providerLogs }>('/api/admin/providers', {}, true),
        apiFetch<NonNullable<typeof finance>>('/api/admin/finance', {}, true),
        apiFetch<{ childPanels: ChildPanelItem[] }>('/api/admin/child-panels', {}, true),
        apiFetch<{ tickets: TicketItem[] }>('/api/admin/tickets', {}, true),
        apiFetch<{ jobs: CronJobItem[]; logs: CronLogItem[] }>('/api/admin/cron-jobs', {}, true),
        apiFetch<{ tasks: AdminTaskItem[] }>('/api/admin/tasks', {}, true),
        apiFetch<AdminCmsData>('/api/admin/cms', {}, true),
        apiFetch<AdminAdvancedData>('/api/admin/advanced', {}, true),
        apiFetch<AdminOwnerSecurityData>('/api/admin/owner-security', {}, true),
      ]);
      setDashboard(dashRes);
      setReports(repRes);
      setAdminUsers(usersRes.users);
      setAdminOrders(ordersRes.orders);
      setRefills(ordersRes.refills);
      setCats(catRes.categories);
      setSvcs(catRes.services);
      if (catRes.categories[0] && svcForm.categoryId === 0) {
        setSvcForm((prev) => ({ ...prev, categoryId: catRes.categories[0].id }));
      }
      if (catRes.categories[0] && importCategoryId === 0) {
        setImportCategoryId(catRes.categories[0].id);
      }
      setProviders(provRes.providers);
      setProviderLogs(provRes.logs);
      setFinance(finRes);
      setAdminChildPanels(cpRes.childPanels);
      setAdminTickets(tktRes.tickets);
      setCronJobs(cronRes.jobs);
      setCronLogs(cronRes.logs);
      setAdminTasks(taskRes.tasks);
      setCmsData(cmsRes);
      setAdvData(advRes);
      setOwnerSecurityData(ownerSecRes);
    } catch (err) {
      console.error('Failed to load admin console:', err);
    } finally {
      setRefreshing(false);
    }
  }, [chartDays, importCategoryId, svcForm.categoryId]);

  useEffect(() => {
    loadAllAdminData();
  }, [loadAllAdminData]);

  const navItems: Array<{ id: AdminTab; label: string; icon: IosIconName; badge?: number }> = [
    { id: 'overview', label: 'Dashboard', icon: 'dashboard' },
    { id: 'users', label: 'Users', icon: 'users_group' },
    { id: 'orders', label: 'Orders', icon: 'briefcase' },
    { id: 'services', label: 'Services', icon: 'layers' },
    { id: 'providers', label: 'Providers', icon: 'cube' },
    { id: 'finance', label: 'Payments', icon: 'dollar', badge: dashboard?.pendingDeposits || undefined },
    { id: 'child-panels', label: 'Child Panels', icon: 'monitor' },
    { id: 'tickets', label: 'Tickets', icon: 'chats', badge: dashboard?.openTickets || undefined },
    { id: 'cron', label: 'Cron & Tasks', icon: 'stopwatch' },
    { id: 'reports', label: 'Reports', icon: 'bar_chart' },
    { id: 'website', label: 'Settings', icon: 'globe' },
    { id: 'cms', label: 'Blog & CMS', icon: 'blog' },
    { id: 'owner-db', label: 'Owner & Database', icon: 'shield_check' },
    { id: 'advanced', label: 'Appearance & Logs', icon: 'sliders' },
  ];

  const handleAdjustBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!balanceModalUser) return;
    try {
      await apiFetch(
        `/api/admin/users/${balanceModalUser.id}/adjust-balance`,
        { method: 'POST', body: JSON.stringify({ amount: Number(balanceDelta), reason: balanceReason }) },
        true,
      );
      notify('User balance updated.', 'success');
      setBalanceModalUser(null);
      await Promise.all([loadAllAdminData(), refreshBootstrap()]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Adjustment failed.', 'error');
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const body = {
        categoryId: svcForm.categoryId,
        providerId: svcForm.providerId || null,
        fallbackProviderId: svcForm.fallbackProviderId || null,
        externalServiceId: svcForm.externalServiceId || null,
        name: svcForm.name,
        description: svcForm.description,
        ratePer1000: Number(svcForm.ratePer1000),
        providerRatePer1000: Number(svcForm.providerRatePer1000),
        pricingMode: svcForm.pricingMode,
        markupType: svcForm.markupType,
        markupValue: Number(svcForm.markupValue || 0),
        minProfit: Number(svcForm.minProfit || 0),
        priority: Number(svcForm.priority || 1),
        minQuantity: Number(svcForm.minQuantity),
        maxQuantity: Number(svcForm.maxQuantity),
        avgTime: svcForm.avgTime,
        refillEnabled: svcForm.refillEnabled,
        cancelEnabled: svcForm.cancelEnabled,
        dripfeedEnabled: svcForm.dripfeedEnabled,
      };
      if (svcForm.id > 0) {
        await apiFetch(`/api/admin/services/${svcForm.id}`, { method: 'PATCH', body: JSON.stringify(body) }, true);
      } else {
        await apiFetch('/api/admin/services', { method: 'POST', body: JSON.stringify(body) }, true);
      }
      setSvcModalOpen(false);
      notify('Service saved.', 'success');
      await Promise.all([loadAllAdminData(), refreshBootstrap()]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to save service.', 'error');
    }
  };

  const handleBulkServices = async (action: string, value?: number) => {
    if (selectedSvcIds.length === 0) return;
    try {
      await apiFetch('/api/admin/services/bulk', { method: 'POST', body: JSON.stringify({ ids: selectedSvcIds, action, value }) }, true);
      setSelectedSvcIds([]);
      notify('Bulk service update applied.', 'success');
      await Promise.all([loadAllAdminData(), refreshBootstrap()]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Bulk update failed.', 'error');
    }
  };

  const openProviderImport = async (providerId: number) => {
    try {
      const res = await apiFetch<{ services: ProviderServiceRow[] }>(`/api/admin/providers/${providerId}/services`, {}, true);
      setImportCatalog(res.services);
      setImportProviderId(providerId);
      setImportSelectedExtIds([]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to load provider services.', 'error');
    }
  };

  const handleExportServicesJson = async () => {
    try {
      const token = await getActiveBearerToken();
      const res = await fetch('/api/admin/services/export', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `services-export-${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Services JSON exported.', 'success');
    } catch {
      notify('Export failed.', 'error');
    }
  };

  const revChart = useMemo(() => {
    const series = dashboard?.chartSeries ?? [];
    const svgW = 560;
    const svgH = 190;
    const padX = 28;
    const padY = 20;
    const maxVal = Math.max(10, ...series.map((d) => Number(d.revenue) || 0));
    const pts = series.map((d, i) => {
      const x = padX + (i * (svgW - padX * 2)) / Math.max(1, series.length - 1);
      const y = svgH - padY - ((Number(d.revenue) || 0) / maxVal) * (svgH - padY * 2);
      return { x, y, day: d.day, rev: Number(d.revenue) || 0, profit: Number(d.profit) || 0 };
    });
    const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
    const areaPath =
      pts.length > 0 ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${svgH - padY} L ${padX} ${svgH - padY} Z` : '';
    return { svgW, svgH, padX, padY, pts, linePath, areaPath };
  }, [dashboard]);

  const handleLogoutClick = async () => {
    await logout();
    setMobileOpen(false);
  };

  const renderSidebar = (isMobile: boolean) => (
    <>
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5">
          <SmmGenBrandMark size="sm" surface="dark" />
          <div>
            <div className="text-sm font-bold font-display tracking-tight text-white leading-none">family Smm</div>
            <div className="text-[10px] font-semibold text-emerald-300 flex items-center gap-1.5 mt-0.5">
              <IosGlassIcon name="crown" size="xs" surface="dark" />
              <span>Owner Console</span>
            </div>
          </div>
        </div>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="w-8 h-8 rounded-[10px] bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Admin Identity Strip */}
      {user && (
        <div className="mx-3.5 mt-3.5 p-3 rounded-[12px] bg-white/[0.06] border border-white/10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-[10px] bg-emerald-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
            {user.username.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">@{user.username}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">{user.role}</div>
          </div>
        </div>
      )}

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-1">
        {navItems.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs sm:text-sm font-medium rounded-[10px] transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
                <span className="flex items-center gap-2.5 min-w-0">
                  <IosGlassIcon name={item.icon} size="xs" surface="dark" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="px-2 py-0.5 text-[10px] font-bold rounded-[8px] bg-amber-400 text-slate-950 shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-white/10 space-y-2 shrink-0">
          <button
            type="button"
            onClick={onBackToUser}
            className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-slate-200 bg-white/10 hover:bg-white/15 rounded-[10px] cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Return to User Panel
          </button>
          <button
            type="button"
            onClick={handleLogoutClick}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-rose-200 bg-rose-500/15 hover:bg-rose-500/25 rounded-[10px] cursor-pointer transition-colors"
          >
            <IosGlassIcon name="logout" size="xs" surface="dark" />
            Logout
          </button>
        </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0A0F14] text-slate-900 dark:text-slate-100 flex">
      {/* Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 smm-cosmic-sidebar text-white shrink-0 sticky top-0 h-screen shadow-xl">
        {renderSidebar(false)}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              initial={{ x: -290 }}
              animate={{ x: 0 }}
              exit={{ x: -290 }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              className="relative w-72 max-w-[85vw] smm-cosmic-sidebar text-white h-full flex flex-col z-10 shadow-2xl"
            >
              {renderSidebar(true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 ios-glass-header border-b border-slate-200 dark:border-white/10 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-[10px] hover:bg-slate-200/60 dark:hover:bg-white/10 text-slate-900 dark:text-white cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 truncate">
              Admin <span aria-hidden="true">/</span>{' '}
              <span className="font-bold text-slate-900 dark:text-white">
                {navItems.find((n) => n.id === tab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={loadAllAdminData}
              className="ios-glass-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-[10px] text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <IosGlassIcon
                name="refresh"
                size="xs"
                tone="emerald"
                imgClassName={refreshing ? 'animate-spin' : ''}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              title={darkMode ? 'Light mode' : 'Dark mode'}
              className="p-1.5 cursor-pointer hover:scale-105 transition-transform"
            >
              <IosGlassIcon
                name={darkMode ? 'sun' : 'moon'}
                alt={darkMode ? 'Light mode' : 'Dark mode'}
                size="sm"
                tone={darkMode ? 'amber' : 'emerald'}
              />
            </button>

            <button
              type="button"
              onClick={onBackToUser}
              className="ios-glass-btn-secondary hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-[10px] text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              User View
            </button>

            <button
              type="button"
              onClick={handleLogoutClick}
              title="Logout"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-[10px] bg-rose-500/10 text-rose-600 dark:text-rose-400 hover:bg-rose-500/20 cursor-pointer transition-colors"
            >
              <IosGlassIcon name="logout" size="xs" tone="rose" />
              <span className="hidden md:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* Smooth iOS Shimmer Loader */}
          {tab === 'overview' && !dashboard && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="ios-glass-card ios-soft-glow rounded-[14px] p-5 h-24 ios-skeleton" />
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 ios-glass-card ios-soft-glow rounded-[14px] h-72 ios-skeleton" />
                <div className="lg:col-span-5 ios-glass-card ios-soft-glow rounded-[14px] h-72 ios-skeleton" />
              </div>
            </div>
          )}

          {/* 1. OVERVIEW */}
          {tab === 'overview' && dashboard && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 flex items-center gap-4">
                  <IosGlassIcon name="users_group" size="lg" tone="emerald" />
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Users</div>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                      {dashboard.totalUsers}
                    </div>
                  </div>
                </div>
                <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 flex items-center gap-4">
                  <IosGlassIcon name="briefcase" size="lg" tone="sky" />
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Orders</div>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                      {dashboard.totalOrders}
                    </div>
                  </div>
                </div>
                <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 flex items-center gap-4">
                  <IosGlassIcon name="dollar" size="lg" tone="amber" />
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Revenue</div>
                    <div className="text-2xl font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                      {formatMoney(dashboard.totalRevenue, 2)}
                    </div>
                  </div>
                </div>
                <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 flex items-center gap-4">
                  <IosGlassIcon name="bar_chart" size="lg" tone="emerald" />
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Profit</div>
                    <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                      {formatMoney(dashboard.totalProfit, 2)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Period Revenue + Order Status Strip */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-4 ios-glass-card ios-soft-glow rounded-[14px] p-4 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Today</div>
                    <div className="text-sm font-bold font-mono text-emerald-600 dark:text-emerald-400">
                      {formatMoney(dashboard.periodRevenue?.today_revenue ?? 0, 2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Last 7D</div>
                    <div className="text-sm font-bold font-mono text-slate-900 dark:text-white">
                      {formatMoney(dashboard.periodRevenue?.week_revenue ?? 0, 2)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Last 30D</div>
                    <div className="text-sm font-bold font-mono text-slate-900 dark:text-white">
                      {formatMoney(dashboard.periodRevenue?.month_revenue ?? 0, 2)}
                    </div>
                  </div>
                </div>
                <div className="lg:col-span-8 grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {['pending', 'processing', 'in_progress', 'completed', 'partial', 'canceled'].map((st) => (
                    <div key={st} className="ios-glass-card ios-soft-glow rounded-[12px] p-3 text-center">
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                        {st.replace(/_/g, ' ')}
                      </div>
                      <div className="text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums">
                        {dashboard.statusCounts[st] ?? 0}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Emerald Revenue Overview SVG Chart */}
                <div className="lg:col-span-7 ios-glass-card ios-soft-glow rounded-[14px] p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900 dark:text-white font-display">Revenue Overview</h3>
                    <div className="flex items-center gap-1 bg-slate-100 dark:bg-[#16202C] border border-slate-200 dark:border-white/10 rounded-[10px] p-1">
                      <button
                        type="button"
                        onClick={() => setChartDays(7)}
                        className={`px-3 py-1 text-xs font-semibold rounded-[8px] cursor-pointer transition-all ${
                          chartDays === 7
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Last 7 Days
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartDays(30)}
                        className={`px-3 py-1 text-xs font-semibold rounded-[8px] cursor-pointer transition-all ${
                          chartDays === 30
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        Last 30 Days
                      </button>
                    </div>
                  </div>
                  {revChart.pts.length === 0 ? (
                    <div className="h-48 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-white/[0.03] rounded-[12px] border border-dashed border-slate-200 dark:border-white/10">
                      Orders placed will populate live daily revenue curves automatically.
                    </div>
                  ) : (
                    <svg viewBox={`0 0 ${revChart.svgW} ${revChart.svgH + 20}`} className="w-full h-52">
                      <defs>
                        <linearGradient id="adminRevFillEmerald" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#059669" stopOpacity="0.32" />
                          <stop offset="100%" stopColor="#059669" stopOpacity="0.02" />
                        </linearGradient>
                      </defs>
                      {[0.25, 0.5, 0.75, 1].map((g) => {
                        const gy = revChart.svgH - revChart.padY - g * (revChart.svgH - revChart.padY * 2);
                        return (
                          <line
                            key={g}
                            x1={revChart.padX}
                            y1={gy}
                            x2={revChart.svgW - revChart.padX}
                            y2={gy}
                            stroke={darkMode ? 'rgba(255,255,255,0.08)' : '#E2E8F0'}
                            strokeDasharray="3 3"
                          />
                        );
                      })}
                      <path d={revChart.areaPath} fill="url(#adminRevFillEmerald)" />
                      <path
                        d={revChart.linePath}
                        fill="none"
                        stroke="#059669"
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {revChart.pts.map((p, idx) => (
                        <g key={p.day}>
                          <circle cx={p.x} cy={p.y} r="4" fill="#FFFFFF" stroke="#059669" strokeWidth="2.2" />
                          {(revChart.pts.length <= 10 || idx % 4 === 0 || idx === revChart.pts.length - 1) && (
                            <text
                              x={p.x}
                              y={revChart.svgH + 14}
                              textAnchor="middle"
                              fontSize="10"
                              fill={darkMode ? '#94A3B8' : '#64748B'}
                            >
                              {p.day.slice(5)}
                            </text>
                          )}
                        </g>
                      ))}
                    </svg>
                  )}
                </div>

                {/* Recent Activities */}
                <div className="lg:col-span-5 ios-glass-card ios-soft-glow rounded-[14px] p-6 space-y-3">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white font-display">Recent Activities</h3>
                  <div className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-60 overflow-y-auto text-xs">
                    {dashboard.recentActivities.map((act) => (
                      <div key={act.id} className="py-2.5 space-y-0.5">
                        <div className="font-bold text-slate-900 dark:text-white capitalize">
                          {act.action.replace(/_/g, ' ')} {act.username ? `· @${act.username}` : ''}
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">{act.details}</div>
                        <div className="text-[11px] text-slate-400">{new Date(act.createdAt).toLocaleString()}</div>
                      </div>
                    ))}
                    {dashboard.recentActivities.length === 0 && (
                      <p className="py-8 text-center text-slate-500 dark:text-slate-400">
                        No recent platform activity logged yet.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* 2. USER MANAGEMENT & CUSTOM CLIENT RATES */}
          {tab === 'users' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
              <div className="flex flex-wrap justify-between items-center gap-3">
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search username, email, or phone..."
                  className={`${inputCls} w-full sm:w-80 bg-white/85 dark:bg-white/5`}
                />
              </div>
              <div className="ios-glass-card ios-soft-glow rounded-[14px] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 font-semibold">
                        <th className="py-3.5 px-4">User</th>
                        <th className="py-3.5 px-4">Role</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Balance</th>
                        <th className="py-3.5 px-4 text-right">Discount %</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                      {adminUsers
                        .filter(
                          (u) =>
                            !userSearch.trim() ||
                            u.username.toLowerCase().includes(userSearch.toLowerCase()) ||
                            u.email.toLowerCase().includes(userSearch.toLowerCase()) ||
                            (u.phone && u.phone.includes(userSearch)),
                        )
                        .map((u) => (
                          <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-900 dark:text-white">@{u.username}</div>
                              <div className="text-slate-500 dark:text-slate-400">
                                {u.email} {u.phone ? `· ${u.phone}` : ''}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              {u.role === 'super_admin' || (ownerSecurityData?.ownerEmail && u.email.trim().toLowerCase() === ownerSecurityData.ownerEmail) ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gradient-to-r from-amber-500/20 to-orange-500/20 border border-amber-400/40 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                                  <IosGlassIcon name="crown" size="xs" tone="amber" />
                                  Owner Admin
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 text-[11px] font-semibold">
                                  Member
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <UserStatusBadge status={u.status} />
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              {formatMoney(u.balance, 2)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <input
                                type="number"
                                min={0}
                                max={90}
                                defaultValue={u.discountRate}
                                onBlur={async (e) => {
                                  if (e.target.value !== u.discountRate) {
                                    try {
                                      await apiFetch(
                                        `/api/admin/users/${u.id}`,
                                        { method: 'PATCH', body: JSON.stringify({ discountRate: e.target.value }) },
                                        true,
                                      );
                                      notify(`Updated VIP discount for @${u.username}.`, 'success');
                                      await loadAllAdminData();
                                    } catch (err: unknown) {
                                      notify(err instanceof Error ? err.message : 'Failed to update discount.', 'error');
                                    }
                                  }
                                }}
                                className="w-16 px-2 py-1 text-right font-mono bg-slate-100/80 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-[10px] text-slate-900 dark:text-white"
                              />
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setBalanceModalUser(u)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold rounded-[10px] hover:bg-emerald-500/20 cursor-pointer"
                                >
                                  <IosGlassIcon name="dollar" size="xs" tone="emerald" />
                                  Balance
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const hist = await apiFetch<NonNullable<typeof inspectUser>>(
                                        `/api/admin/users/${u.id}/history`,
                                        {},
                                        true,
                                      );
                                      setInspectUser({ ...hist, user: u });
                                      setOverrideServiceId(String(svcs[0]?.id ?? ''));
                                    } catch (err: unknown) {
                                      notify(err instanceof Error ? err.message : 'Failed to load user history.', 'error');
                                    }
                                  }}
                                  className="ios-glass-btn-secondary px-2.5 py-1.5 rounded-[10px] text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                                >
                                  Inspect & Rates
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const nextStatus = u.status === 'active' ? 'banned' : 'active';
                                      await apiFetch(`/api/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) }, true);
                                      await loadAllAdminData();
                                    } catch (err: unknown) {
                                      notify(err instanceof Error ? err.message : 'Failed to update user status.', 'error');
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 pl-1 pr-2.5 py-1 border border-rose-500/30 text-rose-600 dark:text-rose-400 rounded-[10px] hover:bg-rose-500/10 cursor-pointer"
                                >
                                  <IosGlassIcon name="cancel" size="xs" tone="rose" className="w-5 h-5 rounded-md" imgClassName="w-3 h-3" />
                                  {u.status === 'active' ? 'Ban' : 'Unban'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {balanceModalUser && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-md p-4">
                  <form onSubmit={handleAdjustBalance} className={`${modalCardCls} max-w-md w-full p-6 space-y-4`}>
                    <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                      Adjust Balance for @{balanceModalUser.username}
                    </h3>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Amount (negative to deduct)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        required
                        value={balanceDelta}
                        onChange={(e) => setBalanceDelta(e.target.value)}
                        className={`${inputCls} w-full font-mono text-sm`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Audit Reason
                      </label>
                      <input
                        type="text"
                        required
                        value={balanceReason}
                        onChange={(e) => setBalanceReason(e.target.value)}
                        className={`${inputCls} w-full text-sm`}
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setBalanceModalUser(null)}
                        className="px-4 py-2 text-xs border border-slate-200 dark:border-white/15 rounded-[10px] text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button type="submit" className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
                        Apply Adjustment
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {inspectUser && (
                <div
                  className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-md p-4"
                  onClick={() => setInspectUser(null)}
                >
                  <div
                    className={`${modalCardCls} max-w-3xl w-full p-6 space-y-5 max-h-[88vh] overflow-y-auto`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex justify-between items-center border-b border-slate-200/70 dark:border-white/10 pb-3">
                      <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                        @{inspectUser.user.username} — Client History & Custom Pricing
                      </h3>
                      <button type="button" onClick={() => setInspectUser(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="p-4 rounded-[12px] bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-3 text-xs">
                      <div className="font-bold text-slate-900 dark:text-white">
                        Client-Specific Service Rate / Visibility Override
                      </div>
                      <div className="flex flex-wrap gap-2 items-center">
                        <select
                          value={overrideServiceId}
                          onChange={(e) => setOverrideServiceId(e.target.value)}
                          className={`${inputCls} flex-1 min-w-[180px]`}
                        >
                          {svcs.map((s) => (
                            <option key={s.id} value={String(s.id)} className="text-slate-900">
                              #{s.id} · {s.name} (${s.ratePer1000})
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          step="0.0001"
                          value={overrideCustomRate}
                          onChange={(e) => setOverrideCustomRate(e.target.value)}
                          placeholder="Custom $/1k (blank=default)"
                          className={`${inputCls} w-44 font-mono`}
                        />
                        <label className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                          <input type="checkbox" checked={overrideHidden} onChange={(e) => setOverrideHidden(e.target.checked)} />
                          Hide Service
                        </label>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(
                                `/api/admin/users/${inspectUser.user.id}/service-overrides`,
                                {
                                  method: 'PUT',
                                  body: JSON.stringify({
                                    serviceId: Number(overrideServiceId),
                                    customRatePer1000: overrideCustomRate || undefined,
                                    isHidden: overrideHidden,
                                  }),
                                },
                                true,
                              );
                              notify('Client service override saved.', 'success');
                              const hist = await apiFetch<NonNullable<typeof inspectUser>>(
                                `/api/admin/users/${inspectUser.user.id}/history`,
                                {},
                                true,
                              );
                              setInspectUser({ ...hist, user: inspectUser.user });
                            } catch (err: unknown) {
                              notify(err instanceof Error ? err.message : 'Failed to save override.', 'error');
                            }
                          }}
                          className={`px-3.5 py-2 text-xs ${primaryBtnCls}`}
                        >
                          Save Override
                        </button>
                      </div>
                      {(inspectUser.serviceOverrides?.length ?? 0) > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {inspectUser.serviceOverrides?.map((ov) => (
                            <span
                              key={ov.serviceId}
                              className="px-2.5 py-1 bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 rounded-[10px] font-mono text-slate-800 dark:text-slate-200"
                            >
                              Service #{ov.serviceId}: {ov.isHidden ? 'HIDDEN' : `$${ov.customRatePer1000}/1k`}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="space-y-2">
                        <div className="font-bold text-slate-900 dark:text-white">Orders ({inspectUser.orders.length})</div>
                        <div className="border border-slate-200/80 dark:border-white/10 rounded-[12px] divide-y divide-slate-200/70 dark:divide-white/10 max-h-44 overflow-y-auto">
                          {inspectUser.orders.map((o) => (
                            <div key={o.id} className="p-2.5 flex justify-between text-slate-700 dark:text-slate-200">
                              <span className="truncate pr-2">
                                #{o.orderNumber} · {o.serviceName}
                              </span>
                              <span className="font-mono shrink-0">
                                {o.status} · {formatMoney(o.charge, 2)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="font-bold text-slate-900 dark:text-white">
                          Transactions ({inspectUser.transactions.length})
                        </div>
                        <div className="border border-slate-200/80 dark:border-white/10 rounded-[12px] divide-y divide-slate-200/70 dark:divide-white/10 max-h-44 overflow-y-auto">
                          {inspectUser.transactions.map((t) => (
                            <div key={t.id} className="p-2.5 flex justify-between text-slate-700 dark:text-slate-200">
                              <span className="truncate pr-2">{t.description}</span>
                              <span className="font-mono shrink-0">{formatMoney(t.amount, 2)}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* 3. ORDER MANAGEMENT */}
          {tab === 'orders' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  <div className="flex flex-wrap gap-1 p-1 ios-glass-card ios-soft-glow rounded-[12px]">
                    {['all', 'pending', 'processing', 'in_progress', 'completed', 'partial', 'canceled'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setOrderFilter(st)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-[8px] capitalize cursor-pointer transition-all ${
                          orderFilter === st
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {st.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                  <select
                    value={orderModeFilter}
                    onChange={(e) => setOrderModeFilter(e.target.value)}
                    className={`${inputCls} rounded-[10px]`}
                  >
                    <option value="all" className="text-slate-900">All Modes</option>
                    <option value="single" className="text-slate-900">Single</option>
                    <option value="mass" className="text-slate-900">Mass</option>
                    <option value="dripfeed" className="text-slate-900">Drip-Feed</option>
                    <option value="subscription" className="text-slate-900">Subscription</option>
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setManualOrderOpen(true)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs ${primaryBtnCls}`}
                >
                  <Plus className="w-3.5 h-3.5" /> Create Manual Order
                </button>
              </div>

              {selectedOrderIds.length > 0 && (
                <div className="ios-glass-card ios-soft-glow border-emerald-500/30 rounded-[12px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {selectedOrderIds.length} orders selected
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {['processing', 'in_progress', 'completed', 'canceled'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          try {
                            await apiFetch('/api/admin/orders/bulk', { method: 'POST', body: JSON.stringify({ ids: selectedOrderIds, status: st }) }, true);
                            setSelectedOrderIds([]);
                            notify(`Bulk updated orders to ${st}.`, 'success');
                            await loadAllAdminData();
                          } catch (err: unknown) {
                            notify(err instanceof Error ? err.message : 'Bulk order update failed.', 'error');
                          }
                        }}
                        className="ios-glass-btn-secondary px-3 py-1 text-emerald-700 dark:text-emerald-300 font-semibold rounded-[10px] capitalize cursor-pointer"
                      >
                        Set {st.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="ios-glass-card ios-soft-glow rounded-[14px] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 font-semibold">
                        <th className="py-3.5 px-3 w-8"></th>
                        <th className="py-3.5 px-3">Order</th>
                        <th className="py-3.5 px-3">User</th>
                        <th className="py-3.5 px-3">Service & Link</th>
                        <th className="py-3.5 px-3 text-right">Qty / Charge</th>
                        <th className="py-3.5 px-3">Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                      {adminOrders
                        .filter(
                          (o) =>
                            (orderFilter === 'all' || o.status === orderFilter) &&
                            (orderModeFilter === 'all' || o.orderMode === orderModeFilter),
                        )
                        .map((o) => (
                          <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                            <td className="py-3 px-3">
                              <input
                                type="checkbox"
                                checked={selectedOrderIds.includes(o.id)}
                                onChange={(e) =>
                                  setSelectedOrderIds((prev) =>
                                    e.target.checked ? [...prev, o.id] : prev.filter((id) => id !== o.id),
                                  )
                                }
                              />
                            </td>
                            <td className="py-3 px-3 font-mono font-bold text-slate-900 dark:text-white">
                              #{o.orderNumber}
                              <div className="text-[10px] font-sans uppercase text-slate-400">{o.orderMode}</div>
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-800 dark:text-slate-200">@{o.username}</td>
                            <td className="py-3 px-3 max-w-xs">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">{o.serviceName}</div>
                              <div className="text-slate-500 dark:text-slate-400 truncate">{o.link}</div>
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              <div className="text-slate-700 dark:text-slate-300">{o.quantity}</div>
                              <div className="text-emerald-600 dark:text-emerald-400 font-bold">
                                {formatMoney(o.charge, 2)}
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <select
                                value={o.status}
                                onChange={async (e) => {
                                  const next = e.target.value;
                                  const remains = next === 'partial' ? Math.max(1, Math.floor(o.quantity / 2)) : undefined;
                                  try {
                                    await apiFetch(
                                      `/api/admin/orders/${o.id}/status`,
                                      { method: 'PATCH', body: JSON.stringify({ status: next, remains }) },
                                      true,
                                    );
                                    notify(`Order #${o.orderNumber} updated to ${next}.`, 'success');
                                    await loadAllAdminData();
                                  } catch (err: unknown) {
                                    notify(err instanceof Error ? err.message : 'Status update failed.', 'error');
                                  }
                                }}
                                className="px-2.5 py-1.5 rounded-[10px] bg-slate-100/90 dark:bg-white/10 border border-slate-200/70 dark:border-white/10 text-slate-800 dark:text-white text-xs"
                              >
                                {['pending', 'processing', 'in_progress', 'completed', 'partial', 'canceled'].map((s) => (
                                  <option key={s} value={s} className="text-slate-900">
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex gap-1.5">
                                {o.orderMode === 'subscription' && o.subscriptionStatus !== 'canceled' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const act = o.subscriptionStatus === 'paused' ? 'resume' : 'pause';
                                        await apiFetch(
                                          `/api/admin/orders/${o.id}/subscription`,
                                          { method: 'POST', body: JSON.stringify({ action: act }) },
                                          true,
                                        );
                                        await loadAllAdminData();
                                      } catch (err: unknown) {
                                        notify(err instanceof Error ? err.message : 'Subscription action failed.', 'error');
                                      }
                                    }}
                                    className="px-2 py-1 border border-amber-500/30 text-amber-600 dark:text-amber-400 rounded-[10px] cursor-pointer inline-flex items-center gap-1"
                                  >
                                    <IosGlassIcon
                                      name={o.subscriptionStatus === 'paused' ? 'zap' : 'stopwatch'}
                                      size="xs"
                                      tone="amber"
                                    />
                                    <span>{o.subscriptionStatus === 'paused' ? 'Resume' : 'Pause'}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const res = await apiFetch<{ logs: NonNullable<typeof orderLogsModal>['logs'] }>(
                                        `/api/admin/orders/${o.id}/logs`,
                                        {},
                                        true,
                                      );
                                      setOrderLogsModal({ orderNumber: o.orderNumber, logs: res.logs });
                                    } catch (err: unknown) {
                                      notify(err instanceof Error ? err.message : 'Failed to load logs.', 'error');
                                    }
                                  }}
                                  className="ios-glass-btn-secondary px-2.5 py-1 rounded-[10px] text-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                  Logs
                                </button>
                                {o.externalOrderId && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await apiFetch(`/api/admin/orders/${o.id}/sync-provider`, { method: 'POST' }, true);
                                        notify('Synced status from provider.', 'success');
                                        await loadAllAdminData();
                                      } catch (err: unknown) {
                                        notify(err instanceof Error ? err.message : 'Sync failed.', 'error');
                                      }
                                    }}
                                    className="ios-glass-btn-secondary px-2.5 py-1 rounded-[10px] text-slate-700 dark:text-slate-200 cursor-pointer"
                                  >
                                    Sync
                                  </button>
                                )}
                                {o.status !== 'canceled' && o.status !== 'refunded' && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        await apiFetch(
                                          `/api/admin/orders/${o.id}/status`,
                                          { method: 'PATCH', body: JSON.stringify({ status: 'canceled' }) },
                                          true,
                                        );
                                        notify(`Order #${o.orderNumber} refunded.`, 'success');
                                        await loadAllAdminData();
                                      } catch (err: unknown) {
                                        notify(err instanceof Error ? err.message : 'Refund failed.', 'error');
                                      }
                                    }}
                                    className="px-2.5 py-1 border border-rose-500/30 text-rose-600 dark:text-rose-400 rounded-[10px] hover:bg-rose-500/10 cursor-pointer"
                                  >
                                    Refund
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Refill Queue */}
              <div className="ios-glass-card ios-soft-glow rounded-[14px] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">Refill Requests Queue</h3>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
                  {refills.map((r) => (
                    <div key={r.id} className="p-3.5 flex items-center justify-between gap-4">
                      <div className="text-slate-800 dark:text-slate-200">
                        Order #{r.orderNumber} · @{r.username} · <UserStatusBadge status={r.status} />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/refills/${r.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'completed' }) }, true);
                              await loadAllAdminData();
                            } catch (err: unknown) {
                              notify(err instanceof Error ? err.message : 'Failed to complete refill.', 'error');
                            }
                          }}
                          className={`px-3 py-1.5 text-xs ${primaryBtnCls}`}
                        >
                          Complete
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/refills/${r.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'rejected' }) }, true);
                              await loadAllAdminData();
                            } catch (err: unknown) {
                              notify(err instanceof Error ? err.message : 'Failed to reject refill.', 'error');
                            }
                          }}
                          className="px-3 py-1.5 border border-rose-500/30 text-rose-600 dark:text-rose-400 rounded-[10px] cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                  {refills.length === 0 && (
                    <div className="p-6 text-center text-slate-500 dark:text-slate-400">No refill requests queued.</div>
                  )}
                </div>
              </div>

              {orderLogsModal && (
                <div
                  className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-4"
                  onClick={() => setOrderLogsModal(null)}
                >
                  <div className={`${modalCardCls} max-w-lg w-full p-6 space-y-3`} onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-between items-center">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        Order #{orderLogsModal.orderNumber} Audit Logs
                      </h3>
                      <button type="button" onClick={() => setOrderLogsModal(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    <div className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-72 overflow-y-auto text-xs">
                      {orderLogsModal.logs.map((l) => (
                        <div key={l.id} className="py-2.5">
                          <div className="font-bold capitalize text-slate-900 dark:text-white">
                            {l.action.replace(/_/g, ' ')}
                          </div>
                          <div className="text-slate-500 dark:text-slate-400">{l.details}</div>
                          <div className="text-[11px] text-slate-400">{new Date(l.createdAt).toLocaleString()}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {manualOrderOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-md p-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await apiFetch(
                          '/api/admin/orders/manual',
                          {
                            method: 'POST',
                            body: JSON.stringify({
                              userId: Number(manualUserId),
                              serviceId: Number(manualServiceId),
                              link: manualLink,
                              quantity: Number(manualQty),
                            }),
                          },
                          true,
                        );
                        setManualOrderOpen(false);
                        notify('Manual order created.', 'success');
                        await loadAllAdminData();
                      } catch (err: unknown) {
                        notify(err instanceof Error ? err.message : 'Manual order failed.', 'error');
                      }
                    }}
                    className={`${modalCardCls} max-w-md w-full p-6 space-y-3`}
                  >
                    <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">Create Manual Order</h3>
                    <select
                      required
                      value={manualUserId}
                      onChange={(e) => setManualUserId(e.target.value)}
                      className={`${inputCls} w-full`}
                    >
                      <option value="" className="text-slate-900">Select User</option>
                      {adminUsers.map((u) => (
                        <option key={u.id} value={u.id} className="text-slate-900">
                          @{u.username} (${u.balance})
                        </option>
                      ))}
                    </select>
                    <select
                      required
                      value={manualServiceId}
                      onChange={(e) => setManualServiceId(e.target.value)}
                      className={`${inputCls} w-full`}
                    >
                      <option value="" className="text-slate-900">Select Service</option>
                      {svcs.map((s) => (
                        <option key={s.id} value={s.id} className="text-slate-900">
                          #{s.id} {s.name}
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      value={manualLink}
                      onChange={(e) => setManualLink(e.target.value)}
                      placeholder="https://..."
                      className={`${inputCls} w-full`}
                    />
                    <input
                      required
                      type="number"
                      value={manualQty}
                      onChange={(e) => setManualQty(e.target.value)}
                      placeholder="Quantity"
                      className={`${inputCls} w-full font-mono`}
                    />
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setManualOrderOpen(false)}
                        className="px-4 py-2 text-xs border border-slate-200 dark:border-white/15 rounded-[10px] text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button type="submit" className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
                        Place Order
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </motion.div>
          )}

          {/* 4. SERVICES & CATEGORIES */}
          {tab === 'services' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-4">
                <h3 className="text-sm font-bold font-display text-slate-900 dark:text-white">
                  Categories ({cats.length})
                </h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiFetch(
                        '/api/admin/categories',
                        { method: 'POST', body: JSON.stringify({ name: newCatName, platform: newCatPlatform }) },
                        true,
                      );
                      setNewCatName('');
                      notify('Category created.', 'success');
                      await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                    } catch (err: unknown) {
                      notify(err instanceof Error ? err.message : 'Failed to create category.', 'error');
                    }
                  }}
                  className="flex flex-wrap gap-2"
                >
                  <input
                    required
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="New Category Name"
                    className={`${inputCls} flex-1 min-w-[200px]`}
                  />
                  <input
                    required
                    value={newCatPlatform}
                    onChange={(e) => setNewCatPlatform(e.target.value)}
                    placeholder="Platform (YouTube, TikTok...)"
                    className={`${inputCls} w-44`}
                  />
                  <button type="submit" className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
                    Add Category
                  </button>
                </form>
                <div className="flex flex-wrap gap-2">
                  {cats.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-[10px] bg-slate-100/90 dark:bg-white/10 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-800 dark:text-slate-100"
                    >
                      <IosPlatformLogo platform={c.platform} size="xs" />
                      <span>{c.name} ({c.platform})</span>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiFetch(`/api/admin/categories/${c.id}`, { method: 'DELETE' }, true);
                            await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                          } catch (err: unknown) {
                            notify(err instanceof Error ? err.message : 'Failed to delete category.', 'error');
                          }
                        }}
                        className="text-rose-500 hover:text-rose-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="ios-glass-card ios-soft-glow rounded-[14px] overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                      Services ({svcs.length})
                    </h3>
                    {selectedSvcIds.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 ml-2">
                        <button
                          type="button"
                          onClick={() => handleBulkServices('activate')}
                          className="px-2.5 py-1 text-xs bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 rounded-[10px] cursor-pointer"
                        >
                          Enable ({selectedSvcIds.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBulkServices('deactivate')}
                          className="px-2.5 py-1 text-xs bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-slate-300 rounded-[10px] cursor-pointer"
                        >
                          Disable
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBulkServices('markup_percent', 10)}
                          className={`px-2.5 py-1 text-xs ${primaryBtnCls}`}
                        >
                          +10% Rate
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBulkServices('delete')}
                          className="px-2.5 py-1 text-xs bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 rounded-[10px] cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportServicesJson}
                      className="ios-glass-btn-secondary inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-[10px] text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                    >
                      <IosGlassIcon name="download" size="xs" tone="emerald" /> Export JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => setImportJsonOpen(true)}
                      className="ios-glass-btn-secondary inline-flex items-center gap-1.5 pl-1.5 pr-3 py-1 rounded-[10px] text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                    >
                      <IosGlassIcon name="upload" size="xs" tone="sky" /> Import JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSvcForm({
                          id: 0,
                          categoryId: cats[0]?.id ?? 0,
                          providerId: 0,
                          fallbackProviderId: 0,
                          externalServiceId: '',
                          name: '',
                          description: '',
                          ratePer1000: '2.50',
                          providerRatePer1000: '1.20',
                          pricingMode: 'auto',
                          markupType: 'percent',
                          markupValue: '50',
                          minProfit: '0',
                          priority: '1',
                          minQuantity: '50',
                          maxQuantity: '100000',
                          avgTime: '15 minutes',
                          refillEnabled: true,
                          cancelEnabled: true,
                          dripfeedEnabled: true,
                        });
                        setSvcModalOpen(true);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs ${primaryBtnCls}`}
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Service
                    </button>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 font-semibold">
                        <th className="py-3.5 px-4 w-8"></th>
                        <th className="py-3.5 px-4">ID & Name</th>
                        <th className="py-3.5 px-4 text-right">Retail / Cost</th>
                        <th className="py-3.5 px-4">Visibility</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                      {svcs.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                          <td className="py-3 px-4">
                            <input
                              type="checkbox"
                              checked={selectedSvcIds.includes(s.id)}
                              onChange={(e) =>
                                setSelectedSvcIds((prev) =>
                                  e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id),
                                )
                              }
                            />
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2.5">
                              <IosPlatformLogo
                                platform={cats.find((c) => c.id === s.categoryId)?.platform || s.name}
                                size="sm"
                              />
                              <div>
                                <div className="font-bold text-slate-900 dark:text-white">
                                  #{s.id} · {s.name}
                                </div>
                                <div className="text-slate-500 dark:text-slate-400">
                                  {s.minQuantity} – {s.maxQuantity} · {s.avgTime}
                                  {s.providerName
                                    ? ` · Provider: ${s.providerName}`
                                    : s.providerId
                                      ? ` · Primary Prov #${s.providerId}`
                                      : ''}
                                  {s.fallbackProviderId ? ` · Fallback #${s.fallbackProviderId}` : ''}
                                  {` · ${s.pricingMode === 'manual_override' ? 'Manual Rate' : `Auto (${s.markupValue || 50}${s.markupType === 'fixed' ? '$' : '%'})`}`}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono">
                            <div className="font-bold text-emerald-600 dark:text-emerald-400">${s.ratePer1000}</div>
                            <div className="text-slate-500 dark:text-slate-400">Cost: ${s.providerRatePer1000}</div>
                          </td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch(
                                    `/api/admin/services/${s.id}`,
                                    { method: 'PATCH', body: JSON.stringify({ isActive: !s.isActive }) },
                                    true,
                                  );
                                  await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                                } catch (err: unknown) {
                                  notify(err instanceof Error ? err.message : 'Failed to toggle service.', 'error');
                                }
                              }}
                              className={`px-2.5 py-1 rounded-[10px] border cursor-pointer font-semibold ${
                                s.isActive
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                  : 'bg-slate-200/70 dark:bg-white/10 text-slate-500 dark:text-slate-400 border-transparent'
                              }`}
                            >
                              {s.isActive ? 'Active' : 'Hidden'}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiFetch(`/api/admin/services/${s.id}/duplicate`, { method: 'POST' }, true);
                                    notify('Service duplicated (initially hidden).', 'success');
                                    await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                                  } catch (err: unknown) {
                                    notify(err instanceof Error ? err.message : 'Failed to duplicate service.', 'error');
                                  }
                                }}
                                title="Duplicate Service"
                                className="cursor-pointer hover:scale-105 transition-transform"
                              >
                                <IosGlassIcon name="copy" size="xs" tone="slate" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSvcForm({
                                    id: s.id,
                                    categoryId: s.categoryId,
                                    providerId: s.providerId ?? 0,
                                    fallbackProviderId: s.fallbackProviderId ?? 0,
                                    externalServiceId: s.externalServiceId ?? '',
                                    name: s.name,
                                    description: s.description,
                                    ratePer1000: s.ratePer1000,
                                    providerRatePer1000: s.providerRatePer1000 ?? '0',
                                    pricingMode: s.pricingMode === 'manual_override' ? 'manual_override' : 'auto',
                                    markupType: s.markupType === 'fixed' ? 'fixed' : 'percent',
                                    markupValue: s.markupValue ?? '50',
                                    minProfit: s.minProfit ?? '0',
                                    priority: String(s.priority ?? 1),
                                    minQuantity: String(s.minQuantity),
                                    maxQuantity: String(s.maxQuantity),
                                    avgTime: s.avgTime,
                                    refillEnabled: s.refillEnabled,
                                    cancelEnabled: s.cancelEnabled,
                                    dripfeedEnabled: s.dripfeedEnabled,
                                  });
                                  setSvcModalOpen(true);
                                }}
                                className="ios-glass-btn-secondary px-2.5 py-1 rounded-[10px] text-slate-700 dark:text-slate-200 cursor-pointer font-semibold"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiFetch(`/api/admin/services/${s.id}`, { method: 'DELETE' }, true);
                                    await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                                  } catch (err: unknown) {
                                    notify(err instanceof Error ? err.message : 'Failed to delete service.', 'error');
                                  }
                                }}
                                title="Delete Service"
                                className="cursor-pointer hover:scale-105 transition-transform"
                              >
                                <IosGlassIcon name="trash" size="xs" tone="rose" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {svcModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-md p-4">
                  <form
                    onSubmit={handleSaveService}
                    className={`${modalCardCls} max-w-lg w-full p-6 space-y-3 max-h-[90vh] overflow-y-auto`}
                  >
                    <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                      {svcForm.id ? 'Edit Service' : 'Add New Service'}
                    </h3>
                    <select
                      value={svcForm.categoryId}
                      onChange={(e) => setSvcForm({ ...svcForm, categoryId: Number(e.target.value) })}
                      className={`${inputCls} w-full`}
                    >
                      {cats.map((c) => (
                        <option key={c.id} value={c.id} className="text-slate-900">
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <input
                      required
                      value={svcForm.name}
                      onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })}
                      placeholder="Service Name"
                      className={`${inputCls} w-full`}
                    />
                    <textarea
                      rows={2}
                      value={svcForm.description}
                      onChange={(e) => setSvcForm({ ...svcForm, description: e.target.value })}
                      placeholder="Description"
                      className={`${inputCls} w-full`}
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Retail Rate / 1k</label>
                        <input
                          required
                          type="number"
                          step="0.0001"
                          value={svcForm.ratePer1000}
                          onChange={(e) => setSvcForm({ ...svcForm, ratePer1000: e.target.value })}
                          placeholder="Retail Rate / 1k"
                          className={`${inputCls} w-full font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Provider Cost / 1k</label>
                        <input
                          required
                          type="number"
                          step="0.0001"
                          value={svcForm.providerRatePer1000}
                          onChange={(e) => setSvcForm({ ...svcForm, providerRatePer1000: e.target.value })}
                          placeholder="Provider Cost / 1k"
                          className={`${inputCls} w-full font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Min Quantity</label>
                        <input
                          required
                          type="number"
                          value={svcForm.minQuantity}
                          onChange={(e) => setSvcForm({ ...svcForm, minQuantity: e.target.value })}
                          placeholder="Min Qty"
                          className={`${inputCls} w-full font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Max Quantity</label>
                        <input
                          required
                          type="number"
                          value={svcForm.maxQuantity}
                          onChange={(e) => setSvcForm({ ...svcForm, maxQuantity: e.target.value })}
                          placeholder="Max Qty"
                          className={`${inputCls} w-full font-mono`}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Pricing Mode</label>
                        <select
                          value={svcForm.pricingMode}
                          onChange={(e) => setSvcForm({ ...svcForm, pricingMode: e.target.value === 'manual_override' ? 'manual_override' : 'auto' })}
                          className={`${inputCls} w-full`}
                        >
                          <option value="auto" className="text-slate-900">Auto Sync</option>
                          <option value="manual_override" className="text-slate-900">Manual Fixed</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Markup Type</label>
                        <select
                          value={svcForm.markupType}
                          onChange={(e) => setSvcForm({ ...svcForm, markupType: e.target.value === 'fixed' ? 'fixed' : 'percent' })}
                          className={`${inputCls} w-full`}
                        >
                          <option value="percent" className="text-slate-900">% Percent</option>
                          <option value="fixed" className="text-slate-900">$ Fixed</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Markup Val</label>
                        <input
                          type="number"
                          step="0.0001"
                          value={svcForm.markupValue}
                          onChange={(e) => setSvcForm({ ...svcForm, markupValue: e.target.value })}
                          className={`${inputCls} w-full font-mono`}
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Min Profit / Priority</label>
                        <div className="grid grid-cols-2 gap-1">
                          <input
                            type="number"
                            step="0.0001"
                            value={svcForm.minProfit}
                            onChange={(e) => setSvcForm({ ...svcForm, minProfit: e.target.value })}
                            placeholder="0.00"
                            title="Minimum profit per 1k"
                            className={`${inputCls} w-full font-mono`}
                          />
                          <input
                            type="number"
                            min={1}
                            value={svcForm.priority}
                            onChange={(e) => setSvcForm({ ...svcForm, priority: e.target.value })}
                            placeholder="P1"
                            title="Provider Routing Priority"
                            className={`${inputCls} w-full font-mono`}
                          />
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select
                        value={svcForm.providerId}
                        onChange={(e) => setSvcForm({ ...svcForm, providerId: Number(e.target.value) })}
                        className={inputCls}
                      >
                        <option value={0} className="text-slate-900">Primary Provider: Manual</option>
                        {providers.map((p) => (
                          <option key={p.id} value={p.id} className="text-slate-900">
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={svcForm.fallbackProviderId}
                        onChange={(e) => setSvcForm({ ...svcForm, fallbackProviderId: Number(e.target.value) })}
                        className={inputCls}
                      >
                        <option value={0} className="text-slate-900">Fallback Provider: None</option>
                        {providers.map((p) => (
                          <option key={p.id} value={p.id} className="text-slate-900">
                            Fallback: {p.name}
                          </option>
                        ))}
                      </select>
                      <input
                        value={svcForm.externalServiceId}
                        onChange={(e) => setSvcForm({ ...svcForm, externalServiceId: e.target.value })}
                        placeholder="Ext Service ID"
                        className={`${inputCls} font-mono`}
                      />
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs pt-1 text-slate-700 dark:text-slate-200">
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={svcForm.refillEnabled}
                          onChange={(e) => setSvcForm({ ...svcForm, refillEnabled: e.target.checked })}
                        />{' '}
                        Refill
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={svcForm.cancelEnabled}
                          onChange={(e) => setSvcForm({ ...svcForm, cancelEnabled: e.target.checked })}
                        />{' '}
                        Cancel
                      </label>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={svcForm.dripfeedEnabled}
                          onChange={(e) => setSvcForm({ ...svcForm, dripfeedEnabled: e.target.checked })}
                        />{' '}
                        Drip-Feed
                      </label>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setSvcModalOpen(false)}
                        className="px-4 py-2 text-xs border border-slate-200 dark:border-white/15 rounded-[10px] text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button type="submit" className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
                        Save Service
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {importJsonOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-md p-4">
                  <div className={`${modalCardCls} max-w-lg w-full p-6 space-y-3`}>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">Import Services JSON</h3>
                    <textarea
                      rows={7}
                      value={importJsonText}
                      onChange={(e) => setImportJsonText(e.target.value)}
                      placeholder='{"services":[{"categoryId":1,"name":"IG Followers","ratePer1000":"1.50","minQuantity":100,"maxQuantity":10000}]}'
                      className={`${inputCls} w-full font-mono`}
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setImportJsonOpen(false)}
                        className="px-4 py-2 text-xs border border-slate-200 dark:border-white/15 rounded-[10px] text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const parsed = JSON.parse(importJsonText);
                            const arr = Array.isArray(parsed) ? parsed : parsed.services;
                            const res = await apiFetch<{ imported: number }>(
                              '/api/admin/services/import-json',
                              { method: 'POST', body: JSON.stringify({ services: arr }) },
                              true,
                            );
                            notify(`Imported ${res.imported} services.`, 'success');
                            setImportJsonOpen(false);
                            setImportJsonText('');
                            await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                          } catch (err: unknown) {
                            notify(err instanceof Error ? err.message : 'Invalid JSON payload.', 'error');
                          }
                        }}
                        className={`px-4 py-2 text-xs ${primaryBtnCls}`}
                      >
                        Import Services
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* 5. PROVIDERS */}
          {tab === 'providers' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const res = await apiFetch<{
                      provider: ProviderRow;
                      syncSummary?: { syncedCount: number; publishedCount: number; updatedCount: number; syncError?: string };
                    }>(
                      '/api/admin/providers',
                      {
                        method: 'POST',
                        body: JSON.stringify({
                          name: provName,
                          apiUrl: provUrl,
                          apiKey: provKey,
                          apiSecret: provSecret,
                          markupType: provMarkupType,
                          markupValue: Number(provMarkup || 50),
                          minProfitMargin: Number(provMinProfit || 0),
                          priority: Number(provPriority || 1),
                          autoSyncServices: provAutoSync,
                        }),
                      },
                      true,
                    );
                    setProvName('');
                    setProvUrl('');
                    setProvKey('');
                    setProvSecret('');
                    if (res.syncSummary && !res.syncSummary.syncError) {
                      notify(
                        `Provider added & auto-published ${res.syncSummary.syncedCount} services (${provMarkup || 50}${provMarkupType === 'fixed' ? '$' : '%'} markup).`,
                        'success',
                      );
                    } else if (res.syncSummary?.syncError) {
                      notify(`Provider saved, auto-sync notice: ${res.syncSummary.syncError}`, 'info');
                    } else {
                      notify('API provider added.', 'success');
                    }
                    await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                  } catch (err: unknown) {
                    notify(err instanceof Error ? err.message : 'Failed to add provider.', 'error');
                  }
                }}
                className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold font-display text-slate-900 dark:text-white">
                      Connect SMM Provider
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Auto-imports provider services with markup and minimum profit floor.
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 px-3 py-1 rounded-[10px]">
                    50% default (+$0.005 / $0.01)
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <input
                    required
                    value={provName}
                    onChange={(e) => setProvName(e.target.value)}
                    placeholder="Provider Name"
                    className={inputCls}
                  />
                  <input
                    required
                    value={provUrl}
                    onChange={(e) => setProvUrl(e.target.value)}
                    placeholder="https://provider.com/api/v2"
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    required
                    type="password"
                    value={provKey}
                    onChange={(e) => setProvKey(e.target.value)}
                    placeholder="Provider API Key"
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    type="password"
                    value={provSecret}
                    onChange={(e) => setProvSecret(e.target.value)}
                    placeholder="API Secret (optional)"
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <select
                    value={provMarkupType}
                    onChange={(e) => setProvMarkupType(e.target.value === 'fixed' ? 'fixed' : 'percent')}
                    className={inputCls}
                  >
                    <option value="percent" className="text-slate-900">Markup: Percentage (%)</option>
                    <option value="fixed" className="text-slate-900">Markup: Fixed ($ / 1k)</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    step="0.0001"
                    value={provMarkup}
                    onChange={(e) => setProvMarkup(e.target.value)}
                    placeholder={provMarkupType === 'fixed' ? 'Fixed +$ / 1k' : 'Markup % (50)'}
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.0001"
                    value={provMinProfit}
                    onChange={(e) => setProvMinProfit(e.target.value)}
                    placeholder="Min Profit ($ / 1k)"
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    type="number"
                    min={1}
                    value={provPriority}
                    onChange={(e) => setProvPriority(e.target.value)}
                    placeholder="Priority (1)"
                    className={`${inputCls} font-mono`}
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={provAutoSync}
                      onChange={(e) => setProvAutoSync(e.target.checked)}
                      className="accent-emerald-600"
                    />
                    Auto-sync & publish all services immediately (+{provMarkup || 50}{provMarkupType === 'fixed' ? '$' : '%'})
                  </label>
                  <button type="submit" className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
                    Save & Auto-Sync Provider
                  </button>
                </div>
              </form>

              <div className="ios-glass-card ios-soft-glow rounded-[14px] overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                    Connected Providers ({providers.length})
                  </h3>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Override Sync Markup %:</span>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={provSyncMarkup}
                      onChange={(e) => setProvSyncMarkup(e.target.value)}
                      className={`${inputCls} w-20 font-mono py-1`}
                    />
                  </div>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
                  {providers.map((p) => (
                    <div key={p.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                          <span>{p.name}</span>
                          <span className="font-mono text-emerald-600 dark:text-emerald-400">
                            ${p.balance} {p.currency}
                          </span>
                          <span className="px-2 py-0.5 text-[10px] font-semibold rounded-[8px] bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            P{p.priority ?? 1} · +{p.markupValue ?? '50'}{p.markupType === 'fixed' ? '$' : '%'}
                          </span>
                          <span className="px-2 py-0.5 text-[10px] font-semibold rounded-[8px] bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                            {p.publishedServicesCount ?? 0} Live / {p.syncedServicesCount ?? 0} Synced
                          </span>
                        </div>
                        <div className="text-slate-500 dark:text-slate-400 font-mono">
                          {p.apiUrl} · Key: {p.apiKeyMasked}
                          {p.hasApiSecret ? ` · Secret: ${p.apiSecretMasked}` : ''}
                        </div>
                        {p.lastError && <div className="text-rose-500 mt-0.5">{p.lastError}</div>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setEditProvForm({
                              id: p.id,
                              name: p.name,
                              apiUrl: p.apiUrl,
                              apiKey: '',
                              apiSecret: '',
                              currency: p.currency || 'USD',
                              status: p.status === 'inactive' ? 'inactive' : 'active',
                              markupType: p.markupType === 'fixed' ? 'fixed' : 'percent',
                              markupValue: String(p.markupValue ?? '50'),
                              minProfitMargin: String(p.minProfitMargin ?? '0'),
                              autoSyncRates: p.autoSyncRates !== false,
                              priority: String(p.priority ?? 1),
                            })
                          }
                          className="ios-glass-btn-secondary px-2.5 py-1.5 rounded-[10px] text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await apiFetch<{ latencyMs: number; balance: number; currency: string }>(
                                `/api/admin/providers/${p.id}/test`,
                                { method: 'POST' },
                                true,
                              );
                              notify(`Connected (${res.latencyMs}ms)! Balance: ${res.balance} ${res.currency}`, 'success');
                              await loadAllAdminData();
                            } catch (err: unknown) {
                              notify(err instanceof Error ? err.message : 'Test failed.', 'error');
                            }
                          }}
                          className="ios-glass-btn-secondary pl-1.5 pr-2.5 py-1 rounded-[10px] text-slate-700 dark:text-slate-200 cursor-pointer inline-flex items-center gap-1.5"
                        >
                          <IosGlassIcon name="pulse" size="xs" tone="emerald" /> Test
                        </button>
                        <button
                          type="button"
                          disabled={syncingProvId === p.id}
                          onClick={async () => {
                            setSyncingProvId(p.id);
                            try {
                              const res = await apiFetch<{
                                syncedCount: number;
                                publishedCount?: number;
                                updatedCount?: number;
                              }>(
                                `/api/admin/providers/${p.id}/sync-services`,
                                {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    markupType: p.markupType === 'fixed' ? 'fixed' : 'percent',
                                    markupValue: Number(p.markupValue ?? provSyncMarkup ?? 50),
                                    minProfitMargin: Number(p.minProfitMargin ?? 0),
                                    autoPublish: true,
                                  }),
                                },
                                true,
                              );
                              notify(
                                `Synced ${res.syncedCount} services (${res.publishedCount ?? 0} new, ${res.updatedCount ?? 0} updated).`,
                                'success',
                              );
                              await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                            } catch (err: unknown) {
                              notify(err instanceof Error ? err.message : 'Sync failed.', 'error');
                            } finally {
                              setSyncingProvId(null);
                            }
                          }}
                          className={`px-3 py-1.5 text-xs disabled:opacity-50 ${primaryBtnCls}`}
                        >
                          {syncingProvId === p.id
                            ? 'Syncing...'
                            : `Sync & Publish (+${p.markupValue ?? provSyncMarkup}${p.markupType === 'fixed' ? '$' : '%'})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => openProviderImport(p.id)}
                          className="px-2.5 py-1.5 border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold rounded-[10px] cursor-pointer"
                        >
                          Manual Pick
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/providers/${p.id}`, { method: 'DELETE' }, true);
                              await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                            } catch (err: unknown) {
                              notify(err instanceof Error ? err.message : 'Failed to delete provider.', 'error');
                            }
                          }}
                          title="Delete Provider"
                          className="cursor-pointer hover:scale-105 transition-transform"
                        >
                          <IosGlassIcon name="trash" size="xs" tone="rose" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {providers.length === 0 && (
                    <div className="p-8 text-center text-slate-500 dark:text-slate-400">
                      No external providers configured yet.
                    </div>
                  )}
                </div>
              </div>

              {/* Edit Provider Modal */}
              {editProvForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-md p-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSavingProv(true);
                      try {
                        await apiFetch(
                          `/api/admin/providers/${editProvForm.id}`,
                          {
                            method: 'PATCH',
                            body: JSON.stringify({
                              name: editProvForm.name,
                              apiUrl: editProvForm.apiUrl,
                              apiKey: editProvForm.apiKey || undefined,
                              apiSecret: editProvForm.apiSecret || undefined,
                              currency: editProvForm.currency,
                              status: editProvForm.status,
                              markupType: editProvForm.markupType,
                              markupValue: Number(editProvForm.markupValue),
                              minProfitMargin: Number(editProvForm.minProfitMargin),
                              autoSyncRates: editProvForm.autoSyncRates,
                              priority: Number(editProvForm.priority),
                            }),
                          },
                          true,
                        );
                        notify(`Updated provider ${editProvForm.name}.`, 'success');
                        setEditProvForm(null);
                        await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                      } catch (err: unknown) {
                        notify(err instanceof Error ? err.message : 'Failed to update provider.', 'error');
                      } finally {
                        setSavingProv(false);
                      }
                    }}
                    className={`${modalCardCls} max-w-lg w-full p-6 space-y-3 max-h-[90vh] overflow-y-auto`}
                  >
                    <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-2">
                      <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                        Edit Provider: {editProvForm.name}
                      </h3>
                      <button type="button" onClick={() => setEditProvForm(null)} className="text-slate-400 cursor-pointer">
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <input
                        required
                        value={editProvForm.name}
                        onChange={(e) => setEditProvForm({ ...editProvForm, name: e.target.value })}
                        placeholder="Provider Name"
                        className={inputCls}
                      />
                      <input
                        required
                        value={editProvForm.apiUrl}
                        onChange={(e) => setEditProvForm({ ...editProvForm, apiUrl: e.target.value })}
                        placeholder="API Endpoint URL"
                        className={`${inputCls} font-mono`}
                      />
                      <input
                        type="password"
                        value={editProvForm.apiKey}
                        onChange={(e) => setEditProvForm({ ...editProvForm, apiKey: e.target.value })}
                        placeholder="New API Key (blank = keep)"
                        className={`${inputCls} font-mono`}
                      />
                      <input
                        type="password"
                        value={editProvForm.apiSecret}
                        onChange={(e) => setEditProvForm({ ...editProvForm, apiSecret: e.target.value })}
                        placeholder="New API Secret (blank = keep)"
                        className={`${inputCls} font-mono`}
                      />
                      <select
                        value={editProvForm.markupType}
                        onChange={(e) => setEditProvForm({ ...editProvForm, markupType: e.target.value === 'fixed' ? 'fixed' : 'percent' })}
                        className={inputCls}
                      >
                        <option value="percent" className="text-slate-900">Markup: Percentage (%)</option>
                        <option value="fixed" className="text-slate-900">Markup: Fixed ($ / 1k)</option>
                      </select>
                      <input
                        type="number"
                        step="0.0001"
                        value={editProvForm.markupValue}
                        onChange={(e) => setEditProvForm({ ...editProvForm, markupValue: e.target.value })}
                        placeholder="Markup Value"
                        className={`${inputCls} font-mono`}
                      />
                      <input
                        type="number"
                        step="0.0001"
                        value={editProvForm.minProfitMargin}
                        onChange={(e) => setEditProvForm({ ...editProvForm, minProfitMargin: e.target.value })}
                        placeholder="Min Profit ($/1k)"
                        className={`${inputCls} font-mono`}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          min={1}
                          value={editProvForm.priority}
                          onChange={(e) => setEditProvForm({ ...editProvForm, priority: e.target.value })}
                          placeholder="Priority"
                          className={`${inputCls} font-mono`}
                        />
                        <select
                          value={editProvForm.status}
                          onChange={(e) => setEditProvForm({ ...editProvForm, status: e.target.value === 'inactive' ? 'inactive' : 'active' })}
                          className={inputCls}
                        >
                          <option value="active" className="text-slate-900">Active</option>
                          <option value="inactive" className="text-slate-900">Inactive</option>
                        </select>
                      </div>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={editProvForm.autoSyncRates}
                        onChange={(e) => setEditProvForm({ ...editProvForm, autoSyncRates: e.target.checked })}
                        className="accent-emerald-600"
                      />
                      Auto-sync service prices & availability on schedule
                    </label>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditProvForm(null)}
                        className="px-4 py-2 text-xs border border-slate-200 dark:border-white/15 rounded-[10px] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button type="submit" disabled={savingProv} className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
                        {savingProv ? 'Saving...' : 'Save Provider'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {importProviderId !== null && (
                <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      Import Synced Provider Services ({importCatalog.length})
                    </h4>
                    <div className="flex items-center gap-2">
                      <select
                        value={importCategoryId}
                        onChange={(e) => setImportCategoryId(Number(e.target.value))}
                        className={inputCls}
                      >
                        {cats.map((c) => (
                          <option key={c.id} value={c.id} className="text-slate-900">
                            Into: {c.name}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        value={importMarkup}
                        onChange={(e) => setImportMarkup(e.target.value)}
                        className={`${inputCls} w-20 font-mono`}
                        title="Markup %"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const res = await apiFetch<{ imported: number }>(
                              `/api/admin/providers/${importProviderId}/import-services`,
                              {
                                method: 'POST',
                                body: JSON.stringify({
                                  externalServiceIds: importSelectedExtIds,
                                  categoryId: importCategoryId,
                                  markupPercent: Number(importMarkup),
                                }),
                              },
                              true,
                            );
                            notify(`Imported ${res.imported} services.`, 'success');
                            setImportProviderId(null);
                            await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                          } catch (err: unknown) {
                            notify(err instanceof Error ? err.message : 'Failed to import services.', 'error');
                          }
                        }}
                        className={`px-3.5 py-2 text-xs ${primaryBtnCls}`}
                      >
                        Import Selected ({importSelectedExtIds.length})
                      </button>
                    </div>
                  </div>
                  <div className="max-h-60 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
                    {importCatalog.map((ps) => (
                      <label
                        key={ps.externalServiceId}
                        className="py-2 flex items-center justify-between gap-3 cursor-pointer text-slate-800 dark:text-slate-200"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={importSelectedExtIds.includes(ps.externalServiceId)}
                            onChange={(e) =>
                              setImportSelectedExtIds((prev) =>
                                e.target.checked
                                  ? [...prev, ps.externalServiceId]
                                  : prev.filter((id) => id !== ps.externalServiceId),
                              )
                            }
                          />
                          #{ps.externalServiceId} · {ps.name}
                        </span>
                        <span className="font-mono text-emerald-600 dark:text-emerald-400">${ps.rate}/1k</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-2">
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Provider API Logs</h4>
                <div className="max-h-40 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
                  {providerLogs.map((l) => (
                    <div key={l.id} className="py-2 flex justify-between gap-3">
                      <span className="font-mono text-slate-800 dark:text-slate-200">
                        {l.action} ({l.status})
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 truncate">{l.errorMessage || 'OK'}</span>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* 6. PAYMENTS, REAL DEPOSIT APPROVALS & BANK ACCOUNTS */}
          {tab === 'finance' && finance && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              {/* Gateway Payment Statistics Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="ios-glass-card ios-soft-glow rounded-[14px] p-4">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Payments</div>
                  <div className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                    {finance.gatewayStats?.totalPayments ?? finance.deposits.length}
                  </div>
                </div>
                <div className="ios-glass-card ios-soft-glow rounded-[14px] p-4">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Successful</div>
                  <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {finance.gatewayStats?.successfulPayments ?? 0}
                  </div>
                </div>
                <div className="ios-glass-card ios-soft-glow rounded-[14px] p-4">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Pending Review</div>
                  <div className="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-0.5">
                    {finance.gatewayStats?.pendingPayments ?? 0}
                  </div>
                </div>
                <div className="ios-glass-card ios-soft-glow rounded-[14px] p-4">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Rejected / Failed</div>
                  <div className="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-0.5">
                    {finance.gatewayStats?.failedPayments ?? 0}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1 ios-glass-card ios-soft-glow rounded-[14px] p-4">
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Approved Volume</div>
                  <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {formatMoney(finance.gatewayStats?.totalApprovedVolume ?? 0, 2)}
                  </div>
                </div>
              </div>

              <div className="ios-glass-card ios-soft-glow rounded-[14px] overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                    Real Deposit Verification Queue
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-slate-500 dark:text-slate-400 font-semibold">
                        <th className="py-3.5 px-4">Reference</th>
                        <th className="py-3.5 px-4">User</th>
                        <th className="py-3.5 px-4">Method & TrxID</th>
                        <th className="py-3.5 px-4 text-right">Net Credit</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                      {finance.deposits.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900 dark:text-white">{d.referenceCode}</td>
                          <td className="py-3 px-4 font-semibold text-slate-800 dark:text-slate-200">@{d.username}</td>
                          <td className="py-3 px-4 space-y-0.5">
                            <div className="font-semibold text-slate-900 dark:text-white">{d.gatewayName}</div>
                            <div className="font-mono text-slate-500 dark:text-slate-400">
                              {d.senderNumber ? `From: ${d.senderNumber} · ` : ''}TrxID: {d.proofNote}
                            </div>
                            {d.receiptImageUrl && (
                              <button
                                type="button"
                                onClick={() => setReceiptModalUrl(d.receiptImageUrl || null)}
                                className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold hover:underline cursor-pointer"
                              >
                                <IosGlassIcon name="eye" size="xs" tone="emerald" />
                                Preview Receipt
                              </button>
                            )}
                            {d.rejectionReason && <div className="text-rose-500">Reason: {d.rejectionReason}</div>}
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {formatMoney(d.netCredited, 2)}
                          </td>
                          <td className="py-3 px-4">
                            <UserStatusBadge status={d.status} />
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {d.status === 'pending' && (
                              <div className="inline-flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      await apiFetch(`/api/admin/deposits/${d.id}/approve`, { method: 'POST' }, true);
                                      notify(`Deposit ${d.referenceCode} verified & credited.`, 'success');
                                      await loadAllAdminData();
                                    } catch (err: unknown) {
                                      notify(err instanceof Error ? err.message : 'Failed to approve deposit.', 'error');
                                    }
                                  }}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs ${primaryBtnCls}`}
                                >
                                  <Check className="w-3 h-3 inline" /> Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setRejectModalDeposit(d)}
                                  className="px-3 py-1.5 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-semibold rounded-[10px] hover:bg-rose-500/10 cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                      {finance.deposits.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-slate-500 dark:text-slate-400">
                            No deposits submitted yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold font-display text-slate-900 dark:text-white">
                      Dynamic Payment Gateways ({finance.gateways.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setGwForm({
                          id: 0,
                          code: '',
                          name: '',
                          displayName: '',
                          logoUrl: '',
                          currency: 'USD',
                          type: 'automatic',
                          adapter: 'uddoktapay',
                          minAmount: '1',
                          maxAmount: '10000',
                          feePercent: '0',
                          bonusPercent: '0',
                          instructions: '',
                          isActive: true,
                          apiBaseUrl: '',
                          apiKey: '',
                          apiSecret: '',
                          merchantId: '',
                          createInvoiceUrl: '',
                          verifyUrl: '',
                          statusCheckUrl: '',
                          callbackWebhookUrl: '',
                          successUrl: '',
                          cancelUrl: '',
                          webhookSecret: '',
                          receiverNumber: '',
                          walletType: '',
                          extraConfigJson: '',
                          autoSettle: true,
                          hasApiKey: false,
                          apiKeyMasked: '',
                          hasApiSecret: false,
                          apiSecretMasked: '',
                          hasWebhookSecret: false,
                          webhookSecretMasked: '',
                        });
                        setGatewayModalOpen(true);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs ${primaryBtnCls}`}
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Gateway
                    </button>
                  </div>
                  <div className="space-y-3 text-xs">
                    {finance.gateways.map((gw) => (
                      <div
                        key={gw.id}
                        className="p-3.5 border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] rounded-[12px] space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2.5 font-bold text-slate-900 dark:text-white">
                            <IosGatewayLogo code={gw.code} name={gw.displayName || gw.name} logoUrl={gw.logoUrl} size="sm" />
                            <span>{gw.displayName || gw.name}</span>
                            <span className="px-2 py-0.5 text-[10px] font-semibold uppercase rounded-[8px] bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              {gw.type} · {gw.configSummary?.adapter || 'manual'}
                            </span>
                            {gw.currency && (
                              <span className="text-[10px] font-mono text-slate-400">{gw.currency}</span>
                            )}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setGwForm({
                                  id: gw.id,
                                  code: gw.code,
                                  name: gw.name,
                                  displayName: gw.displayName || gw.name,
                                  logoUrl: gw.logoUrl || '',
                                  currency: gw.currency || 'USD',
                                  type: gw.type === 'automatic' ? 'automatic' : 'manual',
                                  adapter: gw.configSummary?.adapter || 'manual',
                                  minAmount: gw.minAmount,
                                  maxAmount: gw.maxAmount,
                                  feePercent: gw.feePercent,
                                  bonusPercent: gw.bonusPercent,
                                  instructions: gw.instructions,
                                  isActive: gw.isActive,
                                  apiBaseUrl: gw.configSummary?.apiBaseUrl || gw.configSummary?.apiEndpoint || '',
                                  apiKey: '',
                                  apiSecret: '',
                                  merchantId: gw.configSummary?.merchantId || '',
                                  createInvoiceUrl: gw.configSummary?.createInvoiceUrl || '',
                                  verifyUrl: gw.configSummary?.verifyUrl || '',
                                  statusCheckUrl: gw.configSummary?.statusCheckUrl || '',
                                  callbackWebhookUrl: gw.configSummary?.callbackWebhookUrl || '',
                                  successUrl: gw.configSummary?.successUrl || '',
                                  cancelUrl: gw.configSummary?.cancelUrl || '',
                                  webhookSecret: '',
                                  receiverNumber: gw.configSummary?.receiverNumber || '',
                                  walletType: gw.configSummary?.walletType || '',
                                  extraConfigJson: gw.configSummary?.extraConfigJson || '',
                                  autoSettle: Boolean(gw.configSummary?.autoSettle),
                                  hasApiKey: Boolean(gw.configSummary?.hasApiKey),
                                  apiKeyMasked: gw.configSummary?.apiKeyMasked || '',
                                  hasApiSecret: Boolean(gw.configSummary?.hasApiSecret),
                                  apiSecretMasked: gw.configSummary?.apiSecretMasked || '',
                                  hasWebhookSecret: Boolean(gw.configSummary?.hasWebhookSecret),
                                  webhookSecretMasked: gw.configSummary?.webhookSecretMasked || '',
                                });
                                setGatewayModalOpen(true);
                              }}
                              className="ios-glass-btn-secondary px-2.5 py-1 rounded-[10px] text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                            >
                              Configure
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch(
                                    `/api/admin/gateways/${gw.id}`,
                                    { method: 'PATCH', body: JSON.stringify({ isActive: !gw.isActive }) },
                                    true,
                                  );
                                  await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                                } catch (err: unknown) {
                                  notify(err instanceof Error ? err.message : 'Failed to toggle gateway.', 'error');
                                }
                              }}
                              className={`px-2.5 py-1 rounded-[10px] border font-semibold cursor-pointer ${
                                gw.isActive
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                  : 'bg-slate-200/70 dark:bg-white/10 text-slate-500 dark:text-slate-400 border-transparent'
                              }`}
                            >
                              {gw.isActive ? 'Enabled' : 'Disabled'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  const res = await apiFetch<{ message?: string; deactivatedOnly?: boolean }>(
                                    `/api/admin/gateways/${gw.id}`,
                                    { method: 'DELETE' },
                                    true,
                                  );
                                  notify(res.message || 'Gateway removed.', res.deactivatedOnly ? 'info' : 'success');
                                  await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                                } catch (err: unknown) {
                                  notify(err instanceof Error ? err.message : 'Failed to remove gateway.', 'error');
                                }
                              }}
                              title="Delete / Deactivate Gateway"
                              className="cursor-pointer hover:scale-105 transition-transform"
                            >
                              <IosGlassIcon name="trash" size="xs" tone="rose" />
                            </button>
                          </div>
                        </div>
                        <div className="text-slate-500 dark:text-slate-400">
                          Fee: {gw.feePercent}% · Bonus: +{gw.bonusPercent}% · Min ${gw.minAmount} / Max ${gw.maxAmount}
                          {gw.configSummary?.receiverNumber ? ` · Receiver: ${gw.configSummary.receiverNumber}` : ''}
                          {gw.configSummary?.hasApiKey ? ' · API Key Configured' : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-4">
                  <h3 className="text-sm font-bold font-display text-slate-900 dark:text-white">
                    Bank Accounts (for Bank Transfer Deposits)
                  </h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await apiFetch(
                          '/api/admin/bank-accounts',
                          {
                            method: 'POST',
                            body: JSON.stringify({
                              bankName,
                              accountName: bankAccName,
                              accountNumber: bankAccNum,
                              branchName: bankBranch,
                              routingCode: bankRouting,
                            }),
                          },
                          true,
                        );
                        setBankName('');
                        setBankAccName('');
                        setBankAccNum('');
                        setBankBranch('');
                        setBankRouting('');
                        notify('Bank account added.', 'success');
                        await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                      } catch (err: unknown) {
                        notify(err instanceof Error ? err.message : 'Failed to add bank account.', 'error');
                      }
                    }}
                    className="grid grid-cols-2 gap-2 text-xs"
                  >
                    <input
                      required
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="Bank Name"
                      className={inputCls}
                    />
                    <input
                      required
                      value={bankAccName}
                      onChange={(e) => setBankAccName(e.target.value)}
                      placeholder="Account Holder Name"
                      className={inputCls}
                    />
                    <input
                      required
                      value={bankAccNum}
                      onChange={(e) => setBankAccNum(e.target.value)}
                      placeholder="Account Number"
                      className={`${inputCls} font-mono`}
                    />
                    <input
                      value={bankBranch}
                      onChange={(e) => setBankBranch(e.target.value)}
                      placeholder="Branch Name"
                      className={inputCls}
                    />
                    <input
                      value={bankRouting}
                      onChange={(e) => setBankRouting(e.target.value)}
                      placeholder="Routing / SWIFT"
                      className={`${inputCls} font-mono`}
                    />
                    <button type="submit" className={`px-3 py-2 text-xs ${primaryBtnCls}`}>
                      Add Bank Account
                    </button>
                  </form>

                  <div className="divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
                    {(finance.bankAccounts ?? []).map((b) => (
                      <div key={b.id} className="py-2.5 flex items-center justify-between">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {b.bankName} — {b.accountName}
                          </div>
                          <div className="font-mono text-emerald-600 dark:text-emerald-400">
                            {b.accountNumber} {b.branchName ? `· ${b.branchName}` : ''}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await apiFetch(`/api/admin/bank-accounts/${b.id}`, { method: 'DELETE' }, true);
                              await loadAllAdminData();
                            } catch (err: unknown) {
                              notify(err instanceof Error ? err.message : 'Failed to delete bank account.', 'error');
                            }
                          }}
                          title="Delete Bank Account"
                          className="cursor-pointer hover:scale-105 transition-transform"
                        >
                          <IosGlassIcon name="trash" size="xs" tone="rose" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Promo & Redeem Codes Manager */}
              <div className="ios-glass-card ios-soft-glow rounded-[14px] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold font-display text-slate-900 dark:text-white flex items-center gap-2">
                      <IosGlassIcon name="gift" size="xs" tone="amber" />
                      Promo & Redeem Codes ({(finance.coupons ?? []).length})
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Redeemable balance vouchers for Add Funds.
                    </p>
                  </div>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await apiFetch(
                        '/api/admin/coupons',
                        {
                          method: 'POST',
                          body: JSON.stringify({
                            code: promoCode,
                            type: promoType,
                            value: Number(promoValue),
                            minDeposit: Number(promoMinDeposit || 0),
                            maxUses: Number(promoMaxUses || 100),
                            expiresAt: promoExpiresAt || undefined,
                          }),
                        },
                        true,
                      );
                      setPromoCode('');
                      setPromoExpiresAt('');
                      notify('Promo code created.', 'success');
                      await loadAllAdminData();
                    } catch (err: unknown) {
                      notify(err instanceof Error ? err.message : 'Failed to create promo code.', 'error');
                    }
                  }}
                  className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-xs"
                >
                  <input
                    required
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                    placeholder="CODE (e.g. FAMILY10)"
                    className={`${inputCls} font-mono uppercase`}
                  />
                  <select
                    value={promoType}
                    onChange={(e) => setPromoType(e.target.value === 'percent_discount' ? 'percent_discount' : 'bonus_credit')}
                    className={inputCls}
                  >
                    <option value="bonus_credit" className="text-slate-900">Bonus Credit ($)</option>
                    <option value="percent_discount" className="text-slate-900">Percent Bonus (%)</option>
                  </select>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={promoValue}
                    onChange={(e) => setPromoValue(e.target.value)}
                    placeholder="Value ($)"
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={promoMinDeposit}
                    onChange={(e) => setPromoMinDeposit(e.target.value)}
                    placeholder="Min Spent ($)"
                    className={`${inputCls} font-mono`}
                  />
                  <input
                    required
                    type="number"
                    min="1"
                    value={promoMaxUses}
                    onChange={(e) => setPromoMaxUses(e.target.value)}
                    placeholder="Max Uses"
                    className={`${inputCls} font-mono`}
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="date"
                      value={promoExpiresAt}
                      onChange={(e) => setPromoExpiresAt(e.target.value)}
                      aria-label="Coupon Expiry Date"
                      className={`${inputCls} flex-1 min-w-0`}
                    />
                    <button type="submit" className={`px-3.5 py-2 text-xs shrink-0 ${primaryBtnCls}`}>
                      Create
                    </button>
                  </div>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                  {(finance.coupons ?? []).map((cp) => {
                    const active = cp.isActive !== false;
                    return (
                      <div
                        key={cp.id}
                        className="p-3 rounded-[12px] border border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <span>{cp.code}</span>
                            <span className="text-emerald-600 dark:text-emerald-300">
                              {cp.type === 'percent_discount' ? `+${cp.value}%` : `+$${cp.value}`}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Uses {cp.usedCount}/{cp.maxUses}
                            {cp.expiresAt ? ` · Exp ${new Date(cp.expiresAt).toLocaleDateString()}` : ''}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(
                                  `/api/admin/coupons/${cp.id}`,
                                  { method: 'PATCH', body: JSON.stringify({ isActive: !active }) },
                                  true,
                                );
                                await loadAllAdminData();
                              } catch (err: unknown) {
                                notify(err instanceof Error ? err.message : 'Failed to toggle coupon.', 'error');
                              }
                            }}
                            className={`px-2 py-1 rounded-[8px] text-[11px] font-semibold cursor-pointer ${
                              active
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {active ? 'Active' : 'Paused'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await apiFetch(`/api/admin/coupons/${cp.id}`, { method: 'DELETE' }, true);
                                notify(`Coupon ${cp.code} removed.`, 'info');
                                await loadAllAdminData();
                              } catch (err: unknown) {
                                notify(err instanceof Error ? err.message : 'Failed to delete coupon.', 'error');
                              }
                            }}
                            title="Delete Promo Code"
                            className="cursor-pointer hover:scale-105 transition-transform"
                          >
                            <IosGlassIcon name="trash" size="xs" tone="rose" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {(finance.coupons?.length ?? 0) === 0 && (
                    <div className="col-span-full py-4 text-center text-slate-400">
                      No promo codes created yet. Create one above.
                    </div>
                  )}
                </div>
              </div>

              {/* Dynamic Payment Gateway Create / Configure Modal */}
              {gatewayModalOpen && (
                <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-4">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSavingGw(true);
                      try {
                        const payload = {
                          code: gwForm.code,
                          name: gwForm.name,
                          displayName: gwForm.displayName || gwForm.name,
                          logoUrl: gwForm.logoUrl,
                          currency: gwForm.currency || 'USD',
                          type: gwForm.type,
                          minAmount: Number(gwForm.minAmount || 1),
                          maxAmount: Number(gwForm.maxAmount || 10000),
                          feePercent: Number(gwForm.feePercent || 0),
                          bonusPercent: Number(gwForm.bonusPercent || 0),
                          instructions: gwForm.instructions,
                          isActive: gwForm.isActive,
                          config: {
                            adapter: gwForm.adapter,
                            merchantId: gwForm.merchantId,
                            apiBaseUrl: gwForm.apiBaseUrl,
                            apiEndpoint: gwForm.apiBaseUrl,
                            createInvoiceUrl: gwForm.createInvoiceUrl,
                            verifyUrl: gwForm.verifyUrl,
                            statusCheckUrl: gwForm.statusCheckUrl,
                            callbackWebhookUrl: gwForm.callbackWebhookUrl,
                            successUrl: gwForm.successUrl,
                            cancelUrl: gwForm.cancelUrl,
                            receiverNumber: gwForm.receiverNumber,
                            walletType: gwForm.walletType,
                            extraConfigJson: gwForm.extraConfigJson,
                            autoSettle: gwForm.autoSettle,
                            apiKey: gwForm.apiKey || undefined,
                            apiSecret: gwForm.apiSecret || undefined,
                            webhookSecret: gwForm.webhookSecret || undefined,
                          },
                        };
                        if (gwForm.id > 0) {
                          await apiFetch(`/api/admin/gateways/${gwForm.id}`, { method: 'PATCH', body: JSON.stringify(payload) }, true);
                          notify(`Updated gateway ${gwForm.displayName || gwForm.name}.`, 'success');
                        } else {
                          await apiFetch('/api/admin/gateways', { method: 'POST', body: JSON.stringify(payload) }, true);
                          notify(`Created gateway ${gwForm.displayName || gwForm.name}.`, 'success');
                        }
                        setGatewayModalOpen(false);
                        await Promise.all([loadAllAdminData(), refreshBootstrap()]);
                      } catch (err: unknown) {
                        notify(err instanceof Error ? err.message : 'Failed to save gateway.', 'error');
                      } finally {
                        setSavingGw(false);
                      }
                    }}
                    className={`${modalCardCls} max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto`}
                  >
                    <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-3">
                      <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">
                        {gwForm.id > 0 ? `Configure Gateway: ${gwForm.displayName || gwForm.name}` : 'Add New Payment Gateway'}
                      </h3>
                      <button type="button" onClick={() => setGatewayModalOpen(false)} className="text-slate-400 cursor-pointer">
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {gwForm.id === 0 && (
                      <div className="space-y-1.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          1-Click Gateway Presets
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            {
                              label: 'Binance Pay (Auto)',
                              code: 'binance_pay',
                              name: 'Binance Pay',
                              displayName: 'Binance Pay — USDT',
                              type: 'automatic' as const,
                              adapter: 'binance_pay',
                              currency: 'USD',
                              minAmount: '1',
                              feePercent: '0',
                              bonusPercent: '5',
                              apiBaseUrl: 'https://bpay.binanceapi.com/binancepay/openapi/v3',
                              walletType: 'Binance Pay Merchant',
                              instructions: 'Pay exact invoice amount in USDT via Binance Pay. Order credits automatically.',
                            },
                            {
                              label: 'UddoktaPay (bKash/Nagad Auto)',
                              code: 'uddoktapay_auto',
                              name: 'UddoktaPay',
                              displayName: 'bKash / Nagad / Rocket Auto Pay',
                              type: 'automatic' as const,
                              adapter: 'uddoktapay',
                              currency: 'BDT',
                              minAmount: '0.20',
                              feePercent: '0',
                              bonusPercent: '5',
                              apiBaseUrl: 'https://sandbox.uddoktapay.com/api/checkout-v2',
                              walletType: 'UddoktaPay Merchant',
                              instructions: 'Pay in BDT via bKash, Nagad, or Rocket checkout. Balance settles automatically in USD.',
                            },
                            {
                              label: 'ZinePay Auto',
                              code: 'zinepay_auto',
                              name: 'ZinePay',
                              displayName: 'ZinePay Instant Pay',
                              type: 'automatic' as const,
                              adapter: 'zinepay',
                              currency: 'BDT',
                              minAmount: '1',
                              feePercent: '0',
                              bonusPercent: '2',
                              apiBaseUrl: 'https://api.zinepay.com/v1',
                              walletType: 'ZinePay Store',
                              instructions: 'Complete checkout through ZinePay instant verification.',
                            },
                            {
                              label: 'USDT TRC20 (Manual)',
                              code: 'usdt_trc20',
                              name: 'USDT TRC20',
                              displayName: 'USDT (TRC20 / BEP20)',
                              type: 'manual' as const,
                              adapter: 'manual',
                              currency: 'USD',
                              minAmount: '5',
                              feePercent: '0',
                              bonusPercent: '3',
                              apiBaseUrl: '',
                              walletType: 'TRC20 Wallet Address',
                              instructions: 'Send exact USDT via TRC20 or BEP20 network and paste your TXID hash below.',
                            },
                            {
                              label: 'Stripe / Card Auto',
                              code: 'stripe_card',
                              name: 'Credit / Debit Card',
                              displayName: 'Visa / Mastercard Checkout',
                              type: 'automatic' as const,
                              adapter: 'stripe',
                              currency: 'USD',
                              minAmount: '5',
                              feePercent: '2.9',
                              bonusPercent: '0',
                              apiBaseUrl: 'https://api.stripe.com/v1',
                              walletType: 'Stripe Checkout',
                              instructions: 'Instant wallet top-up via Visa, Mastercard, or Apple Pay.',
                            },
                          ].map((preset) => (
                            <button
                              key={preset.code}
                              type="button"
                              onClick={() =>
                                setGwForm((prev) => ({
                                  ...prev,
                                  code: preset.code,
                                  name: preset.name,
                                  displayName: preset.displayName,
                                  type: preset.type,
                                  adapter: preset.adapter,
                                  currency: preset.currency,
                                  minAmount: preset.minAmount,
                                  feePercent: preset.feePercent,
                                  bonusPercent: preset.bonusPercent,
                                  apiBaseUrl: preset.apiBaseUrl,
                                  walletType: preset.walletType,
                                  instructions: preset.instructions,
                                  autoSettle: preset.type === 'automatic',
                                }))
                              }
                              className="px-2.5 py-1.5 rounded-[10px] bg-slate-100 dark:bg-white/[0.06] hover:bg-emerald-50 dark:hover:bg-emerald-500/20 border border-slate-200 dark:border-white/10 hover:border-emerald-400 text-[11px] font-bold text-slate-800 dark:text-slate-100 cursor-pointer transition-colors"
                            >
                              + {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {gwForm.code && (
                      <div className="p-2.5 rounded-[10px] bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="text-[10px] font-semibold uppercase text-slate-400">Signed Webhook URL</div>
                          <div className="font-mono text-[11px] text-emerald-600 dark:text-emerald-300 truncate">
                            {`${window.location.origin}/api/public/payments/webhook/${gwForm.code}`}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(`${window.location.origin}/api/public/payments/webhook/${gwForm.code}`);
                            notify('Webhook URL copied.', 'success');
                          }}
                          className="px-2.5 py-1 rounded-[8px] bg-white dark:bg-white/10 border border-slate-200 dark:border-white/10 font-semibold shrink-0 cursor-pointer"
                        >
                          Copy
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <input
                        required
                        disabled={gwForm.id > 0}
                        value={gwForm.code}
                        onChange={(e) => setGwForm({ ...gwForm, code: e.target.value })}
                        placeholder="Gateway Code (e.g. bkash, uddoktapay)"
                        className={`${inputCls} font-mono disabled:opacity-60`}
                      />
                      <input
                        required
                        value={gwForm.name}
                        onChange={(e) => setGwForm({ ...gwForm, name: e.target.value })}
                        placeholder="Gateway Name"
                        className={inputCls}
                      />
                      <input
                        value={gwForm.displayName}
                        onChange={(e) => setGwForm({ ...gwForm, displayName: e.target.value })}
                        placeholder="Customer Display Name"
                        className={inputCls}
                      />
                      <input
                        value={gwForm.logoUrl}
                        onChange={(e) => setGwForm({ ...gwForm, logoUrl: e.target.value })}
                        placeholder="Logo URL (optional)"
                        className={`${inputCls} sm:col-span-2 font-mono`}
                      />
                      <input
                        value={gwForm.currency}
                        onChange={(e) => setGwForm({ ...gwForm, currency: e.target.value })}
                        placeholder="Currency (USD / BDT)"
                        className={`${inputCls} font-mono uppercase`}
                      />
                      <select
                        value={gwForm.type}
                        onChange={(e) => setGwForm({ ...gwForm, type: e.target.value === 'automatic' ? 'automatic' : 'manual' })}
                        className={inputCls}
                      >
                        <option value="manual" className="text-slate-900">Manual TrxID / Receipt</option>
                        <option value="automatic" className="text-slate-900">Automatic Checkout API</option>
                      </select>
                      <select
                        value={gwForm.adapter}
                        onChange={(e) => setGwForm({ ...gwForm, adapter: e.target.value })}
                        className={inputCls}
                      >
                        <option value="manual" className="text-slate-900">manual</option>
                        <option value="uddoktapay" className="text-slate-900">uddoktapay</option>
                        <option value="zinepay" className="text-slate-900">zinepay</option>
                        <option value="custom_rest" className="text-slate-900">custom_rest</option>
                        <option value="bkashecom" className="text-slate-900">bkashecom</option>
                        <option value="stripe" className="text-slate-900">stripe</option>
                        <option value="binance_pay" className="text-slate-900">binance_pay</option>
                      </select>
                      <select
                        value={gwForm.isActive ? 'active' : 'inactive'}
                        onChange={(e) => setGwForm({ ...gwForm, isActive: e.target.value === 'active' })}
                        className={inputCls}
                      >
                        <option value="active" className="text-slate-900">Status: Active</option>
                        <option value="inactive" className="text-slate-900">Status: Disabled</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Min Amount</label>
                        <input type="number" step="0.01" value={gwForm.minAmount} onChange={(e) => setGwForm({ ...gwForm, minAmount: e.target.value })} className={`${inputCls} w-full font-mono`} />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Max Amount</label>
                        <input type="number" step="0.01" value={gwForm.maxAmount} onChange={(e) => setGwForm({ ...gwForm, maxAmount: e.target.value })} className={`${inputCls} w-full font-mono`} />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Fee %</label>
                        <input type="number" step="0.01" value={gwForm.feePercent} onChange={(e) => setGwForm({ ...gwForm, feePercent: e.target.value })} className={`${inputCls} w-full font-mono`} />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Bonus %</label>
                        <input type="number" step="0.01" value={gwForm.bonusPercent} onChange={(e) => setGwForm({ ...gwForm, bonusPercent: e.target.value })} className={`${inputCls} w-full font-mono`} />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs border-t border-slate-200/70 dark:border-white/10 pt-3">
                      <input value={gwForm.receiverNumber} onChange={(e) => setGwForm({ ...gwForm, receiverNumber: e.target.value })} placeholder="Receiver Wallet / Account Number" className={`${inputCls} font-mono`} />
                      <input value={gwForm.walletType} onChange={(e) => setGwForm({ ...gwForm, walletType: e.target.value })} placeholder="Wallet Type (Personal / Merchant / Agent)" className={inputCls} />
                      <input value={gwForm.apiBaseUrl} onChange={(e) => setGwForm({ ...gwForm, apiBaseUrl: e.target.value })} placeholder="API Base URL (https://...)" className={`${inputCls} font-mono`} />
                      <input value={gwForm.merchantId} onChange={(e) => setGwForm({ ...gwForm, merchantId: e.target.value })} placeholder="Merchant / Store ID" className={`${inputCls} font-mono`} />
                      <input type="password" value={gwForm.apiKey} onChange={(e) => setGwForm({ ...gwForm, apiKey: e.target.value })} placeholder={gwForm.hasApiKey ? `API Key (${gwForm.apiKeyMasked} - blank keeps)` : 'API Key'} className={`${inputCls} font-mono`} />
                      <input type="password" value={gwForm.apiSecret} onChange={(e) => setGwForm({ ...gwForm, apiSecret: e.target.value })} placeholder={gwForm.hasApiSecret ? `API Secret (${gwForm.apiSecretMasked} - blank keeps)` : 'API Secret'} className={`${inputCls} font-mono`} />
                      <input value={gwForm.createInvoiceUrl} onChange={(e) => setGwForm({ ...gwForm, createInvoiceUrl: e.target.value })} placeholder="Create Payment / Invoice URL (optional)" className={`${inputCls} font-mono`} />
                      <input value={gwForm.verifyUrl} onChange={(e) => setGwForm({ ...gwForm, verifyUrl: e.target.value })} placeholder="Verify Payment URL (optional)" className={`${inputCls} font-mono`} />
                      <input value={gwForm.statusCheckUrl} onChange={(e) => setGwForm({ ...gwForm, statusCheckUrl: e.target.value })} placeholder="Status Check URL (optional)" className={`${inputCls} font-mono`} />
                      <input value={gwForm.callbackWebhookUrl} onChange={(e) => setGwForm({ ...gwForm, callbackWebhookUrl: e.target.value })} placeholder="Custom Callback / Webhook URL (optional)" className={`${inputCls} font-mono`} />
                      <input value={gwForm.successUrl} onChange={(e) => setGwForm({ ...gwForm, successUrl: e.target.value })} placeholder="Success Redirect URL (optional)" className={`${inputCls} font-mono`} />
                      <input value={gwForm.cancelUrl} onChange={(e) => setGwForm({ ...gwForm, cancelUrl: e.target.value })} placeholder="Cancel Redirect URL (optional)" className={`${inputCls} font-mono`} />
                      <input type="password" value={gwForm.webhookSecret} onChange={(e) => setGwForm({ ...gwForm, webhookSecret: e.target.value })} placeholder={gwForm.hasWebhookSecret ? `Webhook Secret (${gwForm.webhookSecretMasked} - blank keeps)` : 'HMAC-SHA256 Webhook Secret'} className={`${inputCls} font-mono sm:col-span-2`} />
                    </div>

                    <textarea
                      rows={2}
                      value={gwForm.instructions}
                      onChange={(e) => setGwForm({ ...gwForm, instructions: e.target.value })}
                      placeholder="Customer Payment Instructions..."
                      className={`${inputCls} w-full`}
                    />
                    <textarea
                      rows={2}
                      value={gwForm.extraConfigJson}
                      onChange={(e) => setGwForm({ ...gwForm, extraConfigJson: e.target.value })}
                      placeholder='Extra JSON Config (optional, e.g. {"sandbox":false})'
                      className={`${inputCls} w-full font-mono`}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={gwForm.autoSettle}
                          onChange={(e) => setGwForm({ ...gwForm, autoSettle: e.target.checked })}
                          className="accent-emerald-600"
                        />
                        Auto-credit wallet upon verified checkout callback / webhook
                      </label>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setGatewayModalOpen(false)} className="px-4 py-2 text-xs border border-slate-200 dark:border-white/15 rounded-[10px] cursor-pointer">
                          Cancel
                        </button>
                        <button type="submit" disabled={savingGw} className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
                          {savingGw ? 'Saving...' : gwForm.id > 0 ? 'Save Gateway' : 'Create Gateway'}
                        </button>
                      </div>
                    </div>
                  </form>
                </div>
              )}

              {rejectModalDeposit && (
                <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-4">
                  <div className={`${modalCardCls} max-w-md w-full p-6 space-y-4`}>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">
                      Reject Deposit {rejectModalDeposit.referenceCode}
                    </h3>
                    <textarea
                      rows={3}
                      value={rejectReasonText}
                      onChange={(e) => setRejectReasonText(e.target.value)}
                      className={`${inputCls} w-full`}
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setRejectModalDeposit(null)}
                        className="px-4 py-2 text-xs border border-slate-200 dark:border-white/15 rounded-[10px] text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await apiFetch(
                              `/api/admin/deposits/${rejectModalDeposit.id}/reject`,
                              {
                                method: 'POST',
                                body: JSON.stringify({ reason: rejectReasonText }),
                              },
                              true,
                            );
                            notify(`Deposit ${rejectModalDeposit.referenceCode} rejected.`, 'info');
                            setRejectModalDeposit(null);
                            await loadAllAdminData();
                          } catch (err: unknown) {
                            notify(err instanceof Error ? err.message : 'Failed to reject deposit.', 'error');
                          }
                        }}
                        className="px-4 py-2 text-xs bg-rose-600 text-white font-semibold rounded-[10px] cursor-pointer"
                      >
                        Confirm Rejection
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {receiptModalUrl && (
                <div
                  className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-4"
                  onClick={() => setReceiptModalUrl(null)}
                >
                  <div className={`${modalCardCls} p-5 max-w-md w-full space-y-3`} onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">Uploaded Payment Receipt</span>
                      <button
                        type="button"
                        onClick={() => setReceiptModalUrl(null)}
                        className="text-xs font-bold text-emerald-600 dark:text-emerald-400 cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    <img
                      src={receiptModalUrl}
                      alt="Receipt"
                      className="w-full max-h-96 object-contain rounded-[12px] border border-slate-200 dark:border-white/10"
                    />
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* 7. CHILD PANELS MANAGEMENT */}
          {tab === 'child-panels' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="ios-glass-card ios-soft-glow rounded-[14px] overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                  White-Label Child Panels ({adminChildPanels.length})
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-slate-500 dark:text-slate-400">
                      <th className="py-3.5 px-4">Domain</th>
                      <th className="py-3.5 px-4">Owner</th>
                      <th className="py-3.5 px-4">Monthly Rate</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                    {adminChildPanels.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 px-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">{p.domain}</td>
                        <td className="py-3 px-4 text-slate-800 dark:text-slate-200">
                          @{p.username} (Admin: {p.adminUsername})
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700 dark:text-slate-300">
                          {formatMoney(p.pricePerMonth, 2)}/mo
                        </td>
                        <td className="py-3 px-4">
                          <UserStatusBadge status={p.status} />
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await apiFetch(
                                    `/api/admin/child-panels/${p.id}`,
                                    { method: 'PATCH', body: JSON.stringify({ status: 'active', notes: 'DNS verified & provisioned.' }) },
                                    true,
                                  );
                                  await loadAllAdminData();
                                } catch (err: unknown) {
                                  notify(err instanceof Error ? err.message : 'Failed to activate panel.', 'error');
                                }
                              }}
                              className={`px-3 py-1.5 text-xs ${primaryBtnCls}`}
                            >
                              Activate
                            </button>
                            {p.status === 'pending' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await apiFetch(
                                      `/api/admin/child-panels/${p.id}`,
                                      { method: 'PATCH', body: JSON.stringify({ status: 'rejected', notes: 'DNS validation rejected; fee refunded.' }) },
                                      true,
                                    );
                                    await loadAllAdminData();
                                  } catch (err: unknown) {
                                    notify(err instanceof Error ? err.message : 'Failed to reject panel.', 'error');
                                  }
                                }}
                                className="px-2.5 py-1.5 border border-rose-500/30 text-rose-600 dark:text-rose-400 font-semibold rounded-[10px] cursor-pointer"
                              >
                                Reject & Refund
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {adminChildPanels.length === 0 && (
                      <tr>
                        <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-slate-400">
                          No child panel requests yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}

          {/* 8. SUPPORT DESK */}
          {tab === 'tickets' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 ios-glass-card ios-soft-glow rounded-[14px] overflow-hidden h-fit">
                <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                    All Support Tickets ({adminTickets.length})
                  </h3>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-white/10">
                  {adminTickets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={async () => {
                        try {
                          const res = await apiFetch<{ ticket: TicketItem; messages: TicketMessageItem[] }>(
                            `/api/admin/tickets/${t.id}`,
                            {},
                            true,
                          );
                          setActiveAdminTicket(res);
                        } catch (err: unknown) {
                          notify(err instanceof Error ? err.message : 'Failed to open ticket.', 'error');
                        }
                      }}
                      className="w-full p-4 text-left hover:bg-slate-50/70 dark:hover:bg-white/[0.04] flex justify-between items-center text-xs cursor-pointer transition-colors"
                    >
                      <div>
                        <div className="font-mono text-slate-500 dark:text-slate-400">
                          {t.ticketNumber} · @{t.username}
                        </div>
                        <div className="font-bold text-slate-900 dark:text-white mt-0.5">{t.subject}</div>
                      </div>
                      <UserStatusBadge status={t.status} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-7">
                {activeAdminTicket ? (
                  <div className="ios-glass-card ios-soft-glow rounded-[14px] p-6 space-y-4">
                    <div className="flex justify-between items-center border-b border-slate-200/70 dark:border-white/10 pb-3">
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {activeAdminTicket.ticket.ticketNumber} — {activeAdminTicket.ticket.subject}
                      </h3>
                      <UserStatusBadge status={activeAdminTicket.ticket.status} />
                    </div>
                    <div className="space-y-2.5 max-h-80 overflow-y-auto">
                      {activeAdminTicket.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`p-3.5 rounded-[12px] border text-xs space-y-1.5 ${
                            m.senderRole === 'admin'
                              ? 'bg-emerald-500/10 border-emerald-500/25 text-slate-900 dark:text-slate-100'
                              : 'bg-slate-50/90 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <div className="font-bold">
                            {m.senderUsername} ({m.senderRole})
                          </div>
                          <p className="whitespace-pre-line">{m.message}</p>
                          {m.attachmentDataUrl && (
                            <img
                              src={m.attachmentDataUrl}
                              alt={m.attachmentName || 'Attachment'}
                              className="max-h-48 rounded-[10px] border border-slate-200 dark:border-white/10"
                            />
                          )}
                        </div>
                      ))}
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          await apiFetch(
                            `/api/admin/tickets/${activeAdminTicket.ticket.id}/reply`,
                            {
                              method: 'POST',
                              body: JSON.stringify({ message: adminReplyText, status: adminReplyStatus }),
                            },
                            true,
                          );
                          setAdminReplyText('');
                          const res = await apiFetch<{ ticket: TicketItem; messages: TicketMessageItem[] }>(
                            `/api/admin/tickets/${activeAdminTicket.ticket.id}`,
                            {},
                            true,
                          );
                          setActiveAdminTicket(res);
                          await loadAllAdminData();
                        } catch (err: unknown) {
                          notify(err instanceof Error ? err.message : 'Failed to send reply.', 'error');
                        }
                      }}
                      className="flex flex-wrap gap-2"
                    >
                      <input
                        required
                        value={adminReplyText}
                        onChange={(e) => setAdminReplyText(e.target.value)}
                        placeholder="Type staff response..."
                        className={`${inputCls} flex-1 min-w-[200px]`}
                      />
                      <select
                        value={adminReplyStatus}
                        onChange={(e) => setAdminReplyStatus(e.target.value)}
                        className={inputCls}
                      >
                        <option value="answered" className="text-slate-900">Answered</option>
                        <option value="open" className="text-slate-900">Open</option>
                        <option value="closed" className="text-slate-900">Closed</option>
                      </select>
                      <button type="submit" className={`px-4 py-2 text-xs ${primaryBtnCls}`}>
                        Send Reply
                      </button>
                    </form>
                  </div>
                ) : (
                  <div className="ios-glass-card ios-soft-glow rounded-[14px] p-12 text-center text-xs text-slate-500 dark:text-slate-400">
                    Select a support ticket to inspect & respond.
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* 9. CRON & TASKS */}
          {tab === 'cron' && (
            <AdminCronAndTasksView cronJobs={cronJobs} cronLogs={cronLogs} tasks={adminTasks} onRefresh={loadAllAdminData} />
          )}

          {/* 10. FINANCIAL REPORTS */}
          {tab === 'reports' && reports && <AdminReportsView reports={reports} />}

          {/* 11. WEBSITE SETTINGS */}
          {tab === 'website' && cmsData && <AdminWebsiteSettingsView cmsData={cmsData} onRefresh={loadAllAdminData} />}

          {/* 12. CMS */}
          {tab === 'cms' && cmsData && <AdminCmsView cmsData={cmsData} onRefresh={loadAllAdminData} />}

          {/* 13. OWNER EMAIL & CLOUD SQL DATABASE SETTINGS */}
          {tab === 'owner-db' && <AdminOwnerDatabaseView securityData={ownerSecurityData} onRefresh={loadAllAdminData} />}

          {/* 14. ADVANCED */}
          {tab === 'advanced' && advData && <AdminAdvancedView adv={advData} onRefresh={loadAllAdminData} />}
        </main>
      </div>
    </div>
  );
};
