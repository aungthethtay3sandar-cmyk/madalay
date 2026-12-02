import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import {
  checkSupabaseHealth,
  createSupabaseAuthUser,
  deleteSupabaseAuthUser,
  fetchUserFromSupabaseByEmail,
  findSupabaseAuthUserByEmail,
  getDb,
  hashPassword,
  hydrateFromSupabaseOnce,
  MASTER_ADMIN_EMAIL,
  needsPasswordRehash,
  resetOrdersAndDailyLedger,
  resolveRole,
  saveDb,
  syncStateToSupabase,
  toPublicUser,
  updateSupabaseAuthPassword,
  verifyPassword,
  verifySupabaseAuthPassword,
} from './server/store.ts';
import type { StoredUser } from './server/store.ts';
import {
  activateTelegramIntegration,
  rememberAppOrigin,
  sendTelegramMessage,
  setTelegramOrderHook,
  syncTelegramBotPollers,
} from './server/telegramBot.ts';
import {
  resolveSmtpTransport,
  sendPasswordResetCodeEmail,
  verifySmtpConnection,
} from './server/email.ts';
import { DEFAULT_USER_GUIDE_CONFIG } from './src/lib/seedData.ts';
import type {
  AnalyticsSummary,
  CustomerLedgerRow,
  IntegrationNode,
  MenuItem,
  MenuOrderHighlight,
  Order,
  OrderItem,
  OrderPaymentStatus,
  OrderStatus,
  PaymentConfig,
  PaymentMethodItem,
  UserGuideButton,
  UserGuideConfig,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const app = express();
app.use(express.json({ limit: '5mb' }));

// Ensure generated images are always served reliably in both dev & production
app.use('/src/assets/images', express.static(path.resolve('src/assets/images')));

const SESSION_SECRET =
  process.env.SUPABASE_SECRET_KEY || process.env.GEMINI_API_KEY || 'shwe-mandalay-session-secret';

function createSessionToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, iat: Date.now() }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
      uid?: string;
    };
    return decoded.uid || null;
  } catch {
    return null;
  }
}

interface AuthedRequest extends Request {
  currentUser?: StoredUser;
}

function getTokenFromReq(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const custom = req.headers['x-session-token'];
  return typeof custom === 'string' ? custom.trim() : null;
}

async function attachUser(req: AuthedRequest, _res: Response, next: NextFunction) {
  const originHdr = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  const fwdHost = typeof req.headers['x-forwarded-host'] === 'string' ? req.headers['x-forwarded-host'] : '';
  const fwdProto =
    typeof req.headers['x-forwarded-proto'] === 'string' ? req.headers['x-forwarded-proto'] : 'https';
  if (originHdr) {
    rememberAppOrigin(originHdr);
  } else if (fwdHost) {
    rememberAppOrigin(`${fwdProto}://${fwdHost}`);
  }

  await hydrateFromSupabaseOnce();
  const token = getTokenFromReq(req);
  if (token) {
    const userId = verifySessionToken(token);
    if (userId) {
      const db = getDb();
      const found = db.users.find((u) => u.id === userId);
      if (found) {
        found.role = resolveRole(found.email);
        req.currentUser = found;
      }
    }
  }
  next();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  next();
}

function requireMasterAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.currentUser) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  if (
    req.currentUser.email.toLowerCase() !== MASTER_ADMIN_EMAIL.toLowerCase() ||
    req.currentUser.role !== 'admin'
  ) {
    return res.status(403).json({ error: 'Master Admin access required' });
  }
  next();
}

app.use(attachUser);

// --- Helper: Telegram & Google Sheet Webhook Dispatch ---
function escapeTelegramHtml(input: string): string {
  return String(input || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function dispatchTelegramAlerts(
  message: string
): Promise<{ sent: number; errors: string[] }> {
  const db = getDb();
  const tgNodes = db.integrations.filter(
    (n) => n.type === 'telegram' && n.connected && n.config.botToken && n.config.chatId
  );
  const primaryBotToken = db.integrations.find(
    (n) => n.type === 'telegram' && n.connected && n.config.botToken
  )?.config.botToken;
  const linkedTgUserNodes = primaryBotToken
    ? db.integrations.filter(
        (n) =>
          n.type === 'api' &&
          n.connected &&
          n.config.apiType === 'telegram_user' &&
          n.config.chatId
      )
    : [];

  let sent = 0;
  const errors: string[] = [];

  for (const node of tgNodes) {
    try {
      const resp = await fetch(`https://api.telegram.org/bot${node.config.botToken}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: node.config.chatId,
          text: message,
          parse_mode: 'HTML',
        }),
      });
      if (resp.ok) {
        sent++;
        node.lastSyncAt = new Date().toISOString();
      } else {
        const errBody = await resp.text();
        errors.push(`${node.name}: ${errBody}`);
      }
    } catch (err: any) {
      errors.push(`${node.name}: ${err?.message || 'Network error'}`);
    }
  }

  if (primaryBotToken) {
    for (const userNode of linkedTgUserNodes) {
      if (tgNodes.some((t) => t.config.chatId === userNode.config.chatId)) continue;
      try {
        const resp = await fetch(`https://api.telegram.org/bot${primaryBotToken}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: userNode.config.chatId,
            text: message,
            parse_mode: 'HTML',
          }),
        });
        if (resp.ok) {
          sent++;
          userNode.lastSyncAt = new Date().toISOString();
        }
      } catch {
        // non-fatal
      }
    }
  }

  if (sent > 0) saveDb(db);
  return { sent, errors };
}

async function dispatchSheetWebhooks(order: Order): Promise<void> {
  const db = getDb();
  const sheetNodes = db.integrations.filter(
    (n) => n.type === 'google_sheet' && n.connected && n.config.webhookUrl
  );
  const apiNodes = db.integrations.filter(
    (n) =>
      n.type === 'api' &&
      n.connected &&
      n.config.apiUrl &&
      /^https?:\/\//i.test(n.config.apiUrl.trim())
  );
  const orderPayload = {
    event: 'order_sync',
    order: {
      id: order.id,
      createdAt: order.createdAt,
      userId: order.userId,
      userName: order.userName,
      userLocation: order.userLocation,
      totalQuantity: order.totalQuantity,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      totalPrice: order.totalPrice,
      pricingType: order.pricingType,
      couponCode: order.couponCode || 'NONE',
      status: order.status,
      itemsSummary: order.items.map((i) => `${i.nameEn} x${i.quantity}`).join(', '),
    },
  };

  for (const node of sheetNodes) {
    try {
      const resp = await fetch(node.config.webhookUrl!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...orderPayload,
          spreadsheetId: node.config.spreadsheetId || '',
          sheetTab: node.config.sheetTab || 'Orders',
        }),
      });
      if (resp.ok) {
        node.lastSyncAt = new Date().toISOString();
        saveDb(db);
      }
    } catch (err) {
      console.error(`Sheet webhook error (${node.name}):`, err);
    }
  }

  for (const node of apiNodes) {
    try {
      const method = node.config.apiMethod || 'POST';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (node.config.apiKey) {
        headers.Authorization = `Bearer ${node.config.apiKey}`;
        headers['x-api-key'] = node.config.apiKey;
      }
      const resp = await fetch(node.config.apiUrl!, {
        method,
        headers,
        body: method === 'GET' ? undefined : JSON.stringify(orderPayload),
      });
      if (resp.ok) {
        node.lastSyncAt = new Date().toISOString();
        saveDb(db);
      }
    } catch (err) {
      console.error(`Custom API webhook error (${node.name}):`, err);
    }
  }
}

