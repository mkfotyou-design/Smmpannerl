import { Router } from 'express';
import { and, asc, count, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  activityLogs,
  announcements,
  bankAccounts,
  blogPosts,
  categories,
  currencies,
  customPages,
  faqs,
  languages,
  menus,
  orders,
  passwordResets,
  paymentGateways,
  referrals,
  securityLogs,
  services,
  sessions,
  settings,
  themes,
  users,
} from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import {
  getOwnerAdminEmail,
  isOwnerAdminUserAsync,
  optionalAuth,
  recordLoginEvent,
  type AuthRequest,
} from '../middleware/auth.ts';
import {
  checkRateLimit,
  generateOpaqueToken,
  generateReferralCode,
  hashPassword,
  hashToken,
  verifyHmacSha256,
  verifyPassword,
} from '../lib/security.ts';
import { deposits } from '../db/schema.ts';
import { settleDepositTransactional } from '../services/financeService.ts';
import { isExternalTxnAlreadySettled, verifyGatewayPayment } from '../services/paymentGatewayService.ts';

export const publicRouter = Router();

// Server-side Cloudflare-style click CAPTCHA challenge store (in-memory, 10-minute TTL)
const captchaStore = new Map<
  string,
  { widgetNonce: string; verifiedToken?: string; issuedAt: number; expiresAt: number }
>();

function createCaptchaChallenge() {
  const id = generateOpaqueToken('cap_').slice(0, 24);
  const widgetNonce = generateOpaqueToken('cf_').slice(0, 20);
  const now = Date.now();
  captchaStore.set(id, { widgetNonce, issuedAt: now, expiresAt: now + 10 * 60 * 1000 });
  if (captchaStore.size > 3000) {
    for (const [k, v] of captchaStore.entries()) {
      if (v.expiresAt < now) captchaStore.delete(k);
    }
  }
  return { challengeId: id, widgetNonce, ttlSeconds: 600 };
}

async function verifyCaptchaIfRequired(captchaId?: string, captchaAnswer?: string | number): Promise<string | null> {
  const row = await db.select().from(settings).where(eq(settings.key, 'captcha_enabled')).limit(1);
  if (row[0]?.value !== 'true') {
    return null;
  }
  if (!captchaId || captchaAnswer === undefined || captchaAnswer === '') {
    return 'Please complete the Cloud Security check before continuing.';
  }
  const entry = captchaStore.get(captchaId);
  captchaStore.delete(captchaId);
  if (!entry || entry.expiresAt < Date.now()) {
    return 'Security check expired. Please click to verify again.';
  }
  if (!entry.verifiedToken || String(captchaAnswer) !== entry.verifiedToken) {
    return 'Security verification failed. Please click Verify again.';
  }
  return null;
}

publicRouter.get('/captcha', (_req, res) => {
  res.json(createCaptchaChallenge());
});

publicRouter.post('/captcha/verify', (req, res) => {
  const ip = req.ip || 'unknown';
  if (!checkRateLimit(`capverify:${ip}`, 30, 60000)) {
    res.status(429).json({ verified: false, error: 'Too many verification attempts. Please wait a moment.' });
    return;
  }
  const { challengeId, widgetNonce, clientElapsedMs } = (req.body ?? {}) as {
    challengeId?: string;
    widgetNonce?: string;
    clientElapsedMs?: number;
  };
  const entry = challengeId ? captchaStore.get(challengeId) : undefined;
  if (!entry || entry.expiresAt < Date.now()) {
    res.status(400).json({ verified: false, error: 'Challenge expired. Please retry.' });
    return;
  }
  if (!widgetNonce || widgetNonce !== entry.widgetNonce) {
    res.status(400).json({ verified: false, error: 'Invalid widget token. Please retry.' });
    return;
  }
  const elapsed = Number(clientElapsedMs ?? 0);
  if (!Number.isFinite(elapsed) || elapsed < 120) {
    res.status(400).json({ verified: false, error: 'Automated verification blocked. Please click naturally.' });
    return;
  }
  const verifiedToken = generateOpaqueToken('cfok_').slice(0, 32);
  entry.verifiedToken = verifiedToken;
  entry.expiresAt = Date.now() + 10 * 60 * 1000;
  res.json({ verified: true, verificationToken: verifiedToken });
});

