import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Search,
  ExternalLink,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Menu,
  X,
  Star,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useApp } from '../context/AppContext.tsx';
import { apiFetch, getActiveBearerToken } from '../lib/apiClient.ts';
import { PlatformLogo, SmmGenBrandMark } from './PublicStorefront.tsx';
import { CurrencySelector } from './CurrencySelector.tsx';
import { BrandGlassIcon, IosGlassIcon, IosPlatformLogo, type IosIconName } from './IosIcons.tsx';
import {
  UserAddFundsView,
  UserApiDocsView,
  UserChildPanelsView,
  UserDashboardView,
  UserProfileSecurityView,
  UserStatusBadge,
} from './UserSubViews.tsx';
import type {
  BankAccountItem,
  BlogPostItem,
  ChildPanelItem,
  DepositItem,
  LoginHistoryItem,
  NotificationItem,
  OrderItem,
  OrderTemplateItem,
  PaymentGatewayItem,
  ServiceItem,
  TicketItem,
  TicketMessageItem,
  TransactionItem,
} from '../types/smm.ts';

export type UserTab =
  | 'dashboard'
  | 'new-order'
  | 'mass-order'
  | 'orders'
  | 'dripfeed'
  | 'subscriptions'
  | 'services'
  | 'add-funds'
  | 'transactions'
  | 'tickets'
  | 'referrals'
  | 'child-panels'
  | 'api'
  | 'profile'
  | 'resources';

interface UserPanelProps {
  initialServiceId?: number;
  onClearInitialService?: () => void;
  onSwitchToAdmin?: () => void;
  onGoPublic: () => void;
}

async function downloadAuthenticatedFile(url: string, filename: string, onError: (msg: string) => void) {
  try {
    const token = await getActiveBearerToken();
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Export failed.');
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
  } catch (err: unknown) {
    onError(err instanceof Error ? err.message : 'Export failed.');
  }
}

const PLATFORM_GRID_ITEMS: Array<{ id: string; label: string }> = [
  { id: 'All', label: 'All' },
  { id: 'Instagram', label: 'Instagram' },
  { id: 'Facebook', label: 'Facebook' },
  { id: 'YouTube', label: 'YouTube' },
  { id: 'Twitter', label: 'X / Twitter' },
  { id: 'Spotify', label: 'Spotify' },
  { id: 'TikTok', label: 'TikTok' },
  { id: 'Telegram', label: 'Telegram' },
  { id: 'LinkedIn', label: 'LinkedIn' },
  { id: 'Discord', label: 'Discord' },
  { id: 'Kick', label: 'Kick' },
  { id: 'Shop', label: 'Shop' },
  { id: 'WhatsApp', label: 'WhatsApp' },
  { id: 'Threads', label: 'Threads' },
  { id: 'Snapchat', label: 'Snapchat' },
  { id: 'Android', label: 'Android' },
];

