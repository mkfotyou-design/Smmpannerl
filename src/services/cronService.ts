import { and, desc, eq, inArray, isNotNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  cronJobs,
  cronLogs,
  orderLogs,
  orders,
  providers,
  refillRequests,
} from '../db/schema.ts';
import { callExternalProviderApi } from './providerClient.ts';
import { refundOrderTransactional } from './orderService.ts';
import { DEFAULT_MARKUP_PERCENT, syncAndPublishProviderServices } from './providerSyncService.ts';

export async function runCronJobBySlug(slug: string): Promise<{ status: 'success' | 'error'; itemsProcessed: number; details: string }> {
  const jobRows = await db.select().from(cronJobs).where(eq(cronJobs.slug, slug)).limit(1);
  const job = jobRows[0];
  if (!job) {
    throw new Error(`Cron job "${slug}" not found.`);
  }

  let itemsProcessed = 0;
  let details = '';
  let status: 'success' | 'error' = 'success';

  try {
    if (slug === 'sync_provider_orders') {
      const activeOrders = await db
        .select()
        .from(orders)
        .where(
          and(
            inArray(orders.status, ['pending', 'processing', 'in_progress']),
            isNotNull(orders.providerId),
            isNotNull(orders.externalOrderId),
          ),
        )
        .limit(50);

      for (const order of activeOrders) {
        if (!order.providerId || !order.externalOrderId) continue;
        const provRows = await db.select().from(providers).where(eq(providers.id, order.providerId)).limit(1);
        const prov = provRows[0];
        if (!prov || prov.status !== 'active') continue;

        try {
          const data = await callExternalProviderApi<{ status?: string; start_count?: string | number; remains?: string | number }>(prov, {
            action: 'status',
            order: order.externalOrderId,
          });
          const mapped = String(data.status ?? order.status).toLowerCase().replace(/\s+/g, '_');
          const remainsVal = Number(data.remains ?? order.remains);

          if (mapped === 'canceled' || mapped === 'refunded') {
            await refundOrderTransactional(order.id, null, 'full', undefined, 'Auto-refunded via provider status sync');
          } else if (mapped === 'partial' && remainsVal > 0) {
            await refundOrderTransactional(order.id, null, 'partial', remainsVal, 'Auto-partial refund via provider status sync');
          } else {
            await db
              .update(orders)
              .set({
                status: mapped,
                startCount: Number(data.start_count ?? order.startCount),
                remains: mapped === 'completed' ? 0 : remainsVal,
                updatedAt: new Date(),
              })
              .where(eq(orders.id, order.id));
            if (mapped !== order.status) {
              await db.insert(orderLogs).values({
                orderId: order.id,
                action: 'cron_status_sync',
                previousStatus: order.status,
                newStatus: mapped,
                details: `Cron synced status from ${prov.name}`,
              });
            }
          }
          itemsProcessed++;
        } catch {
          // Continue checking remaining orders
        }
      }
      details = `Checked ${activeOrders.length} provider-linked orders, updated ${itemsProcessed}.`;
    } else if (slug === 'sync_provider_services') {
      const activeProviders = await db.select().from(providers).where(eq(providers.status, 'active'));
      let publishedTotal = 0;
      for (const prov of activeProviders) {
        try {
          const syncRes = await syncAndPublishProviderServices(prov.id, {
            markupPercent: DEFAULT_MARKUP_PERCENT,
            autoPublish: true,
          });
          itemsProcessed += syncRes.syncedCount;
          publishedTotal += syncRes.publishedCount;
        } catch {
          // Skip failing provider and continue
        }
      }
      details = `Synchronized ${itemsProcessed} catalog entries (${publishedTotal} newly published) across ${activeProviders.length} active providers.`;
    } else if (slug === 'process_refills') {
      const pendingRefills = await db
        .select()
        .from(refillRequests)
        .where(and(inArray(refillRequests.status, ['pending', 'processing']), isNotNull(refillRequests.externalRefillId)))
        .limit(40);

      for (const refill of pendingRefills) {
        const orderRows = await db.select().from(orders).where(eq(orders.id, refill.orderId)).limit(1);
        const ord = orderRows[0];
        if (!ord?.providerId) continue;
        const provRows = await db.select().from(providers).where(eq(providers.id, ord.providerId)).limit(1);
        if (!provRows[0] || provRows[0].status !== 'active') continue;
        try {
          const res = await callExternalProviderApi<{ status?: string }>(provRows[0], {
            action: 'refill_status',
            refill: refill.externalRefillId ?? '',
          });
          const nextStatus = String(res.status ?? refill.status).toLowerCase();
          await db.update(refillRequests).set({ status: nextStatus, updatedAt: new Date() }).where(eq(refillRequests.id, refill.id));
          await db.update(orders).set({ refillStatus: nextStatus, updatedAt: new Date() }).where(eq(orders.id, ord.id));
          itemsProcessed++;
        } catch {
          // Skip on provider endpoint mismatch
        }
      }
      details = `Checked ${pendingRefills.length} refill requests, synced ${itemsProcessed}.`;
    } else if (slug === 'process_dripfeed_subscriptions') {
      const subs = await db
        .select()
        .from(orders)
        .where(and(eq(orders.orderMode, 'subscription'), eq(orders.subscriptionStatus, 'active')))
        .limit(100);
      const todayIso = new Date().toISOString().slice(0, 10);
      for (const sub of subs) {
        if (sub.subscriptionExpiry && sub.subscriptionExpiry < todayIso) {
          await db
            .update(orders)
            .set({ subscriptionStatus: 'completed', status: 'completed', updatedAt: new Date() })
            .where(eq(orders.id, sub.id));
          itemsProcessed++;
        }
      }
      details = `Evaluated ${subs.length} active subscriptions, finalized ${itemsProcessed} expired entries.`;
    }
  } catch (err: unknown) {
    status = 'error';
    details = err instanceof Error ? err.message : 'Cron job failed';
  }

  await db
    .update(cronJobs)
    .set({ lastRunAt: new Date(), lastStatus: status, lastSummary: details })
    .where(eq(cronJobs.id, job.id));

  await db.insert(cronLogs).values({
    cronJobId: job.id,
    status,
    itemsProcessed,
    details,
  });

  return { status, itemsProcessed, details };
}

let schedulerStarted = false;
export function startCronScheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;
  // Safe background interval every 3 minutes once server is listening
  setInterval(async () => {
    try {
      const jobs = await db.select().from(cronJobs).where(eq(cronJobs.isEnabled, true));
      for (const job of jobs) {
        if (job.slug === 'sync_provider_orders' || job.slug === 'process_dripfeed_subscriptions') {
          await runCronJobBySlug(job.slug).catch(() => undefined);
        }
      }
    } catch {
      // Never crash background loop
    }
  }, 180000);
}

export async function getCronOverview() {
  const [jobs, logs] = await Promise.all([
    db.select().from(cronJobs).orderBy(cronJobs.id),
    db
      .select({
        id: cronLogs.id,
        cronJobId: cronLogs.cronJobId,
        jobName: cronJobs.name,
        status: cronLogs.status,
        itemsProcessed: cronLogs.itemsProcessed,
        details: cronLogs.details,
        createdAt: cronLogs.createdAt,
      })
      .from(cronLogs)
      .innerJoin(cronJobs, eq(cronLogs.cronJobId, cronJobs.id))
      .orderBy(desc(cronLogs.createdAt))
      .limit(40),
  ]);
  return { jobs, logs };
}
