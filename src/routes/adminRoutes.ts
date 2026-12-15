import { Router } from 'express';
import { Client as PgClient } from 'pg';
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  activityLogs,
  adminRoles,
  adminTasks,
  announcements,
  bankAccounts,
  blogPosts,
  categories,
  childPanels,
  clientServiceOverrides,
  coupons,
  cronJobs,
  currencies,
  customPages,
  deposits,
  faqs,
  languages,
  loginHistory,
  menus,
  notifications,
  orderLogs,
  orders,
  paymentGateways,
  payments,
  providerLogs,
  providerServices,
  providers,
  referrals,
  refillRequests,
  securityLogs,
  services,
  settings,
  themes,
  ticketMessages,
  tickets,
  transactions,
  users,
  verificationLogs,
} from '../db/schema.ts';
import {
  getOwnerAdminEmail,
  invalidateOwnerEmailCache,
  requireAdmin,
  requireAuth,
  type AuthRequest,
} from '../middleware/auth.ts';
import { assertSafeProviderUrl, maskSecret, parseMoney, parsePositiveInt, verifyPassword } from '../lib/security.ts';
import { callExternalProviderApi, fetchProviderBalance } from '../services/providerClient.ts';
import { DEFAULT_MARKUP_PERCENT, syncAndPublishProviderServices } from '../services/providerSyncService.ts';
import { placeOrderTransactional, refundOrderTransactional, updateSubscriptionState } from '../services/orderService.ts';
import {
  adjustUserBalanceTransactional,
  rejectDepositTransactional,
  settleDepositTransactional,
} from '../services/financeService.ts';
import { getCronOverview, runCronJobBySlug } from '../services/cronService.ts';

function sanitizeGatewayForAdmin(gw: typeof paymentGateways.$inferSelect) {
  const cfg = (gw.configJson ?? {}) as Record<string, unknown>;
  const apiKey = typeof cfg['apiKey'] === 'string' ? cfg['apiKey'] : '';
  const apiSecret = typeof cfg['apiSecret'] === 'string' ? cfg['apiSecret'] : '';
  const webhookSecret = typeof cfg['webhookSecret'] === 'string' ? cfg['webhookSecret'] : '';
  return {
    id: gw.id,
    code: gw.code,
    name: gw.name,
    displayName: gw.displayName || gw.name,
    logoUrl: gw.logoUrl || '',
    currency: gw.currency || 'USD',
    type: gw.type,
    minAmount: gw.minAmount,
    maxAmount: gw.maxAmount,
    feePercent: gw.feePercent,
    bonusPercent: gw.bonusPercent,
    instructions: gw.instructions,
    isActive: gw.isActive,
    sortOrder: gw.sortOrder,
    configSummary: {
      adapter: typeof cfg['adapter'] === 'string' ? cfg['adapter'] : gw.type === 'automatic' ? 'custom_rest' : 'manual',
      merchantId: typeof cfg['merchantId'] === 'string' ? cfg['merchantId'] : '',
      apiBaseUrl: typeof cfg['apiBaseUrl'] === 'string' ? cfg['apiBaseUrl'] : typeof cfg['apiEndpoint'] === 'string' ? cfg['apiEndpoint'] : '',
      apiEndpoint: typeof cfg['apiEndpoint'] === 'string' ? cfg['apiEndpoint'] : typeof cfg['apiBaseUrl'] === 'string' ? cfg['apiBaseUrl'] : '',
      createInvoiceUrl: typeof cfg['createInvoiceUrl'] === 'string' ? cfg['createInvoiceUrl'] : '',
      verifyUrl: typeof cfg['verifyUrl'] === 'string' ? cfg['verifyUrl'] : '',
      statusCheckUrl: typeof cfg['statusCheckUrl'] === 'string' ? cfg['statusCheckUrl'] : '',
      callbackWebhookUrl: typeof cfg['callbackWebhookUrl'] === 'string' ? cfg['callbackWebhookUrl'] : '',
      successUrl: typeof cfg['successUrl'] === 'string' ? cfg['successUrl'] : '',
      cancelUrl: typeof cfg['cancelUrl'] === 'string' ? cfg['cancelUrl'] : '',
      receiverNumber: typeof cfg['receiverNumber'] === 'string' ? cfg['receiverNumber'] : '',
      walletType: typeof cfg['walletType'] === 'string' ? cfg['walletType'] : '',
      extraConfigJson: typeof cfg['extraConfigJson'] === 'string' ? cfg['extraConfigJson'] : '',
      autoSettle: cfg['autoSettle'] === true || cfg['autoSettle'] === 'true',
      hasApiKey: Boolean(apiKey),
      apiKeyMasked: apiKey ? maskSecret(apiKey) : '',
      hasApiSecret: Boolean(apiSecret),
      apiSecretMasked: apiSecret ? maskSecret(apiSecret) : '',
      hasWebhookSecret: Boolean(webhookSecret),
      webhookSecretMasked: webhookSecret ? maskSecret(webhookSecret) : '',
    },
  };
}

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

async function logAdminActivity(userId: number, action: string, entityType: string, entityId: string, details: string, ip?: string) {
  await db.insert(activityLogs).values({
    userId,
    action,
    entityType,
    entityId,
    ipAddress: ip ?? null,
    details,
  });
}

// 1. Admin Dashboard & Analytics
adminRouter.get('/dashboard', async (req, res) => {
  try {
    const days = Math.min(Math.max(Number(req.query.days) || 30, 7), 90);
    const [
      userCountRows,
      orderStatsRows,
      revenueRows,
      recentActivities,
      chartRows,
      pendingDepositsRows,
      openTicketsRows,
      periodStatsRes,
    ] = await Promise.all([
      db.select({ value: count() }).from(users),
      db
        .select({
          status: orders.status,
          count: sql<number>`count(*)::int`,
        })
        .from(orders)
        .groupBy(orders.status),
      db
        .select({
          totalRevenue: sql<string>`COALESCE(SUM(CASE WHEN status NOT IN ('canceled', 'refunded') THEN charge ELSE 0 END), 0)`,
          totalProfit: sql<string>`COALESCE(SUM(CASE WHEN status NOT IN ('canceled', 'refunded') THEN profit ELSE 0 END), 0)`,
          totalOrders: sql<number>`COUNT(*)::int`,
        })
        .from(orders),
      db
        .select({
          id: activityLogs.id,
          action: activityLogs.action,
          entityType: activityLogs.entityType,
          entityId: activityLogs.entityId,
          details: activityLogs.details,
          createdAt: activityLogs.createdAt,
          username: users.username,
        })
        .from(activityLogs)
        .leftJoin(users, eq(activityLogs.userId, users.id))
        .orderBy(desc(activityLogs.createdAt))
        .limit(15),
      db.execute(sql`
        SELECT
          TO_CHAR(DATE_TRUNC('day', created_at), 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS orders,
          COALESCE(SUM(CASE WHEN status NOT IN ('canceled', 'refunded') THEN charge ELSE 0 END), 0)::numeric(14,2) AS revenue,
          COALESCE(SUM(CASE WHEN status NOT IN ('canceled', 'refunded') THEN profit ELSE 0 END), 0)::numeric(14,2) AS profit
        FROM orders
        WHERE created_at >= NOW() - (${days} * INTERVAL '1 day')
        GROUP BY DATE_TRUNC('day', created_at)
        ORDER BY day ASC
      `),
      db.select({ value: count() }).from(deposits).where(eq(deposits.status, 'pending')),
      db.select({ value: count() }).from(tickets).where(eq(tickets.status, 'open')),
      db.execute(sql`
        SELECT
          COALESCE(SUM(CASE WHEN created_at >= CURRENT_DATE AND status NOT IN ('canceled', 'refunded') THEN charge ELSE 0 END), 0)::numeric(14,2) AS today_revenue,
          COALESCE(SUM(CASE WHEN created_at >= NOW() - INTERVAL '7 days' AND status NOT IN ('canceled', 'refunded') THEN charge ELSE 0 END), 0)::numeric(14,2) AS week_revenue,
          COALESCE(SUM(CASE WHEN created_at >= NOW() - INTERVAL '30 days' AND status NOT IN ('canceled', 'refunded') THEN charge ELSE 0 END), 0)::numeric(14,2) AS month_revenue
        FROM orders
      `),
    ]);

    const statusCounts: Record<string, number> = {
      pending: 0,
      processing: 0,
      in_progress: 0,
      completed: 0,
      partial: 0,
      canceled: 0,
      refunded: 0,
    };
    for (const row of orderStatsRows) {
      statusCounts[row.status] = row.count;
    }

    res.json({
      totalUsers: userCountRows[0]?.value ?? 0,
      totalOrders: revenueRows[0]?.totalOrders ?? 0,
      totalRevenue: revenueRows[0]?.totalRevenue ?? '0.00',
      totalProfit: revenueRows[0]?.totalProfit ?? '0.00',
      statusCounts,
      pendingDeposits: pendingDepositsRows[0]?.value ?? 0,
      openTickets: openTicketsRows[0]?.value ?? 0,
      recentActivities,
      chartSeries: chartRows.rows,
      periodRevenue: periodStatsRes.rows[0] ?? { today_revenue: '0.00', week_revenue: '0.00', month_revenue: '0.00' },
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
    res.status(500).json({ error: 'Failed to load admin analytics.' });
  }
});

// Financial Reports Endpoint
adminRouter.get('/reports', async (_req, res) => {
  try {
    const [dailySummary, depositSummary, topServices] = await Promise.all([
      db.execute(sql`
        SELECT
          TO_CHAR(DATE_TRUNC('day', created_at), 'YYYY-MM-DD') AS day,
          COUNT(*)::int AS orders_count,
          COALESCE(SUM(CASE WHEN status NOT IN ('canceled', 'refunded') THEN charge ELSE 0 END), 0)::numeric(14,2) AS gross_revenue,
          COALESCE(SUM(CASE WHEN status NOT IN ('canceled', 'refunded') THEN provider_cost ELSE 0 END), 0)::numeric(14,2) AS provider_spend,
          COALESCE(SUM(CASE WHEN status NOT IN ('canceled', 'refunded') THEN profit ELSE 0 END), 0)::numeric(14,2) AS net_profit
        FROM orders
        WHERE created_at >= NOW() - INTERVAL '30 days'
        GROUP BY DATE_TRUNC('day', created_at)
        ORDER BY day DESC
      `),
      db.execute(sql`
        SELECT
          pg.name AS gateway_name,
          COUNT(*)::int AS count,
          COALESCE(SUM(CASE WHEN d.status = 'completed' THEN d.net_credited ELSE 0 END), 0)::numeric(14,2) AS approved_total,
          COALESCE(SUM(CASE WHEN d.status = 'pending' THEN d.amount ELSE 0 END), 0)::numeric(14,2) AS pending_total
        FROM deposits d
        INNER JOIN payment_gateways pg ON pg.id = d.gateway_id
        GROUP BY pg.name
      `),
      db.execute(sql`
        SELECT
          s.id,
          s.name,
          COUNT(o.id)::int AS orders_count,
          COALESCE(SUM(o.charge), 0)::numeric(14,2) AS revenue,
          COALESCE(SUM(o.profit), 0)::numeric(14,2) AS profit
        FROM orders o
        INNER JOIN services s ON s.id = o.service_id
        WHERE o.status NOT IN ('canceled', 'refunded')
        GROUP BY s.id, s.name
        ORDER BY revenue DESC
        LIMIT 10
      `),
    ]);
    res.json({
      dailySummary: dailySummary.rows,
      depositSummary: depositSummary.rows,
      topServices: topServices.rows,
    });
  } catch {
    res.status(500).json({ error: 'Failed to generate reports.' });
  }
});

// 2. User Management & Client-Specific Service Pricing
adminRouter.get('/users', async (_req, res) => {
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      email: users.email,
      fullName: users.fullName,
      phone: users.phone,
      role: users.role,
      status: users.status,
      balance: users.balance,
      spent: users.spent,
      discountRate: users.discountRate,
      emailVerified: users.emailVerified,
      smsVerified: users.smsVerified,
      referralCode: users.referralCode,
      referredById: users.referredById,
      referralEarnings: users.referralEarnings,
      lastLoginAt: users.lastLoginAt,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(desc(users.createdAt))
    .limit(500);
  res.json({ users: rows });
});

adminRouter.patch('/users/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const { fullName, role, status, discountRate, emailVerified, smsVerified } = req.body as Record<string, unknown>;
    const existing = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const activeOwnerEmail = await getOwnerAdminEmail();
    const targetIsOwner = existing[0].email.trim().toLowerCase() === activeOwnerEmail;
    const allowedStatuses = ['active', 'banned', 'suspended'];
    if (typeof role === 'string' && !targetIsOwner && role !== 'user') {
      res.status(403).json({ error: 'Only the single platform owner can hold administrator privileges.' });
      return;
    }
    const nextRole = targetIsOwner ? 'super_admin' : 'user';
    const nextStatus =
      targetIsOwner ? 'active' : typeof status === 'string' && allowedStatuses.includes(status) ? status : existing[0].status;
    const nextDiscount =
      discountRate !== undefined ? Math.min(Math.max(Number(discountRate) || 0, 0), 90).toFixed(2) : existing[0].discountRate;

    const [updated] = await db
      .update(users)
      .set({
        fullName: typeof fullName === 'string' ? fullName.trim() : existing[0].fullName,
        role: nextRole,
        status: nextStatus,
        discountRate: nextDiscount,
        emailVerified: typeof emailVerified === 'boolean' ? emailVerified : existing[0].emailVerified,
        smsVerified: typeof smsVerified === 'boolean' ? smsVerified : existing[0].smsVerified,
        updatedAt: new Date(),
      })
      .where(eq(users.id, id))
      .returning();

    await logAdminActivity(
      req.authUser!.id,
      'user_updated',
      'user',
      String(id),
      `Updated user ${updated.username} (role=${updated.role}, status=${updated.status})`,
      req.ip,
    );

    res.json({ user: updated });
  } catch {
    res.status(500).json({ error: 'Failed to update user.' });
  }
});

