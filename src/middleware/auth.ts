import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { loginHistory, sessions, settings, users } from '../db/schema.ts';
import { ensureDatabaseSeeded } from '../db/seed.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { generateReferralCode, hashToken } from '../lib/security.ts';

export type DbUser = typeof users.$inferSelect;

export interface AuthRequest extends Request {
  authUser?: DbUser;
  authMethod?: 'firebase' | 'session';
}

export const OWNER_ADMIN_EMAIL = (process.env.OWNER_ADMIN_EMAIL || 'mkfotyou@gmail.com').trim().toLowerCase();
const recentGoogleLoginLog = new Map<number, number>();
let cachedOwnerEmail: { value: string; expiresAt: number } | null = null;

export function invalidateOwnerEmailCache() {
  cachedOwnerEmail = null;
}

export async function getOwnerAdminEmail(): Promise<string> {
  const now = Date.now();
  if (cachedOwnerEmail && cachedOwnerEmail.expiresAt > now) {
    return cachedOwnerEmail.value;
  }
  try {
    const rows = await db.select().from(settings).where(eq(settings.key, 'owner_admin_email')).limit(1);
    const email = (rows[0]?.value || OWNER_ADMIN_EMAIL).trim().toLowerCase();
    cachedOwnerEmail = { value: email || OWNER_ADMIN_EMAIL, expiresAt: now + 30_000 };
    return cachedOwnerEmail.value;
  } catch {
    return OWNER_ADMIN_EMAIL;
  }
}

export function isOwnerAdminUser(user?: Pick<DbUser, 'email' | 'role'> | null, activeOwnerEmail?: string): boolean {
  const targetEmail = (activeOwnerEmail || cachedOwnerEmail?.value || OWNER_ADMIN_EMAIL).trim().toLowerCase();
  return Boolean(user && user.role === 'super_admin' && user.email.trim().toLowerCase() === targetEmail);
}

export async function isOwnerAdminUserAsync(user?: Pick<DbUser, 'email' | 'role'> | null): Promise<boolean> {
  if (!user || user.role !== 'super_admin') return false;
  const ownerEmail = await getOwnerAdminEmail();
  return user.email.trim().toLowerCase() === ownerEmail;
}

export async function recordLoginEvent(userId: number, req: Request, method: string, status = 'success') {
  try {
    await db.insert(loginHistory).values({
      userId,
      ipAddress: (req.ip || 'unknown').slice(0, 64),
      userAgent: (req.headers['user-agent'] || '').slice(0, 220),
      method,
      status,
    });
  } catch {
    // Non-blocking audit log
  }
}

async function upsertFirebaseUser(
  uid: string,
  email: string,
  name?: string,
  emailVerified = false,
  req?: Request,
): Promise<DbUser> {
  const activeOwnerEmail = await getOwnerAdminEmail();
  const existingByUid = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existingByUid[0]) {
    const now = Date.now();
    const lastLogged = recentGoogleLoginLog.get(existingByUid[0].id) ?? 0;
    if (req && now - lastLogged > 15 * 60 * 1000) {
      recentGoogleLoginLog.set(existingByUid[0].id, now);
      await recordLoginEvent(existingByUid[0].id, req, 'google', 'success');
    }
    const isOwner = existingByUid[0].email.trim().toLowerCase() === activeOwnerEmail;
    const enforcedRole = isOwner ? (emailVerified || existingByUid[0].emailVerified ? 'super_admin' : existingByUid[0].role) : 'user';
    const [updated] = await db
      .update(users)
      .set({
        role: enforcedRole,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
        emailVerified: emailVerified || existingByUid[0].emailVerified,
      })
      .where(eq(users.id, existingByUid[0].id))
      .returning();
    return updated;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existingByEmail = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existingByEmail[0]) {
    const isOwner = normalizedEmail === activeOwnerEmail && emailVerified;
    const [linked] = await db
      .update(users)
      .set({
        uid,
        emailVerified: emailVerified || existingByEmail[0].emailVerified,
        role: isOwner ? 'super_admin' : 'user',
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, existingByEmail[0].id))
      .returning();
    if (req) await recordLoginEvent(linked.id, req, 'google', 'success');
    return linked;
  }

  const isOwner = normalizedEmail === activeOwnerEmail && emailVerified;

  const baseUsername = (normalizedEmail.split('@')[0] || 'member').replace(/[^a-zA-Z0-9_]/g, '').slice(0, 18) || 'member';
  let candidateUsername = baseUsername;
  const existingUsername = await db.select({ id: users.id }).from(users).where(eq(users.username, candidateUsername)).limit(1);
  if (existingUsername[0]) {
    candidateUsername = `${baseUsername}_${Math.floor(1000 + Math.random() * 9000)}`;
  }

  const [created] = await db
    .insert(users)
    .values({
      uid,
      username: candidateUsername,
      email: normalizedEmail,
      fullName: name || candidateUsername,
      role: isOwner ? 'super_admin' : 'user',
      status: 'active',
      balance: '0.0000',
      referralCode: generateReferralCode(candidateUsername),
      emailVerified,
      lastLoginAt: new Date(),
    })
    .returning();

  if (req) await recordLoginEvent(created.id, req, 'google', 'success');
  return created;
}

export async function resolveUserFromRequest(req: Request): Promise<{ user: DbUser; method: 'firebase' | 'session' } | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) return null;

  if (token.startsWith('vsess_')) {
    const tokenHash = hashToken(token);
    const now = new Date();
    const rows = await db
      .select({ user: users, session: sessions })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
      .limit(1);
    if (!rows[0]) return null;
    return { user: rows[0].user, method: 'session' };
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = decoded.email ?? `${decoded.uid}@firebase.local`;
    const user = await upsertFirebaseUser(decoded.uid, email, decoded.name, Boolean(decoded.email_verified), req);
    return { user, method: 'firebase' };
  } catch {
    return null;
  }
}

export const requireAuth = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    await ensureDatabaseSeeded();
    const resolved = await resolveUserFromRequest(req);
    if (!resolved) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    if (resolved.user.status === 'banned') {
      res.status(403).json({ error: 'Account suspended. Contact support for assistance.' });
      return;
    }
    req.authUser = resolved.user;
    req.authMethod = resolved.method;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Authentication verification failed.' });
  }
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction): Promise<void> => {
  try {
    await ensureDatabaseSeeded();
    const resolved = await resolveUserFromRequest(req);
    if (resolved && resolved.user.status !== 'banned') {
      req.authUser = resolved.user;
      req.authMethod = resolved.method;
    }
  } catch {
    // Ignore optional auth failures
  }
  next();
};

export const requireAdmin = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  if (!req.authUser) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!(await isOwnerAdminUserAsync(req.authUser))) {
    res.status(403).json({ error: 'Administrator access is restricted strictly to the platform owner.' });
    return;
  }
  next();
};

export const requirePermission = (_permission: string) => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!(await isOwnerAdminUserAsync(req.authUser))) {
      res.status(403).json({ error: 'Administrator access is restricted strictly to the platform owner.' });
      return;
    }
    next();
  };
};