// --- Helper: Analytics & Customer Ledger ---
function computeAnalytics(orders: Order[]): AnalyticsSummary {
  const todayKey = new Date().toISOString().slice(0, 10);
  const validOrders = orders.filter((o) => o.status !== 'rejected' && o.status !== 'cancelled');

  const totalRevenue = validOrders.reduce((acc, o) => acc + o.totalPrice, 0);
  const todayList = validOrders.filter((o) => o.createdAt.slice(0, 10) === todayKey);
  const todayRevenue = todayList.reduce((acc, o) => acc + o.totalPrice, 0);
  const uniqueDailyBuyers = new Set(todayList.map((o) => o.userId)).size;

  const couponOrdersCount = orders.filter((o) => o.pricingType === 'coupon').length;
  const regularOrdersCount = orders.filter((o) => o.pricingType === 'regular').length;
  const totalDiscountGiven = validOrders.reduce((acc, o) => acc + o.discountAmount, 0);

  const dailyTrend: AnalyticsSummary['dailyTrend'] = [];
  for (let d = 6; d >= 0; d--) {
    const dt = new Date(Date.now() - d * 86400000);
    const key = dt.toISOString().slice(0, 10);
    const label = dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const dayOrders = validOrders.filter((o) => o.createdAt.slice(0, 10) === key);
    dailyTrend.push({
      date: key,
      label,
      revenue: dayOrders.reduce((acc, o) => acc + o.totalPrice, 0),
      orders: dayOrders.length,
      couponOrders: dayOrders.filter((o) => o.pricingType === 'coupon').length,
    });
  }

  const dishMap = new Map<
    string,
    { nameEn: string; nameMy: string; quantity: number; revenue: number }
  >();
  for (const order of validOrders) {
    for (const item of order.items) {
      const prev = dishMap.get(item.menuItemId) || {
        nameEn: item.nameEn,
        nameMy: item.nameMy,
        quantity: 0,
        revenue: 0,
      };
      prev.quantity += item.quantity;
      prev.revenue += item.lineTotal;
      dishMap.set(item.menuItemId, prev);
    }
  }
  const topDishes = Array.from(dishMap.entries())
    .map(([menuItemId, data]) => ({ menuItemId, ...data }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  const locMap = new Map<string, { orders: number; revenue: number }>();
  for (const order of validOrders) {
    const loc = order.userLocation || 'Unknown';
    const prev = locMap.get(loc) || { orders: 0, revenue: 0 };
    prev.orders += 1;
    prev.revenue += order.totalPrice;
    locMap.set(loc, prev);
  }
  const locationBreakdown = Array.from(locMap.entries())
    .map(([location, stats]) => ({ location, ...stats }))
    .sort((a, b) => b.revenue - a.revenue);

  return {
    totalRevenue,
    todayRevenue,
    totalOrders: orders.length,
    todayOrders: orders.filter((o) => o.createdAt.slice(0, 10) === todayKey).length,
    pendingOrders: orders.filter((o) => o.status === 'pending').length,
    approvedOrders: orders.filter(
      (o) => o.status === 'approved' || o.status === 'preparing' || o.status === 'delivered'
    ).length,
    rejectedOrders: orders.filter((o) => o.status === 'rejected').length,
    couponOrdersCount,
    regularOrdersCount,
    totalDiscountGiven,
    uniqueDailyBuyers,
    dailyTrend,
    topDishes,
    locationBreakdown,
  };
}

function computeMenuHighlights(orders: Order[]): MenuOrderHighlight[] {
  const map = new Map<string, MenuOrderHighlight>();
  for (const order of orders) {
    if (order.status === 'rejected' || order.status === 'cancelled') continue;
    const orderTs = order.createdAt || new Date().toISOString();
    const seenInOrder = new Set<string>();
    for (const item of order.items) {
      if (!item.menuItemId) continue;
      const existing = map.get(item.menuItemId);
      if (existing) {
        existing.totalOrderedQty += Number(item.quantity) || 1;
        if (!seenInOrder.has(item.menuItemId)) {
          existing.orderCount += 1;
          seenInOrder.add(item.menuItemId);
        }
        if (new Date(orderTs).getTime() > new Date(existing.lastOrderedAt).getTime()) {
          existing.lastOrderedAt = orderTs;
        }
      } else {
        seenInOrder.add(item.menuItemId);
        map.set(item.menuItemId, {
          menuItemId: item.menuItemId,
          totalOrderedQty: Number(item.quantity) || 1,
          orderCount: 1,
          lastOrderedAt: orderTs,
        });
      }
    }
  }
  return Array.from(map.values()).sort(
    (a, b) =>
      new Date(b.lastOrderedAt).getTime() - new Date(a.lastOrderedAt).getTime() ||
      b.totalOrderedQty - a.totalOrderedQty
  );
}

function buildCustomerLedger(users: StoredUser[], orders: Order[]): CustomerLedgerRow[] {
  return users
    .filter((u) => u.role !== 'admin' && u.email.toLowerCase() !== MASTER_ADMIN_EMAIL.toLowerCase())
    .map((u) => {
      const userOrders = orders
        .filter((o) => o.userId === u.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const valid = userOrders.filter((o) => o.status !== 'rejected' && o.status !== 'cancelled');
      return {
        ...toPublicUser(u),
        orderCount: userOrders.length,
        totalQuantity: valid.reduce((acc, o) => acc + o.totalQuantity, 0),
        totalSpent: valid.reduce((acc, o) => acc + o.totalPrice, 0),
        couponOrdersCount: userOrders.filter((o) => o.pricingType === 'coupon').length,
        regularOrdersCount: userOrders.filter((o) => o.pricingType === 'regular').length,
        lastOrderAt: userOrders[0]?.createdAt || null,
        orders: userOrders,
      };
    });
}

function sanitizeIntegrations(nodes: IntegrationNode[], isAdmin: boolean): IntegrationNode[] {
  if (isAdmin) return nodes;
  return nodes.map((n) => ({
    ...n,
    config: {
      model: n.config.model,
      agentRole: n.config.agentRole,
      sheetTab: n.config.sheetTab,
    },
  }));
}

// --- AUTH ROUTES ---
app.post('/api/auth/register', async (req: Request, res: Response) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const name = String(req.body?.name || '').trim() || email.split('@')[0];
  const location = String(req.body?.location || '').trim() || 'Yangon, Myanmar';

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Valid email address is required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  if (email === MASTER_ADMIN_EMAIL.toLowerCase()) {
    return res.status(409).json({
      error: 'Admin account already exists. Please use Sign In with your Admin password.',
    });
  }

  const [supabaseExisting, sbAuthExisting] = await Promise.all([
    fetchUserFromSupabaseByEmail(email),
    findSupabaseAuthUserByEmail(email),
  ]);
  const db = getDb();
  const localExisting = db.users.find((u) => u.email.toLowerCase() === email);

  if (supabaseExisting || sbAuthExisting || localExisting) {
    return res.status(409).json({
      error: 'An account with this email already exists. Please use Sign In.',
    });
  }

  const createdAuth = await createSupabaseAuthUser({ email, password, name, location });
  if (createdAuth.conflict) {
    return res.status(409).json({
      error: 'An account with this email already exists. Please use Sign In.',
    });
  }

  const role = resolveRole(email);
  const newUser: StoredUser = {
    id: `USR-${Math.floor(1000 + Math.random() * 9000)}`,
    uid: createdAuth.authUser?.id,
    email,
    passwordHash: hashPassword(password),
    name,
    location,
    role,
    accountTier: 'standard',
    verified: true,
    createdAt: createdAuth.authUser?.created_at || new Date().toISOString(),
  };

  db.users.push(newUser);
  saveDb(db);
  await syncStateToSupabase({ user: newUser });

  const token = createSessionToken(newUser.id);
  return res.status(201).json({
    token,
    user: toPublicUser(newUser),
  });
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  // 1. Verify directly against Supabase Auth (auth.users) first
  const authCheck = await verifySupabaseAuthPassword(email, password);
  const db = getDb();

  if (authCheck.status === 'ok') {
    const sbAuthUser = authCheck.authUser;
    const role = resolveRole(email);
    const existingProfile =
      (await fetchUserFromSupabaseByEmail(email)) ||
      db.users.find((u) => u.email.toLowerCase() === email);

    let user: StoredUser;
    if (existingProfile) {
      existingProfile.uid = sbAuthUser.id;
      existingProfile.role = role;
      existingProfile.passwordHash = hashPassword(password);
      user = existingProfile;
    } else {
      user = {
        id: role === 'admin' ? 'USR-ADMIN-01' : `USR-${Math.floor(1000 + Math.random() * 9000)}`,
        uid: sbAuthUser.id,
        email,
        passwordHash: hashPassword(password),
        name:
          sbAuthUser.user_metadata?.name ||
          (role === 'admin' ? 'Aung Thet Htay (Owner)' : email.split('@')[0]),
        location:
          sbAuthUser.user_metadata?.location ||
          (role === 'admin' ? 'Mandalay Flagship Branch' : 'Yangon, Myanmar'),
        role,
        accountTier: role === 'admin' ? 'vip_coupon' : 'standard',
        verified: true,
        createdAt: sbAuthUser.created_at || new Date().toISOString(),
      };
      db.users.push(user);
    }

    saveDb(db);
    await syncStateToSupabase({ user });
    const token = createSessionToken(user.id);
    return res.json({
      token,
      user: toPublicUser(user),
    });
  }

  // 2. Fallback & cross-check against SQL tables (admin_accounts / app_users) and local store
  const supabaseUser = await fetchUserFromSupabaseByEmail(email);
  const localUser = db.users.find((u) => u.email.toLowerCase() === email);
  const user = supabaseUser || localUser;

  if (!user) {
    if (authCheck.status === 'invalid_credentials') {
      const sbAuthExisting = await findSupabaseAuthUserByEmail(email);
      if (sbAuthExisting) {
        return res.status(401).json({
          error: 'Incorrect password for this account. Access denied.',
        });
      }
    }
    return res.status(401).json({
      error: 'Account not found for this email. Please check your email or create a customer account.',
    });
  }

  const matchedStored =
    verifyPassword(password, user.passwordHash) ||
    (localUser && localUser !== user && verifyPassword(password, localUser.passwordHash));

  if (!matchedStored) {
    return res.status(401).json({
      error: 'Incorrect password for this account. Access denied.',
    });
  }

  const rehashed = needsPasswordRehash(user.passwordHash);
  if (rehashed || (localUser && localUser !== user && !verifyPassword(password, user.passwordHash))) {
    user.passwordHash = hashPassword(password);
  }

  user.role = resolveRole(user.email);

  // Self-heal Supabase Auth password if auth.users was out of sync with verified SQL/local credentials
  if (authCheck.status === 'invalid_credentials') {
    const sbAuthExisting = await findSupabaseAuthUserByEmail(email);
    if (sbAuthExisting) {
      user.uid = sbAuthExisting.id;
      await updateSupabaseAuthPassword(sbAuthExisting.id, password);
    }
  }

  saveDb(db);
  await syncStateToSupabase({ user });

  const token = createSessionToken(user.id);
  return res.json({
    token,
    user: toPublicUser(user),
  });
});

app.post('/api/auth/logout', (_req: AuthedRequest, res: Response) => {
  return res.json({ ok: true });
});

app.get('/api/auth/me', (req: AuthedRequest, res: Response) => {
  if (!req.currentUser) {
    return res.status(401).json({ error: 'Not signed in' });
  }
  return res.json({ user: toPublicUser(req.currentUser) });
});

app.get('/api/health', async (_req: Request, res: Response) => {
  const sb = await checkSupabaseHealth();
  return res.json({
    ok: true,
    backend: true,
    supabaseConfigured: sb.configured,
    supabaseConnected: sb.connected,
  });
});

// --- FORGOT PASSWORD / GMAIL OTP RESET ---
interface PasswordResetRecord {
  email: string;
  codeHash: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
}

const RESET_STORE_FILE = path.resolve('data', 'password-resets.json');

function loadPasswordResetMap(): Record<string, PasswordResetRecord> {
  try {
    if (fs.existsSync(RESET_STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(RESET_STORE_FILE, 'utf-8'));
      if (parsed && typeof parsed === 'object') {
        const now = Date.now();
        const cleaned: Record<string, PasswordResetRecord> = {};
        for (const [k, v] of Object.entries(parsed)) {
          const rec = v as PasswordResetRecord;
          if (rec && typeof rec.expiresAt === 'number' && rec.expiresAt > now) {
            cleaned[k] = rec;
          }
        }
        return cleaned;
      }
    }
  } catch {
    // ignore corrupted file
  }
  return {};
}

function savePasswordResetMap(map: Record<string, PasswordResetRecord>): void {
  const dir = path.dirname(RESET_STORE_FILE);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmp = `${RESET_STORE_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(map, null, 2), 'utf-8');
  fs.renameSync(tmp, RESET_STORE_FILE);
}

function hashResetCode(email: string, code: string): string {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${email.trim().toLowerCase()}:${code.trim()}`)
    .digest('hex');
}

app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid Gmail or email address.' });
  }

  const db = getDb();
  const [supabaseProfile, sbAuthUser] = await Promise.all([
    fetchUserFromSupabaseByEmail(email),
    findSupabaseAuthUserByEmail(email),
  ]);
  const localUser = db.users.find((u) => u.email.toLowerCase() === email);
  const matchedUser = supabaseProfile || localUser;

  if (!matchedUser && !sbAuthUser) {
    return res.status(404).json({
      error: 'No account found for this email address.',
    });
  }

  const resetMap = loadPasswordResetMap();
  const existing = resetMap[email];
  const now = Date.now();
  if (existing && now - existing.lastSentAt < 45_000) {
    const waitSec = Math.ceil((45_000 - (now - existing.lastSentAt)) / 1000);
    return res.status(429).json({
      error: `Please wait ${waitSec}s before requesting a new verification code.`,
    });
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const delivery = await sendPasswordResetCodeEmail({
    to: email,
    code,
    userName: matchedUser?.name || sbAuthUser?.user_metadata?.name || email.split('@')[0],
    restaurantName: db.settings.restaurantNameEn || 'Shwe Mandalay Grill',
    adminSmtp: db.smtpConfig || null,
  });

  if (!delivery.ok) {
    return res.status(delivery.notConfigured ? 503 : 502).json({
      error: delivery.notConfigured
        ? 'Gmail SMTP sender is not configured yet. Admin must set Gmail & App Password in Admin Settings.'
        : delivery.error || 'Failed to send verification code email.',
    });
  }

  resetMap[email] = {
    email,
    codeHash: hashResetCode(email, code),
    expiresAt: now + 10 * 60 * 1000,
    lastSentAt: now,
    attempts: 0,
  };
  savePasswordResetMap(resetMap);

  return res.json({
    ok: true,
    expiresInSeconds: 600,
    provider: delivery.provider,
  });
});