adminRouter.post('/users/:id/adjust-balance', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const amount = parseMoney(req.body?.amount);
    const reason = String(req.body?.reason ?? 'Admin adjustment').trim();
    const updated = await adjustUserBalanceTransactional({
      targetUserId: id,
      adminId: req.authUser!.id,
      amount,
      reason,
    });
    res.json({ balance: updated.balance });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Balance adjustment failed.' });
  }
});

adminRouter.get('/users/:id/history', async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const [userOrders, userTxns, userReferrals, userLogins, overrides] = await Promise.all([
    db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        serviceName: services.name,
        quantity: orders.quantity,
        charge: orders.charge,
        status: orders.status,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .innerJoin(services, eq(orders.serviceId, services.id))
      .where(eq(orders.userId, id))
      .orderBy(desc(orders.createdAt))
      .limit(50),
    db.select().from(transactions).where(eq(transactions.userId, id)).orderBy(desc(transactions.createdAt)).limit(50),
    db
      .select({
        id: referrals.id,
        referredUsername: users.username,
        totalEarned: referrals.totalEarned,
        createdAt: referrals.createdAt,
      })
      .from(referrals)
      .innerJoin(users, eq(referrals.referredUserId, users.id))
      .where(eq(referrals.referrerId, id)),
    db.select().from(loginHistory).where(eq(loginHistory.userId, id)).orderBy(desc(loginHistory.createdAt)).limit(30),
    db.select().from(clientServiceOverrides).where(eq(clientServiceOverrides.userId, id)),
  ]);
  res.json({ orders: userOrders, transactions: userTxns, referrals: userReferrals, loginHistory: userLogins, serviceOverrides: overrides });
});

adminRouter.put('/users/:id/service-overrides', async (req: AuthRequest, res) => {
  try {
    const userId = parsePositiveInt(req.params.id);
    const serviceId = parsePositiveInt(req.body?.serviceId);
    const customRate = req.body?.customRatePer1000 !== undefined && req.body?.customRatePer1000 !== '' ? parseMoney(req.body.customRatePer1000).toFixed(4) : null;
    const isHidden = Boolean(req.body?.isHidden);

    if (!userId || !serviceId) {
      res.status(400).json({ error: 'User ID and Service ID are required.' });
      return;
    }

    if (!customRate && !isHidden) {
      await db
        .delete(clientServiceOverrides)
        .where(and(eq(clientServiceOverrides.userId, userId), eq(clientServiceOverrides.serviceId, serviceId)));
      res.json({ removed: true });
      return;
    }

    const [saved] = await db
      .insert(clientServiceOverrides)
      .values({ userId, serviceId, customRatePer1000: customRate, isHidden, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: [clientServiceOverrides.userId, clientServiceOverrides.serviceId],
        set: { customRatePer1000: customRate, isHidden, updatedAt: new Date() },
      })
      .returning();

    await logAdminActivity(req.authUser!.id, 'client_service_override', 'user', String(userId), `Set override for service #${serviceId}`, req.ip);
    res.json({ override: saved });
  } catch {
    res.status(400).json({ error: 'Failed to save client service override.' });
  }
});

// 3. Order Management (including Drip-feed, Subscriptions & Bulk)
adminRouter.get('/orders', async (_req, res) => {
  const rows = await db
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      userId: orders.userId,
      username: users.username,
      serviceId: orders.serviceId,
      serviceName: services.name,
      providerId: orders.providerId,
      externalOrderId: orders.externalOrderId,
      link: orders.link,
      quantity: orders.quantity,
      charge: orders.charge,
      providerCost: orders.providerCost,
      profit: orders.profit,
      startCount: orders.startCount,
      remains: orders.remains,
      status: orders.status,
      orderMode: orders.orderMode,
      dripfeedRuns: orders.dripfeedRuns,
      dripfeedInterval: orders.dripfeedInterval,
      subscriptionPosts: orders.subscriptionPosts,
      subscriptionStatus: orders.subscriptionStatus,
      refillStatus: orders.refillStatus,
      cancelRequested: orders.cancelRequested,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .innerJoin(users, eq(orders.userId, users.id))
    .innerJoin(services, eq(orders.serviceId, services.id))
    .orderBy(desc(orders.createdAt))
    .limit(400);

  const refills = await db
    .select({
      id: refillRequests.id,
      orderId: refillRequests.orderId,
      orderNumber: orders.orderNumber,
      username: users.username,
      status: refillRequests.status,
      createdAt: refillRequests.createdAt,
    })
    .from(refillRequests)
    .innerJoin(orders, eq(refillRequests.orderId, orders.id))
    .innerJoin(users, eq(refillRequests.userId, users.id))
    .orderBy(desc(refillRequests.createdAt))
    .limit(100);

  res.json({ orders: rows, refills });
});

adminRouter.post('/orders/manual', async (req: AuthRequest, res) => {
  try {
    const userId = parsePositiveInt(req.body?.userId);
    const serviceId = parsePositiveInt(req.body?.serviceId);
    const link = String(req.body?.link ?? '');
    const quantity = parsePositiveInt(req.body?.quantity);
    const order = await placeOrderTransactional({
      userId,
      serviceId,
      link,
      quantity,
      orderMode: 'single',
    });
    await logAdminActivity(req.authUser!.id, 'manual_order_created', 'order', String(order.orderNumber), `Created manual order for user #${userId}`, req.ip);
    res.status(201).json({ order });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Manual order failed.' });
  }
});

adminRouter.post('/orders/bulk', async (req: AuthRequest, res) => {
  try {
    const { ids, status } = req.body as { ids?: number[]; status?: string };
    if (!Array.isArray(ids) || ids.length === 0 || !status) {
      res.status(400).json({ error: 'Order IDs and status are required.' });
      return;
    }

    let updatedCount = 0;
    for (const rawId of ids.slice(0, 50)) {
      const id = parsePositiveInt(rawId);
      if (!id) continue;
      try {
        if (status === 'canceled' || status === 'refunded') {
          await refundOrderTransactional(id, req.authUser!.id, 'full', undefined, 'Bulk canceled by admin');
        } else {
          await db
            .update(orders)
            .set({ status, remains: status === 'completed' ? 0 : undefined, updatedAt: new Date() })
            .where(eq(orders.id, id));
        }
        updatedCount++;
      } catch {
        // continue
      }
    }
    await logAdminActivity(req.authUser!.id, 'orders_bulk_status', 'order', ids.join(','), `Bulk set ${updatedCount} orders to ${status}`, req.ip);
    res.json({ updatedCount });
  } catch {
    res.status(400).json({ error: 'Bulk update failed.' });
  }
});

adminRouter.post('/orders/:id/subscription', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const action = req.body?.action;
    if (action !== 'pause' && action !== 'resume' && action !== 'cancel') {
      res.status(400).json({ error: 'Invalid subscription action.' });
      return;
    }
    const updated = await updateSubscriptionState(id, req.authUser!.id, action, true);
    res.json({ order: updated });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Subscription action failed.' });
  }
});

adminRouter.patch('/orders/:id/status', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const { status, startCount, remains } = req.body as { status?: string; startCount?: number; remains?: number };
    const allowed = ['pending', 'processing', 'in_progress', 'completed', 'partial', 'canceled', 'refunded', 'error'];
    if (!status || !allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }

    if (status === 'canceled' || status === 'refunded') {
      const updated = await refundOrderTransactional(id, req.authUser!.id, 'full', undefined, 'Canceled & refunded by administrator');
      res.json({ order: updated });
      return;
    }

    if (status === 'partial') {
      const updated = await refundOrderTransactional(id, req.authUser!.id, 'partial', Number(remains ?? 0), 'Partial delivery refund by administrator');
      res.json({ order: updated });
      return;
    }

    const existing = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const [updated] = await db
      .update(orders)
      .set({
        status,
        startCount: startCount !== undefined ? Number(startCount) : existing[0].startCount,
        remains: status === 'completed' ? 0 : remains !== undefined ? Number(remains) : existing[0].remains,
        updatedAt: new Date(),
      })
      .where(eq(orders.id, id))
      .returning();

    await db.insert(orderLogs).values({
      orderId: id,
      actorId: req.authUser!.id,
      action: 'admin_status_update',
      previousStatus: existing[0].status,
      newStatus: status,
      details: `Status changed from ${existing[0].status} to ${status}`,
    });

    res.json({ order: updated });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update order status.' });
  }
});

adminRouter.get('/orders/:id/logs', async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const logs = await db.select().from(orderLogs).where(eq(orderLogs.orderId, id)).orderBy(desc(orderLogs.createdAt));
  res.json({ logs });
});

