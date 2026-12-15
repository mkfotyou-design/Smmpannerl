import { and, eq, notInArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { categories, providerLogs, providerServices, providers, services } from '../db/schema.ts';
import { parseMoney, parsePositiveInt } from '../lib/security.ts';
import { fetchProviderBalance, fetchProviderCatalog } from './providerClient.ts';

/**
 * Default markup rule: +$0.005 per $0.01 provider cost => +50% (factor 1.5x).
 * E.g. $0.0100 provider rate -> $0.0150 retail rate.
 */
export const DEFAULT_MARKUP_PERCENT = 50;

export function detectPlatformFromCatalog(categoryName: string, serviceName: string): string {
  const text = `${categoryName} ${serviceName}`.toLowerCase();
  if (text.includes('youtube') || text.includes('yt ')) return 'YouTube';
  if (text.includes('instagram') || text.includes('ig ') || text.includes('reels')) return 'Instagram';
  if (text.includes('tiktok') || text.includes('tik tok')) return 'TikTok';
  if (text.includes('facebook') || text.includes('fb ')) return 'Facebook';
  if (text.includes('telegram') || text.includes('tg ')) return 'Telegram';
  if (text.includes('twitter') || text.includes('x ') || text.includes('tweet') || text.includes('(twitter)')) {
    return 'X / Twitter';
  }
  if (text.includes('spotify')) return 'Spotify';
  if (text.includes('linkedin')) return 'LinkedIn';
  if (text.includes('discord')) return 'Discord';
  if (text.includes('twitch')) return 'Twitch';
  if (text.includes('snapchat')) return 'Snapchat';
  if (text.includes('reddit')) return 'Reddit';
  if (text.includes('pinterest')) return 'Pinterest';
  if (text.includes('soundcloud')) return 'SoundCloud';
  if (text.includes('whatsapp')) return 'WhatsApp';
  if (text.includes('threads')) return 'Threads';
  if (text.includes('kick')) return 'Kick';
  if (text.includes('traffic') || text.includes('website') || text.includes('seo')) return 'Website Traffic';
  return 'Other';
}

export function calculateRetailRate(
  providerRate: number,
  markupPercentOrOptions:
    | number
    | {
        markupType?: string;
        markupValue?: number;
        minProfitMargin?: number;
      } = DEFAULT_MARKUP_PERCENT,
): string {
  const safeBase = Number.isFinite(providerRate) && providerRate > 0 ? providerRate : 0.01;
  let retail: number;
  let minProfit = 0;

  if (typeof markupPercentOrOptions === 'number') {
    const safeMarkup = Number.isFinite(markupPercentOrOptions) && markupPercentOrOptions >= 0 ? markupPercentOrOptions : DEFAULT_MARKUP_PERCENT;
    retail = safeBase * (1 + safeMarkup / 100);
  } else {
    const mType = markupPercentOrOptions.markupType === 'fixed' ? 'fixed' : 'percent';
    const mVal =
      markupPercentOrOptions.markupValue !== undefined &&
      Number.isFinite(markupPercentOrOptions.markupValue) &&
      markupPercentOrOptions.markupValue >= 0
        ? markupPercentOrOptions.markupValue
        : DEFAULT_MARKUP_PERCENT;
    minProfit =
      markupPercentOrOptions.minProfitMargin !== undefined &&
      Number.isFinite(markupPercentOrOptions.minProfitMargin) &&
      markupPercentOrOptions.minProfitMargin > 0
        ? markupPercentOrOptions.minProfitMargin
        : 0;
    retail = mType === 'fixed' ? safeBase + mVal : safeBase * (1 + mVal / 100);
  }

  const floored = Math.max(0.0001, retail, safeBase + minProfit);
  return (Math.round(floored * 10000) / 10000).toFixed(4);
}

export interface ProviderSyncResult {
  syncedCount: number;
  publishedCount: number;
  updatedCount: number;
  deactivatedCount: number;
  balance?: string;
  currency?: string;
}

export async function syncAndPublishProviderServices(
  providerId: number,
  options?: {
    markupPercent?: number;
    markupType?: 'percent' | 'fixed';
    markupValue?: number;
    minProfitMargin?: number;
    autoPublish?: boolean;
    maxItems?: number;
  },
): Promise<ProviderSyncResult> {
  const provRows = await db.select().from(providers).where(eq(providers.id, providerId)).limit(1);
  const provider = provRows[0];
  if (!provider) {
    throw new Error('Provider not found.');
  }

  const markupType: 'percent' | 'fixed' =
    options?.markupType ?? (provider.markupType === 'fixed' ? 'fixed' : 'percent');
  const markupValue =
    options?.markupValue !== undefined && Number.isFinite(options.markupValue) && options.markupValue >= 0
      ? options.markupValue
      : options?.markupPercent !== undefined && Number.isFinite(options.markupPercent) && options.markupPercent >= 0
        ? options.markupPercent
        : Number(provider.markupValue ?? DEFAULT_MARKUP_PERCENT);
  const minProfitMargin =
    options?.minProfitMargin !== undefined && Number.isFinite(options.minProfitMargin) && options.minProfitMargin >= 0
      ? options.minProfitMargin
      : Number(provider.minProfitMargin ?? 0);

  const autoPublish = options?.autoPublish !== false;
  const maxItems = options?.maxItems ?? 1500;

  let balanceInfo: { balance: string; currency: string } | null = null;
  try {
    const fetchedBalance = await fetchProviderBalance(provider);
    balanceInfo = {
      balance: Number(fetchedBalance.balance).toFixed(4),
      currency: fetchedBalance.currency,
    };
  } catch {
    // Best-effort balance fetch
  }

  const catalog = await fetchProviderCatalog(provider);
  const slicedCatalog = catalog.slice(0, maxItems);
  const seenExternalIds: string[] = [];

  // Preload categories & existing provider-linked retail services to preserve multi-provider isolation
  const [existingCats, existingSvcs] = await Promise.all([
    db.select().from(categories),
    db.select().from(services).where(eq(services.providerId, providerId)),
  ]);

  const categoryByName = new Map<string, number>();
  for (const cat of existingCats) {
    categoryByName.set(cat.name.trim().toLowerCase(), cat.id);
  }

  const existingServiceByExternalId = new Map<string, typeof services.$inferSelect>();
  for (const svc of existingSvcs) {
    if (svc.externalServiceId) {
      existingServiceByExternalId.set(svc.externalServiceId, svc);
    }
  }

  let syncedCount = 0;
  let publishedCount = 0;
  let updatedCount = 0;
  let deactivatedCount = 0;

  for (const item of slicedCatalog) {
    const extId = String(item.service ?? '').trim();
    if (!extId) continue;
    seenExternalIds.push(extId);

    const svcName = String(item.name ?? 'Unnamed Service').trim().slice(0, 220);
    const catNameRaw = String(item.category ?? 'General Services').trim().slice(0, 120) || 'General Services';
    const providerRate = Math.max(0.0001, parseMoney(item.rate));
    const providerRateStr = providerRate.toFixed(4);
    const retailRateStr = calculateRetailRate(providerRate, {
      markupType,
      markupValue,
      minProfitMargin,
    });
    const minOrder = parsePositiveInt(item.min, 10);
    const maxOrder = Math.max(minOrder, parsePositiveInt(item.max, 100000));
    const refillSupported = Boolean(item.refill);
    const cancelSupported = Boolean(item.cancel);
    const dripfeedSupported = Boolean(item.dripfeed);

    await db
      .insert(providerServices)
      .values({
        providerId,
        externalServiceId: extId,
        name: svcName,
        categoryName: catNameRaw,
        type: String(item.type ?? 'Default'),
        rate: providerRateStr,
        minOrder,
        maxOrder,
        refillSupported,
        cancelSupported,
        dripfeedSupported,
        isAvailable: true,
        rawJson: item as unknown as Record<string, unknown>,
      })
      .onConflictDoUpdate({
        target: [providerServices.providerId, providerServices.externalServiceId],
        set: {
          name: svcName,
          categoryName: catNameRaw,
          rate: providerRateStr,
          minOrder,
          maxOrder,
          refillSupported,
          cancelSupported,
          dripfeedSupported,
          isAvailable: true,
          syncedAt: new Date(),
        },
      });
    syncedCount++;

    if (autoPublish) {
      const normalizedCatKey = catNameRaw.toLowerCase();
      let targetCategoryId = categoryByName.get(normalizedCatKey);

      if (!targetCategoryId) {
        const platform = detectPlatformFromCatalog(catNameRaw, svcName);
        const slugBase = catNameRaw.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'services';
        const slug = `${slugBase}-${Date.now().toString(36).slice(-4)}-${Math.floor(Math.random() * 900 + 100)}`;
        const [newCat] = await db
          .insert(categories)
          .values({
            name: catNameRaw,
            slug,
            platform,
            isActive: true,
            sortOrder: categoryByName.size + 1,
          })
          .returning();
        targetCategoryId = newCat.id;
        categoryByName.set(normalizedCatKey, newCat.id);
      }

      const existingSvc = existingServiceByExternalId.get(extId);
      if (existingSvc) {
        const preserveManualPrice = existingSvc.pricingMode === 'manual_override';
        const effectiveRate = preserveManualPrice
          ? existingSvc.ratePer1000
          : provider.autoSyncRates !== false
            ? calculateRetailRate(providerRate, {
                markupType: (existingSvc.markupType as 'percent' | 'fixed') || markupType,
                markupValue: Number(existingSvc.markupValue ?? markupValue),
                minProfitMargin: Number(existingSvc.minProfit ?? minProfitMargin),
              })
            : existingSvc.ratePer1000;

        await db
          .update(services)
          .set({
            name: svcName,
            ratePer1000: effectiveRate,
            providerRatePer1000: providerRateStr,
            minQuantity: minOrder,
            maxQuantity: maxOrder,
            refillEnabled: refillSupported,
            cancelEnabled: cancelSupported,
            dripfeedEnabled: dripfeedSupported,
            isActive: true,
            updatedAt: new Date(),
          })
          .where(eq(services.id, existingSvc.id));
        updatedCount++;
      } else {
        const [insertedSvc] = await db
          .insert(services)
          .values({
            categoryId: targetCategoryId,
            providerId,
            externalServiceId: extId,
            name: svcName,
            // Never expose upstream provider name in customer-visible descriptions
            description: `${catNameRaw} · Automated High-Speed Fulfillment`,
            instructions: 'Ensure your target link or username is public before submitting this order.',
            serviceType: dripfeedSupported ? 'dripfeed' : 'default',
            ratePer1000: retailRateStr,
            providerRatePer1000: providerRateStr,
            pricingMode: 'auto',
            markupType,
            markupValue: markupValue.toFixed(4),
            minProfit: minProfitMargin.toFixed(4),
            priority: provider.priority ?? 1,
            minQuantity: minOrder,
            maxQuantity: maxOrder,
            avgTime: 'Instant – 30 min',
            refillEnabled: refillSupported,
            refillDays: refillSupported ? 30 : 0,
            cancelEnabled: cancelSupported,
            dripfeedEnabled: dripfeedSupported,
            isActive: true,
          })
          .returning();
        existingServiceByExternalId.set(extId, insertedSvc);
        publishedCount++;
      }
    }
  }

  // Safely mark services deleted/removed from THIS provider as inactive (never touching other providers)
  if (seenExternalIds.length > 0) {
    await db
      .update(providerServices)
      .set({ isAvailable: false })
      .where(and(eq(providerServices.providerId, providerId), notInArray(providerServices.externalServiceId, seenExternalIds)));

    const staleServices = existingSvcs.filter((s) => s.externalServiceId && !seenExternalIds.includes(s.externalServiceId) && s.isActive);
    for (const stale of staleServices) {
      await db.update(services).set({ isActive: false, updatedAt: new Date() }).where(eq(services.id, stale.id));
      deactivatedCount++;
    }
  }

  await db
    .update(providers)
    .set({
      lastSyncAt: new Date(),
      status: 'active',
      lastError: null,
      markupType,
      markupValue: markupValue.toFixed(4),
      minProfitMargin: minProfitMargin.toFixed(4),
      balance: balanceInfo ? balanceInfo.balance : provider.balance,
      currency: balanceInfo ? balanceInfo.currency : provider.currency,
      updatedAt: new Date(),
    })
    .where(eq(providers.id, providerId));

  await db.insert(providerLogs).values({
    providerId,
    action: 'sync_and_publish',
    status: 'success',
    requestSummary: `markup=${markupType}:${markupValue}, minProfit=${minProfitMargin}, autoPublish=${autoPublish}`,
    responseSummary: `synced=${syncedCount}, published=${publishedCount}, updated=${updatedCount}, deactivated=${deactivatedCount}`,
  });

  return {
    syncedCount,
    publishedCount,
    updatedCount,
    deactivatedCount,
    balance: balanceInfo?.balance ?? provider.balance,
    currency: balanceInfo?.currency ?? provider.currency,
  };
}