app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.code || '').trim();
  const newPassword = String(req.body?.newPassword || '');

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Valid email address is required' });
  }
  if (!/^\d{6}$/.test(code)) {
    return res.status(400).json({ error: 'Please enter the 6-digit verification code sent to your Gmail.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }

  const resetMap = loadPasswordResetMap();
  const record = resetMap[email];
  if (!record || record.expiresAt <= Date.now()) {
    delete resetMap[email];
    savePasswordResetMap(resetMap);
    return res.status(400).json({ error: 'Verification code expired or not found. Please request a new code.' });
  }

  if (record.attempts >= 5) {
    delete resetMap[email];
    savePasswordResetMap(resetMap);
    return res.status(429).json({ error: 'Too many invalid attempts. Please request a new verification code.' });
  }

  const expectedHash = hashResetCode(email, code);
  const a = Buffer.from(expectedHash, 'hex');
  const b = Buffer.from(record.codeHash, 'hex');
  const isMatch = a.length === b.length && crypto.timingSafeEqual(a, b);

  if (!isMatch) {
    record.attempts += 1;
    resetMap[email] = record;
    savePasswordResetMap(resetMap);
    return res.status(400).json({ error: 'Invalid verification code. Please check your Gmail inbox and try again.' });
  }

  const db = getDb();
  const [supabaseProfile, sbAuthUser] = await Promise.all([
    fetchUserFromSupabaseByEmail(email),
    findSupabaseAuthUserByEmail(email),
  ]);
  let targetUser = supabaseProfile || db.users.find((u) => u.email.toLowerCase() === email);

  if (!targetUser && !sbAuthUser) {
    return res.status(404).json({ error: 'Account not found for this email.' });
  }

  const newHash = hashPassword(newPassword);
  if (!targetUser && sbAuthUser) {
    const role = resolveRole(email);
    targetUser = {
      id: role === 'admin' ? 'USR-ADMIN-01' : `USR-${Math.floor(1000 + Math.random() * 9000)}`,
      uid: sbAuthUser.id,
      email,
      passwordHash: newHash,
      name:
        sbAuthUser.user_metadata?.name ||
        (role === 'admin' ? 'Aung Thet Htay (Owner)' : email.split('@')[0]),
      location:
        sbAuthUser.user_metadata?.location ||
        (role === 'admin' ? 'Mandalay Flagship Branch' : 'Yangon, Myanmar'),
      role,
      accountTier: role === 'admin' ? 'vip_coupon' : 'standard',
      verified: true,
      createdAt: sbAuthUser.created_at || new Date().toISOString(),
    };
    db.users.push(targetUser);
  } else if (targetUser) {
    targetUser.passwordHash = newHash;
    targetUser.role = resolveRole(targetUser.email);
  }

  const authUid =
    targetUser?.uid && /^[0-9a-f-]{36}$/i.test(targetUser.uid)
      ? targetUser.uid
      : sbAuthUser?.id;
  if (authUid) {
    if (targetUser) targetUser.uid = authUid;
    await updateSupabaseAuthPassword(authUid, newPassword);
  }

  saveDb(db);
  if (targetUser) {
    await syncStateToSupabase({ user: targetUser });
  }

  delete resetMap[email];
  savePasswordResetMap(resetMap);

  return res.json({ ok: true });
});

// --- BOOTSTRAP ---
app.get('/api/bootstrap', (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.currentUser;
  const isAdmin =
    user?.role === 'admin' && user.email.toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase();

  const orders = !user
    ? []
    : isAdmin
      ? [...db.orders].sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )
      : db.orders
          .filter(
            (o) =>
              o.userId === user.id ||
              (Boolean(o.userEmail) && o.userEmail.toLowerCase() === user.email.toLowerCase())
          )
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const coupons = isAdmin
    ? db.coupons
    : db.coupons.filter((c) => c.active && (!c.vipOnly || user?.accountTier === 'vip_coupon'));

  const paymentConfig: PaymentConfig = isAdmin
    ? db.paymentConfig
    : {
        ...db.paymentConfig,
        methods: db.paymentConfig.methods.filter((m) => m.active),
      };

  const rawGuide: UserGuideConfig = db.userGuide || DEFAULT_USER_GUIDE_CONFIG;
  const userGuide: UserGuideConfig = isAdmin
    ? rawGuide
    : {
        ...rawGuide,
        buttons: rawGuide.buttons.filter((b) => b.active),
      };

  return res.json({
    user: user ? toPublicUser(user) : null,
    menu: db.menu,
    menuHighlights: computeMenuHighlights(db.orders),
    settings: db.settings,
    paymentConfig,
    userGuide,
    coupons,
    orders,
    integrations: sanitizeIntegrations(db.integrations, Boolean(isAdmin)),
    customersLedger: isAdmin ? buildCustomerLedger(db.users, db.orders) : [],
    analytics: isAdmin ? computeAnalytics(db.orders) : null,
  });
});

// --- MENU CRUD (MASTER ADMIN ONLY) ---
app.post('/api/menu', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const body = req.body || {};
  const newItem: MenuItem = {
    id: `m-${Date.now().toString(36)}`,
    nameEn: String(body.nameEn || 'New Dish').trim(),
    nameMy: String(body.nameMy || body.nameEn || 'ဟင်းပွဲအသစ်').trim(),
    descriptionEn: String(body.descriptionEn || '').trim(),
    descriptionMy: String(body.descriptionMy || '').trim(),
    category: body.category || 'traditional',
    priceMmk: Math.max(0, Number(body.priceMmk) || 5000),
    imageUrl: String(body.imageUrl || '/src/assets/images/hero_myanmar_grill_1794755934858.jpg'),
    spiceLevel: body.spiceLevel || 'mild',
    isSignature: Boolean(body.isSignature),
    available: body.available !== false,
  };
  db.menu.unshift(newItem);
  saveDb(db);
  void syncStateToSupabase({ menuItem: newItem });
  return res.status(201).json(newItem);
});