adminRouter.patch('/refills/:id', async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params.id);
  const status = String(req.body?.status ?? 'completed');
  const [updated] = await db
    .update(refillRequests)
    .set({ status, adminNote: String(req.body?.adminNote ?? ''), updatedAt: new Date() })
    .where(eq(refillRequests.id, id))
    .returning();
  if (updated) {
    await db.update(orders).set({ refillStatus: status, updatedAt: new Date() }).where(eq(orders.id, updated.orderId));
  }
  res.json({ refill: updated });
});

// 4. Categories & Services Management
adminRouter.get('/catalog', async (_req, res) => {
  const [cats, svcs] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
    db
      .select({
        id: services.id,
        categoryId: services.categoryId,
        providerId: services.providerId,
        providerName: providers.name,
        fallbackProviderId: services.fallbackProviderId,
        externalServiceId: services.externalServiceId,
        name: services.name,
        description: services.description,
        instructions: services.instructions,
        serviceType: services.serviceType,
        ratePer1000: services.ratePer1000,
        providerRatePer1000: services.providerRatePer1000,
        pricingMode: services.pricingMode,
        markupType: services.markupType,
        markupValue: services.markupValue,
        minProfit: services.minProfit,
        priority: services.priority,
        minQuantity: services.minQuantity,
        maxQuantity: services.maxQuantity,
        avgTime: services.avgTime,
        refillEnabled: services.refillEnabled,
        refillDays: services.refillDays,
        cancelEnabled: services.cancelEnabled,
        dripfeedEnabled: services.dripfeedEnabled,
        isActive: services.isActive,
        sortOrder: services.sortOrder,
      })
      .from(services)
      .leftJoin(providers, eq(services.providerId, providers.id))
      .orderBy(asc(services.sortOrder), asc(services.id)),
  ]);
  res.json({ categories: cats, services: svcs });
});

adminRouter.post('/categories', async (req: AuthRequest, res) => {
  try {
    const { name, platform, sortOrder } = req.body as Record<string, unknown>;
    const cleanName = String(name ?? '').trim();
    const cleanPlatform = String(platform ?? 'Other').trim();
    if (!cleanName) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const slug = `${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-4)}`;
    const [created] = await db
      .insert(categories)
      .values({ name: cleanName, slug, platform: cleanPlatform, sortOrder: Number(sortOrder ?? 0) })
      .returning();
    await logAdminActivity(req.authUser!.id, 'category_created', 'category', String(created.id), `Added category ${created.name}`, req.ip);
    res.status(201).json({ category: created });
  } catch {
    res.status(500).json({ error: 'Failed to create category.' });
  }
});

adminRouter.delete('/categories/:id', async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  await db.delete(categories).where(eq(categories.id, id));
  res.json({ ok: true });
});

adminRouter.post('/services', async (req: AuthRequest, res) => {
  try {
    const b = req.body as Record<string, unknown>;
    const [created] = await db
      .insert(services)
      .values({
        categoryId: parsePositiveInt(b.categoryId),
        providerId: b.providerId ? parsePositiveInt(b.providerId) : null,
        fallbackProviderId: b.fallbackProviderId ? parsePositiveInt(b.fallbackProviderId) : null,
        externalServiceId: b.externalServiceId ? String(b.externalServiceId) : null,
        name: String(b.name ?? '').trim(),
        description: String(b.description ?? ''),
        instructions: String(b.instructions ?? ''),
        serviceType: String(b.serviceType ?? 'default'),
        ratePer1000: parseMoney(b.ratePer1000).toFixed(4),
        providerRatePer1000: parseMoney(b.providerRatePer1000 ?? 0).toFixed(4),
        pricingMode: b.pricingMode === 'manual_override' ? 'manual_override' : 'auto',
        markupType: b.markupType === 'fixed' ? 'fixed' : 'percent',
        markupValue: parseMoney(b.markupValue ?? 50).toFixed(4),
        minProfit: parseMoney(b.minProfit ?? 0).toFixed(4),
        priority: parsePositiveInt(b.priority, 1),
        minQuantity: parsePositiveInt(b.minQuantity, 10),
        maxQuantity: parsePositiveInt(b.maxQuantity, 100000),
        avgTime: String(b.avgTime ?? '15 minutes'),
        refillEnabled: Boolean(b.refillEnabled),
        refillDays: Number(b.refillDays ?? 30),
        cancelEnabled: Boolean(b.cancelEnabled),
        dripfeedEnabled: Boolean(b.dripfeedEnabled),
        isActive: b.isActive !== false,
      })
      .returning();
    await logAdminActivity(req.authUser!.id, 'service_created', 'service', String(created.id), `Created service ${created.name}`, req.ip);
    res.status(201).json({ service: created });
  } catch {
    res.status(400).json({ error: 'Invalid service fields.' });
  }
});

adminRouter.patch('/services/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const b = req.body as Record<string, unknown>;
    const existing = await db.select().from(services).where(eq(services.id, id)).limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }
    const [updated] = await db
      .update(services)
      .set({
        categoryId: b.categoryId ? parsePositiveInt(b.categoryId) : existing[0].categoryId,
        providerId: b.providerId !== undefined ? (b.providerId ? parsePositiveInt(b.providerId) : null) : existing[0].providerId,
        fallbackProviderId:
          b.fallbackProviderId !== undefined
            ? b.fallbackProviderId
              ? parsePositiveInt(b.fallbackProviderId)
              : null
            : existing[0].fallbackProviderId,
        externalServiceId: b.externalServiceId !== undefined ? (b.externalServiceId ? String(b.externalServiceId) : null) : existing[0].externalServiceId,
        name: typeof b.name === 'string' ? b.name.trim() : existing[0].name,
        description: typeof b.description === 'string' ? b.description : existing[0].description,
        instructions: typeof b.instructions === 'string' ? b.instructions : existing[0].instructions,
        serviceType: typeof b.serviceType === 'string' ? b.serviceType : existing[0].serviceType,
        ratePer1000: b.ratePer1000 !== undefined ? parseMoney(b.ratePer1000).toFixed(4) : existing[0].ratePer1000,
        providerRatePer1000:
          b.providerRatePer1000 !== undefined ? parseMoney(b.providerRatePer1000).toFixed(4) : existing[0].providerRatePer1000,
        pricingMode: b.pricingMode === 'manual_override' || b.pricingMode === 'auto' ? b.pricingMode : existing[0].pricingMode,
        markupType: b.markupType === 'fixed' || b.markupType === 'percent' ? b.markupType : existing[0].markupType,
        markupValue: b.markupValue !== undefined ? parseMoney(b.markupValue).toFixed(4) : existing[0].markupValue,
        minProfit: b.minProfit !== undefined ? parseMoney(b.minProfit).toFixed(4) : existing[0].minProfit,
        priority: b.priority !== undefined ? parsePositiveInt(b.priority, 1) : existing[0].priority,
        minQuantity: b.minQuantity !== undefined ? parsePositiveInt(b.minQuantity, 10) : existing[0].minQuantity,
        maxQuantity: b.maxQuantity !== undefined ? parsePositiveInt(b.maxQuantity, 100000) : existing[0].maxQuantity,
        avgTime: typeof b.avgTime === 'string' ? b.avgTime : existing[0].avgTime,
        refillEnabled: typeof b.refillEnabled === 'boolean' ? b.refillEnabled : existing[0].refillEnabled,
        cancelEnabled: typeof b.cancelEnabled === 'boolean' ? b.cancelEnabled : existing[0].cancelEnabled,
        dripfeedEnabled: typeof b.dripfeedEnabled === 'boolean' ? b.dripfeedEnabled : existing[0].dripfeedEnabled,
        isActive: typeof b.isActive === 'boolean' ? b.isActive : existing[0].isActive,
        updatedAt: new Date(),
      })
      .where(eq(services.id, id))
      .returning();
    res.json({ service: updated });
  } catch {
    res.status(400).json({ error: 'Failed to update service.' });
  }
});

adminRouter.post('/services/:id/duplicate', async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params.id);
  const rows = await db.select().from(services).where(eq(services.id, id)).limit(1);
  if (!rows[0]) {
    res.status(404).json({ error: 'Service not found.' });
    return;
  }
  const src = rows[0];
  const [dup] = await db
    .insert(services)
    .values({
      categoryId: src.categoryId,
      providerId: src.providerId,
      fallbackProviderId: src.fallbackProviderId,
      externalServiceId: src.externalServiceId,
      name: `${src.name} (Copy)`,
      description: src.description,
      instructions: src.instructions,
      serviceType: src.serviceType,
      ratePer1000: src.ratePer1000,
      providerRatePer1000: src.providerRatePer1000,
      minQuantity: src.minQuantity,
      maxQuantity: src.maxQuantity,
      avgTime: src.avgTime,
      refillEnabled: src.refillEnabled,
      refillDays: src.refillDays,
      cancelEnabled: src.cancelEnabled,
      dripfeedEnabled: src.dripfeedEnabled,
      isActive: false,
      sortOrder: src.sortOrder + 1,
    })
    .returning();
  await logAdminActivity(req.authUser!.id, 'service_duplicated', 'service', String(dup.id), `Duplicated service #${id}`, req.ip);
  res.status(201).json({ service: dup });
});

adminRouter.get('/services/export', async (_req, res) => {
  const all = await db.select().from(services).orderBy(asc(services.sortOrder), asc(services.id));
  res.setHeader('Content-Disposition', `attachment; filename="services-export-${Date.now()}.json"`);
  res.json({ services: all });
});

adminRouter.post('/services/import-json', async (req: AuthRequest, res) => {
  try {
    const items = Array.isArray(req.body?.services) ? req.body.services : [];
    if (items.length === 0) {
      res.status(400).json({ error: 'Provide a non-empty services array.' });
      return;
    }
    let imported = 0;
    for (const s of items.slice(0, 200)) {
      if (!s?.name || !s?.categoryId) continue;
      await db.insert(services).values({
        categoryId: parsePositiveInt(s.categoryId),
        name: String(s.name).slice(0, 140),
        description: String(s.description ?? ''),
        instructions: String(s.instructions ?? ''),
        serviceType: String(s.serviceType ?? 'default'),
        ratePer1000: parseMoney(s.ratePer1000 ?? 1).toFixed(4),
        providerRatePer1000: parseMoney(s.providerRatePer1000 ?? 0).toFixed(4),
        minQuantity: parsePositiveInt(s.minQuantity, 10),
        maxQuantity: parsePositiveInt(s.maxQuantity, 100000),
        avgTime: String(s.avgTime ?? '15 minutes'),
        refillEnabled: Boolean(s.refillEnabled),
        cancelEnabled: Boolean(s.cancelEnabled),
        dripfeedEnabled: Boolean(s.dripfeedEnabled),
        isActive: s.isActive !== false,
      });
      imported++;
    }
    await logAdminActivity(req.authUser!.id, 'services_imported', 'service', 'json', `Imported ${imported} services`, req.ip);
    res.json({ imported });
  } catch {
    res.status(400).json({ error: 'Invalid import JSON payload.' });
  }
});