publicRouter.get('/bootstrap', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureDatabaseSeeded();
    const activeOwnerEmail = await getOwnerAdminEmail();

    const [
      settingsRows,
      themeRows,
      currencyRows,
      languageRows,
      menuRows,
      categoryRows,
      serviceRows,
      announcementRows,
      faqRows,
      blogRows,
      pageRows,
      adminCountRows,
      userCountRows,
      orderCountRows,
      gatewayRows,
      bankRows,
    ] = await Promise.all([
      db.select().from(settings),
      db.select().from(themes),
      db.select().from(currencies).where(eq(currencies.isActive, true)),
      db.select().from(languages).where(eq(languages.isActive, true)),
      db.select().from(menus).where(eq(menus.isActive, true)).orderBy(asc(menus.sortOrder)),
      db.select().from(categories).where(eq(categories.isActive, true)).orderBy(asc(categories.sortOrder)),
      // STRICT PRIVACY: Never expose providerName, providerId, or providerRatePer1000 publicly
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
      db.select().from(announcements).where(eq(announcements.isPublished, true)).orderBy(desc(announcements.createdAt)).limit(10),
      db.select().from(faqs).where(eq(faqs.isPublished, true)).orderBy(asc(faqs.sortOrder)),
      db.select().from(blogPosts).where(eq(blogPosts.isPublished, true)).orderBy(desc(blogPosts.publishedAt)),
      db.select().from(customPages).where(eq(customPages.isPublished, true)),
      db
        .select({ value: count() })
        .from(users)
        .where(and(eq(users.role, 'super_admin'), eq(users.email, activeOwnerEmail))),
      db.select({ value: count() }).from(users),
      db.select({ value: count() }).from(orders),
      db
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
        .orderBy(asc(paymentGateways.sortOrder)),
      db.select().from(bankAccounts).where(eq(bankAccounts.isActive, true)),
    ]);

    const settingsMap: Record<string, string> = {};
    for (const row of settingsRows) {
      if (row.key === 'owner_admin_email' || row.key.startsWith('db_config_')) continue;
      settingsMap[row.key] = row.value;
    }

    const authUserIsAdmin = req.authUser ? await isOwnerAdminUserAsync(req.authUser) : false;

    res.json({
      settings: settingsMap,
      themes: themeRows,
      activeTheme: themeRows.find((t) => t.isActive) ?? themeRows[0] ?? null,
      currencies: currencyRows,
      languages: languageRows,
      menus: menuRows,
      categories: categoryRows,
      services: serviceRows,
      announcements: announcementRows,
      faqs: faqRows,
      blogPosts: blogRows,
      customPages: pageRows,
      paymentGateways: gatewayRows,
      bankAccounts: bankRows,
      stats: {
        totalUsers: userCountRows[0]?.value ?? 0,
        totalOrders: orderCountRows[0]?.value ?? 0,
        activeServices: serviceRows.length,
      },
      hasSuperAdmin: (adminCountRows[0]?.value ?? 0) > 0,
      authenticatedUser: req.authUser
        ? {
            id: req.authUser.id,
            username: req.authUser.username,
            email: req.authUser.email,
            fullName: req.authUser.fullName,
            role: authUserIsAdmin ? 'super_admin' : 'user',
            balance: req.authUser.balance,
            spent: req.authUser.spent,
            discountRate: req.authUser.discountRate,
            currencyCode: req.authUser.currencyCode,
            languageCode: req.authUser.languageCode,
            timezone: req.authUser.timezone,
            phone: req.authUser.phone,
            avatarUrl: req.authUser.avatarUrl,
            themePreference: req.authUser.themePreference || 'light',
            liquidGlass: Boolean(req.authUser.liquidGlass),
            emailVerified: req.authUser.emailVerified,
            smsVerified: req.authUser.smsVerified,
            twoFactorEnabled: req.authUser.twoFactorEnabled,
            referralCode: req.authUser.referralCode,
            referralEarnings: req.authUser.referralEarnings,
            apiKeyPreview: req.authUser.apiKeyPreview,
          }
        : null,
    });
  } catch (error) {
    console.error('Bootstrap error:', error);
    res.status(500).json({ error: 'Failed to load platform configuration.' });
  }
});