app.put('/api/menu/:id', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const idx = db.menu.findIndex((m) => m.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Menu item not found' });

  const prev = db.menu[idx];
  const body = req.body || {};
  db.menu[idx] = {
    ...prev,
    nameEn: body.nameEn !== undefined ? String(body.nameEn).trim() : prev.nameEn,
    nameMy: body.nameMy !== undefined ? String(body.nameMy).trim() : prev.nameMy,
    descriptionEn:
      body.descriptionEn !== undefined ? String(body.descriptionEn).trim() : prev.descriptionEn,
    descriptionMy:
      body.descriptionMy !== undefined ? String(body.descriptionMy).trim() : prev.descriptionMy,
    category: body.category || prev.category,
    priceMmk: body.priceMmk !== undefined ? Math.max(0, Number(body.priceMmk)) : prev.priceMmk,
    imageUrl: body.imageUrl !== undefined ? String(body.imageUrl) : prev.imageUrl,
    spiceLevel: body.spiceLevel || prev.spiceLevel,
    isSignature: body.isSignature !== undefined ? Boolean(body.isSignature) : prev.isSignature,
    available: body.available !== undefined ? Boolean(body.available) : prev.available,
  };
  saveDb(db);
  void syncStateToSupabase({ menuItem: db.menu[idx] });
  return res.json(db.menu[idx]);
});

app.delete('/api/menu/:id', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const before = db.menu.length;
  db.menu = db.menu.filter((m) => m.id !== req.params.id);
  if (db.menu.length === before) return res.status(404).json({ error: 'Menu item not found' });
  saveDb(db);
  void syncStateToSupabase({ deleteMenuId: String(req.params.id) });
  return res.json({ ok: true });
});

// --- ORDERS & APPROVAL ---
app.post('/api/orders', requireAuth, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.currentUser!;
  const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
  const deliveryLocation = String(req.body?.location || user.location).trim();
  const couponCodeInput = String(req.body?.couponCode || '').trim().toUpperCase();
  const notes = String(req.body?.notes || '').trim();

  if (rawItems.length === 0) {
    return res.status(400).json({ error: 'Cart cannot be empty' });
  }

  const orderItems: OrderItem[] = [];
  for (const entry of rawItems) {
    const dish = db.menu.find((m) => m.id === entry.menuItemId && m.available);
    const qty = Math.max(1, Math.floor(Number(entry.quantity) || 1));
    if (!dish) continue;
    orderItems.push({
      menuItemId: dish.id,
      nameEn: dish.nameEn,
      nameMy: dish.nameMy,
      unitPrice: dish.priceMmk,
      quantity: qty,
      lineTotal: dish.priceMmk * qty,
    });
  }

  if (orderItems.length === 0) {
    return res.status(400).json({ error: 'No available menu items selected' });
  }

  const subtotal = orderItems.reduce((acc, i) => acc + i.lineTotal, 0);
  const totalQuantity = orderItems.reduce((acc, i) => acc + i.quantity, 0);

  let discountAmount = 0;
  let appliedCouponCode: string | null = null;
  let pricingType: 'coupon' | 'regular' = 'regular';

  if (couponCodeInput) {
    const coupon = db.coupons.find(
      (c) => c.code.toUpperCase() === couponCodeInput && c.active
    );
    if (!coupon) {
      return res.status(400).json({ error: 'Coupon code is invalid or inactive' });
    }
    if (coupon.vipOnly && user.accountTier !== 'vip_coupon' && user.role !== 'admin') {
      return res.status(403).json({ error: 'This coupon is exclusive to VIP Coupon Accounts' });
    }
    if (subtotal < coupon.minSpend) {
      return res.status(400).json({
        error: `Minimum spend of ${coupon.minSpend.toLocaleString()} MMK required for ${coupon.code}`,
      });
    }

    discountAmount =
      coupon.discountType === 'percent'
        ? Math.round((subtotal * coupon.discountValue) / 100)
        : Math.min(subtotal, coupon.discountValue);

    appliedCouponCode = coupon.code;
    pricingType = 'coupon';
    coupon.usageCount += 1;
    void syncStateToSupabase({ coupon });
  }

  const totalPrice = Math.max(0, subtotal - discountAmount);
  const nowIso = new Date().toISOString();
  const newOrder: Order = {
    id: `ORD-${Date.now().toString(36).toUpperCase()}`,
    userId: user.id,
    userEmail: user.email,
    userName: user.name,
    userLocation: deliveryLocation,
    userTier: user.accountTier,
    items: orderItems,
    subtotal,
    discountAmount,
    totalPrice,
    totalQuantity,
    pricingType,
    couponCode: appliedCouponCode,
    status: 'pending',
    paymentStatus: 'unpaid',
    paymentMethodId: null,
    paymentMethodName: null,
    paymentReference: null,
    paymentProofUrl: null,
    paidAt: null,
    notes,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  db.orders.unshift(newOrder);
  saveDb(db);
  void syncStateToSupabase({ order: newOrder });

  const tgText = [
    `<b>New Order ${newOrder.id}</b>`,
    `Customer: ${newOrder.userName} (${newOrder.userId})`,
    `Location: ${newOrder.userLocation}`,
    `Pricing: ${newOrder.pricingType === 'coupon' ? `COUPON (${newOrder.couponCode} -${newOrder.discountAmount.toLocaleString()} MMK)` : 'REGULAR'}`,
    `Items: ${newOrder.items.map((i) => `${i.nameEn} x${i.quantity}`).join(', ')}`,
    `Total: <b>${newOrder.totalPrice.toLocaleString()} MMK</b>`,
  ].join('\n');

  void dispatchTelegramAlerts(tgText);
  void dispatchSheetWebhooks(newOrder);

  return res.status(201).json(newOrder);
});

app.patch('/api/orders/:id/status', requireMasterAdmin, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const status = String(req.body?.status || '') as OrderStatus;
  if (!['pending', 'approved', 'rejected', 'preparing', 'delivered', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid order status' });
  }

  order.status = status;
  order.updatedAt = new Date().toISOString();
  saveDb(db);
  void syncStateToSupabase({ order });

  void dispatchTelegramAlerts(
    `Order <b>${order.id}</b> for ${order.userName} updated to <b>${status.toUpperCase()}</b> (${order.totalPrice.toLocaleString()} MMK).`
  );

  // If ordered via Telegram, notify that customer chat directly too
  if (order.userId.startsWith('TG-')) {
    const customerTgChatId = order.userId.slice(3);
    const tgNode = db.integrations.find(
      (n) => n.type === 'telegram' && n.connected && n.config.botToken
    );
    if (tgNode?.config.botToken && customerTgChatId && customerTgChatId !== tgNode.config.chatId) {
      let tgReply = `🔔 Order <b>${order.id}</b> status updated: <b>${status.toUpperCase()}</b>\n💰 Total: ${order.totalPrice.toLocaleString()} MMK`;
      if (status === 'approved') {
        const activeMethods = db.paymentConfig.methods.filter((m) => m.active);
        const methodLines = activeMethods.map(
          (m) => `• <b>${m.bankName}</b>: ${m.phoneNumber} (${m.accountName})${m.notes ? ` — ${m.notes}` : ''}`
        );
        if (db.paymentConfig.cashOnDelivery) {
          methodLines.push('• <b>Cash on Delivery</b> (ပစ္စည်းရောက်မှ ငွေရှင်း)');
        }
        tgReply = [
          `✅ <b>Order ${order.id} Approved!</b>`,
          `လူကြီးမင်းမှာယူသော product အားဆိုင်ရှင်မှ ရရှိနိုင်ကြောင်းအကြောင်းပြန်ထားပါသည်`,
          `အောက်ပါနည်းလမ်းများမှငွေရှင်း (15 မိနစ်မှ - မိနစ်30) အတွင်း ပို့ဆောင်ပေးပါမည်`,
          `💰 Total: <b>${order.totalPrice.toLocaleString()} MMK</b>`,
          ...(db.paymentConfig.requireDeposit
            ? [`📌 စရံငွေ: <b>${db.paymentConfig.depositAmount.toLocaleString()} MMK</b>`]
            : []),
          ...(methodLines.length > 0 ? ['', ...methodLines] : []),
        ].join('\n');
      }
      void sendTelegramMessage(tgNode.config.botToken, customerTgChatId, tgReply, 'HTML');
    }
  }

  void dispatchSheetWebhooks(order);

  return res.json(order);
});

// --- CUSTOMER PAYMENT CONFIRMATION & ADMIN PAYMENT STATUS ---
app.post('/api/orders/:id/pay', requireAuth, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.currentUser!;
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const isMaster =
    user.role === 'admin' && user.email.toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase();
  const isOwner =
    order.userId === user.id ||
    (Boolean(order.userEmail) && order.userEmail.toLowerCase() === user.email.toLowerCase());

  if (!isMaster && !isOwner) {
    return res.status(403).json({ error: 'You are not allowed to pay for this order' });
  }
  if (order.status === 'rejected' || order.status === 'cancelled') {
    return res.status(400).json({ error: 'Cancelled or rejected orders cannot be paid' });
  }

  const body = req.body || {};
  const nowIso = new Date().toISOString();
  order.paymentStatus = 'paid';
  order.paymentMethodId = body.paymentMethodId ? String(body.paymentMethodId) : null;
  order.paymentMethodName = String(body.paymentMethodName || 'Payment Confirmed').trim();
  order.paymentReference = body.paymentReference ? String(body.paymentReference).trim() : null;
  order.paymentProofUrl = body.paymentProofUrl ? String(body.paymentProofUrl).trim() : null;
  order.paidAt = nowIso;
  order.updatedAt = nowIso;

  saveDb(db);
  void syncStateToSupabase({ order });

  void dispatchTelegramAlerts(
    [
      `💰 <b>Payment Received: ${order.id}</b>`,
      `Customer: ${escapeTelegramHtml(order.userName)} (${escapeTelegramHtml(order.userLocation)})`,
      `Method: ${escapeTelegramHtml(order.paymentMethodName || '')}`,
      `Amount: <b>${order.totalPrice.toLocaleString()} MMK</b>`,
      ...(order.paymentReference ? [`Ref: ${escapeTelegramHtml(order.paymentReference)}`] : []),
    ].join('\n')
  );

  return res.json(order);
});