adminRouter.post('/services/bulk', async (req: AuthRequest, res) => {
  try {
    const { ids, action, value } = req.body as { ids?: number[]; action?: string; value?: number };
    if (!Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({ error: 'Select at least one service.' });
      return;
    }

    if (action === 'activate') {
      await db.update(services).set({ isActive: true, updatedAt: new Date() }).where(inArray(services.id, ids));
    } else if (action === 'deactivate') {
      await db.update(services).set({ isActive: false, updatedAt: new Date() }).where(inArray(services.id, ids));
    } else if (action === 'markup_percent' && typeof value === 'number') {
      const factor = 1 + value / 100;
      await db.execute(sql`UPDATE services SET rate_per_1000 = ROUND((rate_per_1000 * ${factor})::numeric, 4), updated_at = NOW() WHERE id = ANY(${ids})`);
    } else if (action === 'delete') {
      await db.delete(services).where(inArray(services.id, ids));
    }

    await logAdminActivity(req.authUser!.id, 'services_bulk_edit', 'service', ids.join(','), `Bulk action ${action} on ${ids.length} services`, req.ip);
    res.json({ ok: true });
  } catch {
    res.status(400).json({ error: 'Bulk action failed.' });
  }
});

adminRouter.delete('/services/:id', async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  await db.delete(services).where(eq(services.id, id));
  res.json({ ok: true });
});

// 5. Provider Management & Sync
adminRouter.get('/providers', async (_req, res) => {
  const [provRows, logs, syncedCounts, publishedCounts] = await Promise.all([
    db.select().from(providers).orderBy(desc(providers.createdAt)),
    db.select().from(providerLogs).orderBy(desc(providerLogs.createdAt)).limit(50),
    db
      .select({ providerId: providerServices.providerId, total: count() })
      .from(providerServices)
      .groupBy(providerServices.providerId),
    db
      .select({ providerId: services.providerId, total: count() })
      .from(services)
      .where(sql`${services.providerId} IS NOT NULL`)
      .groupBy(services.providerId),
  ]);
  const syncedMap = new Map(syncedCounts.map((r) => [r.providerId, Number(r.total)]));
  const publishedMap = new Map(publishedCounts.map((r) => [Number(r.providerId), Number(r.total)]));

  res.json({
    providers: provRows.map((p) => ({
      id: p.id,
      name: p.name,
      apiUrl: p.apiUrl,
      apiKeyMasked: maskSecret(p.apiKeySecret),
      hasApiSecret: Boolean(p.apiSecret),
      apiSecretMasked: p.apiSecret ? maskSecret(p.apiSecret) : '',
      balance: p.balance,
      currency: p.currency,
      status: p.status,
      markupType: p.markupType || 'percent',
      markupValue: p.markupValue ?? '50.0000',
      minProfitMargin: p.minProfitMargin ?? '0.0000',
      autoSyncRates: p.autoSyncRates !== false,
      priority: p.priority ?? 1,
      lastSyncAt: p.lastSyncAt,
      lastError: p.lastError,
      createdAt: p.createdAt,
      syncedServicesCount: syncedMap.get(p.id) ?? 0,
      publishedServicesCount: publishedMap.get(p.id) ?? 0,
    })),
    logs,
  });
});

adminRouter.post('/providers', async (req: AuthRequest, res) => {
  try {
    const {
      name,
      apiUrl,
      apiKey,
      apiSecret,
      currency,
      status,
      markupType,
      markupValue,
      markupPercent,
      minProfitMargin,
      autoSyncRates,
      autoSyncServices,
      priority,
    } = req.body as Record<string, unknown>;
    const cleanName = String(name ?? '').trim();
    const cleanUrl = String(apiUrl ?? '').trim();
    const cleanKey = String(apiKey ?? '').trim();
    if (!cleanName || !cleanUrl || !cleanKey) {
      res.status(400).json({ error: 'Provider name, API URL, and API key are required.' });
      return;
    }
    assertSafeProviderUrl(cleanUrl);
    const mType: 'percent' | 'fixed' = markupType === 'fixed' ? 'fixed' : 'percent';
    const rawMarkup =
      markupValue !== undefined
        ? Number(markupValue)
        : markupPercent !== undefined
          ? Number(markupPercent)
          : DEFAULT_MARKUP_PERCENT;
    const mVal = Number.isFinite(rawMarkup) && rawMarkup >= 0 ? rawMarkup : DEFAULT_MARKUP_PERCENT;
    const minProfit = Number.isFinite(Number(minProfitMargin)) && Number(minProfitMargin) >= 0 ? Number(minProfitMargin) : 0;

    const [created] = await db
      .insert(providers)
      .values({
        name: cleanName,
        apiUrl: cleanUrl,
        apiKeySecret: cleanKey,
        apiSecret: String(apiSecret ?? '').trim(),
        currency: String(currency ?? 'USD').trim().toUpperCase().slice(0, 8) || 'USD',
        status: status === 'inactive' ? 'inactive' : 'active',
        markupType: mType,
        markupValue: mVal.toFixed(4),
        minProfitMargin: minProfit.toFixed(4),
        autoSyncRates: autoSyncRates !== false,
        priority: parsePositiveInt(priority, 1),
      })
      .returning();

    let syncSummary: { syncedCount: number; publishedCount: number; updatedCount: number; syncError?: string } | null = null;
    if (autoSyncServices !== false) {
      try {
        const result = await syncAndPublishProviderServices(created.id, {
          markupType: mType,
          markupValue: mVal,
          minProfitMargin: minProfit,
          autoPublish: true,
        });
        syncSummary = {
          syncedCount: result.syncedCount,
          publishedCount: result.publishedCount,
          updatedCount: result.updatedCount,
        };
      } catch (syncErr: unknown) {
        syncSummary = {
          syncedCount: 0,
          publishedCount: 0,
          updatedCount: 0,
          syncError: syncErr instanceof Error ? syncErr.message : 'Initial provider catalog fetch failed.',
        };
      }
    }

    const refreshedRows = await db.select().from(providers).where(eq(providers.id, created.id)).limit(1);
    const finalProv = refreshedRows[0] ?? created;

    await logAdminActivity(
      req.authUser!.id,
      'provider_added',
      'provider',
      String(created.id),
      `Added provider ${created.name}${syncSummary ? ` (${syncSummary.publishedCount} services auto-added)` : ''}`,
      req.ip,
    );

    res.status(201).json({
      provider: {
        id: finalProv.id,
        name: finalProv.name,
        apiUrl: finalProv.apiUrl,
        apiKeyMasked: maskSecret(finalProv.apiKeySecret),
        hasApiSecret: Boolean(finalProv.apiSecret),
        apiSecretMasked: finalProv.apiSecret ? maskSecret(finalProv.apiSecret) : '',
        balance: finalProv.balance,
        currency: finalProv.currency,
        status: finalProv.status,
        markupType: finalProv.markupType,
        markupValue: finalProv.markupValue,
        minProfitMargin: finalProv.minProfitMargin,
        autoSyncRates: finalProv.autoSyncRates,
        priority: finalProv.priority,
        lastSyncAt: finalProv.lastSyncAt,
        lastError: finalProv.lastError,
        createdAt: finalProv.createdAt,
        syncedServicesCount: syncSummary?.syncedCount ?? 0,
        publishedServicesCount: syncSummary?.publishedCount ?? 0,
      },
      syncSummary,
    });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to add provider.' });
  }
});

adminRouter.patch('/providers/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const existingRows = await db.select().from(providers).where(eq(providers.id, id)).limit(1);
    const existing = existingRows[0];
    if (!existing) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }

    const b = req.body as Record<string, unknown>;
    const nextUrl = typeof b.apiUrl === 'string' && b.apiUrl.trim() ? b.apiUrl.trim() : existing.apiUrl;
    assertSafeProviderUrl(nextUrl);

    const rawKey = typeof b.apiKey === 'string' ? b.apiKey.trim() : '';
    const nextApiKey = rawKey && !rawKey.includes('••••') ? rawKey : existing.apiKeySecret;
    const rawSecret = typeof b.apiSecret === 'string' ? b.apiSecret.trim() : undefined;
    const nextApiSecret =
      rawSecret === undefined ? existing.apiSecret : rawSecret.includes('••••') ? existing.apiSecret : rawSecret;

    const nextMarkupType = b.markupType === 'fixed' || b.markupType === 'percent' ? b.markupType : existing.markupType;
    const nextMarkupVal =
      b.markupValue !== undefined && Number.isFinite(Number(b.markupValue)) && Number(b.markupValue) >= 0
        ? Number(b.markupValue).toFixed(4)
        : existing.markupValue;
    const nextMinProfit =
      b.minProfitMargin !== undefined && Number.isFinite(Number(b.minProfitMargin)) && Number(b.minProfitMargin) >= 0
        ? Number(b.minProfitMargin).toFixed(4)
        : existing.minProfitMargin;

    const [updated] = await db
      .update(providers)
      .set({
        name: typeof b.name === 'string' && b.name.trim() ? b.name.trim() : existing.name,
        apiUrl: nextUrl,
        apiKeySecret: nextApiKey,
        apiSecret: nextApiSecret,
        currency: typeof b.currency === 'string' && b.currency.trim() ? b.currency.trim().toUpperCase().slice(0, 8) : existing.currency,
        status: b.status === 'active' || b.status === 'inactive' ? b.status : existing.status,
        markupType: nextMarkupType,
        markupValue: nextMarkupVal,
        minProfitMargin: nextMinProfit,
        autoSyncRates: typeof b.autoSyncRates === 'boolean' ? b.autoSyncRates : existing.autoSyncRates,
        priority: b.priority !== undefined ? parsePositiveInt(b.priority, 1) : existing.priority,
        updatedAt: new Date(),
      })
      .where(eq(providers.id, id))
      .returning();

    await logAdminActivity(req.authUser!.id, 'provider_updated', 'provider', String(id), `Updated provider ${updated.name}`, req.ip);
    res.json({
      provider: {
        ...updated,
        apiKeySecret: undefined,
        apiKeyMasked: maskSecret(updated.apiKeySecret),
        hasApiSecret: Boolean(updated.apiSecret),
        apiSecretMasked: updated.apiSecret ? maskSecret(updated.apiSecret) : '',
      },
    });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update provider.' });
  }
});

adminRouter.delete('/providers/:id', async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  await db.delete(providers).where(eq(providers.id, id));
  res.json({ ok: true });
});

adminRouter.post('/providers/:id/test', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const rows = await db.select().from(providers).where(eq(providers.id, id)).limit(1);
    if (!rows[0]) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }
    const start = Date.now();
    const result = await fetchProviderBalance(rows[0]);
    res.json({ ok: true, latencyMs: Date.now() - start, ...result });
  } catch (error: unknown) {
    res.status(400).json({ ok: false, error: error instanceof Error ? error.message : 'Connection test failed.' });
  }
});

adminRouter.post('/providers/:id/check-balance', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const rows = await db.select().from(providers).where(eq(providers.id, id)).limit(1);
    if (!rows[0]) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }
    const result = await fetchProviderBalance(rows[0]);
    res.json(result);
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Balance check failed.' });
  }
});