publicRouter.post('/auth/register', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`reg:${ip}`, 10, 60000)) {
      res.status(429).json({ error: 'Too many registration attempts. Please try again in a minute.' });
      return;
    }

    const { username, email, password, fullName, referralCode, phone, captchaId, captchaAnswer } = req.body as Record<
      string,
      string | undefined
    >;

    const captchaErr = await verifyCaptchaIfRequired(captchaId, captchaAnswer);
    if (captchaErr) {
      res.status(400).json({ error: captchaErr });
      return;
    }

    const cleanEmail = (email ?? '').trim().toLowerCase();
    const cleanUsername = (username ?? '').trim().replace(/[^a-zA-Z0-9_]/g, '');
    if (!cleanEmail || !cleanEmail.includes('@') || cleanUsername.length < 3 || !password || password.length < 8) {
      res.status(400).json({ error: 'Valid email, username (min 3 chars), and password (min 8 chars) are required.' });
      return;
    }

    const existingEmail = await db.select({ id: users.id }).from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (existingEmail[0]) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }
    const existingUsername = await db.select({ id: users.id }).from(users).where(eq(users.username, cleanUsername)).limit(1);
    if (existingUsername[0]) {
      res.status(409).json({ error: 'This username is already taken.' });
      return;
    }

    let referredById: number | null = null;
    if (referralCode && referralCode.trim()) {
      const refOwner = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.referralCode, referralCode.trim().toUpperCase()))
        .limit(1);
      if (refOwner[0]) {
        referredById = refOwner[0].id;
      }
    }

    const passwordHash = await hashPassword(password);
    const [created] = await db
      .insert(users)
      .values({
        username: cleanUsername,
        email: cleanEmail,
        fullName: (fullName ?? cleanUsername).trim(),
        phone: (phone ?? '').trim().slice(0, 32),
        passwordHash,
        role: 'user',
        status: 'active',
        balance: '0.0000',
        referralCode: generateReferralCode(cleanUsername),
        referredById,
        lastLoginAt: new Date(),
      })
      .returning();

    if (referredById) {
      const rateRow = await db.select().from(settings).where(eq(settings.key, 'referral_commission_rate')).limit(1);
      await db
        .insert(referrals)
        .values({
          referrerId: referredById,
          referredUserId: created.id,
          commissionRate: rateRow[0]?.value ?? '10.00',
        })
        .onConflictDoNothing();
    }

    const rawToken = generateOpaqueToken('vsess_');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await db.insert(sessions).values({
      userId: created.id,
      tokenHash: hashToken(rawToken),
      ipAddress: ip,
      userAgent: req.headers['user-agent']?.slice(0, 200) ?? '',
      expiresAt,
    });

    await recordLoginEvent(created.id, req, 'register', 'success');

    await db.insert(activityLogs).values({
      userId: created.id,
      action: 'user_registered',
      entityType: 'user',
      entityId: String(created.id),
      ipAddress: ip,
      details: `Registered account ${created.username}`,
    });

    res.status(201).json({
      token: rawToken,
      user: {
        id: created.id,
        username: created.username,
        email: created.email,
        fullName: created.fullName,
        role: created.role,
        balance: created.balance,
        referralCode: created.referralCode,
      },
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

publicRouter.post('/auth/login', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`login:${ip}`, 15, 60000)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }

    const { identifier, password, captchaId, captchaAnswer, rememberMe } = req.body as {
      identifier?: string;
      password?: string;
      captchaId?: string;
      captchaAnswer?: string;
      rememberMe?: boolean;
    };

    const captchaErr = await verifyCaptchaIfRequired(captchaId, captchaAnswer);
    if (captchaErr) {
      res.status(400).json({ error: captchaErr });
      return;
    }

    const clean = (identifier ?? '').trim().toLowerCase();
    if (!clean || !password) {
      res.status(400).json({ error: 'Email/username and password are required.' });
      return;
    }

    const userRows = clean.includes('@')
      ? await db.select().from(users).where(eq(users.email, clean)).limit(1)
      : await db.select().from(users).where(eq(users.username, (identifier ?? '').trim())).limit(1);

    const user = userRows[0];
    if (!user || !user.passwordHash) {
      await db.insert(securityLogs).values({
        eventType: 'failed_login',
        severity: 'warning',
        ipAddress: ip,
        userAgent: req.headers['user-agent']?.slice(0, 200) ?? '',
        details: `Failed login attempt for ${clean}`,
      });
      res.status(401).json({ error: 'Invalid credentials or account uses Google Sign-In.' });
      return;
    }

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) {
      await recordLoginEvent(user.id, req, 'password', 'blocked');
      await db.insert(securityLogs).values({
        userId: user.id,
        eventType: 'failed_login',
        severity: 'warning',
        ipAddress: ip,
        userAgent: req.headers['user-agent']?.slice(0, 200) ?? '',
        details: `Wrong password for ${user.email}`,
      });
      res.status(401).json({ error: 'Invalid email/username or password.' });
      return;
    }

    if (user.status === 'banned') {
      await recordLoginEvent(user.id, req, 'password', 'blocked');
      res.status(403).json({ error: 'Your account has been suspended by an administrator.' });
      return;
    }

    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));

    const rawToken = generateOpaqueToken('vsess_');
    const ttlDays = rememberMe ? 30 : 7;
    const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);
    await db.insert(sessions).values({
      userId: user.id,
      tokenHash: hashToken(rawToken),
      ipAddress: ip,
      userAgent: req.headers['user-agent']?.slice(0, 200) ?? '',
      expiresAt,
    });

    await recordLoginEvent(user.id, req, 'password', 'success');

    await db.insert(securityLogs).values({
      userId: user.id,
      eventType: 'login_success',
      severity: 'info',
      ipAddress: ip,
      userAgent: req.headers['user-agent']?.slice(0, 200) ?? '',
      details: `Password login for ${user.username}`,
    });

    const isOwner = await isOwnerAdminUserAsync(user);

    res.json({
      token: rawToken,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        fullName: user.fullName,
        role: isOwner ? 'super_admin' : 'user',
        balance: user.balance,
        referralCode: user.referralCode,
        themePreference: user.themePreference || 'light',
        liquidGlass: Boolean(user.liquidGlass),
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed.' });
  }
});

