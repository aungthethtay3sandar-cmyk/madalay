import type { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type {
  AnalyticsSummary,
  AppSettings,
  Coupon,
  CustomerLedgerRow,
  IntegrationNode,
  MenuItem,
  Order,
  OrderItem,
  OrderStatus,
  PublicUser,
  UserRole,
} from '../types';
import { apiFetch } from '../utils/api';
import { auth, db } from './firebase';
import {
  DEFAULT_SETTINGS,
  INITIAL_COUPONS,
  INITIAL_INTEGRATIONS,
  INITIAL_MENU_30,
  MASTER_ADMIN_EMAIL,
} from './seedData';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isMasterAdminEmail(email?: string | null): boolean {
  return String(email || '').trim().toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase();
}

export function resolveRole(email?: string | null): UserRole {
  return isMasterAdminEmail(email) ? 'admin' : 'customer';
}

export async function getFirebaseIdToken(): Promise<string | null> {
  if (!auth.currentUser) return null;
  return auth.currentUser.getIdToken();
}

function relaySupabaseSync(payload: {
  entity: 'user' | 'menu' | 'coupon' | 'order' | 'settings';
  action: 'upsert' | 'delete';
  data?: unknown;
  id?: string;
}) {
  void apiFetch('/api/supabase/sync', {
    method: 'POST',
    body: JSON.stringify(payload),
  }).catch(() => {
    // Non-blocking sync; Firestore remains primary live store
  });
}

export async function syncAuthenticatedUser(
  firebaseUser: FirebaseUser,
  overrideLocation?: string
): Promise<PublicUser> {
  const email = (firebaseUser.email || '').trim().toLowerCase();
  if (!email) {
    throw new Error('Google account does not expose an email address.');
  }

  const role = resolveRole(email);
  const userDocRef = doc(db, 'users', firebaseUser.uid);
  const path = `users/${firebaseUser.uid}`;

  try {
    const snap = await getDoc(userDocRef);
    if (snap.exists()) {
      const data = snap.data() as PublicUser;
      const updates: Partial<PublicUser> = {};
      if (overrideLocation && overrideLocation.trim() && data.location !== overrideLocation.trim()) {
        updates.location = overrideLocation.trim();
      }
      if (Object.keys(updates).length > 0) {
        await updateDoc(userDocRef, updates);
      }
      const resolvedUser = {
        ...data,
        ...updates,
        role,
      };
      relaySupabaseSync({ entity: 'user', action: 'upsert', data: resolvedUser });
      return resolvedUser;
    }

    const profile: PublicUser = {
      id: role === 'admin' ? 'USR-ADMIN-01' : `USR-${firebaseUser.uid.slice(0, 6).toUpperCase()}`,
      uid: firebaseUser.uid,
      email,
      name: (firebaseUser.displayName || email.split('@')[0] || 'Guest').slice(0, 120),
      location:
        (overrideLocation && overrideLocation.trim()) ||
        (role === 'admin' ? 'Mandalay Flagship Branch' : 'Yangon, Myanmar'),
      role,
      accountTier: role === 'admin' ? 'vip_coupon' : 'standard',
      verified: Boolean(firebaseUser.emailVerified),
      createdAt: new Date().toISOString(),
    };

    await setDoc(userDocRef, profile);
    relaySupabaseSync({ entity: 'user', action: 'upsert', data: profile });
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureAdminSeedData(): Promise<void> {
  if (!isMasterAdminEmail(auth.currentUser?.email)) return;

  try {
    const [menuSnap, couponSnap, intSnap, settingsSnap] = await Promise.all([
      getDocs(collection(db, 'menu')),
      getDocs(collection(db, 'coupons')),
      getDocs(collection(db, 'integrations')),
      getDoc(doc(db, 'settings', 'global')),
    ]);

    if (menuSnap.empty) {
      const batch = writeBatch(db);
      for (const item of INITIAL_MENU_30) {
        batch.set(doc(db, 'menu', item.id), item);
      }
      await batch.commit();
      relaySupabaseSync({ entity: 'menu', action: 'upsert', data: INITIAL_MENU_30 });
    }

    if (couponSnap.empty) {
      const batch = writeBatch(db);
      for (const coupon of INITIAL_COUPONS) {
        batch.set(doc(db, 'coupons', coupon.id), coupon);
      }
      await batch.commit();
      relaySupabaseSync({ entity: 'coupon', action: 'upsert', data: INITIAL_COUPONS });
    }

    if (intSnap.empty) {
      const batch = writeBatch(db);
      for (const node of INITIAL_INTEGRATIONS) {
        batch.set(doc(db, 'integrations', node.id), node);
      }
      await batch.commit();
    }

    if (!settingsSnap.exists()) {
      await setDoc(doc(db, 'settings', 'global'), DEFAULT_SETTINGS);
      relaySupabaseSync({ entity: 'settings', action: 'upsert', data: DEFAULT_SETTINGS });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_initial_collections');
  }
}

// --- Real-time Subscriptions ---
export function subscribeMenu(
  onData: (items: MenuItem[]) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    collection(db, 'menu'),
    (snap) => {
      if (snap.empty) {
        onData(INITIAL_MENU_30);
        return;
      }
      const list = snap.docs
        .map((d) => d.data() as MenuItem)
        .sort((a, b) => a.id.localeCompare(b.id));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export function subscribeSettings(
  onData: (settings: AppSettings) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    doc(db, 'settings', 'global'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_SETTINGS);
        return;
      }
      onData(snap.data() as AppSettings);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export function subscribeCoupons(
  user: PublicUser,
  onData: (coupons: Coupon[]) => void,
  onError?: (err: Error) => void
): () => void {
  const isAdmin = user.role === 'admin' && isMasterAdminEmail(user.email);
  const q = isAdmin ? collection(db, 'coupons') : query(collection(db, 'coupons'), where('active', '==', true));

  return onSnapshot(
    q,
    (snap) => {
      const raw = snap.docs.map((d) => d.data() as Coupon);
      const filtered = isAdmin
        ? raw
        : raw.filter((c) => c.active && (!c.vipOnly || user.accountTier === 'vip_coupon'));
      onData(filtered.sort((a, b) => a.code.localeCompare(b.code)));
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export function subscribeOrders(
  user: PublicUser,
  onData: (orders: Order[]) => void,
  onError?: (err: Error) => void
): () => void {
  const isAdmin = user.role === 'admin' && isMasterAdminEmail(user.email);
  const uid = user.uid || auth.currentUser?.uid || '';
  const q = isAdmin ? collection(db, 'orders') : query(collection(db, 'orders'), where('userUid', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Order)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export function subscribeUsersAdmin(
  onData: (users: PublicUser[]) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as PublicUser);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

export function subscribeIntegrationsAdmin(
  onData: (nodes: IntegrationNode[]) => void,
  onError?: (err: Error) => void
): () => void {
  return onSnapshot(
    collection(db, 'integrations'),
    (snap) => {
      if (snap.empty) {
        onData(INITIAL_INTEGRATIONS);
        return;
      }
      const list = snap.docs.map((d) => d.data() as IntegrationNode);
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
    }
  );
}

// --- Analytics & Customer Ledger (Zero Fake Data) ---
export function computeAnalytics(orders: Order[]): AnalyticsSummary {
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

export function buildCustomerLedger(users: PublicUser[], orders: Order[]): CustomerLedgerRow[] {
  return users
    .filter((u) => u.role !== 'admin' && !isMasterAdminEmail(u.email))
    .map((u) => {
      const userOrders = orders
        .filter((o) => o.userUid === u.uid || o.userId === u.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      const valid = userOrders.filter((o) => o.status !== 'rejected' && o.status !== 'cancelled');
      return {
        ...u,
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

// --- Firestore Mutations ---
export async function placeOrderInFirestore(params: {
  user: PublicUser;
  menu: MenuItem[];
  coupons: Coupon[];
  cartItems: Array<{ menuItemId: string; quantity: number }>;
  location: string;
  couponCode: string;
  notes: string;
}): Promise<Order> {
  const { user, menu, coupons, cartItems, location, couponCode, notes } = params;
  const uid = user.uid || auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const orderItems: OrderItem[] = [];
  for (const entry of cartItems) {
    const dish = menu.find((m) => m.id === entry.menuItemId && m.available);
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
  if (orderItems.length === 0) throw new Error('No available menu items selected');

  const subtotal = orderItems.reduce((acc, i) => acc + i.lineTotal, 0);
  const totalQuantity = orderItems.reduce((acc, i) => acc + i.quantity, 0);

  let discountAmount = 0;
  let appliedCouponCode: string | null = null;
  let pricingType: 'coupon' | 'regular' = 'regular';
  let matchedCoupon: Coupon | undefined;

  const cleanCode = couponCode.trim().toUpperCase();
  if (cleanCode) {
    matchedCoupon = coupons.find((c) => c.code.toUpperCase() === cleanCode && c.active);
    if (!matchedCoupon) throw new Error('Coupon code is invalid or inactive');
    if (matchedCoupon.vipOnly && user.accountTier !== 'vip_coupon' && user.role !== 'admin') {
      throw new Error('This coupon is exclusive to VIP Coupon Accounts');
    }
    if (subtotal < matchedCoupon.minSpend) {
      throw new Error(
        `Minimum spend of ${matchedCoupon.minSpend.toLocaleString()} MMK required for ${matchedCoupon.code}`
      );
    }

    discountAmount =
      matchedCoupon.discountType === 'percent'
        ? Math.round((subtotal * matchedCoupon.discountValue) / 100)
        : Math.min(subtotal, matchedCoupon.discountValue);

    appliedCouponCode = matchedCoupon.code;
    pricingType = 'coupon';
  }

  const totalPrice = Math.max(0, subtotal - discountAmount);
  const nowIso = new Date().toISOString();
  const orderId = `ORD-${Date.now().toString(36).toUpperCase()}`;

  const newOrder: Order = {
    id: orderId,
    userId: user.id,
    userUid: uid,
    userEmail: user.email,
    userName: user.name,
    userLocation: location.trim() || user.location,
    userTier: user.accountTier,
    items: orderItems,
    subtotal,
    discountAmount,
    totalPrice,
    totalQuantity,
    pricingType,
    couponCode: appliedCouponCode,
    status: 'pending',
    notes: notes.trim(),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(doc(db, 'orders', orderId), newOrder);
    if (matchedCoupon) {
      await updateDoc(doc(db, 'coupons', matchedCoupon.id), {
        usageCount: increment(1),
      }).catch(() => {
        // Ignore if coupon doc was seeded fallback before admin login
      });
    }
    relaySupabaseSync({ entity: 'order', action: 'upsert', data: newOrder });
    return newOrder;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
  }
}

export async function updateOrderStatusInFirestore(
  orderId: string,
  status: OrderStatus
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfileInFirestore(
  uid: string,
  patch: Partial<Pick<PublicUser, 'name' | 'location' | 'accountTier'>>
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const cleanPatch: Record<string, any> = {};
    if (patch.name !== undefined) cleanPatch.name = patch.name.trim();
    if (patch.location !== undefined) cleanPatch.location = patch.location.trim();
    if (patch.accountTier !== undefined) cleanPatch.accountTier = patch.accountTier;
    const ref = doc(db, 'users', uid);
    await updateDoc(ref, cleanPatch);
    const updatedSnap = await getDoc(ref);
    if (updatedSnap.exists()) {
      relaySupabaseSync({ entity: 'user', action: 'upsert', data: updatedSnap.data() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserInFirestore(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await deleteDoc(doc(db, 'users', uid));
    relaySupabaseSync({ entity: 'user', action: 'delete', id: uid });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveMenuItemInFirestore(item: MenuItem): Promise<void> {
  const path = `menu/${item.id}`;
  try {
    await setDoc(doc(db, 'menu', item.id), item);
    relaySupabaseSync({ entity: 'menu', action: 'upsert', data: item });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteMenuItemInFirestore(id: string): Promise<void> {
  const path = `menu/${id}`;
  try {
    await deleteDoc(doc(db, 'menu', id));
    relaySupabaseSync({ entity: 'menu', action: 'delete', id });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCouponInFirestore(coupon: Coupon): Promise<void> {
  const path = `coupons/${coupon.id}`;
  try {
    await setDoc(doc(db, 'coupons', coupon.id), coupon);
    relaySupabaseSync({ entity: 'coupon', action: 'upsert', data: coupon });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCouponInFirestore(id: string): Promise<void> {
  const path = `coupons/${id}`;
  try {
    await deleteDoc(doc(db, 'coupons', id));
    relaySupabaseSync({ entity: 'coupon', action: 'delete', id });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateSettingsInFirestore(
  current: AppSettings,
  patch: Partial<AppSettings>
): Promise<void> {
  const path = 'settings/global';
  const next: AppSettings = { ...current, ...patch };
  try {
    const ref = doc(db, 'settings', 'global');
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      if (isMasterAdminEmail(auth.currentUser?.email)) {
        await setDoc(ref, next);
        relaySupabaseSync({ entity: 'settings', action: 'upsert', data: next });
      }
      return;
    }
    const cleanPatch: Record<string, any> = {};
    if (patch.theme !== undefined) cleanPatch.theme = patch.theme;
    if (patch.language !== undefined) cleanPatch.language = patch.language;
    if (isMasterAdminEmail(auth.currentUser?.email)) {
      if (patch.backgroundPreset !== undefined) cleanPatch.backgroundPreset = patch.backgroundPreset;
      if (patch.customBackgroundUrl !== undefined)
        cleanPatch.customBackgroundUrl = patch.customBackgroundUrl;
      if (patch.restaurantNameEn !== undefined) cleanPatch.restaurantNameEn = patch.restaurantNameEn;
      if (patch.restaurantNameMy !== undefined) cleanPatch.restaurantNameMy = patch.restaurantNameMy;
    }
    await updateDoc(ref, cleanPatch);
    if (isMasterAdminEmail(auth.currentUser?.email)) {
      relaySupabaseSync({ entity: 'settings', action: 'upsert', data: next });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveIntegrationInFirestore(node: IntegrationNode): Promise<void> {
  const path = `integrations/${node.id}`;
  try {
    await setDoc(doc(db, 'integrations', node.id), node);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteIntegrationInFirestore(id: string): Promise<void> {
  const path = `integrations/${id}`;
  try {
    await deleteDoc(doc(db, 'integrations', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