adminRouter.post('/providers/:id/sync-services', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const rows = await db.select().from(providers).where(eq(providers.id, id)).limit(1);
    if (!rows[0]) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }
    const { markupPercent, markupType, markupValue, minProfitMargin, autoPublish } = (req.body ?? {}) as {
      markupPercent?: number;
      markupType?: 'percent' | 'fixed';
      markupValue?: number;
      minProfitMargin?: number;
      autoPublish?: boolean;
    };
    const effectiveVal =
      typeof markupValue === 'number' && Number.isFinite(markupValue) && markupValue >= 0
        ? markupValue
        : typeof markupPercent === 'number' && Number.isFinite(markupPercent) && markupPercent >= 0
          ? markupPercent
          : Number(rows[0].markupValue ?? DEFAULT_MARKUP_PERCENT);
    const result = await syncAndPublishProviderServices(id, {
      markupType: markupType ?? (rows[0].markupType === 'fixed' ? 'fixed' : 'percent'),
      markupValue: effectiveVal,
      minProfitMargin: typeof minProfitMargin === 'number' ? minProfitMargin : Number(rows[0].minProfitMargin ?? 0),
      autoPublish: autoPublish !== false,
    });
    await logAdminActivity(
      req.authUser!.id,
      'provider_services_synced',
      'provider',
      String(id),
      `Synced ${result.syncedCount} (${result.publishedCount} added, ${result.updatedCount} updated, ${result.deactivatedCount} deactivated)`,
      req.ip,
    );
    res.json(result);
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Service sync failed.' });
  }
});

adminRouter.get('/providers/:id/services', async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const rows = await db.select().from(providerServices).where(eq(providerServices.providerId, id)).limit(500);
  res.json({ services: rows });
});

adminRouter.post('/providers/:id/import-services', async (req: AuthRequest, res) => {
  try {
    const providerId = parsePositiveInt(req.params.id);
    const { externalServiceIds, categoryId, markupPercent } = req.body as {
      externalServiceIds?: string[];
      categoryId?: number;
      markupPercent?: number;
    };
    const catId = parsePositiveInt(categoryId);
    if (!catId || !Array.isArray(externalServiceIds) || externalServiceIds.length === 0) {
      res.status(400).json({ error: 'Category and external service IDs are required.' });
      return;
    }

    const factor = 1 + (Number(markupPercent ?? 30) / 100);
    const provSvcs = await db
      .select()
      .from(providerServices)
      .where(sql`${providerServices.providerId} = ${providerId} AND ${providerServices.externalServiceId} = ANY(${externalServiceIds})`);

    let imported = 0;
    for (const ps of provSvcs) {
      const baseRate = Number(ps.rate);
      const retailRate = (baseRate * factor).toFixed(4);
      await db.insert(services).values({
        categoryId: catId,
        providerId,
        externalServiceId: ps.externalServiceId,
        name: ps.name,
        description: `Synced from provider category: ${ps.categoryName}`,
        serviceType: ps.dripfeedSupported ? 'dripfeed' : 'default',
        ratePer1000: retailRate,
        providerRatePer1000: ps.rate,
        minQuantity: ps.minOrder,
        maxQuantity: ps.maxOrder,
        refillEnabled: ps.refillSupported,
        cancelEnabled: ps.cancelSupported,
        dripfeedEnabled: ps.dripfeedSupported,
        isActive: true,
      });
      imported++;
    }

    await logAdminActivity(req.authUser!.id, 'provider_services_imported', 'provider', String(providerId), `Imported ${imported} services`, req.ip);
    res.json({ imported });
  } catch {
    res.status(400).json({ error: 'Import failed.' });
  }
});

adminRouter.post('/orders/:id/sync-provider', async (req, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const rows = await db.select().from(orders).where(eq(orders.id, id)).limit(1);
    const order = rows[0];
    if (!order || !order.providerId || !order.externalOrderId) {
      res.status(400).json({ error: 'Order is not linked to an external provider order.' });
      return;
    }
    const provRows = await db.select().from(providers).where(eq(providers.id, order.providerId)).limit(1);
    if (!provRows[0]) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }

    const statusData = await callExternalProviderApi<{ status?: string; start_count?: string; remains?: string }>(provRows[0], {
      action: 'status',
      order: order.externalOrderId,
    });

    const mappedStatus = String(statusData.status ?? order.status).toLowerCase().replace(/\s+/g, '_');
    const [updated] = await db
      .update(orders)
      .set({
        status: mappedStatus,
        startCount: Number(statusData.start_count ?? order.startCount),
        remains: Number(statusData.remains ?? order.remains),
        updatedAt: new Date(),
      })
      .where(eq(orders.id, id))
      .returning();

    res.json({ order: updated });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Status sync failed.' });
  }
});

// 6. Payment Gateways, Deposits, Bank Accounts & Financial Ledger
adminRouter.get('/finance', async (_req, res) => {
  const [gateways, depositRows, paymentRows, txns, banks, couponRows] = await Promise.all([
    db.select().from(paymentGateways).orderBy(asc(paymentGateways.sortOrder)),
    db
      .select({
        id: deposits.id,
        userId: deposits.userId,
        username: users.username,
        gatewayName: paymentGateways.name,
        gatewayCode: paymentGateways.code,
        amount: deposits.amount,
        fee: deposits.fee,
        bonus: deposits.bonus,
        netCredited: deposits.netCredited,
        referenceCode: deposits.referenceCode,
        senderNumber: deposits.senderNumber,
        proofNote: deposits.proofNote,
        receiptImageUrl: deposits.receiptImageUrl,
        rejectionReason: deposits.rejectionReason,
        status: deposits.status,
        createdAt: deposits.createdAt,
      })
      .from(deposits)
      .innerJoin(users, eq(deposits.userId, users.id))
      .innerJoin(paymentGateways, eq(deposits.gatewayId, paymentGateways.id))
      .orderBy(desc(deposits.createdAt))
      .limit(200),
    db
      .select({
        id: payments.id,
        username: users.username,
        gatewayCode: payments.gatewayCode,
        externalTxnId: payments.externalTxnId,
        amount: payments.amount,
        status: payments.status,
        createdAt: payments.createdAt,
      })
      .from(payments)
      .innerJoin(users, eq(payments.userId, users.id))
      .orderBy(desc(payments.createdAt))
      .limit(100),
    db
      .select({
        id: transactions.id,
        username: users.username,
        type: transactions.type,
        amount: transactions.amount,
        balanceBefore: transactions.balanceBefore,
        balanceAfter: transactions.balanceAfter,
        description: transactions.description,
        createdAt: transactions.createdAt,
      })
      .from(transactions)
      .innerJoin(users, eq(transactions.userId, users.id))
      .orderBy(desc(transactions.createdAt))
      .limit(200),
    db.select().from(bankAccounts).orderBy(bankAccounts.id),
    db.select().from(coupons).orderBy(desc(coupons.createdAt)),
  ]);

  const totalPayments = depositRows.length;
  const successfulPayments = depositRows.filter((d) => d.status === 'completed').length;
  const pendingPayments = depositRows.filter((d) => d.status === 'pending').length;
  const failedPayments = depositRows.filter((d) => d.status === 'rejected').length;
  const totalApprovedVolume = depositRows
    .filter((d) => d.status === 'completed')
    .reduce((acc, d) => acc + Number(d.netCredited || 0), 0);

  res.json({
    gateways: gateways.map(sanitizeGatewayForAdmin),
    deposits: depositRows,
    payments: paymentRows,
    transactions: txns,
    bankAccounts: banks,
    coupons: couponRows,
    gatewayStats: {
      totalPayments,
      successfulPayments,
      pendingPayments,
      failedPayments,
      totalApprovedVolume: totalApprovedVolume.toFixed(2),
    },
  });
});

function buildGatewayConfigFromBody(incoming: Record<string, unknown>, oldCfg: Record<string, string> = {}): Record<string, string> {
  const nextCfg: Record<string, string> = { ...oldCfg };
  const urlFields = ['apiBaseUrl', 'apiEndpoint', 'createInvoiceUrl', 'verifyUrl', 'statusCheckUrl', 'callbackWebhookUrl', 'successUrl', 'cancelUrl'];
  for (const uf of urlFields) {
    if (typeof incoming[uf] === 'string') {
      const val = (incoming[uf] as string).trim();
      if (val) assertSafeProviderUrl(val);
      nextCfg[uf] = val;
    }
  }
  if (typeof incoming.adapter === 'string') {
    nextCfg['adapter'] = incoming.adapter.trim().slice(0, 40) || 'manual';
  }
  if (typeof incoming.merchantId === 'string') {
    nextCfg['merchantId'] = incoming.merchantId.trim().slice(0, 120);
  }
  if (typeof incoming.receiverNumber === 'string') {
    nextCfg['receiverNumber'] = incoming.receiverNumber.trim().slice(0, 120);
  }
  if (typeof incoming.walletType === 'string') {
    nextCfg['walletType'] = incoming.walletType.trim().slice(0, 80);
  }
  if (typeof incoming.extraConfigJson === 'string') {
    const rawExtra = incoming.extraConfigJson.trim();
    if (rawExtra) {
      JSON.parse(rawExtra);
    }
    nextCfg['extraConfigJson'] = rawExtra;
  }
  if (typeof incoming.autoSettle === 'boolean') {
    nextCfg['autoSettle'] = incoming.autoSettle ? 'true' : 'false';
  }
  for (const secretField of ['apiKey', 'apiSecret', 'webhookSecret']) {
    if (typeof incoming[secretField] === 'string') {
      const val = (incoming[secretField] as string).trim();
      if (val && !val.includes('••••')) {
        nextCfg[secretField] = val;
      } else if (val === '') {
        delete nextCfg[secretField];
      }
    }
  }
  return nextCfg;
}