app.post('/api/orders/:id/cancel', requireAuth, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.currentUser!;
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const isMaster =
    user.role === 'admin' && user.email.toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase();
  const isOwner =
    order.userId === user.id ||
    (Boolean(order.userEmail) && order.userEmail.toLowerCase() === user.email.toLowerCase());

  if (!isMaster && !isOwner) {
    return res.status(403).json({ error: 'You are not allowed to cancel this order' });
  }
  if (order.status === 'delivered') {
    return res.status(400).json({ error: 'Delivered orders cannot be cancelled' });
  }
  if (order.status === 'rejected' || order.status === 'cancelled') {
    return res.status(400).json({ error: `Order is already ${order.status}` });
  }

  const reason = String(req.body?.reason || '').trim();
  if (!reason) {
    return res.status(400).json({
      error: 'Please let us know what went wrong or why you are cancelling this order.',
    });
  }

  const previousStatus = order.status;
  const nowIso = new Date().toISOString();
  order.status = 'cancelled';
  order.cancelReason = reason;
  order.cancelledAt = nowIso;
  order.cancelledBy = 'customer';
  order.updatedAt = nowIso;

  saveDb(db);
  void syncStateToSupabase({ order });
  void dispatchSheetWebhooks(order);

  const wasApproved = previousStatus === 'approved' || previousStatus === 'preparing';
  const statusNotice = wasApproved
    ? `⚠️ <b>Admin မှ ${previousStatus.toUpperCase()} လုပ်ပြီးသားအော်ဒါကို Customer မှ Cancel လုပ်လိုက်ပါသည်!</b>`
    : `ℹ️ Previous Status: ${previousStatus.toUpperCase()}`;

  const tgCancelMessage = [
    `🚫 <b>Customer Cancelled Order: ${escapeTelegramHtml(order.id)}</b>`,
    statusNotice,
    `👤 Customer: ${escapeTelegramHtml(order.userName)} (${escapeTelegramHtml(order.userEmail)})`,
    `📍 Location: ${escapeTelegramHtml(order.userLocation)}`,
    `🍽️ Items: ${escapeTelegramHtml(order.items.map((i) => `${i.nameEn} x${i.quantity}`).join(', '))}`,
    `💰 Total: <b>${order.totalPrice.toLocaleString()} MMK</b> (${order.paymentStatus === 'paid' ? 'PAID' : 'UNPAID'})`,
    `📝 <b>ဘာများအဆင်မပြေလို့လည်း / Cancel Reason:</b>\n${escapeTelegramHtml(reason)}`,
  ].join('\n');

  void dispatchTelegramAlerts(tgCancelMessage);

  if (order.userId.startsWith('TG-')) {
    const customerTgChatId = order.userId.slice(3);
    const tgNode = db.integrations.find(
      (n) => n.type === 'telegram' && n.connected && n.config.botToken
    );
    if (tgNode?.config.botToken && customerTgChatId && customerTgChatId !== tgNode.config.chatId) {
      void sendTelegramMessage(
        tgNode.config.botToken,
        customerTgChatId,
        `🚫 Order <b>${escapeTelegramHtml(order.id)}</b> has been cancelled.\n📝 Reason sent to Admin: ${escapeTelegramHtml(reason)}`,
        'HTML'
      );
    }
  }

  return res.json(order);
});

app.patch('/api/orders/:id/payment-status', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Order not found' });

  const nextStatus = String(req.body?.paymentStatus || '') as OrderPaymentStatus;
  if (!['paid', 'unpaid'].includes(nextStatus)) {
    return res.status(400).json({ error: 'Invalid payment status' });
  }

  const nowIso = new Date().toISOString();
  order.paymentStatus = nextStatus;
  if (nextStatus === 'paid') {
    order.paidAt = order.paidAt || nowIso;
    order.paymentMethodName =
      String(req.body?.paymentMethodName || order.paymentMethodName || 'Confirmed by Admin').trim();
  } else {
    order.paidAt = null;
  }
  order.updatedAt = nowIso;

  saveDb(db);
  void syncStateToSupabase({ order });
  return res.json(order);
});

app.post('/api/admin/reset-orders', requireMasterAdmin, (_req: AuthedRequest, res: Response) => {
  const result = resetOrdersAndDailyLedger();
  return res.json({
    ok: true,
    clearedOrders: result.clearedOrders,
    resetAt: result.resetAt,
  });
});

// --- CUSTOMER ACCOUNT MANAGEMENT ---
app.put('/api/users/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });

  const isMaster = req.currentUser!.email.toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase();
  const isSelf = req.currentUser!.id === target.id;
  if (!isMaster && !isSelf) {
    return res.status(403).json({ error: 'Permission denied' });
  }

  const body = req.body || {};
  if (body.name !== undefined) target.name = String(body.name).trim() || target.name;
  if (body.location !== undefined) target.location = String(body.location).trim() || target.location;
  if (isMaster && body.accountTier && ['vip_coupon', 'standard'].includes(body.accountTier)) {
    target.accountTier = body.accountTier;
  }

  saveDb(db);
  void syncStateToSupabase({ user: target });
  return res.json(toPublicUser(target));
});

app.post('/api/users/:id/password', requireAuth, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });

  const isMaster = req.currentUser!.email.toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase();
  const isSelf = req.currentUser!.id === target.id;
  if (!isMaster && !isSelf) {
    return res.status(403).json({ error: 'Permission denied' });
  }

  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  target.passwordHash = hashPassword(newPassword);
  saveDb(db);
  const authUid =
    target.uid && /^[0-9a-f-]{36}$/i.test(target.uid)
      ? target.uid
      : (await findSupabaseAuthUserByEmail(target.email))?.id;
  if (authUid) {
    target.uid = authUid;
    saveDb(db);
    await updateSupabaseAuthPassword(authUid, newPassword);
  }
  await syncStateToSupabase({ user: target });
  return res.json({ ok: true });
});

app.delete('/api/users/:id', requireMasterAdmin, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (target.email.toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase()) {
    return res.status(400).json({ error: 'Cannot delete the Master Admin account' });
  }

  db.users = db.users.filter((u) => u.id !== target.id);
  saveDb(db);
  if (target.uid) {
    await deleteSupabaseAuthUser(target.uid);
  }
  await syncStateToSupabase({ deleteUserId: target.id });
  return res.json({ ok: true });
});

// --- COUPONS (MASTER ADMIN ONLY) ---
app.post('/api/coupons', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const body = req.body || {};
  const code = String(body.code || '').trim().toUpperCase();
  if (!code) return res.status(400).json({ error: 'Coupon code is required' });
  if (db.coupons.some((c) => c.code.toUpperCase() === code)) {
    return res.status(409).json({ error: 'Coupon code already exists' });
  }

  const newCoupon = {
    id: `CPN-${Date.now().toString(36).toUpperCase()}`,
    code,
    titleEn: String(body.titleEn || `${code} Discount`).trim(),
    titleMy: String(body.titleMy || body.titleEn || `${code} လျှော့ဈေး`).trim(),
    discountType: (body.discountType === 'fixed' ? 'fixed' : 'percent') as 'fixed' | 'percent',
    discountValue: Math.max(1, Number(body.discountValue) || 10),
    minSpend: Math.max(0, Number(body.minSpend) || 0),
    vipOnly: Boolean(body.vipOnly),
    active: body.active !== false,
    usageCount: 0,
    createdAt: new Date().toISOString(),
  };

  db.coupons.unshift(newCoupon);
  saveDb(db);
  void syncStateToSupabase({ coupon: newCoupon });
  return res.status(201).json(newCoupon);
});

app.put('/api/coupons/:id', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const idx = db.coupons.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Coupon not found' });

  const prev = db.coupons[idx];
  const body = req.body || {};
  db.coupons[idx] = {
    ...prev,
    code: body.code ? String(body.code).trim().toUpperCase() : prev.code,
    titleEn: body.titleEn !== undefined ? String(body.titleEn).trim() : prev.titleEn,
    titleMy: body.titleMy !== undefined ? String(body.titleMy).trim() : prev.titleMy,
    discountType: body.discountType || prev.discountType,
    discountValue:
      body.discountValue !== undefined ? Math.max(1, Number(body.discountValue)) : prev.discountValue,
    minSpend: body.minSpend !== undefined ? Math.max(0, Number(body.minSpend)) : prev.minSpend,
    vipOnly: body.vipOnly !== undefined ? Boolean(body.vipOnly) : prev.vipOnly,
    active: body.active !== undefined ? Boolean(body.active) : prev.active,
  };
  saveDb(db);
  void syncStateToSupabase({ coupon: db.coupons[idx] });
  return res.json(db.coupons[idx]);
});

app.delete('/api/coupons/:id', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const before = db.coupons.length;
  db.coupons = db.coupons.filter((c) => c.id !== req.params.id);
  if (db.coupons.length === before) return res.status(404).json({ error: 'Coupon not found' });
  saveDb(db);
  void syncStateToSupabase({ deleteCouponId: String(req.params.id) });
  return res.json({ ok: true });
});

