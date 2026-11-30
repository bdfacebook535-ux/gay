import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response, type NextFunction } from 'express';
import { db } from './db.ts';
import { emitDbChange } from './realtime.ts';
import {
  generateToken,
  hashPassword,
  isValidBdPhone,
  isValidEmail,
  normalizeSafeUrl,
  rateLimit,
  resolveSafeUploadPath,
  signPayload,
  slugify,
  verifyPassword,
  verifySignedPayload,
} from './security.ts';
import type { OrderStatus, PaymentMethod, User } from '../src/types/shokh.ts';

interface AuthRequest extends Request {
  authUser?: User;
  authViaCookie?: boolean;
}

const SESSION_COOKIE_NAME = 'shokh_sid';

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function setSessionCookie(res: Response, token: string) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=604800; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearSessionCookie(res: Response) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function getUserWithRole(userId: number): User | null {
  const row = db
    .prepare(`
      SELECT u.id, u.name, u.email, u.phone, u.role_id, u.email_verified, u.is_active, u.created_at,
             r.name as role_name, r.slug as role_slug
      FROM users u
      JOIN roles r ON u.role_id = r.id
      WHERE u.id = ?
    `)
    .get(userId) as Record<string, unknown> | undefined;

  if (!row) return null;

  const perms = db
    .prepare(`
      SELECT p.code FROM permissions p
      JOIN role_permissions rp ON rp.permission_id = p.id
      WHERE rp.role_id = ?
    `)
    .all(Number(row.role_id)) as { code: string }[];

  return {
    id: Number(row.id),
    name: String(row.name),
    email: String(row.email),
    phone: row.phone ? String(row.phone) : null,
    roleId: Number(row.role_id),
    roleName: String(row.role_name),
    roleSlug: String(row.role_slug),
    permissions: perms.map((p) => p.code),
    emailVerified: Boolean(row.email_verified),
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at),
  };
}

function attachUser(req: AuthRequest, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  let token = '';
  let fromCookie = false;

  if (header && header.startsWith('Bearer ')) {
    token = header.slice(7).trim();
  } else {
    const cookies = parseCookies(req.headers.cookie);
    if (cookies[SESSION_COOKIE_NAME]) {
      token = cookies[SESSION_COOKIE_NAME].trim();
      fromCookie = true;
    }
  }

  if (token) {
    const session = db
      .prepare("SELECT user_id FROM sessions WHERE token = ? AND datetime(expires_at) > datetime('now')")
      .get(token) as { user_id: number } | undefined;
    if (session) {
      const user = getUserWithRole(session.user_id);
      if (user && user.isActive) {
        req.authUser = user;
        req.authViaCookie = fromCookie;
      }
    }
  }
  next();
}

function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    return res.status(401).json({ error: 'Authentication required. Please sign in.' });
  }
  next();
}

function requirePermission(perm: string) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.authUser.roleSlug !== 'super_admin' && !req.authUser.permissions.includes(perm)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action.' });
    }
    next();
  };
}

function logAdminAction(actor: User | undefined, action: string, entityType: string, entityId: string | number, details: unknown = {}) {
  db.prepare(
    'INSERT INTO admin_activity_logs (actor_user_id, actor_email, action, entity_type, entity_id, details_json) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(actor?.id ?? null, actor?.email ?? 'system', action, entityType, String(entityId), JSON.stringify(details));
}

function createSessionForUser(userId: number): string {
  const token = generateToken(32);
  db.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, datetime('now', '+7 days'))").run(token, userId);
  return token;
}

function hydrateProducts(rows: Record<string, unknown>[]) {
  if (rows.length === 0) return [];
  const allImgs = db.prepare('SELECT * FROM product_images ORDER BY sort_order ASC, id ASC').all() as Record<string, unknown>[];
  const allVars = db.prepare('SELECT * FROM product_variants ORDER BY id ASC').all() as Record<string, unknown>[];
  const revStats = db
    .prepare('SELECT product_id, AVG(rating) as avg_rating, COUNT(*) as cnt FROM reviews WHERE is_approved = 1 GROUP BY product_id')
    .all() as { product_id: number; avg_rating: number; cnt: number }[];

  const imgsByProd = new Map<number, unknown[]>();
  for (const img of allImgs) {
    const pid = Number(img.product_id);
    if (!imgsByProd.has(pid)) imgsByProd.set(pid, []);
    imgsByProd.get(pid)!.push({
      id: Number(img.id),
      productId: pid,
      url: String(img.url),
      alt: String(img.alt || ''),
      sortOrder: Number(img.sort_order),
    });
  }

  const varsByProd = new Map<number, { stock: number; list: unknown[] }>();
  for (const v of allVars) {
    const pid = Number(v.product_id);
    const stock = Number(v.stock_quantity || 0);
    if (!varsByProd.has(pid)) varsByProd.set(pid, { stock: 0, list: [] });
    const bucket = varsByProd.get(pid)!;
    bucket.stock += stock;
    bucket.list.push({
      id: Number(v.id),
      productId: pid,
      sku: String(v.sku),
      color: String(v.color),
      colorHex: String(v.color_hex),
      size: String(v.size),
      priceOverride: v.price_override !== null && v.price_override !== undefined ? Number(v.price_override) : null,
      stockQuantity: stock,
    });
  }

  const statByProd = new Map<number, { avg: number; cnt: number }>();
  for (const r of revStats) {
    statByProd.set(Number(r.product_id), { avg: Number((r.avg_rating || 0).toFixed(1)), cnt: Number(r.cnt) });
  }

  return rows.map((p) => {
    const id = Number(p.id);
    const reg = Number(p.regular_price);
    const sale = p.sale_price !== null && p.sale_price !== undefined ? Number(p.sale_price) : null;
    const discountPercent = sale !== null && reg > 0 ? Math.round(((reg - sale) / reg) * 100) : 0;
    const vInfo = varsByProd.get(id) || { stock: 0, list: [] };
    const rInfo = statByProd.get(id) || { avg: 4.8, cnt: 0 };
    return {
      id,
      name: String(p.name),
      nameBn: String(p.name_bn || ''),
      slug: String(p.slug),
      sku: String(p.sku),
      categoryId: Number(p.category_id),
      categoryName: p.category_name ? String(p.category_name) : undefined,
      categorySlug: p.category_slug ? String(p.category_slug) : undefined,
      brandId: p.brand_id ? Number(p.brand_id) : null,
      brandName: p.brand_name ? String(p.brand_name) : undefined,
      description: String(p.description),
      descriptionBn: String(p.description_bn || ''),
      regularPrice: reg,
      salePrice: sale,
      discountPercent,
      isFeatured: Boolean(p.is_featured),
      isBestSeller: Boolean(p.is_best_seller),
      isTrending: Boolean(p.is_trending),
      isNewArrival: Boolean(p.is_new_arrival),
      isActive: Boolean(p.is_active),
      tags: JSON.parse(String(p.tags_json || '[]')),
      specifications: JSON.parse(String(p.specifications_json || '[]')),
      shippingInfo: String(p.shipping_info),
      returnPolicy: String(p.return_policy),
      avgRating: rInfo.cnt > 0 ? rInfo.avg : 0,
      reviewCount: rInfo.cnt,
      totalStock: vInfo.stock,
      images: imgsByProd.get(id) || [],
      variants: vInfo.list,
      createdAt: String(p.created_at),
    };
  });
}

function hydrateOrders(orderRows: Record<string, unknown>[]) {
  if (orderRows.length === 0) return [];
  const allItems = db.prepare('SELECT * FROM order_items ORDER BY id ASC').all() as Record<string, unknown>[];
  const allHistory = db.prepare('SELECT * FROM order_status_history ORDER BY id ASC').all() as Record<string, unknown>[];

  const itemsByOrd = new Map<number, unknown[]>();
  for (const it of allItems) {
    const oid = Number(it.order_id);
    if (!itemsByOrd.has(oid)) itemsByOrd.set(oid, []);
    itemsByOrd.get(oid)!.push({
      id: Number(it.id),
      orderId: oid,
      productId: Number(it.product_id),
      variantId: it.variant_id ? Number(it.variant_id) : null,
      productName: String(it.product_name),
      variantLabel: String(it.variant_label || ''),
      sku: String(it.sku),
      unitPrice: Number(it.unit_price),
      quantity: Number(it.quantity),
      totalPrice: Number(it.total_price),
      imageUrl: String(it.image_url || ''),
    });
  }

  const histByOrd = new Map<number, unknown[]>();
  for (const h of allHistory) {
    const oid = Number(h.order_id);
    if (!histByOrd.has(oid)) histByOrd.set(oid, []);
    histByOrd.get(oid)!.push({
      id: Number(h.id),
      orderId: oid,
      status: String(h.status),
      note: String(h.note || ''),
      createdAt: String(h.created_at),
    });
  }

  return orderRows.map((o) => {
    const id = Number(o.id);
    return {
      id,
      orderNumber: String(o.order_number),
      userId: o.user_id ? Number(o.user_id) : null,
      customerName: String(o.customer_name),
      customerEmail: String(o.customer_email),
      customerPhone: String(o.customer_phone),
      country: String(o.country),
      division: String(o.division),
      district: String(o.district),
      area: String(o.area),
      fullAddress: String(o.full_address),
      postalCode: String(o.postal_code),
      shippingMethodName: String(o.shipping_method_name),
      shippingCharge: Number(o.shipping_charge),
      subtotal: Number(o.subtotal),
      discountAmount: Number(o.discount_amount),
      taxAmount: Number(o.tax_amount),
      totalAmount: Number(o.total_amount),
      couponCode: o.coupon_code ? String(o.coupon_code) : null,
      paymentMethod: String(o.payment_method) as PaymentMethod,
      paymentStatus: String(o.payment_status),
      orderStatus: String(o.order_status) as OrderStatus,
      trackingNumber: o.tracking_number ? String(o.tracking_number) : null,
      courierName: o.courier_name ? String(o.courier_name) : null,
      internalNotes: o.internal_notes ? String(o.internal_notes) : null,
      items: itemsByOrd.get(id) || [],
      history: histByOrd.get(id) || [],
      createdAt: String(o.created_at),
      updatedAt: String(o.updated_at),
    };
  });
}

function getStoreSettings() {
  const s = db.prepare('SELECT * FROM store_settings WHERE id = 1').get() as Record<string, unknown>;
  const parsedGateways = JSON.parse(String(s.payment_gateways_json || '{}')) as Record<string, unknown>;
  return {
    storeName: String(s.store_name),
    storeEmail: String(s.store_email),
    storePhone: String(s.store_phone),
    storeAddress: String(s.store_address),
    currency: String(s.currency),
    currencySymbol: String(s.currency_symbol),
    taxRate: Number(s.tax_rate),
    freeShippingThreshold: Number(s.free_shipping_threshold),
    announcementText: String(s.announcement_text),
    announcementTextBn: String(s.announcement_text_bn),
    seoTitle: String(s.seo_title),
    seoDescription: String(s.seo_description),
    socialLinks: JSON.parse(String(s.social_links_json)),
    paymentGateways: {
      codEnabled: parsedGateways.codEnabled !== false,
      whatsappEnabled: parsedGateways.whatsappEnabled !== false,
      bkashEnabled: parsedGateways.bkashEnabled !== false,
      nagadEnabled: parsedGateways.nagadEnabled !== false,
      sslcommerzEnabled: parsedGateways.sslcommerzEnabled !== false,
      cardEnabled: parsedGateways.cardEnabled !== false,
    },
    notificationsEnabled: Boolean(s.notifications_enabled),
  };
}

