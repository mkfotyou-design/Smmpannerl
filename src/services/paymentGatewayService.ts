import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { paymentGateways, payments } from '../db/schema.ts';
import { assertSafeProviderUrl, isValidHttpUrl } from '../lib/security.ts';

export type PaymentGatewayRow = typeof paymentGateways.$inferSelect;

export interface GatewayConfig {
  adapter?: string; // manual | zinepay | uddoktapay | sslcommerz | custom_rest
  apiBaseUrl?: string;
  apiEndpoint?: string;
  createInvoiceUrl?: string;
  verifyUrl?: string;
  statusCheckUrl?: string;
  callbackWebhookUrl?: string;
  successUrl?: string;
  cancelUrl?: string;
  apiKey?: string;
  apiSecret?: string;
  merchantId?: string;
  webhookSecret?: string;
  receiverNumber?: string;
  walletType?: string;
  autoSettle?: string | boolean;
  extraConfigJson?: string;
}

export function getGatewayConfig(gw: PaymentGatewayRow): GatewayConfig {
  return (gw.configJson ?? {}) as unknown as GatewayConfig;
}

function resolveUrl(primary?: string, base?: string, suffix = ''): string {
  const raw = (primary || '').trim();
  if (raw) return raw;
  const cleanBase = (base || '').trim().replace(/\/+$/, '');
  if (!cleanBase) return '';
  return suffix ? `${cleanBase}${suffix}` : cleanBase;
}