app.post('/api/coupons/verify', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const user = req.currentUser!;
  const code = String(req.body?.code || '').trim().toUpperCase();
  if (!code) {
    return res.status(400).json({ error: 'Coupon code is required' });
  }
  const coupon = db.coupons.find((c) => c.code.toUpperCase() === code && c.active);
  if (!coupon) {
    return res.status(404).json({ error: 'Coupon code is invalid or inactive' });
  }
  if (coupon.vipOnly && user.accountTier !== 'vip_coupon' && user.role !== 'admin') {
    return res.status(403).json({ error: 'This coupon is exclusive to VIP Coupon Accounts' });
  }
  return res.json({ coupon });
});

// --- SETTINGS ---
app.put('/api/settings', requireAuth, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const isMaster = req.currentUser!.email.toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase();
  const body = req.body || {};

  if (body.theme && ['dark', 'light'].includes(body.theme)) {
    db.settings.theme = body.theme;
  }
  if (body.language && ['en', 'my'].includes(body.language)) {
    db.settings.language = body.language;
  }
  if (isMaster) {
    if (body.backgroundPreset) db.settings.backgroundPreset = body.backgroundPreset;
    if (body.customBackgroundUrl !== undefined)
      db.settings.customBackgroundUrl = String(body.customBackgroundUrl);
    if (body.restaurantNameEn) db.settings.restaurantNameEn = String(body.restaurantNameEn).trim();
    if (body.restaurantNameMy) db.settings.restaurantNameMy = String(body.restaurantNameMy).trim();
  }

  saveDb(db);
  void syncStateToSupabase({ settings: db.settings });
  return res.json(db.settings);
});

// --- CUSTOMER USER GUIDE BOT CONFIGURATION (MASTER ADMIN ONLY) ---
app.put('/api/admin/user-guide', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const prev: UserGuideConfig = db.userGuide || DEFAULT_USER_GUIDE_CONFIG;
  const body = req.body || {};

  const botNameEn = String(body.botNameEn ?? body.botNameMy ?? prev.botNameEn).trim();
  const botNameMy = String(body.botNameMy ?? body.botNameEn ?? prev.botNameMy).trim();
  const welcomeMessageEn = String(
    body.welcomeMessageEn ?? body.welcomeMessageMy ?? prev.welcomeMessageEn
  ).trim();
  const welcomeMessageMy = String(
    body.welcomeMessageMy ?? body.welcomeMessageEn ?? prev.welcomeMessageMy
  ).trim();
  const fallbackMessageEn = String(
    body.fallbackMessageEn ?? body.fallbackMessageMy ?? prev.fallbackMessageEn
  ).trim();
  const fallbackMessageMy = String(
    body.fallbackMessageMy ?? body.fallbackMessageEn ?? prev.fallbackMessageMy
  ).trim();

  const rawButtons = Array.isArray(body.buttons) ? body.buttons : prev.buttons;
  const normalizedButtons: UserGuideButton[] = [];
  for (let i = 0; i < rawButtons.length; i++) {
    const item = rawButtons[i] || {};
    const rawLabelEn = String(item.labelEn || '').trim();
    const rawLabelMy = String(item.labelMy || '').trim();
    const rawAnswerEn = String(item.answerEn || '').trim();
    const rawAnswerMy = String(item.answerMy || '').trim();
    const labelEn = rawLabelEn || rawLabelMy;
    const labelMy = rawLabelMy || rawLabelEn;
    const answerEn = rawAnswerEn || rawAnswerMy;
    const answerMy = rawAnswerMy || rawAnswerEn;
    if (!labelEn && !answerEn) continue;
    normalizedButtons.push({
      id:
        String(item.id || '').trim() ||
        `UGB-${Date.now().toString(36).toUpperCase()}-${i + 1}`,
      labelEn: labelEn || 'Question',
      labelMy: labelMy || 'မေးခွန်း',
      answerEn: answerEn || labelEn,
      answerMy: answerMy || labelMy,
      active: item.active !== false,
    });
  }

  const nextGuide: UserGuideConfig = {
    enabled: body.enabled !== undefined ? Boolean(body.enabled) : prev.enabled,
    botNameEn: botNameEn || prev.botNameEn,
    botNameMy: botNameMy || prev.botNameMy,
    welcomeMessageEn: welcomeMessageEn || prev.welcomeMessageEn,
    welcomeMessageMy: welcomeMessageMy || prev.welcomeMessageMy,
    fallbackMessageEn: fallbackMessageEn || prev.fallbackMessageEn,
    fallbackMessageMy: fallbackMessageMy || prev.fallbackMessageMy,
    buttons: normalizedButtons,
    updatedAt: new Date().toISOString(),
  };

  db.userGuide = nextGuide;
  saveDb(db);
  void syncStateToSupabase({ userGuide: nextGuide });
  return res.json(nextGuide);
});

// --- ADMIN GMAIL SMTP SETTINGS FOR PASSWORD RESET CODES ---
app.get('/api/admin/email-settings', requireMasterAdmin, (_req: AuthedRequest, res: Response) => {
  const db = getDb();
  const resolved = resolveSmtpTransport(db.smtpConfig || null);
  const resendConfigured = Boolean((process.env.RESEND_API_KEY || '').trim());
  return res.json({
    configured: Boolean(resolved) || resendConfigured,
    source: resolved ? resolved.source : resendConfigured ? 'env' : 'none',
    gmailUser: resolved?.user || db.smtpConfig?.user || '',
    host: resolved?.host || db.smtpConfig?.host || 'smtp.gmail.com',
    port: resolved?.port || db.smtpConfig?.port || 465,
  });
});

app.put('/api/admin/email-settings', requireMasterAdmin, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const body = req.body || {};
  const clear = Boolean(body.clear);

  if (clear) {
    db.smtpConfig = null;
    saveDb(db);
    await syncStateToSupabase({ smtpConfig: null });
    return res.json({ ok: true, configured: Boolean(resolveSmtpTransport(null)), gmailUser: '' });
  }

  const gmailUser = String(body.gmailUser || '').trim();
  const rawPass = String(body.appPassword || '').replace(/\s+/g, '').trim();
  const host = String(body.host || db.smtpConfig?.host || 'smtp.gmail.com').trim();
  const port = Number(body.port || db.smtpConfig?.port || 465) || 465;

  if (!gmailUser || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(gmailUser)) {
    return res.status(400).json({ error: 'Valid Gmail sender address is required.' });
  }

  const effectivePass = rawPass || db.smtpConfig?.pass || '';
  if (!effectivePass) {
    return res.status(400).json({ error: 'Gmail App Password is required.' });
  }

  const nextSmtp = {
    host,
    port,
    user: gmailUser,
    pass: effectivePass,
  };

  if (body.verify !== false) {
    const check = await verifySmtpConnection(nextSmtp);
    if (!check.ok) {
      return res.status(400).json({
        error: `SMTP verification failed: ${check.error || 'Invalid Gmail or App Password'}`,
      });
    }
  }

  db.smtpConfig = nextSmtp;
  saveDb(db);
  await syncStateToSupabase({ smtpConfig: nextSmtp });

  return res.json({
    ok: true,
    configured: true,
    source: 'admin',
    gmailUser: nextSmtp.user,
    host: nextSmtp.host,
    port: nextSmtp.port,
  });
});

// --- PAYMENTS CONFIGURATION & METHODS (MASTER ADMIN ONLY) ---
app.put('/api/payments/settings', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const body = req.body || {};

  if (body.cashOnDelivery !== undefined) {
    db.paymentConfig.cashOnDelivery = Boolean(body.cashOnDelivery);
  }
  if (body.requireDeposit !== undefined) {
    db.paymentConfig.requireDeposit = Boolean(body.requireDeposit);
  }
  if (body.depositAmount !== undefined) {
    db.paymentConfig.depositAmount = Math.max(0, Math.round(Number(body.depositAmount) || 0));
  }

  saveDb(db);
  void syncStateToSupabase({ paymentConfig: db.paymentConfig });
  return res.json(db.paymentConfig);
});

app.post('/api/payments/methods', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const body = req.body || {};
  const bankName = String(body.bankName || '').trim();
  const accountName = String(body.accountName || '').trim();
  const phoneNumber = String(body.phoneNumber || '').trim();

  if (!bankName || !accountName || !phoneNumber) {
    return res.status(400).json({ error: 'Wallet/Bank Name, Account Name, and Phone Number are required' });
  }

  const newMethod: PaymentMethodItem = {
    id: `PAY-${Date.now().toString(36).toUpperCase()}`,
    bankName,
    accountName,
    phoneNumber,
    notes: String(body.notes || '').trim(),
    qrCodeUrl: String(body.qrCodeUrl || '').trim(),
    active: body.active !== false,
    createdAt: new Date().toISOString(),
  };

  db.paymentConfig.methods.push(newMethod);
  saveDb(db);
  void syncStateToSupabase({ paymentConfig: db.paymentConfig });
  return res.status(201).json(newMethod);
});

app.put('/api/payments/methods/:id', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const idx = db.paymentConfig.methods.findIndex((m) => m.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Payment method not found' });

  const prev = db.paymentConfig.methods[idx];
  const body = req.body || {};
  db.paymentConfig.methods[idx] = {
    ...prev,
    bankName: body.bankName !== undefined ? String(body.bankName).trim() : prev.bankName,
    accountName: body.accountName !== undefined ? String(body.accountName).trim() : prev.accountName,
    phoneNumber: body.phoneNumber !== undefined ? String(body.phoneNumber).trim() : prev.phoneNumber,
    notes: body.notes !== undefined ? String(body.notes).trim() : prev.notes,
    qrCodeUrl: body.qrCodeUrl !== undefined ? String(body.qrCodeUrl).trim() : prev.qrCodeUrl,
    active: body.active !== undefined ? Boolean(body.active) : prev.active,
  };

  saveDb(db);
  void syncStateToSupabase({ paymentConfig: db.paymentConfig });
  return res.json(db.paymentConfig.methods[idx]);
});

