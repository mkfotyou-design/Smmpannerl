import { Router } from 'express';
import { and, asc, desc, eq, isNull, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  apiKeys,
  bankAccounts,
  categories,
  childPanels,
  clientServiceOverrides,
  deposits,
  favoriteServices,
  loginHistory,
  notifications,
  orderLogs,
  orders,
  orderTemplates,
  paymentGateways,
  referrals,
  refillRequests,
  services,
  settings,
  ticketMessages,
  tickets,
  transactions,
  users,
  verificationLogs,
} from '../db/schema.ts';
import { isOwnerAdminUserAsync, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  checkRateLimit,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  parseMoney,
  parsePositiveInt,
  sanitizeImageDataUrl,
  verifyPassword,
} from '../lib/security.ts';
import {
  placeOrderTransactional,
  refundOrderTransactional,
  requestOrderRefill,
  updateSubscriptionState,
} from '../services/orderService.ts';
import { createDepositRequest, redeemCouponTransactional } from '../services/financeService.ts';
import { createGatewayInvoice } from '../services/paymentGatewayService.ts';

export const userRouter = Router();
userRouter.use(requireAuth);

function escapeCsvCell(val: unknown): string {
  const raw = String(val ?? '');
  const sanitized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

userRouter.get('/me', async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const [favs, unreadRows, keyRows, isOwner] = await Promise.all([
    db.select({ serviceId: favoriteServices.serviceId }).from(favoriteServices).where(eq(favoriteServices.userId, user.id)),
    db
      .select({ id: notifications.id })
      .from(notifications)
      .where(and(or(eq(notifications.userId, user.id), isNull(notifications.userId)), eq(notifications.isRead, false))),
    db.select().from(apiKeys).where(eq(apiKeys.userId, user.id)).orderBy(desc(apiKeys.createdAt)),
    isOwnerAdminUserAsync(user),
  ]);

  res.json({
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      role: isOwner ? 'super_admin' : 'user',
      status: user.status,
      balance: user.balance,
      spent: user.spent,
      discountRate: user.discountRate,
      apiKeyPreview: user.apiKeyPreview,
      referralCode: user.referralCode,
      referralEarnings: user.referralEarnings,
      currencyCode: user.currencyCode,
      languageCode: user.languageCode,
      timezone: user.timezone,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      themePreference: user.themePreference || 'light',
      liquidGlass: Boolean(user.liquidGlass),
      emailVerified: user.emailVerified,
      smsVerified: user.smsVerified,
      twoFactorEnabled: user.twoFactorEnabled,
      createdAt: user.createdAt,
    },
    favoriteServiceIds: favs.map((f) => f.serviceId),
    unreadNotifications: unreadRows.length,
    apiKeys: keyRows.map((k) => ({
      id: k.id,
      name: k.name,
      keyPrefix: k.keyPrefix,
      isActive: k.isActive,
      lastUsedAt: k.lastUsedAt,
      createdAt: k.createdAt,
    })),
  });
});