export function createApiRouter() {
  const router = express.Router();
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });
  router.use(attachUser);
  router.use((req: AuthRequest, res: Response, next: NextFunction) => {
    const isMutation = req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE';
    if (isMutation && req.authViaCookie) {
      if (req.headers['x-requested-with'] !== 'XMLHttpRequest') {
        return res.status(403).json({ error: 'Missing request verification header.' });
      }
      const origin = req.headers.origin;
      if (origin) {
        const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
        try {
          if (expectedHost && new URL(origin).host !== expectedHost) {
            return res.status(403).json({ error: 'Cross-origin request rejected.' });
          }
        } catch {
          return res.status(403).json({ error: 'Invalid request origin.' });
        }
      }
    }
    next();
  });

  // ---------------------------------------------------------
  // AUTH & ADMIN BOOTSTRAP CLAIM
  // ---------------------------------------------------------
  router.get('/auth/admin-status', (_req, res) => {
    const adminRow = db
      .prepare(`
        SELECT COUNT(*) as cnt FROM users u
        JOIN roles r ON u.role_id = r.id
        WHERE r.slug IN ('super_admin', 'admin')
      `)
      .get() as { cnt: number };
    const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    res.json({
      hasAdmin: adminRow.cnt > 0,
      requiresInitialClaim: !envPasscodeConfigured && adminRow.cnt === 0,
      envPasscodeConfigured,
    });
  });

  router.post('/auth/claim-admin', rateLimit(10, 60_000), (req, res) => {
    const envPasscodeConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
    const adminCount = (
      db
        .prepare("SELECT COUNT(*) as cnt FROM users u JOIN roles r ON u.role_id = r.id WHERE r.slug IN ('super_admin', 'admin')")
        .get() as { cnt: number }
    ).cnt;

    if (envPasscodeConfigured || adminCount > 0) {
      return res.status(403).json({ error: 'Admin setup has already been claimed or is managed by server environment passcode.' });
    }

    const { name, username, email, password, phone } = req.body || {};
    if (!name || typeof name !== 'string' || name.trim().length < 2) {
      return res.status(400).json({ error: 'Valid full name is required.' });
    }
    const cleanUsername = username ? String(username).trim().toLowerCase() : 'admin';
    if (!/^[a-z0-9._-]{2,40}$/.test(cleanUsername)) {
      return res.status(400).json({ error: 'Username must be 2-40 alphanumeric characters.' });
    }
    if (!email || !isValidEmail(String(email))) {
      return res.status(400).json({ error: 'Valid email address is required.' });
    }
    if (!password || typeof password !== 'string' || password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters.' });
    }

    const superRole = db.prepare("SELECT id FROM roles WHERE slug = 'super_admin'").get() as { id: number };
    const cleanEmail = String(email).trim().toLowerCase();
    const passwordHash = hashPassword(password);

    const existing = db.prepare('SELECT id FROM users WHERE email = ? OR LOWER(username) = ?').get(cleanEmail, cleanUsername) as { id: number } | undefined;
    let userId: number;
    if (existing) {
      db.prepare("UPDATE users SET name = ?, username = ?, email = ?, phone = ?, password_hash = ?, role_id = ?, email_verified = 1, is_active = 1, updated_at = datetime('now') WHERE id = ?").run(
        name.trim(),
        cleanUsername,
        cleanEmail,
        phone ? String(phone).trim() : null,
        passwordHash,
        superRole.id,
        existing.id
      );
      userId = existing.id;
    } else {
      const result = db
        .prepare('INSERT INTO users (name, username, email, phone, password_hash, role_id, email_verified, is_active) VALUES (?, ?, ?, ?, ?, ?, 1, 1)')
        .run(name.trim(), cleanUsername, cleanEmail, phone ? String(phone).trim() : null, passwordHash, superRole.id);
      userId = Number(result.lastInsertRowid);
    }

    const token = createSessionForUser(userId);
    const user = getUserWithRole(userId);
    setSessionCookie(res, token);
    logAdminAction(user ?? undefined, 'CLAIM_SUPER_ADMIN', 'user', userId, { email: cleanEmail, username: cleanUsername });
    res.json({ token, user });
  });

  router.post('/auth/admin-passcode-login', rateLimit(10, 60_000), (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (!envPasscode) {
      return res.status(400).json({ error: 'Environment admin passcode is not configured.' });
    }
    const { passcode, email } = req.body || {};
    if (!passcode || String(passcode) !== envPasscode) {
      return res.status(401).json({ error: 'Invalid administrator passcode.' });
    }
    const targetEmail = email && isValidEmail(String(email)) ? String(email).trim().toLowerCase() : 'admin@shokh.com.bd';
    const superRole = db.prepare("SELECT id FROM roles WHERE slug = 'super_admin'").get() as { id: number };
    let userRow = db.prepare('SELECT id FROM users WHERE email = ?').get(targetEmail) as { id: number } | undefined;
    if (!userRow) {
      const resInsert = db
        .prepare('INSERT INTO users (name, email, password_hash, role_id, email_verified, is_active) VALUES (?, ?, ?, ?, 1, 1)')
        .run('SHOKH Administrator', targetEmail, hashPassword(generateToken(16)), superRole.id);
      userRow = { id: Number(resInsert.lastInsertRowid) };
    }
    const token = createSessionForUser(userRow.id);
    const user = getUserWithRole(userRow.id);
    setSessionCookie(res, token);
    res.json({ token, user });
  });

  router.post('/auth/register', rateLimit(15, 60_000), (req, res) => {
    const { name, email, phone, password } = req.body || {};
    if (!name || String(name).trim().length < 2) {
      return res.status(400).json({ error: 'Full name is required.' });
    }
    if (!email || !isValidEmail(String(email))) {
      return res.status(400).json({ error: 'Valid email address is required.' });
    }
    if (phone && !isValidBdPhone(String(phone))) {
      return res.status(400).json({ error: 'Enter a valid Bangladesh phone number (e.g. +88017XXXXXXXX).' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const customerRole = db.prepare("SELECT id FROM roles WHERE slug = 'customer'").get() as { id: number };
    const verificationCode = String(Math.floor(100000 + Math.random() * 900000));
    const passwordHash = hashPassword(String(password));

    const result = db
      .prepare(
        'INSERT INTO users (name, email, phone, password_hash, role_id, email_verified, verification_code) VALUES (?, ?, ?, ?, ?, 0, ?)'
      )
      .run(String(name).trim(), cleanEmail, phone ? String(phone).trim() : null, passwordHash, customerRole.id, verificationCode);

    const userId = Number(result.lastInsertRowid);
    db.prepare('INSERT INTO carts (user_id) VALUES (?)').run(userId);
    db.prepare('INSERT INTO wishlists (user_id) VALUES (?)').run(userId);
    db.prepare('INSERT INTO notifications (user_id, title, message, type) VALUES (?, ?, ?, ?)').run(
      userId,
      'Welcome to SHOKH',
      `Verify your email using code ${verificationCode} to unlock verified reviews & saved checkout.`,
      'account'
    );

    const token = createSessionForUser(userId);
    const user = getUserWithRole(userId);
    setSessionCookie(res, token);
    emitDbChange({ entity: 'customers', action: 'create', id: userId, scope: 'admin' });
    res.status(201).json({
      token,
      user,
      verificationHint: verificationCode,
    });
  });

  router.post('/auth/login', rateLimit(20, 60_000), (req, res) => {
    const { email, username, identifier, password } = req.body || {};
    const rawId = identifier || username || email;
    if (!rawId || !password) {
      return res.status(400).json({ error: 'Username or email and password are required.' });
    }
    const cleanId = String(rawId).trim().toLowerCase();
    const row = db
      .prepare('SELECT id, password_hash, is_active FROM users WHERE LOWER(email) = ? OR LOWER(username) = ?')
      .get(cleanId, cleanId) as { id: number; password_hash: string; is_active: number } | undefined;

    if (!row || !verifyPassword(String(password), row.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    if (!row.is_active) {
      return res.status(403).json({ error: 'Your account has been deactivated. Contact SHOKH Support.' });
    }

    const token = createSessionForUser(row.id);
    const user = getUserWithRole(row.id);
    setSessionCookie(res, token);
    res.json({ token, user });
  });

  router.post('/auth/logout', (req: AuthRequest, res) => {
    const header = req.headers.authorization;
    const cookies = parseCookies(req.headers.cookie);
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : cookies[SESSION_COOKIE_NAME]?.trim();
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.get('/auth/me', requireAuth, (req: AuthRequest, res) => {
    res.json({ user: req.authUser });
  });

  router.post('/auth/verify-email', requireAuth, (req: AuthRequest, res) => {
    const { code } = req.body || {};
    const row = db
      .prepare('SELECT verification_code FROM users WHERE id = ?')
      .get(req.authUser!.id) as { verification_code: string | null };
    if (!code || String(code).trim() !== row?.verification_code) {
      return res.status(400).json({ error: 'Invalid verification code.' });
    }
    db.prepare('UPDATE users SET email_verified = 1, verification_code = NULL WHERE id = ?').run(req.authUser!.id);
    res.json({ user: getUserWithRole(req.authUser!.id) });
  });

  router.post('/auth/forgot-password', rateLimit(10, 60_000), (req, res) => {
    const { email } = req.body || {};
    if (!email || !isValidEmail(String(email))) {
      return res.status(400).json({ error: 'Valid email is required.' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail) as { id: number } | undefined;
    if (!user) {
      return res.json({ message: 'If an account matches this email, a reset token has been generated.' });
    }
    const resetToken = generateToken(6).toUpperCase();
    db.prepare("UPDATE users SET reset_token = ?, reset_expires_at = datetime('now', '+30 minutes') WHERE id = ?").run(
      resetToken,
      user.id
    );
    res.json({
      message: 'Password reset token generated. Enter this token to set a new password.',
      resetTokenPreview: resetToken,
    });
  });

  router.post('/auth/reset-password', rateLimit(10, 60_000), (req, res) => {
    const { email, token, newPassword } = req.body || {};
    if (!email || !token || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'Email, reset token, and new password (min 6 chars) are required.' });
    }
    const row = db
      .prepare("SELECT id FROM users WHERE email = ? AND reset_token = ? AND datetime(reset_expires_at) > datetime('now')")
      .get(String(email).trim().toLowerCase(), String(token).trim().toUpperCase()) as { id: number } | undefined;
    if (!row) {
      return res.status(400).json({ error: 'Invalid or expired reset token.' });
    }
    db.prepare('UPDATE users SET password_hash = ?, reset_token = NULL, reset_expires_at = NULL WHERE id = ?').run(
      hashPassword(String(newPassword)),
      row.id
    );
    res.json({ ok: true });
  });

  router.post('/auth/change-password', requireAuth, (req: AuthRequest, res) => {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ error: 'Current password and new password (min 6 chars) are required.' });
    }
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.authUser!.id) as { password_hash: string };
    if (!verifyPassword(String(currentPassword), row.password_hash)) {
      return res.status(400).json({ error: 'Current password is incorrect.' });
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(String(newPassword)), req.authUser!.id);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------
  // PUBLIC STOREFRONT ENDPOINTS
  // ---------------------------------------------------------
  router.get('/storefront/init', (_req, res) => {
    const settings = getStoreSettings();
    const categories = db
      .prepare(`
        SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_active = 1) as product_count
        FROM categories c
        WHERE c.is_visible = 1
        ORDER BY c.sort_order ASC, c.id ASC
      `)
      .all()
      .map((c) => ({
        id: Number(c.id),
        name: String(c.name),
        nameBn: String(c.name_bn || ''),
        slug: String(c.slug),
        description: String(c.description || ''),
        imageUrl: String(c.image_url || ''),
        parentId: c.parent_id ? Number(c.parent_id) : null,
        isVisible: Boolean(c.is_visible),
        sortOrder: Number(c.sort_order),
        productCount: Number(c.product_count || 0),
      }));

    const brands = db.prepare('SELECT * FROM brands ORDER BY name ASC').all().map((b) => ({
      id: Number(b.id),
      name: String(b.name),
      slug: String(b.slug),
      description: String(b.description || ''),
    }));

    const banners = db
      .prepare('SELECT * FROM banners WHERE is_active = 1 ORDER BY sort_order ASC, id ASC')
      .all()
      .map((b) => ({
        id: Number(b.id),
        title: String(b.title),
        titleBn: String(b.title_bn || ''),
        subtitle: String(b.subtitle || ''),
        subtitleBn: String(b.subtitle_bn || ''),
        ctaText: String(b.cta_text),
        ctaLink: String(b.cta_link),
        imageUrl: String(b.image_url),
        placement: String(b.placement),
        isActive: Boolean(b.is_active),
        sortOrder: Number(b.sort_order),
      }));

    const prodRows = db
      .prepare(`
        SELECT p.*, c.name as category_name, c.slug as category_slug, b.name as brand_name
        FROM products p
        JOIN categories c ON p.category_id = c.id
        LEFT JOIN brands b ON p.brand_id = b.id
        WHERE p.is_active = 1
        ORDER BY p.created_at DESC, p.id DESC
      `)
      .all();

    const shippingMethods = db.prepare('SELECT * FROM shipping_methods WHERE is_active = 1').all().map((m) => ({
      id: Number(m.id),
      name: String(m.name),
      nameBn: String(m.name_bn || ''),
      description: String(m.description || ''),
      baseCharge: Number(m.base_charge),
      expressExtra: Number(m.express_extra),
      estimatedDays: String(m.estimated_days),
      courierName: String(m.courier_name),
      isActive: Boolean(m.is_active),
    }));

    const shippingZones = db.prepare('SELECT * FROM shipping_zones WHERE is_active = 1 ORDER BY division ASC, district ASC').all().map((z) => ({
      id: Number(z.id),
      division: String(z.division),
      district: String(z.district),
      deliveryCharge: Number(z.delivery_charge),
      freeShippingThreshold: Number(z.free_shipping_threshold),
      estimatedDays: String(z.estimated_days),
      isActive: Boolean(z.is_active),
    }));

    const reviews = db
      .prepare(`
        SELECT r.*, p.name as product_name FROM reviews r
        JOIN products p ON p.id = r.product_id
        WHERE r.is_approved = 1
        ORDER BY r.created_at DESC LIMIT 8
      `)
      .all()
      .map((r) => ({
        id: Number(r.id),
        productId: Number(r.product_id),
        productName: String(r.product_name),
        userId: r.user_id ? Number(r.user_id) : 0,
        userName: String(r.user_name),
        rating: Number(r.rating),
        title: String(r.title),
        comment: String(r.comment),
        images: JSON.parse(String(r.images_json || '[]')),
        isVerifiedPurchase: Boolean(r.is_verified_purchase),
        isApproved: Boolean(r.is_approved),
        createdAt: String(r.created_at),
      }));

    res.json({
      settings,
      categories,
      brands,
      banners,
      products: hydrateProducts(prodRows),
      shippingMethods,
      shippingZones,
      featuredReviews: reviews,
    });
  });

  router.get('/products/:slug', (req, res) => {
    const row = db
      .prepare(`
        SELECT p.*, c.name as category_name, c.slug as category_slug, b.name as brand_name
        FROM products p
        JOIN categories c ON p.category_id = c.id
        LEFT JOIN brands b ON p.brand_id = b.id
        WHERE p.slug = ? AND p.is_active = 1
      `)
      .get(req.params.slug) as Record<string, unknown> | undefined;

    if (!row) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    const [product] = hydrateProducts([row]);
    const reviews = db
      .prepare('SELECT * FROM reviews WHERE product_id = ? AND is_approved = 1 ORDER BY created_at DESC')
      .all(product.id)
      .map((r) => ({
        id: Number(r.id),
        productId: Number(r.product_id),
        userId: r.user_id ? Number(r.user_id) : 0,
        userName: String(r.user_name),
        rating: Number(r.rating),
        title: String(r.title),
        comment: String(r.comment),
        images: JSON.parse(String(r.images_json || '[]')),
        isVerifiedPurchase: Boolean(r.is_verified_purchase),
        isApproved: Boolean(r.is_approved),
        createdAt: String(r.created_at),
      }));

    const relatedRows = db
      .prepare(`
        SELECT p.*, c.name as category_name, c.slug as category_slug, b.name as brand_name
        FROM products p
        JOIN categories c ON p.category_id = c.id
        LEFT JOIN brands b ON p.brand_id = b.id
        WHERE p.is_active = 1 AND p.id != ? AND (p.category_id = ? OR p.is_featured = 1)
        ORDER BY (p.category_id = ?) DESC, p.id DESC
        LIMIT 4
      `)
      .all(product.id, product.categoryId, product.categoryId);

    res.json({
      product,
      reviews,
      related: hydrateProducts(relatedRows),
    });
  });

  router.get('/pages/:slug', (req, res) => {
    const page = db.prepare('SELECT * FROM cms_pages WHERE slug = ?').get(req.params.slug) as Record<string, unknown> | undefined;
    if (!page) return res.status(404).json({ error: 'Page not found.' });
    res.json({
      slug: String(page.slug),
      title: String(page.title),
      content: String(page.content),
      updatedAt: String(page.updated_at),
    });
  });

  router.post('/newsletter', rateLimit(10, 60_000), (req, res) => {
    const { email } = req.body || {};
    if (!email || !isValidEmail(String(email))) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    db.prepare('INSERT OR IGNORE INTO newsletter_subscribers (email) VALUES (?)').run(String(email).trim().toLowerCase());
    res.json({ ok: true, message: 'Subscribed to SHOKH editorial updates and releases.' });
  });

  router.post('/coupons/validate', (req: AuthRequest, res) => {
    const { code, subtotal, email } = req.body || {};
    if (!code) return res.status(400).json({ error: 'Coupon code is required.' });
    const coupon = db
      .prepare('SELECT * FROM coupons WHERE UPPER(code) = UPPER(?) AND is_active = 1')
      .get(String(code).trim()) as Record<string, unknown> | undefined;

    if (!coupon) {
      return res.status(404).json({ error: 'Coupon code is invalid or inactive.' });
    }
    const today = new Date().toISOString().slice(0, 10);
    if (today < String(coupon.start_date) || today > String(coupon.expiry_date)) {
      return res.status(400).json({ error: 'This coupon has expired or is not active yet.' });
    }
    if (Number(coupon.used_count) >= Number(coupon.usage_limit)) {
      return res.status(400).json({ error: 'This coupon has reached its maximum usage limit.' });
    }
    const orderSubtotal = Number(subtotal || 0);
    if (orderSubtotal < Number(coupon.min_order_amount)) {
      return res.status(400).json({ error: `Minimum order of ৳${Number(coupon.min_order_amount).toLocaleString()} required for this coupon.` });
    }

    const checkEmail = req.authUser?.email || (email ? String(email).trim().toLowerCase() : null);
    if (checkEmail) {
      const usedByCustomer = (
        db
          .prepare('SELECT COUNT(*) as cnt FROM coupon_usage WHERE coupon_id = ? AND LOWER(customer_email) = LOWER(?)')
          .get(Number(coupon.id), checkEmail) as { cnt: number }
      ).cnt;
      if (usedByCustomer >= Number(coupon.per_customer_limit)) {
        return res.status(400).json({ error: 'You have already used this coupon the maximum number of times.' });
      }
    }

    let discount =
      coupon.discount_type === 'percentage'
        ? (orderSubtotal * Number(coupon.discount_value)) / 100
        : Number(coupon.discount_value);
    if (coupon.max_discount !== null && coupon.max_discount !== undefined) {
      discount = Math.min(discount, Number(coupon.max_discount));
    }
    discount = Math.min(Math.round(discount), orderSubtotal);

    res.json({
      valid: true,
      code: String(coupon.code),
      discountAmount: discount,
      discountType: String(coupon.discount_type),
      discountValue: Number(coupon.discount_value),
    });
  });

  // ---------------------------------------------------------
  // REVIEWS (Authenticated verified/customer submissions)
  // ---------------------------------------------------------
  router.post('/reviews', requireAuth, (req: AuthRequest, res) => {
    const { productId, rating, title, comment, images } = req.body || {};
    const numRating = Number(rating);
    if (!productId || !Number.isInteger(numRating) || numRating < 1 || numRating > 5) {
      return res.status(400).json({ error: 'Rating must be between 1 and 5 stars.' });
    }
    if (!title || String(title).trim().length < 2 || !comment || String(comment).trim().length < 5) {
      return res.status(400).json({ error: 'Please include a review title and detailed comment.' });
    }

    const safeImages = Array.isArray(images)
      ? images.map((u) => normalizeSafeUrl(String(u))).filter((u): u is string => Boolean(u)).slice(0, 4)
      : [];

    const hasOrdered = Boolean(
      db
        .prepare(`
          SELECT 1 FROM orders o
          JOIN order_items oi ON oi.order_id = o.id
          WHERE (o.user_id = ? OR LOWER(o.customer_email) = LOWER(?)) AND oi.product_id = ?
          LIMIT 1
        `)
        .get(req.authUser!.id, req.authUser!.email, Number(productId))
    );

    const existing = db
      .prepare('SELECT id FROM reviews WHERE product_id = ? AND user_id = ?')
      .get(Number(productId), req.authUser!.id) as { id: number } | undefined;

    if (existing) {
      db.prepare(
        'UPDATE reviews SET rating = ?, title = ?, comment = ?, images_json = ?, is_verified_purchase = ? WHERE id = ?'
      ).run(numRating, String(title).trim(), String(comment).trim(), JSON.stringify(safeImages), hasOrdered ? 1 : 0, existing.id);
      emitDbChange({ entity: 'reviews', action: 'update', id: Number(productId), scope: 'public' });
      return res.json({ ok: true, updated: true });
    }

    db.prepare(`
      INSERT INTO reviews (product_id, user_id, user_name, rating, title, comment, images_json, is_verified_purchase, is_approved)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      Number(productId),
      req.authUser!.id,
      req.authUser!.name,
      numRating,
      String(title).trim(),
      String(comment).trim(),
      JSON.stringify(safeImages),
      hasOrdered ? 1 : 0
    );

    emitDbChange({ entity: 'reviews', action: 'create', id: Number(productId), scope: 'public' });
    res.status(201).json({ ok: true, created: true });
  });

  // ---------------------------------------------------------
  // CUSTOMER CART, WISHLIST & ACCOUNT
  // ---------------------------------------------------------
  router.get('/cart', requireAuth, (req: AuthRequest, res) => {
    const cart = db.prepare('SELECT id FROM carts WHERE user_id = ?').get(req.authUser!.id) as { id: number } | undefined;
    if (!cart) return res.json({ items: [] });

    const rows = db
      .prepare(`
        SELECT ci.id, ci.product_id, ci.variant_id, ci.quantity,
               p.name as product_name, p.slug as product_slug, p.regular_price, p.sale_price,
               pv.color, pv.size, pv.sku as variant_sku, pv.price_override, pv.stock_quantity,
               p.sku as base_sku,
               (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.sort_order ASC LIMIT 1) as image_url
        FROM cart_items ci
        JOIN products p ON p.id = ci.product_id
        LEFT JOIN product_variants pv ON pv.id = ci.variant_id
        WHERE ci.cart_id = ? AND p.is_active = 1
      `)
      .all(cart.id);

    const items = rows.map((r) => {
      const reg = Number(r.regular_price);
      const sale = r.sale_price !== null ? Number(r.sale_price) : reg;
      const unitPrice = r.price_override !== null && r.price_override !== undefined ? Number(r.price_override) : sale;
      return {
        id: Number(r.id),
        productId: Number(r.product_id),
        variantId: r.variant_id ? Number(r.variant_id) : null,
        quantity: Number(r.quantity),
        productName: String(r.product_name),
        productSlug: String(r.product_slug),
        variantLabel: r.color ? `${r.color} · ${r.size}` : 'Standard',
        sku: String(r.variant_sku || r.base_sku),
        unitPrice,
        regularPrice: reg,
        stockQuantity: Number(r.stock_quantity ?? 0),
        imageUrl: String(r.image_url || ''),
      };
    });

    res.json({ items });
  });

  router.put('/cart', requireAuth, (req: AuthRequest, res) => {
    const { items } = req.body || {};
    if (!Array.isArray(items)) return res.status(400).json({ error: 'Invalid cart items.' });

    let cart = db.prepare('SELECT id FROM carts WHERE user_id = ?').get(req.authUser!.id) as { id: number } | undefined;
    if (!cart) {
      const r = db.prepare('INSERT INTO carts (user_id) VALUES (?)').run(req.authUser!.id);
      cart = { id: Number(r.lastInsertRowid) };
    }

    db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cart.id);
    const ins = db.prepare('INSERT INTO cart_items (cart_id, product_id, variant_id, quantity) VALUES (?, ?, ?, ?)');
    for (const item of items) {
      const qty = Math.max(1, Math.min(99, Number(item.quantity || 1)));
      ins.run(cart.id, Number(item.productId), item.variantId ? Number(item.variantId) : null, qty);
    }
    db.prepare("UPDATE carts SET updated_at = datetime('now') WHERE id = ?").run(cart.id);
    emitDbChange({ entity: 'cart', action: 'update', scope: 'user', userId: req.authUser!.id });
    res.json({ ok: true });
  });

  router.get('/wishlist', requireAuth, (req: AuthRequest, res) => {
    const wl = db.prepare('SELECT id FROM wishlists WHERE user_id = ?').get(req.authUser!.id) as { id: number } | undefined;
    if (!wl) return res.json({ productIds: [] });
    const rows = db.prepare('SELECT product_id FROM wishlist_items WHERE wishlist_id = ?').all(wl.id) as { product_id: number }[];
    res.json({ productIds: rows.map((r) => Number(r.product_id)) });
  });

  router.post('/wishlist/toggle', requireAuth, (req: AuthRequest, res) => {
    const { productId } = req.body || {};
    if (!productId) return res.status(400).json({ error: 'Product ID required.' });
    let wl = db.prepare('SELECT id FROM wishlists WHERE user_id = ?').get(req.authUser!.id) as { id: number } | undefined;
    if (!wl) {
      const r = db.prepare('INSERT INTO wishlists (user_id) VALUES (?)').run(req.authUser!.id);
      wl = { id: Number(r.lastInsertRowid) };
    }
    const existing = db
      .prepare('SELECT id FROM wishlist_items WHERE wishlist_id = ? AND product_id = ?')
      .get(wl.id, Number(productId)) as { id: number } | undefined;
    if (existing) {
      db.prepare('DELETE FROM wishlist_items WHERE id = ?').run(existing.id);
      emitDbChange({ entity: 'wishlist', action: 'update', scope: 'user', userId: req.authUser!.id });
      return res.json({ saved: false });
    }
    db.prepare('INSERT INTO wishlist_items (wishlist_id, product_id) VALUES (?, ?)').run(wl.id, Number(productId));
    emitDbChange({ entity: 'wishlist', action: 'update', scope: 'user', userId: req.authUser!.id });
    res.json({ saved: true });
  });

  router.put('/account/profile', requireAuth, (req: AuthRequest, res) => {
    const { name, phone } = req.body || {};
    if (!name || String(name).trim().length < 2) {
      return res.status(400).json({ error: 'Name is required.' });
    }
    if (phone && !isValidBdPhone(String(phone))) {
      return res.status(400).json({ error: 'Invalid Bangladesh phone number.' });
    }
    db.prepare("UPDATE users SET name = ?, phone = ?, updated_at = datetime('now') WHERE id = ?").run(
      String(name).trim(),
      phone ? String(phone).trim() : null,
      req.authUser!.id
    );
    emitDbChange({ entity: 'customers', action: 'update', id: req.authUser!.id, scope: 'admin', userId: req.authUser!.id });
    res.json({ user: getUserWithRole(req.authUser!.id) });
  });

  router.get('/account/addresses', requireAuth, (req: AuthRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM user_addresses WHERE user_id = ? ORDER BY is_default DESC, id DESC')
      .all(req.authUser!.id)
      .map((a) => ({
        id: Number(a.id),
        userId: Number(a.user_id),
        label: String(a.label),
        recipientName: String(a.recipient_name),
        phone: String(a.phone),
        country: String(a.country),
        division: String(a.division),
        district: String(a.district),
        area: String(a.area),
        fullAddress: String(a.full_address),
        postalCode: String(a.postal_code),
        isDefault: Boolean(a.is_default),
      }));
    res.json({ addresses: rows });
  });

  router.post('/account/addresses', requireAuth, (req: AuthRequest, res) => {
    const { label, recipientName, phone, division, district, area, fullAddress, postalCode, isDefault } = req.body || {};
    if (!recipientName || !phone || !division || !district || !area || !fullAddress || !postalCode) {
      return res.status(400).json({ error: 'All address fields are required.' });
    }
    if (isDefault) {
      db.prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?').run(req.authUser!.id);
    }
    const r = db
      .prepare(`
        INSERT INTO user_addresses (user_id, label, recipient_name, phone, country, division, district, area, full_address, postal_code, is_default)
        VALUES (?, ?, ?, ?, 'Bangladesh', ?, ?, ?, ?, ?, ?)
      `)
      .run(
        req.authUser!.id,
        String(label || 'Home'),
        String(recipientName).trim(),
        String(phone).trim(),
        String(division).trim(),
        String(district).trim(),
        String(area).trim(),
        String(fullAddress).trim(),
        String(postalCode).trim(),
        isDefault ? 1 : 0
      );
    emitDbChange({ entity: 'account', action: 'create', scope: 'user', userId: req.authUser!.id });
    res.status(201).json({ id: Number(r.lastInsertRowid) });
  });

  router.delete('/account/addresses/:id', requireAuth, (req: AuthRequest, res) => {
    db.prepare('DELETE FROM user_addresses WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.authUser!.id);
    emitDbChange({ entity: 'account', action: 'delete', scope: 'user', userId: req.authUser!.id });
    res.json({ ok: true });
  });

  router.get('/account/orders', requireAuth, (req: AuthRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM orders WHERE user_id = ? OR LOWER(customer_email) = LOWER(?) ORDER BY created_at DESC')
      .all(req.authUser!.id, req.authUser!.email);
    res.json({ orders: hydrateOrders(rows) });
  });

  router.get('/account/notifications', requireAuth, (req: AuthRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30')
      .all(req.authUser!.id)
      .map((n) => ({
        id: Number(n.id),
        userId: Number(n.user_id),
        title: String(n.title),
        message: String(n.message),
        type: String(n.type),
        isRead: Boolean(n.is_read),
        link: n.link ? String(n.link) : null,
        createdAt: String(n.created_at),
      }));
    res.json({ notifications: rows });
  });

  router.post('/account/notifications/read-all', requireAuth, (req: AuthRequest, res) => {
    db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.authUser!.id);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------
  // PAYMENT GATEWAY INITIATION, VERIFICATION & CHECKOUT
  // ---------------------------------------------------------
  router.post('/payments/initiate', rateLimit(20, 60_000), (req, res) => {
    const { gateway, amount, customerEmail, customerPhone } = req.body || {};
    const validGateways: PaymentMethod[] = ['COD', 'SSLCommerz', 'bKash', 'Nagad', 'Card'];
    if (!validGateways.includes(gateway)) {
      return res.status(400).json({ error: 'Unsupported payment method.' });
    }
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      return res.status(400).json({ error: 'Invalid payment amount.' });
    }

    const txnId = `${String(gateway).toUpperCase()}-${Date.now()}-${generateToken(3).toUpperCase()}`;
    const issuedAt = Date.now();
    const challengePayload = `${txnId}:${gateway}:${numAmount.toFixed(2)}:${issuedAt}`;
    const challengeSignature = signPayload(challengePayload);

    const liveMode =
      (gateway === 'SSLCommerz' && Boolean(process.env.SSLCOMMERZ_STORE_ID && process.env.SSLCOMMERZ_STORE_PASSWD)) ||
      (gateway === 'bKash' && Boolean(process.env.BKASH_APP_KEY && process.env.BKASH_APP_SECRET)) ||
      (gateway === 'Nagad' && Boolean(process.env.NAGAD_MERCHANT_ID && process.env.NAGAD_PRIVATE_KEY));

    db.prepare(
      'INSERT INTO payments (transaction_id, gateway, amount, currency, status, gateway_payload_json) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      txnId,
      gateway,
      numAmount,
      'BDT',
      gateway === 'COD' ? 'Pending' : 'Initiated',
      JSON.stringify({ customerEmail, customerPhone, liveMode })
    );

    res.json({
      transactionId: txnId,
      gateway,
      amount: numAmount,
      issuedAt,
      challengeSignature,
      liveGatewayConfigured: liveMode,
    });
  });

  router.post('/payments/verify', rateLimit(20, 60_000), (req, res) => {
    const { transactionId, gateway, amount, issuedAt, challengeSignature, walletNumber, otpOrRef } = req.body || {};
    if (!transactionId || !gateway || !amount || !issuedAt || !challengeSignature) {
      return res.status(400).json({ error: 'Missing payment verification parameters.' });
    }

    const payload = `${transactionId}:${gateway}:${Number(amount).toFixed(2)}:${issuedAt}`;
    if (!verifySignedPayload(payload, String(challengeSignature))) {
      return res.status(403).json({ error: 'Payment signature verification failed.' });
    }

    const paymentRow = db
      .prepare('SELECT id, status, amount, gateway FROM payments WHERE transaction_id = ?')
      .get(String(transactionId)) as { id: number; status: string; amount: number; gateway: string } | undefined;

    if (!paymentRow || paymentRow.gateway !== gateway || Math.abs(paymentRow.amount - Number(amount)) > 0.01) {
      return res.status(404).json({ error: 'Payment session mismatch.' });
    }

    if (gateway === 'bKash' || gateway === 'Nagad') {
      if (!walletNumber || !isValidBdPhone(String(walletNumber))) {
        return res.status(400).json({ error: `Enter a valid ${gateway} Bangladesh wallet number.` });
      }
      if (!otpOrRef || String(otpOrRef).trim().length < 4) {
        return res.status(400).json({ error: `Enter your ${gateway} verification PIN/OTP code.` });
      }
    }

    // Never store raw card numbers/CVV. Only store masked last4 or gateway reference if Card.
    const verifiedToken = generateToken(16);
    const verifiedPayload = `${transactionId}:VERIFIED:${Number(amount).toFixed(2)}`;
    const verifiedSignature = signPayload(verifiedPayload);

    db.prepare(
      "UPDATE payments SET status = 'Verified', verified_at = datetime('now'), gateway_payload_json = ? WHERE id = ?"
    ).run(
      JSON.stringify({
        verifiedToken,
        walletLast4: walletNumber ? String(walletNumber).slice(-4) : undefined,
      }),
      paymentRow.id
    );

    res.json({
      verified: true,
      transactionId,
      verifiedSignature,
    });
  });

  router.post('/checkout/place-order', rateLimit(15, 60_000), (req: AuthRequest, res) => {
    const {
      customerName,
      customerEmail,
      customerPhone,
      division,
      district,
      area,
      fullAddress,
      postalCode,
      shippingMethodId,
      couponCode,
      paymentMethod,
      transactionId,
      verifiedSignature,
      items,
    } = req.body || {};

    if (!customerName || !customerEmail || !isValidEmail(String(customerEmail))) {
      return res.status(400).json({ error: 'Valid customer name and email are required.' });
    }
    if (!customerPhone || !isValidBdPhone(String(customerPhone))) {
      return res.status(400).json({ error: 'Valid Bangladesh mobile number is required (e.g. 017XXXXXXXX).' });
    }
    if (!division || !district || !area || !fullAddress || !postalCode) {
      return res.status(400).json({ error: 'Complete Bangladesh shipping address is required.' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Your cart is empty.' });
    }

    const validMethods: PaymentMethod[] = ['COD', 'WhatsApp', 'SSLCommerz', 'bKash', 'Nagad', 'Card'];
    if (!validMethods.includes(paymentMethod)) {
      return res.status(400).json({ error: 'Invalid payment method.' });
    }

    const preSettings = getStoreSettings();
    const gatewayToggleMap: Record<PaymentMethod, boolean> = {
      COD: preSettings.paymentGateways.codEnabled,
      WhatsApp: preSettings.paymentGateways.whatsappEnabled,
      bKash: preSettings.paymentGateways.bkashEnabled,
      Nagad: preSettings.paymentGateways.nagadEnabled,
      SSLCommerz: preSettings.paymentGateways.sslcommerzEnabled,
      Card: preSettings.paymentGateways.cardEnabled,
    };
    if (gatewayToggleMap[paymentMethod as PaymentMethod] === false) {
      return res.status(400).json({ error: `${paymentMethod} payment option is currently disabled.` });
    }

    // Calculate authoritative server-side line items and check stock
    let subtotal = 0;
    const resolvedItems: {
      productId: number;
      variantId: number | null;
      productName: string;
      variantLabel: string;
      sku: string;
      unitPrice: number;
      quantity: number;
      totalPrice: number;
      imageUrl: string;
      currentStock: number;
    }[] = [];

    for (const item of items) {
      const qty = Math.max(1, Math.floor(Number(item.quantity || 1)));
      const prod = db
        .prepare('SELECT id, name, sku, regular_price, sale_price, is_active FROM products WHERE id = ?')
        .get(Number(item.productId)) as
        | { id: number; name: string; sku: string; regular_price: number; sale_price: number | null; is_active: number }
        | undefined;
      if (!prod || !prod.is_active) {
        return res.status(400).json({ error: 'One or more products in your cart are unavailable.' });
      }

      let variant:
        | { id: number; sku: string; color: string; size: string; price_override: number | null; stock_quantity: number }
        | undefined;
      if (item.variantId) {
        variant = db
          .prepare('SELECT * FROM product_variants WHERE id = ? AND product_id = ?')
          .get(Number(item.variantId), prod.id) as typeof variant;
      } else {
        variant = db.prepare('SELECT * FROM product_variants WHERE product_id = ? ORDER BY id ASC LIMIT 1').get(prod.id) as typeof variant;
      }

      if (!variant) {
        return res.status(400).json({ error: `Variant unavailable for ${prod.name}.` });
      }
      if (variant.stock_quantity < qty) {
        return res.status(409).json({
          error: `Insufficient stock for ${prod.name} (${variant.color} · ${variant.size}). Available: ${variant.stock_quantity}.`,
        });
      }

      const unitPrice =
        variant.price_override !== null && variant.price_override !== undefined
          ? Number(variant.price_override)
          : prod.sale_price !== null
            ? Number(prod.sale_price)
            : Number(prod.regular_price);

      const img = db
        .prepare('SELECT url FROM product_images WHERE product_id = ? ORDER BY sort_order ASC LIMIT 1')
        .get(prod.id) as { url: string } | undefined;

      const lineTotal = unitPrice * qty;
      subtotal += lineTotal;

      resolvedItems.push({
        productId: prod.id,
        variantId: variant.id,
        productName: prod.name,
        variantLabel: `${variant.color} · ${variant.size}`,
        sku: variant.sku || prod.sku,
        unitPrice,
        quantity: qty,
        totalPrice: lineTotal,
        imageUrl: img?.url || '',
        currentStock: variant.stock_quantity,
      });
    }

    // Apply coupon server-side
    let discountAmount = 0;
    let appliedCouponId: number | null = null;
    let appliedCouponCode: string | null = null;
    if (couponCode) {
      const coupon = db
        .prepare('SELECT * FROM coupons WHERE UPPER(code) = UPPER(?) AND is_active = 1')
        .get(String(couponCode).trim()) as Record<string, unknown> | undefined;
      if (coupon) {
        const today = new Date().toISOString().slice(0, 10);
        if (
          today >= String(coupon.start_date) &&
          today <= String(coupon.expiry_date) &&
          Number(coupon.used_count) < Number(coupon.usage_limit) &&
          subtotal >= Number(coupon.min_order_amount)
        ) {
          discountAmount =
            coupon.discount_type === 'percentage'
              ? (subtotal * Number(coupon.discount_value)) / 100
              : Number(coupon.discount_value);
          if (coupon.max_discount !== null && coupon.max_discount !== undefined) {
            discountAmount = Math.min(discountAmount, Number(coupon.max_discount));
          }
          discountAmount = Math.min(Math.round(discountAmount), subtotal);
          appliedCouponId = Number(coupon.id);
          appliedCouponCode = String(coupon.code);
        }
      }
    }

    // Shipping calculation
    const zone = db
      .prepare('SELECT * FROM shipping_zones WHERE LOWER(division) = LOWER(?) AND LOWER(district) = LOWER(?) AND is_active = 1')
      .get(String(division), String(district)) as
      | { delivery_charge: number; free_shipping_threshold: number }
      | undefined;
    const fallbackZone = db
      .prepare('SELECT * FROM shipping_zones WHERE LOWER(division) = LOWER(?) AND is_active = 1 LIMIT 1')
      .get(String(division)) as { delivery_charge: number; free_shipping_threshold: number } | undefined;

    const settings = getStoreSettings();
    const baseDelivery = zone?.delivery_charge ?? fallbackZone?.delivery_charge ?? (String(division) === 'Dhaka' ? 60 : 120);
    const freeThreshold = zone?.free_shipping_threshold ?? settings.freeShippingThreshold ?? 5000;

    const shipMethod = db
      .prepare('SELECT * FROM shipping_methods WHERE id = ? AND is_active = 1')
      .get(Number(shippingMethodId || 1)) as { id: number; name: string; express_extra: number; courier_name: string } | undefined;

    const expressExtra = shipMethod?.express_extra ?? 0;
    const shippingCharge = subtotal - discountAmount >= freeThreshold && expressExtra === 0 ? 0 : baseDelivery + expressExtra;
    const taxAmount = Math.round(((subtotal - discountAmount) * (settings.taxRate || 0)) / 100);
    const totalAmount = Math.max(0, subtotal - discountAmount + shippingCharge + taxAmount);

    // Server-side Payment Verification for online methods (COD and WhatsApp Transfer start as Pending)
    const isOfflineOrTransfer = paymentMethod === 'COD' || paymentMethod === 'WhatsApp';
    let paymentStatus: 'Pending' | 'Verified' = 'Pending';
    let finalTxnId = transactionId
      ? String(transactionId)
      : `${paymentMethod === 'WhatsApp' ? 'WA' : 'COD'}-${Date.now()}`;
    if (!isOfflineOrTransfer) {
      if (!transactionId || !verifiedSignature) {
        return res.status(402).json({ error: 'Online payment verification required before placing order.' });
      }
      const expectedPayload = `${transactionId}:VERIFIED:${totalAmount.toFixed(2)}`;
      if (!verifySignedPayload(expectedPayload, String(verifiedSignature))) {
        return res.status(403).json({ error: 'Payment verification signature mismatch or amount changed.' });
      }
      const payRec = db
        .prepare("SELECT id FROM payments WHERE transaction_id = ? AND status = 'Verified'")
        .get(String(transactionId));
      if (!payRec) {
        return res.status(402).json({ error: 'Payment has not been verified by gateway.' });
      }
      paymentStatus = 'Verified';
    }

    const orderNumber = `SHK-2026-${Math.floor(1050 + Math.random() * 8900)}`;
    const initialOrderStatus: OrderStatus = paymentStatus === 'Verified' ? 'Confirmed' : 'Pending';
    const trackingNumber = `BD-SHK-${Math.floor(100000 + Math.random() * 899999)}`;

    db.exec('BEGIN TRANSACTION;');
    try {
      const ordRes = db
        .prepare(`
          INSERT INTO orders (
            order_number, user_id, customer_name, customer_email, customer_phone,
            country, division, district, area, full_address, postal_code,
            shipping_method_id, shipping_method_name, shipping_charge,
            subtotal, discount_amount, tax_amount, total_amount, coupon_code,
            payment_method, payment_status, order_status, tracking_number, courier_name
          ) VALUES (?, ?, ?, ?, ?, 'Bangladesh', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          orderNumber,
          req.authUser?.id ?? null,
          String(customerName).trim(),
          String(customerEmail).trim().toLowerCase(),
          String(customerPhone).trim(),
          String(division).trim(),
          String(district).trim(),
          String(area).trim(),
          String(fullAddress).trim(),
          String(postalCode).trim(),
          shipMethod?.id ?? null,
          shipMethod?.name ?? 'Standard Delivery',
          shippingCharge,
          subtotal,
          discountAmount,
          taxAmount,
          totalAmount,
          appliedCouponCode,
          paymentMethod,
          paymentStatus,
          initialOrderStatus,
          trackingNumber,
          shipMethod?.courier_name ?? 'Steadfast Courier'
        );

      const orderId = Number(ordRes.lastInsertRowid);

      const insItem = db.prepare(`
        INSERT INTO order_items (order_id, product_id, variant_id, product_name, variant_label, sku, unit_price, quantity, total_price, image_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const updVar = db.prepare('UPDATE product_variants SET stock_quantity = stock_quantity - ? WHERE id = ? AND stock_quantity >= ?');
      const updInv = db.prepare("UPDATE inventory SET available_qty = MAX(0, available_qty - ?), updated_at = datetime('now') WHERE variant_id = ?");
      const insLog = db.prepare(
        'INSERT INTO inventory_logs (product_id, variant_id, change_qty, previous_qty, new_qty, reason, actor_user_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );

      for (const it of resolvedItems) {
        insItem.run(
          orderId,
          it.productId,
          it.variantId,
          it.productName,
          it.variantLabel,
          it.sku,
          it.unitPrice,
          it.quantity,
          it.totalPrice,
          it.imageUrl
        );
        if (it.variantId) {
          const upd = updVar.run(it.quantity, it.variantId, it.quantity);
          if (Number(upd.changes) === 0) {
            throw new Error(`Stock race condition for ${it.productName}`);
          }
          updInv.run(it.quantity, it.variantId);
          insLog.run(
            it.productId,
            it.variantId,
            -it.quantity,
            it.currentStock,
            it.currentStock - it.quantity,
            `Order ${orderNumber}`,
            req.authUser?.id ?? null
          );
        }
      }

      db.prepare('INSERT INTO order_status_history (order_id, status, note) VALUES (?, ?, ?)').run(
        orderId,
        'Pending',
        paymentMethod === 'WhatsApp'
          ? 'Order placed — awaiting WhatsApp payment transfer (01601378598)'
          : 'Order placed on SHOKH'
      );
      if (initialOrderStatus === 'Confirmed') {
        db.prepare('INSERT INTO order_status_history (order_id, status, note) VALUES (?, ?, ?)').run(
          orderId,
          'Confirmed',
          `Verified ${paymentMethod} payment (${finalTxnId})`
        );
      }

      if (isOfflineOrTransfer) {
        db.prepare('INSERT INTO payments (order_id, transaction_id, gateway, amount, status) VALUES (?, ?, ?, ?, ?)').run(
          orderId,
          finalTxnId,
          paymentMethod,
          totalAmount,
          'Pending'
        );
      } else {
        db.prepare('UPDATE payments SET order_id = ? WHERE transaction_id = ?').run(orderId, finalTxnId);
      }

      if (appliedCouponId) {
        db.prepare('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?').run(appliedCouponId);
        db.prepare('INSERT INTO coupon_usage (coupon_id, user_id, customer_email, order_id) VALUES (?, ?, ?, ?)').run(
          appliedCouponId,
          req.authUser?.id ?? null,
          String(customerEmail).trim().toLowerCase(),
          orderId
        );
      }

      if (req.authUser) {
        db.prepare('DELETE FROM cart_items WHERE cart_id IN (SELECT id FROM carts WHERE user_id = ?)').run(req.authUser.id);
        db.prepare('INSERT INTO notifications (user_id, title, message, type, link) VALUES (?, ?, ?, ?, ?)').run(
          req.authUser.id,
          `Order ${orderNumber} Placed`,
          `Your order of ৳${totalAmount.toLocaleString()} is ${initialOrderStatus}. Tracking: ${trackingNumber}`,
          'order',
          `/track?order=${orderNumber}`
        );
      }

      db.exec('COMMIT;');

      const createdRow = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
      const [hydratedOrder] = hydrateOrders([createdRow]);
      emitDbChange({
        entity: 'orders',
        action: 'create',
        id: orderId,
        scope: 'admin',
        userId: req.authUser?.id ?? null,
        orderNumber,
      });
      emitDbChange({ entity: 'inventory', action: 'update', scope: 'public' });
      res.status(201).json({ order: hydratedOrder });
    } catch (err: unknown) {
      db.exec('ROLLBACK;');
      const message = err instanceof Error ? err.message : 'Checkout failed.';
      return res.status(409).json({ error: message });
    }
  });

  router.get('/orders/track/:orderNumber', (req, res) => {
    const cleanNum = String(req.params.orderNumber).trim().toUpperCase();
    const row = db.prepare('SELECT * FROM orders WHERE UPPER(order_number) = ?').get(cleanNum) as Record<string, unknown> | undefined;
    if (!row) {
      return res.status(404).json({ error: 'No order found with that Order ID.' });
    }
    const [order] = hydrateOrders([row]);
    res.json({
      order: {
        orderNumber: order.orderNumber,
        orderStatus: order.orderStatus,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        trackingNumber: order.trackingNumber,
        courierName: order.courierName,
        shippingMethodName: order.shippingMethodName,
        division: order.division,
        district: order.district,
        totalAmount: order.totalAmount,
        items: order.items,
        history: order.history,
        createdAt: order.createdAt,
      },
    });
  });

  // ---------------------------------------------------------
  // SECURE IMAGE UPLOAD ENDPOINT
  // ---------------------------------------------------------
  router.post('/uploads', requireAuth, (req: AuthRequest, res) => {
    const { fileName, dataUrl } = req.body || {};
    if (!dataUrl || typeof dataUrl !== 'string') {
      return res.status(400).json({ error: 'Image data is required.' });
    }
    const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      return res.status(400).json({ error: 'Only PNG, JPEG, or WebP images are permitted.' });
    }
    const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length > 2.5 * 1024 * 1024) {
      return res.status(400).json({ error: 'Image exceeds 2.5MB upload limit.' });
    }
    const generatedName = `${slugify(String(fileName || 'shokh-asset').replace(/\.[^/.]+$/, '')) || 'asset'}-${Date.now()}.${ext}`;
    const targetPath = resolveSafeUploadPath(UPLOADS_DIR, generatedName);
    if (!targetPath) {
      return res.status(400).json({ error: 'Invalid upload file path.' });
    }
    fs.writeFileSync(targetPath, buf);
    res.status(201).json({ url: `/uploads/${path.basename(targetPath)}` });
  });

  // ---------------------------------------------------------
  // ADMIN DASHBOARD API ROUTES (Protected + RBAC)
  // ---------------------------------------------------------
  router.get('/admin/overview', requirePermission('admin.access'), (_req, res) => {
    const revRow = db
      .prepare("SELECT COALESCE(SUM(total_amount), 0) as total FROM orders WHERE order_status != 'Cancelled'")
      .get() as { total: number };
    const orderStats = db
      .prepare(`
        SELECT
          COUNT(*) as total_orders,
          SUM(CASE WHEN order_status = 'Pending' THEN 1 ELSE 0 END) as pending_orders,
          SUM(CASE WHEN order_status = 'Delivered' THEN 1 ELSE 0 END) as completed_orders,
          SUM(CASE WHEN order_status = 'Cancelled' THEN 1 ELSE 0 END) as cancelled_orders
        FROM orders
      `)
      .get() as Record<string, number>;

    const prodCount = (db.prepare('SELECT COUNT(*) as cnt FROM products').get() as { cnt: number }).cnt;
    const custCount = (
      db
        .prepare("SELECT COUNT(*) as cnt FROM users u JOIN roles r ON u.role_id = r.id WHERE r.slug = 'customer'")
        .get() as { cnt: number }
    ).cnt;
    const lowStockProducts = db
      .prepare(`
        SELECT pv.id as variant_id, p.id as product_id, p.name, pv.sku, pv.color, pv.size, pv.stock_quantity
        FROM product_variants pv
        JOIN products p ON p.id = pv.product_id
        WHERE pv.stock_quantity <= 5
        ORDER BY pv.stock_quantity ASC
        LIMIT 12
      `)
      .all();

    const monthlySales = db
      .prepare(`
        SELECT strftime('%Y-%m', created_at) as month,
               COALESCE(SUM(total_amount), 0) as revenue,
               COUNT(*) as orders
        FROM orders
        WHERE order_status != 'Cancelled'
        GROUP BY strftime('%Y-%m', created_at)
        ORDER BY month ASC
      `)
      .all();

    const statusBreakdown = db
      .prepare('SELECT order_status as status, COUNT(*) as count FROM orders GROUP BY order_status')
      .all();

    const topProducts = db
      .prepare(`
        SELECT oi.product_id, oi.product_name, SUM(oi.quantity) as units_sold, SUM(oi.total_price) as revenue
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        WHERE o.order_status != 'Cancelled'
        GROUP BY oi.product_id, oi.product_name
        ORDER BY revenue DESC
        LIMIT 6
      `)
      .all();

    const customerGrowth = db
      .prepare(`
        SELECT strftime('%Y-%m', created_at) as month, COUNT(*) as count
        FROM users
        GROUP BY strftime('%Y-%m', created_at)
        ORDER BY month ASC
      `)
      .all();

    const recentOrders = hydrateOrders(
      db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT 8').all()
    );

    const recentCustomers = db
      .prepare(`
        SELECT u.id, u.name, u.email, u.phone, u.created_at,
               (SELECT COALESCE(SUM(total_amount), 0) FROM orders o WHERE o.user_id = u.id OR LOWER(o.customer_email) = LOWER(u.email)) as total_spent
        FROM users u
        JOIN roles r ON r.id = u.role_id
        WHERE r.slug = 'customer'
        ORDER BY u.created_at DESC LIMIT 6
      `)
      .all();

    const recentLogs = db
      .prepare('SELECT * FROM admin_activity_logs ORDER BY created_at DESC LIMIT 12')
      .all();

    res.json({
      kpis: {
        totalRevenue: Number(revRow.total || 0),
        totalOrders: Number(orderStats.total_orders || 0),
        totalProducts: prodCount,
        totalCustomers: custCount,
        pendingOrders: Number(orderStats.pending_orders || 0),
        completedOrders: Number(orderStats.completed_orders || 0),
        cancelledOrders: Number(orderStats.cancelled_orders || 0),
        lowStockCount: lowStockProducts.length,
      },
      charts: {
        monthlySales,
        statusBreakdown,
        topProducts,
        customerGrowth,
      },
      lowStockProducts,
      recentOrders,
      recentCustomers,
      recentLogs,
    });
  });

  // ADMIN PRODUCTS CRUD
  router.get('/admin/products', requirePermission('admin.access'), (_req, res) => {
    const rows = db
      .prepare(`
        SELECT p.*, c.name as category_name, c.slug as category_slug, b.name as brand_name
        FROM products p
        JOIN categories c ON p.category_id = c.id
        LEFT JOIN brands b ON p.brand_id = b.id
        ORDER BY p.id DESC
      `)
      .all();
    res.json({ products: hydrateProducts(rows) });
  });

  router.post('/admin/products', requirePermission('products.manage'), (req: AuthRequest, res) => {
    const b = req.body || {};
    if (!b.name || !b.sku || !b.regularPrice) {
      return res.status(400).json({ error: 'Name, SKU, and regular price are required.' });
    }
    let resolvedCategoryId = b.categoryId ? Number(b.categoryId) : 0;
    if (!resolvedCategoryId || !db.prepare('SELECT id FROM categories WHERE id = ?').get(resolvedCategoryId)) {
      const firstCat = db.prepare('SELECT id FROM categories ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined;
      if (firstCat) {
        resolvedCategoryId = firstCat.id;
      } else {
        const insCat = db
          .prepare("INSERT INTO categories (name, name_bn, slug, description, image_url, is_visible, sort_order) VALUES ('General', 'সাধারণ', 'general', 'General catalog', '', 1, 0)")
          .run();
        resolvedCategoryId = Number(insCat.lastInsertRowid);
      }
    }
    const baseSlug = slugify(b.slug || b.name);
    const uniqueSlug = db.prepare('SELECT id FROM products WHERE slug = ?').get(baseSlug)
      ? `${baseSlug}-${Date.now().toString().slice(-4)}`
      : baseSlug;

    const result = db
      .prepare(`
        INSERT INTO products (
          name, name_bn, slug, sku, category_id, brand_id, description, description_bn,
          regular_price, sale_price, is_featured, is_best_seller, is_trending, is_new_arrival,
          is_active, tags_json, specifications_json, shipping_info, return_policy
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        String(b.name).trim(),
        String(b.nameBn || ''),
        uniqueSlug,
        String(b.sku).trim(),
        resolvedCategoryId,
        b.brandId ? Number(b.brandId) : null,
        String(b.description || ''),
        String(b.descriptionBn || ''),
        Number(b.regularPrice),
        b.salePrice !== null && b.salePrice !== '' && b.salePrice !== undefined ? Number(b.salePrice) : null,
        b.isFeatured ? 1 : 0,
        b.isBestSeller ? 1 : 0,
        b.isTrending ? 1 : 0,
        b.isNewArrival ? 1 : 0,
        b.isActive === false ? 0 : 1,
        JSON.stringify(Array.isArray(b.tags) ? b.tags : []),
        JSON.stringify(Array.isArray(b.specifications) ? b.specifications : []),
        String(b.shippingInfo || 'Ships within 24 hours across Bangladesh.'),
        String(b.returnPolicy || '7-day easy return & exchange.')
      );

    const productId = Number(result.lastInsertRowid);
    const images: string[] = Array.isArray(b.images) ? b.images : [];
    const insImg = db.prepare('INSERT INTO product_images (product_id, url, alt, sort_order) VALUES (?, ?, ?, ?)');
    images.forEach((url, idx) => {
      const safe = normalizeSafeUrl(String(url));
      if (safe) insImg.run(productId, safe, String(b.name), idx);
    });

    const variants = Array.isArray(b.variants) && b.variants.length > 0
      ? b.variants
      : [{ sku: `${b.sku}-STD`, color: 'Default', colorHex: '#111111', size: 'Standard', stockQuantity: Number(b.stockQuantity || 10) }];

    const insVar = db.prepare(
      'INSERT INTO product_variants (product_id, sku, color, color_hex, size, price_override, stock_quantity) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const insInv = db.prepare('INSERT INTO inventory (product_id, variant_id, available_qty) VALUES (?, ?, ?)');
    for (const v of variants) {
      const qty = Math.max(0, Number(v.stockQuantity ?? 0));
      const vr = insVar.run(
        productId,
        String(v.sku || b.sku),
        String(v.color || 'Default'),
        String(v.colorHex || '#111111'),
        String(v.size || 'Standard'),
        v.priceOverride ? Number(v.priceOverride) : null,
        qty
      );
      insInv.run(productId, Number(vr.lastInsertRowid), qty);
    }

    logAdminAction(req.authUser, 'CREATE_PRODUCT', 'product', productId, { name: b.name, sku: b.sku });
    emitDbChange({ entity: 'products', action: 'create', id: productId, scope: 'public' });
    res.status(201).json({ id: productId });
  });

  router.put('/admin/products/:id', requirePermission('products.manage'), (req: AuthRequest, res) => {
    const productId = Number(req.params.id);
    const b = req.body || {};
    const existingProd = db.prepare('SELECT category_id FROM products WHERE id = ?').get(productId) as
      | { category_id: number }
      | undefined;
    if (!existingProd) return res.status(404).json({ error: 'Product not found.' });
    const resolvedCategoryId = b.categoryId ? Number(b.categoryId) : existingProd.category_id;
    db.prepare(`
      UPDATE products SET
        name = ?, name_bn = ?, sku = ?, category_id = ?, brand_id = ?, description = ?, description_bn = ?,
        regular_price = ?, sale_price = ?, is_featured = ?, is_best_seller = ?, is_trending = ?, is_new_arrival = ?,
        is_active = ?, tags_json = ?, specifications_json = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      String(b.name).trim(),
      String(b.nameBn || ''),
      String(b.sku).trim(),
      resolvedCategoryId,
      b.brandId ? Number(b.brandId) : null,
      String(b.description || ''),
      String(b.descriptionBn || ''),
      Number(b.regularPrice),
      b.salePrice !== null && b.salePrice !== '' && b.salePrice !== undefined ? Number(b.salePrice) : null,
      b.isFeatured ? 1 : 0,
      b.isBestSeller ? 1 : 0,
      b.isTrending ? 1 : 0,
      b.isNewArrival ? 1 : 0,
      b.isActive === false ? 0 : 1,
      JSON.stringify(Array.isArray(b.tags) ? b.tags : []),
      JSON.stringify(Array.isArray(b.specifications) ? b.specifications : []),
      productId
    );

    if (Array.isArray(b.images)) {
      db.prepare('DELETE FROM product_images WHERE product_id = ?').run(productId);
      const insImg = db.prepare('INSERT INTO product_images (product_id, url, alt, sort_order) VALUES (?, ?, ?, ?)');
      b.images.forEach((url: string, idx: number) => {
        const safe = normalizeSafeUrl(String(url));
        if (safe) insImg.run(productId, safe, String(b.name), idx);
      });
    }

    if (Array.isArray(b.variants) && b.variants.length > 0) {
      db.prepare('DELETE FROM product_variants WHERE product_id = ?').run(productId);
      const insVar = db.prepare(
        'INSERT INTO product_variants (product_id, sku, color, color_hex, size, price_override, stock_quantity) VALUES (?, ?, ?, ?, ?, ?, ?)'
      );
      const insInv = db.prepare('INSERT INTO inventory (product_id, variant_id, available_qty) VALUES (?, ?, ?)');
      for (const v of b.variants) {
        const qty = Math.max(0, Number(v.stockQuantity ?? 0));
        const vr = insVar.run(
          productId,
          String(v.sku || b.sku),
          String(v.color || 'Default'),
          String(v.colorHex || '#111111'),
          String(v.size || 'Standard'),
          v.priceOverride ? Number(v.priceOverride) : null,
          qty
        );
        insInv.run(productId, Number(vr.lastInsertRowid), qty);
      }
    }

    logAdminAction(req.authUser, 'UPDATE_PRODUCT', 'product', productId, { name: b.name });
    emitDbChange({ entity: 'products', action: 'update', id: productId, scope: 'public' });
    res.json({ ok: true });
  });

  router.post('/admin/products/:id/duplicate', requirePermission('products.manage'), (req: AuthRequest, res) => {
    const sourceId = Number(req.params.id);
    const row = db.prepare('SELECT * FROM products WHERE id = ?').get(sourceId) as Record<string, unknown> | undefined;
    if (!row) return res.status(404).json({ error: 'Product not found.' });
    const suffix = Date.now().toString().slice(-4);
    const ins = db
      .prepare(`
        INSERT INTO products (
          name, name_bn, slug, sku, category_id, brand_id, description, description_bn,
          regular_price, sale_price, is_featured, is_best_seller, is_trending, is_new_arrival,
          is_active, tags_json, specifications_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `)
      .run(
        `${String(row.name)} (Copy)`,
        String(row.name_bn ?? ''),
        `${String(row.slug)}-copy-${suffix}`,
        `${String(row.sku)}-${suffix}`,
        Number(row.category_id),
        row.brand_id ? Number(row.brand_id) : null,
        String(row.description ?? ''),
        String(row.description_bn ?? ''),
        Number(row.regular_price),
        row.sale_price !== null && row.sale_price !== undefined ? Number(row.sale_price) : null,
        0,
        0,
        0,
        0,
        String(row.tags_json ?? '[]'),
        String(row.specifications_json ?? '[]')
      );
    const newId = Number(ins.lastInsertRowid);
    const imgs = db.prepare('SELECT * FROM product_images WHERE product_id = ?').all(sourceId) as Record<string, unknown>[];
    for (const img of imgs) {
      db.prepare('INSERT INTO product_images (product_id, url, alt, sort_order) VALUES (?, ?, ?, ?)').run(
        newId,
        String(img.url ?? ''),
        String(img.alt ?? ''),
        Number(img.sort_order ?? 0)
      );
    }
    const vars = db.prepare('SELECT * FROM product_variants WHERE product_id = ?').all(sourceId) as Record<string, unknown>[];
    for (const v of vars) {
      db.prepare('INSERT INTO product_variants (product_id, sku, color, color_hex, size, stock_quantity) VALUES (?, ?, ?, ?, ?, ?)').run(
        newId,
        `${String(v.sku)}-${suffix}`,
        String(v.color ?? 'Default'),
        String(v.color_hex ?? '#111111'),
        String(v.size ?? 'Standard'),
        Number(v.stock_quantity ?? 0)
      );
    }
    logAdminAction(req.authUser, 'DUPLICATE_PRODUCT', 'product', newId, { sourceId });
    emitDbChange({ entity: 'products', action: 'create', id: newId, scope: 'public' });
    res.status(201).json({ id: newId });
  });

  router.delete('/admin/products/:id', requirePermission('products.manage'), (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id, name FROM products WHERE id = ?').get(id) as { id: number; name: string } | undefined;
    if (!existing) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    db.exec('BEGIN TRANSACTION;');
    try {
      db.prepare('UPDATE order_items SET product_id = NULL WHERE product_id = ?').run(id);
      db.prepare('DELETE FROM products WHERE id = ?').run(id);
      db.exec('COMMIT;');
    } catch (err: unknown) {
      db.exec('ROLLBACK;');
      const msg = err instanceof Error ? err.message : 'Unable to delete product.';
      return res.status(500).json({ error: msg });
    }

    logAdminAction(req.authUser, 'DELETE_PRODUCT', 'product', id, { name: existing.name });
    emitDbChange({ entity: 'products', action: 'delete', id, scope: 'public' });
    res.json({ ok: true });
  });

  router.post('/admin/products/bulk-delete', requirePermission('products.manage'), (req: AuthRequest, res) => {
    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const ids = rawIds.map((v: unknown) => Number(v)).filter((n: number) => Number.isInteger(n) && n > 0);
    if (ids.length === 0) {
      return res.status(400).json({ error: 'Select at least one valid product to delete.' });
    }

    let deletedCount = 0;
    db.exec('BEGIN TRANSACTION;');
    try {
      const clearOrderItem = db.prepare('UPDATE order_items SET product_id = NULL WHERE product_id = ?');
      const delProduct = db.prepare('DELETE FROM products WHERE id = ?');
      for (const id of ids) {
        clearOrderItem.run(id);
        const info = delProduct.run(id);
        deletedCount += Number(info.changes || 0);
      }
      db.exec('COMMIT;');
    } catch (err: unknown) {
      db.exec('ROLLBACK;');
      const msg = err instanceof Error ? err.message : 'Unable to delete selected products.';
      return res.status(500).json({ error: msg });
    }

    logAdminAction(req.authUser, 'BULK_DELETE_PRODUCTS', 'product', ids.join(','), { count: deletedCount });
    emitDbChange({ entity: 'products', action: 'delete', scope: 'public' });
    res.json({ ok: true, deletedCount });
  });

  // ADMIN CATEGORIES & BRANDS
  router.get('/admin/categories', requirePermission('admin.access'), (_req, res) => {
    const categories = db
      .prepare(`
        SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) as product_count
        FROM categories c
        ORDER BY c.sort_order ASC, c.id ASC
      `)
      .all()
      .map((c) => ({
        id: Number(c.id),
        name: String(c.name),
        nameBn: String(c.name_bn || ''),
        slug: String(c.slug),
        description: String(c.description || ''),
        imageUrl: String(c.image_url || ''),
        parentId: c.parent_id ? Number(c.parent_id) : null,
        isVisible: Boolean(c.is_visible),
        sortOrder: Number(c.sort_order),
        productCount: Number(c.product_count || 0),
      }));
    const brands = db.prepare('SELECT * FROM brands ORDER BY name ASC').all();
    res.json({ categories, brands });
  });

  router.post('/admin/categories', requirePermission('categories.manage'), (req: AuthRequest, res) => {
    const { name, nameBn, description, imageUrl, parentId, isVisible, sortOrder } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Category name is required.' });
    const baseSlug = slugify(String(name));
    const slug = db.prepare('SELECT id FROM categories WHERE slug = ?').get(baseSlug)
      ? `${baseSlug}-${Date.now().toString().slice(-4)}`
      : baseSlug;
    const safeImg = normalizeSafeUrl(String(imageUrl || '')) || '/src/assets/images/product_jacket_overshirt_1796057530517.jpg';
    const r = db
      .prepare('INSERT INTO categories (name, name_bn, slug, description, image_url, parent_id, is_visible, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(
        String(name).trim(),
        String(nameBn || ''),
        slug,
        String(description || ''),
        safeImg,
        parentId ? Number(parentId) : null,
        isVisible === false ? 0 : 1,
        Number(sortOrder || 0)
      );
    const id = Number(r.lastInsertRowid);
    logAdminAction(req.authUser, 'CREATE_CATEGORY', 'category', id, { name });
    emitDbChange({ entity: 'categories', action: 'create', id, scope: 'public' });
    res.status(201).json({ id });
  });

  router.put('/admin/categories/:id', requirePermission('categories.manage'), (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    const { name, nameBn, description, imageUrl, parentId, isVisible, sortOrder } = req.body || {};
    const safeImg = normalizeSafeUrl(String(imageUrl || '')) || '/src/assets/images/product_jacket_overshirt_1796057530517.jpg';
    db.prepare(
      'UPDATE categories SET name = ?, name_bn = ?, description = ?, image_url = ?, parent_id = ?, is_visible = ?, sort_order = ? WHERE id = ?'
    ).run(
      String(name).trim(),
      String(nameBn || ''),
      String(description || ''),
      safeImg,
      parentId ? Number(parentId) : null,
      isVisible === false ? 0 : 1,
      Number(sortOrder || 0),
      id
    );
    logAdminAction(req.authUser, 'UPDATE_CATEGORY', 'category', id, { name });
    emitDbChange({ entity: 'categories', action: 'update', id, scope: 'public' });
    res.json({ ok: true });
  });

  router.delete('/admin/categories/:id', requirePermission('categories.manage'), (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id, name FROM categories WHERE id = ?').get(id) as { id: number; name: string } | undefined;
    if (!existing) {
      return res.status(404).json({ error: 'Category not found.' });
    }

    const reassignTo = req.query.reassignTo ? Number(req.query.reassignTo) : null;
    const force = req.query.force === 'true' || req.query.force === '1';
    const prodCount = (db.prepare('SELECT COUNT(*) as cnt FROM products WHERE category_id = ?').get(id) as { cnt: number }).cnt;

    if (prodCount > 0 && !force && !reassignTo) {
      return res.status(409).json({
        error: `This category has ${prodCount} assigned products. Reassign them or confirm deleting all products in this category.`,
        productCount: prodCount,
      });
    }

    if (reassignTo && reassignTo === id) {
      return res.status(400).json({ error: 'Select a different target category to reassign products.' });
    }

    db.exec('BEGIN TRANSACTION;');
    try {
      if (prodCount > 0 && reassignTo) {
        const target = db.prepare('SELECT id FROM categories WHERE id = ?').get(reassignTo);
        if (!target) {
          db.exec('ROLLBACK;');
          return res.status(404).json({ error: 'Target category for reassignment not found.' });
        }
        db.prepare("UPDATE products SET category_id = ?, updated_at = datetime('now') WHERE category_id = ?").run(reassignTo, id);
      } else if (prodCount > 0 && force) {
        const prodRows = db.prepare('SELECT id FROM products WHERE category_id = ?').all(id) as { id: number }[];
        for (const p of prodRows) {
          db.prepare('UPDATE order_items SET product_id = NULL WHERE product_id = ?').run(p.id);
        }
        db.prepare('DELETE FROM products WHERE category_id = ?').run(id);
      }

      db.prepare('DELETE FROM categories WHERE id = ?').run(id);
      db.exec('COMMIT;');
    } catch (err: unknown) {
      db.exec('ROLLBACK;');
      const msg = err instanceof Error ? err.message : 'Unable to delete category.';
      return res.status(500).json({ error: msg });
    }

    logAdminAction(req.authUser, 'DELETE_CATEGORY', 'category', id, { name: existing.name, reassignTo, force });
    emitDbChange({ entity: 'categories', action: 'delete', id, scope: 'public' });
    if (prodCount > 0) {
      emitDbChange({ entity: 'products', action: force ? 'delete' : 'update', scope: 'public' });
    }
    res.json({ ok: true });
  });

  router.post('/admin/brands', requirePermission('categories.manage'), (req: AuthRequest, res) => {
    const { name, description } = req.body || {};
    if (!name) return res.status(400).json({ error: 'Brand name required.' });
    const r = db.prepare('INSERT INTO brands (name, slug, description) VALUES (?, ?, ?)').run(
      String(name).trim(),
      slugify(String(name)),
      String(description || '')
    );
    const id = Number(r.lastInsertRowid);
    emitDbChange({ entity: 'brands', action: 'create', id, scope: 'public' });
    res.status(201).json({ id });
  });

  // ADMIN ORDERS, STATUS TRANSITIONS, INVOICES & REFUNDS
  router.get('/admin/orders', requirePermission('admin.access'), (_req, res) => {
    const rows = db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all();
    res.json({ orders: hydrateOrders(rows) });
  });

  router.put('/admin/orders/:id/status', requirePermission('orders.manage'), (req: AuthRequest, res) => {
    const orderId = Number(req.params.id);
    const { orderStatus, paymentStatus, trackingNumber, courierName, internalNotes, note } = req.body || {};
    const ord = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (!ord) return res.status(404).json({ error: 'Order not found.' });

    const validOrderStatuses: OrderStatus[] = [
      'Pending',
      'Confirmed',
      'Processing',
      'Packed',
      'Shipped',
      'Out for delivery',
      'Delivered',
      'Cancelled',
      'Returned',
      'Refunded',
    ];
    const validPaymentStatuses = ['Pending', 'Verified', 'Failed', 'Refunded'];
    if (orderStatus && !validOrderStatuses.includes(orderStatus)) {
      return res.status(400).json({ error: 'Invalid order status.' });
    }
    if (paymentStatus && !validPaymentStatuses.includes(paymentStatus)) {
      return res.status(400).json({ error: 'Invalid payment status.' });
    }

    const nextTracking =
      trackingNumber !== undefined ? (String(trackingNumber).trim() || null) : (ord.tracking_number ? String(ord.tracking_number) : null);
    const nextCourier =
      courierName !== undefined ? (String(courierName).trim() || null) : (ord.courier_name ? String(ord.courier_name) : null);
    const nextNotes =
      internalNotes !== undefined ? String(internalNotes) : (ord.internal_notes !== null && ord.internal_notes !== undefined ? String(ord.internal_notes) : null);

    db.prepare(`
      UPDATE orders SET
        order_status = COALESCE(?, order_status),
        payment_status = COALESCE(?, payment_status),
        tracking_number = ?,
        courier_name = ?,
        internal_notes = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      orderStatus || null,
      paymentStatus || null,
      nextTracking,
      nextCourier,
      nextNotes,
      orderId
    );

    if (paymentStatus && paymentStatus !== ord.payment_status) {
      db.prepare('UPDATE payments SET status = ? WHERE order_id = ?').run(String(paymentStatus), orderId);
      db.prepare('INSERT INTO order_status_history (order_id, status, note) VALUES (?, ?, ?)').run(
        orderId,
        String(orderStatus || ord.order_status),
        `Payment status marked as ${paymentStatus} (${String(ord.payment_method)}) by ${req.authUser!.name}`
      );
    }

    if (orderStatus && orderStatus !== ord.order_status) {
      db.prepare('INSERT INTO order_status_history (order_id, status, note) VALUES (?, ?, ?)').run(
        orderId,
        String(orderStatus),
        String(note || `Order updated to ${orderStatus} by ${req.authUser!.name}`)
      );
      if (ord.user_id) {
        db.prepare('INSERT INTO notifications (user_id, title, message, type, link) VALUES (?, ?, ?, ?, ?)').run(
          Number(ord.user_id),
          `Order ${ord.order_number} · ${orderStatus}`,
          `Your order status has changed to ${orderStatus}.`,
          'order',
          `/track?order=${ord.order_number}`
        );
      }
    }

    logAdminAction(req.authUser, 'UPDATE_ORDER', 'order', orderId, { orderStatus, paymentStatus });
    emitDbChange({
      entity: 'orders',
      action: 'update',
      id: orderId,
      scope: 'admin',
      userId: ord.user_id ? Number(ord.user_id) : null,
      orderNumber: String(ord.order_number),
    });
    res.json({ ok: true });
  });

  router.post('/admin/orders/:id/refund', requirePermission('payments.manage'), (req: AuthRequest, res) => {
    const orderId = Number(req.params.id);
    const { amount, reason } = req.body || {};
    const ord = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown> | undefined;
    if (!ord) return res.status(404).json({ error: 'Order not found.' });
    const pay = db.prepare('SELECT id FROM payments WHERE order_id = ? LIMIT 1').get(orderId) as { id: number } | undefined;

    const refundAmount = Number(amount || ord.total_amount);
    db.prepare('INSERT INTO refunds (order_id, payment_id, amount, reason, status, processed_by) VALUES (?, ?, ?, ?, ?, ?)').run(
      orderId,
      pay?.id ?? null,
      refundAmount,
      String(reason || 'Customer return approved'),
      'Processed',
      req.authUser!.id
    );
    db.prepare("UPDATE orders SET order_status = 'Refunded', payment_status = 'Refunded', updated_at = datetime('now') WHERE id = ?").run(
      orderId
    );
    db.prepare('INSERT INTO order_status_history (order_id, status, note) VALUES (?, ?, ?)').run(
      orderId,
      'Refunded',
      `Refund of ৳${refundAmount.toLocaleString()} processed: ${reason || 'Approved'}`
    );
    if (pay) {
      db.prepare("UPDATE payments SET status = 'Refunded' WHERE id = ?").run(pay.id);
    }
    logAdminAction(req.authUser, 'PROCESS_REFUND', 'order', orderId, { refundAmount, reason });
    emitDbChange({
      entity: 'orders',
      action: 'update',
      id: orderId,
      scope: 'admin',
      userId: ord.user_id ? Number(ord.user_id) : null,
      orderNumber: String(ord.order_number),
    });
    emitDbChange({ entity: 'payments', action: 'update', id: orderId, scope: 'admin' });
    res.json({ ok: true });
  });

  // ADMIN INVENTORY
  router.get('/admin/inventory', requirePermission('admin.access'), (_req, res) => {
    const items = db
      .prepare(`
        SELECT pv.id as variant_id, p.id as product_id, p.name as product_name, pv.sku, pv.color, pv.size,
               pv.stock_quantity, COALESCE(inv.low_stock_threshold, 5) as low_stock_threshold
        FROM product_variants pv
        JOIN products p ON p.id = pv.product_id
        LEFT JOIN inventory inv ON inv.variant_id = pv.id
        ORDER BY pv.stock_quantity ASC, p.name ASC
      `)
      .all();

    const logs = db
      .prepare(`
        SELECT il.*, p.name as product_name, pv.color, pv.size, u.email as actor_email
        FROM inventory_logs il
        JOIN products p ON p.id = il.product_id
        LEFT JOIN product_variants pv ON pv.id = il.variant_id
        LEFT JOIN users u ON u.id = il.actor_user_id
        ORDER BY il.created_at DESC LIMIT 40
      `)
      .all();

    res.json({ items, logs });
  });

  router.post('/admin/inventory/adjust', requirePermission('inventory.manage'), (req: AuthRequest, res) => {
    const { variantId, adjustment, reason } = req.body || {};
    const delta = Math.trunc(Number(adjustment));
    if (!variantId || !Number.isFinite(delta) || delta === 0) {
      return res.status(400).json({ error: 'Valid variant ID and non-zero adjustment quantity required.' });
    }
    const v = db.prepare('SELECT id, product_id, stock_quantity FROM product_variants WHERE id = ?').get(Number(variantId)) as
      | { id: number; product_id: number; stock_quantity: number }
      | undefined;
    if (!v) return res.status(404).json({ error: 'Variant not found.' });

    const newQty = Math.max(0, v.stock_quantity + delta);
    db.prepare('UPDATE product_variants SET stock_quantity = ? WHERE id = ?').run(newQty, v.id);
    db.prepare("UPDATE inventory SET available_qty = ?, updated_at = datetime('now') WHERE variant_id = ?").run(newQty, v.id);
    db.prepare(
      'INSERT INTO inventory_logs (product_id, variant_id, change_qty, previous_qty, new_qty, reason, actor_user_id) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(v.product_id, v.id, newQty - v.stock_quantity, v.stock_quantity, newQty, String(reason || 'Manual Adjustment'), req.authUser!.id);

    logAdminAction(req.authUser, 'ADJUST_STOCK', 'variant', v.id, { delta, newQty, reason });
    emitDbChange({ entity: 'inventory', action: 'update', id: v.product_id, scope: 'public' });
    res.json({ ok: true, newQty });
  });

  // ADMIN CUSTOMERS
  router.get('/admin/customers', requirePermission('customers.manage'), (_req, res) => {
    const customers = db
      .prepare(`
        SELECT u.id, u.name, u.email, u.phone, u.email_verified, u.is_active, u.created_at,
               r.name as role_name, r.slug as role_slug, r.id as role_id,
               (SELECT COUNT(*) FROM orders o WHERE o.user_id = u.id OR LOWER(o.customer_email) = LOWER(u.email)) as order_count,
               (SELECT COALESCE(SUM(total_amount), 0) FROM orders o WHERE (o.user_id = u.id OR LOWER(o.customer_email) = LOWER(u.email)) AND o.order_status != 'Cancelled') as total_spent
        FROM users u
        JOIN roles r ON r.id = u.role_id
        ORDER BY u.created_at DESC
      `)
      .all();
    res.json({ customers });
  });

  router.put('/admin/customers/:id/toggle', requirePermission('customers.manage'), (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    if (id === req.authUser!.id) {
      return res.status(400).json({ error: 'You cannot deactivate your own active session.' });
    }
    db.prepare('UPDATE users SET is_active = CASE WHEN is_active = 1 THEN 0 ELSE 1 END WHERE id = ?').run(id);
    logAdminAction(req.authUser, 'TOGGLE_USER_STATUS', 'user', id);
    emitDbChange({ entity: 'customers', action: 'update', id, scope: 'admin' });
    res.json({ ok: true });
  });

  // ADMIN COUPONS
  router.get('/admin/coupons', requirePermission('admin.access'), (_req, res) => {
    const coupons = db.prepare('SELECT * FROM coupons ORDER BY id DESC').all().map((c) => ({
      id: Number(c.id),
      code: String(c.code),
      discountType: String(c.discount_type),
      discountValue: Number(c.discount_value),
      minOrderAmount: Number(c.min_order_amount),
      maxDiscount: c.max_discount !== null ? Number(c.max_discount) : null,
      startDate: String(c.start_date),
      expiryDate: String(c.expiry_date),
      usageLimit: Number(c.usage_limit),
      perCustomerLimit: Number(c.per_customer_limit),
      usedCount: Number(c.used_count),
      isActive: Boolean(c.is_active),
    }));
    res.json({ coupons });
  });

  router.post('/admin/coupons', requirePermission('coupons.manage'), (req: AuthRequest, res) => {
    const b = req.body || {};
    if (!b.code || !b.discountValue || !b.startDate || !b.expiryDate) {
      return res.status(400).json({ error: 'Code, discount value, start date, and expiry date are required.' });
    }
    const r = db
      .prepare(`
        INSERT INTO coupons (code, discount_type, discount_value, min_order_amount, max_discount, start_date, expiry_date, usage_limit, per_customer_limit, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        String(b.code).trim().toUpperCase(),
        b.discountType === 'fixed' ? 'fixed' : 'percentage',
        Number(b.discountValue),
        Number(b.minOrderAmount || 0),
        b.maxDiscount ? Number(b.maxDiscount) : null,
        String(b.startDate),
        String(b.expiryDate),
        Number(b.usageLimit || 100),
        Number(b.perCustomerLimit || 1),
        b.isActive === false ? 0 : 1
      );
    const id = Number(r.lastInsertRowid);
    logAdminAction(req.authUser, 'CREATE_COUPON', 'coupon', id, { code: b.code });
    emitDbChange({ entity: 'coupons', action: 'create', id, scope: 'admin' });
    res.status(201).json({ id });
  });

  router.delete('/admin/coupons/:id', requirePermission('coupons.manage'), (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM coupons WHERE id = ?').run(id);
    emitDbChange({ entity: 'coupons', action: 'delete', id, scope: 'admin' });
    res.json({ ok: true });
  });

  // ADMIN BANNERS & CMS PAGES
  router.get('/admin/content', requirePermission('admin.access'), (_req, res) => {
    const banners = db.prepare('SELECT * FROM banners ORDER BY sort_order ASC, id ASC').all().map((b) => ({
      id: Number(b.id),
      title: String(b.title),
      titleBn: String(b.title_bn || ''),
      subtitle: String(b.subtitle || ''),
      subtitleBn: String(b.subtitle_bn || ''),
      ctaText: String(b.cta_text),
      ctaLink: String(b.cta_link),
      imageUrl: String(b.image_url),
      placement: String(b.placement),
      isActive: Boolean(b.is_active),
      sortOrder: Number(b.sort_order),
    }));
    const pages = db.prepare('SELECT * FROM cms_pages ORDER BY slug ASC').all().map((p) => ({
      slug: String(p.slug),
      title: String(p.title),
      content: String(p.content),
      updatedAt: String(p.updated_at),
    }));
    res.json({ banners, pages });
  });

  router.post('/admin/banners', requirePermission('content.manage'), (req: AuthRequest, res) => {
    const b = req.body || {};
    const safeImg = normalizeSafeUrl(String(b.imageUrl || '')) || '/src/assets/images/hero_shokh_campaign_1796057529879.jpg';
    const r = db
      .prepare(`
        INSERT INTO banners (title, title_bn, subtitle, subtitle_bn, cta_text, cta_link, image_url, placement, is_active, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        String(b.title || 'New Campaign'),
        String(b.titleBn || ''),
        String(b.subtitle || ''),
        String(b.subtitleBn || ''),
        String(b.ctaText || 'Explore'),
        String(b.ctaLink || '/shop'),
        safeImg,
        String(b.placement || 'promo'),
        b.isActive === false ? 0 : 1,
        Number(b.sortOrder || 1)
      );
    const id = Number(r.lastInsertRowid);
    logAdminAction(req.authUser, 'CREATE_BANNER', 'banner', id);
    emitDbChange({ entity: 'content', action: 'create', id, scope: 'public' });
    res.status(201).json({ id });
  });

  router.put('/admin/banners/:id', requirePermission('content.manage'), (req: AuthRequest, res) => {
    const b = req.body || {};
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id FROM banners WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ error: 'Banner not found.' });
    const safeImg = normalizeSafeUrl(String(b.imageUrl || '')) || '/assets/aistudio/image_7ba76d07.png';
    db.prepare(`
      UPDATE banners SET title = ?, title_bn = ?, subtitle = ?, subtitle_bn = ?, cta_text = ?, cta_link = ?, image_url = ?, placement = ?, is_active = ?, sort_order = COALESCE(?, sort_order)
      WHERE id = ?
    `).run(
      String(b.title || 'SHOKH Campaign'),
      String(b.titleBn || ''),
      String(b.subtitle || ''),
      String(b.subtitleBn || ''),
      String(b.ctaText || 'Shop Now'),
      String(b.ctaLink || '/shop'),
      safeImg,
      String(b.placement || 'hero'),
      b.isActive === false ? 0 : 1,
      b.sortOrder !== undefined ? Number(b.sortOrder) : null,
      id
    );
    logAdminAction(req.authUser, 'UPDATE_BANNER', 'banner', id, { title: b.title });
    emitDbChange({ entity: 'content', action: 'update', id, scope: 'public' });
    res.json({ ok: true });
  });

  router.delete('/admin/banners/:id', requirePermission('content.manage'), (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare('SELECT id, title FROM banners WHERE id = ?').get(id) as { id: number; title: string } | undefined;
    if (!existing) return res.status(404).json({ error: 'Banner not found.' });
    db.prepare('DELETE FROM banners WHERE id = ?').run(id);
    logAdminAction(req.authUser, 'DELETE_BANNER', 'banner', id, { title: existing.title });
    emitDbChange({ entity: 'content', action: 'delete', id, scope: 'public' });
    res.json({ ok: true });
  });

  router.put('/admin/pages/:slug', requirePermission('content.manage'), (req: AuthRequest, res) => {
    const { title, content } = req.body || {};
    db.prepare("UPDATE cms_pages SET title = ?, content = ?, updated_at = datetime('now') WHERE slug = ?").run(
      String(title),
      String(content),
      req.params.slug
    );
    logAdminAction(req.authUser, 'UPDATE_CMS_PAGE', 'page', req.params.slug);
    emitDbChange({ entity: 'content', action: 'update', id: String(req.params.slug), scope: 'public' });
    res.json({ ok: true });
  });

  // ADMIN PAYMENTS & SHIPPING
  router.get('/admin/payments', requirePermission('admin.access'), (_req, res) => {
    const payments = db
      .prepare(`
        SELECT p.*, o.order_number, o.customer_name
        FROM payments p
        LEFT JOIN orders o ON o.id = p.order_id
        ORDER BY p.created_at DESC
      `)
      .all();
    const refunds = db
      .prepare(`
        SELECT r.*, o.order_number
        FROM refunds r
        JOIN orders o ON o.id = r.order_id
        ORDER BY r.created_at DESC
      `)
      .all();
    res.json({ payments, refunds });
  });

  router.get('/admin/shipping', requirePermission('admin.access'), (_req, res) => {
    const methods = db.prepare('SELECT * FROM shipping_methods ORDER BY id ASC').all();
    const zones = db.prepare('SELECT * FROM shipping_zones ORDER BY division ASC, district ASC').all();
    res.json({ methods, zones });
  });

  router.post('/admin/shipping/zones', requirePermission('shipping.manage'), (req: AuthRequest, res) => {
    const { division, district, deliveryCharge, freeShippingThreshold, estimatedDays } = req.body || {};
    if (!division || !district) return res.status(400).json({ error: 'Division and district required.' });
    db.prepare(`
      INSERT INTO shipping_zones (division, district, delivery_charge, free_shipping_threshold, estimated_days, is_active)
      VALUES (?, ?, ?, ?, ?, 1)
      ON CONFLICT(division, district) DO UPDATE SET
        delivery_charge = excluded.delivery_charge,
        free_shipping_threshold = excluded.free_shipping_threshold,
        estimated_days = excluded.estimated_days
    `).run(
      String(division),
      String(district),
      Number(deliveryCharge || 100),
      Number(freeShippingThreshold || 5000),
      String(estimatedDays || '2-3 days')
    );
    logAdminAction(req.authUser, 'UPSERT_SHIPPING_ZONE', 'shipping_zone', `${division}-${district}`);
    emitDbChange({ entity: 'shipping', action: 'update', scope: 'public' });
    res.json({ ok: true });
  });

  // ADMIN REVIEWS MODERATION
  router.get('/admin/reviews', requirePermission('admin.access'), (_req, res) => {
    const reviews = db
      .prepare(`
        SELECT r.*, p.name as product_name
        FROM reviews r
        JOIN products p ON p.id = r.product_id
        ORDER BY r.created_at DESC
      `)
      .all();
    res.json({ reviews });
  });

  router.put('/admin/reviews/:id/toggle', requirePermission('content.manage'), (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('UPDATE reviews SET is_approved = CASE WHEN is_approved = 1 THEN 0 ELSE 1 END WHERE id = ?').run(id);
    emitDbChange({ entity: 'reviews', action: 'update', id, scope: 'public' });
    res.json({ ok: true });
  });

  router.delete('/admin/reviews/:id', requirePermission('content.manage'), (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    db.prepare('DELETE FROM reviews WHERE id = ?').run(id);
    emitDbChange({ entity: 'reviews', action: 'delete', id, scope: 'public' });
    res.json({ ok: true });
  });

  // ADMIN SETTINGS, ROLES, REPORTS & LOGS
  router.get('/admin/settings', requirePermission('admin.access'), (_req, res) => {
    res.json({ settings: getStoreSettings() });
  });

  router.put('/admin/settings', requirePermission('settings.manage'), (req: AuthRequest, res) => {
    const s = req.body || {};
    db.prepare(`
      UPDATE store_settings SET
        store_name = ?, store_email = ?, store_phone = ?, store_address = ?,
        currency = ?, currency_symbol = ?, tax_rate = ?, free_shipping_threshold = ?,
        announcement_text = ?, announcement_text_bn = ?, seo_title = ?, seo_description = ?,
        social_links_json = ?, payment_gateways_json = ?, notifications_enabled = ?
      WHERE id = 1
    `).run(
      String(s.storeName || 'SHOKH'),
      String(s.storeEmail || 'support@shokh.com.bd'),
      String(s.storePhone || '+880 1601-378598'),
      String(s.storeAddress || ''),
      String(s.currency || 'BDT'),
      String(s.currencySymbol || '৳'),
      Number(s.taxRate || 0),
      Number(s.freeShippingThreshold || 5000),
      String(s.announcementText || ''),
      String(s.announcementTextBn || ''),
      String(s.seoTitle || ''),
      String(s.seoDescription || ''),
      JSON.stringify(s.socialLinks || {}),
      JSON.stringify({
        codEnabled: s.paymentGateways?.codEnabled !== false,
        whatsappEnabled: s.paymentGateways?.whatsappEnabled !== false,
        bkashEnabled: s.paymentGateways?.bkashEnabled !== false,
        nagadEnabled: s.paymentGateways?.nagadEnabled !== false,
        sslcommerzEnabled: s.paymentGateways?.sslcommerzEnabled !== false,
        cardEnabled: s.paymentGateways?.cardEnabled !== false,
      }),
      s.notificationsEnabled === false ? 0 : 1
    );
    logAdminAction(req.authUser, 'UPDATE_STORE_SETTINGS', 'settings', 1);
    emitDbChange({ entity: 'settings', action: 'update', id: 1, scope: 'public' });
    res.json({ settings: getStoreSettings() });
  });

  router.get('/admin/roles', requirePermission('admin.access'), (_req, res) => {
    const roles = db.prepare('SELECT * FROM roles ORDER BY id ASC').all().map((r) => {
      const perms = db
        .prepare('SELECT p.code FROM permissions p JOIN role_permissions rp ON rp.permission_id = p.id WHERE rp.role_id = ?')
        .all(Number(r.id)) as { code: string }[];
      return {
        id: Number(r.id),
        name: String(r.name),
        slug: String(r.slug),
        description: String(r.description),
        permissions: perms.map((p) => p.code),
      };
    });
    const permissions = db.prepare('SELECT * FROM permissions ORDER BY module ASC, id ASC').all();
    res.json({ roles, permissions });
  });

  router.put('/admin/users/:id/role', requirePermission('roles.manage'), (req: AuthRequest, res) => {
    const targetId = Number(req.params.id);
    const { roleId } = req.body || {};
    if (targetId === req.authUser!.id) {
      return res.status(400).json({ error: 'Cannot reassign your own active Super Admin role.' });
    }
    db.prepare('UPDATE users SET role_id = ? WHERE id = ?').run(Number(roleId), targetId);
    logAdminAction(req.authUser, 'ASSIGN_ROLE', 'user', targetId, { roleId });
    emitDbChange({ entity: 'roles', action: 'update', id: targetId, scope: 'admin' });
    res.json({ ok: true });
  });

  router.get('/admin/reports', requirePermission('reports.view'), (_req, res) => {
    const dailySales = db
      .prepare(`
        SELECT strftime('%Y-%m-%d', created_at) as period, COUNT(*) as orders, COALESCE(SUM(total_amount), 0) as revenue
        FROM orders WHERE order_status != 'Cancelled'
        GROUP BY period ORDER BY period DESC LIMIT 30
      `)
      .all();
    const monthlySales = db
      .prepare(`
        SELECT strftime('%Y-%m', created_at) as period, COUNT(*) as orders, COALESCE(SUM(total_amount), 0) as revenue
        FROM orders WHERE order_status != 'Cancelled'
        GROUP BY period ORDER BY period DESC LIMIT 12
      `)
      .all();
    const productPerformance = db
      .prepare(`
        SELECT p.name, p.sku, COALESCE(SUM(oi.quantity), 0) as units_sold, COALESCE(SUM(oi.total_price), 0) as revenue
        FROM products p
        LEFT JOIN order_items oi ON oi.product_id = p.id
        GROUP BY p.id ORDER BY revenue DESC
      `)
      .all();
    res.json({ dailySales, monthlySales, productPerformance });
  });

  return router;
}
