import { and, eq, gt, isNull } from 'drizzle-orm';
import type { AmazooDb } from '@/db';
import {
  carts,
  cartItems,
  passwordResetTokens,
  permissions,
  rolePermissions,
  roles,
  sessions,
  userRoles,
  users,
} from '@/db/schema';
import { hashPassword, verifyPassword } from '@/lib/security/password';
import { generateSecureToken, hashToken } from '@/lib/security/crypto';
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationError } from '../errors';
import { writeAuditLog } from './audit.service';
import { createNotificationAndEmit } from './realtime.service';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  status: string;
  roles: string[];
  permissions: string[];
  preferences: Record<string, unknown>;
}

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

export async function loadUserWithRbac(
  db: AmazooDb,
  userId: string
): Promise<AuthenticatedUser | null> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return null;

  const userRoleRows = await db
    .select({
      roleId: roles.id,
      roleCode: roles.code,
    })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(eq(userRoles.userId, user.id));

  const roleCodes = userRoleRows.map((r) => r.roleCode);
  const permSet = new Set<string>();

  for (const r of userRoleRows) {
    const perms = await db
      .select({ code: permissions.code })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, r.roleId));
    for (const p of perms) {
      permSet.add(p.code);
    }
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone,
    status: user.status,
    roles: roleCodes,
    permissions: Array.from(permSet),
    preferences: user.preferences ?? {},
  };
}

/**
 * Merges items from a guest shopping cart into the authenticated user's cart on login/registration.
 */
export async function mergeGuestCartIntoUserCart(
  db: AmazooDb,
  guestToken: string | null | undefined,
  userId: string
): Promise<void> {
  if (!guestToken) return;
  const [guestCart] = await db
    .select()
    .from(carts)
    .where(eq(carts.guestToken, guestToken))
    .limit(1);
  if (!guestCart) return;

  const guestItems = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.cartId, guestCart.id));

  let [userCart] = await db
    .select()
    .from(carts)
    .where(eq(carts.userId, userId))
    .limit(1);

  if (!userCart) {
    // Reassign guest cart directly to user
    await db
      .update(carts)
      .set({ userId, guestToken: null, updatedAt: new Date() })
      .where(eq(carts.id, guestCart.id));
    return;
  }

  for (const item of guestItems) {
    const [existing] = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.cartId, userCart.id), eq(cartItems.variantId, item.variantId)))
      .limit(1);
    if (existing) {
      await db
        .update(cartItems)
        .set({
          quantity: existing.quantity + item.quantity,
          updatedAt: new Date(),
        })
        .where(eq(cartItems.id, existing.id));
    } else {
      await db.insert(cartItems).values({
        cartId: userCart.id,
        productId: item.productId,
        variantId: item.variantId,
        skuId: item.skuId,
        quantity: item.quantity,
      });
    }
  }

  if (guestCart.promoCode && !userCart.promoCode) {
    await db
      .update(carts)
      .set({ promoCode: guestCart.promoCode, updatedAt: new Date() })
      .where(eq(carts.id, userCart.id));
  }

  await db.delete(carts).where(eq(carts.id, guestCart.id));
}

export async function createUserSession(
  db: AmazooDb,
  userId: string,
  meta: { ipAddress?: string | null; userAgent?: string | null } = {}
) {
  const rawToken = generateSecureToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  const [session] = await db
    .insert(sessions)
    .values({
      userId,
      tokenHash,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      expiresAt,
    })
    .returning();

  await db
    .update(users)
    .set({ lastLoginAt: new Date(), updatedAt: new Date() })
    .where(eq(users.id, userId));

  return { rawToken, session };
}

export async function registerCustomer(
  db: AmazooDb,
  input: {
    name: string;
    email: string;
    phone?: string;
    password: string;
    guestToken?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
  }
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (existing) {
    throw new ConflictError('An account with this email already exists.');
  }

  const passwordHash = await hashPassword(input.password);

  const [createdUser] = await db
    .insert(users)
    .values({
      name: input.name.trim(),
      email: normalizedEmail,
      phone: input.phone?.trim() || null,
      passwordHash,
      status: 'ACTIVE',
      preferences: { deliveryLocation: 'Ho Chi Minh City, VN', currency: 'USD' },
    })
    .returning();

  const [customerRole] = await db
    .select()
    .from(roles)
    .where(eq(roles.code, 'CUSTOMER'))
    .limit(1);

  if (customerRole) {
    await db
      .insert(userRoles)
      .values({ userId: createdUser.id, roleId: customerRole.id })
      .onConflictDoNothing();
  }

  await mergeGuestCartIntoUserCart(db, input.guestToken, createdUser.id);
  const { rawToken, session } = await createUserSession(db, createdUser.id, {
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  await createNotificationAndEmit(db, {
    audience: 'ADMIN',
    type: 'CUSTOMER_REGISTERED',
    title: 'New Customer Registered',
    body: `${createdUser.name} (${createdUser.email}) joined Amazoo.`,
    linkUrl: '/admin/customers',
    metadata: { userId: createdUser.id, email: createdUser.email },
  });

  const authUser = await loadUserWithRbac(db, createdUser.id);
  return { user: authUser!, sessionToken: rawToken, expiresAt: session.expiresAt };
}

export async function loginUser(
  db: AmazooDb,
  input: {
    email: string;
    password: string;
    guestToken?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
  }
) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);

  if (!user) {
    throw new UnauthorizedError('Invalid email or password.');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password.');
  }

  if (user.status !== 'ACTIVE') {
    throw new ForbiddenError('This account has been suspended or archived.');
  }

  await mergeGuestCartIntoUserCart(db, input.guestToken, user.id);
  const { rawToken, session } = await createUserSession(db, user.id, {
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });

  const authUser = await loadUserWithRbac(db, user.id);
  if (!authUser) {
    throw new UnauthorizedError('Account could not be loaded.');
  }

  if (authUser.roles.some((r) => r !== 'CUSTOMER')) {
    await writeAuditLog(db, {
      actorUserId: authUser.id,
      actorEmail: authUser.email,
      actorRole: authUser.roles[0] || 'STAFF',
      action: 'AUTH_STAFF_LOGIN',
      entityType: 'user',
      entityId: authUser.id,
      ipAddress: input.ipAddress ?? null,
    });
  }

  return { user: authUser, sessionToken: rawToken, expiresAt: session.expiresAt };
}