userRouter.patch('/profile', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const {
      fullName,
      currencyCode,
      languageCode,
      timezone,
      twoFactorEnabled,
      phone,
      avatarUrl,
      themePreference,
      liquidGlass,
    } = req.body as Record<string, unknown>;

    const cleanRasterAvatar = sanitizeImageDataUrl(typeof avatarUrl === 'string' ? avatarUrl : null, 600_000);
    const safeAvatar =
      typeof avatarUrl === 'string'
        ? avatarUrl === ''
          ? ''
          : cleanRasterAvatar ?? (avatarUrl.startsWith('https://') ? avatarUrl.slice(0, 500) : user.avatarUrl)
        : user.avatarUrl;

    const cleanPhone = typeof phone === 'string' ? phone.trim().slice(0, 32) : user.phone;
    const smsStillVerified = typeof phone === 'string' && phone.trim() !== user.phone ? false : user.smsVerified;
    const nextTheme =
      themePreference === 'dark' || themePreference === 'light' ? themePreference : user.themePreference || 'light';
    const nextGlass = typeof liquidGlass === 'boolean' ? liquidGlass : Boolean(user.liquidGlass);

    const [updated] = await db
      .update(users)
      .set({
        fullName: typeof fullName === 'string' ? fullName.trim().slice(0, 80) : user.fullName,
        currencyCode: typeof currencyCode === 'string' ? currencyCode.trim().slice(0, 8) : user.currencyCode,
        languageCode: typeof languageCode === 'string' ? languageCode.trim().slice(0, 8) : user.languageCode,
        timezone: typeof timezone === 'string' ? timezone.trim().slice(0, 60) : user.timezone,
        phone: cleanPhone,
        avatarUrl: safeAvatar,
        themePreference: nextTheme,
        liquidGlass: nextGlass,
        smsVerified: smsStillVerified,
        twoFactorEnabled: typeof twoFactorEnabled === 'boolean' ? twoFactorEnabled : user.twoFactorEnabled,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();

    res.json({
      user: {
        id: updated.id,
        fullName: updated.fullName,
        currencyCode: updated.currencyCode,
        languageCode: updated.languageCode,
        timezone: updated.timezone,
        phone: updated.phone,
        avatarUrl: updated.avatarUrl,
        themePreference: updated.themePreference,
        liquidGlass: updated.liquidGlass,
        smsVerified: updated.smsVerified,
        twoFactorEnabled: updated.twoFactorEnabled,
      },
    });
  } catch {
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// Email & SMS Verification endpoints
userRouter.post('/verifications/request', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const channel = req.body?.channel === 'sms' ? 'sms' : 'email';
    const target = channel === 'sms' ? (String(req.body?.target || user.phone || '')).trim() : user.email;
    if (!target) {
      res.status(400).json({ error: channel === 'sms' ? 'Please add a valid phone number first.' : 'Email address missing.' });
      return;
    }

    const code = String(Math.floor(100000 + Math.random() * 900000));
    await db.insert(verificationLogs).values({
      userId: user.id,
      channel,
      target,
      codeHash: hashToken(`${channel}:${code}`),
      status: 'pending',
      expiresAt: new Date(Date.now() + 10 * 60 * 1000),
    });

    const configured = channel === 'email' ? Boolean(process.env['SMTP_HOST']) : Boolean(process.env['SMS_API_KEY']);
    res.json({
      channel,
      target,
      message: configured
        ? `Verification code sent to ${target}.`
        : `No external ${channel.toUpperCase()} relay key configured in environment; use the verification code shown below.`,
      previewCode: configured ? undefined : code,
    });
  } catch {
    res.status(500).json({ error: 'Failed to issue verification code.' });
  }
});

userRouter.post('/verifications/verify', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const channel = req.body?.channel === 'sms' ? 'sms' : 'email';
    const code = String(req.body?.code ?? '').trim();
    if (!code) {
      res.status(400).json({ error: 'Verification code is required.' });
      return;
    }

    const codeHash = hashToken(`${channel}:${code}`);
    const rows = await db
      .select()
      .from(verificationLogs)
      .where(and(eq(verificationLogs.userId, user.id), eq(verificationLogs.channel, channel), eq(verificationLogs.codeHash, codeHash)))
      .orderBy(desc(verificationLogs.createdAt))
      .limit(1);

    const logRow = rows[0];
    if (!logRow || logRow.status !== 'pending' || logRow.expiresAt < new Date()) {
      res.status(400).json({ error: 'Verification code is invalid or expired.' });
      return;
    }

    await db.update(verificationLogs).set({ status: 'verified' }).where(eq(verificationLogs.id, logRow.id));
    if (channel === 'email') {
      await db.update(users).set({ emailVerified: true, updatedAt: new Date() }).where(eq(users.id, user.id));
    } else {
      await db
        .update(users)
        .set({ smsVerified: true, phone: logRow.target, updatedAt: new Date() })
        .where(eq(users.id, user.id));
    }

    res.json({ verified: true, channel });
  } catch {
    res.status(500).json({ error: 'Verification check failed.' });
  }
});

userRouter.get('/login-history', async (req: AuthRequest, res) => {
  const rows = await db
    .select()
    .from(loginHistory)
    .where(eq(loginHistory.userId, req.authUser!.id))
    .orderBy(desc(loginHistory.createdAt))
    .limit(50);
  res.json({ loginHistory: rows });
});

userRouter.post('/change-password', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };
    if (!newPassword || newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }

    if (user.passwordHash) {
      if (!currentPassword || !(await verifyPassword(currentPassword, user.passwordHash))) {
        res.status(400).json({ error: 'Current password is incorrect.' });
        return;
      }
    }

    const newHash = await hashPassword(newPassword);
    await db.update(users).set({ passwordHash: newHash, updatedAt: new Date() }).where(eq(users.id, user.id));
    res.json({ message: 'Password updated successfully.' });
  } catch {
    res.status(500).json({ error: 'Failed to change password.' });
  }
});

userRouter.post('/api-key/rotate', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const keyName = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim().slice(0, 50) : 'Primary API Key';
    const rawKey = generateOpaqueToken('vsmm_');
    const keyHash = hashToken(rawKey);
    const keyPrefix = `${rawKey.slice(0, 11)}••••${rawKey.slice(-4)}`;

    await db.update(apiKeys).set({ isActive: false }).where(eq(apiKeys.userId, user.id));
    await db.insert(apiKeys).values({
      userId: user.id,
      name: keyName,
      keyPrefix,
      keyHash,
      isActive: true,
    });
    await db.update(users).set({ apiKeyPreview: keyPrefix, updatedAt: new Date() }).where(eq(users.id, user.id));

    res.json({ apiKey: rawKey, preview: keyPrefix });
  } catch {
    res.status(500).json({ error: 'Failed to generate API key.' });
  }
});

