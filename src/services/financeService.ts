import { eq, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  activityLogs,
  couponRedemptions,
  coupons,
  deposits,
  notifications,
  paymentGateways,
  payments,
  referrals,
  settings,
  transactions,
  users,
} from '../db/schema.ts';
import { generateOpaqueToken, sanitizeImageDataUrl } from '../lib/security.ts';

export async function createDepositRequest(params: {
  userId: number;
  gatewayId: number;
  amount: number;
  senderNumber?: string;
  proofNote?: string;
  receiptImageUrl?: string;
}) {
  const gwRows = await db.select().from(paymentGateways).where(eq(paymentGateways.id, params.gatewayId)).limit(1);
  const gateway = gwRows[0];
  if (!gateway || !gateway.isActive) {
    throw new Error('Selected payment gateway is unavailable.');
  }

  const minAmt = Number(gateway.minAmount);
  const maxAmt = Number(gateway.maxAmount);
  if (!Number.isFinite(params.amount) || params.amount < minAmt || params.amount > maxAmt) {
    throw new Error(`Amount must be between $${minAmt.toFixed(2)} and $${maxAmt.toFixed(2)}.`);
  }

  const senderNumber = (params.senderNumber ?? '').trim().slice(0, 60);
  const rawProofNote = (params.proofNote ?? '').trim().slice(0, 200);
  const receiptImageUrl = sanitizeImageDataUrl(params.receiptImageUrl, 1_500_000);

  // Enforce strict real verification details for manual/mobile banking gateways
  if (gateway.type === 'manual' && !rawProofNote) {
    throw new Error('Please provide your real Transaction ID (TrxID) or Bank Reference.');
  }
  if (gateway.type === 'manual' && ['bkash', 'nagad', 'rocket'].includes(gateway.code) && !senderNumber) {
    throw new Error(`Please enter the ${gateway.name.split(' ')[0]} sender wallet number used for payment.`);
  }

  const fee = Math.round((params.amount * (Number(gateway.feePercent) / 100)) * 10000) / 10000;
  const bonus = Math.round((params.amount * (Number(gateway.bonusPercent) / 100)) * 10000) / 10000;
  const netCredited = Math.round((params.amount - fee + bonus) * 10000) / 10000;
  const refCode = `DEP-${Date.now().toString(36).toUpperCase()}-${generateOpaqueToken().slice(0, 6).toUpperCase()}`;
  const proofNote = rawProofNote || `AUTO-PENDING-${refCode}`;

  // ALL deposits strictly start in 'pending' status — zero auto-approval or fake confirmation
  const [created] = await db
    .insert(deposits)
    .values({
      userId: params.userId,
      gatewayId: gateway.id,
      amount: params.amount.toFixed(4),
      fee: fee.toFixed(4),
      bonus: bonus.toFixed(4),
      netCredited: netCredited.toFixed(4),
      currency: gateway.currency || 'USD',
      referenceCode: refCode,
      senderNumber,
      proofNote,
      receiptImageUrl,
      status: 'pending',
    })
    .returning();

  await db.insert(notifications).values({
    userId: params.userId,
    title: 'Deposit Request Submitted',
    message: `Your $${params.amount.toFixed(2)} deposit (${refCode}) via ${gateway.displayName || gateway.name} is pending verification.`,
    type: 'payment',
  });

  return { deposit: created, gateway };
}