app.delete('/api/payments/methods/:id', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const before = db.paymentConfig.methods.length;
  db.paymentConfig.methods = db.paymentConfig.methods.filter((m) => m.id !== req.params.id);
  if (db.paymentConfig.methods.length === before) {
    return res.status(404).json({ error: 'Payment method not found' });
  }
  saveDb(db);
  void syncStateToSupabase({ paymentConfig: db.paymentConfig });
  return res.json({ ok: true });
});

// --- INTEGRATIONS ---
app.post('/api/integrations', requireMasterAdmin, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const body = req.body || {};
  const type = (body.type || 'api') as IntegrationNode['type'];
  if (!['telegram', 'google_sheet', 'ai_agent', 'api'].includes(type)) {
    return res.status(400).json({ error: 'Invalid integration type' });
  }

  const newNode: IntegrationNode = {
    id: `INT-${Date.now().toString(36).toUpperCase()}`,
    type,
    name: String(body.name || 'New API Connection').trim(),
    subtitle: String(body.subtitle || 'Active restaurant API integration').trim(),
    connected: body.connected !== false,
    lastSyncAt: new Date().toISOString(),
    config: {
      botToken: body.config?.botToken || '',
      botUsername: body.config?.botUsername || '',
      chatId: body.config?.chatId || '',
      websiteUrl: body.config?.websiteUrl || '',
      spreadsheetId: String(body.config?.spreadsheetId || '').trim().match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)?.[1] || String(body.config?.spreadsheetId || '').trim(),
      sheetTab: body.config?.sheetTab || 'Orders',
      webhookUrl: String(body.config?.webhookUrl || '').trim(),
      agentRole: body.config?.agentRole || '',
      model: body.config?.model || 'gemini-4-hydrogen',
      apiUrl: body.config?.apiUrl || '',
      apiMethod: body.config?.apiMethod || 'POST',
      apiKey: body.config?.apiKey || '',
      ...(type === 'api'
        ? {
            apiType: (['url', 'api', 'file', 'telegram_user'].includes(body.config?.apiType)
              ? body.config.apiType
              : 'api') as 'url' | 'api' | 'file' | 'telegram_user',
            fileName: body.config?.fileName || '',
            fileSize: Number(body.config?.fileSize) || 0,
            fileMimeType: body.config?.fileMimeType || '',
            fileContent: body.config?.fileContent || '',
          }
        : {}),
    },
  };

  db.integrations.push(newNode);
  saveDb(db);

  if (newNode.type === 'telegram' && newNode.connected && newNode.config.botToken) {
    const originHint = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    const activated = await activateTelegramIntegration(newNode, originHint);
    if (!activated.ok) {
      db.integrations = db.integrations.filter((n) => n.id !== newNode.id);
      saveDb(db);
      return res.status(400).json({ error: activated.error || 'Failed to connect Telegram Bot' });
    }
  } else {
    void syncStateToSupabase({ integration: newNode });
    syncTelegramBotPollers();
  }

  return res.status(201).json(newNode);
});

app.put('/api/integrations/:id', requireMasterAdmin, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const idx = db.integrations.findIndex((n) => n.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Integration not found' });

  const prev = db.integrations[idx];
  const body = req.body || {};
  const incomingConfig = { ...(body.config || {}) };
  if (typeof incomingConfig.spreadsheetId === 'string') {
    const rawId = incomingConfig.spreadsheetId.trim();
    incomingConfig.spreadsheetId =
      rawId.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/)?.[1] || rawId;
  }
  if (typeof incomingConfig.webhookUrl === 'string') {
    incomingConfig.webhookUrl = incomingConfig.webhookUrl.trim();
  }
  const updatedNode: IntegrationNode = {
    ...prev,
    name: body.name !== undefined ? String(body.name).trim() : prev.name,
    subtitle: body.subtitle !== undefined ? String(body.subtitle).trim() : prev.subtitle,
    connected: body.connected !== undefined ? Boolean(body.connected) : prev.connected,
    lastSyncAt: body.lastSyncAt || prev.lastSyncAt,
    config: {
      ...prev.config,
      ...incomingConfig,
    },
  };
  db.integrations[idx] = updatedNode;
  saveDb(db);

  if (updatedNode.type === 'telegram') {
    const tokenChanged =
      Boolean(body.config?.botToken) && body.config.botToken !== prev.config.botToken;
    const newlyConnected = updatedNode.connected && !prev.connected;
    if ((tokenChanged || newlyConnected) && updatedNode.connected && updatedNode.config.botToken) {
      const originHint = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
      const activated = await activateTelegramIntegration(updatedNode, originHint);
      if (!activated.ok) {
        db.integrations[idx] = prev;
        saveDb(db);
        return res.status(400).json({ error: activated.error || 'Invalid Telegram Bot Token' });
      }
      return res.json(db.integrations[idx]);
    }
  }

  void syncStateToSupabase({ integration: db.integrations[idx] });
  syncTelegramBotPollers();
  return res.json(db.integrations[idx]);
});

app.delete('/api/integrations/:id', requireMasterAdmin, (req: AuthedRequest, res: Response) => {
  const db = getDb();
  db.integrations = db.integrations.filter((n) => n.id !== req.params.id);
  saveDb(db);
  void syncStateToSupabase({ deleteIntegrationId: String(req.params.id) });
  syncTelegramBotPollers();
  return res.json({ ok: true });
});

app.post('/api/integrations/:id/test', requireMasterAdmin, async (req: AuthedRequest, res: Response) => {
  const db = getDb();
  const node = db.integrations.find((n) => n.id === req.params.id);
  if (!node) return res.status(404).json({ error: 'Integration not found' });

  if (node.type === 'telegram') {
    const token = node.config.botToken;
    const chatId = node.config.chatId;
    if (!token || !chatId) {
      return res.status(400).json({ error: 'Bot Token and Chat ID are required to test Telegram.' });
    }
    try {
      const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text: `Shwe Mandalay Grill connected! Today's orders: ${db.orders.length}.`,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        return res.status(400).json({ error: data?.description || 'Telegram API rejected request' });
      }
      node.connected = true;
      node.lastSyncAt = new Date().toISOString();
      saveDb(db);
      void syncStateToSupabase({ integration: node });
      return res.json({ ok: true, message: 'Test message delivered to Telegram!' });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Telegram connection failed' });
    }
  }

  if (node.type === 'google_sheet') {
    if (node.config.webhookUrl) {
      try {
        const resp = await fetch(node.config.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'test_sync',
            ordersCount: db.orders.length,
            timestamp: new Date().toISOString(),
          }),
        });
        if (!resp.ok) {
          return res.status(400).json({ error: `Webhook returned HTTP ${resp.status}` });
        }
        node.connected = true;
        node.lastSyncAt = new Date().toISOString();
        saveDb(db);
        void syncStateToSupabase({ integration: node });
        return res.json({ ok: true, message: 'Google Sheet webhook pinged successfully!' });
      } catch (err: any) {
        return res.status(500).json({ error: err?.message || 'Webhook request failed' });
      }
    }
    return res.json({ ok: true, message: 'Google Sheet ready! Use Export Daily Sheet in Admin Panel.' });
  }

  if (node.type === 'api') {
    const mode = node.config.apiType || 'api';

    if (mode === 'file') {
      if (!node.config.fileName) {
        return res.status(400).json({ error: 'Please attach a file before testing.' });
      }
      node.connected = true;
      node.lastSyncAt = new Date().toISOString();
      saveDb(db);
      void syncStateToSupabase({ integration: node });
      return res.json({ ok: true, message: `File "${node.config.fileName}" is attached and ready!` });
    }

    if (mode === 'telegram_user') {
      const targetChatId = (node.config.chatId || '').trim();
      const activeBot = db.integrations.find(
        (n) => n.type === 'telegram' && n.connected && n.config.botToken
      );
      if (!activeBot?.config.botToken) {
        return res.status(400).json({ error: 'Connect the main Telegram Bot first.' });
      }
      if (!targetChatId) {
        return res.status(400).json({ error: 'Telegram User ID / Chat ID is required.' });
      }
      const ping = await sendTelegramMessage(
        activeBot.config.botToken,
        targetChatId,
        `✅ ${node.name} linked to ${db.settings.restaurantNameEn}!`
      );
      if (!ping.ok) {
        return res.status(400).json({ error: ping.error || 'Telegram User ID rejected request.' });
      }
      node.connected = true;
      node.lastSyncAt = new Date().toISOString();
      saveDb(db);
      void syncStateToSupabase({ integration: node });
      return res.json({ ok: true, message: `Telegram User ID (${targetChatId}) connected!` });
    }

    const apiUrl = (node.config.apiUrl || '').trim();
    const apiKeyVal = (node.config.apiKey || '').trim();
    if (!apiUrl && !apiKeyVal) {
      return res.status(400).json({
        error:
          mode === 'url'
            ? 'URL is required to test connection.'
            : 'API Key or Endpoint URL is required.',
      });
    }
    if (mode === 'api' && !/^https?:\/\//i.test(apiUrl)) {
      node.connected = true;
      node.lastSyncAt = new Date().toISOString();
      saveDb(db);
      void syncStateToSupabase({ integration: node });
      return res.json({ ok: true, message: 'API Key / Token saved & active!' });
    }
    try {
      const method = mode === 'url' ? 'GET' : node.config.apiMethod || 'POST';
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (node.config.apiKey) {
        headers.Authorization = `Bearer ${node.config.apiKey}`;
        headers['x-api-key'] = node.config.apiKey;
      }
      const resp = await fetch(apiUrl, {
        method,
        headers,
        body:
          method === 'GET'
            ? undefined
            : JSON.stringify({
                event: 'test_connection',
                restaurant: db.settings.restaurantNameEn,
                ordersCount: db.orders.length,
                timestamp: new Date().toISOString(),
              }),
      });
      if (!resp.ok) {
        return res.status(400).json({ error: `Endpoint returned HTTP ${resp.status}` });
      }
      node.connected = true;
      node.lastSyncAt = new Date().toISOString();
      saveDb(db);
      void syncStateToSupabase({ integration: node });
      return res.json({ ok: true, message: `Connected successfully (HTTP ${resp.status})!` });
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || 'Connection failed' });
    }
  }

  node.connected = true;
  node.lastSyncAt = new Date().toISOString();
  saveDb(db);
  return res.json({ ok: true, message: 'Gemini AI Agent ready.' });
});