// Client-aware services endpoint (STRICT PRIVACY: omits providerName & provider details)
userRouter.get('/services', async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const [svcRows, overrides, recentRows] = await Promise.all([
    db
      .select({
        id: services.id,
        categoryId: services.categoryId,
        name: services.name,
        description: services.description,
        instructions: services.instructions,
        serviceType: services.serviceType,
        ratePer1000: services.ratePer1000,
        minQuantity: services.minQuantity,
        maxQuantity: services.maxQuantity,
        avgTime: services.avgTime,
        refillEnabled: services.refillEnabled,
        refillDays: services.refillDays,
        cancelEnabled: services.cancelEnabled,
        dripfeedEnabled: services.dripfeedEnabled,
        sortOrder: services.sortOrder,
      })
      .from(services)
      .where(eq(services.isActive, true))
      .orderBy(asc(services.sortOrder), asc(services.id)),
    db.select().from(clientServiceOverrides).where(eq(clientServiceOverrides.userId, user.id)),
    db
      .select({ serviceId: orders.serviceId })
      .from(orders)
      .where(eq(orders.userId, user.id))
      .orderBy(desc(orders.createdAt))
      .limit(20),
  ]);

  const overrideMap = new Map(overrides.map((o) => [o.serviceId, o]));
  const tailored = svcRows
    .filter((s) => !overrideMap.get(s.id)?.isHidden)
    .map((s) => {
      const ov = overrideMap.get(s.id);
      return {
        ...s,
        ratePer1000: ov?.customRatePer1000 ?? s.ratePer1000,
        hasCustomRate: Boolean(ov?.customRatePer1000),
      };
    });

  const recentServiceIds = Array.from(new Set(recentRows.map((r) => r.serviceId))).slice(0, 8);
  res.json({ services: tailored, recentServiceIds });
});

userRouter.post('/favorites/:serviceId', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const serviceId = parsePositiveInt(req.params.serviceId);
    if (!serviceId) {
      res.status(400).json({ error: 'Invalid service ID.' });
      return;
    }
    const existing = await db
      .select()
      .from(favoriteServices)
      .where(and(eq(favoriteServices.userId, user.id), eq(favoriteServices.serviceId, serviceId)))
      .limit(1);

    if (existing[0]) {
      await db.delete(favoriteServices).where(eq(favoriteServices.id, existing[0].id));
      res.json({ favorited: false });
      return;
    }

    await db.insert(favoriteServices).values({ userId: user.id, serviceId });
    res.json({ favorited: true });
  } catch {
    res.status(500).json({ error: 'Failed to update favorites.' });
  }
});

// Order Templates
userRouter.get('/order-templates', async (req: AuthRequest, res) => {
  const rows = await db
    .select({
      id: orderTemplates.id,
      name: orderTemplates.name,
      serviceId: orderTemplates.serviceId,
      serviceName: services.name,
      link: orderTemplates.link,
      quantity: orderTemplates.quantity,
      createdAt: orderTemplates.createdAt,
    })
    .from(orderTemplates)
    .innerJoin(services, eq(orderTemplates.serviceId, services.id))
    .where(eq(orderTemplates.userId, req.authUser!.id))
    .orderBy(desc(orderTemplates.createdAt));
  res.json({ templates: rows });
});

userRouter.post('/order-templates', async (req: AuthRequest, res) => {
  try {
    const { name, serviceId, link, quantity } = req.body as Record<string, unknown>;
    const cleanName = String(name ?? '').trim();
    const sId = parsePositiveInt(serviceId);
    const qty = parsePositiveInt(quantity);
    if (!cleanName || !sId || !String(link ?? '').trim() || !qty) {
      res.status(400).json({ error: 'Template name, service, link, and quantity are required.' });
      return;
    }
    const [created] = await db
      .insert(orderTemplates)
      .values({
        userId: req.authUser!.id,
        name: cleanName.slice(0, 80),
        serviceId: sId,
        link: String(link).trim(),
        quantity: qty,
      })
      .returning();
    res.status(201).json({ template: created });
  } catch {
    res.status(400).json({ error: 'Failed to save order template.' });
  }
});

userRouter.delete('/order-templates/:id', async (req: AuthRequest, res) => {
  const id = parsePositiveInt(req.params.id);
  await db.delete(orderTemplates).where(and(eq(orderTemplates.id, id), eq(orderTemplates.userId, req.authUser!.id)));
  res.json({ ok: true });
});