export async function settleDepositTransactional(depositId: number, reviewerId: number | null, externalTxnId?: string) {
  return db.transaction(async (tx) => {
    const depRes = await tx.execute(sql`SELECT * FROM deposits WHERE id = ${depositId} FOR UPDATE`);
    const dep = depRes.rows[0] as Record<string, unknown> | undefined;
    if (!dep) throw new Error('Deposit record not found.');
    if (dep['status'] !== 'pending') {
      throw new Error(`Deposit already processed with status: ${dep['status']}`);
    }

    if (externalTxnId) {
      const dupPay = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(sql`${payments.externalTxnId} = ${externalTxnId} AND ${payments.status} = 'completed'`)
        .limit(1);
      if (dupPay[0]) {
        throw new Error(`Duplicate external transaction ID detected (${externalTxnId}).`);
      }
    }

    const userId = Number(dep['user_id']);
    const netCredited = Number(dep['net_credited']);
    const gatewayId = Number(dep['gateway_id']);

    const gwRows = await tx.select().from(paymentGateways).where(eq(paymentGateways.id, gatewayId)).limit(1);
    const gatewayCode = gwRows[0]?.code ?? 'manual';

    const userRes = await tx.execute(sql`SELECT * FROM users WHERE id = ${userId} FOR UPDATE`);
    const userRow = userRes.rows[0] as Record<string, unknown> | undefined;
    if (!userRow) throw new Error('User not found.');

    const balBefore = Number(userRow['balance']);
    const balAfter = Math.round((balBefore + netCredited) * 10000) / 10000;

    await tx
      .update(users)
      .set({ balance: balAfter.toFixed(4), updatedAt: new Date() })
      .where(eq(users.id, userId));

    const [updatedDeposit] = await tx
      .update(deposits)
      .set({
        status: 'completed',
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
      })
      .where(eq(deposits.id, depositId))
      .returning();

    await tx.insert(payments).values({
      depositId,
      userId,
      gatewayCode,
      externalTxnId: externalTxnId ?? String(dep['proof_note'] || dep['reference_code']),
      amount: netCredited.toFixed(4),
      status: 'completed',
      payloadSummary: {
        referenceCode: dep['reference_code'],
        senderNumber: dep['sender_number'],
        fee: dep['fee'],
        bonus: dep['bonus'],
      },
    });

    await tx.insert(transactions).values({
      userId,
      type: 'deposit',
      amount: netCredited.toFixed(4),
      balanceBefore: balBefore.toFixed(4),
      balanceAfter: balAfter.toFixed(4),
      referenceType: 'deposit',
      referenceId: String(dep['reference_code']),
      description: `Wallet deposit via ${gwRows[0]?.name ?? gatewayCode} (${dep['reference_code']})`,
    });

    await tx.insert(notifications).values({
      userId,
      title: 'Deposit Approved & Credited',
      message: `$${netCredited.toFixed(2)} has been credited to your wallet (${dep['reference_code']}).`,
      type: 'payment',
    });

    // Referral Commission Check
    const referredById = userRow['referred_by_id'] ? Number(userRow['referred_by_id']) : null;
    if (referredById && referredById !== userId) {
      const rateRow = await tx.select().from(settings).where(eq(settings.key, 'referral_commission_rate')).limit(1);
      const commissionRate = Number(rateRow[0]?.value ?? 10);
      if (commissionRate > 0) {
        const commission = Math.round((Number(dep['amount']) * (commissionRate / 100)) * 10000) / 10000;
        if (commission > 0) {
          const refUserRes = await tx.execute(sql`SELECT * FROM users WHERE id = ${referredById} FOR UPDATE`);
          const refUser = refUserRes.rows[0] as Record<string, unknown> | undefined;
          if (refUser) {
            const refBalBefore = Number(refUser['balance']);
            const refBalAfter = Math.round((refBalBefore + commission) * 10000) / 10000;
            const refEarnedAfter = Math.round((Number(refUser['referral_earnings']) + commission) * 10000) / 10000;

            await tx
              .update(users)
              .set({
                balance: refBalAfter.toFixed(4),
                referralEarnings: refEarnedAfter.toFixed(4),
                updatedAt: new Date(),
              })
              .where(eq(users.id, referredById));

            await tx
              .update(referrals)
              .set({
                totalEarned: sql`${referrals.totalEarned} + ${commission.toFixed(4)}`,
              })
              .where(eq(referrals.referredUserId, userId));

            await tx.insert(transactions).values({
              userId: referredById,
              type: 'referral_commission',
              amount: commission.toFixed(4),
              balanceBefore: refBalBefore.toFixed(4),
              balanceAfter: refBalAfter.toFixed(4),
              referenceType: 'referral',
              referenceId: String(dep['reference_code']),
              description: `Referral commission (${commissionRate}%) from user #${userId}`,
            });
          }
        }
      }
    }

    return updatedDeposit;
  });
}

export async function rejectDepositTransactional(depositId: number, reviewerId: number, rejectionReason: string) {
  const cleanReason = rejectionReason.trim() || 'Transaction could not be verified.';
  return db.transaction(async (tx) => {
    const depRes = await tx.execute(sql`SELECT * FROM deposits WHERE id = ${depositId} FOR UPDATE`);
    const dep = depRes.rows[0] as Record<string, unknown> | undefined;
    if (!dep) throw new Error('Deposit record not found.');
    if (dep['status'] !== 'pending') {
      throw new Error(`Deposit already processed with status: ${dep['status']}`);
    }

    const [updated] = await tx
      .update(deposits)
      .set({
        status: 'rejected',
        rejectionReason: cleanReason.slice(0, 240),
        reviewedBy: reviewerId,
        reviewedAt: new Date(),
      })
      .where(eq(deposits.id, depositId))
      .returning();

    await tx.insert(notifications).values({
      userId: updated.userId,
      title: 'Deposit Rejected',
      message: `Deposit ${updated.referenceCode} was rejected: ${cleanReason}`,
      type: 'payment',
    });

    await tx.insert(activityLogs).values({
      userId: reviewerId,
      action: 'deposit_rejected',
      entityType: 'deposit',
      entityId: String(depositId),
      details: `Rejected deposit ${updated.referenceCode}: ${cleanReason}`,
    });

    return updated;
  });
}

