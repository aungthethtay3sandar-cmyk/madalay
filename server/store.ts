import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_PAYMENT_CONFIG,
  DEFAULT_SETTINGS,
  DEFAULT_USER_GUIDE_CONFIG,
  INITIAL_COUPONS,
  INITIAL_INTEGRATIONS,
  INITIAL_MENU_30,
  MASTER_ADMIN_EMAIL,
} from '../src/lib/seedData.ts';
import type {
  AppSettings,
  Coupon,
  IntegrationNode,
  MenuItem,
  Order,
  PaymentConfig,
  PublicUser,
  UserGuideConfig,
  UserRole,
} from '../src/types.ts';

export { MASTER_ADMIN_EMAIL };

export interface StoredUser extends PublicUser {
  passwordHash: string;
}

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
}

export interface DatabaseState {
  users: StoredUser[];
  menu: MenuItem[];
  orders: Order[];
  coupons: Coupon[];
  integrations: IntegrationNode[];
  settings: AppSettings;
  paymentConfig: PaymentConfig;
  userGuide?: UserGuideConfig;
  smtpConfig?: SmtpConfig | null;
  ordersResetAt?: string | null;
}

const DATA_DIR = path.resolve('data');
const DB_FILE = path.join(DATA_DIR, 'restaurant-store.json');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!password || !storedHash) return false;
  const isScryptFormat = /^[0-9a-f]{32}:[0-9a-f]{128}$/i.test(storedHash);
  if (isScryptFormat) {
    const [salt, key] = storedHash.split(':');
    const derived = crypto.scryptSync(password, salt, 64);
    const keyBuf = Buffer.from(key, 'hex');
    if (derived.length !== keyBuf.length) return false;
    return crypto.timingSafeEqual(derived, keyBuf);
  }
  const isSha256Format = /^[0-9a-f]{64}$/i.test(storedHash);
  if (isSha256Format) {
    const shaHex = crypto.createHash('sha256').update(password, 'utf-8').digest('hex');
    const a = Buffer.from(shaHex, 'hex');
    const b = Buffer.from(storedHash.toLowerCase(), 'hex');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const a = Buffer.from(password, 'utf-8');
  const b = Buffer.from(storedHash, 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function needsPasswordRehash(storedHash: string): boolean {
  return !/^[0-9a-f]{32}:[0-9a-f]{128}$/i.test(storedHash);
}

export function toPublicUser(user: StoredUser): PublicUser {
  const { passwordHash: _ignored, ...pub } = user;
  return pub;
}

export function resolveRole(email: string): UserRole {
  return email.trim().toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase()
    ? 'admin'
    : 'customer';
}

function createInitialState(): DatabaseState {
  return {
    users: [],
    menu: [...INITIAL_MENU_30],
    orders: [],
    coupons: [...INITIAL_COUPONS],
    integrations: [...INITIAL_INTEGRATIONS],
    settings: { ...DEFAULT_SETTINGS },
    paymentConfig: {
      ...DEFAULT_PAYMENT_CONFIG,
      methods: [],
    },
    userGuide: {
      ...DEFAULT_USER_GUIDE_CONFIG,
      buttons: DEFAULT_USER_GUIDE_CONFIG.buttons.map((b) => ({ ...b })),
    },
  };
}

let cachedState: DatabaseState | null = null;

export function getDb(): DatabaseState {
  if (cachedState) return cachedState;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as DatabaseState;
      for (const u of parsed.users) {
        u.role = resolveRole(u.email);
      }
      if (!parsed.paymentConfig) {
        parsed.paymentConfig = {
          ...DEFAULT_PAYMENT_CONFIG,
          methods: [],
        };
      } else if (!Array.isArray(parsed.paymentConfig.methods)) {
        parsed.paymentConfig.methods = [];
      }
      if (!parsed.userGuide || !Array.isArray(parsed.userGuide.buttons)) {
        parsed.userGuide = {
          ...DEFAULT_USER_GUIDE_CONFIG,
          buttons: DEFAULT_USER_GUIDE_CONFIG.buttons.map((b) => ({ ...b })),
        };
      }
      cachedState = parsed;
      return cachedState;
    }
  } catch (err) {
    console.error('Failed to read DB file, creating clean state:', err);
  }
  cachedState = createInitialState();
  saveDb(cachedState);
  return cachedState;
}