export const UserPanel: React.FC<UserPanelProps> = ({
  initialServiceId,
  onClearInitialService,
  onSwitchToAdmin,
  onGoPublic,
}) => {
  const {
    bootstrap,
    user,
    formatMoney,
    darkMode,
    toggleDarkMode,
    refreshBootstrap,
    logout,
    notify,
  } = useApp();

  const [tab, setTab] = useState<UserTab>('new-order');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [orderCatPickerOpen, setOrderCatPickerOpen] = useState(false);
  const [orderSvcPickerOpen, setOrderSvcPickerOpen] = useState(false);
  const [dirCatPickerOpen, setDirCatPickerOpen] = useState(false);
  const [catDropdownQuery, setCatDropdownQuery] = useState('');
  const [svcDropdownQuery, setSvcDropdownQuery] = useState('');
  const [dirCatQuery, setDirCatQuery] = useState('');

  const catDropdownRef = useRef<HTMLDivElement>(null);
  const svcDropdownRef = useRef<HTMLDivElement>(null);
  const dirCatDropdownRef = useRef<HTMLDivElement>(null);

  // User data states
  const [favoriteIds, setFavoriteIds] = useState<number[]>([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [tailoredServices, setTailoredServices] = useState<ServiceItem[]>([]);
  const [recentServiceIds, setRecentServiceIds] = useState<number[]>([]);
  const [orderTemplates, setOrderTemplates] = useState<OrderTemplateItem[]>([]);
  const [gateways, setGateways] = useState<PaymentGatewayItem[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccountItem[]>([]);
  const [deposits, setDeposits] = useState<DepositItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [childPanels, setChildPanels] = useState<ChildPanelItem[]>([]);
  const [childPanelPrice, setChildPanelPrice] = useState(25);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryItem[]>([]);
  const [dailySeries, setDailySeries] = useState<Array<{ day: string; count: number; spent: string }>>([]);
  const [referralData, setReferralData] = useState<{
    referralCode: string;
    totalEarnings: string;
    referrals: Array<{ id: number; referredUsername: string; commissionRate: string; totalEarned: string; createdAt: string }>;
  } | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [refreshSpin, setRefreshSpin] = useState(false);

  // New Order states
  const [orderMode, setOrderMode] = useState<'single' | 'mass' | 'dripfeed' | 'subscription'>('single');
  const [platformFilter, setPlatformFilter] = useState<string>('All');
  const [orderQuickSearch, setOrderQuickSearch] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'all' | 'favorites' | 'recent'>('all');
  const [selectedServiceId, setSelectedServiceId] = useState<number>(0);
  const [orderLink, setOrderLink] = useState('');
  const [orderQuantity, setOrderQuantity] = useState<string>('1000');
  const [dripRuns, setDripRuns] = useState<string>('5');
  const [dripInterval, setDripInterval] = useState<string>('60');
  const [subPosts, setSubPosts] = useState<string>('10');
  const [subMin, setSubMin] = useState<string>('100');
  const [subMax, setSubMax] = useState<string>('150');
  const [subExpiry, setSubExpiry] = useState<string>('');
  const [customComments, setCustomComments] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [massLines, setMassLines] = useState('');
  const [massResult, setMassResult] = useState<Array<{ line: string; ok: boolean; orderNumber?: number; error?: string }> | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);

  // Orders Filter, Pagination, Bulk & Detail Modal
  const [orderSearch, setOrderSearch] = useState('');
  const [orderServiceFilter, setOrderServiceFilter] = useState<string>('all');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderDateFrom, setOrderDateFrom] = useState('');
  const [orderDateTo, setOrderDateTo] = useState('');
  const [orderPage, setOrderPage] = useState(1);
  const [selectedOrderIds, setSelectedOrderIds] = useState<number[]>([]);
  const [detailOrder, setDetailOrder] = useState<(OrderItem & { logs?: Array<{ id: number; action: string; details: string; createdAt: string }> }) | null>(null);

  // Services Filter & Search Suggestions
  const [svcSearch, setSvcSearch] = useState('');
  const [svcSearchFocused, setSvcSearchFocused] = useState(false);
  const [svcFilterMode, setSvcFilterMode] = useState<'all' | 'favorites' | 'recent' | 'popular'>('all');
  const [svcCategoryFilter, setSvcCategoryFilter] = useState<string>('all');
  const [svcPickerLimit, setSvcPickerLimit] = useState(50);
  const [dirCatalogLimit, setDirCatalogLimit] = useState(50);

  // Tickets states
  const [createTicketOpen, setCreateTicketOpen] = useState(false);
  const [activeTicket, setActiveTicket] = useState<{ ticket: TicketItem; messages: TicketMessageItem[] } | null>(null);
  const [tktSubject, setTktSubject] = useState('');
  const [tktCategory, setTktCategory] = useState('order');
  const [tktOrderId, setTktOrderId] = useState('');
  const [tktPriority, setTktPriority] = useState('medium');
  const [tktMessage, setTktMessage] = useState('');
  const [tktAttachment, setTktAttachment] = useState<{ name: string; dataUrl: string } | null>(null);
  const [replyMessage, setReplyMessage] = useState('');
  const [replyAttachment, setReplyAttachment] = useState<{ name: string; dataUrl: string } | null>(null);

  // Resources modal state
  const [activeBlog, setActiveBlog] = useState<BlogPostItem | null>(null);

  const siteName = bootstrap?.settings?.site_name || 'family Smm';
  const categories = bootstrap?.categories ?? [];
  const allServices = tailoredServices.length > 0 ? tailoredServices : (bootstrap?.services ?? []);
  const isAdmin = Boolean(user && user.role === 'super_admin');

  const loadUserWorkspace = useCallback(async () => {
    setLoadingData(true);
    setRefreshSpin(true);
    try {
      const [
        meData,
        svcData,
        tplData,
        ordersData,
        gwData,
        bankData,
        depData,
        txnData,
        tktData,
        refData,
        notifData,
        cpData,
        loginData,
        dashData,
      ] = await Promise.all([
        apiFetch<{ favoriteServiceIds: number[]; unreadNotifications: number }>('/api/user/me', {}, true),
        apiFetch<{ services: ServiceItem[]; recentServiceIds: number[] }>('/api/user/services', {}, true),
        apiFetch<{ templates: OrderTemplateItem[] }>('/api/user/order-templates', {}, true),
        apiFetch<{ orders: OrderItem[] }>('/api/user/orders', {}, true),
        apiFetch<{ gateways: PaymentGatewayItem[] }>('/api/user/gateways', {}, true),
        apiFetch<{ bankAccounts: BankAccountItem[] }>('/api/user/bank-accounts', {}, true),
        apiFetch<{ deposits: DepositItem[] }>('/api/user/deposits', {}, true),
        apiFetch<{ transactions: TransactionItem[] }>('/api/user/transactions', {}, true),
        apiFetch<{ tickets: TicketItem[] }>('/api/user/tickets', {}, true),
        apiFetch<{ referralCode: string; totalEarnings: string; referrals: Array<{ id: number; referredUsername: string; commissionRate: string; totalEarned: string; createdAt: string }> }>('/api/user/referrals', {}, true),
        apiFetch<{ notifications: NotificationItem[] }>('/api/user/notifications', {}, true),
        apiFetch<{ childPanels: ChildPanelItem[]; monthlyPrice: number }>('/api/user/child-panels', {}, true),
        apiFetch<{ loginHistory: LoginHistoryItem[] }>('/api/user/login-history', {}, true),
        apiFetch<{ dailyOrderSeries?: Array<{ day: string; count: number; spent: string }> }>('/api/user/dashboard-summary', {}, true),
      ]);
      setFavoriteIds(meData.favoriteServiceIds);
      setUnreadNotifs(meData.unreadNotifications);
      setTailoredServices(svcData.services);
      setRecentServiceIds(svcData.recentServiceIds);
      setOrderTemplates(tplData.templates);
      setOrders(ordersData.orders);
      setGateways(gwData.gateways);
      setBankAccounts(bankData.bankAccounts);
      setDeposits(depData.deposits);
      setTransactions(txnData.transactions);
      setTickets(tktData.tickets);
      setReferralData(refData);
      setNotifications(notifData.notifications);
      setChildPanels(cpData.childPanels);
      setChildPanelPrice(cpData.monthlyPrice);
      setLoginHistory(loginData.loginHistory);
      setDailySeries(dashData.dailyOrderSeries ?? []);
    } catch (err) {
      console.error('Load user workspace error:', err);
    } finally {
      setLoadingData(false);
      setTimeout(() => setRefreshSpin(false), 350);
    }
  }, []);

  useEffect(() => {
    loadUserWorkspace();
  }, [loadUserWorkspace]);

  useEffect(() => {
    if (allServices.length > 0 && selectedServiceId === 0) {
      setSelectedServiceId(allServices[0].id);
    }
  }, [allServices, selectedServiceId]);

  useEffect(() => {
    if (initialServiceId && allServices.some((s) => s.id === initialServiceId)) {
      setPlatformFilter('All');
      setSelectedCategoryId('all');
      setSelectedServiceId(initialServiceId);
      setOrderMode('single');
      setTab('new-order');
      onClearInitialService?.();
    }
  }, [initialServiceId, allServices, onClearInitialService]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (orderCatPickerOpen && catDropdownRef.current && !catDropdownRef.current.contains(target)) {
        setOrderCatPickerOpen(false);
      }
      if (orderSvcPickerOpen && svcDropdownRef.current && !svcDropdownRef.current.contains(target)) {
        setOrderSvcPickerOpen(false);
      }
      if (dirCatPickerOpen && dirCatDropdownRef.current && !dirCatDropdownRef.current.contains(target)) {
        setDirCatPickerOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOrderCatPickerOpen(false);
        setOrderSvcPickerOpen(false);
        setDirCatPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [orderCatPickerOpen, orderSvcPickerOpen, dirCatPickerOpen]);

  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);

  const filteredOrderCategories = useMemo(() => {
    if (platformFilter === 'All') return categories;
    const pf = platformFilter.toLowerCase();
    return categories.filter((c) => c.platform.toLowerCase().includes(pf) || c.name.toLowerCase().includes(pf));
  }, [categories, platformFilter]);

  const filteredOrderServices = useMemo(() => {
    let list = allServices;
    if (platformFilter !== 'All') {
      const pf = platformFilter.toLowerCase();
      list = list.filter((s) => {
        const cat = categoryMap.get(s.categoryId);
        return (
          (cat?.platform.toLowerCase().includes(pf) ?? false) ||
          (cat?.name.toLowerCase().includes(pf) ?? false) ||
          s.name.toLowerCase().includes(pf)
        );
      });
    }
    if (selectedCategoryId === 'favorites') {
      list = list.filter((s) => favoriteIds.includes(s.id));
    } else if (selectedCategoryId === 'recent') {
      list = list.filter((s) => recentServiceIds.includes(s.id));
    } else if (selectedCategoryId !== 'all') {
      list = list.filter((s) => s.categoryId === selectedCategoryId);
    }
    if (orderQuickSearch.trim()) {
      const q = orderQuickSearch.toLowerCase();
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          String(s.id).includes(q) ||
          (categoryMap.get(s.categoryId)?.name.toLowerCase().includes(q) ?? false),
      );
    }
    if (orderMode === 'dripfeed') {
      list = list.filter((s) => s.dripfeedEnabled);
    } else if (orderMode === 'subscription') {
      list = list.filter((s) => s.serviceType === 'subscriptions');
    }
    return list;
  }, [allServices, platformFilter, categoryMap, selectedCategoryId, favoriteIds, recentServiceIds, orderQuickSearch, orderMode]);

  const currentService = useMemo(
    () => filteredOrderServices.find((s) => s.id === selectedServiceId) ?? filteredOrderServices[0] ?? null,
    [selectedServiceId, filteredOrderServices],
  );

  const currentServiceCategory = currentService ? categoryMap.get(currentService.categoryId) : undefined;

  const estimatedOrderCharge = useMemo(() => {
    if (!currentService) return 0;
    const qty = Number(orderQuantity) || 0;
    const runs = orderMode === 'dripfeed' ? Math.max(1, Number(dripRuns) || 1) : 1;
    const totalQty = qty * runs;
    const discount = Number(user?.discountRate ?? 0);
    const effectiveRate = Number(currentService.ratePer1000) * (1 - discount / 100);
    return (totalQty / 1000) * effectiveRate;
  }, [currentService, orderQuantity, orderMode, dripRuns, user?.discountRate]);

  const switchTab = (next: UserTab) => {
    setTab(next);
    if (next === 'mass-order') setOrderMode('mass');
    else if (next === 'new-order' && orderMode === 'mass') setOrderMode('single');
    setMobileMenuOpen(false);
    setAccountMenuOpen(false);
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentService) return;
    setSubmittingOrder(true);
    try {
      const idempotencyKey = `ord-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await apiFetch<{ order: OrderItem }>(
        '/api/user/orders',
        {
          method: 'POST',
          body: JSON.stringify({
            serviceId: currentService.id,
            link: orderLink,
            quantity: Number(orderQuantity),
            orderMode,
            dripfeedRuns: orderMode === 'dripfeed' ? Number(dripRuns) : undefined,
            dripfeedInterval: orderMode === 'dripfeed' ? Number(dripInterval) : undefined,
            subscriptionPosts: orderMode === 'subscription' ? Number(subPosts) : undefined,
            subscriptionMin: orderMode === 'subscription' ? Number(subMin) : undefined,
            subscriptionMax: orderMode === 'subscription' ? Number(subMax) : undefined,
            subscriptionExpiry: orderMode === 'subscription' ? subExpiry : undefined,
            customComments: currentService.serviceType === 'custom_comments' ? customComments : undefined,
            idempotencyKey,
          }),
        },
        true,
      );
      notify(`Order #${res.order.orderNumber} placed successfully!`, 'success');
      setOrderLink('');
      setCustomComments('');
      await Promise.all([refreshBootstrap(), loadUserWorkspace()]);
      setTab(orderMode === 'dripfeed' ? 'dripfeed' : orderMode === 'subscription' ? 'subscriptions' : 'orders');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Order failed.', 'error');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleSaveTemplate = async () => {
    if (!currentService || !orderLink.trim() || !templateName.trim()) {
      notify('Enter a template name and target link first.', 'error');
      return;
    }
    setSavingTemplate(true);
    try {
      await apiFetch(
        '/api/user/order-templates',
        {
          method: 'POST',
          body: JSON.stringify({
            name: templateName,
            serviceId: currentService.id,
            link: orderLink,
            quantity: Number(orderQuantity) || currentService.minQuantity,
          }),
        },
        true,
      );
      setTemplateName('');
      notify('Order template saved.', 'success');
      await loadUserWorkspace();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to save template.', 'error');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleMassOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingOrder(true);
    try {
      const res = await apiFetch<{
        total: number;
        succeeded: number;
        failed: number;
        results: Array<{ line: string; ok: boolean; orderNumber?: number; error?: string }>;
      }>(
        '/api/user/orders/mass',
        { method: 'POST', body: JSON.stringify({ lines: massLines }) },
        true,
      );
      setMassResult(res.results);
      notify(`Mass order processed: ${res.succeeded} succeeded, ${res.failed} failed.`, res.failed === 0 ? 'success' : 'info');
      await Promise.all([refreshBootstrap(), loadUserWorkspace()]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Mass order failed.', 'error');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleToggleFavorite = async (serviceId: number) => {
    try {
      const res = await apiFetch<{ favorited: boolean }>(`/api/user/favorites/${serviceId}`, { method: 'POST' }, true);
      setFavoriteIds((prev) => (res.favorited ? [...prev, serviceId] : prev.filter((id) => id !== serviceId)));
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to update favorite.', 'error');
    }
  };

  const handleOrderRefill = async (orderId: number) => {
    try {
      await apiFetch(`/api/user/orders/${orderId}/refill`, { method: 'POST' }, true);
      notify('Refill request submitted.', 'success');
      await loadUserWorkspace();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Refill failed.', 'error');
    }
  };

  const handleOrderCancel = async (orderId: number) => {
    try {
      const res = await apiFetch<{ refunded: boolean; message?: string }>(`/api/user/orders/${orderId}/cancel`, { method: 'POST' }, true);
      notify(res.refunded ? 'Order canceled and refunded to wallet.' : res.message || 'Cancellation requested.', 'success');
      await Promise.all([refreshBootstrap(), loadUserWorkspace()]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Cancel failed.', 'error');
    }
  };

  const handleBulkOrderAction = async (action: 'refill' | 'cancel') => {
    if (selectedOrderIds.length === 0) return;
    try {
      const res = await apiFetch<{ processed: number; errors: string[] }>(
        '/api/user/orders/bulk',
        { method: 'POST', body: JSON.stringify({ orderIds: selectedOrderIds, action }) },
        true,
      );
      notify(`Bulk ${action}: ${res.processed} processed${res.errors.length ? `, ${res.errors.length} skipped` : ''}.`, 'success');
      setSelectedOrderIds([]);
      await Promise.all([refreshBootstrap(), loadUserWorkspace()]);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Bulk action failed.', 'error');
    }
  };

  const handleSubscriptionAction = async (orderId: number, action: 'pause' | 'resume' | 'cancel') => {
    try {
      await apiFetch(`/api/user/orders/${orderId}/subscription`, { method: 'POST', body: JSON.stringify({ action }) }, true);
      notify(`Subscription ${action}d.`, 'success');
      await loadUserWorkspace();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Subscription action failed.', 'error');
    }
  };

  const openOrderDetails = async (orderId: number) => {
    try {
      const data = await apiFetch<OrderItem & { logs: Array<{ id: number; action: string; details: string; createdAt: string }> }>(
        `/api/user/orders/${orderId}`,
        {},
        true,
      );
      setDetailOrder(data);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Failed to load order details.', 'error');
    }
  };

  const handleImageAttachment = (file: File | undefined, target: 'new' | 'reply') => {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 900_000) {
      notify('Attachment must be an image under 900KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const obj = { name: file.name, dataUrl: String(reader.result) };
      if (target === 'new') setTktAttachment(obj);
      else setReplyAttachment(obj);
    };
    reader.readAsDataURL(file);
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch(
        '/api/user/tickets',
        {
          method: 'POST',
          body: JSON.stringify({
            subject: tktSubject,
            category: tktCategory,
            relatedOrderId: tktOrderId,
            priority: tktPriority,
            message: tktMessage,
            attachmentName: tktAttachment?.name,
            attachmentDataUrl: tktAttachment?.dataUrl,
          }),
        },
        true,
      );
      notify('Support ticket created.', 'success');
      setCreateTicketOpen(false);
      setTktSubject('');
      setTktOrderId('');
      setTktMessage('');
      setTktAttachment(null);
      await loadUserWorkspace();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Ticket creation failed.', 'error');
    }
  };

  const openTicketThread = async (ticketId: number) => {
    const res = await apiFetch<{ ticket: TicketItem; messages: TicketMessageItem[] }>(`/api/user/tickets/${ticketId}`, {}, true);
    setActiveTicket(res);
  };

  const handleReplyTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !replyMessage.trim()) return;
    try {
      await apiFetch(
        `/api/user/tickets/${activeTicket.ticket.id}/reply`,
        {
          method: 'POST',
          body: JSON.stringify({
            message: replyMessage,
            attachmentName: replyAttachment?.name,
            attachmentDataUrl: replyAttachment?.dataUrl,
          }),
        },
        true,
      );
      setReplyMessage('');
      setReplyAttachment(null);
      await openTicketThread(activeTicket.ticket.id);
      await loadUserWorkspace();
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : 'Reply failed.', 'error');
    }
  };

  const markNotificationsRead = async () => {
    await apiFetch('/api/user/notifications/read-all', { method: 'POST' }, true);
    setUnreadNotifs(0);
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  // Filtered Orders for orders / dripfeed / subscriptions views
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (tab === 'dripfeed' && o.orderMode !== 'dripfeed') return false;
      if (tab === 'subscriptions' && o.orderMode !== 'subscription') return false;
      if (orderServiceFilter !== 'all' && String(o.serviceId) !== orderServiceFilter) return false;
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (orderDateFrom && new Date(o.createdAt) < new Date(orderDateFrom)) return false;
      if (orderDateTo) {
        const toEnd = new Date(orderDateTo);
        toEnd.setHours(23, 59, 59, 999);
        if (new Date(o.createdAt) > toEnd) return false;
      }
      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase();
        return (
          String(o.orderNumber).includes(q) ||
          o.link.toLowerCase().includes(q) ||
          o.serviceName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, tab, orderServiceFilter, orderStatusFilter, orderDateFrom, orderDateTo, orderSearch]);

  const PAGE_SIZE = 10;
  const totalOrderPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const safeOrderPage = Math.min(orderPage, totalOrderPages);
  const paginatedOrders = useMemo(() => {
    const start = (safeOrderPage - 1) * PAGE_SIZE;
    return filteredOrders.slice(start, start + PAGE_SIZE);
  }, [filteredOrders, safeOrderPage]);

  // Services Directory Filtering + Instant Suggestions
  const popularServiceIds = useMemo(() => {
    const counts = new Map<number, number>();
    for (const o of orders) counts.set(o.serviceId, (counts.get(o.serviceId) ?? 0) + 1);
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map((e) => e[0]);
  }, [orders]);

  const filteredDirectoryServices = useMemo(() => {
    return allServices.filter((s) => {
      if (svcFilterMode === 'favorites' && !favoriteIds.includes(s.id)) return false;
      if (svcFilterMode === 'recent' && !recentServiceIds.includes(s.id)) return false;
      if (svcFilterMode === 'popular' && popularServiceIds.length > 0 && !popularServiceIds.includes(s.id)) return false;
      if (svcCategoryFilter !== 'all' && String(s.categoryId) !== svcCategoryFilter) return false;
      if (svcSearch.trim()) {
        const q = svcSearch.toLowerCase();
        const cat = categoryMap.get(s.categoryId);
        return (
          s.name.toLowerCase().includes(q) ||
          String(s.id).includes(q) ||
          (cat?.name.toLowerCase().includes(q) ?? false) ||
          (cat?.platform.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [allServices, svcFilterMode, favoriteIds, recentServiceIds, popularServiceIds, svcCategoryFilter, svcSearch, categoryMap]);

  const searchSuggestions = useMemo(() => {
    if (!svcSearch.trim()) return [];
    const q = svcSearch.toLowerCase();
    return allServices.filter((s) => s.name.toLowerCase().includes(q) || String(s.id).includes(q)).slice(0, 6);
  }, [allServices, svcSearch]);

  const openTicketsCount = tickets.filter((t) => t.status !== 'closed').length;

  const primarySidebarLinks: Array<{ id: UserTab; label: string; icon: IosIconName; badge?: number }> = [
    { id: 'new-order', label: 'New Order', icon: 'briefcase' },
    { id: 'mass-order', label: 'Mass Order', icon: 'layers' },
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { id: 'orders', label: 'Orders', icon: 'list' },
    { id: 'services', label: 'Services', icon: 'sparkles' },
    { id: 'add-funds', label: 'Add Funds', icon: 'wallet' },
    { id: 'tickets', label: 'Support Box', icon: 'chats', badge: openTicketsCount || undefined },
  ];

  const moreSidebarLinks: Array<{ id: UserTab; label: string; icon: IosIconName }> = [
    { id: 'dripfeed', label: 'Drip-Feed', icon: 'star_refresh' },
    { id: 'subscriptions', label: 'Subscriptions', icon: 'clock' },
    { id: 'transactions', label: 'Transactions', icon: 'dollar_sync' },
    { id: 'referrals', label: 'Referrals', icon: 'users_vip' },
    { id: 'child-panels', label: 'Child Panels', icon: 'monitor' },
    { id: 'api', label: 'API Docs', icon: 'code' },
    { id: 'profile', label: 'Profile & Security', icon: 'settings' },
    { id: 'resources', label: 'Updates & FAQ', icon: 'blog' },
  ];

  const allNavFlat = [...primarySidebarLinks, ...moreSidebarLinks];

  const initials = (user?.fullName || user?.username || 'U')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const completedOrdersCount = orders.filter((o) => o.status === 'completed').length;

  const inputCls =
    'w-full px-3.5 py-2.5 text-sm rounded-[12px] bg-white dark:bg-[#16202C] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all';

  const renderSidebarBody = (isMobile: boolean) => (
    <>
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <button type="button" onClick={onGoPublic} className="flex items-center gap-2.5 cursor-pointer text-left">
          <SmmGenBrandMark surface="dark" />
          <span className="text-lg font-bold text-white font-display tracking-tight">{siteName}</span>
        </button>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close drawer"
            className="w-8 h-8 rounded-[10px] bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Centered Emerald-Slate Profile Card */}
      <div className="p-4 shrink-0">
        <div className="rounded-[16px] bg-white/[0.06] border border-white/10 p-4 flex flex-col items-center text-center gap-2">
          <div className="w-12 h-12 rounded-full bg-emerald-600 border-2 border-white/25 text-white flex items-center justify-center font-bold text-sm shadow-md">
            {initials}
          </div>
          <div className="px-3 py-1 rounded-[10px] bg-emerald-500/20 border border-emerald-400/30 text-emerald-100 font-mono text-xs font-bold tabular-nums">
            {formatMoney(user?.balance ?? 0, 2)}
          </div>
          <div className="text-sm font-semibold text-white truncate max-w-full">{user?.username}</div>
        </div>
      </div>

      {/* Uncluttered Primary Links + Collapsible More Menu */}
      <nav className="flex-1 overflow-y-auto px-3 pb-3 space-y-1">
        {primarySidebarLinks.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id)}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm font-semibold rounded-[12px] transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950/40'
                  : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <IosGlassIcon name={item.icon} size="xs" surface="dark" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-[6px] bg-amber-400 text-slate-950 shrink-0">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}

        {/* Collapsible More Menu */}
        <div className="pt-2">
          <button
            type="button"
            onClick={() => setMoreMenuOpen((prev) => !prev)}
            className="w-full flex items-center justify-between px-3.5 py-2 text-xs font-semibold text-white bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 rounded-[12px] transition-colors cursor-pointer"
          >
            <span>More Menu</span>
            <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${moreMenuOpen ? 'rotate-180' : ''}`} />
          </button>

          <AnimatePresence>
            {moreMenuOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden pt-1.5 space-y-1 pl-1"
              >
                {moreSidebarLinks.map((item) => {
                  const active = tab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => switchTab(item.id)}
                      className={`w-full flex items-center gap-2.5 px-3 py-1.5 text-xs font-semibold rounded-[10px] transition-all cursor-pointer ${
                        active
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-300/85 hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      <IosGlassIcon name={item.icon} size="xs" surface="dark" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </nav>

      {/* Bottom Easy Admin Switch & 1-Tap Logout */}
      <div className="p-3 border-t border-white/10 space-y-1.5 shrink-0">
        {isAdmin && onSwitchToAdmin && (
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onSwitchToAdmin();
            }}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/20 rounded-[12px] transition-colors cursor-pointer"
          >
            <IosGlassIcon name="crown" size="xs" surface="dark" />
            Owner Admin Console
          </button>
        )}
        <button
          type="button"
          onClick={logout}
          className="w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-rose-200 bg-rose-500/15 hover:bg-rose-500/25 rounded-[12px] transition-colors cursor-pointer"
        >
          <IosGlassIcon name="logout" size="xs" surface="dark" />
          Sign Out / Logout
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0A0F14] text-slate-900 dark:text-slate-100 flex transition-colors duration-200">
      {/* Desktop Deep Emerald Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 smm-cosmic-sidebar text-white shrink-0 sticky top-0 h-screen shadow-xl">
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.div
              initial={{ x: -290 }}
              animate={{ x: 0 }}
              exit={{ x: -290 }}
              transition={{ type: 'spring', damping: 28, stiffness: 310 }}
              className="relative w-72 max-w-[85vw] smm-cosmic-sidebar text-white h-full flex flex-col z-10 shadow-2xl"
            >
              {renderSidebarBody(true)}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean iOS Header */}
        <header className="sticky top-0 z-30 h-16 ios-glass-header border-b border-slate-200/70 dark:border-white/10 px-3 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/10 rounded-xl cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden flex items-center gap-2">
              <SmmGenBrandMark size="sm" />
              <span className="font-extrabold font-display text-sm text-slate-900 dark:text-white">{siteName}</span>
            </div>
            <div className="hidden lg:block text-sm text-slate-500 dark:text-slate-400 truncate">
              {siteName} <span aria-hidden="true">/</span>{' '}
              <span className="font-bold text-slate-900 dark:text-white">{allNavFlat.find((n) => n.id === tab)?.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Currency Switcher Box */}
            <CurrencySelector />

            {/* Quick Telegram & WhatsApp icons */}
            <button
              type="button"
              onClick={() => switchTab('tickets')}
              title="Telegram / Support"
              aria-label="Telegram Support"
              className="hidden sm:flex hover:scale-105 transition-transform cursor-pointer"
            >
              <BrandGlassIcon name="telegram" alt="Telegram" size="sm" tone="glass" />
            </button>
            <button
              type="button"
              onClick={() => switchTab('tickets')}
              title="WhatsApp / Live Chat"
              aria-label="WhatsApp Support"
              className="hidden sm:flex hover:scale-105 transition-transform cursor-pointer"
            >
              <BrandGlassIcon name="whatsapp" alt="WhatsApp" size="sm" tone="glass" />
            </button>

            {/* Reload Workspace button */}
            <button
              type="button"
              onClick={loadUserWorkspace}
              title="Refresh data"
              aria-label="Refresh workspace"
              className="hover:scale-105 transition-transform cursor-pointer"
            >
              <IosGlassIcon
                name="refresh"
                alt="Refresh"
                size="sm"
                tone="emerald"
                imgClassName={refreshSpin ? 'animate-spin' : ''}
              />
            </button>

            {/* Light / Dark Moon Toggle */}
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle Light/Dark Theme"
              className="hover:scale-105 transition-transform cursor-pointer"
            >
              <IosGlassIcon
                name={darkMode ? 'sun' : 'moon'}
                alt={darkMode ? 'Light mode' : 'Dark mode'}
                size="sm"
                tone={darkMode ? 'amber' : 'slate'}
              />
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen(!notifOpen);
                  setAccountMenuOpen(false);
                  if (!notifOpen && unreadNotifs > 0) markNotificationsRead();
                }}
                aria-label="Notifications"
                className="relative hover:scale-105 transition-transform cursor-pointer"
              >
                <IosGlassIcon name="bell" alt="Notifications" size="sm" tone="emerald" />
                {unreadNotifs > 0 && (
                  <span className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 flex items-center justify-center text-[10px] font-bold bg-rose-500 text-white rounded-full shadow-xs">
                    {unreadNotifs}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 ios-glass-card rounded-[14px] shadow-2xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">Notifications</span>
                    <button type="button" onClick={markNotificationsRead} className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/10">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-xs text-slate-400 text-center">No notifications yet.</div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="p-3.5 text-xs space-y-1">
                          <div className="font-semibold text-slate-900 dark:text-white">{n.title}</div>
                          <div className="text-slate-500 dark:text-slate-400">{n.message}</div>
                          <div className="text-[11px] text-slate-400">{new Date(n.createdAt).toLocaleString()}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Avatar + Easy Logout Popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(!accountMenuOpen);
                  setNotifOpen(false);
                }}
                aria-label="Account Menu"
                className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-[10px] bg-white dark:bg-white/10 border border-slate-200 dark:border-white/15 hover:border-emerald-400 transition-all cursor-pointer"
              >
                <div className="w-7 h-7 rounded-[8px] bg-emerald-600 text-white text-[11px] font-bold flex items-center justify-center">
                  {initials}
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 ios-glass-card rounded-[14px] shadow-2xl z-40 overflow-hidden p-2 space-y-1">
                  <div className="px-3 py-2 border-b border-slate-200/70 dark:border-white/10 mb-1">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{user?.fullName || user?.username}</div>
                    <div className="text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-300">
                      Balance: {formatMoney(user?.balance ?? 0, 2)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchTab('add-funds')}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-[10px] text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <IosGlassIcon name="wallet" size="xs" tone="amber" /> Add Funds
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab('profile')}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-[10px] text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <IosGlassIcon name="settings" size="xs" tone="emerald" /> Profile & Appearance
                  </button>
                  {isAdmin && onSwitchToAdmin && (
                    <button
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSwitchToAdmin();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-[10px] text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-500/15 cursor-pointer"
                    >
                      <IosGlassIcon name="crown" size="xs" tone="amber" /> Admin Console
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={logout}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-[10px] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer"
                  >
                    <IosGlassIcon name="logout" size="xs" tone="rose" /> Sign Out / Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-5">
          {/* 1. DASHBOARD */}
          {tab === 'dashboard' && (
            <UserDashboardView
              orders={orders}
              transactions={transactions}
              notifications={notifications}
              dailySeries={dailySeries}
              onNavigateTab={(t) => switchTab(t as UserTab)}
            />
          )}

          {/* 2. NEW ORDER / MASS ORDER */}
          {(tab === 'new-order' || tab === 'mass-order') && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
              {/* 2x2 Summary Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="ios-glass-card rounded-[12px] p-3.5 sm:p-4 flex items-center gap-3">
                  <IosGlassIcon name="user_filled" alt="Username" size="md" tone="sky" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">{user?.username}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Username</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => switchTab('add-funds')}
                  className="ios-glass-card rounded-[14px] p-3.5 sm:p-4 flex items-center gap-3 text-left hover:border-emerald-400 transition-all cursor-pointer"
                >
                  <IosGlassIcon name="wallet" alt="Balance" size="md" tone="amber" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold font-mono text-slate-900 dark:text-white tabular-nums truncate">
                      {formatMoney(user?.balance ?? 0, 2)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Balance</div>
                  </div>
                </button>

                <div className="ios-glass-card rounded-[14px] p-3.5 sm:p-4 flex items-center gap-3">
                  <IosGlassIcon name="dollar_up" alt="Total Spent" size="md" tone="emerald" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold font-mono text-slate-900 dark:text-white tabular-nums truncate">
                      {formatMoney(user?.spent ?? 0, 2)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Spent</div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => switchTab('orders')}
                  className="ios-glass-card rounded-[14px] p-3.5 sm:p-4 flex items-center gap-3 text-left hover:border-emerald-400 transition-all cursor-pointer"
                >
                  <IosGlassIcon name="briefcase" alt="Your Orders" size="md" tone="emerald" />
                  <div className="min-w-0">
                    <div className="text-sm font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                      {orders.length}{' '}
                      <span className="text-[11px] font-normal text-slate-400">({completedOrdersCount} done)</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Your Orders</div>
                  </div>
                </button>
              </div>

              {/* 4x4 Interactive Platform Filter Grid */}
              <div className="ios-glass-card rounded-[16px] p-4 space-y-2.5">
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {PLATFORM_GRID_ITEMS.map((item) => {
                    const active = platformFilter === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        title={item.label}
                        onClick={() => {
                          setPlatformFilter(item.id);
                          setSelectedCategoryId('all');
                        }}
                        className={`h-11 rounded-[12px] flex items-center justify-center transition-all cursor-pointer ${
                          active
                            ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20 ring-2 ring-emerald-400/50'
                            : 'bg-slate-50 dark:bg-white/[0.04] hover:bg-emerald-50/70 dark:hover:bg-white/[0.09] border border-slate-200 dark:border-white/10'
                        }`}
                      >
                        {item.id === 'All' ? (
                          <IosGlassIcon
                            name="globe"
                            alt="All platforms"
                            size="sm"
                            surface={active ? 'dark' : undefined}
                            tone="emerald"
                          />
                        ) : (
                          <IosPlatformLogo platform={item.id} size="sm" />
                        )}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlatformFilter('All');
                    setSelectedCategoryId('all');
                  }}
                  className="w-full py-2 px-4 rounded-[12px] bg-slate-100 dark:bg-white/[0.06] hover:bg-slate-200/80 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>{platformFilter === 'All' ? 'All platforms' : `Filtered: ${platformFilter} (Click to show all)`}</span>
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 ios-glass-card rounded-[16px] p-5 sm:p-6 space-y-5">
                  {/* New Order / Mass Order Mode Switcher */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setOrderMode('single');
                          setTab('new-order');
                        }}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[12px] transition-all cursor-pointer ${
                          orderMode === 'single'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70'
                        }`}
                      >
                        <IosGlassIcon name="briefcase" size="xs" surface={orderMode === 'single' ? 'dark' : undefined} /> New Order
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOrderMode('mass');
                          setTab('mass-order');
                        }}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-[12px] transition-all cursor-pointer ${
                          orderMode === 'mass'
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-slate-100 dark:bg-white/[0.06] border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70'
                        }`}
                      >
                        <IosGlassIcon name="layers" size="xs" surface={orderMode === 'mass' ? 'dark' : undefined} /> Mass Order
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setOrderMode('dripfeed');
                          setTab('new-order');
                        }}
                        className={`px-3 py-1.5 text-[11px] font-semibold rounded-[10px] transition-colors cursor-pointer ${
                          orderMode === 'dripfeed'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                        }`}
                      >
                        Drip-Feed
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setOrderMode('subscription');
                          setTab('new-order');
                        }}
                        className={`px-3 py-1.5 text-[11px] font-semibold rounded-[10px] transition-colors cursor-pointer ${
                          orderMode === 'subscription'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10'
                        }`}
                      >
                        Subscription
                      </button>
                    </div>
                  </div>

                  {orderMode === 'mass' ? (
                    <form onSubmit={handleMassOrder} className="space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                          One order per line: <code className="font-mono text-emerald-600 dark:text-emerald-300">service_id | link | quantity</code>
                        </label>
                        <textarea
                          rows={9}
                          required
                          value={massLines}
                          onChange={(e) => setMassLines(e.target.value)}
                          placeholder={`1 | https://instagram.com/brand_one | 1000\n5 | https://tiktok.com/@creator/video/123 | 5000`}
                          className={`${inputCls} font-mono text-xs`}
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={submittingOrder}
                        className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-[12px] transition-all cursor-pointer disabled:opacity-50 shadow-sm"
                      >
                        {submittingOrder ? 'Processing Batch...' : 'Submit Mass Order'}
                      </button>

                      {massResult && (
                        <div className="border border-slate-200/70 dark:border-white/10 rounded-[12px] divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
                          {massResult.map((r, idx) => (
                            <div key={idx} className="p-3 flex items-center justify-between gap-2">
                              <span className="font-mono truncate">{r.line}</span>
                              {r.ok ? (
                                <span className="text-emerald-600 dark:text-emerald-400 font-bold shrink-0">#{r.orderNumber} Placed</span>
                              ) : (
                                <span className="text-rose-600 dark:text-rose-400 shrink-0">{r.error}</span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </form>
                  ) : (
                    <form onSubmit={handlePlaceOrder} className="space-y-4">
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={orderQuickSearch}
                          onChange={(e) => setOrderQuickSearch(e.target.value)}
                          placeholder="Search service by name or ID..."
                          className={`${inputCls} pl-10`}
                        />
                      </div>

                      {orderTemplates.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 p-2.5 rounded-2xl bg-slate-50/90 dark:bg-white/5 border border-slate-200/70 dark:border-white/10 text-xs">
                          <span className="font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                            <IosGlassIcon name="bookmark" size="xs" tone="emerald" /> Templates:
                          </span>
                          {orderTemplates.map((tpl) => (
                            <span key={tpl.id} className="inline-flex items-center gap-1 px-2.5 py-1 bg-white dark:bg-[#16202C] border border-slate-200 dark:border-white/10 rounded-xl">
                              <button
                                type="button"
                                onClick={() => {
                                  setPlatformFilter('All');
                                  setSelectedCategoryId('all');
                                  setSelectedServiceId(tpl.serviceId);
                                  setOrderLink(tpl.link);
                                  setOrderQuantity(String(tpl.quantity));
                                  notify(`Loaded template "${tpl.name}".`, 'info');
                                }}
                                className="font-semibold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer"
                              >
                                {tpl.name}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await apiFetch(`/api/user/order-templates/${tpl.id}`, { method: 'DELETE' }, true);
                                  await loadUserWorkspace();
                                }}
                                className="text-slate-400 hover:text-rose-500 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Inline Anchored Category Dropdown Box */}
                      <div ref={catDropdownRef} className="relative">
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">Category</label>
                        <button
                          type="button"
                          onClick={() => {
                            setOrderCatPickerOpen((prev) => !prev);
                            setOrderSvcPickerOpen(false);
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-[12px] bg-white dark:bg-[#16202C] border transition-all flex items-center justify-between gap-3 text-left cursor-pointer ${
                            orderCatPickerOpen
                              ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 dark:border-white/10 hover:border-emerald-400'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {selectedCategoryId === 'all' ? (
                              <IosGlassIcon name="globe" size="sm" tone="emerald" />
                            ) : selectedCategoryId === 'favorites' ? (
                              <IosGlassIcon name="star" size="sm" tone="amber" />
                            ) : selectedCategoryId === 'recent' ? (
                              <IosGlassIcon name="clock" size="sm" tone="sky" />
                            ) : (
                              <IosPlatformLogo
                                platform={filteredOrderCategories.find((c) => c.id === selectedCategoryId)?.platform || 'Social'}
                                size="sm"
                              />
                            )}
                            <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {selectedCategoryId === 'all'
                                ? `All Categories (${filteredOrderCategories.length})`
                                : selectedCategoryId === 'favorites'
                                  ? `Favorite Services (${favoriteIds.length})`
                                  : selectedCategoryId === 'recent'
                                    ? `Recently Ordered (${recentServiceIds.length})`
                                    : `${filteredOrderCategories.find((c) => c.id === selectedCategoryId)?.name ?? 'Select Category'}`}
                            </span>
                          </div>
                          <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${orderCatPickerOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {orderCatPickerOpen && (
                          <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white dark:bg-[#131C26] rounded-[16px] shadow-2xl border border-slate-200 dark:border-white/15 overflow-hidden">
                            <div className="p-2.5 border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03]">
                              <div className="relative">
                                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                  type="text"
                                  value={catDropdownQuery}
                                  onChange={(e) => setCatDropdownQuery(e.target.value)}
                                  placeholder="Filter categories..."
                                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[10px] bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                />
                              </div>
                            </div>
                            <div className="max-h-72 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/10">
                              {!catDropdownQuery.trim() && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedCategoryId('all');
                                      setOrderCatPickerOpen(false);
                                    }}
                                    className={`w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                      selectedCategoryId === 'all'
                                        ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 font-semibold'
                                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.05] text-slate-800 dark:text-slate-100'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2.5">
                                      <IosGlassIcon name="globe" size="xs" tone="emerald" />
                                      All Categories ({filteredOrderCategories.length})
                                    </span>
                                    {selectedCategoryId === 'all' && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedCategoryId('favorites');
                                      setOrderCatPickerOpen(false);
                                    }}
                                    className={`w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                      selectedCategoryId === 'favorites'
                                        ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 font-semibold'
                                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.05] text-slate-800 dark:text-slate-100'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2.5">
                                      <IosGlassIcon name="star" size="xs" tone="amber" />
                                      Favorite Services ({favoriteIds.length})
                                    </span>
                                    {selectedCategoryId === 'favorites' && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedCategoryId('recent');
                                      setOrderCatPickerOpen(false);
                                    }}
                                    className={`w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                      selectedCategoryId === 'recent'
                                        ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 font-semibold'
                                        : 'hover:bg-slate-50 dark:hover:bg-white/[0.05] text-slate-800 dark:text-slate-100'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2.5">
                                      <IosGlassIcon name="clock" size="xs" tone="sky" />
                                      Recently Ordered ({recentServiceIds.length})
                                    </span>
                                    {selectedCategoryId === 'recent' && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />}
                                  </button>
                                </>
                              )}
                              {filteredOrderCategories
                                .filter((c) => {
                                  const q = catDropdownQuery.trim().toLowerCase();
                                  return !q || c.name.toLowerCase().includes(q) || c.platform.toLowerCase().includes(q);
                                })
                                .map((cat) => {
                                  const active = selectedCategoryId === cat.id;
                                  return (
                                    <button
                                      key={cat.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedCategoryId(cat.id);
                                        setOrderCatPickerOpen(false);
                                      }}
                                      className={`w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                                        active
                                          ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 font-semibold'
                                          : 'hover:bg-slate-50 dark:hover:bg-white/[0.05] text-slate-800 dark:text-slate-100'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <IosPlatformLogo platform={cat.platform || cat.name} size="xs" />
                                        <span className="leading-snug truncate">{cat.name}</span>
                                      </div>
                                      {active && <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" />}
                                    </button>
                                  );
                                })}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Inline Anchored Service Dropdown Box */}
                      <div ref={svcDropdownRef} className="relative">
                        <div className="flex items-center justify-between mb-1.5">
                          <div className="flex items-center gap-2">
                            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200">Service</label>
                            {currentService && (
                              <span className="px-2 py-0.5 text-[11px] font-mono font-bold rounded-[8px] bg-emerald-600 text-white">
                                #{currentService.id}
                              </span>
                            )}
                          </div>
                          {currentService && (
                            <button
                              type="button"
                              onClick={() => handleToggleFavorite(currentService.id)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300 cursor-pointer"
                            >
                              <Star className={`w-3.5 h-3.5 ${favoriteIds.includes(currentService.id) ? 'fill-amber-400 text-amber-500' : ''}`} />
                              {favoriteIds.includes(currentService.id) ? 'Saved' : 'Favorite'}
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSvcPickerLimit(50);
                            setOrderSvcPickerOpen((prev) => !prev);
                            setOrderCatPickerOpen(false);
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-[12px] bg-white dark:bg-[#16202C] border transition-all flex items-center justify-between gap-3 text-left cursor-pointer ${
                            orderSvcPickerOpen
                              ? 'border-emerald-500 ring-2 ring-emerald-500/20'
                              : 'border-slate-200 dark:border-white/10 hover:border-emerald-400'
                          }`}
                        >
                          {currentService ? (
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <IosPlatformLogo platform={currentServiceCategory?.platform || currentService.name} size="sm" />
                              <div className="min-w-0 flex-1">
                                <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {currentService.name}
                                </div>
                                <div className="text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-300">
                                  {formatMoney(currentService.ratePer1000, 2)} / 1k · {filteredOrderServices.length} available
                                </div>
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs font-medium text-slate-400">
                              {filteredOrderServices.length === 0 ? 'No services match filter' : 'Select a service...'}
                            </span>
                          )}
                          <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${orderSvcPickerOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {orderSvcPickerOpen && (() => {
                          const q = svcDropdownQuery.trim().toLowerCase();
                          const searched = q
                            ? filteredOrderServices.filter(
                                (s) => s.name.toLowerCase().includes(q) || String(s.id).includes(q),
                              )
                            : filteredOrderServices;
                          const visibleSlice = searched.slice(0, svcPickerLimit);
                          return (
                            <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white dark:bg-[#131C26] rounded-[16px] shadow-2xl border border-slate-200 dark:border-white/15 overflow-hidden">
                              <div className="p-2.5 border-b border-slate-200/70 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] flex items-center gap-2">
                                <div className="relative flex-1">
                                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                  <input
                                    type="text"
                                    value={svcDropdownQuery}
                                    onChange={(e) => {
                                      setSvcDropdownQuery(e.target.value);
                                      setSvcPickerLimit(50);
                                    }}
                                    placeholder="Search by service name or ID..."
                                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-[10px] bg-white dark:bg-[#111827] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                                  />
                                </div>
                                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 shrink-0 px-1">
                                  {searched.length} items
                                </span>
                              </div>
                              <div className="max-h-80 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/10">
                                {visibleSlice.map((s) => {
                                  const active = currentService?.id === s.id;
                                  const cat = categoryMap.get(s.categoryId);
                                  return (
                                    <div
                                      key={s.id}
                                      role="button"
                                      tabIndex={0}
                                      onClick={() => {
                                        setSelectedServiceId(s.id);
                                        setOrderSvcPickerOpen(false);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                          e.preventDefault();
                                          setSelectedServiceId(s.id);
                                          setOrderSvcPickerOpen(false);
                                        }
                                      }}
                                      className={`w-full px-3.5 py-2.5 text-left transition-colors cursor-pointer flex items-start justify-between gap-2.5 ${
                                        active
                                          ? 'bg-emerald-50 dark:bg-emerald-500/20'
                                          : 'hover:bg-slate-50 dark:hover:bg-white/[0.05]'
                                      }`}
                                    >
                                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                                        <div className="pt-0.5 shrink-0">
                                          <IosPlatformLogo platform={cat?.platform || s.name} size="xs" />
                                        </div>
                                        <div className="min-w-0 space-y-1">
                                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                            <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold rounded-[6px] bg-emerald-600 text-white shrink-0">
                                              #{s.id}
                                            </span>
                                            <span className="font-semibold text-slate-900 dark:text-white leading-snug">
                                              {s.name}
                                            </span>
                                          </div>
                                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                                            <span className="font-mono">Min {s.minQuantity.toLocaleString()}–Max {s.maxQuantity.toLocaleString()}</span>
                                            <span>· {s.avgTime}</span>
                                            <span className={s.refillEnabled ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-slate-400'}>
                                              · {s.refillEnabled ? `REFILL ${s.refillDays}D` : 'NO REFILL'}
                                            </span>
                                          </div>
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2 shrink-0">
                                        <div className="text-right">
                                          <div className="font-mono font-bold text-xs text-emerald-700 dark:text-emerald-300 tabular-nums">
                                            {formatMoney(s.ratePer1000, 2)}
                                          </div>
                                          <div className="text-[10px] text-slate-400">per 1000</div>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleToggleFavorite(s.id);
                                          }}
                                          aria-label="Toggle favorite"
                                          className="p-1 rounded-[6px] hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer"
                                        >
                                          <Star className={`w-3.5 h-3.5 ${favoriteIds.includes(s.id) ? 'fill-amber-400 text-amber-500' : 'text-slate-300 dark:text-slate-600'}`} />
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                                {searched.length > visibleSlice.length && (
                                  <div className="p-2.5 text-center bg-slate-50/70 dark:bg-white/[0.02]">
                                    <button
                                      type="button"
                                      onClick={() => setSvcPickerLimit((prev) => prev + 50)}
                                      className="px-4 py-1.5 rounded-[10px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                                    >
                                      Show 50 more ({searched.length - visibleSlice.length} remaining)
                                    </button>
                                  </div>
                                )}
                                {searched.length === 0 && (
                                  <div className="py-8 text-center text-xs text-slate-400">
                                    No services match the current selection.
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      {currentService && (
                        <div className="px-4 py-2.5 rounded-[12px] bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20 text-xs font-medium text-emerald-950 dark:text-emerald-200 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>Rate: <strong className="font-mono">{formatMoney(currentService.ratePer1000, 2)}</strong></span>
                          <span>·</span>
                          <span>Min: <strong className="font-mono">{currentService.minQuantity.toLocaleString()}</strong></span>
                          <span>·</span>
                          <span>Max: <strong className="font-mono">{currentService.maxQuantity.toLocaleString()}</strong></span>
                          <span>·</span>
                          <span>Avg Time: <strong>{currentService.avgTime}</strong></span>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                          {orderMode === 'subscription' ? 'Target Username (without @)' : 'Link'}
                        </label>
                        <input
                          type="text"
                          required
                          value={orderLink}
                          onChange={(e) => setOrderLink(e.target.value)}
                          placeholder={orderMode === 'subscription' ? 'brand_handle' : 'https://...'}
                          className={inputCls}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">Quantity</label>
                          <input
                            type="number"
                            required
                            min={currentService?.minQuantity ?? 1}
                            max={currentService?.maxQuantity ?? 10000000}
                            value={orderQuantity}
                            onChange={(e) => setOrderQuantity(e.target.value)}
                            className={`${inputCls} font-mono tabular-nums`}
                          />
                        </div>

                        <div className="bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-[12px] p-3 flex flex-col justify-center">
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">Charge</div>
                          <div className="text-xl font-bold text-emerald-700 dark:text-emerald-300 font-mono tabular-nums">
                            {formatMoney(estimatedOrderCharge, 4)}
                          </div>
                        </div>
                      </div>

                      {orderMode === 'dripfeed' && (
                        <div className="grid grid-cols-2 gap-4 p-4 bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-[12px]">
                          <div>
                            <label className="block text-xs font-semibold mb-1">Runs</label>
                            <input
                              type="number"
                              min={2}
                              max={100}
                              value={dripRuns}
                              onChange={(e) => setDripRuns(e.target.value)}
                              className={`${inputCls} font-mono`}
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1">Interval (minutes)</label>
                            <input
                              type="number"
                              min={5}
                              max={1440}
                              value={dripInterval}
                              onChange={(e) => setDripInterval(e.target.value)}
                              className={`${inputCls} font-mono`}
                            />
                          </div>
                        </div>
                      )}

                      {orderMode === 'subscription' && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 rounded-[12px]">
                          <div>
                            <label className="block text-xs font-semibold mb-1">New Posts</label>
                            <input type="number" min={1} max={100} value={subPosts} onChange={(e) => setSubPosts(e.target.value)} className={`${inputCls} font-mono`} />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1">Min Qty</label>
                            <input type="number" value={subMin} onChange={(e) => setSubMin(e.target.value)} className={`${inputCls} font-mono`} />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1">Max Qty</label>
                            <input type="number" value={subMax} onChange={(e) => setSubMax(e.target.value)} className={`${inputCls} font-mono`} />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold mb-1">Expiry Date</label>
                            <input type="date" value={subExpiry} onChange={(e) => setSubExpiry(e.target.value)} className={inputCls} />
                          </div>
                        </div>
                      )}

                      {currentService?.serviceType === 'custom_comments' && (
                        <div>
                          <label className="block text-xs font-semibold mb-1">Custom Comments (one per line)</label>
                          <textarea
                            rows={4}
                            value={customComments}
                            onChange={(e) => setCustomComments(e.target.value)}
                            placeholder="Great video!\nAwesome content!"
                            className={inputCls}
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={submittingOrder || !currentService}
                        className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white text-sm font-semibold rounded-[12px] transition-all cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2 shadow-md shadow-emerald-600/20"
                      >
                        <IosGlassIcon name="send" size="xs" surface="dark" />
                        {submittingOrder ? 'Submitting Order...' : 'Submit Order'}
                      </button>

                      <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap gap-2">
                        <input
                          value={templateName}
                          onChange={(e) => setTemplateName(e.target.value)}
                          placeholder="Save link/qty as template..."
                          className="flex-1 min-w-[180px] px-3 py-1.5 text-xs rounded-[10px] bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10"
                        />
                        <button
                          type="button"
                          disabled={savingTemplate}
                          onClick={handleSaveTemplate}
                          className="px-3.5 py-1.5 text-xs font-semibold border border-slate-200 dark:border-white/15 hover:border-emerald-500 text-emerald-700 dark:text-emerald-300 rounded-[10px] cursor-pointer"
                        >
                          Save Template
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Right Card: Service Details (Zero Provider Exposure) */}
                <div className="lg:col-span-5">
                  <div className="ios-glass-card rounded-[16px] p-6 space-y-5 sticky top-24">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display border-b border-slate-200/70 dark:border-white/10 pb-3">
                      Service Specification
                    </h3>
                    {currentService ? (
                      <div className="space-y-4">
                        <div className="flex flex-col items-center text-center gap-3 py-2">
                          <PlatformLogo platform={currentServiceCategory?.platform || currentService.name} size="lg" />
                          <div>
                            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-300">
                              {currentServiceCategory?.platform || 'Social Media'}
                            </div>
                            <h4 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{currentService.name}</h4>
                          </div>
                        </div>

                        <div className="space-y-2.5 text-xs border-t border-slate-200/70 dark:border-white/10 pt-4">
                          <div className="flex items-center gap-2.5 text-slate-800 dark:text-slate-200 font-medium">
                            <IosGlassIcon name="verified" size="xs" tone="emerald" />
                            <span>Service ID: #{currentService.id}</span>
                          </div>
                          <div className="flex items-center gap-2.5 text-slate-800 dark:text-slate-200 font-medium">
                            <IosGlassIcon name="stopwatch" size="xs" tone="sky" />
                            <span>Average Time: {currentService.avgTime}</span>
                          </div>
                          <div className="flex items-center gap-2.5 text-slate-800 dark:text-slate-200 font-medium">
                            <IosGlassIcon name="star_refresh" size="xs" tone={currentService.refillEnabled ? 'emerald' : 'slate'} />
                            <span>Refill: {currentService.refillEnabled ? `Yes (${currentService.refillDays} days)` : 'No'}</span>
                          </div>
                          <div className="flex items-center gap-2.5 text-slate-800 dark:text-slate-200 font-medium">
                            <IosGlassIcon name={currentService.cancelEnabled ? 'check_circle' : 'cancel'} size="xs" tone={currentService.cancelEnabled ? 'emerald' : 'slate'} />
                            <span>Cancellation: {currentService.cancelEnabled ? 'Supported' : 'Not Supported'}</span>
                          </div>
                        </div>

                        <div className="p-4 rounded-[12px] bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
                          <div className="font-bold text-slate-900 dark:text-white">Instructions & Notes</div>
                          <p>{currentService.description}</p>
                          {currentService.instructions && (
                            <p className="text-emerald-700 dark:text-emerald-300 font-medium">{currentService.instructions}</p>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400">Select a service to inspect its specifications.</p>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* 3. ORDERS / DRIP-FEED / SUBSCRIPTIONS */}
          {(tab === 'orders' || tab === 'dripfeed' || tab === 'subscriptions') && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">
                    {tab === 'dripfeed' ? 'Drip-Feed Orders' : tab === 'subscriptions' ? 'Subscriptions' : 'Orders'}
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Track, filter, refill, cancel, pause, and export your orders.</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadAuthenticatedFile('/api/user/orders/export', `orders-${Date.now()}.csv`, (m) => notify(m, 'error'))}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 ios-glass-card rounded-[12px] text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
                  >
                    <IosGlassIcon name="download" size="xs" tone="emerald" /> Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab('new-order')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-[12px] text-xs font-bold cursor-pointer shadow-md shadow-emerald-600/20"
                  >
                    <IosGlassIcon name="plus_circle" size="xs" surface="dark" /> New Order
                  </button>
                </div>
              </div>

              <div className="ios-glass-card rounded-[14px] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                <select
                  value={orderServiceFilter}
                  onChange={(e) => {
                    setOrderServiceFilter(e.target.value);
                    setOrderPage(1);
                  }}
                  className="lg:col-span-3 px-3 py-2 text-xs rounded-[10px] bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10"
                >
                  <option value="all" className="text-slate-900">All Services</option>
                  {allServices.map((s) => (
                    <option key={s.id} value={String(s.id)} className="text-slate-900">
                      #{s.id} · {s.name}
                    </option>
                  ))}
                </select>

                <select
                  value={orderStatusFilter}
                  onChange={(e) => {
                    setOrderStatusFilter(e.target.value);
                    setOrderPage(1);
                  }}
                  className="lg:col-span-2 px-3 py-2 text-xs rounded-[10px] bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10"
                >
                  {['all', 'pending', 'processing', 'in_progress', 'completed', 'partial', 'canceled', 'refunded'].map((st) => (
                    <option key={st} value={st} className="text-slate-900">
                      {st === 'all' ? 'All Status' : st.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  value={orderDateFrom}
                  onChange={(e) => {
                    setOrderDateFrom(e.target.value);
                    setOrderPage(1);
                  }}
                  aria-label="Date From"
                  className="lg:col-span-2 px-3 py-2 text-xs rounded-[10px] bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10"
                />
                <input
                  type="date"
                  value={orderDateTo}
                  onChange={(e) => {
                    setOrderDateTo(e.target.value);
                    setOrderPage(1);
                  }}
                  aria-label="Date To"
                  className="lg:col-span-2 px-3 py-2 text-xs rounded-[10px] bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10"
                />

                <div className="lg:col-span-3 relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={orderSearch}
                    onChange={(e) => {
                      setOrderSearch(e.target.value);
                      setOrderPage(1);
                    }}
                    placeholder="Order ID, link, service..."
                    className="w-full pl-8 pr-3 py-2 text-xs rounded-[10px] bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {selectedOrderIds.length > 0 && (
                <div className="bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-[12px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-emerald-800 dark:text-emerald-200">{selectedOrderIds.length} orders selected</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleBulkOrderAction('refill')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 smm-refill-gradient text-white font-extrabold rounded-[10px] shadow-md shadow-emerald-500/20 cursor-pointer"
                    >
                      <IosGlassIcon name="star_refresh" size="xs" surface="dark" />
                      Bulk Refill
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkOrderAction('cancel')}
                      className="px-3 py-1.5 bg-white dark:bg-white/10 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 font-bold rounded-[10px] cursor-pointer"
                    >
                      Bulk Cancel
                    </button>
                    <button type="button" onClick={() => setSelectedOrderIds([])} className="text-slate-500 dark:text-slate-400 px-2 cursor-pointer">
                      Clear
                    </button>
                  </div>
                </div>
              )}

              <div className="ios-glass-card rounded-[14px] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 text-slate-500 dark:text-slate-400 font-semibold">
                        <th className="py-3 px-3 w-8">
                          <input
                            type="checkbox"
                            checked={paginatedOrders.length > 0 && paginatedOrders.every((o) => selectedOrderIds.includes(o.id))}
                            onChange={(e) => setSelectedOrderIds(e.target.checked ? paginatedOrders.map((o) => o.id) : [])}
                          />
                        </th>
                        <th className="py-3 px-3">ID</th>
                        <th className="py-3 px-3">Service</th>
                        <th className="py-3 px-3">Link</th>
                        <th className="py-3 px-3 text-right">Quantity</th>
                        <th className="py-3 px-3 text-right">Charge</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 px-3">Date</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                      {paginatedOrders.map((o) => (
                        <tr key={o.id} className="hover:bg-emerald-50/40 dark:hover:bg-white/[0.03]">
                          <td className="py-3 px-3">
                            <input
                              type="checkbox"
                              checked={selectedOrderIds.includes(o.id)}
                              onChange={(e) =>
                                setSelectedOrderIds((prev) => (e.target.checked ? [...prev, o.id] : prev.filter((id) => id !== o.id)))
                              }
                            />
                          </td>
                          <td className="py-3 px-3 font-mono font-bold text-emerald-700 dark:text-emerald-300">#{o.orderNumber}</td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2 min-w-[180px]">
                              <PlatformLogo platform={o.platform || o.serviceName} size="sm" />
                              <div>
                                <div className="font-semibold text-slate-900 dark:text-white line-clamp-1">{o.serviceName}</div>
                                {o.orderMode === 'dripfeed' && (
                                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                    Drip: {o.dripfeedRuns}x / {o.dripfeedInterval}m
                                  </span>
                                )}
                                {o.orderMode === 'subscription' && (
                                  <span className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">
                                    Sub: {o.subscriptionPosts} posts ({o.subscriptionStatus || 'active'})
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 max-w-[160px] truncate text-slate-500 dark:text-slate-400">
                            <a href={o.link.startsWith('http') ? o.link : '#'} target="_blank" rel="noreferrer" className="hover:text-emerald-600 dark:hover:text-emerald-400 inline-flex items-center gap-1">
                              <span className="truncate">{o.link}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums">
                            <div>{o.quantity.toLocaleString()}</div>
                            {o.remains > 0 && <div className="text-[10px] text-slate-400">Rem: {o.remains}</div>}
                          </td>
                          <td className="py-3 px-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                            {formatMoney(o.charge, 3)}
                          </td>
                          <td className="py-3 px-3">
                            <UserStatusBadge status={o.status} />
                          </td>
                          <td className="py-3 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {new Date(o.createdAt).toLocaleDateString()}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {o.orderMode === 'subscription' && o.subscriptionStatus !== 'canceled' && (
                                <>
                                  {o.subscriptionStatus === 'paused' ? (
                                    <button
                                      type="button"
                                      onClick={() => handleSubscriptionAction(o.id, 'resume')}
                                      className="p-1.5 rounded-[10px] bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 cursor-pointer"
                                      title="Resume Subscription"
                                    >
                                      <Play className="w-3.5 h-3.5" />
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleSubscriptionAction(o.id, 'pause')}
                                      className="p-1.5 rounded-[10px] bg-amber-50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 cursor-pointer"
                                      title="Pause Subscription"
                                    >
                                      <Pause className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </>
                              )}
                              {o.refillEnabled && o.status === 'completed' && o.refillStatus === 'none' && (
                                <button
                                  type="button"
                                  onClick={() => handleOrderRefill(o.id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[10px] smm-refill-gradient text-white font-extrabold shadow-md shadow-emerald-500/25 hover:opacity-95 hover:-translate-y-0.5 active:scale-[0.98] transition-all cursor-pointer"
                                >
                                  <IosGlassIcon name="star_refresh" size="xs" surface="dark" />
                                  <span>Refill</span>
                                </button>
                              )}
                              {o.refillStatus === 'pending' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[10px] bg-amber-500/15 border border-amber-400/30 text-amber-700 dark:text-amber-300 text-[11px] font-bold">
                                  Refilling…
                                </span>
                              )}
                              {o.refillStatus === 'completed' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[10px] bg-emerald-500/15 border border-emerald-400/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold">
                                  Refilled
                                </span>
                              )}
                              {o.cancelEnabled && ['pending', 'processing', 'in_progress'].includes(o.status) && !o.cancelRequested && (
                                <button
                                  type="button"
                                  onClick={() => handleOrderCancel(o.id)}
                                  className="px-2.5 py-1.5 rounded-[10px] border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 font-bold hover:bg-rose-50 dark:hover:bg-rose-500/10 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openOrderDetails(o.id)}
                                className="px-3 py-1.5 rounded-[10px] bg-emerald-600 hover:bg-emerald-700 shadow-sm text-white font-bold cursor-pointer"
                              >
                                View
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {paginatedOrders.length === 0 && (
                        <tr>
                          <td colSpan={9} className="py-12 text-center text-slate-400">
                            {loadingData ? 'Loading orders...' : 'No orders found matching your filters.'}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Showing {filteredOrders.length === 0 ? 0 : (safeOrderPage - 1) * PAGE_SIZE + 1} to{' '}
                    {Math.min(safeOrderPage * PAGE_SIZE, filteredOrders.length)} of {filteredOrders.length} entries
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safeOrderPage <= 1}
                      onClick={() => setOrderPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 border border-slate-200 dark:border-white/10 rounded-[10px] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    {Array.from({ length: totalOrderPages }).slice(0, 6).map((_, idx) => {
                      const pNum = idx + 1;
                      return (
                        <button
                          key={pNum}
                          type="button"
                          onClick={() => setOrderPage(pNum)}
                          className={`px-2.5 py-1 rounded-[10px] font-bold cursor-pointer ${
                            safeOrderPage === pNum ? 'bg-emerald-600 hover:bg-emerald-700 shadow-sm text-white' : 'border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10'
                          }`}
                        >
                          {pNum}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      disabled={safeOrderPage >= totalOrderPages}
                      onClick={() => setOrderPage((p) => Math.min(totalOrderPages, p + 1))}
                      className="p-1.5 border border-slate-200 dark:border-white/10 rounded-[10px] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {detailOrder && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setDetailOrder(null)}>
                  <div className="ios-glass-card rounded-[14px] max-w-lg w-full p-6 space-y-4 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-3">
                      <div>
                        <div className="font-mono font-bold text-emerald-700 dark:text-emerald-300">Order #{detailOrder.orderNumber}</div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">{detailOrder.serviceName}</h3>
                      </div>
                      <button type="button" onClick={() => setDetailOrder(null)} className="p-1 text-slate-400 cursor-pointer">
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50/90 dark:bg-white/5 p-3.5 rounded-[12px] border border-slate-200/70 dark:border-white/10">
                      <div>Status: <strong className="capitalize">{detailOrder.status}</strong></div>
                      <div>Charge: <strong className="font-mono">{formatMoney(detailOrder.charge, 4)}</strong></div>
                      <div>Quantity: <strong className="font-mono">{detailOrder.quantity.toLocaleString()}</strong></div>
                      <div>Start / Remains: <strong className="font-mono">{detailOrder.startCount} / {detailOrder.remains}</strong></div>
                    </div>
                    <div className="text-xs">
                      <div className="font-bold text-slate-900 dark:text-white mb-1">Target Link</div>
                      <div className="p-2.5 bg-slate-50 dark:bg-white/5 rounded-[10px] font-mono break-all text-slate-500 dark:text-slate-300">{detailOrder.link}</div>
                    </div>
                    {detailOrder.refillEnabled && detailOrder.status === 'completed' && detailOrder.refillStatus === 'none' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await handleOrderRefill(detailOrder.id);
                          setDetailOrder(null);
                        }}
                        className="w-full py-3 rounded-[12px] smm-refill-gradient text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 hover:opacity-95 cursor-pointer"
                      >
                        <IosGlassIcon name="star_refresh" size="xs" surface="dark" />
                        Request Instant 1-Tap Refill
                      </button>
                    )}
                    {detailOrder.logs && detailOrder.logs.length > 0 && (
                      <div className="space-y-2 text-xs">
                        <div className="font-bold text-slate-900 dark:text-white">Order Execution Logs</div>
                        <div className="divide-y divide-slate-200/70 dark:divide-white/10 border border-slate-200/70 dark:border-white/10 rounded-[12px]">
                          {detailOrder.logs.map((l) => (
                            <div key={l.id} className="p-2.5 flex justify-between gap-2">
                              <div>
                                <div className="font-semibold capitalize">{l.action.replace(/_/g, ' ')}</div>
                                <div className="text-slate-500 dark:text-slate-400">{l.details}</div>
                              </div>
                              <div className="text-[11px] text-slate-400 whitespace-nowrap">{new Date(l.createdAt).toLocaleString()}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* 4. SERVICES DIRECTORY */}
          {tab === 'services' && (
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="ios-glass-card rounded-[14px] overflow-hidden border border-slate-200 dark:border-white/10">
              <div className="px-6 py-5 bg-emerald-600 text-white flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <IosGlassIcon name="sparkles" size="lg" surface="dark" />
                  <div>
                    <h1 className="text-xl sm:text-2xl font-bold font-display">All Services Catalog</h1>
                    <p className="text-xs text-emerald-100 font-medium">
                      Browse all {allServices.length} verified services, favorite rates, and order directly.
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold bg-white/15 backdrop-blur-md px-3.5 py-2 rounded-[10px]">
                  {filteredDirectoryServices.length} matching services
                </span>
              </div>

              <div className="p-5 sm:p-6 space-y-6">
              <div className="ios-glass-card rounded-[14px] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={svcSearch}
                      onFocus={() => setSvcSearchFocused(true)}
                      onBlur={() => setTimeout(() => setSvcSearchFocused(false), 180)}
                      onChange={(e) => {
                        setSvcSearch(e.target.value);
                        setDirCatalogLimit(50);
                      }}
                      placeholder="Search services by name, platform, or ID..."
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-[12px] bg-white dark:bg-[#16202C] border border-slate-200 dark:border-white/10 focus:outline-none focus:border-emerald-500"
                    />
                    {svcSearchFocused && searchSuggestions.length > 0 && (
                      <div className="absolute left-0 right-0 mt-1 bg-white dark:bg-[#131C26] rounded-[14px] border border-slate-200 dark:border-white/15 shadow-xl z-30 divide-y divide-slate-200/70 dark:divide-white/10 overflow-hidden">
                        {searchSuggestions.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setPlatformFilter('All');
                              setSelectedCategoryId('all');
                              setSelectedServiceId(s.id);
                              setTab('new-order');
                            }}
                            className="w-full px-4 py-2.5 text-left text-xs hover:bg-emerald-50 dark:hover:bg-white/10 flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white">#{s.id} · {s.name}</span>
                            <span className="font-mono font-bold text-emerald-600 dark:text-emerald-300">{formatMoney(s.ratePer1000, 2)}/1k</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div ref={dirCatDropdownRef} className="relative min-w-[220px]">
                    <button
                      type="button"
                      onClick={() => setDirCatPickerOpen((prev) => !prev)}
                      className="w-full px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-[12px] bg-white dark:bg-[#16202C] border border-slate-200 dark:border-white/10 hover:border-emerald-400 flex items-center justify-between gap-2.5 cursor-pointer"
                    >
                      <span className="truncate text-slate-900 dark:text-white">
                        {svcCategoryFilter === 'all'
                          ? 'All Categories'
                          : categories.find((c) => String(c.id) === svcCategoryFilter)?.name ?? 'All Categories'}
                      </span>
                      <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${dirCatPickerOpen ? 'rotate-180' : ''}`} />
                    </button>
                    {dirCatPickerOpen && (
                      <div className="absolute right-0 left-0 top-full mt-1.5 z-40 bg-white dark:bg-[#131C26] rounded-[16px] shadow-2xl border border-slate-200 dark:border-white/15 overflow-hidden">
                        <div className="p-2 border-b border-slate-200/70 dark:border-white/10">
                          <input
                            type="text"
                            value={dirCatQuery}
                            onChange={(e) => setDirCatQuery(e.target.value)}
                            placeholder="Filter category..."
                            className="w-full px-2.5 py-1.5 text-xs rounded-[8px] bg-slate-50 dark:bg-[#111827] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div className="max-h-64 overflow-y-auto divide-y divide-slate-200/70 dark:divide-white/10 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              setSvcCategoryFilter('all');
                              setDirCatPickerOpen(false);
                            }}
                            className={`w-full px-3 py-2 text-left flex items-center justify-between cursor-pointer ${
                              svcCategoryFilter === 'all' ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 font-semibold' : 'hover:bg-slate-50 dark:hover:bg-white/[0.05]'
                            }`}
                          >
                            <span>All Categories</span>
                            {svcCategoryFilter === 'all' && <Check className="w-3.5 h-3.5" />}
                          </button>
                          {categories
                            .filter((c) => !dirCatQuery.trim() || c.name.toLowerCase().includes(dirCatQuery.toLowerCase()))
                            .map((cat) => (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => {
                                  setSvcCategoryFilter(String(cat.id));
                                  setDirCatPickerOpen(false);
                                }}
                                className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 cursor-pointer ${
                                  svcCategoryFilter === String(cat.id)
                                    ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-200 font-semibold'
                                    : 'hover:bg-slate-50 dark:hover:bg-white/[0.05]'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <IosPlatformLogo platform={cat.platform || cat.name} size="xs" />
                                  <span className="truncate">{cat.name}</span>
                                </span>
                                {svcCategoryFilter === String(cat.id) && <Check className="w-3.5 h-3.5 shrink-0" />}
                              </button>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'all', label: `All Services (${allServices.length})` },
                      { id: 'favorites', label: `★ Favorites (${favoriteIds.length})` },
                      { id: 'recent', label: `◷ Recently Used (${recentServiceIds.length})` },
                      { id: 'popular', label: 'Popular' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setSvcFilterMode(f.id)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-[10px] cursor-pointer transition-all ${
                        svcFilterMode === f.id
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {filteredDirectoryServices.slice(0, 4).map((s) => {
                  const cat = categoryMap.get(s.categoryId);
                  return (
                    <div key={s.id} className="ios-glass-card rounded-[16px] p-5 flex flex-col justify-between gap-4 hover:border-emerald-400 transition-all">
                      <div className="flex items-start justify-between gap-2">
                        <PlatformLogo platform={cat?.platform || s.name} size="md" />
                        <button type="button" onClick={() => handleToggleFavorite(s.id)} className="cursor-pointer">
                          <Star className={`w-4 h-4 ${favoriteIds.includes(s.id) ? 'fill-amber-400 text-amber-500' : 'text-slate-300 dark:text-slate-600'}`} />
                        </button>
                      </div>
                      <div className="space-y-1">
                        <div className="text-[11px] font-semibold uppercase text-emerald-600 dark:text-emerald-300">
                          {cat?.platform || 'Service'}
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">{s.name}</h3>
                        <div className="text-lg font-bold font-mono text-slate-900 dark:text-white pt-1">
                          {formatMoney(s.ratePer1000, 2)} <span className="text-xs font-normal text-slate-400">/ 1k</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPlatformFilter('All');
                          setSelectedCategoryId('all');
                          setSelectedServiceId(s.id);
                          setTab('new-order');
                        }}
                        className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-[12px] cursor-pointer transition-all"
                      >
                        Order Now
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="ios-glass-card rounded-[12px] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 text-slate-500 dark:text-slate-400 font-semibold">
                        <th className="py-3 px-4 w-10">Fav</th>
                        <th className="py-3 px-4">ID & Service</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4 text-right">Rate / 1k</th>
                        <th className="py-3 px-4 text-right">Min / Max</th>
                        <th className="py-3 px-4">Delivery</th>
                        <th className="py-3 px-4 text-right">Order</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                      {filteredDirectoryServices.slice(0, dirCatalogLimit).map((s) => {
                        const cat = categoryMap.get(s.categoryId);
                        return (
                          <tr key={s.id} className="hover:bg-emerald-50/40 dark:hover:bg-white/[0.03]">
                            <td className="py-3 px-4">
                              <button type="button" onClick={() => handleToggleFavorite(s.id)} className="cursor-pointer">
                                <Star className={`w-4 h-4 ${favoriteIds.includes(s.id) ? 'fill-amber-400 text-amber-500' : 'text-slate-300 dark:text-slate-600'}`} />
                              </button>
                            </td>
                            <td className="py-3 px-4">
                              <div className="font-bold text-slate-900 dark:text-white">#{s.id} · {s.name}</div>
                              <div className="text-slate-500 dark:text-slate-400 line-clamp-1">{s.description}</div>
                            </td>
                            <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{cat?.name || 'General'}</td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300">
                              {formatMoney(s.ratePer1000, 2)}
                              {s.hasCustomRate && <span className="ml-1 text-[10px] text-amber-500">VIP</span>}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-slate-500 dark:text-slate-400">
                              {s.minQuantity.toLocaleString()} – {s.maxQuantity.toLocaleString()}
                            </td>
                            <td className="py-3 px-4 text-slate-500 dark:text-slate-400">{s.avgTime}</td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setPlatformFilter('All');
                                  setSelectedCategoryId('all');
                                  setSelectedServiceId(s.id);
                                  setTab('new-order');
                                }}
                                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 shadow-sm text-white font-bold rounded-[10px] cursor-pointer"
                              >
                                Order
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {filteredDirectoryServices.length > dirCatalogLimit && (
                  <div className="p-3.5 border-t border-slate-200/70 dark:border-white/10 text-center bg-slate-50/60 dark:bg-white/[0.02]">
                    <button
                      type="button"
                      onClick={() => setDirCatalogLimit((prev) => prev + 50)}
                      className="px-5 py-2 rounded-[12px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer"
                    >
                      Show 50 more services ({filteredDirectoryServices.length - dirCatalogLimit} remaining)
                    </button>
                  </div>
                )}
              </div>
              </div>
            </motion.div>
          )}

          {/* 5. ADD FUNDS */}
          {tab === 'add-funds' && (
            <UserAddFundsView
              gateways={gateways}
              bankAccounts={bankAccounts}
              deposits={deposits}
              transactions={transactions}
              onDepositCreated={loadUserWorkspace}
              onNavigateTab={(t) => switchTab(t as UserTab)}
            />
          )}

          {/* 6. TRANSACTIONS */}
          {tab === 'transactions' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">Wallet Transactions</h1>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Immutable ledger of every deposit, order debit, refund, and referral reward.</p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadAuthenticatedFile('/api/user/transactions/export', `transactions-${Date.now()}.csv`, (m) => notify(m, 'error'))}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 ios-glass-card rounded-[12px] text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
                >
                  <IosGlassIcon name="download" size="xs" tone="emerald" /> Export CSV
                </button>
              </div>

              <div className="ios-glass-card rounded-[14px] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 text-slate-500 dark:text-slate-400 font-semibold">
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Description</th>
                        <th className="py-3 px-4 text-right">Amount</th>
                        <th className="py-3 px-4 text-right">Balance After</th>
                        <th className="py-3 px-4">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                      {transactions.map((t) => {
                        const pos = Number(t.amount) >= 0;
                        return (
                          <tr key={t.id} className="hover:bg-emerald-50/40 dark:hover:bg-white/[0.03]">
                            <td className="py-3 px-4 capitalize font-semibold">{t.type.replace(/_/g, ' ')}</td>
                            <td className="py-3 px-4 text-slate-800 dark:text-slate-200">{t.description}</td>
                            <td className={`py-3 px-4 text-right font-mono font-bold ${pos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                              {pos ? '+' : ''}{formatMoney(t.amount, 3)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono">{formatMoney(t.balanceAfter, 2)}</td>
                            <td className="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">{new Date(t.createdAt).toLocaleString()}</td>
                          </tr>
                        );
                      })}
                      {transactions.length === 0 && (
                        <tr>
                          <td colSpan={5} className="py-10 text-center text-slate-400">No transactions recorded yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </motion.div>
          )}

          {/* 7. REFERRALS */}
          {tab === 'referrals' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">Affiliate & Referral Program</h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  Invite friends & agencies and earn {bootstrap?.settings?.referral_commission_rate || '10'}% commission on every approved deposit.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="md:col-span-2 ios-glass-card rounded-[14px] p-6 space-y-3">
                  <div className="text-xs font-bold text-slate-900 dark:text-white">Your Unique Referral Link</div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      readOnly
                      value={`${window.location.origin}/?ref=${referralData?.referralCode || user?.referralCode || ''}`}
                      className="flex-1 min-w-[200px] px-3.5 py-2.5 text-xs font-mono bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(`${window.location.origin}/?ref=${referralData?.referralCode || user?.referralCode || ''}`);
                        notify('Referral link copied!', 'success');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 text-white text-xs font-bold rounded-[12px] cursor-pointer"
                    >
                      <IosGlassIcon name="copy" size="xs" surface="dark" /> Copy Link
                    </button>
                  </div>
                </div>
                <div className="rounded-[14px] bg-gradient-to-br from-[#071913] via-emerald-900 to-emerald-700 text-white p-6 space-y-1 shadow-lg">
                  <div className="text-xs text-emerald-200">Lifetime Commissions Earned</div>
                  <div className="text-3xl font-bold font-mono tabular-nums">
                    {formatMoney(referralData?.totalEarnings ?? user?.referralEarnings ?? 0, 2)}
                  </div>
                  <div className="text-xs text-emerald-200/80">{referralData?.referrals.length ?? 0} referred signups</div>
                </div>
              </div>

              <div className="ios-glass-card rounded-[14px] p-6 space-y-3">
                <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">Referred Partners</h2>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/70 dark:border-white/10 text-slate-500 dark:text-slate-400">
                      <th className="py-2.5">Username</th>
                      <th className="py-2.5">Rate</th>
                      <th className="py-2.5 text-right">Total Earned</th>
                      <th className="py-2.5 text-right">Joined</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                    {(referralData?.referrals ?? []).map((r) => (
                      <tr key={r.id}>
                        <td className="py-3 font-semibold">@{r.referredUsername}</td>
                        <td className="py-3 font-mono">{r.commissionRate}%</td>
                        <td className="py-3 text-right font-mono font-bold text-emerald-700 dark:text-emerald-300">{formatMoney(r.totalEarned, 2)}</td>
                        <td className="py-3 text-right text-slate-500 dark:text-slate-400">{new Date(r.createdAt).toLocaleDateString()}</td>
                      </tr>
                    ))}
                    {(referralData?.referrals.length ?? 0) === 0 && (
                      <tr>
                        <td colSpan={4} className="py-8 text-center text-slate-400">No referrals yet. Share your link above!</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </motion.div>
          )}

          {/* 8. CHILD PANELS */}
          {tab === 'child-panels' && (
            <UserChildPanelsView panels={childPanels} monthlyPrice={childPanelPrice} onRefresh={loadUserWorkspace} />
          )}

          {/* 9. SUPPORT BOX */}
          {tab === 'tickets' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">Support Box</h1>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Get help from our billing and technical support team 24/7.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateTicketOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 text-white text-xs font-bold rounded-[12px] cursor-pointer"
                >
                  <IosGlassIcon name="plus_circle" size="xs" surface="dark" /> Open Ticket
                </button>
              </div>

              <div className="ios-glass-card rounded-[14px] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 text-slate-500 dark:text-slate-400 font-semibold">
                        <th className="py-3 px-4">#</th>
                        <th className="py-3 px-4">Subject</th>
                        <th className="py-3 px-4">Category</th>
                        <th className="py-3 px-4">Priority</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Date</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/5">
                      {tickets.map((t) => (
                        <tr key={t.id} className="hover:bg-emerald-50/40 dark:hover:bg-white/[0.03]">
                          <td className="py-3.5 px-4 font-mono font-bold text-emerald-700 dark:text-emerald-300">{t.ticketNumber}</td>
                          <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">{t.subject}</td>
                          <td className="py-3.5 px-4 capitalize text-slate-500 dark:text-slate-400">{t.category}</td>
                          <td className="py-3.5 px-4 capitalize text-slate-500 dark:text-slate-400">{t.priority}</td>
                          <td className="py-3.5 px-4"><UserStatusBadge status={t.status} /></td>
                          <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">{new Date(t.updatedAt).toLocaleString()}</td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => openTicketThread(t.id)}
                              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 shadow-sm text-white font-bold rounded-[10px] cursor-pointer"
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                      {tickets.length === 0 && (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-slate-400">No support tickets created yet.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {createTicketOpen && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setCreateTicketOpen(false)}>
                  <form
                    onSubmit={handleCreateTicket}
                    className="ios-glass-card rounded-[14px] max-w-lg w-full p-6 space-y-4"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex justify-between items-center border-b border-slate-200/70 dark:border-white/10 pb-3">
                      <h3 className="text-base font-bold font-display text-slate-900 dark:text-white">Open Support Ticket</h3>
                      <button type="button" onClick={() => setCreateTicketOpen(false)} className="text-slate-400 cursor-pointer">
                        <X className="w-5 h-5" />
                      </button>
                    </div>
                    <input
                      required
                      value={tktSubject}
                      onChange={(e) => setTktSubject(e.target.value)}
                      placeholder="Subject (e.g. Payment Verification or Order Speed)"
                      className={inputCls}
                    />
                    <div className="grid grid-cols-3 gap-2">
                      <select value={tktCategory} onChange={(e) => setTktCategory(e.target.value)} className={`${inputCls} text-xs`}>
                        <option value="order" className="text-slate-900">Order Issue</option>
                        <option value="payment" className="text-slate-900">Payment / Deposit</option>
                        <option value="api" className="text-slate-900">API / Reseller</option>
                        <option value="other" className="text-slate-900">Other</option>
                      </select>
                      <select value={tktPriority} onChange={(e) => setTktPriority(e.target.value)} className={`${inputCls} text-xs`}>
                        <option value="low" className="text-slate-900">Low Priority</option>
                        <option value="medium" className="text-slate-900">Medium Priority</option>
                        <option value="high" className="text-slate-900">High Priority</option>
                      </select>
                      <input
                        value={tktOrderId}
                        onChange={(e) => setTktOrderId(e.target.value)}
                        placeholder="Order # (optional)"
                        className={`${inputCls} text-xs font-mono`}
                      />
                    </div>
                    <textarea
                      required
                      rows={4}
                      value={tktMessage}
                      onChange={(e) => setTktMessage(e.target.value)}
                      placeholder="Describe your request clearly..."
                      className={inputCls}
                    />
                    <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 cursor-pointer">
                      <IosGlassIcon name="clip" size="xs" tone="emerald" />
                      <span>{tktAttachment ? tktAttachment.name : 'Attach screenshot (optional, max 900KB)'}</span>
                      <input type="file" accept="image/*" onChange={(e) => handleImageAttachment(e.target.files?.[0], 'new')} className="hidden" />
                    </label>
                    <button type="submit" className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/20 text-white text-sm font-bold rounded-[12px] cursor-pointer">
                      Submit Ticket
                    </button>
                  </form>
                </div>
              )}

              {activeTicket && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setActiveTicket(null)}>
                  <div
                    className="ios-glass-card rounded-[14px] max-w-2xl w-full p-6 space-y-4 max-h-[85vh] flex flex-col"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex justify-between items-center border-b border-slate-200/70 dark:border-white/10 pb-3 shrink-0">
                      <div>
                        <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">{activeTicket.ticket.ticketNumber}</span>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">{activeTicket.ticket.subject}</h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <UserStatusBadge status={activeTicket.ticket.status} />
                        <button type="button" onClick={() => setActiveTicket(null)} className="text-slate-400 cursor-pointer">
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 overflow-y-auto space-y-3 pr-1">
                      {activeTicket.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`p-3.5 rounded-[12px] border text-xs space-y-1.5 ${
                            m.senderRole === 'admin'
                              ? 'bg-emerald-50/90 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30'
                              : 'bg-slate-50/90 dark:bg-white/5 border-slate-200/70 dark:border-white/10'
                          }`}
                        >
                          <div className="flex justify-between font-semibold">
                            <span>{m.senderUsername} ({m.senderRole === 'admin' ? 'Support Staff' : 'You'})</span>
                            <span className="text-slate-400">{new Date(m.createdAt).toLocaleString()}</span>
                          </div>
                          <p className="whitespace-pre-line text-slate-800 dark:text-slate-200">{m.message}</p>
                          {m.attachmentDataUrl && (
                            <img src={m.attachmentDataUrl} alt={m.attachmentName || 'Attachment'} className="max-h-48 rounded-[10px] border border-slate-200 dark:border-white/10" />
                          )}
                        </div>
                      ))}
                    </div>

                    <form onSubmit={handleReplyTicket} className="space-y-2 border-t border-slate-200/70 dark:border-white/10 pt-3 shrink-0">
                      <div className="flex gap-2">
                        <input
                          required
                          value={replyMessage}
                          onChange={(e) => setReplyMessage(e.target.value)}
                          placeholder="Write your reply..."
                          className="flex-1 px-3.5 py-2 text-xs rounded-[10px] bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/10"
                        />
                        <label className="px-3 py-2 border border-slate-200 dark:border-white/10 rounded-[10px] text-xs text-slate-500 cursor-pointer flex items-center gap-1">
                          <IosGlassIcon name="clip" size="xs" tone="slate" />
                          <input type="file" accept="image/*" onChange={(e) => handleImageAttachment(e.target.files?.[0], 'reply')} className="hidden" />
                        </label>
                        <button type="submit" className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 shadow-sm text-white text-xs font-bold rounded-[10px] cursor-pointer">
                          Reply
                        </button>
                      </div>
                      {replyAttachment && <div className="text-[11px] text-emerald-600 dark:text-emerald-400">Attached: {replyAttachment.name}</div>}
                    </form>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* 10. API DOCS */}
          {tab === 'api' && <UserApiDocsView onGoProfile={() => setTab('profile')} />}

          {/* 11. PROFILE & SECURITY */}
          {tab === 'profile' && <UserProfileSecurityView loginHistory={loginHistory} onRefresh={loadUserWorkspace} />}

          {/* 12. UPDATES, FAQ, BLOG & LEGAL */}
          {tab === 'resources' && (
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-white font-display">Announcements, FAQ & Guides</h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Service updates, platform FAQs, growth blog posts, and legal policies.</p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="ios-glass-card rounded-[14px] p-6 space-y-3">
                  <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">Platform Announcements</h2>
                  <div className="divide-y divide-slate-200/70 dark:divide-white/10">
                    {(bootstrap?.announcements ?? []).map((a) => (
                      <div key={a.id} className="py-3 space-y-1 text-xs">
                        <div className="text-emerald-700 dark:text-emerald-300 font-bold capitalize">{a.category.replace(/_/g, ' ')}</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">{a.title}</div>
                        <p className="text-slate-500 dark:text-slate-400">{a.content}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="ios-glass-card rounded-[14px] p-6 space-y-3">
                  <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">Frequently Asked Questions</h2>
                  <div className="divide-y divide-slate-200/70 dark:divide-white/10">
                    {(bootstrap?.faqs ?? []).map((f) => (
                      <div key={f.id} className="py-3 space-y-1 text-xs">
                        <div className="font-bold text-slate-900 dark:text-white">{f.question}</div>
                        <p className="text-slate-500 dark:text-slate-400">{f.answer}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="ios-glass-card rounded-[14px] p-6 space-y-4">
                <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">Growth Strategy Articles</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(bootstrap?.blogPosts ?? []).map((b) => (
                    <div key={b.id} className="p-4 rounded-[12px] border border-slate-200/70 dark:border-white/10 bg-slate-50/80 dark:bg-white/5 space-y-2">
                      <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 uppercase">{b.category}</span>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">{b.title}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{b.excerpt}</p>
                      <button type="button" onClick={() => setActiveBlog(b)} className="text-xs font-bold text-emerald-700 dark:text-emerald-300 hover:underline cursor-pointer">
                        Read Guide →
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {(bootstrap?.customPages ?? []).map((pg) => (
                  <div key={pg.id} className="ios-glass-card rounded-[14px] p-6 space-y-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{pg.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 whitespace-pre-line">{pg.content}</p>
                  </div>
                ))}
              </div>

              {activeBlog && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={() => setActiveBlog(null)}>
                  <div className="ios-glass-card rounded-[14px] max-w-xl w-full p-6 space-y-3" onClick={(e) => e.stopPropagation()}>
                    <div className="flex justify-between items-center">
                      <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">{activeBlog.category}</span>
                      <button type="button" onClick={() => setActiveBlog(null)} className="text-slate-400 cursor-pointer"><X className="w-5 h-5" /></button>
                    </div>
                    <h3 className="text-lg font-bold font-display text-slate-900 dark:text-white">{activeBlog.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-300 whitespace-pre-line leading-relaxed">{activeBlog.content}</p>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </main>
      </div>
    </div>
  );
};