userRouter.post('/orders', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    if (!checkRateLimit(`order:${user.id}`, 30, 60000)) {
      res.status(429).json({ error: 'Order rate limit reached. Please wait a few seconds.' });
      return;
    }

    const {
      serviceId,
      link,
      quantity,
      orderMode,
      dripfeedRuns,
      dripfeedInterval,
      subscriptionPosts,
      subscriptionMin,
      subscriptionMax,
      subscriptionExpiry,
      customComments,
      idempotencyKey,
    } = req.body as Record<string, unknown>;

    const order = await placeOrderTransactional({
      userId: user.id,
      serviceId: parsePositiveInt(serviceId),
      link: String(link ?? ''),
      quantity: parsePositiveInt(quantity),
      orderMode: (orderMode as 'single' | 'dripfeed' | 'subscription') || 'single',
      dripfeedRuns: dripfeedRuns ? parsePositiveInt(dripfeedRuns) : undefined,
      dripfeedInterval: dripfeedInterval ? parsePositiveInt(dripfeedInterval) : undefined,
      subscriptionPosts: subscriptionPosts ? parsePositiveInt(subscriptionPosts) : undefined,
      subscriptionMin: subscriptionMin ? parsePositiveInt(subscriptionMin) : undefined,
      subscriptionMax: subscriptionMax ? parsePositiveInt(subscriptionMax) : undefined,
      subscriptionExpiry: typeof subscriptionExpiry === 'string' ? subscriptionExpiry : undefined,
      customComments: typeof customComments === 'string' ? customComments : undefined,
      idempotencyKey: typeof idempotencyKey === 'string' ? idempotencyKey : undefined,
    });

    res.status(201).json({ order });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Order failed.' });
  }
});

userRouter.post('/orders/mass', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rawLines = String(req.body?.lines ?? '').trim();
    if (!rawLines) {
      res.status(400).json({ error: 'Please provide at least one order line.' });
      return;
    }

    const lines = rawLines
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 50);

    const results: Array<{ line: string; ok: boolean; orderNumber?: number; charge?: string; error?: string }> = [];

    for (const line of lines) {
      const parts = line.split('|').map((p) => p.trim());
      if (parts.length < 3) {
        results.push({ line, ok: false, error: 'Invalid format. Expected: service_id | link | quantity' });
        continue;
      }
      const serviceId = parsePositiveInt(parts[0]);
      const link = parts[1];
      const quantity = parsePositiveInt(parts[2]);

      try {
        const order = await placeOrderTransactional({
          userId: user.id,
          serviceId,
          link,
          quantity,
          orderMode: 'mass',
        });
        results.push({ line, ok: true, orderNumber: order.orderNumber, charge: order.charge });
      } catch (err: unknown) {
        results.push({ line, ok: false, error: err instanceof Error ? err.message : 'Failed' });
      }
    }

    res.json({
      total: lines.length,
      succeeded: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    });
  } catch {
    res.status(500).json({ error: 'Mass order processing failed.' });
  }
});

userRouter.get('/orders', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const rows = await db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        serviceId: orders.serviceId,
        serviceName: services.name,
        platform: categories.platform,
        refillEnabled: services.refillEnabled,
        cancelEnabled: services.cancelEnabled,
        link: orders.link,
        quantity: orders.quantity,
        charge: orders.charge,
        startCount: orders.startCount,
        remains: orders.remains,
        status: orders.status,
        orderMode: orders.orderMode,
        dripfeedRuns: orders.dripfeedRuns,
        dripfeedInterval: orders.dripfeedInterval,
        subscriptionPosts: orders.subscriptionPosts,
        subscriptionMin: orders.subscriptionMin,
        subscriptionMax: orders.subscriptionMax,
        subscriptionExpiry: orders.subscriptionExpiry,
        subscriptionStatus: orders.subscriptionStatus,
        refillStatus: orders.refillStatus,
        cancelRequested: orders.cancelRequested,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
      })
      .from(orders)
      .innerJoin(services, eq(orders.serviceId, services.id))
      .innerJoin(categories, eq(services.categoryId, categories.id))
      .where(eq(orders.userId, user.id))
      .orderBy(desc(orders.createdAt))
      .limit(300);

    res.json({ orders: rows });
  } catch {
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

userRouter.get('/orders/export', async (req: AuthRequest, res) => {
  const rows = await db
    .select({
      orderNumber: orders.orderNumber,
      serviceName: services.name,
      link: orders.link,
      quantity: orders.quantity,
      charge: orders.charge,
      startCount: orders.startCount,
      remains: orders.remains,
      status: orders.status,
      orderMode: orders.orderMode,
      createdAt: orders.createdAt,
    })
    .from(orders)
    .innerJoin(services, eq(orders.serviceId, services.id))
    .where(eq(orders.userId, req.authUser!.id))
    .orderBy(desc(orders.createdAt))
    .limit(1000);

  const header = ['Order #', 'Service', 'Link', 'Quantity', 'Charge (USD)', 'Start Count', 'Remains', 'Status', 'Mode', 'Created At']
    .map(escapeCsvCell)
    .join(',');
  const body = rows.map((r) =>
    [r.orderNumber, r.serviceName, r.link, r.quantity, r.charge, r.startCount, r.remains, r.status, r.orderMode, r.createdAt.toISOString()]
      .map(escapeCsvCell)
      .join(','),
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="orders-${Date.now()}.csv"`);
  res.send([header, ...body].join('\n'));
});

userRouter.post('/orders/bulk', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const { orderIds, action } = req.body as { orderIds?: number[]; action?: 'refill' | 'cancel' };
    if (!Array.isArray(orderIds) || orderIds.length === 0 || (action !== 'refill' && action !== 'cancel')) {
      res.status(400).json({ error: 'Order IDs and valid action (refill or cancel) are required.' });
      return;
    }

    let processed = 0;
    const errors: string[] = [];
    for (const rawId of orderIds.slice(0, 30)) {
      const id = parsePositiveInt(rawId);
      if (!id) continue;
      try {
        if (action === 'refill') {
          await requestOrderRefill(id, user.id);
          processed++;
        } else {
          const rows = await db
            .select({ order: orders, cancelEnabled: services.cancelEnabled })
            .from(orders)
            .innerJoin(services, eq(orders.serviceId, services.id))
            .where(and(eq(orders.id, id), eq(orders.userId, user.id)))
            .limit(1);
          if (!rows[0] || !rows[0].cancelEnabled) {
            errors.push(`Order #${id}: cancellation unsupported`);
            continue;
          }
          if (rows[0].order.status === 'pending' || rows[0].order.status === 'processing') {
            await refundOrderTransactional(id, user.id, 'full', undefined, 'Bulk canceled by user');
            processed++;
          }
        }
      } catch (err: unknown) {
        errors.push(`#${id}: ${err instanceof Error ? err.message : 'Failed'}`);
      }
    }
    res.json({ processed, errors });
  } catch {
    res.status(500).json({ error: 'Bulk order action failed.' });
  }
});