export function saveDb(state: DatabaseState): void {
  cachedState = state;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function resetOrdersAndDailyLedger(): { clearedOrders: number; resetAt: string } {
  const db = getDb();
  const clearedOrders = db.orders.length;
  const resetAt = new Date().toISOString();
  db.orders = [];
  db.ordersResetAt = resetAt;
  db.coupons = db.coupons.map((c) => ({ ...c, usageCount: 0 }));
  saveDb(db);
  return { clearedOrders, resetAt };
}

// --- Supabase REST Persistence Bridge ---
function resolveSupabaseKey(): string {
  return (
    process.env.SUPABASE_SECRET_KEY ||
    process.env.SUPABASE_API_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim();
}

function isPublishableKey(key: string): boolean {
  return key.startsWith('sb_publishable_');
}

function getSupabaseConfig(): { baseUrl: string; secretKey: string; publishable: boolean } | null {
  const rawUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const secretKey = resolveSupabaseKey();
  if (!rawUrl || !secretKey) return null;
  const baseUrl = rawUrl.endsWith('/rest/v1') ? rawUrl : `${rawUrl}/rest/v1`;
  return { baseUrl, secretKey, publishable: isPublishableKey(secretKey) };
}

function getSupabaseAuthConfig(): {
  authBaseUrl: string;
  secretKey: string;
  publishable: boolean;
} | null {
  const rawUrl = (process.env.SUPABASE_URL || '')
    .trim()
    .replace(/\/rest\/v1\/?$/, '')
    .replace(/\/+$/, '');
  const secretKey = resolveSupabaseKey();
  if (!rawUrl || !secretKey) return null;
  return {
    authBaseUrl: `${rawUrl}/auth/v1`,
    secretKey,
    publishable: isPublishableKey(secretKey),
  };
}

export interface SupabaseAuthUser {
  id: string;
  email: string;
  created_at?: string;
  user_metadata?: {
    name?: string;
    location?: string;
  };
}

export async function verifySupabaseAuthPassword(
  email: string,
  password: string
): Promise<
  | { status: 'ok'; authUser: SupabaseAuthUser }
  | { status: 'invalid_credentials' }
  | { status: 'unavailable' }
> {
  const cfg = getSupabaseAuthConfig();
  if (!cfg) return { status: 'unavailable' };
  try {
    const resp = await fetch(`${cfg.authBaseUrl}/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: cfg.secretKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: email.trim().toLowerCase(),
        password,
      }),
    });
    const data = (await resp.json().catch(() => null)) as any;
    if (resp.ok && data?.user?.id) {
      return { status: 'ok', authUser: data.user as SupabaseAuthUser };
    }
    if (resp.status === 400 || resp.status === 401 || resp.status === 422) {
      return { status: 'invalid_credentials' };
    }
    return { status: 'unavailable' };
  } catch {
    return { status: 'unavailable' };
  }
}

export async function findSupabaseAuthUserByEmail(
  email: string
): Promise<SupabaseAuthUser | null> {
  const cfg = getSupabaseAuthConfig();
  if (!cfg || cfg.publishable) return null;
  const cleanEmail = email.trim().toLowerCase();
  try {
    const resp = await fetch(`${cfg.authBaseUrl}/admin/users?page=1&per_page=1000`, {
      method: 'GET',
      headers: {
        apikey: cfg.secretKey,
        Authorization: `Bearer ${cfg.secretKey}`,
      },
    });
    if (!resp.ok) return null;
    const data = (await resp.json().catch(() => null)) as any;
    const users: SupabaseAuthUser[] = Array.isArray(data?.users) ? data.users : [];
    return users.find((u) => (u.email || '').toLowerCase() === cleanEmail) || null;
  } catch {
    return null;
  }
}

export async function createSupabaseAuthUser(input: {
  email: string;
  password: string;
  name: string;
  location: string;
}): Promise<{ ok: boolean; authUser?: SupabaseAuthUser; error?: string; conflict?: boolean }> {
  const cfg = getSupabaseAuthConfig();
  if (!cfg) return { ok: false, error: 'Supabase Auth not configured' };
  try {
    const endpoint = cfg.publishable
      ? `${cfg.authBaseUrl}/signup`
      : `${cfg.authBaseUrl}/admin/users`;
    const headers: Record<string, string> = {
      apikey: cfg.secretKey,
      'Content-Type': 'application/json',
    };
    if (!cfg.publishable) {
      headers.Authorization = `Bearer ${cfg.secretKey}`;
    }
    const payload = cfg.publishable
      ? {
          email: input.email.trim().toLowerCase(),
          password: input.password,
          data: {
            name: input.name,
            location: input.location,
          },
        }
      : {
          email: input.email.trim().toLowerCase(),
          password: input.password,
          email_confirm: true,
          user_metadata: {
            name: input.name,
            location: input.location,
          },
        };

    const resp = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    const data = (await resp.json().catch(() => null)) as any;
    const createdUser = data?.user?.id ? data.user : data?.id ? data : null;
    if (resp.ok && createdUser) {
      return { ok: true, authUser: createdUser as SupabaseAuthUser };
    }
    const msg = data?.msg || data?.message || data?.error_description || 'Registration failed';
    const isConflict =
      resp.status === 422 ||
      String(data?.error_code || '').includes('exists') ||
      String(msg).toLowerCase().includes('already');
    return { ok: false, error: msg, conflict: isConflict };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Supabase Auth request failed' };
  }
}

export async function updateSupabaseAuthPassword(uid: string, newPassword: string): Promise<void> {
  const cfg = getSupabaseAuthConfig();
  if (!cfg || cfg.publishable || !/^[0-9a-f-]{36}$/i.test(uid)) return;
  try {
    await fetch(`${cfg.authBaseUrl}/admin/users/${encodeURIComponent(uid)}`, {
      method: 'PUT',
      headers: {
        apikey: cfg.secretKey,
        Authorization: `Bearer ${cfg.secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ password: newPassword }),
    });
  } catch {
    // non-blocking
  }
}