adminRouter.post('/gateways', async (req: AuthRequest, res) => {
  try {
    const b = req.body as Record<string, unknown>;
    const rawCode = String(b.code ?? b.name ?? '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '');
    const name = String(b.name ?? '').trim();
    if (!rawCode || !name) {
      res.status(400).json({ error: 'Gateway name and code are required.' });
      return;
    }
    const existingCode = await db.select({ id: paymentGateways.id }).from(paymentGateways).where(eq(paymentGateways.code, rawCode)).limit(1);
    if (existingCode[0]) {
      res.status(409).json({ error: `A payment gateway with code "${rawCode}" already exists.` });
      return;
    }
    const nextCfg = b.config && typeof b.config === 'object' ? buildGatewayConfigFromBody(b.config as Record<string, unknown>) : {};
    const gwType = b.type === 'automatic' ? 'automatic' : 'manual';

    const [created] = await db
      .insert(paymentGateways)
      .values({
        code: rawCode.slice(0, 48),
        name,
        displayName: String(b.displayName ?? name).trim() || name,
        logoUrl: String(b.logoUrl ?? '').trim().slice(0, 500),
        currency: String(b.currency ?? 'USD').trim().toUpperCase().slice(0, 8) || 'USD',
        type: gwType,
        minAmount: Number(b.minAmount ?? 1).toFixed(2),
        maxAmount: Number(b.maxAmount ?? 10000).toFixed(2),
        feePercent: Number(b.feePercent ?? 0).toFixed(2),
        bonusPercent: Number(b.bonusPercent ?? 0).toFixed(2),
        instructions: String(b.instructions ?? ''),
        isActive: b.isActive !== false,
        sortOrder: Number(b.sortOrder ?? 10),
        configJson: nextCfg,
      })
      .returning();

    await logAdminActivity(req.authUser!.id, 'gateway_created', 'payment_gateway', String(created.id), `Created gateway ${created.name} (${created.type})`, req.ip);
    res.status(201).json({ gateway: sanitizeGatewayForAdmin(created) });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to create payment gateway.' });
  }
});

adminRouter.patch('/gateways/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const b = req.body as Record<string, unknown>;
    const existing = await db.select().from(paymentGateways).where(eq(paymentGateways.id, id)).limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Gateway not found.' });
      return;
    }

    const oldCfg = (existing[0].configJson ?? {}) as Record<string, string>;
    const nextCfg =
      b.config && typeof b.config === 'object'
        ? buildGatewayConfigFromBody(b.config as Record<string, unknown>, oldCfg)
        : oldCfg;

    const nextType = b.type === 'automatic' || b.type === 'manual' ? b.type : existing[0].type;

    const [updated] = await db
      .update(paymentGateways)
      .set({
        name: typeof b.name === 'string' && b.name.trim() ? b.name.trim() : existing[0].name,
        displayName: typeof b.displayName === 'string' ? b.displayName.trim() : existing[0].displayName,
        logoUrl: typeof b.logoUrl === 'string' ? b.logoUrl.trim().slice(0, 500) : existing[0].logoUrl,
        currency: typeof b.currency === 'string' && b.currency.trim() ? b.currency.trim().toUpperCase().slice(0, 8) : existing[0].currency,
        type: nextType,
        minAmount: b.minAmount !== undefined ? Number(b.minAmount).toFixed(2) : existing[0].minAmount,
        maxAmount: b.maxAmount !== undefined ? Number(b.maxAmount).toFixed(2) : existing[0].maxAmount,
        feePercent: b.feePercent !== undefined ? Number(b.feePercent).toFixed(2) : existing[0].feePercent,
        bonusPercent: b.bonusPercent !== undefined ? Number(b.bonusPercent).toFixed(2) : existing[0].bonusPercent,
        instructions: typeof b.instructions === 'string' ? b.instructions : existing[0].instructions,
        isActive: typeof b.isActive === 'boolean' ? b.isActive : existing[0].isActive,
        sortOrder: b.sortOrder !== undefined ? Number(b.sortOrder) : existing[0].sortOrder,
        configJson: nextCfg,
        updatedAt: new Date(),
      })
      .where(eq(paymentGateways.id, id))
      .returning();

    await logAdminActivity(req.authUser!.id, 'gateway_updated', 'payment_gateway', String(id), `Updated gateway ${updated.name} (${updated.type})`, req.ip);
    res.json({ gateway: sanitizeGatewayForAdmin(updated) });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update gateway.' });
  }
});

adminRouter.delete('/gateways/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const linkedDeposits = await db.select({ value: count() }).from(deposits).where(eq(deposits.gatewayId, id));
    if ((linkedDeposits[0]?.value ?? 0) > 0) {
      await db.update(paymentGateways).set({ isActive: false, updatedAt: new Date() }).where(eq(paymentGateways.id, id));
      res.json({ ok: true, deactivatedOnly: true, message: 'Gateway has historical deposits and was disabled instead of deleted.' });
      return;
    }
    await db.delete(paymentGateways).where(eq(paymentGateways.id, id));
    await logAdminActivity(req.authUser!.id, 'gateway_deleted', 'payment_gateway', String(id), `Deleted gateway #${id}`, req.ip);
    res.json({ ok: true });
  } catch {
    res.status(400).json({ error: 'Unable to delete payment gateway.' });
  }
});

adminRouter.post('/bank-accounts', async (req, res) => {
  const { bankName, accountName, accountNumber, branchName, routingCode, instructions } = req.body as Record<string, string>;
  if (!bankName?.trim() || !accountName?.trim() || !accountNumber?.trim()) {
    res.status(400).json({ error: 'Bank name, account name, and account number are required.' });
    return;
  }
  const [created] = await db
    .insert(bankAccounts)
    .values({
      bankName: bankName.trim(),
      accountName: accountName.trim(),
      accountNumber: accountNumber.trim(),
      branchName: (branchName ?? '').trim(),
      routingCode: (routingCode ?? '').trim(),
      instructions: (instructions ?? '').trim(),
    })
    .returning();
  res.status(201).json({ bankAccount: created });
});

adminRouter.delete('/bank-accounts/:id', async (req, res) => {
  await db.delete(bankAccounts).where(eq(bankAccounts.id, parsePositiveInt(req.params.id)));
  res.json({ ok: true });
});

adminRouter.post('/deposits/:id/approve', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const updated = await settleDepositTransactional(id, req.authUser!.id);
    await logAdminActivity(req.authUser!.id, 'deposit_approved', 'deposit', String(id), `Approved deposit ${updated.referenceCode}`, req.ip);
    res.json({ deposit: updated });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Approval failed.' });
  }
});

adminRouter.post('/deposits/:id/reject', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const reason = String(req.body?.reason ?? 'Transaction ID or receipt could not be verified.');
    const updated = await rejectDepositTransactional(id, req.authUser!.id, reason);
    res.json({ deposit: updated });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Rejection failed.' });
  }
});

// 7. Child Panels Management
adminRouter.get('/child-panels', async (_req, res) => {
  const rows = await db
    .select({
      id: childPanels.id,
      userId: childPanels.userId,
      username: users.username,
      domain: childPanels.domain,
      currencyCode: childPanels.currencyCode,
      adminUsername: childPanels.adminUsername,
      pricePerMonth: childPanels.pricePerMonth,
      status: childPanels.status,
      notes: childPanels.notes,
      createdAt: childPanels.createdAt,
    })
    .from(childPanels)
    .innerJoin(users, eq(childPanels.userId, users.id))
    .orderBy(desc(childPanels.createdAt));
  res.json({ childPanels: rows });
});

adminRouter.patch('/child-panels/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const { status, notes } = req.body as { status?: string; notes?: string };
    const allowed = ['pending', 'active', 'rejected', 'suspended'];
    if (!status || !allowed.includes(status)) {
      res.status(400).json({ error: 'Invalid status.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const existingRows = await tx.select().from(childPanels).where(eq(childPanels.id, id)).limit(1);
      const panel = existingRows[0];
      if (!panel) throw new Error('Child panel not found.');

      // Refund monthly fee automatically if rejecting a pending child panel
      if (status === 'rejected' && panel.status === 'pending') {
        const fee = Number(panel.pricePerMonth);
        const userRes = await tx.execute(sql`SELECT * FROM users WHERE id = ${panel.userId} FOR UPDATE`);
        const uRow = userRes.rows[0] as Record<string, unknown> | undefined;
        if (uRow) {
          const balBefore = Number(uRow['balance']);
          const balAfter = Math.round((balBefore + fee) * 10000) / 10000;
          await tx.update(users).set({ balance: balAfter.toFixed(4), updatedAt: new Date() }).where(eq(users.id, panel.userId));
          await tx.insert(transactions).values({
            userId: panel.userId,
            type: 'child_panel_refund',
            amount: fee.toFixed(4),
            balanceBefore: balBefore.toFixed(4),
            balanceAfter: balAfter.toFixed(4),
            referenceType: 'child_panel',
            referenceId: String(panel.id),
            description: `Refund for rejected Child Panel (${panel.domain})`,
          });
        }
      }

      const [saved] = await tx
        .update(childPanels)
        .set({ status, notes: notes !== undefined ? String(notes) : panel.notes, updatedAt: new Date() })
        .where(eq(childPanels.id, id))
        .returning();

      await tx.insert(notifications).values({
        userId: panel.userId,
        title: `Child Panel ${status.toUpperCase()}`,
        message: `Your child panel (${panel.domain}) is now ${status}.`,
        type: 'system',
      });

      return saved;
    });

    await logAdminActivity(req.authUser!.id, 'child_panel_updated', 'child_panel', String(id), `Set status=${status}`, req.ip);
    res.json({ childPanel: updated });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Child panel update failed.' });
  }
});

// 8. Admin Support Tickets
adminRouter.get('/tickets', async (_req, res) => {
  const rows = await db
    .select({
      id: tickets.id,
      ticketNumber: tickets.ticketNumber,
      userId: tickets.userId,
      username: users.username,
      subject: tickets.subject,
      category: tickets.category,
      priority: tickets.priority,
      status: tickets.status,
      createdAt: tickets.createdAt,
      updatedAt: tickets.updatedAt,
    })
    .from(tickets)
    .innerJoin(users, eq(tickets.userId, users.id))
    .orderBy(desc(tickets.updatedAt));
  res.json({ tickets: rows });
});

adminRouter.get('/tickets/:id', async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const rows = await db.select().from(tickets).where(eq(tickets.id, id)).limit(1);
  if (!rows[0]) {
    res.status(404).json({ error: 'Ticket not found.' });
    return;
  }
  const messages = await db
    .select({
      id: ticketMessages.id,
      senderRole: ticketMessages.senderRole,
      senderUsername: users.username,
      message: ticketMessages.message,
      attachmentName: ticketMessages.attachmentName,
      attachmentDataUrl: ticketMessages.attachmentDataUrl,
      createdAt: ticketMessages.createdAt,
    })
    .from(ticketMessages)
    .innerJoin(users, eq(ticketMessages.senderId, users.id))
    .where(eq(ticketMessages.ticketId, id))
    .orderBy(ticketMessages.createdAt);
  res.json({ ticket: rows[0], messages });
});

adminRouter.post('/tickets/:id/reply', async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params.id);
  const message = String(req.body?.message ?? '').trim();
  const status = String(req.body?.status ?? 'answered');
  if (!message) {
    res.status(400).json({ error: 'Reply message is required.' });
    return;
  }
  const [msg] = await db
    .insert(ticketMessages)
    .values({
      ticketId: id,
      senderId: req.authUser!.id,
      senderRole: 'admin',
      message,
    })
    .returning();
  await db.update(tickets).set({ status, updatedAt: new Date() }).where(eq(tickets.id, id));
  res.status(201).json({ message: msg });
});

// 9. Cron Jobs & Admin Tasks
adminRouter.get('/cron-jobs', async (_req, res) => {
  const overview = await getCronOverview();
  res.json(overview);
});

adminRouter.patch('/cron-jobs/:id', async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const isEnabled = Boolean(req.body?.isEnabled);
  const [updated] = await db.update(cronJobs).set({ isEnabled }).where(eq(cronJobs.id, id)).returning();
  res.json({ job: updated });
});

adminRouter.post('/cron-jobs/:slug/run', async (req: AuthRequest, res) => {
  try {
    const result = await runCronJobBySlug(req.params.slug);
    await logAdminActivity(req.authUser!.id, 'cron_manual_run', 'cron', req.params.slug, result.details, req.ip);
    res.json(result);
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Cron execution failed.' });
  }
});

adminRouter.get('/tasks', async (_req, res) => {
  const rows = await db.select().from(adminTasks).orderBy(desc(adminTasks.createdAt));
  res.json({ tasks: rows });
});

adminRouter.post('/tasks', async (req: AuthRequest, res) => {
  const { title, description, priority } = req.body as Record<string, string>;
  if (!title?.trim()) {
    res.status(400).json({ error: 'Task title is required.' });
    return;
  }
  const [created] = await db
    .insert(adminTasks)
    .values({
      title: title.trim().slice(0, 140),
      description: (description ?? '').trim(),
      priority: priority || 'medium',
      status: 'pending',
      assignedToId: req.authUser!.id,
    })
    .returning();
  res.status(201).json({ task: created });
});