userRouter.post('/orders/:id/subscription', async (req: AuthRequest, res) => {
  try {
    const id = parsePositiveInt(req.params.id);
    const action = req.body?.action;
    if (action !== 'pause' && action !== 'resume' && action !== 'cancel') {
      res.status(400).json({ error: 'Invalid subscription action.' });
      return;
    }
    const updated = await updateSubscriptionState(id, req.authUser!.id, action, false);
    res.json({ order: updated });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Subscription update failed.' });
  }
});

userRouter.get('/orders/:id', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const id = parsePositiveInt(req.params.id);
    const rows = await db
      .select({
        order: orders,
        serviceName: services.name,
        refillEnabled: services.refillEnabled,
        cancelEnabled: services.cancelEnabled,
      })
      .from(orders)
      .innerJoin(services, eq(orders.serviceId, services.id))
      .where(and(eq(orders.id, id), eq(orders.userId, user.id)))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const [logs, refills] = await Promise.all([
      db.select().from(orderLogs).where(eq(orderLogs.orderId, id)).orderBy(desc(orderLogs.createdAt)),
      db.select().from(refillRequests).where(eq(refillRequests.orderId, id)).orderBy(desc(refillRequests.createdAt)),
    ]);

    res.json({ ...rows[0].order, serviceName: rows[0].serviceName, refillEnabled: rows[0].refillEnabled, cancelEnabled: rows[0].cancelEnabled, logs, refills });
  } catch {
    res.status(500).json({ error: 'Failed to load order details.' });
  }
});

userRouter.post('/orders/:id/refill', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const id = parsePositiveInt(req.params.id);
    const refill = await requestOrderRefill(id, user.id);
    res.json({ refill });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Refill request failed.' });
  }
});

userRouter.post('/orders/:id/cancel', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const id = parsePositiveInt(req.params.id);
    const rows = await db
      .select({ order: orders, cancelEnabled: services.cancelEnabled })
      .from(orders)
      .innerJoin(services, eq(orders.serviceId, services.id))
      .where(and(eq(orders.id, id), eq(orders.userId, user.id)))
      .limit(1);

    if (!rows[0]) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!rows[0].cancelEnabled) {
      res.status(400).json({ error: 'Cancellation is not supported for this service.' });
      return;
    }

    const order = rows[0].order;
    if (order.status === 'pending' || order.status === 'processing') {
      const updated = await refundOrderTransactional(order.id, user.id, 'full', undefined, 'Canceled by user');
      res.json({ order: updated, refunded: true });
      return;
    }

    if (order.status === 'in_progress') {
      await db.update(orders).set({ cancelRequested: true, updatedAt: new Date() }).where(eq(orders.id, order.id));
      await db.insert(orderLogs).values({
        orderId: order.id,
        actorId: user.id,
        action: 'cancel_requested',
        previousStatus: order.status,
        newStatus: order.status,
        details: 'User requested cancellation while in progress',
      });
      res.json({ message: 'Cancellation request submitted for review.', refunded: false });
      return;
    }

    res.status(400).json({ error: 'Order cannot be canceled in its current state.' });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Cancellation failed.' });
  }
});