export async function deleteSupabaseAuthUser(uid: string): Promise<void> {
  const cfg = getSupabaseAuthConfig();
  if (!cfg || cfg.publishable || !/^[0-9a-f-]{36}$/i.test(uid)) return;
  try {
    await fetch(`${cfg.authBaseUrl}/admin/users/${encodeURIComponent(uid)}`, {
      method: 'DELETE',
      headers: {
        apikey: cfg.secretKey,
        Authorization: `Bearer ${cfg.secretKey}`,
      },
    });
  } catch {
    // non-blocking
  }
}

async function sbFetch(
  subPath: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body?: unknown,
  extraHeaders: Record<string, string> = {}
): Promise<{ ok: boolean; status: number; data: any }> {
  const cfg = getSupabaseConfig();
  if (!cfg) return { ok: false, status: 0, data: null };
  try {
    const headers: Record<string, string> = {
      apikey: cfg.secretKey,
      'Content-Type': 'application/json',
      ...extraHeaders,
    };
    if (!cfg.publishable) {
      headers.Authorization = `Bearer ${cfg.secretKey}`;
    }
    const resp = await fetch(`${cfg.baseUrl}/${subPath}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await resp.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { ok: resp.ok, status: resp.status, data };
  } catch {
    return { ok: false, status: 500, data: null };
  }
}

export async function checkSupabaseHealth(): Promise<{
  configured: boolean;
  connected: boolean;
}> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    return { configured: false, connected: false };
  }
  const ping = await sbFetch('app_settings?id=eq.global&select=id', 'GET');
  return {
    configured: true,
    connected: ping.ok,
  };
}

export async function syncStateToSupabase(opts?: {
  user?: StoredUser;
  deleteUserId?: string;
  menuItem?: MenuItem;
  deleteMenuId?: string;
  coupon?: Coupon;
  deleteCouponId?: string;
  order?: Order;
  integration?: IntegrationNode;
  deleteIntegrationId?: string;
  settings?: AppSettings;
  paymentConfig?: PaymentConfig;
  userGuide?: UserGuideConfig;
  smtpConfig?: SmtpConfig | null;
  seedAll?: boolean;
}): Promise<void> {
  if (!getSupabaseConfig() || !opts) return;

  const upsert = (table: string, rows: unknown) =>
    sbFetch(`${table}?on_conflict=id`, 'POST', rows, {
      Prefer: 'resolution=merge-duplicates,return=minimal',
    });

  const del = (table: string, id: string) =>
    sbFetch(`${table}?id=eq.${encodeURIComponent(id)}`, 'DELETE', undefined, {
      Prefer: 'return=minimal',
    });

  if (opts.seedAll) {
    const db = getDb();
    const tasks: Array<Promise<unknown>> = [
      upsert(
        'menu_items',
        db.menu.map((m) => ({
          id: m.id,
          name_en: m.nameEn,
          name_my: m.nameMy,
          description_en: m.descriptionEn,
          description_my: m.descriptionMy,
          category: m.category,
          price_mmk: m.priceMmk,
          image_url: m.imageUrl,
          spice_level: m.spiceLevel,
          is_signature: m.isSignature,
          available: m.available,
        }))
      ),
      upsert(
        'coupons',
        db.coupons.map((c) => ({
          id: c.id,
          code: c.code,
          title_en: c.titleEn,
          title_my: c.titleMy,
          discount_type: c.discountType,
          discount_value: c.discountValue,
          min_spend: c.minSpend,
          vip_only: c.vipOnly,
          active: c.active,
          usage_count: c.usageCount,
          created_at: c.createdAt,
        }))
      ),
      upsert('app_settings', {
        id: 'global',
        restaurant_name_en: db.settings.restaurantNameEn,
        restaurant_name_my: db.settings.restaurantNameMy,
        theme: db.settings.theme,
        background_preset: db.settings.backgroundPreset,
        custom_background_url: db.settings.customBackgroundUrl,
        language: db.settings.language,
      }),
    ];

    const adminUsers = db.users.filter((u) => resolveRole(u.email) === 'admin');
    const customerUsers = db.users.filter((u) => resolveRole(u.email) === 'customer');

    if (adminUsers.length > 0) {
      tasks.push(
        upsert(
          'admin_accounts',
          adminUsers.map((u) => ({
            id: u.id,
            email: u.email.toLowerCase(),
            password_hash: u.passwordHash,
            name: u.name,
            location: u.location,
            created_at: u.createdAt,
          }))
        )
      );
    }

    if (customerUsers.length > 0) {
      tasks.push(
        upsert(
          'app_users',
          customerUsers.map((u) => ({
            id: u.id,
            uid: u.uid || u.id,
            email: u.email.toLowerCase(),
            password_hash: u.passwordHash,
            name: u.name,
            location: u.location,
            role: 'customer',
            account_tier: u.accountTier,
            verified: u.verified,
            created_at: u.createdAt,
          }))
        )
      );
    }

    if (db.integrations.length > 0) {
      tasks.push(
        upsert(
          'integrations',
          db.integrations.map((n) => ({
            id: n.id,
            type: n.type === 'api' ? 'google_sheet' : n.type,
            name: n.name,
            subtitle: n.subtitle,
            connected: n.connected,
            last_sync_at: n.lastSyncAt,
            config: n.type === 'api' ? { ...n.config, apiType: 'api' } : n.config,
          }))
        )
      );
    }

    if (db.orders.length > 0) {
      tasks.push(
        upsert(
          'orders',
          db.orders.map((o) => ({
            id: o.id,
            user_id: o.userId,
            user_uid: o.userUid || o.userId,
            user_email: o.userEmail,
            user_name: o.userName,
            user_location: o.userLocation,
            user_tier: o.userTier,
            items: o.items,
            subtotal: o.subtotal,
            discount_amount: o.discountAmount,
            total_price: o.totalPrice,
            total_quantity: o.totalQuantity,
            pricing_type: o.pricingType,
            coupon_code: o.couponCode,
            status: o.status,
            notes: o.notes,
            created_at: o.createdAt,
            updated_at: o.updatedAt,
          }))
        )
      );
    }

    await Promise.all(tasks);
  }

  if (opts.user) {
    const u = opts.user;
    if (resolveRole(u.email) === 'admin') {
      await upsert('admin_accounts', {
        id: u.id,
        email: u.email.toLowerCase(),
        password_hash: u.passwordHash,
        name: u.name,
        location: u.location,
        created_at: u.createdAt,
      });
    } else {
      await upsert('app_users', {
        id: u.id,
        uid: u.uid || u.id,
        email: u.email.toLowerCase(),
        password_hash: u.passwordHash,
        name: u.name,
        location: u.location,
        role: 'customer',
        account_tier: u.accountTier,
        verified: u.verified,
        created_at: u.createdAt,
      });
    }
  }
  if (opts.deleteUserId) await del('app_users', opts.deleteUserId);

  if (opts.menuItem) {
    const m = opts.menuItem;
    await upsert('menu_items', {
      id: m.id,
      name_en: m.nameEn,
      name_my: m.nameMy,
      description_en: m.descriptionEn,
      description_my: m.descriptionMy,
      category: m.category,
      price_mmk: m.priceMmk,
      image_url: m.imageUrl,
      spice_level: m.spiceLevel,
      is_signature: m.isSignature,
      available: m.available,
    });
  }
  if (opts.deleteMenuId) await del('menu_items', opts.deleteMenuId);

  if (opts.coupon) {
    const c = opts.coupon;
    await upsert('coupons', {
      id: c.id,
      code: c.code,
      title_en: c.titleEn,
      title_my: c.titleMy,
      discount_type: c.discountType,
      discount_value: c.discountValue,
      min_spend: c.minSpend,
      vip_only: c.vipOnly,
      active: c.active,
      usage_count: c.usageCount,
      created_at: c.createdAt,
    });
  }
  if (opts.deleteCouponId) await del('coupons', opts.deleteCouponId);

  if (opts.order) {
    const o = opts.order;
    const basePayload = {
      id: o.id,
      user_id: o.userId,
      user_uid: o.userUid || o.userId,
      user_email: o.userEmail,
      user_name: o.userName,
      user_location: o.userLocation,
      user_tier: o.userTier,
      items: o.items,
      subtotal: o.subtotal,
      discount_amount: o.discountAmount,
      total_price: o.totalPrice,
      total_quantity: o.totalQuantity,
      pricing_type: o.pricingType,
      coupon_code: o.couponCode,
      status: o.status,
      notes: o.notes,
      created_at: o.createdAt,
      updated_at: o.updatedAt,
    };
    const res = await upsert('orders', basePayload);
    if (!res.ok && o.status === 'cancelled') {
      const fallbackNote = o.cancelReason
        ? `${o.notes ? `${o.notes} | ` : ''}[Customer Cancelled: ${o.cancelReason}]`
        : o.notes;
      await upsert('orders', {
        ...basePayload,
        status: 'rejected',
        notes: fallbackNote,
      });
    }
  }

  if (opts.integration) {
    const n = opts.integration;
    const directRes = await upsert('integrations', {
      id: n.id,
      type: n.type,
      name: n.name,
      subtitle: n.subtitle,
      connected: n.connected,
      last_sync_at: n.lastSyncAt,
      config: n.type === 'api' ? { ...n.config, apiType: 'api' } : n.config,
    });
    if (!directRes.ok && n.type === 'api') {
      await upsert('integrations', {
        id: n.id,
        type: 'google_sheet',
        name: n.name,
        subtitle: n.subtitle,
        connected: n.connected,
        last_sync_at: n.lastSyncAt,
        config: { ...n.config, apiType: 'api' },
      });
    }
  }
  if (opts.deleteIntegrationId) await del('integrations', opts.deleteIntegrationId);

  if (opts.settings) {
    const s = opts.settings;
    await upsert('app_settings', {
      id: 'global',
      restaurant_name_en: s.restaurantNameEn,
      restaurant_name_my: s.restaurantNameMy,
      theme: s.theme,
      background_preset: s.backgroundPreset,
      custom_background_url: s.customBackgroundUrl,
      language: s.language,
    });
  }

  if (opts.paymentConfig) {
    const pc = opts.paymentConfig;
    await upsert('integrations', {
      id: 'INT-PAYMENTS-CFG',
      type: 'google_sheet',
      name: 'Payment Config',
      subtitle: 'Storefront payment rules & methods',
      connected: true,
      last_sync_at: new Date().toISOString(),
      config: {
        _kind: 'payment_config',
        cashOnDelivery: pc.cashOnDelivery,
        requireDeposit: pc.requireDeposit,
        depositAmount: pc.depositAmount,
        methods: pc.methods,
      },
    });
  }

  if (opts.userGuide) {
    const ug = opts.userGuide;
    await upsert('integrations', {
      id: 'INT-USER-GUIDE-CFG',
      type: 'google_sheet',
      name: 'Customer User Guide Config',
      subtitle: 'Telegram-style auto-reply buttons & answers',
      connected: true,
      last_sync_at: new Date().toISOString(),
      config: {
        _kind: 'user_guide_config',
        ...ug,
      },
    });
  }

  if (opts.smtpConfig !== undefined) {
    if (opts.smtpConfig && opts.smtpConfig.user && opts.smtpConfig.pass) {
      await upsert('integrations', {
        id: 'INT-SMTP-GMAIL',
        type: 'google_sheet',
        name: 'Gmail SMTP Config',
        subtitle: 'Password reset verification email sender',
        connected: true,
        last_sync_at: new Date().toISOString(),
        config: {
          _kind: 'smtp_config',
          host: opts.smtpConfig.host || 'smtp.gmail.com',
          port: opts.smtpConfig.port || 465,
          user: opts.smtpConfig.user,
          pass: opts.smtpConfig.pass,
        },
      });
    } else {
      await del('integrations', 'INT-SMTP-GMAIL');
    }
  }
}

function mapSupabaseAdmin(r: any): StoredUser {
  return {
    id: r.id,
    uid: r.id,
    email: String(r.email).toLowerCase(),
    passwordHash: r.password_hash || '',
    name: r.name || 'Aung Thet Htay (Owner)',
    location: r.location || 'Mandalay Flagship Branch',
    role: 'admin',
    accountTier: 'vip_coupon',
    verified: true,
    createdAt: r.created_at || new Date().toISOString(),
  };
}

function mapSupabaseUser(r: any): StoredUser {
  return {
    id: r.id,
    uid: r.uid || r.id,
    email: String(r.email).toLowerCase(),
    passwordHash: r.password_hash || '',
    name: r.name,
    location: r.location,
    role: resolveRole(r.email),
    accountTier: r.account_tier === 'vip_coupon' ? 'vip_coupon' : 'standard',
    verified: Boolean(r.verified),
    createdAt: r.created_at,
  };
}

function mergePreservingStrongCredentials(localUser: StoredUser | undefined, remoteUser: StoredUser): { merged: StoredUser; localWasStronger: boolean } {
  if (!localUser) {
    return { merged: remoteUser, localWasStronger: false };
  }
  const localStrong = Boolean(localUser.passwordHash) && !needsPasswordRehash(localUser.passwordHash);
  const remoteMissingOrLegacy = !remoteUser.passwordHash || needsPasswordRehash(remoteUser.passwordHash);
  const localWasStronger = localStrong && remoteMissingOrLegacy;
  const preferredUid =
    localUser.uid && /^[0-9a-f-]{36}$/i.test(localUser.uid) && !/^[0-9a-f-]{36}$/i.test(remoteUser.uid || '')
      ? localUser.uid
      : remoteUser.uid;
  return {
    merged: {
      ...remoteUser,
      uid: preferredUid,
      passwordHash: localWasStronger ? localUser.passwordHash : (remoteUser.passwordHash || localUser.passwordHash),
    },
    localWasStronger,
  };
}

export async function fetchUserFromSupabaseByEmail(email: string): Promise<StoredUser | null> {
  if (!getSupabaseConfig()) return null;
  const cleanEmail = email.trim().toLowerCase();

  // Check separated admin_accounts table first for Master Admin
  if (cleanEmail === MASTER_ADMIN_EMAIL.toLowerCase()) {
    const adminRes = await sbFetch(
      `admin_accounts?email=eq.${encodeURIComponent(cleanEmail)}&select=*&limit=1`,
      'GET'
    );
    if (adminRes.ok && Array.isArray(adminRes.data) && adminRes.data.length > 0) {
      const mapped = mapSupabaseAdmin(adminRes.data[0]);
      const db = getDb();
      const idx = db.users.findIndex((u) => u.email.toLowerCase() === cleanEmail);
      const { merged, localWasStronger } = mergePreservingStrongCredentials(
        idx >= 0 ? db.users[idx] : undefined,
        mapped
      );
      if (idx >= 0) db.users[idx] = merged;
      else db.users.push(merged);
      saveDb(db);
      if (localWasStronger) {
        void syncStateToSupabase({ user: merged });
      }
      return merged;
    }
  }

  const res = await sbFetch(
    `app_users?email=eq.${encodeURIComponent(cleanEmail)}&select=*&limit=1`,
    'GET'
  );
  if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
    const mapped = mapSupabaseUser(res.data[0]);
    const db = getDb();
    const idx = db.users.findIndex((u) => u.email.toLowerCase() === cleanEmail);
    const { merged, localWasStronger } = mergePreservingStrongCredentials(
      idx >= 0 ? db.users[idx] : undefined,
      mapped
    );
    if (idx >= 0) {
      db.users[idx] = merged;
    } else {
      db.users.push(merged);
    }
    saveDb(db);
    if (localWasStronger) {
      void syncStateToSupabase({ user: merged });
    }
    return merged;
  }
  return null;
}

let hydratedFromSupabase = false;
export async function hydrateFromSupabaseOnce(): Promise<void> {
  if (hydratedFromSupabase || !getSupabaseConfig()) return;
  hydratedFromSupabase = true;

  const [adminsRes, usersRes, menuRes, couponsRes, ordersRes, intRes, settingsRes] = await Promise.all([
    sbFetch('admin_accounts?select=*', 'GET'),
    sbFetch('app_users?select=*', 'GET'),
    sbFetch('menu_items?select=*', 'GET'),
    sbFetch('coupons?select=*', 'GET'),
    sbFetch('orders?select=*', 'GET'),
    sbFetch('integrations?select=*', 'GET'),
    sbFetch('app_settings?id=eq.global&select=*', 'GET'),
  ]);

  const db = getDb();
  let changed = false;
  let shouldSeedSupabase = false;

  const combinedUsers: StoredUser[] = [];
  const upgradedUsersToSync: StoredUser[] = [];
  if (adminsRes.ok && Array.isArray(adminsRes.data) && adminsRes.data.length > 0) {
    for (const row of adminsRes.data) {
      const remote = mapSupabaseAdmin(row);
      const localMatch = db.users.find((u) => u.email.toLowerCase() === remote.email.toLowerCase());
      const { merged, localWasStronger } = mergePreservingStrongCredentials(localMatch, remote);
      combinedUsers.push(merged);
      if (localWasStronger) upgradedUsersToSync.push(merged);
    }
  }
  if (usersRes.ok && Array.isArray(usersRes.data) && usersRes.data.length > 0) {
    const customers = usersRes.data
      .map(mapSupabaseUser)
      .filter(
        (u) =>
          !combinedUsers.some((a) => a.email.toLowerCase() === u.email.toLowerCase())
      );
    for (const remote of customers) {
      const localMatch = db.users.find((u) => u.email.toLowerCase() === remote.email.toLowerCase());
      const { merged, localWasStronger } = mergePreservingStrongCredentials(localMatch, remote);
      combinedUsers.push(merged);
      if (localWasStronger) upgradedUsersToSync.push(merged);
    }
  } else if (usersRes.ok && Array.isArray(usersRes.data) && usersRes.data.length === 0) {
    const localCustomers = db.users.filter(
      (u) =>
        resolveRole(u.email) !== 'admin' &&
        !combinedUsers.some((a) => a.email.toLowerCase() === u.email.toLowerCase())
    );
    for (const cust of localCustomers) {
      combinedUsers.push(cust);
      upgradedUsersToSync.push(cust);
    }
  }
  if (combinedUsers.length > 0) {
    db.users = combinedUsers;
    changed = true;
    for (const upgraded of upgradedUsersToSync) {
      void syncStateToSupabase({ user: upgraded });
    }
  } else if (
    ((adminsRes.ok && Array.isArray(adminsRes.data) && adminsRes.data.length === 0) ||
      (usersRes.ok && Array.isArray(usersRes.data) && usersRes.data.length === 0)) &&
    db.users.length > 0
  ) {
    shouldSeedSupabase = true;
  }

  if (menuRes.ok && Array.isArray(menuRes.data) && menuRes.data.length > 0) {
    db.menu = menuRes.data.map((m: any) => ({
      id: m.id,
      nameEn: m.name_en,
      nameMy: m.name_my,
      descriptionEn: m.description_en || '',
      descriptionMy: m.description_my || '',
      category: m.category,
      priceMmk: Number(m.price_mmk) || 0,
      imageUrl: m.image_url,
      spiceLevel: m.spice_level || 'mild',
      isSignature: Boolean(m.is_signature),
      available: Boolean(m.available),
    }));
    changed = true;
  } else if (menuRes.ok && Array.isArray(menuRes.data) && menuRes.data.length === 0) {
    shouldSeedSupabase = true;
  }

  if (couponsRes.ok && Array.isArray(couponsRes.data) && couponsRes.data.length > 0) {
    const prevCoupons = db.coupons;
    db.coupons = couponsRes.data.map((c: any) => {
      const localMatch = prevCoupons.find((x) => x.id === c.id);
      return {
        id: c.id,
        code: c.code,
        titleEn: c.title_en,
        titleMy: c.title_my,
        discountType: c.discount_type,
        discountValue: Number(c.discount_value) || 0,
        minSpend: Number(c.min_spend) || 0,
        vipOnly: Boolean(c.vip_only),
        active: Boolean(c.active),
        usageCount: db.ordersResetAt ? localMatch?.usageCount ?? 0 : Number(c.usage_count) || 0,
        createdAt: c.created_at,
      };
    });
    changed = true;
  }

  if (ordersRes.ok && Array.isArray(ordersRes.data) && ordersRes.data.length > 0) {
    const prevOrders = db.orders;
    const cutoffMs = db.ordersResetAt ? new Date(db.ordersResetAt).getTime() : 0;
    const scopedRemoteOrders =
      cutoffMs > 0
        ? ordersRes.data.filter((o: any) => new Date(o.created_at).getTime() > cutoffMs)
        : ordersRes.data;
    db.orders = scopedRemoteOrders.map((o: any) => {
      const localMatch = prevOrders.find((x) => x.id === o.id);
      const preservedCancelled =
        o.status === 'cancelled' ||
        (localMatch?.status === 'cancelled' && o.status === 'rejected');
      return {
        id: o.id,
        userId: o.user_id,
        userUid: o.user_uid || o.user_id,
        userEmail: o.user_email,
        userName: o.user_name,
        userLocation: o.user_location,
        userTier: o.user_tier === 'vip_coupon' ? 'vip_coupon' : 'standard',
        items: Array.isArray(o.items) ? o.items : [],
        subtotal: Number(o.subtotal) || 0,
        discountAmount: Number(o.discount_amount) || 0,
        totalPrice: Number(o.total_price) || 0,
        totalQuantity: Number(o.total_quantity) || 1,
        pricingType: o.pricing_type === 'coupon' ? 'coupon' : 'regular',
        couponCode: o.coupon_code || null,
        status: preservedCancelled ? 'cancelled' : o.status,
        paymentStatus: localMatch?.paymentStatus || o.payment_status || 'unpaid',
        paymentMethodId: localMatch?.paymentMethodId || o.payment_method_id || null,
        paymentMethodName: localMatch?.paymentMethodName || o.payment_method_name || null,
        paymentReference: localMatch?.paymentReference || o.payment_reference || null,
        paymentProofUrl: localMatch?.paymentProofUrl || o.payment_proof_url || null,
        paidAt: localMatch?.paidAt || o.paid_at || null,
        notes: o.notes || '',
        cancelReason: localMatch?.cancelReason || o.cancel_reason || null,
        cancelledAt: localMatch?.cancelledAt || o.cancelled_at || null,
        cancelledBy: localMatch?.cancelledBy || o.cancelled_by || null,
        createdAt: o.created_at,
        updatedAt: o.updated_at,
      };
    });
    changed = true;
  }

  if (intRes.ok && Array.isArray(intRes.data) && intRes.data.length > 0) {
    const rawList = intRes.data as any[];
    const paymentRow = rawList.find(
      (n) => n.id === 'INT-PAYMENTS-CFG' || n.config?._kind === 'payment_config'
    );
    if (paymentRow?.config) {
      db.paymentConfig = {
        cashOnDelivery: paymentRow.config.cashOnDelivery !== false,
        requireDeposit: Boolean(paymentRow.config.requireDeposit),
        depositAmount: Number(paymentRow.config.depositAmount) || 5000,
        methods: Array.isArray(paymentRow.config.methods) ? paymentRow.config.methods : [],
      };
      changed = true;
    }
    const userGuideRow = rawList.find(
      (n) => n.id === 'INT-USER-GUIDE-CFG' || n.config?._kind === 'user_guide_config'
    );
    if (userGuideRow?.config) {
      const cfg = userGuideRow.config;
      db.userGuide = {
        enabled: cfg.enabled !== false,
        botNameEn: String(cfg.botNameEn || DEFAULT_USER_GUIDE_CONFIG.botNameEn),
        botNameMy: String(cfg.botNameMy || DEFAULT_USER_GUIDE_CONFIG.botNameMy),
        welcomeMessageEn: String(
          cfg.welcomeMessageEn || DEFAULT_USER_GUIDE_CONFIG.welcomeMessageEn
        ),
        welcomeMessageMy: String(
          cfg.welcomeMessageMy || DEFAULT_USER_GUIDE_CONFIG.welcomeMessageMy
        ),
        fallbackMessageEn: String(
          cfg.fallbackMessageEn || DEFAULT_USER_GUIDE_CONFIG.fallbackMessageEn
        ),
        fallbackMessageMy: String(
          cfg.fallbackMessageMy || DEFAULT_USER_GUIDE_CONFIG.fallbackMessageMy
        ),
        buttons: Array.isArray(cfg.buttons) ? cfg.buttons : DEFAULT_USER_GUIDE_CONFIG.buttons,
        updatedAt: String(cfg.updatedAt || new Date().toISOString()),
      };
      changed = true;
    }
    const smtpRow = rawList.find(
      (n) => n.id === 'INT-SMTP-GMAIL' || n.config?._kind === 'smtp_config'
    );
    if (smtpRow?.config?.user && smtpRow?.config?.pass) {
      db.smtpConfig = {
        host: String(smtpRow.config.host || 'smtp.gmail.com'),
        port: Number(smtpRow.config.port || 465) || 465,
        user: String(smtpRow.config.user),
        pass: String(smtpRow.config.pass),
      };
      changed = true;
    }
    const filteredInts = rawList.filter(
      (n) =>
        n.id !== 'INT-PAYMENTS-CFG' &&
        n.id !== 'INT-SMTP-GMAIL' &&
        n.id !== 'INT-USER-GUIDE-CFG' &&
        n.config?._kind !== 'payment_config' &&
        n.config?._kind !== 'smtp_config' &&
        n.config?._kind !== 'user_guide_config'
    );
    if (filteredInts.length > 0) {
      db.integrations = filteredInts.map((n: any) => ({
        id: n.id,
        type: n.config?.apiType === 'api' ? 'api' : n.type,
        name: n.name,
        subtitle: n.subtitle || '',
        connected: Boolean(n.connected),
        lastSyncAt: n.last_sync_at || null,
        config: n.config || {},
      }));
      changed = true;
    }
  } else if (intRes.ok && Array.isArray(intRes.data) && intRes.data.length === 0 && db.integrations.length > 0) {
    shouldSeedSupabase = true;
  }

  if (settingsRes.ok && Array.isArray(settingsRes.data) && settingsRes.data.length > 0) {
    const s = settingsRes.data[0];
    db.settings = {
      restaurantNameEn: s.restaurant_name_en,
      restaurantNameMy: s.restaurant_name_my,
      theme: s.theme === 'light' ? 'light' : 'dark',
      backgroundPreset: s.background_preset || 'midnight_neon',
      customBackgroundUrl: s.custom_background_url || '',
      language: s.language === 'my' ? 'my' : 'en',
    };
    changed = true;
  }

  if (shouldSeedSupabase) {
    await syncStateToSupabase({ seedAll: true });
  }
  if (changed) saveDb(db);
}