publicRouter.post('/auth/claim-admin', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`claim:${ip}`, 5, 60000)) {
      res.status(429).json({ error: 'Too many attempts.' });
      return;
    }

    const activeOwnerEmail = await getOwnerAdminEmail();
    const adminCount = await db
      .select({ value: count() })
      .from(users)
      .where(and(eq(users.role, 'super_admin'), eq(users.email, activeOwnerEmail)));
    if ((adminCount[0]?.value ?? 0) > 0) {
      res.status(403).json({ error: 'Owner administrator account is already configured.' });
      return;
    }

    const { username, email, password, fullName } = req.body as Record<string, string | undefined>;
    const cleanEmail = (email ?? '').trim().toLowerCase();
    const cleanUsername = (username ?? '').trim().replace(/[^a-zA-Z0-9_]/g, '');
    if (cleanEmail !== activeOwnerEmail) {
      res.status(403).json({ error: `Administrator access is reserved exclusively for ${activeOwnerEmail}.` });
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@') || cleanUsername.length < 3 || !password || password.length < 8) {
      res.status(400).json({ error: 'Valid owner email, username, and strong password (min 8 chars) are required.' });
      return;
    }

    const existingOwnerRows = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    let created: typeof users.$inferSelect;
    if (existingOwnerRows[0]) {
      const existingOwner = existingOwnerRows[0];
      if (!existingOwner.passwordHash || !(await verifyPassword(password, existingOwner.passwordHash))) {
        res.status(401).json({ error: 'An account for the owner email already exists. Enter its current password to promote to Owner Admin.' });
        return;
      }
      const [promoted] = await db
        .update(users)
        .set({
          role: 'super_admin',
          emailVerified: true,
          status: 'active',
          lastLoginAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(users.id, existingOwner.id))
        .returning();
      created = promoted;
    } else {
      const passwordHash = await hashPassword(password);
      const [inserted] = await db
        .insert(users)
        .values({
          username: cleanUsername,
          email: cleanEmail,
          fullName: (fullName ?? 'Platform Owner').trim(),
          passwordHash,
          role: 'super_admin',
          status: 'active',
          balance: '0.0000',
          referralCode: generateReferralCode(cleanUsername),
          emailVerified: true,
          lastLoginAt: new Date(),
        })
        .returning();
      created = inserted;
    }

    const rawToken = generateOpaqueToken('vsess_');
    await db.insert(sessions).values({
      userId: created.id,
      tokenHash: hashToken(rawToken),
      ipAddress: ip,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });

    await recordLoginEvent(created.id, req, 'admin_claim', 'success');

    await db.insert(securityLogs).values({
      userId: created.id,
      eventType: 'initial_admin_claimed',
      severity: 'info',
      ipAddress: ip,
      details: `Super administrator account claimed by ${created.email}`,
    });

    res.status(201).json({
      token: rawToken,
      user: {
        id: created.id,
        username: created.username,
        email: created.email,
        fullName: created.fullName,
        role: created.role,
        balance: created.balance,
      },
    });
  } catch (error) {
    console.error('Admin claim error:', error);
    res.status(500).json({ error: 'Failed to initialize administrator account.' });
  }
});

