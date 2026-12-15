import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  clientServiceOverrides,
  notifications,
  orderLogs,
  orders,
  providers,
  refillRequests,
  services,
  transactions,
  users,
} from '../db/schema.ts';
import { callExternalProviderApi } from './providerClient.ts';
import { isValidHttpUrl } from '../lib/security.ts';

export interface PlaceOrderInput {
  userId: number;
  serviceId: number;
  link: string;
  quantity: number;
  orderMode?: 'single' | 'mass' | 'dripfeed' | 'subscription' | 'api';
  dripfeedRuns?: number;
  dripfeedInterval?: number;
  subscriptionPosts?: number;
  subscriptionMin?: number;
  subscriptionMax?: number;
  subscriptionExpiry?: string;
  customComments?: string;
  idempotencyKey?: string;
}

export async function placeOrderTransactional(input: PlaceOrderInput) {
  const cleanLink = input.link.trim();
  if (!cleanLink) {
    throw new Error('Target link or username is required.');
  }
  if (input.orderMode !== 'subscription' && !isValidHttpUrl(cleanLink) && !cleanLink.startsWith('@')) {
    throw new Error('Please enter a valid http/https link.');
  }

  // 1. Check idempotency key first
  if (input.idempotencyKey) {
    const existing = await db
      .select()
      .from(orders)
      .where(and(eq(orders.userId, input.userId), eq(orders.idempotencyKey, input.idempotencyKey)))
      .limit(1);
    if (existing[0]) {
      return existing[0];
    }
  }

  // 2. Atomic financial & order transaction
  const createdOrder = await db.transaction(async (tx) => {
    const svcRows = await tx.select().from(services).where(eq(services.id, input.serviceId)).limit(1);
    const service = svcRows[0];
    if (!service || !service.isActive) {
      throw new Error('Selected service is unavailable or disabled.');
    }

    // Check client-specific override
    const overrideRows = await tx
      .select()
      .from(clientServiceOverrides)
      .where(and(eq(clientServiceOverrides.userId, input.userId), eq(clientServiceOverrides.serviceId, service.id)))
      .limit(1);
    const override = overrideRows[0];
    if (override?.isHidden) {
      throw new Error('Selected service is currently unavailable for your account.');
    }

    const runs = input.orderMode === 'dripfeed' ? Math.max(1, input.dripfeedRuns ?? 1) : 1;
    const baseQuantity = input.quantity;
    if (!Number.isInteger(baseQuantity) || baseQuantity < service.minQuantity || baseQuantity > service.maxQuantity) {
      throw new Error(`Quantity must be between ${service.minQuantity} and ${service.maxQuantity}.`);
    }
    if (input.orderMode === 'dripfeed' && !service.dripfeedEnabled) {
      throw new Error('Drip-feed is not enabled for this service.');
    }

    const totalQuantity = baseQuantity * runs;

    // Prevent accidental duplicate order on same user + service + link + quantity within 15 seconds
    const fifteenSecAgo = new Date(Date.now() - 15000);
    const recentDup = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(
        and(
          eq(orders.userId, input.userId),
          eq(orders.serviceId, input.serviceId),
          eq(orders.link, cleanLink),
          eq(orders.quantity, totalQuantity),
          gte(orders.createdAt, fifteenSecAgo),
        ),
      )
      .limit(1);

    if (recentDup[0]) {
      throw new Error('Duplicate order detected. Please wait 15 seconds before placing an identical order.');
    }

    // Lock user row FOR UPDATE to guarantee balance safety
    const lockedUserRes = await tx.execute(sql`SELECT * FROM users WHERE id = ${input.userId} FOR UPDATE`);
    const lockedUser = lockedUserRes.rows[0] as Record<string, unknown> | undefined;
    if (!lockedUser) {
      throw new Error('User account not found.');
    }

    const currentBalance = Number(lockedUser['balance']);
    const currentSpent = Number(lockedUser['spent']);
    const discountRate = Number(lockedUser['discount_rate'] ?? 0);

    const retailRate = override?.customRatePer1000 ? Number(override.customRatePer1000) : Number(service.ratePer1000);
    const providerRate = Number(service.providerRatePer1000);
    const discountedRate = override?.customRatePer1000
      ? retailRate
      : retailRate * (1 - Math.min(Math.max(discountRate, 0), 90) / 100);

    const charge = Math.round(((totalQuantity / 1000) * discountedRate) * 10000) / 10000;
    const providerCost = Math.round(((totalQuantity / 1000) * providerRate) * 10000) / 10000;
    const profit = Math.round((charge - providerCost) * 10000) / 10000;

    if (charge <= 0) {
      throw new Error('Calculated order charge must be greater than zero.');
    }
    if (currentBalance < charge) {
      throw new Error(`Insufficient wallet balance. Required $${charge.toFixed(4)}, available $${currentBalance.toFixed(4)}.`);
    }

    const nextBalance = Math.round((currentBalance - charge) * 10000) / 10000;
    const nextSpent = Math.round((currentSpent + charge) * 10000) / 10000;

    await tx
      .update(users)
      .set({
        balance: nextBalance.toFixed(4),
        spent: nextSpent.toFixed(4),
        updatedAt: new Date(),
      })
      .where(eq(users.id, input.userId));

    const lastOrderRows = await tx
      .select({ orderNumber: orders.orderNumber })
      .from(orders)
      .orderBy(desc(orders.orderNumber))
      .limit(1);
    const nextOrderNumber = (lastOrderRows[0]?.orderNumber ?? 100000) + 1;

    const [inserted] = await tx
      .insert(orders)
      .values({
        orderNumber: nextOrderNumber,
        userId: input.userId,
        serviceId: service.id,
        providerId: service.providerId,
        link: cleanLink,
        quantity: totalQuantity,
        charge: charge.toFixed(4),
        providerCost: providerCost.toFixed(4),
        profit: profit.toFixed(4),
        remains: totalQuantity,
        status: 'pending',
        orderMode: input.orderMode ?? 'single',
        dripfeedRuns: input.orderMode === 'dripfeed' ? runs : null,
        dripfeedInterval: input.orderMode === 'dripfeed' ? (input.dripfeedInterval ?? 60) : null,
        subscriptionPosts: input.orderMode === 'subscription' ? (input.subscriptionPosts ?? 10) : null,
        subscriptionMin: input.orderMode === 'subscription' ? (input.subscriptionMin ?? baseQuantity) : null,
        subscriptionMax: input.orderMode === 'subscription' ? (input.subscriptionMax ?? baseQuantity) : null,
        subscriptionExpiry: input.orderMode === 'subscription' ? (input.subscriptionExpiry ?? null) : null,
        subscriptionStatus: 'active',
        customComments: input.customComments ?? null,
        idempotencyKey: input.idempotencyKey ?? null,
      })
      .returning();

    await tx.insert(transactions).values({
      userId: input.userId,
      type: 'order_charge',
      amount: (-charge).toFixed(4),
      balanceBefore: currentBalance.toFixed(4),
      balanceAfter: nextBalance.toFixed(4),
      referenceType: 'order',
      referenceId: String(inserted.orderNumber),
      description: `Order #${inserted.orderNumber} — ${service.name} (Qty: ${totalQuantity})`,
    });

    await tx.insert(orderLogs).values({
      orderId: inserted.id,
      actorId: input.userId,
      action: 'order_created',
      previousStatus: null,
      newStatus: 'pending',
      details: `Placed via ${input.orderMode ?? 'single'} mode for $${charge.toFixed(4)}`,
    });

    await tx.insert(notifications).values({
      userId: input.userId,
      title: `Order #${inserted.orderNumber} Placed`,
      message: `${service.name} (${totalQuantity.toLocaleString()}) queued for delivery.`,
      type: 'order',
    });

    return { order: inserted, service };
  });

  // 3. Dispatch to primary provider with fallback provider support
  const candidateProviderIds = [createdOrder.service.providerId, createdOrder.service.fallbackProviderId].filter(
    (pid): pid is number => typeof pid === 'number' && pid > 0,
  );

  if (candidateProviderIds.length > 0 && createdOrder.service.externalServiceId) {
    for (let idx = 0; idx < candidateProviderIds.length; idx++) {
      const pid = candidateProviderIds[idx];
      const provRows = await db.select().from(providers).where(eq(providers.id, pid)).limit(1);
      const provider = provRows[0];
      if (!provider || provider.status !== 'active') continue;

      try {
        const res = await callExternalProviderApi<{ order?: string | number }>(provider, {
          action: 'add',
          service: createdOrder.service.externalServiceId,
          link: createdOrder.order.link,
          quantity: createdOrder.order.quantity,
          runs: createdOrder.order.dripfeedRuns ?? undefined,
          interval: createdOrder.order.dripfeedInterval ?? undefined,
          comments: createdOrder.order.customComments ?? undefined,
        });
        if (res && res.order) {
          const [updated] = await db
            .update(orders)
            .set({
              providerId: provider.id,
              externalOrderId: String(res.order),
              status: 'processing',
              updatedAt: new Date(),
            })
            .where(eq(orders.id, createdOrder.order.id))
            .returning();
          await db.insert(orderLogs).values({
            orderId: createdOrder.order.id,
            action: idx === 0 ? 'provider_dispatched' : 'fallback_provider_dispatched',
            previousStatus: 'pending',
            newStatus: 'processing',
            details: `Dispatched to ${provider.name} (External ID: ${res.order})`,
          });
          return updated;
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Provider submission failed';
        await db.insert(orderLogs).values({
          orderId: createdOrder.order.id,
          action: idx === 0 ? 'provider_dispatch_failed' : 'fallback_dispatch_failed',
          previousStatus: 'pending',
          newStatus: 'pending',
          details: `Provider ${provider.name} error: ${msg}`,
        });
      }
    }
  }

  return createdOrder.order;
}

export async function refundOrderTransactional(
  orderId: number,
  actorId: number | null,
  mode: 'full' | 'partial',
  remainsCount?: number,
  reason = 'Order refunded',
) {
  return db.transaction(async (tx) => {
    const orderRes = await tx.execute(sql`SELECT * FROM orders WHERE id = ${orderId} FOR UPDATE`);
    const order = orderRes.rows[0] as Record<string, unknown> | undefined;
    if (!order) {
      throw new Error('Order not found.');
    }

    const currentStatus = String(order['status']);
    if (currentStatus === 'refunded' || currentStatus === 'canceled') {
      throw new Error('Order has already been refunded or canceled.');
    }

    const userId = Number(order['user_id']);
    const quantity = Number(order['quantity']);
    const charge = Number(order['charge']);
    const remains = mode === 'full' ? quantity : Math.min(Math.max(remainsCount ?? Number(order['remains']), 0), quantity);

    if (mode === 'partial' && remains <= 0) {
      throw new Error('Remaining quantity must be positive for a partial refund.');
    }

    const refundAmount = mode === 'full' ? charge : Math.round(((remains / quantity) * charge) * 10000) / 10000;
    const newStatus = mode === 'full' ? 'canceled' : 'partial';

    const userRes = await tx.execute(sql`SELECT * FROM users WHERE id = ${userId} FOR UPDATE`);
    const userRow = userRes.rows[0] as Record<string, unknown> | undefined;
    if (!userRow) throw new Error('Order owner not found.');

    const balBefore = Number(userRow['balance']);
    const spentBefore = Number(userRow['spent']);
    const balAfter = Math.round((balBefore + refundAmount) * 10000) / 10000;
    const spentAfter = Math.max(0, Math.round((spentBefore - refundAmount) * 10000) / 10000);

    await tx
      .update(users)
      .set({
        balance: balAfter.toFixed(4),
        spent: spentAfter.toFixed(4),
        updatedAt: new Date(),
      })
      .where(eq(users.id, userId));

    const [updatedOrder] = await tx
      .update(orders)
      .set({
        status: newStatus,
        remains: mode === 'full' ? quantity : remains,
        profit: '0.0000',
        updatedAt: new Date(),
      })
      .where(eq(orders.id, orderId))
      .returning();

    await tx.insert(transactions).values({
      userId,
      type: mode === 'full' ? 'order_refund' : 'partial_refund',
      amount: refundAmount.toFixed(4),
      balanceBefore: balBefore.toFixed(4),
      balanceAfter: balAfter.toFixed(4),
      referenceType: 'order',
      referenceId: String(updatedOrder.orderNumber),
      description: `${reason} — Order #${updatedOrder.orderNumber}`,
    });

    await tx.insert(orderLogs).values({
      orderId,
      actorId,
      action: mode === 'full' ? 'order_canceled_refunded' : 'order_partial_refund',
      previousStatus: currentStatus,
      newStatus,
      details: `${reason}. Refunded $${refundAmount.toFixed(4)}.`,
    });

    await tx.insert(notifications).values({
      userId,
      title: `Order #${updatedOrder.orderNumber} ${mode === 'full' ? 'Canceled & Refunded' : 'Partially Refunded'}`,
      message: `$${refundAmount.toFixed(4)} has been returned to your wallet balance.`,
      type: 'order',
    });

    return updatedOrder;
  });
}

export async function requestOrderRefill(orderId: number, userId: number) {
  const orderRows = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  const order = orderRows[0];
  if (!order || order.userId !== userId) {
    throw new Error('Order not found.');
  }
  const svcRows = await db.select().from(services).where(eq(services.id, order.serviceId)).limit(1);
  const service = svcRows[0];
  if (!service?.refillEnabled) {
    throw new Error('This service does not include refill guarantee.');
  }
  if (order.status !== 'completed' && order.status !== 'partial') {
    throw new Error('Only completed or partial orders can be refilled.');
  }
  if (order.refillStatus === 'requested' || order.refillStatus === 'processing') {
    throw new Error('A refill request is already active for this order.');
  }

  let externalRefillId: string | null = null;
  if (order.providerId && order.externalOrderId) {
    const provRows = await db.select().from(providers).where(eq(providers.id, order.providerId)).limit(1);
    if (provRows[0] && provRows[0].status === 'active') {
      try {
        const res = await callExternalProviderApi<{ refill?: string | number }>(provRows[0], {
          action: 'refill',
          order: order.externalOrderId,
        });
        if (res?.refill) externalRefillId = String(res.refill);
      } catch {
        // Still record internal refill request for admin review
      }
    }
  }

  const [refill] = await db
    .insert(refillRequests)
    .values({
      orderId: order.id,
      userId,
      externalRefillId,
      status: externalRefillId ? 'processing' : 'pending',
    })
    .returning();

  await db
    .update(orders)
    .set({ refillStatus: 'requested', updatedAt: new Date() })
    .where(eq(orders.id, order.id));

  await db.insert(orderLogs).values({
    orderId: order.id,
    actorId: userId,
    action: 'refill_requested',
    previousStatus: order.status,
    newStatus: order.status,
    details: externalRefillId ? `Submitted to provider (Refill ID: ${externalRefillId})` : 'Queued for refill processing',
  });

  return refill;
}

export async function updateSubscriptionState(
  orderId: number,
  actorId: number,
  action: 'pause' | 'resume' | 'cancel',
  isAdmin = false,
) {
  const rows = await db.select().from(orders).where(eq(orders.id, orderId)).limit(1);
  const order = rows[0];
  if (!order) throw new Error('Order not found.');
  if (!isAdmin && order.userId !== actorId) throw new Error('Order not found.');
  if (order.orderMode !== 'subscription') throw new Error('Order is not a subscription.');

  if (action === 'cancel') {
    if (order.status === 'pending' || order.status === 'processing' || order.status === 'in_progress') {
      const refunded = await refundOrderTransactional(orderId, actorId, 'full', undefined, 'Subscription canceled');
      await db.update(orders).set({ subscriptionStatus: 'canceled', updatedAt: new Date() }).where(eq(orders.id, orderId));
      return { ...refunded, subscriptionStatus: 'canceled' };
    }
    const [updated] = await db
      .update(orders)
      .set({ subscriptionStatus: 'canceled', updatedAt: new Date() })
      .where(eq(orders.id, orderId))
      .returning();
    return updated;
  }

  const nextSubStatus = action === 'pause' ? 'paused' : 'active';
  const [updated] = await db
    .update(orders)
    .set({ subscriptionStatus: nextSubStatus, updatedAt: new Date() })
    .where(eq(orders.id, orderId))
    .returning();

  await db.insert(orderLogs).values({
    orderId,
    actorId,
    action: `subscription_${action}`,
    previousStatus: order.subscriptionStatus,
    newStatus: nextSubStatus,
    details: `Subscription ${nextSubStatus}`,
  });

  return updated;
}