adminRouter.patch('/tasks/:id', async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  const status = String(req.body?.status ?? 'completed');
  const [updated] = await db.update(adminTasks).set({ status, updatedAt: new Date() }).where(eq(adminTasks.id, id)).returning();
  res.json({ task: updated });
});

adminRouter.delete('/tasks/:id', async (req, res) => {
  await db.delete(adminTasks).where(eq(adminTasks.id, parsePositiveInt(req.params.id)));
  res.json({ ok: true });
});

// 10. Website CMS & Settings
adminRouter.get('/cms', async (_req, res) => {
  const [allSettings, allAnnouncements, allFaqs, allBlogs, allPages, allMenus] = await Promise.all([
    db.select().from(settings),
    db.select().from(announcements).orderBy(desc(announcements.createdAt)),
    db.select().from(faqs).orderBy(asc(faqs.sortOrder)),
    db.select().from(blogPosts).orderBy(desc(blogPosts.createdAt)),
    db.select().from(customPages).orderBy(asc(customPages.slug)),
    db.select().from(menus).orderBy(asc(menus.location), asc(menus.sortOrder)),
  ]);
  res.json({
    settings: allSettings,
    announcements: allAnnouncements,
    faqs: allFaqs,
    blogPosts: allBlogs,
    customPages: allPages,
    menus: allMenus,
  });
});

adminRouter.put('/settings', async (req: AuthRequest, res) => {
  const updates = req.body as Record<string, { value: string; groupName?: string } | string>;
  for (const [key, entry] of Object.entries(updates)) {
    const value = typeof entry === 'string' ? entry : String(entry?.value ?? '');
    const groupName = typeof entry === 'string' ? 'general' : entry?.groupName || 'general';
    await db
      .insert(settings)
      .values({ key, value, groupName, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: settings.key,
        set: { value, updatedAt: new Date() },
      });
  }
  await logAdminActivity(req.authUser!.id, 'settings_updated', 'settings', 'bulk', 'Updated platform configuration', req.ip);
  res.json({ ok: true });
});

adminRouter.post('/announcements', async (req, res) => {
  const { title, content, category } = req.body as Record<string, string>;
  const [created] = await db
    .insert(announcements)
    .values({ title: title.trim(), content: content.trim(), category: category || 'service_update' })
    .returning();
  res.status(201).json({ announcement: created });
});

adminRouter.delete('/announcements/:id', async (req, res) => {
  await db.delete(announcements).where(eq(announcements.id, parsePositiveInt(req.params.id)));
  res.json({ ok: true });
});

adminRouter.post('/faqs', async (req, res) => {
  const { question, answer, category, sortOrder } = req.body as Record<string, unknown>;
  const [created] = await db
    .insert(faqs)
    .values({
      question: String(question ?? '').trim(),
      answer: String(answer ?? '').trim(),
      category: String(category ?? 'General'),
      sortOrder: Number(sortOrder ?? 0),
    })
    .returning();
  res.status(201).json({ faq: created });
});

adminRouter.delete('/faqs/:id', async (req, res) => {
  await db.delete(faqs).where(eq(faqs.id, parsePositiveInt(req.params.id)));
  res.json({ ok: true });
});