publicRouter.post('/auth/forgot-password', async (req, res) => {
  try {
    await ensureDatabaseSeeded();
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(`forgot:${ip}`, 5, 60000)) {
      res.status(429).json({ error: 'Please wait before requesting another password reset.' });
      return;
    }

    const { email } = req.body as { email?: string };
    const cleanEmail = (email ?? '').trim().toLowerCase();
    if (!cleanEmail) {
      res.status(400).json({ error: 'Email address is required.' });
      return;
    }

    const userRows = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (!userRows[0]) {
      res.json({ message: 'If an account matches that email, a password reset code has been generated.' });
      return;
    }

    const resetCode = generateOpaqueToken('rst_').slice(0, 20);
    await db.insert(passwordResets).values({
      userId: userRows[0].id,
      tokenHash: hashToken(resetCode),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
    });

    await db.insert(securityLogs).values({
      userId: userRows[0].id,
      eventType: 'password_reset_requested',
      severity: 'info',
      ipAddress: ip,
      details: `Reset requested for ${cleanEmail}`,
    });

    const hasSmtp = Boolean(process.env['SMTP_HOST']);
    res.json({
      message: hasSmtp
        ? 'Password reset instructions have been sent to your email.'
        : 'SMTP is not configured in environment. Use the generated reset token below (valid 15 minutes).',
      previewResetToken: hasSmtp ? undefined : resetCode,
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

publicRouter.post('/auth/reset-password', async (req, res) => {
  try {
    const { token, newPassword } = req.body as { token?: string; newPassword?: string };
    if (!token || !newPassword || newPassword.length < 8) {
      res.status(400).json({ error: 'Valid reset token and new password (min 8 chars) are required.' });
      return;
    }

    const tokenHash = hashToken(token.trim());
    const resetRows = await db.select().from(passwordResets).where(eq(passwordResets.tokenHash, tokenHash)).limit(1);
    const resetRow = resetRows[0];
    if (!resetRow || resetRow.usedAt || resetRow.expiresAt < new Date()) {
      res.status(400).json({ error: 'Reset token is invalid or expired.' });
      return;
    }

    const newHash = await hashPassword(newPassword);
    await db.update(users).set({ passwordHash: newHash, updatedAt: new Date() }).where(eq(users.id, resetRow.userId));
    await db.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.id, resetRow.id));
    await db.delete(sessions).where(eq(sessions.userId, resetRow.userId));

    await db.insert(securityLogs).values({
      userId: resetRow.userId,
      eventType: 'password_reset_completed',
      severity: 'info',
      ipAddress: req.ip || 'unknown',
      details: 'Password updated via reset token',
    });

    res.json({ message: 'Password updated successfully. You may now sign in.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Failed to reset password.' });
  }
});

publicRouter.post('/auth/logout', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer vsess_')) {
    const token = authHeader.slice('Bearer '.length).trim();
    await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  }
  res.json({ ok: true });
});