export async function adjustUserBalanceTransactional(params: {
  targetUserId: number;
  adminId: number;
  amount: number;
  reason: string;
}) {
  if (!Number.isFinite(params.amount) || params.amount === 0) {
    throw new Error('Adjustment amount must be non-zero.');
  }

  return db.transaction(async (tx) => {
    const userRes = await tx.execute(sql`SELECT * FROM users WHERE id = ${params.targetUserId} FOR UPDATE`);
    const userRow = userRes.rows[0] as Record<string, unknown> | undefined;
    if (!userRow) throw new Error('Target user not found.');

    const balBefore = Number(userRow['balance']);
    const balAfter = Math.round((balBefore + params.amount) * 10000) / 10000;
    if (balAfter < 0) {
      throw new Error('Cannot deduct more than the user current balance.');
    }

    const [updatedUser] = await tx
      .update(users)
      .set({ balance: balAfter.toFixed(4), updatedAt: new Date() })
      .where(eq(users.id, params.targetUserId))
      .returning();

    await tx.insert(transactions).values({
      userId: params.targetUserId,
      type: params.amount > 0 ? 'admin_credit' : 'admin_debit',
      amount: params.amount.toFixed(4),
      balanceBefore: balBefore.toFixed(4),
      balanceAfter: balAfter.toFixed(4),
      referenceType: 'admin',
      referenceId: String(params.adminId),
      description: params.reason || 'Administrator balance adjustment',
    });

    await tx.insert(activityLogs).values({
      userId: params.adminId,
      action: params.amount > 0 ? 'balance_credit' : 'balance_debit',
      entityType: 'user',
      entityId: String(params.targetUserId),
      details: `Adjusted balance by $${params.amount.toFixed(4)}: ${params.reason}`,
    });

    return updatedUser;
  });
}

export async function redeemCouponTransactional(userId: number, rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  if (!code) throw new Error('Coupon code is required.');

  return db.transaction(async (tx) => {
    const couponRows = await tx.select().from(coupons).where(eq(coupons.code, code)).limit(1);
    const coupon = couponRows[0];
    if (!coupon || !coupon.isActive) {
      throw new Error('Coupon code is invalid or inactive.');
    }
    if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
      throw new Error('This coupon has expired.');
    }
    if (coupon.usedCount >= coupon.maxUses) {
      throw new Error('This coupon has reached its maximum usage limit.');
    }

    const existingRedeem = await tx
      .select()
      .from(couponRedemptions)
      .where(sql`${couponRedemptions.couponId} = ${coupon.id} AND ${couponRedemptions.userId} = ${userId}`)
      .limit(1);
    if (existingRedeem[0]) {
      throw new Error('You have already redeemed this coupon.');
    }

    const creditAmount = Number(coupon.value);
    const userRes = await tx.execute(sql`SELECT * FROM users WHERE id = ${userId} FOR UPDATE`);
    const userRow = userRes.rows[0] as Record<string, unknown> | undefined;
    if (!userRow) throw new Error('User not found.');

    const minDep = Number(coupon.minDeposit);
    if (minDep > 0 && Number(userRow['spent']) < minDep && Number(userRow['balance']) < minDep) {
      throw new Error(`This coupon requires at least $${minDep.toFixed(2)} in account balance or spend.`);
    }

    const balBefore = Number(userRow['balance']);
    const balAfter = Math.round((balBefore + creditAmount) * 10000) / 10000;

    await tx
      .update(users)
      .set({ balance: balAfter.toFixed(4), updatedAt: new Date() })
      .where(eq(users.id, userId));

    await tx
      .update(coupons)
      .set({ usedCount: coupon.usedCount + 1 })
      .where(eq(coupons.id, coupon.id));

    await tx.insert(couponRedemptions).values({
      couponId: coupon.id,
      userId,
      amountCredited: creditAmount.toFixed(4),
    });

    await tx.insert(transactions).values({
      userId,
      type: 'coupon_bonus',
      amount: creditAmount.toFixed(4),
      balanceBefore: balBefore.toFixed(4),
      balanceAfter: balAfter.toFixed(4),
      referenceType: 'coupon',
      referenceId: coupon.code,
      description: `Redeemed promo coupon ${coupon.code}`,
    });

    return { code: coupon.code, amountCredited: creditAmount, newBalance: balAfter };
  });
}