adminRouter.post('/blog', async (req, res) => {
  const { title, excerpt, content, category, authorName } = req.body as Record<string, string>;
  const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36).slice(-4)}`;
  const [created] = await db
    .insert(blogPosts)
    .values({
      title: title.trim(),
      slug,
      excerpt: excerpt.trim(),
      content: content.trim(),
      category: category || 'Growth Strategy',
      authorName: authorName || 'family Smm Editorial',
    })
    .returning();
  res.status(201).json({ post: created });
});

adminRouter.delete('/blog/:id', async (req, res) => {
  await db.delete(blogPosts).where(eq(blogPosts.id, parsePositiveInt(req.params.id)));
  res.json({ ok: true });
});

adminRouter.post('/pages', async (req, res) => {
  const { slug, title, content, metaDescription } = req.body as Record<string, string>;
  const cleanSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const [saved] = await db
    .insert(customPages)
    .values({
      slug: cleanSlug,
      title: title.trim(),
      content,
      metaDescription: metaDescription || '',
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: customPages.slug,
      set: { title: title.trim(), content, metaDescription: metaDescription || '', updatedAt: new Date() },
    })
    .returning();
  res.json({ page: saved });
});

adminRouter.post('/menus', async (req, res) => {
  const { location, label, href, sortOrder } = req.body as Record<string, unknown>;
  const [created] = await db
    .insert(menus)
    .values({
      location: String(location ?? 'header'),
      label: String(label ?? '').trim(),
      href: String(href ?? '/').trim(),
      sortOrder: Number(sortOrder ?? 0),
    })
    .returning();
  res.status(201).json({ menu: created });
});

adminRouter.delete('/menus/:id', async (req, res) => {
  await db.delete(menus).where(eq(menus.id, parsePositiveInt(req.params.id)));
  res.json({ ok: true });
});

// 11. Advanced Settings, Security, Login & Verification Logs, Backup
adminRouter.get('/advanced', async (_req, res) => {
  const [allThemes, allLanguages, allCurrencies, allCoupons, allRoles, actLogs, secLogs, logins, verifications] = await Promise.all([
    db.select().from(themes),
    db.select().from(languages),
    db.select().from(currencies),
    db.select().from(coupons).orderBy(desc(coupons.createdAt)),
    db.select().from(adminRoles),
    db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(100),
    db.select().from(securityLogs).orderBy(desc(securityLogs.createdAt)).limit(100),
    db
      .select({
        id: loginHistory.id,
        userId: loginHistory.userId,
        username: users.username,
        ipAddress: loginHistory.ipAddress,
        userAgent: loginHistory.userAgent,
        method: loginHistory.method,
        status: loginHistory.status,
        createdAt: loginHistory.createdAt,
      })
      .from(loginHistory)
      .innerJoin(users, eq(loginHistory.userId, users.id))
      .orderBy(desc(loginHistory.createdAt))
      .limit(100),
    db
      .select({
        id: verificationLogs.id,
        username: users.username,
        channel: verificationLogs.channel,
        target: verificationLogs.target,
        status: verificationLogs.status,
        createdAt: verificationLogs.createdAt,
      })
      .from(verificationLogs)
      .innerJoin(users, eq(verificationLogs.userId, users.id))
      .orderBy(desc(verificationLogs.createdAt))
      .limit(100),
  ]);
  res.json({
    themes: allThemes,
    languages: allLanguages,
    currencies: allCurrencies,
    coupons: allCoupons,
    roles: allRoles,
    activityLogs: actLogs,
    securityLogs: secLogs,
    loginHistory: logins,
    verificationLogs: verifications,
    systemInfo: {
      nodeVersion: process.version,
      platform: process.platform,
      uptimeSeconds: Math.floor(process.uptime()),
      databaseEngine: 'PostgreSQL (Cloud SQL)',
      orm: 'Drizzle ORM',
    },
  });
});

adminRouter.post('/themes/:id/activate', async (req, res) => {
  const id = parsePositiveInt(req.params.id);
  await db.update(themes).set({ isActive: false });
  const [activated] = await db.update(themes).set({ isActive: true }).where(eq(themes.id, id)).returning();
  res.json({ theme: activated });
});

adminRouter.post('/currencies', async (req, res) => {
  const { code, name, symbol, rateToUsd } = req.body as Record<string, string>;
  const [saved] = await db
    .insert(currencies)
    .values({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      symbol: symbol.trim(),
      rateToUsd: Number(rateToUsd || 1).toFixed(6),
    })
    .onConflictDoUpdate({
      target: currencies.code,
      set: { name: name.trim(), symbol: symbol.trim(), rateToUsd: Number(rateToUsd || 1).toFixed(6) },
    })
    .returning();
  res.json({ currency: saved });
});

adminRouter.post('/languages', async (req, res) => {
  const { code, name, nativeName, isRtl } = req.body as Record<string, unknown>;
  const [saved] = await db
    .insert(languages)
    .values({
      code: String(code).trim().toLowerCase(),
      name: String(name).trim(),
      nativeName: String(nativeName).trim(),
      isRtl: Boolean(isRtl),
    })
    .onConflictDoUpdate({
      target: languages.code,
      set: { name: String(name).trim(), nativeName: String(nativeName).trim(), isRtl: Boolean(isRtl) },
    })
    .returning();
  res.json({ language: saved });
});

adminRouter.post('/coupons', async (req: AuthRequest, res) => {
  try {
    const { code, type, value, minDeposit, maxUses, expiresAt, isActive } = req.body as Record<string, unknown>;
    const cleanCode = String(code ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (cleanCode.length < 3) {
      res.status(400).json({ error: 'Promo code must be at least 3 alphanumeric characters.' });
      return;
    }
    const existing = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, cleanCode)).limit(1);
    if (existing[0]) {
      res.status(409).json({ error: `Promo code "${cleanCode}" already exists.` });
      return;
    }
    const parsedExpiry = typeof expiresAt === 'string' && expiresAt.trim() ? new Date(expiresAt) : null;
    const validExpiry = parsedExpiry && !Number.isNaN(parsedExpiry.getTime()) ? parsedExpiry : null;
    const [created] = await db
      .insert(coupons)
      .values({
        code: cleanCode,
        type: type === 'percent_discount' ? 'percent_discount' : 'bonus_credit',
        value: Math.max(0.01, Number(value ?? 5)).toFixed(2),
        minDeposit: Math.max(0, Number(minDeposit ?? 0)).toFixed(2),
        maxUses: Math.max(1, Number(maxUses ?? 100)),
        expiresAt: validExpiry,
        isActive: isActive !== false,
      })
      .returning();
    await logAdminActivity(req.authUser!.id, 'coupon_created', 'coupon', String(created.id), `Created promo code ${created.code}`, req.ip);
    res.status(201).json({ coupon: created });
  } catch {
    res.status(400).json({ error: 'Failed to create promo code.' });
  }
});

adminRouter.patch('/coupons/:id', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const existing = await db.select().from(coupons).where(eq(coupons.id, id)).limit(1);
    if (!existing[0]) {
      res.status(404).json({ error: 'Promo code not found.' });
      return;
    }
    const { type, value, minDeposit, maxUses, expiresAt, isActive } = req.body as Record<string, unknown>;
    let nextExpiry = existing[0].expiresAt;
    if (expiresAt === null || expiresAt === '') {
      nextExpiry = null;
    } else if (typeof expiresAt === 'string' && expiresAt.trim()) {
      const parsed = new Date(expiresAt);
      if (!Number.isNaN(parsed.getTime())) nextExpiry = parsed;
    }
    const [updated] = await db
      .update(coupons)
      .set({
        type: type === 'percent_discount' || type === 'bonus_credit' ? type : existing[0].type,
        value: value !== undefined ? Math.max(0.01, Number(value)).toFixed(2) : existing[0].value,
        minDeposit: minDeposit !== undefined ? Math.max(0, Number(minDeposit)).toFixed(2) : existing[0].minDeposit,
        maxUses: maxUses !== undefined ? Math.max(1, Number(maxUses)) : existing[0].maxUses,
        expiresAt: nextExpiry,
        isActive: typeof isActive === 'boolean' ? isActive : existing[0].isActive,
      })
      .where(eq(coupons.id, id))
      .returning();
    res.json({ coupon: updated });
  } catch {
    res.status(400).json({ error: 'Failed to update promo code.' });
  }
});

adminRouter.delete('/coupons/:id', async (req, res) => {
  await db.delete(coupons).where(eq(coupons.id, parsePositiveInt(req.params.id)));
  res.json({ ok: true });
});

adminRouter.get('/backup/json', async (req: AuthRequest, res) => {
  const [allUsers, allCats, allSvcs, allOrders, allTxns, allSettings] = await Promise.all([
    db
      .select({
        id: users.id,
        username: users.username,
        email: users.email,
        role: users.role,
        balance: users.balance,
        createdAt: users.createdAt,
      })
      .from(users),
    db.select().from(categories),
    db.select().from(services),
    db.select().from(orders),
    db.select().from(transactions),
    db.select().from(settings),
  ]);
  await logAdminActivity(req.authUser!.id, 'database_backup_exported', 'system', 'backup', 'Exported database backup snapshot', req.ip);
  res.setHeader('Content-Disposition', `attachment; filename="smmgen-backup-${Date.now()}.json"`);
  res.json({
    exportedAt: new Date().toISOString(),
    users: allUsers,
    categories: allCats,
    services: allSvcs,
    orders: allOrders,
    transactions: allTxns,
    settings: allSettings,
  });
});

// 12. Main Owner Admin Email & Database Configuration Management (Single Owner Lock)
adminRouter.get('/owner-security', async (req: AuthRequest, res) => {
  const ownerEmail = await getOwnerAdminEmail();
  const [recentOwnerLogs, dbHostRow, dbNameRow, dbUserRow, dbUpdatedRow] = await Promise.all([
    db
      .select()
      .from(securityLogs)
      .where(inArray(securityLogs.eventType, ['owner_email_updated', 'database_config_updated', 'database_restored']))
      .orderBy(desc(securityLogs.createdAt))
      .limit(15),
    db.select().from(settings).where(eq(settings.key, 'db_config_host')).limit(1),
    db.select().from(settings).where(eq(settings.key, 'db_config_name')).limit(1),
    db.select().from(settings).where(eq(settings.key, 'db_config_user')).limit(1),
    db.select().from(settings).where(eq(settings.key, 'db_config_updated_at')).limit(1),
  ]);

  const activeHost = dbHostRow[0]?.value || process.env['SQL_HOST'] || '';
  const activeDb = dbNameRow[0]?.value || process.env['SQL_DB_NAME'] || '';
  const activeUser = dbUserRow[0]?.value || process.env['SQL_USER'] || '';

  res.json({
    ownerEmail,
    accountEmail: req.authUser!.email,
    databaseConfig: {
      host: activeHost ? `${activeHost.slice(0, 6)}••••` : 'Cloud SQL Socket / Managed',
      database: activeDb || 'smmgen',
      username: activeUser ? maskSecret(activeUser) : 'postgres',
      hasPassword: Boolean(process.env['SQL_PASSWORD']),
      engine: 'PostgreSQL (Cloud SQL)',
      lastUpdatedAt: dbUpdatedRow[0]?.value || null,
    },
    auditLogs: recentOwnerLogs,
  });
});

adminRouter.put('/owner-email', async (req: AuthRequest, res) => {
  try {
    const owner = req.authUser!;
    const { newEmail, currentPassword } = req.body as { newEmail?: string; currentPassword?: string };
    const cleanEmail = String(newEmail ?? '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid new owner email address.' });
      return;
    }

    if (owner.passwordHash) {
      if (!currentPassword || !(await verifyPassword(currentPassword, owner.passwordHash))) {
        res.status(401).json({ error: 'Current owner password is incorrect.' });
        return;
      }
    }

    const conflict = await db.select({ id: users.id }).from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (conflict[0] && conflict[0].id !== owner.id) {
      res.status(409).json({ error: 'Another user account already uses this email address.' });
      return;
    }

    const oldEmail = owner.email;
    await db.transaction(async (tx) => {
      await tx.update(users).set({ email: cleanEmail, updatedAt: new Date() }).where(eq(users.id, owner.id));
      await tx
        .insert(settings)
        .values({ key: 'owner_admin_email', groupName: 'security', value: cleanEmail, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value: cleanEmail, updatedAt: new Date() },
        });
      await tx.insert(securityLogs).values({
        userId: owner.id,
        eventType: 'owner_email_updated',
        severity: 'critical',
        ipAddress: req.ip || 'unknown',
        details: `Main owner email changed from ${oldEmail} to ${cleanEmail}`,
      });
    });

    invalidateOwnerEmailCache();
    await logAdminActivity(owner.id, 'owner_email_updated', 'security', String(owner.id), `Changed owner email to ${cleanEmail}`, req.ip);

    res.json({ ok: true, ownerEmail: cleanEmail });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Failed to update owner email.' });
  }
});

adminRouter.post('/database/test', async (req: AuthRequest, res) => {
  const { host, port, database, user, password } = (req.body ?? {}) as Record<string, string>;
  const targetHost = (host || process.env['SQL_HOST'] || '').trim();
  const targetDb = (database || process.env['SQL_DB_NAME'] || '').trim();
  const targetUser = (user || process.env['SQL_USER'] || '').trim();
  const targetPass = password && !password.includes('••••') ? password : process.env['SQL_PASSWORD'] || '';
  const targetPort = Number(port) || 5432;

  if (!targetHost || !targetDb || !targetUser) {
    res.status(400).json({ ok: false, error: 'Database host, name, and username are required to run a connection test.' });
    return;
  }

  const start = Date.now();
  const client = new PgClient({
    host: targetHost,
    port: targetPort,
    database: targetDb,
    user: targetUser,
    password: targetPass,
    connectionTimeoutMillis: 6000,
  });

  try {
    await client.connect();
    const check = await client.query('SELECT NOW() AS server_time, current_database() AS db_name');
    res.json({
      ok: true,
      latencyMs: Date.now() - start,
      serverTime: check.rows[0]?.server_time,
      database: check.rows[0]?.db_name,
    });
  } catch (err: unknown) {
    res.status(400).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Database connection test failed.',
    });
  } finally {
    await client.end().catch(() => undefined);
  }
});

adminRouter.put('/database/config', async (req: AuthRequest, res) => {
  const { host, port, database, user, password } = (req.body ?? {}) as Record<string, string>;
  const targetHost = (host || '').trim();
  const targetDb = (database || '').trim();
  const targetUser = (user || '').trim();
  const targetPass = password && !password.includes('••••') ? password : process.env['SQL_PASSWORD'] || '';
  const targetPort = Number(port) || 5432;

  if (!targetHost || !targetDb || !targetUser) {
    res.status(400).json({ error: 'Host, database name, and username are required.' });
    return;
  }

  // Mandatory connection verification before saving config
  const client = new PgClient({
    host: targetHost,
    port: targetPort,
    database: targetDb,
    user: targetUser,
    password: targetPass,
    connectionTimeoutMillis: 6000,
  });

  try {
    await client.connect();
    await client.query('SELECT 1');
  } catch (err: unknown) {
    await client.end().catch(() => undefined);
    res.status(400).json({
      error: `Connection verification failed — configuration was NOT changed (${err instanceof Error ? err.message : 'Error'})`,
    });
    return;
  } finally {
    await client.end().catch(() => undefined);
  }

  try {
    // Save pre-change backup metadata snapshot before applying
    const [catsCount, svcsCount, ordersCount] = await Promise.all([
      db.select({ value: count() }).from(categories),
      db.select({ value: count() }).from(services),
      db.select({ value: count() }).from(orders),
    ]);
    const preChangeMeta = JSON.stringify({
      savedAt: new Date().toISOString(),
      previousHost: process.env['SQL_HOST'] || 'managed',
      previousDb: process.env['SQL_DB_NAME'] || 'smmgen',
      counts: { categories: catsCount[0]?.value ?? 0, services: svcsCount[0]?.value ?? 0, orders: ordersCount[0]?.value ?? 0 },
    });

    const entries: Array<[string, string]> = [
      ['db_config_host', targetHost],
      ['db_config_port', String(targetPort)],
      ['db_config_name', targetDb],
      ['db_config_user', targetUser],
      ['db_config_updated_at', new Date().toISOString()],
      ['db_prechange_snapshot', preChangeMeta],
    ];
    for (const [k, v] of entries) {
      await db
        .insert(settings)
        .values({ key: k, groupName: 'database', value: v, updatedAt: new Date() })
        .onConflictDoUpdate({ target: settings.key, set: { value: v, updatedAt: new Date() } });
    }

    await db.insert(securityLogs).values({
      userId: req.authUser!.id,
      eventType: 'database_config_updated',
      severity: 'critical',
      ipAddress: req.ip || 'unknown',
      details: `Verified and saved DB profile for ${targetDb} on ${targetHost}`,
    });
    await logAdminActivity(req.authUser!.id, 'database_config_updated', 'system', 'database', `Verified DB config (${targetDb})`, req.ip);

    res.json({ ok: true, message: 'Database connection verified, pre-change snapshot archived, and profile saved.' });
  } catch {
    res.status(500).json({ error: 'Failed to persist verified database profile.' });
  }
});

adminRouter.post('/database/restore', async (req: AuthRequest, res) => {
  try {
    const snapshot = req.body as {
      settings?: Array<{ key: string; groupName?: string; value: string }>;
      categories?: Array<{ name: string; slug: string; platform: string; sortOrder?: number }>;
    };
    if (!snapshot || (!Array.isArray(snapshot.settings) && !Array.isArray(snapshot.categories))) {
      res.status(400).json({ error: 'Valid family Smm backup JSON snapshot is required.' });
      return;
    }

    let restoredSettings = 0;
    let restoredCategories = 0;

    await db.transaction(async (tx) => {
      if (Array.isArray(snapshot.settings)) {
        for (const s of snapshot.settings.slice(0, 200)) {
          if (!s?.key || s.key === 'owner_admin_email' || s.key.startsWith('db_')) continue;
          await tx
            .insert(settings)
            .values({
              key: String(s.key).slice(0, 80),
              groupName: String(s.groupName ?? 'general').slice(0, 40),
              value: String(s.value ?? ''),
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: settings.key,
              set: { value: String(s.value ?? ''), updatedAt: new Date() },
            });
          restoredSettings++;
        }
      }
      if (Array.isArray(snapshot.categories)) {
        for (const c of snapshot.categories.slice(0, 200)) {
          if (!c?.slug || !c?.name) continue;
          await tx
            .insert(categories)
            .values({
              name: String(c.name).slice(0, 120),
              slug: String(c.slug).slice(0, 80),
              platform: String(c.platform ?? 'Other').slice(0, 40),
              sortOrder: Number(c.sortOrder ?? 0),
              isActive: true,
            })
            .onConflictDoNothing();
          restoredCategories++;
        }
      }
    });

    await db.insert(securityLogs).values({
      userId: req.authUser!.id,
      eventType: 'database_restored',
      severity: 'warning',
      ipAddress: req.ip || 'unknown',
      details: `Restored ${restoredSettings} settings and ${restoredCategories} categories from backup JSON`,
    });

    res.json({ ok: true, restoredSettings, restoredCategories });
  } catch {
    res.status(400).json({ error: 'Failed to restore from backup snapshot.' });
  }
});