app.post(
  '/api/integrations/google-sheet/export-daily',
  requireMasterAdmin,
  async (req: AuthedRequest, res: Response) => {
    const db = getDb();
    const dateKey =
      String(req.body?.dateKey || new Date().toISOString().slice(0, 10)).trim() ||
      new Date().toISOString().slice(0, 10);
    const scope = req.body?.scope === 'all' ? 'all' : 'date';

    const sheetNodes = db.integrations.filter((n) => n.type === 'google_sheet');
    const webhookNodes = sheetNodes.filter((n) => n.config.webhookUrl && n.config.webhookUrl.trim());

    const scopedOrders = (
      scope === 'all'
        ? [...db.orders]
        : db.orders.filter((o) => o.createdAt.slice(0, 10) === dateKey)
    ).sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const validOrders = scopedOrders.filter(
      (o) => o.status !== 'rejected' && o.status !== 'cancelled'
    );

    const dishMap = new Map<
      string,
      { nameEn: string; nameMy: string; unitPrice: number; quantity: number; revenue: number }
    >();
    for (const order of validOrders) {
      for (const item of order.items) {
        const key = item.menuItemId || item.nameEn;
        const prev = dishMap.get(key) || {
          nameEn: item.nameEn,
          nameMy: item.nameMy,
          unitPrice: item.unitPrice,
          quantity: 0,
          revenue: 0,
        };
        prev.quantity += item.quantity;
        prev.revenue += item.lineTotal;
        dishMap.set(key, prev);
      }
    }

    const reportPayload = {
      event: 'daily_ledger_export',
      restaurant: db.settings.restaurantNameEn,
      dateLabel: scope === 'all' ? `ALL (${dateKey})` : dateKey,
      scope,
      exportedAt: new Date().toISOString(),
      summary: {
        totalOrdersCount: scopedOrders.length,
        validOrdersCount: validOrders.length,
        cancelledOrdersCount: scopedOrders.filter((o) => o.status === 'cancelled').length,
        rejectedOrdersCount: scopedOrders.filter((o) => o.status === 'rejected').length,
        totalQuantity: validOrders.reduce((acc, o) => acc + o.totalQuantity, 0),
        grossSubtotalMmk: validOrders.reduce((acc, o) => acc + o.subtotal, 0),
        totalDiscountMmk: validOrders.reduce((acc, o) => acc + o.discountAmount, 0),
        netRevenueMmk: validOrders.reduce((acc, o) => acc + o.totalPrice, 0),
        paidAmountMmk: validOrders
          .filter((o) => o.paymentStatus === 'paid')
          .reduce((acc, o) => acc + o.totalPrice, 0),
        unpaidAmountMmk: validOrders
          .filter((o) => o.paymentStatus !== 'paid')
          .reduce((acc, o) => acc + o.totalPrice, 0),
        couponOrdersCount: validOrders.filter((o) => o.pricingType === 'coupon').length,
        regularOrdersCount: validOrders.filter((o) => o.pricingType === 'regular').length,
        uniqueBuyers: new Set(validOrders.map((o) => o.userId)).size,
      },
      dishBreakdown: Array.from(dishMap.values()).sort((a, b) => b.revenue - a.revenue),
      orders: scopedOrders.map((o) => ({
        id: o.id,
        createdAt: o.createdAt,
        userId: o.userId,
        userName: o.userName,
        userLocation: o.userLocation,
        itemsSummary: o.items.map((i) => `${i.nameEn} x${i.quantity}`).join('; '),
        totalQuantity: o.totalQuantity,
        pricingType: o.pricingType,
        couponCode: o.couponCode || '-',
        subtotal: o.subtotal,
        discountAmount: o.discountAmount,
        totalPrice: o.totalPrice,
        paymentStatus: o.paymentStatus || 'unpaid',
        paymentMethodName: o.paymentMethodName || '-',
        status: o.status,
        cancelReason: o.cancelReason || '',
        notes: o.notes || '',
      })),
    };

    let webhookSent = 0;
    const webhookErrors: string[] = [];
    for (const node of webhookNodes) {
      try {
        const resp = await fetch(node.config.webhookUrl!.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...reportPayload,
            spreadsheetId: node.config.spreadsheetId || '',
            sheetTab: node.config.sheetTab || 'Orders',
          }),
        });
        if (resp.ok) {
          webhookSent++;
          node.connected = true;
          node.lastSyncAt = new Date().toISOString();
        } else {
          webhookErrors.push(`${node.name}: HTTP ${resp.status}`);
        }
      } catch (err: any) {
        webhookErrors.push(`${node.name}: ${err?.message || 'Network error'}`);
      }
    }

    if (webhookSent > 0) {
      saveDb(db);
      for (const n of webhookNodes) {
        void syncStateToSupabase({ integration: n });
      }
    }

    return res.json({
      ok: true,
      webhookSent,
      webhookErrors,
      ordersCount: scopedOrders.length,
    });
  }
);

// --- AI ACCOUNTING & OPERATIONS ASSISTANT ---
app.post('/api/ai/assistant', requireMasterAdmin, async (req: AuthedRequest, res: Response) => {
  const prompt = String(req.body?.prompt || '').trim();
  const language =
    req.body?.language === 'my'
      ? 'Burmese (Myanmar Unicode)'
      : 'English (with clear Burmese terms where helpful)';
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required' });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(500).json({
      error: 'GEMINI_API_KEY is not configured in environment secrets.',
    });
  }

  const db = getDb();
  const analytics = computeAnalytics(db.orders);
  const ledger = buildCustomerLedger(db.users, db.orders);

  const dbSnapshot = {
    restaurant: db.settings.restaurantNameEn,
    todayDate: new Date().toISOString().slice(0, 10),
    analytics: {
      totalRevenueMmk: analytics.totalRevenue,
      todayRevenueMmk: analytics.todayRevenue,
      totalOrders: analytics.totalOrders,
      todayOrders: analytics.todayOrders,
      pendingOrders: analytics.pendingOrders,
      approvedOrCompletedOrders: analytics.approvedOrders,
      rejectedOrders: analytics.rejectedOrders,
      couponOrdersCount: analytics.couponOrdersCount,
      regularOrdersCount: analytics.regularOrdersCount,
      totalCouponDiscountGivenMmk: analytics.totalDiscountGiven,
      uniqueDailyBuyers: analytics.uniqueDailyBuyers,
      topDishes: analytics.topDishes,
      locationBreakdown: analytics.locationBreakdown,
    },
    customersSummary: ledger.map((c) => ({
      id: c.id,
      name: c.name,
      location: c.location,
      tier: c.accountTier,
      orders: c.orderCount,
      qty: c.totalQuantity,
      totalSpentMmk: c.totalSpent,
      couponOrders: c.couponOrdersCount,
      regularOrders: c.regularOrdersCount,
    })),
    activeCoupons: db.coupons,
    recentOrders: db.orders.slice(0, 15).map((o) => ({
      id: o.id,
      customer: o.userName,
      location: o.userLocation,
      pricingType: o.pricingType,
      couponCode: o.couponCode,
      subtotal: o.subtotal,
      discount: o.discountAmount,
      total: o.totalPrice,
      qty: o.totalQuantity,
      status: o.status,
      date: o.createdAt,
    })),
  };

  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction: `You are the Senior Accounting & Operations AI Agent for "${db.settings.restaurantNameEn}".
Respond clearly in ${language}.
Always ground every number, dish name, customer total, coupon deduction, and location breakdown strictly in the LIVE DATABASE SNAPSHOT below.
Format financial amounts in MMK with comma separators. Be concise, accurate, and actionable for the restaurant owner.

LIVE DATABASE SNAPSHOT:
${JSON.stringify(dbSnapshot, null, 2)}`,
      },
    });

    return res.json({
      reply: response.text || 'Unable to generate accounting analysis.',
      snapshotTime: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error('Gemini API error:', err);
    return res.status(500).json({
      error: err?.message || 'AI Accounting Agent encountered an error.',
    });
  }
});

// --- VITE DEV / PROD STATIC SERVING ---
async function startServer() {
  app.all('/api/*', (_req: Request, res: Response) => {
    return res.status(404).json({ error: 'API route not found' });
  });

  setTelegramOrderHook((order) => dispatchSheetWebhooks(order));
  await hydrateFromSupabaseOnce();
  syncTelegramBotPollers();

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve('dist'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve('dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve('dist/index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Shwe Mandalay Grill server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