userRouter.get('/gateways', async (_req, res) => {
  const rows = await db
    .select({
      id: paymentGateways.id,
      code: paymentGateways.code,
      name: paymentGateways.name,
      displayName: paymentGateways.displayName,
      logoUrl: paymentGateways.logoUrl,
      currency: paymentGateways.currency,
      type: paymentGateways.type,
      minAmount: paymentGateways.minAmount,
      maxAmount: paymentGateways.maxAmount,
      feePercent: paymentGateways.feePercent,
      bonusPercent: paymentGateways.bonusPercent,
      instructions: paymentGateways.instructions,
      isActive: paymentGateways.isActive,
    })
    .from(paymentGateways)
    .where(eq(paymentGateways.isActive, true))
    .orderBy(paymentGateways.sortOrder);
  res.json({ gateways: rows });
});

userRouter.get('/bank-accounts', async (_req, res) => {
  const rows = await db.select().from(bankAccounts).where(eq(bankAccounts.isActive, true));
  res.json({ bankAccounts: rows });
});

userRouter.get('/deposits', async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const rows = await db
    .select({
      id: deposits.id,
      amount: deposits.amount,
      fee: deposits.fee,
      bonus: deposits.bonus,
      netCredited: deposits.netCredited,
      currency: deposits.currency,
      referenceCode: deposits.referenceCode,
      senderNumber: deposits.senderNumber,
      proofNote: deposits.proofNote,
      receiptImageUrl: deposits.receiptImageUrl,
      rejectionReason: deposits.rejectionReason,
      status: deposits.status,
      gatewayName: paymentGateways.name,
      gatewayCode: paymentGateways.code,
      gatewayType: paymentGateways.type,
      createdAt: deposits.createdAt,
      reviewedAt: deposits.reviewedAt,
    })
    .from(deposits)
    .innerJoin(paymentGateways, eq(deposits.gatewayId, paymentGateways.id))
    .where(eq(deposits.userId, user.id))
    .orderBy(desc(deposits.createdAt))
    .limit(100);
  res.json({ deposits: rows });
});

// ALL deposits start strictly in 'pending' — automatic gateways redirect to real invoice checkout & settle via signed webhook/server verify
userRouter.post('/deposits', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const gatewayId = parsePositiveInt(req.body?.gatewayId);
    const amount = parseMoney(req.body?.amount);
    const senderNumber = typeof req.body?.senderNumber === 'string' ? req.body.senderNumber : '';
    const proofNote = typeof req.body?.proofNote === 'string' ? req.body.proofNote : '';
    const receiptImageUrl = typeof req.body?.receiptImageUrl === 'string' ? req.body.receiptImageUrl : undefined;

    const { deposit, gateway } = await createDepositRequest({
      userId: user.id,
      gatewayId,
      amount,
      senderNumber,
      proofNote,
      receiptImageUrl,
    });

    let paymentUrl: string | undefined;
    let invoiceId: string | undefined;
    let gatewayMessage: string | undefined;

    if (gateway.type === 'automatic') {
      const originUrl = process.env['APP_URL'] || `${req.protocol}://${req.get('host')}`;
      try {
        const invoice = await createGatewayInvoice({
          gateway,
          depositId: deposit.id,
          userId: user.id,
          username: user.username,
          email: user.email,
          amount,
          referenceCode: deposit.referenceCode,
          originUrl,
        });
        paymentUrl = invoice.paymentUrl;
        invoiceId = invoice.invoiceId;
        gatewayMessage = invoice.message;
      } catch (gwErr: unknown) {
        gatewayMessage = gwErr instanceof Error ? gwErr.message : 'Automatic invoice creation unavailable.';
      }
    }

    res.status(201).json({
      deposit,
      paymentUrl,
      invoiceId,
      gatewayMessage,
      gateway: {
        id: gateway.id,
        code: gateway.code,
        name: gateway.name,
        displayName: gateway.displayName,
        logoUrl: gateway.logoUrl,
        currency: gateway.currency,
        type: gateway.type,
        minAmount: gateway.minAmount,
        maxAmount: gateway.maxAmount,
        feePercent: gateway.feePercent,
        bonusPercent: gateway.bonusPercent,
        instructions: gateway.instructions,
      },
    });
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Deposit creation failed.' });
  }
});

userRouter.post('/coupons/redeem', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const result = await redeemCouponTransactional(user.id, String(req.body?.code ?? ''));
    res.json(result);
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Coupon redemption failed.' });
  }
});

userRouter.get('/transactions', async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const rows = await db
    .select()
    .from(transactions)
    .where(eq(transactions.userId, user.id))
    .orderBy(desc(transactions.createdAt))
    .limit(200);
  res.json({ transactions: rows });
});

