import { Router } from 'express';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { apiKeys, categories, orders, refillRequests, services, users } from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import { checkRateLimit, hashToken, parsePositiveInt } from '../lib/security.ts';
import { placeOrderTransactional, refundOrderTransactional, requestOrderRefill } from '../services/orderService.ts';

export const smmApiV2Router = Router();

async function handleApiV2(req: import('express').Request, res: import('express').Response) {
  try {
    await ensureDatabaseSeeded();
    const payload = { ...req.query, ...(req.body ?? {}) } as Record<string, unknown>;
    const rawKey = String(payload['key'] ?? '').trim();
    const action = String(payload['action'] ?? '').trim().toLowerCase();

    if (!rawKey) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }

    if (!checkRateLimit(`apiv2:${hashToken(rawKey).slice(0, 16)}`, 120, 60000)) {
      res.status(429).json({ error: 'API rate limit exceeded' });
      return;
    }

    const keyHash = hashToken(rawKey);
    const keyRows = await db
      .select({ apiKey: apiKeys, user: users })
      .from(apiKeys)
      .innerJoin(users, eq(apiKeys.userId, users.id))
      .where(and(eq(apiKeys.keyHash, keyHash), eq(apiKeys.isActive, true)))
      .limit(1);

    const record = keyRows[0];
    if (!record || record.user.status === 'banned') {
      res.status(401).json({ error: 'Invalid or disabled API key' });
      return;
    }

    await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, record.apiKey.id));
    const user = record.user;

    switch (action) {
      case 'balance': {
        res.json({
          balance: Number(user.balance).toFixed(4),
          currency: user.currencyCode || 'USD',
        });
        return;
      }

      case 'services': {
        const rows = await db
          .select({
            service: services.id,
            name: services.name,
            type: services.serviceType,
            category: categories.name,
            rate: services.ratePer1000,
            min: services.minQuantity,
            max: services.maxQuantity,
            refill: services.refillEnabled,
            cancel: services.cancelEnabled,
            dripfeed: services.dripfeedEnabled,
          })
          .from(services)
          .innerJoin(categories, eq(services.categoryId, categories.id))
          .where(eq(services.isActive, true))
          .orderBy(asc(services.sortOrder), asc(services.id));

        res.json(
          rows.map((r) => ({
            service: r.service,
            name: r.name,
            type: r.type === 'default' ? 'Default' : r.type,
            category: r.category,
            rate: Number(r.rate).toFixed(2),
            min: String(r.min),
            max: String(r.max),
            refill: r.refill,
            cancel: r.cancel,
            dripfeed: r.dripfeed,
          })),
        );
        return;
      }

      case 'add': {
        const serviceId = parsePositiveInt(payload['service']);
        const quantity = parsePositiveInt(payload['quantity']);
        const link = String(payload['link'] ?? '');
        const runs = payload['runs'] ? parsePositiveInt(payload['runs']) : undefined;
        const interval = payload['interval'] ? parsePositiveInt(payload['interval']) : undefined;
        const comments = payload['comments'] ? String(payload['comments']) : undefined;
        const idempotencyKey = payload['idempotency_key'] ? String(payload['idempotency_key']) : undefined;

        const order = await placeOrderTransactional({
          userId: user.id,
          serviceId,
          link,
          quantity,
          orderMode: runs && runs > 1 ? 'dripfeed' : 'api',
          dripfeedRuns: runs,
          dripfeedInterval: interval,
          customComments: comments,
          idempotencyKey,
        });

        res.json({ order: order.orderNumber });
        return;
      }

      case 'status': {
        if (payload['orders']) {
          const orderNumbers = String(payload['orders'])
            .split(',')
            .map((s) => parsePositiveInt(s.trim()))
            .filter((n) => n > 0)
            .slice(0, 100);

          if (orderNumbers.length === 0) {
            res.status(400).json({ error: 'Invalid order IDs list' });
            return;
          }

          const rows = await db
            .select()
            .from(orders)
            .where(and(eq(orders.userId, user.id), inArray(orders.orderNumber, orderNumbers)));

          const out: Record<string, unknown> = {};
          for (const num of orderNumbers) {
            const found = rows.find((r) => r.orderNumber === num);
            out[String(num)] = found
              ? {
                  charge: found.charge,
                  start_count: String(found.startCount),
                  status: found.status,
                  remains: String(found.remains),
                  currency: 'USD',
                }
              : { error: 'Incorrect order ID' };
          }
          res.json(out);
          return;
        }

        const orderNum = parsePositiveInt(payload['order']);
        const rows = await db
          .select()
          .from(orders)
          .where(and(eq(orders.userId, user.id), eq(orders.orderNumber, orderNum)))
          .limit(1);
        if (!rows[0]) {
          res.status(404).json({ error: 'Incorrect order ID' });
          return;
        }
        res.json({
          charge: rows[0].charge,
          start_count: String(rows[0].startCount),
          status: rows[0].status,
          remains: String(rows[0].remains),
          currency: 'USD',
        });
        return;
      }

      case 'refill': {
        const orderNum = parsePositiveInt(payload['order']);
        const rows = await db
          .select()
          .from(orders)
          .where(and(eq(orders.userId, user.id), eq(orders.orderNumber, orderNum)))
          .limit(1);
        if (!rows[0]) {
          res.status(404).json({ error: 'Incorrect order ID' });
          return;
        }
        const refill = await requestOrderRefill(rows[0].id, user.id);
        res.json({ refill: refill.id });
        return;
      }

      case 'refill_status': {
        const refillId = parsePositiveInt(payload['refill']);
        const rows = await db
          .select()
          .from(refillRequests)
          .where(and(eq(refillRequests.id, refillId), eq(refillRequests.userId, user.id)))
          .limit(1);
        if (!rows[0]) {
          res.status(404).json({ error: 'Incorrect refill ID' });
          return;
        }
        res.json({ status: rows[0].status });
        return;
      }

      case 'cancel': {
        const orderIdsRaw = String(payload['orders'] ?? payload['order'] ?? '');
        const orderNums = orderIdsRaw
          .split(',')
          .map((s) => parsePositiveInt(s.trim()))
          .filter((n) => n > 0)
          .slice(0, 100);

        const results = [];
        for (const num of orderNums) {
          const rows = await db
            .select()
            .from(orders)
            .where(and(eq(orders.userId, user.id), eq(orders.orderNumber, num)))
            .limit(1);
          if (!rows[0]) {
            results.push({ order: num, cancel: { error: 'Incorrect order ID' } });
            continue;
          }
          try {
            if (rows[0].status === 'pending' || rows[0].status === 'processing') {
              await refundOrderTransactional(rows[0].id, user.id, 'full', undefined, 'Canceled via API v2');
              results.push({ order: num, cancel: 1 });
            } else {
              results.push({ order: num, cancel: { error: 'Order cannot be canceled in current status' } });
            }
          } catch (err: unknown) {
            results.push({ order: num, cancel: { error: err instanceof Error ? err.message : 'Cancel failed' } });
          }
        }
        res.json(orderNums.length === 1 && !payload['orders'] ? results[0] : results);
        return;
      }

      default: {
        res.status(400).json({ error: 'Incorrect request action' });
      }
    }
  } catch (error: unknown) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'API error' });
  }
}

smmApiV2Router.post('/', handleApiV2);
smmApiV2Router.get('/', handleApiV2);