function parseExtraHeadersOrBody(extraJson?: string): Record<string, unknown> {
  if (!extraJson || !extraJson.trim()) return {};
  try {
    const parsed = JSON.parse(extraJson);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export interface CreateInvoiceResult {
  initiated: boolean;
  paymentUrl?: string;
  invoiceId?: string;
  message?: string;
}

export async function createGatewayInvoice(params: {
  gateway: PaymentGatewayRow;
  depositId: number;
  userId: number;
  username: string;
  email: string;
  amount: number;
  referenceCode: string;
  originUrl: string;
}): Promise<CreateInvoiceResult> {
  if (params.gateway.type !== 'automatic') {
    return { initiated: false };
  }

  const cfg = getGatewayConfig(params.gateway);
  const adapter = (cfg.adapter || 'custom_rest').toLowerCase();
  const baseUrl = (cfg.apiBaseUrl || cfg.apiEndpoint || '').trim();

  let targetUrl = '';
  if (adapter === 'uddoktapay') {
    targetUrl = resolveUrl(cfg.createInvoiceUrl, baseUrl, '/api/checkout-v2');
  } else if (adapter === 'zinepay') {
    targetUrl = resolveUrl(cfg.createInvoiceUrl, baseUrl, '/api/payment/create');
  } else {
    targetUrl = resolveUrl(cfg.createInvoiceUrl, baseUrl);
  }

  if (!targetUrl) {
    return {
      initiated: false,
      message: 'Automatic gateway API endpoint is not yet configured; deposit recorded for verification.',
    };
  }

  const safeTarget = assertSafeProviderUrl(targetUrl);
  const apiKey = (cfg.apiKey || '').trim();
  const apiSecret = (cfg.apiSecret || '').trim();
  const merchantId = (cfg.merchantId || '').trim();

  const successUrl =
    (cfg.successUrl || '').trim() ||
    `${params.originUrl}/?payment_status=success&ref=${encodeURIComponent(params.referenceCode)}&gateway=${encodeURIComponent(params.gateway.code)}`;
  const cancelUrl =
    (cfg.cancelUrl || '').trim() ||
    `${params.originUrl}/?payment_status=cancelled&ref=${encodeURIComponent(params.referenceCode)}&gateway=${encodeURIComponent(params.gateway.code)}`;
  const webhookUrl =
    (cfg.callbackWebhookUrl || '').trim() || `${params.originUrl}/api/public/payments/webhook/${encodeURIComponent(params.gateway.code)}`;

  const extra = parseExtraHeadersOrBody(cfg.extraConfigJson);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  let bodyPayload: Record<string, unknown>;

  if (adapter === 'uddoktapay') {
    if (apiKey) headers['RT-UDDOKTAPAY-API-KEY'] = apiKey;
    bodyPayload = {
      full_name: params.username,
      email: params.email,
      amount: params.amount.toFixed(2),
      metadata: {
        referenceCode: params.referenceCode,
        depositId: params.depositId,
        userId: params.userId,
      },
      redirect_url: successUrl,
      return_type: 'GET',
      cancel_url: cancelUrl,
      webhook_url: webhookUrl,
      ...extra,
    };
  } else if (adapter === 'zinepay') {
    if (apiKey) {
      headers['API-KEY'] = apiKey;
      headers['Authorization'] = `Bearer ${apiKey}`;
    }
    if (apiSecret) headers['API-SECRET'] = apiSecret;
    bodyPayload = {
      merchant_id: merchantId || undefined,
      amount: params.amount.toFixed(2),
      currency: params.gateway.currency || 'BDT',
      cus_name: params.username,
      cus_email: params.email,
      reference_id: params.referenceCode,
      success_url: successUrl,
      cancel_url: cancelUrl,
      webhook_url: webhookUrl,
      metadata: {
        depositId: params.depositId,
        userId: params.userId,
      },
      ...extra,
    };
  } else {
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
    if (apiKey) headers['X-API-Key'] = apiKey;
    if (apiSecret) headers['X-API-Secret'] = apiSecret;
    bodyPayload = {
      merchantId: merchantId || undefined,
      amount: params.amount.toFixed(2),
      currency: params.gateway.currency || 'USD',
      referenceCode: params.referenceCode,
      customer: {
        id: params.userId,
        username: params.username,
        email: params.email,
      },
      successUrl,
      cancelUrl,
      callbackUrl: webhookUrl,
      ...extra,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(safeTarget.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyPayload),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const text = await response.text();
    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error(`Payment gateway returned non-JSON response (${response.status}).`);
    }

    if (!response.ok) {
      const msg = String(parsed['message'] ?? parsed['error'] ?? `Gateway HTTP ${response.status}`);
      throw new Error(msg);
    }

    const rawPaymentUrl = String(
      parsed['payment_url'] ??
        parsed['paymentUrl'] ??
        parsed['checkout_url'] ??
        parsed['url'] ??
        (parsed['data'] && typeof parsed['data'] === 'object'
          ? (parsed['data'] as Record<string, unknown>)['payment_url'] ??
            (parsed['data'] as Record<string, unknown>)['url']
          : '') ??
        '',
    ).trim();

    const invoiceId = String(
      parsed['invoice_id'] ??
        parsed['invoiceId'] ??
        parsed['transaction_id'] ??
        parsed['id'] ??
        (parsed['data'] && typeof parsed['data'] === 'object'
          ? (parsed['data'] as Record<string, unknown>)['invoice_id']
          : '') ??
        '',
    ).trim();

    if (rawPaymentUrl && !isValidHttpUrl(rawPaymentUrl)) {
      throw new Error('Gateway returned an invalid checkout redirect URL.');
    }

    await db.insert(payments).values({
      depositId: params.depositId,
      userId: params.userId,
      gatewayCode: params.gateway.code,
      externalTxnId: invoiceId || params.referenceCode,
      amount: params.amount.toFixed(4),
      status: 'pending',
      payloadSummary: {
        adapter,
        invoiceId,
        hasPaymentUrl: Boolean(rawPaymentUrl),
      },
    });

    return {
      initiated: Boolean(rawPaymentUrl),
      paymentUrl: rawPaymentUrl || undefined,
      invoiceId: invoiceId || undefined,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyGatewayPayment(params: {
  gateway: PaymentGatewayRow;
  referenceCode: string;
  invoiceId?: string;
  externalTxnId?: string;
  expectedAmount: number;
}): Promise<{ verified: boolean; externalTxnId?: string; reason?: string }> {
  const cfg = getGatewayConfig(params.gateway);
  const adapter = (cfg.adapter || 'custom_rest').toLowerCase();
  const baseUrl = (cfg.apiBaseUrl || cfg.apiEndpoint || '').trim();

  let verifyTarget = '';
  if (adapter === 'uddoktapay') {
    verifyTarget = resolveUrl(cfg.verifyUrl || cfg.statusCheckUrl, baseUrl, '/api/verify-payment');
  } else if (adapter === 'zinepay') {
    verifyTarget = resolveUrl(cfg.verifyUrl || cfg.statusCheckUrl, baseUrl, '/api/payment/verify');
  } else {
    verifyTarget = resolveUrl(cfg.verifyUrl || cfg.statusCheckUrl, baseUrl);
  }

  if (!verifyTarget) {
    return { verified: false, reason: 'Gateway verification endpoint is not configured.' };
  }

  const safeVerify = assertSafeProviderUrl(verifyTarget);
  const apiKey = (cfg.apiKey || '').trim();
  const apiSecret = (cfg.apiSecret || '').trim();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (adapter === 'uddoktapay' && apiKey) {
    headers['RT-UDDOKTAPAY-API-KEY'] = apiKey;
  } else {
    if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;
    if (apiKey) headers['X-API-Key'] = apiKey;
    if (apiSecret) headers['X-API-Secret'] = apiSecret;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(safeVerify.toString(), {
      method: 'POST',
      headers,
      body: JSON.stringify({
        invoice_id: params.invoiceId || params.externalTxnId,
        invoiceId: params.invoiceId || params.externalTxnId,
        transaction_id: params.externalTxnId,
        referenceCode: params.referenceCode,
        merchant_id: cfg.merchantId || undefined,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const parsed = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      return { verified: false, reason: String(parsed['message'] ?? `Verify HTTP ${response.status}`) };
    }

    const rawStatus = String(
      parsed['status'] ??
        (parsed['data'] && typeof parsed['data'] === 'object' ? (parsed['data'] as Record<string, unknown>)['status'] : '') ??
        '',
    )
      .trim()
      .toLowerCase();

    const paidStatuses = ['completed', 'paid', 'succeeded', 'success', 'valid', 'approved'];
    if (!paidStatuses.includes(rawStatus)) {
      return { verified: false, reason: `Gateway status is "${rawStatus || 'unknown'}".` };
    }

    const reportedAmount = Number(
      parsed['amount'] ??
        (parsed['data'] && typeof parsed['data'] === 'object' ? (parsed['data'] as Record<string, unknown>)['amount'] : NaN),
    );
    if (Number.isFinite(reportedAmount) && reportedAmount + 0.01 < params.expectedAmount) {
      return { verified: false, reason: 'Verified payment amount is lower than deposit amount.' };
    }

    const txnId = String(
      parsed['transaction_id'] ??
        parsed['trx_id'] ??
        parsed['invoice_id'] ??
        params.externalTxnId ??
        params.invoiceId ??
        params.referenceCode,
    ).slice(0, 120);

    return { verified: true, externalTxnId: txnId };
  } finally {
    clearTimeout(timer);
  }
}

export async function isExternalTxnAlreadySettled(gatewayCode: string, externalTxnId: string): Promise<boolean> {
  if (!externalTxnId) return false;
  const rows = await db.select({ id: payments.id, status: payments.status }).from(payments).where(eq(payments.externalTxnId, externalTxnId));
  return rows.some((r) => r.status === 'completed' || (gatewayCode && r.status === 'settled'));
}