userRouter.get('/transactions/export', async (req: AuthRequest, res) => {
  const rows = await db
    .select()
    .from(transactions)
    .where(eq(transactions.userId, req.authUser!.id))
    .orderBy(desc(transactions.createdAt))
    .limit(1000);
  const header = ['ID', 'Type', 'Amount', 'Balance Before', 'Balance After', 'Reference', 'Description', 'Date']
    .map(escapeCsvCell)
    .join(',');
  const body = rows.map((r) =>
    [r.id, r.type, r.amount, r.balanceBefore, r.balanceAfter, r.referenceId || '', r.description, r.createdAt.toISOString()]
      .map(escapeCsvCell)
      .join(','),
  );
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="transactions-${Date.now()}.csv"`);
  res.send([header, ...body].join('\n'));
});

userRouter.get('/referrals', async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const rows = await db
    .select({
      id: referrals.id,
      referredUsername: users.username,
      commissionRate: referrals.commissionRate,
      totalEarned: referrals.totalEarned,
      status: referrals.status,
      createdAt: referrals.createdAt,
    })
    .from(referrals)
    .innerJoin(users, eq(referrals.referredUserId, users.id))
    .where(eq(referrals.referrerId, user.id))
    .orderBy(desc(referrals.createdAt));

  res.json({
    referralCode: user.referralCode,
    totalEarnings: user.referralEarnings,
    referrals: rows,
  });
});

// Child Panels
userRouter.get('/child-panels', async (req: AuthRequest, res) => {
  const [panels, priceSetting] = await Promise.all([
    db.select().from(childPanels).where(eq(childPanels.userId, req.authUser!.id)).orderBy(desc(childPanels.createdAt)),
    db.select().from(settings).where(eq(settings.key, 'child_panel_monthly_price')).limit(1),
  ]);
  res.json({
    childPanels: panels,
    monthlyPrice: Number(priceSetting[0]?.value ?? 25),
  });
});

userRouter.post('/child-panels', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const domain = String(req.body?.domain ?? '')
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '');
    const currencyCode = String(req.body?.currencyCode ?? 'USD').trim().toUpperCase().slice(0, 6);
    const adminUsername = String(req.body?.adminUsername ?? user.username).trim().slice(0, 40);

    if (!domain || !domain.includes('.') || domain.length < 4) {
      res.status(400).json({ error: 'Please enter a valid domain name (e.g. panel.yourdomain.com).' });
      return;
    }

    const priceSetting = await db.select().from(settings).where(eq(settings.key, 'child_panel_monthly_price')).limit(1);
    const monthlyPrice = Number(priceSetting[0]?.value ?? 25);

    const created = await db.transaction(async (tx) => {
      const existingDomain = await tx.select({ id: childPanels.id }).from(childPanels).where(eq(childPanels.domain, domain)).limit(1);
      if (existingDomain[0]) {
        throw new Error('This domain is already registered.');
      }

      const userRes = await tx.execute(sql`SELECT * FROM users WHERE id = ${user.id} FOR UPDATE`);
      const uRow = userRes.rows[0] as Record<string, unknown> | undefined;
      if (!uRow) throw new Error('User not found.');
      const balBefore = Number(uRow['balance']);
      if (balBefore < monthlyPrice) {
        throw new Error(`Insufficient balance. Child panel setup requires $${monthlyPrice.toFixed(2)}/month.`);
      }

      const balAfter = Math.round((balBefore - monthlyPrice) * 10000) / 10000;
      const spentAfter = Math.round((Number(uRow['spent']) + monthlyPrice) * 10000) / 10000;

      await tx
        .update(users)
        .set({ balance: balAfter.toFixed(4), spent: spentAfter.toFixed(4), updatedAt: new Date() })
        .where(eq(users.id, user.id));

      const [panel] = await tx
        .insert(childPanels)
        .values({
          userId: user.id,
          domain,
          currencyCode,
          adminUsername,
          pricePerMonth: monthlyPrice.toFixed(2),
          status: 'pending',
          apiKeyPrefix: user.apiKeyPreview || '',
          notes: 'Awaiting DNS verification & provisioning by administrator.',
        })
        .returning();

      await tx.insert(transactions).values({
        userId: user.id,
        type: 'child_panel_fee',
        amount: (-monthlyPrice).toFixed(4),
        balanceBefore: balBefore.toFixed(4),
        balanceAfter: balAfter.toFixed(4),
        referenceType: 'child_panel',
        referenceId: String(panel.id),
        description: `Child Panel order (${domain}) — 1st month`,
      });

      return panel;
    });

    res.status(201).json({ childPanel: created });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Child panel request failed.' });
  }
});

userRouter.get('/tickets', async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const rows = await db.select().from(tickets).where(eq(tickets.userId, user.id)).orderBy(desc(tickets.updatedAt));
  res.json({ tickets: rows });
});

userRouter.post('/tickets', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const { subject, category, relatedOrderId, priority, message, attachmentName, attachmentDataUrl } = req.body as Record<
      string,
      string | undefined
    >;
    if (!subject?.trim() || !message?.trim()) {
      res.status(400).json({ error: 'Subject and message are required.' });
      return;
    }

    if (attachmentDataUrl && attachmentDataUrl.length > 1_500_000) {
      res.status(400).json({ error: 'Attachment exceeds 1MB limit.' });
      return;
    }

    const ticketNumber = `TKT-${Math.floor(100000 + Math.random() * 900000)}`;
    const [created] = await db
      .insert(tickets)
      .values({
        ticketNumber,
        userId: user.id,
        subject: subject.trim().slice(0, 140),
        category: category || 'order',
        relatedOrderId: relatedOrderId?.trim() || null,
        priority: priority || 'medium',
        status: 'open',
      })
      .returning();

    await db.insert(ticketMessages).values({
      ticketId: created.id,
      senderId: user.id,
      senderRole: 'user',
      message: message.trim(),
      attachmentName: attachmentName || null,
      attachmentDataUrl: sanitizeImageDataUrl(attachmentDataUrl, 1_500_000),
    });

    res.status(201).json({ ticket: created });
  } catch {
    res.status(500).json({ error: 'Failed to create support ticket.' });
  }
});

userRouter.get('/tickets/:id', async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const id = parsePositiveInt(req.params.id);
  const rows = await db
    .select()
    .from(tickets)
    .where(and(eq(tickets.id, id), eq(tickets.userId, user.id)))
    .limit(1);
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

userRouter.post('/tickets/:id/reply', async (req: AuthRequest, res) => {
  try {
    const user = req.authUser!;
    const id = parsePositiveInt(req.params.id);
    const rows = await db
      .select()
      .from(tickets)
      .where(and(eq(tickets.id, id), eq(tickets.userId, user.id)))
      .limit(1);
    if (!rows[0]) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }

    const { message, attachmentName, attachmentDataUrl } = req.body as Record<string, string | undefined>;
    if (!message?.trim()) {
      res.status(400).json({ error: 'Reply message is required.' });
      return;
    }
    if (attachmentDataUrl && attachmentDataUrl.length > 1_500_000) {
      res.status(400).json({ error: 'Attachment exceeds 1MB limit.' });
      return;
    }

    const [msg] = await db
      .insert(ticketMessages)
      .values({
        ticketId: id,
        senderId: user.id,
        senderRole: 'user',
        message: message.trim(),
        attachmentName: attachmentName || null,
        attachmentDataUrl: sanitizeImageDataUrl(attachmentDataUrl, 1_500_000),
      })
      .returning();

    await db.update(tickets).set({ status: 'open', updatedAt: new Date() }).where(eq(tickets.id, id));
    res.status(201).json({ message: msg });
  } catch {
    res.status(500).json({ error: 'Failed to send reply.' });
  }
});

userRouter.get('/notifications', async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const rows = await db
    .select()
    .from(notifications)
    .where(or(eq(notifications.userId, user.id), isNull(notifications.userId)))
    .orderBy(desc(notifications.createdAt))
    .limit(50);
  res.json({ notifications: rows });
});

userRouter.post('/notifications/read-all', async (req: AuthRequest, res) => {
  const user = req.authUser!;
  await db.update(notifications).set({ isRead: true }).where(eq(notifications.userId, user.id));
  res.json({ ok: true });
});

userRouter.get('/dashboard-summary', async (req: AuthRequest, res) => {
  const user = req.authUser!;
  const [orderStats, ticketStats, recentOrders, recentTransactions, recentNotifications, dailySeriesRes] = await Promise.all([
    db
      .select({
        status: orders.status,
        count: sql<number>`count(*)::int`,
      })
      .from(orders)
      .where(eq(orders.userId, user.id))
      .groupBy(orders.status),
    db
      .select({
        status: tickets.status,
        count: sql<number>`count(*)::int`,
      })
      .from(tickets)
      .where(eq(tickets.userId, user.id))
      .groupBy(tickets.status),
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
      .where(eq(orders.userId, user.id))
      .orderBy(desc(orders.createdAt))
      .limit(8),
    db.select().from(transactions).where(eq(transactions.userId, user.id)).orderBy(desc(transactions.createdAt)).limit(6),
    db
      .select()
      .from(notifications)
      .where(or(eq(notifications.userId, user.id), isNull(notifications.userId)))
      .orderBy(desc(notifications.createdAt))
      .limit(6),
    db.execute(sql`
      SELECT
        TO_CHAR(DATE_TRUNC('day', created_at), 'YYYY-MM-DD') AS day,
        COUNT(*)::int AS count,
        COALESCE(SUM(charge), 0)::numeric(14,2) AS spent
      FROM orders
      WHERE user_id = ${user.id} AND created_at >= NOW() - INTERVAL '30 days'
      GROUP BY DATE_TRUNC('day', created_at)
      ORDER BY day ASC
    `),
  ]);

  res.json({
    balance: user.balance,
    spent: user.spent,
    referralEarnings: user.referralEarnings,
    orderStats,
    ticketStats,
    recentOrders,
    recentTransactions,
    recentNotifications,
    dailyOrderSeries: dailySeriesRes.rows,
  });
});