export async function getUserBySessionToken(
  db: AmazooDb,
  rawToken: string | undefined | null
): Promise<{ user: AuthenticatedUser; sessionId: string } | null> {
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const [sess] = await db
    .select()
    .from(sessions)
    .where(
      and(
        eq(sessions.tokenHash, tokenHash),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!sess) return null;
  const user = await loadUserWithRbac(db, sess.userId);
  if (!user || user.status !== 'ACTIVE') return null;
  return { user, sessionId: sess.id };
}

export async function revokeSessionByToken(db: AmazooDb, rawToken: string | undefined | null) {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(eq(sessions.tokenHash, tokenHash));
}

export async function changeUserPassword(
  db: AmazooDb,
  userId: string,
  currentPassword: string,
  newPassword: string
) {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) throw new NotFoundError('User not found.');
  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    throw new ValidationError('Current password is incorrect.');
  }
  const newHash = await hashPassword(newPassword);
  await db
    .update(users)
    .set({ passwordHash: newHash, updatedAt: new Date() })
    .where(eq(users.id, userId));
}

export async function requestPasswordReset(db: AmazooDb, email: string) {
  const normalizedEmail = email.trim().toLowerCase();
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, normalizedEmail))
    .limit(1);
  if (!user) return { issued: true, devResetToken: null };

  const rawToken = generateSecureToken(24);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

  await db.insert(passwordResetTokens).values({
    userId: user.id,
    tokenHash,
    expiresAt,
  });

  return { issued: true, devResetToken: rawToken };
}

export async function resetPasswordWithToken(
  db: AmazooDb,
  rawToken: string,
  newPassword: string
) {
  const tokenHash = hashToken(rawToken);
  const [record] = await db
    .select()
    .from(passwordResetTokens)
    .where(
      and(
        eq(passwordResetTokens.tokenHash, tokenHash),
        isNull(passwordResetTokens.usedAt),
        gt(passwordResetTokens.expiresAt, new Date())
      )
    )
    .limit(1);

  if (!record) {
    throw new ValidationError('Reset token is invalid or has expired.');
  }

  const newHash = await hashPassword(newPassword);
  await db
    .update(users)
    .set({ passwordHash: newHash, updatedAt: new Date() })
    .where(eq(users.id, record.userId));

  await db
    .update(passwordResetTokens)
    .set({ usedAt: new Date() })
    .where(eq(passwordResetTokens.id, record.id));
}

/* ------------------------------------------------------------------ admin
   Accounts created or recovered by staff. The admin never chooses or sees a
   password: they get a one-time link (24 h) to hand to the person. */

export function setPasswordUrl(rawToken: string) {
  const base = (process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '');
  return `${base}/forgot-password?token=${encodeURIComponent(rawToken)}`;
}

export async function issuePasswordLink(db: AmazooDb, userId: string) {
  const rawToken = generateSecureToken(24);
  await db.insert(passwordResetTokens).values({
    userId,
    tokenHash: hashToken(rawToken),
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  return { url: setPasswordUrl(rawToken), expiresInHours: 24 };
}

export async function createCustomerByAdmin(db: AmazooDb, input: { name: string; email: string; phone?: string }) {
  const normalizedEmail = input.email.trim().toLowerCase();
  const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, normalizedEmail)).limit(1);
  if (existing) throw new ConflictError('An account with this email already exists.');
  const [created] = await db
    .insert(users)
    .values({
      name: input.name.trim(),
      email: normalizedEmail,
      phone: input.phone?.trim() || null,
      // Unusable until the person sets their own password with the link.
      passwordHash: await hashPassword(generateSecureToken(32)),
      status: 'ACTIVE',
      preferences: { deliveryLocation: 'Ho Chi Minh City, VN', currency: 'USD' },
    })
    .returning();
  const [customerRole] = await db.select().from(roles).where(eq(roles.code, 'CUSTOMER')).limit(1);
  if (customerRole) await db.insert(userRoles).values({ userId: created.id, roleId: customerRole.id }).onConflictDoNothing();
  return { id: created.id, ...(await issuePasswordLink(db, created.id)) };
}

export async function revokeAllSessions(db: AmazooDb, userId: string) {
  const out = await db.delete(sessions).where(eq(sessions.userId, userId)).returning();
  return { revoked: out.length };
}
