import type { AppSettings, Coupon, MenuItem, Order, PublicUser } from '../src/types.ts';

function getSupabaseConfig(): { baseUrl: string; secretKey: string } | null {
  const rawUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const secretKey = (process.env.SUPABASE_SECRET_KEY || '').trim();
  if (!rawUrl || !secretKey) return null;
  const baseUrl = rawUrl.endsWith('/rest/v1') ? rawUrl : `${rawUrl}/rest/v1`;
  return { baseUrl, secretKey };
}

async function supabaseRestRequest(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body?: unknown,
  extraHeaders: Record<string, string> = {}
): Promise<{ ok: boolean; status: number; text: string }> {
  const cfg = getSupabaseConfig();
  if (!cfg) return { ok: false, status: 0, text: 'Supabase not configured' };

  try {
    const resp = await fetch(`${cfg.baseUrl}/${path}`, {
      method,
      headers: {
        apikey: cfg.secretKey,
        Authorization: `Bearer ${cfg.secretKey}`,
        'Content-Type': 'application/json',
        ...extraHeaders,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await resp.text();
    return { ok: resp.ok, status: resp.status, text };
  } catch (err: any) {
    return { ok: false, status: 500, text: err?.message || 'Network error' };
  }
}

async function upsertRow(table: string, row: Record<string, unknown> | Array<Record<string, unknown>>) {
  const res = await supabaseRestRequest(`${table}?on_conflict=id`, 'POST', row, {
    Prefer: 'resolution=merge-duplicates,return=minimal',
  });
  if (!res.ok && res.status !== 404) {
    console.warn(`Supabase upsert warning (${table}): ${res.status} ${res.text}`);
  }
  return res;
}

async function deleteRow(table: string, id: string) {
  const res = await supabaseRestRequest(
    `${table}?id=eq.${encodeURIComponent(id)}`,
    'DELETE',
    undefined,
    { Prefer: 'return=minimal' }
  );
  if (!res.ok && res.status !== 404) {
    console.warn(`Supabase delete warning (${table}): ${res.status} ${res.text}`);
  }
  return res;
}

export function mapUserToSupabase(u: PublicUser) {
  return {
    id: u.uid || u.id,
    uid: u.uid || u.id,
    email: u.email.toLowerCase(),
    name: u.name,
    location: u.location,
    role: u.email.toLowerCase() === 'aungthethtay3sandar@gmail.com' ? 'admin' : 'customer',
    account_tier: u.accountTier,
    verified: u.verified,
    created_at: u.createdAt,
  };
}

export function mapMenuToSupabase(m: MenuItem) {
  return {
    id: m.id,
    name_en: m.nameEn,
    name_my: m.nameMy,
    description_en: m.descriptionEn || '',
    description_my: m.descriptionMy || '',
    category: m.category,
    price_mmk: m.priceMmk,
    image_url: m.imageUrl,
    spice_level: m.spiceLevel,
    is_signature: m.isSignature,
    available: m.available,
  };
}

export function mapCouponToSupabase(c: Coupon) {
  return {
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
  };
}

export function mapOrderToSupabase(o: Order) {
  return {
    id: o.id,
    user_id: o.userId,
    user_uid: o.userUid || null,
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
    notes: o.notes || '',
    created_at: o.createdAt,
    updated_at: o.updatedAt,
  };
}

export function mapSettingsToSupabase(s: AppSettings) {
  return {
    id: 'global',
    restaurant_name_en: s.restaurantNameEn,
    restaurant_name_my: s.restaurantNameMy,
    theme: s.theme,
    background_preset: s.backgroundPreset,
    custom_background_url: s.customBackgroundUrl || '',
    language: s.language,
  };
}

export async function syncEntityToSupabase(payload: {
  entity: 'user' | 'menu' | 'coupon' | 'order' | 'settings';
  action: 'upsert' | 'delete';
  data?: any;
  id?: string;
}) {
  if (!getSupabaseConfig()) return { skipped: true };

  if (payload.action === 'delete' && payload.id) {
    const tableMap: Record<string, string> = {
      user: 'app_users',
      menu: 'menu_items',
      coupon: 'coupons',
      order: 'orders',
      settings: 'app_settings',
    };
    return deleteRow(tableMap[payload.entity], payload.id);
  }

  if (!payload.data) return { skipped: true };
  switch (payload.entity) {
    case 'user':
      return upsertRow('app_users', mapUserToSupabase(payload.data as PublicUser));
    case 'menu':
      return upsertRow(
        'menu_items',
        Array.isArray(payload.data)
          ? (payload.data as MenuItem[]).map(mapMenuToSupabase)
          : mapMenuToSupabase(payload.data as MenuItem)
      );
    case 'coupon':
      return upsertRow(
        'coupons',
        Array.isArray(payload.data)
          ? (payload.data as Coupon[]).map(mapCouponToSupabase)
          : mapCouponToSupabase(payload.data as Coupon)
      );
    case 'order':
      return upsertRow('orders', mapOrderToSupabase(payload.data as Order));
    case 'settings':
      return upsertRow('app_settings', mapSettingsToSupabase(payload.data as AppSettings));
  }
}
