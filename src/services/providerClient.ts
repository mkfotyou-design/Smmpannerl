import { db } from '../db/index.ts';
import { providerLogs, providers } from '../db/schema.ts';
import { eq } from 'drizzle-orm';
import { assertSafeProviderUrl } from '../lib/security.ts';

export type ProviderRow = typeof providers.$inferSelect;

interface ProviderRequestPayload {
  action: string;
  [key: string]: string | number | boolean | undefined;
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function callExternalProviderApi<T = unknown>(
  provider: ProviderRow,
  payload: ProviderRequestPayload,
): Promise<T> {
  const safeUrl = assertSafeProviderUrl(provider.apiUrl);
  const body = new URLSearchParams();
  body.set('key', provider.apiKeySecret);
  for (const [k, v] of Object.entries(payload)) {
    if (v !== undefined && v !== null) {
      body.set(k, String(v));
    }
  }

  let lastError: Error | null = null;
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const response = await fetch(safeUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: body.toString(),
        signal: controller.signal,
      });
      clearTimeout(timeout);

      const text = await response.text();
      let parsed: Record<string, unknown> | unknown[];
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error(`Invalid JSON response from provider (${response.status}): ${text.slice(0, 140)}`);
      }

      if (!response.ok) {
        const err = new Error(`Provider HTTP ${response.status}`);
        if (response.status >= 500 && attempt < maxAttempts) {
          lastError = err;
          await sleep(400 * attempt);
          continue;
        }
        throw err;
      }

      if (parsed && !Array.isArray(parsed) && typeof parsed === 'object' && 'error' in parsed && parsed.error) {
        throw new Error(String(parsed.error));
      }

      await db.insert(providerLogs).values({
        providerId: provider.id,
        action: payload.action,
        status: 'success',
        requestSummary: JSON.stringify({ ...payload }),
        responseSummary: text.slice(0, 400),
      });

      return parsed as T;
    } catch (err: unknown) {
      lastError = err instanceof Error ? err : new Error('Provider request failed');
      if (attempt < maxAttempts && !lastError.message.includes('cannot target internal')) {
        await sleep(400 * attempt);
        continue;
      }
      break;
    }
  }

  const errorMessage = lastError?.message ?? 'Unknown provider API error';
  await db.insert(providerLogs).values({
    providerId: provider.id,
    action: payload.action,
    status: 'error',
    requestSummary: JSON.stringify({ ...payload }),
    responseSummary: '',
    errorMessage,
  });

  await db
    .update(providers)
    .set({ status: 'error', lastError: errorMessage, updatedAt: new Date() })
    .where(eq(providers.id, provider.id));

  throw new Error(errorMessage);
}

export async function fetchProviderBalance(provider: ProviderRow) {
  const data = await callExternalProviderApi<{ balance?: string | number; currency?: string }>(provider, {
    action: 'balance',
  });
  const bal = Number(data.balance ?? 0);
  const currency = String(data.currency ?? provider.currency ?? 'USD');
  await db
    .update(providers)
    .set({
      balance: bal.toFixed(4),
      currency,
      status: 'active',
      lastError: null,
      lastSyncAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(providers.id, provider.id));
  return { balance: bal, currency };
}

export interface ExternalServiceItem {
  service: string | number;
  name: string;
  type?: string;
  category: string;
  rate: string | number;
  min: string | number;
  max: string | number;
  refill?: boolean;
  cancel?: boolean;
  dripfeed?: boolean;
}

export async function fetchProviderCatalog(provider: ProviderRow): Promise<ExternalServiceItem[]> {
  const list = await callExternalProviderApi<ExternalServiceItem[]>(provider, {
    action: 'services',
  });
  if (!Array.isArray(list)) {
    throw new Error('Provider services endpoint did not return a service array.');
  }
  return list;
}