// Verified automatic payment gateway webhook endpoint (HMAC-SHA256 signed + idempotent)
publicRouter.post('/payments/webhook/:code', async (req, res) => {
  try {
    const code = String(req.params.code ?? '').trim().toLowerCase();
    if (!code) {
      res.status(400).json({ error: 'Gateway code is required.' });
      return;
    }

    const gwRows = await db.select().from(paymentGateways).where(eq(paymentGateways.code, code)).limit(1);
    const gw = gwRows[0];
    if (!gw || !gw.isActive) {
      res.status(404).json({ error: 'Payment gateway not found or inactive.' });
      return;
    }
    if (gw.type !== 'automatic') {
      res.status(403).json({ error: 'Automatic webhook settlement is disabled for manual gateways.' });
      return;
    }

    const cfg = (gw.configJson ?? {}) as Record<string, unknown>;
    const webhookSecret = typeof cfg['webhookSecret'] === 'string' ? cfg['webhookSecret'].trim() : '';
    if (!webhookSecret) {
      res.status(503).json({ error: 'Gateway webhook secret is not configured.' });
      return;
    }

    const signature = String(
      req.headers['x-webhook-signature'] ??
        req.headers['x-signature'] ??
        req.headers['stripe-signature'] ??
        '',
    );
    const rawBody = (req as unknown as { rawBody?: Buffer }).rawBody ?? JSON.stringify(req.body ?? {});
    if (!verifyHmacSha256(rawBody, webhookSecret, signature)) {
      res.status(401).json({ error: 'Invalid webhook HMAC signature.' });
      return;
    }

    const bodyObj = (req.body ?? {}) as Record<string, unknown>;
    const meta = bodyObj['metadata'] && typeof bodyObj['metadata'] === 'object' ? (bodyObj['metadata'] as Record<string, unknown>) : {};
    const referenceCode = String(bodyObj['referenceCode'] ?? bodyObj['reference_id'] ?? meta['referenceCode'] ?? '').trim();
    const externalTxnId = String(bodyObj['externalTxnId'] ?? bodyObj['transaction_id'] ?? bodyObj['invoice_id'] ?? '').trim();
    const status = String(bodyObj['status'] ?? '').trim();

    if (!referenceCode) {
      res.status(400).json({ error: 'referenceCode is required.' });
      return;
    }
    if (status && !['paid', 'completed', 'succeeded', 'success'].includes(status.toLowerCase())) {
      res.json({ ignored: true, reason: `Status ${status} does not trigger settlement.` });
      return;
    }

    if (externalTxnId && (await isExternalTxnAlreadySettled(gw.code, externalTxnId))) {
      res.json({ ok: true, alreadySettled: true, referenceCode });
      return;
    }

    const depRows = await db
      .select()
      .from(deposits)
      .where(and(eq(deposits.referenceCode, referenceCode), eq(deposits.gatewayId, gw.id)))
      .limit(1);
    const dep = depRows[0];
    if (!dep) {
      res.status(404).json({ error: 'Matching pending deposit reference not found.' });
      return;
    }
    if (dep.status === 'completed') {
      res.json({ ok: true, alreadySettled: true, referenceCode: dep.referenceCode });
      return;
    }

    const settled = await settleDepositTransactional(dep.id, null, externalTxnId ? externalTxnId.slice(0, 120) : undefined);
    res.json({ ok: true, depositId: settled.id, referenceCode: settled.referenceCode, status: settled.status });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Webhook processing failed.' });
  }
});

// Server-to-server callback verification (never trusts browser redirect parameters alone)
publicRouter.post('/payments/verify-callback/:code', async (req, res) => {
  try {
    const code = String(req.params.code ?? '').trim().toLowerCase();
    const { referenceCode, invoiceId, externalTxnId } = (req.body ?? {}) as {
      referenceCode?: string;
      invoiceId?: string;
      externalTxnId?: string;
    };
    const cleanRef = String(referenceCode ?? '').trim();
    if (!code || !cleanRef) {
      res.status(400).json({ error: 'Gateway code and referenceCode are required.' });
      return;
    }

    const gwRows = await db.select().from(paymentGateways).where(eq(paymentGateways.code, code)).limit(1);
    const gw = gwRows[0];
    if (!gw || !gw.isActive || gw.type !== 'automatic') {
      res.status(404).json({ error: 'Automatic payment gateway not found or inactive.' });
      return;
    }

    const depRows = await db
      .select()
      .from(deposits)
      .where(and(eq(deposits.referenceCode, cleanRef), eq(deposits.gatewayId, gw.id)))
      .limit(1);
    const dep = depRows[0];
    if (!dep) {
      res.status(404).json({ error: 'Deposit reference not found.' });
      return;
    }
    if (dep.status === 'completed') {
      res.json({ ok: true, verified: true, alreadySettled: true, referenceCode: dep.referenceCode });
      return;
    }

    const verifyRes = await verifyGatewayPayment({
      gateway: gw,
      referenceCode: dep.referenceCode,
      invoiceId,
      externalTxnId,
      expectedAmount: Number(dep.amount),
    });

    if (!verifyRes.verified) {
      res.status(402).json({ ok: false, verified: false, error: verifyRes.reason || 'Payment not verified yet.' });
      return;
    }

    const settled = await settleDepositTransactional(dep.id, null, verifyRes.externalTxnId);
    res.json({ ok: true, verified: true, depositId: settled.id, referenceCode: settled.referenceCode, status: settled.status });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Callback verification failed.' });
  }
});
