import React, { useMemo, useState } from 'react';
import {
  Banknote,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  CreditCard,
  Crown,
  Flame,
  HelpCircle,
  History,
  ImagePlus,
  LogIn,
  MapPin,
  Menu as MenuIcon,
  Minus,
  Moon,
  Plus,
  QrCode,
  Receipt,
  RotateCcw,
  Search,
  ShoppingBag,
  Sparkles,
  Sun,
  Tag,
  TrendingUp,
  Truck,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { t } from '../i18n/translations';
import type {
  AppSettings,
  BackgroundPresetId,
  Coupon,
  Language,
  MenuCategory,
  MenuItem,
  MenuOrderHighlight,
  Order,
  PaymentConfig,
  PublicUser,
  UserGuideConfig,
} from '../types';
import { apiFetch } from '../utils/api';
import { compressImageToJpegDataUrl } from '../utils/imageCompress';
import { CustomerTab } from './Sidebar';
import { RippleButton } from './RippleButton';
import { UserGuideChat } from './UserGuideChat';

export interface CartEntry {
  item: MenuItem;
  quantity: number;
}

interface CustomerStorefrontProps {
  activeTab: CustomerTab;
  user: PublicUser | null;
  language: Language;
  settings: AppSettings;
  paymentConfig: PaymentConfig;
  userGuide: UserGuideConfig;
  menu: MenuItem[];
  menuHighlights?: MenuOrderHighlight[];
  orders: Order[];
  coupons: Coupon[];
  cart: CartEntry[];
  onUpdateCart: (next: CartEntry[]) => void;
  onRefresh: () => Promise<void>;
  onSelectTab: (tab: CustomerTab) => void;
  onOpenMobileNav: () => void;
  onOpenLogin: () => void;
  onGuestSettingsChange?: (patch: Partial<AppSettings>) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

function formatRelativeOrderTime(iso: string, language: Language): string {
  const diffMs = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return language === 'my' ? 'ယခုလေးတင်' : 'Just now';
  if (mins < 60) return language === 'my' ? `${mins} မိနစ်အကြာ` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return language === 'my' ? `${hrs} နာရီအကြာ` : `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return language === 'my' ? `${days} ရက်အကြာ` : `${days}d ago`;
}

export const CustomerStorefront: React.FC<CustomerStorefrontProps> = ({
  activeTab,
  user,
  language,
  settings,
  paymentConfig,
  userGuide,
  menu,
  menuHighlights = [],
  orders,
  coupons,
  cart,
  onUpdateCart,
  onRefresh,
  onSelectTab,
  onOpenMobileNav,
  onOpenLogin,
  onGuestSettingsChange,
  onNotify,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<'all' | MenuCategory>('all');
  const [search, setSearch] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [orderSubTab, setOrderSubTab] = useState<'all' | 'active' | 'history'>('all');
  const [historyModalFilter, setHistoryModalFilter] = useState<'all' | 'active' | 'history'>('all');
  const [deliveryLocation, setDeliveryLocation] = useState(user?.location || 'Yangon, Myanmar');
  const [couponCode, setCouponCode] = useState('');
  const [notes, setNotes] = useState('');
  const [placingOrder, setPlacingOrder] = useState(false);

  const [selectedMethodByOrder, setSelectedMethodByOrder] = useState<Record<string, string>>({});
  const [paymentRefByOrder, setPaymentRefByOrder] = useState<Record<string, string>>({});
  const [paymentProofByOrder, setPaymentProofByOrder] = useState<Record<string, string>>({});
  const [submittingPaymentId, setSubmittingPaymentId] = useState<string | null>(null);
  const [qrPreviewModal, setQrPreviewModal] = useState<{
    title: string;
    subtitle?: string;
    url: string;
  } | null>(null);
  const [cancelTargetOrder, setCancelTargetOrder] = useState<Order | null>(null);
  const [cancelReasonInput, setCancelReasonInput] = useState('');
  const [cancellingOrder, setCancellingOrder] = useState(false);

  const storageKey = `smg_claimed_coupons_${user?.id || 'guest'}`;
  const [claimedCodes, setClaimedCodes] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(`smg_claimed_coupons_${user?.id || 'guest'}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.map((c) => String(c).toUpperCase()) : [];
    } catch {
      return [];
    }
  });
  const [addCouponOpen, setAddCouponOpen] = useState(false);
  const [newCouponInput, setNewCouponInput] = useState('');
  const [verifyingCoupon, setVerifyingCoupon] = useState(false);
  const [couponModalError, setCouponModalError] = useState<string | null>(null);

  const claimedCoupons = useMemo(
    () => coupons.filter((c) => c.active && claimedCodes.includes(c.code.toUpperCase())),
    [coupons, claimedCodes]
  );

  const persistClaimedCodes = (next: string[]) => {
    setClaimedCodes(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleAddCouponSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = newCouponInput.trim().toUpperCase();
    if (!code) return;
    setCouponModalError(null);
    setVerifyingCoupon(true);
    try {
      const res = await apiFetch<{ coupon: Coupon }>('/api/coupons/verify', {
        method: 'POST',
        body: JSON.stringify({ code }),
      });
      const verifiedCode = res.coupon.code.toUpperCase();
      if (!claimedCodes.includes(verifiedCode)) {
        persistClaimedCodes([...claimedCodes, verifiedCode]);
      }
      setNewCouponInput('');
      setAddCouponOpen(false);
      onNotify(
        language === 'my'
          ? `ကူပွန်ကုဒ် ${verifiedCode} ထည့်သွင်းပြီးပါပြီ`
          : `Coupon ${verifiedCode} added to your account`,
        'success'
      );
    } catch (err: any) {
      setCouponModalError(
        err?.message ||
          (language === 'my' ? 'ကူပွန်ကုဒ် မမှန်ကန်ပါ' : 'Invalid or unavailable coupon code')
      );
    } finally {
      setVerifyingCoupon(false);
    }
  };

  const handleRemoveClaimedCoupon = (code: string) => {
    const upper = code.toUpperCase();
    persistClaimedCodes(claimedCodes.filter((c) => c !== upper));
    if (couponCode.trim().toUpperCase() === upper) {
      setCouponCode('');
    }
  };

  const isVip = user?.accountTier === 'vip_coupon';

  const highlightMap = useMemo(() => {
    const map = new Map<string, MenuOrderHighlight>();
    for (const h of menuHighlights) {
      map.set(h.menuItemId, h);
    }
    return map;
  }, [menuHighlights]);

  const justOrderedIds = useMemo(() => {
    return [...menuHighlights]
      .sort((a, b) => new Date(b.lastOrderedAt).getTime() - new Date(a.lastOrderedAt).getTime())
      .slice(0, 2)
      .map((h) => h.menuItemId);
  }, [menuHighlights]);

  const spotlightDishes = useMemo(() => {
    if (menuHighlights.length === 0) return [];
    const availableMap = new Map(menu.filter((m) => m.available).map((m) => [m.id, m]));
    const pickedIds: string[] = [];
    // 1. Most recently ordered item(s) first
    for (const id of justOrderedIds) {
      if (availableMap.has(id) && !pickedIds.includes(id)) {
        pickedIds.push(id);
      }
    }
    // 2. Highest total ordered quantity items
    const byQty = [...menuHighlights].sort(
      (a, b) =>
        b.totalOrderedQty - a.totalOrderedQty ||
        new Date(b.lastOrderedAt).getTime() - new Date(a.lastOrderedAt).getTime()
    );
    for (const h of byQty) {
      if (pickedIds.length >= 4) break;
      if (availableMap.has(h.menuItemId) && !pickedIds.includes(h.menuItemId)) {
        pickedIds.push(h.menuItemId);
      }
    }
    return pickedIds.map((id) => availableMap.get(id)!).filter(Boolean);
  }, [menu, menuHighlights, justOrderedIds]);

  const filteredMenu = useMemo(() => {
    const matching = menu.filter((m) => {
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          m.nameEn.toLowerCase().includes(q) ||
          m.nameMy.toLowerCase().includes(q) ||
          m.descriptionEn.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...matching].sort((a, b) => {
      if (a.available !== b.available) return a.available ? -1 : 1;
      const ha = highlightMap.get(a.id);
      const hb = highlightMap.get(b.id);
      if (Boolean(ha) !== Boolean(hb)) return ha ? -1 : 1;
      if (ha && hb) {
        const aIsNewest = justOrderedIds[0] === a.id;
        const bIsNewest = justOrderedIds[0] === b.id;
        if (aIsNewest !== bIsNewest) return aIsNewest ? -1 : 1;
        if (hb.totalOrderedQty !== ha.totalOrderedQty) {
          return hb.totalOrderedQty - ha.totalOrderedQty;
        }
        return new Date(hb.lastOrderedAt).getTime() - new Date(ha.lastOrderedAt).getTime();
      }
      if (a.isSignature !== b.isSignature) return a.isSignature ? -1 : 1;
      return 0;
    });
  }, [menu, categoryFilter, search, highlightMap, justOrderedIds]);

  const cartQtyMap = useMemo(() => {
    const map = new Map<string, number>();
    cart.forEach((c) => map.set(c.item.id, c.quantity));
    return map;
  }, [cart]);

  const subtotal = useMemo(
    () => cart.reduce((acc, c) => acc + c.item.priceMmk * c.quantity, 0),
    [cart]
  );

  const totalItemsInCart = useMemo(
    () => cart.reduce((acc, c) => acc + c.quantity, 0),
    [cart]
  );

  const matchedCoupon = useMemo(() => {
    const code = couponCode.trim().toUpperCase();
    if (!code) return null;
    return coupons.find((c) => c.code.toUpperCase() === code && c.active) || null;
  }, [couponCode, coupons]);

  const couponValidation = useMemo(() => {
    if (!couponCode.trim()) return { valid: false, discount: 0, message: '' };
    if (!matchedCoupon) {
      return {
        valid: false,
        discount: 0,
        message: language === 'my' ? 'ကူပွန်ကုဒ် မမှန်ကန်ပါ' : 'Invalid or inactive coupon code',
      };
    }
    if (matchedCoupon.vipOnly && !isVip) {
      return {
        valid: false,
        discount: 0,
        message:
          language === 'my'
            ? 'ဤကူပွန်သည် VIP အကောင့်များအတွက်သာ ဖြစ်ပါသည်'
            : 'Exclusive to VIP Coupon accounts',
      };
    }
    if (subtotal < matchedCoupon.minSpend) {
      return {
        valid: false,
        discount: 0,
        message: `Min spend ${matchedCoupon.minSpend.toLocaleString()} MMK required`,
      };
    }
    const discount =
      matchedCoupon.discountType === 'percent'
        ? Math.round((subtotal * matchedCoupon.discountValue) / 100)
        : Math.min(subtotal, matchedCoupon.discountValue);
    return {
      valid: true,
      discount,
      message: `${matchedCoupon.code} applied (-${discount.toLocaleString()} MMK)`,
    };
  }, [couponCode, matchedCoupon, isVip, subtotal, language]);

  const finalTotal = Math.max(0, subtotal - (couponValidation.valid ? couponValidation.discount : 0));

  const addItem = (item: MenuItem) => {
    if (!item.available) return;
    const existing = cart.find((c) => c.item.id === item.id);
    if (existing) {
      onUpdateCart(
        cart.map((c) => (c.item.id === item.id ? { ...c, quantity: c.quantity + 1 } : c))
      );
    } else {
      onUpdateCart([...cart, { item, quantity: 1 }]);
    }
  };

  const setItemQty = (itemId: string, qty: number) => {
    if (qty <= 0) {
      onUpdateCart(cart.filter((c) => c.item.id !== itemId));
    } else {
      onUpdateCart(cart.map((c) => (c.item.id === itemId ? { ...c, quantity: qty } : c)));
    }
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (!user) {
      setCartOpen(false);
      onOpenLogin();
      onNotify(
        language === 'my'
          ? 'အော်ဒါအတည်ပြုရန် အကောင့်ဝင်ပါ သို့မဟုတ် အကောင့်အသစ်ဖွင့်ပါ'
          : 'Please sign in or create an account to complete your order.',
        'success'
      );
      return;
    }
    setPlacingOrder(true);
    try {
      await apiFetch<Order>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          items: cart.map((c) => ({ menuItemId: c.item.id, quantity: c.quantity })),
          location: deliveryLocation,
          couponCode: couponValidation.valid ? couponCode.trim().toUpperCase() : '',
          notes,
        }),
      });

      onUpdateCart([]);
      setCouponCode('');
      setNotes('');
      setCartOpen(false);
      await onRefresh();
      onSelectTab('orders');
      onNotify(
        language === 'my'
          ? 'အော်ဒါတင်ပြီးပါပြီ — ဆိုင်ရှင်အတည်ပြုမှု စောင့်ဆိုင်းနေပါသည်'
          : 'Order placed! Waiting for restaurant approval.',
        'success'
      );
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const normalizedPatch: Partial<AppSettings> = { ...patch };
    if (patch.backgroundPreset && !patch.theme) {
      normalizedPatch.theme = patch.backgroundPreset === 'alabaster_day' ? 'light' : 'dark';
    } else if (patch.theme && !patch.backgroundPreset) {
      if (patch.theme === 'light') {
        normalizedPatch.backgroundPreset = 'alabaster_day';
      } else if (settings.backgroundPreset === 'alabaster_day') {
        normalizedPatch.backgroundPreset = 'midnight_neon';
      }
    }
    if (!user) {
      onGuestSettingsChange?.(normalizedPatch);
      return;
    }
    try {
      await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(normalizedPatch),
      });
      await onRefresh();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status === 'pending' || o.status === 'approved' || o.status === 'preparing'),
    [orders]
  );

  const pastOrders = useMemo(
    () =>
      orders.filter(
        (o) => o.status === 'delivered' || o.status === 'rejected' || o.status === 'cancelled'
      ),
    [orders]
  );

  const totalSpentAllTime = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'rejected' && o.status !== 'cancelled')
        .reduce((acc, o) => acc + o.totalPrice, 0),
    [orders]
  );

  const filterOrdersList = (tab: 'all' | 'active' | 'history') => {
    if (tab === 'active') return activeOrders;
    if (tab === 'history') return pastOrders;
    return orders;
  };

  const handleReorder = (order: Order) => {
    const nextCart: CartEntry[] = [...cart];
    let addedCount = 0;
    for (const item of order.items) {
      const menuDish = menu.find((m) => m.id === item.menuItemId && m.available);
      if (!menuDish) continue;
      addedCount += item.quantity;
      const existing = nextCart.find((c) => c.item.id === menuDish.id);
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        nextCart.push({ item: menuDish, quantity: item.quantity });
      }
    }
    if (addedCount === 0) {
      onNotify(
        language === 'my'
          ? 'ဤအော်ဒါမှ ဟင်းပွဲများ လက်ရှိ မရရှိနိုင်တော့ပါ'
          : 'Dishes from this order are currently unavailable',
        'error'
      );
      return;
    }
    onUpdateCart(nextCart);
    setHistoryModalOpen(false);
    setCartOpen(true);
    onNotify(
      language === 'my'
        ? 'အော်ဒါဟောင်းမှ ဟင်းပွဲများကို ခြင်းထဲသို့ ထည့်ပြီးပါပြီ'
        : 'Added previous order items to your cart',
      'success'
    );
  };

  const activePaymentMethods = useMemo(
    () => (paymentConfig?.methods || []).filter((m) => m.active),
    [paymentConfig]
  );

  const getDefaultPaymentSelection = (orderId: string): string => {
    const existing = selectedMethodByOrder[orderId];
    if (existing) {
      if (existing === 'COD' && paymentConfig?.cashOnDelivery) return 'COD';
      if (activePaymentMethods.some((m) => m.id === existing)) return existing;
    }
    if (activePaymentMethods.length > 0) return activePaymentMethods[0].id;
    if (paymentConfig?.cashOnDelivery) return 'COD';
    return 'MANUAL';
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard?.writeText(text);
      onNotify(
        language === 'my' ? `${label} ကို Copy ကူးပြီးပါပြီ` : `Copied ${label}: ${text}`,
        'success'
      );
    } catch {
      onNotify(`${label}: ${text}`, 'success');
    }
  };

  const handleUploadPaymentProof = async (orderId: string, file: File) => {
    try {
      const dataUrl = await compressImageToJpegDataUrl(file, 720, 0.82);
      setPaymentProofByOrder((prev) => ({ ...prev, [orderId]: dataUrl }));
      onNotify(
        language === 'my' ? 'ငွေလွှဲပြေစာ ပုံတင်ပြီးပါပြီ' : 'Payment receipt attached',
        'success'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Could not process image', 'error');
    }
  };

  const handleConfirmOrderPayment = async (order: Order) => {
    const selectionId = getDefaultPaymentSelection(order.id);
    const matchedMethod = activePaymentMethods.find((m) => m.id === selectionId);
    const isCod = selectionId === 'COD';
    const paymentMethodName = isCod
      ? 'Cash on Delivery'
      : matchedMethod?.bankName || 'Manual Transfer';
    const paymentReference = (paymentRefByOrder[order.id] || '').trim();
    const paymentProofUrl = paymentProofByOrder[order.id] || '';

    if (
      paymentConfig?.requireDeposit &&
      !isCod &&
      activePaymentMethods.length > 0 &&
      !paymentProofUrl &&
      !paymentReference
    ) {
      onNotify(
        language === 'my'
          ? 'စရံငွေလွှဲပြေစာ Screenshot သို့မဟုတ် Transaction No. ထည့်သွင်းပေးပါ'
          : 'Please attach a deposit receipt screenshot or transaction reference number.',
        'error'
      );
      return;
    }

    setSubmittingPaymentId(order.id);
    try {
      await apiFetch<Order>(`/api/orders/${order.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          paymentMethodId: matchedMethod ? matchedMethod.id : selectionId,
          paymentMethodName,
          paymentReference: paymentReference || undefined,
          paymentProofUrl: paymentProofUrl || undefined,
        }),
      });
      setPaymentRefByOrder((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      setPaymentProofByOrder((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      await onRefresh();
      onNotify(
        language === 'my'
          ? 'ငွေပေးချေမှု အတည်ပြုပြီးပါပြီ — (15 မိနစ်မှ - မိနစ်30) အတွင်း ပို့ဆောင်ပေးပါမည်'
          : 'Payment confirmed! Delivery will arrive in 15–30 minutes.',
        'success'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Failed to confirm payment', 'error');
    } finally {
      setSubmittingPaymentId(null);
    }
  };

  const handleOpenCancelModal = (order: Order) => {
    setCancelTargetOrder(order);
    setCancelReasonInput('');
  };

  const handleConfirmCancelOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetOrder) return;
    const reason = cancelReasonInput.trim();
    if (!reason) {
      onNotify(
        language === 'my'
          ? 'ဘာများအဆင်မပြေလို့ Cancel လုပ်ရသလဲဆိုတဲ့ အကြောင်းပြချက်ကို ရေးသားပေးပါ။'
          : 'Please tell us what went wrong or why you are cancelling this order.',
        'error'
      );
      return;
    }

    setCancellingOrder(true);
    try {
      await apiFetch<Order>(`/api/orders/${cancelTargetOrder.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      const cancelledId = cancelTargetOrder.id;
      setCancelTargetOrder(null);
      setCancelReasonInput('');
      await onRefresh();
      onNotify(
        language === 'my'
          ? `အော်ဒါ ${cancelledId} ကို ပယ်ဖျက်ပြီး Admin Telegram သို့ အကြောင်းပြချက် ပေးပို့လိုက်ပါပြီ။`
          : `Order ${cancelledId} cancelled. Your reason was sent to the Admin on Telegram.`,
        'success'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Failed to cancel order', 'error');
    } finally {
      setCancellingOrder(false);
    }
  };

  const getStatusMeta = (status: Order['status']) => {
    switch (status) {
      case 'pending':
        return {
          labelEn: 'Pending Approval',
          labelMy: 'ဆိုင်ရှင်အတည်ပြုမှု စောင့်နေ',
          stepIndex: 0,
          badgeClass:
            'bg-[var(--app-magenta-soft)] text-[var(--app-magenta-text)] border-[var(--app-magenta-border)]',
          icon: <Clock className="w-3.5 h-3.5" />,
        };
      case 'approved':
        return {
          labelEn: 'Approved',
          labelMy: 'အတည်ပြုပြီး',
          stepIndex: 1,
          badgeClass:
            'bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] border-[var(--app-accent-border)]',
          icon: <CheckCircle2 className="w-3.5 h-3.5" />,
        };
      case 'preparing':
        return {
          labelEn: 'Preparing in Kitchen',
          labelMy: 'မီးဖိုချောင်တွင် ချက်ပြုတ်နေ',
          stepIndex: 2,
          badgeClass:
            'bg-[var(--app-magenta-soft)] text-[var(--app-magenta-text)] border-[var(--app-magenta-border)]',
          icon: <ChefHat className="w-3.5 h-3.5" />,
        };
      case 'delivered':
        return {
          labelEn: 'Delivered',
          labelMy: 'ပို့ဆောင်ပြီးစီး',
          stepIndex: 3,
          badgeClass: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30',
          icon: <Truck className="w-3.5 h-3.5" />,
        };
      case 'cancelled':
        return {
          labelEn: 'Cancelled',
          labelMy: 'Customer ပယ်ဖျက်ထား',
          stepIndex: -1,
          badgeClass: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
          icon: <XCircle className="w-3.5 h-3.5" />,
        };
      case 'rejected':
      default:
        return {
          labelEn: 'Rejected',
          labelMy: 'ဆိုင်မှပယ်ဖျက်ခံရ',
          stepIndex: -1,
          badgeClass: 'bg-rose-500/15 text-rose-500 border-rose-500/30',
          icon: <XCircle className="w-3.5 h-3.5" />,
        };
    }
  };

  const ORDER_STEPS = [
    { key: 'pending', labelEn: 'Pending', labelMy: 'စောင့်ဆိုင်း' },
    { key: 'approved', labelEn: 'Approved', labelMy: 'အတည်ပြု' },
    { key: 'preparing', labelEn: 'Preparing', labelMy: 'ချက်ပြုတ်' },
    { key: 'delivered', labelEn: 'Delivered', labelMy: 'ပို့ပြီး' },
  ] as const;

  const renderOrderCard = (order: Order) => {
    const statusMeta = getStatusMeta(order.status);
    const isPaid = order.paymentStatus === 'paid';
    const isApprovedOrActive =
      order.status === 'approved' || order.status === 'preparing' || order.status === 'delivered';
    const selectedMethodId = getDefaultPaymentSelection(order.id);
    const refValue = paymentRefByOrder[order.id] || '';
    const proofValue = paymentProofByOrder[order.id] || '';

    return (
      <div
        key={order.id}
        className="p-5 rounded-xl glass-panel space-y-4"
      >
        {/* Top Row: ID, Timestamps, Status Badge */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono-tabular font-bold text-sm text-[var(--app-magenta-text)]">
                {order.id}
              </span>
              <span className="text-[var(--app-text-muted)]">·</span>
              <span className="font-mono-tabular text-[var(--app-text-muted)]">
                {new Date(order.createdAt).toLocaleString()}
              </span>
              {order.pricingType === 'coupon' ? (
                <>
                  <span className="text-[var(--app-text-muted)]">·</span>
                  <span className="text-[var(--app-magenta-text)] font-semibold">
                    Coupon: {order.couponCode} (-{order.discountAmount.toLocaleString()} MMK)
                  </span>
                </>
              ) : (
                <>
                  <span className="text-[var(--app-text-muted)]">·</span>
                  <span className="text-[var(--app-text-muted)]">
                    {language === 'my' ? 'ပုံမှန်ဈေး' : 'Regular Price'}
                  </span>
                </>
              )}
            </div>
            <div className="text-[11px] text-[var(--app-text-muted)] font-mono-tabular">
              {language === 'my' ? 'နောက်ဆုံးအခြေအနေပြောင်းချိန် - ' : 'Last status update: '}
              {new Date(order.updatedAt || order.createdAt).toLocaleString()}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {order.status !== 'rejected' && order.status !== 'cancelled' && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-bold ${
                  isPaid
                    ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                    : 'glass-surface-sub text-[var(--app-text-muted)] border-[var(--app-glass-border)]'
                }`}
              >
                <CreditCard className="w-3 h-3" />
                <span>
                  {isPaid
                    ? language === 'my'
                      ? 'ငွေရှင်းပြီး'
                      : 'PAID'
                    : language === 'my'
                      ? 'ငွေမရှင်းရသေး'
                      : 'UNPAID'}
                </span>
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-bold ${statusMeta.badgeClass}`}
            >
              {statusMeta.icon}
              <span>{language === 'my' ? statusMeta.labelMy : statusMeta.labelEn}</span>
            </span>
          </div>
        </div>

        {/* Status Progression Bar */}
        {order.status !== 'rejected' && order.status !== 'cancelled' ? (
          <div className="grid grid-cols-4 gap-2 pt-1">
            {ORDER_STEPS.map((step, idx) => {
              const reached = statusMeta.stepIndex >= idx;
              const isCurrent = statusMeta.stepIndex === idx;
              return (
                <div key={step.key} className="space-y-1.5">
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      reached
                        ? order.status === 'delivered'
                          ? 'bg-emerald-500'
                          : 'bg-[var(--app-magenta)]'
                        : 'bg-[var(--app-glass-border)]'
                    }`}
                  />
                  <div
                    className={`text-[11px] font-medium truncate ${
                      isCurrent
                        ? 'text-[var(--app-magenta-text)] font-semibold'
                        : reached
                          ? 'text-[var(--app-text)]'
                          : 'text-[var(--app-text-muted)]'
                    }`}
                  >
                    {language === 'my' ? step.labelMy : step.labelEn}
                  </div>
                </div>
              );
            })}
          </div>
        ) : order.status === 'cancelled' ? (
          <div className="px-3.5 py-2.5 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-500 space-y-1">
            <div className="font-semibold">
              {language === 'my'
                ? 'ဤအော်ဒါကို သင်ကိုယ်တိုင် ပယ်ဖျက်ထားပါသည်။ (Admin ထံသို့ အကြောင်းကြားပြီးပါပြီ)'
                : 'You cancelled this order. Your reason has been sent to the Admin.'}
            </div>
            {order.cancelReason && (
              <div className="text-[11px] text-rose-400">
                {language === 'my' ? 'အကြောင်းပြချက်: ' : 'Reason: '}
                {order.cancelReason}
              </div>
            )}
          </div>
        ) : (
          <div className="px-3 py-2 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-500 font-medium">
            {language === 'my'
              ? 'ဤအော်ဒါကို ဆိုင်မှ ပယ်ဖျက်ထားပါသည်။'
              : 'This order was declined by the restaurant.'}
          </div>
        )}

        {/* Itemized Dishes */}
        <div className="text-xs text-[var(--app-text)] space-y-1.5 glass-surface-sub p-3 rounded-lg">
          {order.items.map((i, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2">
              <span>
                {language === 'my' ? i.nameMy : i.nameEn} × {i.quantity}
              </span>
              <span className="font-mono-tabular shrink-0">
                {i.lineTotal.toLocaleString()} MMK
              </span>
            </div>
          ))}
          {order.notes && (
            <div className="pt-1.5 mt-1.5 border-t border-[var(--app-glass-border)] text-[11px] text-[var(--app-text-muted)]">
              {language === 'my' ? 'မှတ်ချက်: ' : 'Notes: '}
              {order.notes}
            </div>
          )}
        </div>

        {/* Approval Notification & Customer Payment Section */}
        {isApprovedOrActive && !isPaid && (
          <div className="p-4 rounded-xl bg-[var(--app-accent-soft)] border border-[var(--app-accent-border)] space-y-3.5">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-[var(--app-accent-text)] shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs leading-relaxed">
                <p className="font-bold text-[var(--app-accent-text)]">
                  လူကြီးမင်းမှာယူသော product အားဆိုင်ရှင်မှ ရရှိနိုင်ကြောင်းအကြောင်းပြန်ထားပါသည်
                </p>
                <p className="text-[var(--app-text)] font-medium">
                  အောက်ပါနည်းလမ်းများမှငွေရှင်း (15 မိနစ်မှ - မိနစ်30) အတွင်း ပို့ဆောင်ပေးပါမည်
                </p>
                {paymentConfig?.requireDeposit && (
                  <p className="text-[11px] font-semibold text-[var(--app-magenta-text)] pt-0.5">
                    စရံငွေ {paymentConfig.depositAmount.toLocaleString()} MMK ကြိုတင်လွှဲပြီး
                    ငွေလွှဲပြေစာ Screenshot ပူးတွဲပေးပို့ပါ
                  </p>
                )}
              </div>
            </div>

            {/* Available Payment Methods */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activePaymentMethods.map((method) => {
                const isSelected = selectedMethodId === method.id;
                return (
                  <div
                    key={method.id}
                    onClick={() =>
                      setSelectedMethodByOrder((prev) => ({ ...prev, [order.id]: method.id }))
                    }
                    className={`p-3 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                      isSelected
                        ? 'bg-[var(--app-magenta-soft)] border-[var(--app-magenta-border)] shadow-xs'
                        : 'glass-surface-sub hover:border-[var(--app-accent-border)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-border)]'
                              : 'bg-[var(--app-accent-soft)] text-[var(--app-accent-text)]'
                          }`}
                        >
                          <Wallet className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold truncate">{method.bankName}</div>
                          <div className="text-[11px] text-[var(--app-text-muted)] truncate">
                            {method.accountName}
                          </div>
                        </div>
                      </div>
                      {method.qrCodeUrl && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setQrPreviewModal({
                              title: `${method.bankName} QR Code`,
                              subtitle: `${method.accountName} · ${method.phoneNumber}`,
                              url: method.qrCodeUrl!,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md glass-surface-sub text-[10px] font-semibold hover:border-[var(--app-accent-border)] cursor-pointer shrink-0"
                        >
                          <QrCode className="w-3 h-3 text-[var(--app-accent-text)]" />
                          <span>QR</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg glass-input">
                      <span className="font-mono-tabular text-xs font-bold text-[var(--app-text)]">
                        {method.phoneNumber}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleCopyText(method.phoneNumber, method.bankName);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-[var(--app-magenta-text)] hover:opacity-80 font-semibold cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </button>
                    </div>

                    {method.notes && (
                      <div className="text-[11px] text-[var(--app-text-muted)]">
                        {method.notes}
                      </div>
                    )}
                  </div>
                );
              })}

              {paymentConfig?.cashOnDelivery && (
                <div
                  onClick={() =>
                    setSelectedMethodByOrder((prev) => ({ ...prev, [order.id]: 'COD' }))
                  }
                  className={`p-3 rounded-xl border transition-colors cursor-pointer flex items-center gap-2.5 ${
                    selectedMethodId === 'COD'
                      ? 'bg-emerald-500/12 border-emerald-500 shadow-xs'
                      : 'glass-surface-sub hover:border-emerald-500/50'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      selectedMethodId === 'COD'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-emerald-500/10 text-emerald-500'
                    }`}
                  >
                    <Banknote className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold">Cash on Delivery</div>
                    <div className="text-[11px] text-[var(--app-text-muted)]">
                      {language === 'my'
                        ? 'ပစ္စည်းလက်ခံရရှိမှ ငွေရှင်းမည်'
                        : 'Pay cash when order arrives'}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Transaction Ref + Receipt Screenshot Upload */}
            {selectedMethodId !== 'COD' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--app-text)] mb-1">
                    {language === 'my'
                      ? 'ငွေလွှဲ Transaction No. / မှတ်ချက်'
                      : 'Transaction Ref / Note'}
                  </label>
                  <input
                    type="text"
                    value={refValue}
                    onChange={(e) =>
                      setPaymentRefByOrder((prev) => ({ ...prev, [order.id]: e.target.value }))
                    }
                    placeholder={
                      language === 'my' ? 'ဥပမာ - KPay Last 4 digits' : 'e.g. Last 4 digits or ref'
                    }
                    className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--app-text)] mb-1">
                    {language === 'my' ? 'ငွေလွှဲပြေစာ Screenshot' : 'Payment Receipt Screenshot'}
                  </label>
                  {proofValue ? (
                    <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg glass-input border-emerald-500/40">
                      <button
                        type="button"
                        onClick={() =>
                          setQrPreviewModal({
                            title: `${order.id} Receipt`,
                            url: proofValue,
                          })
                        }
                        className="flex items-center gap-2 text-xs text-emerald-500 font-semibold cursor-pointer truncate"
                      >
                        <img
                          src={proofValue}
                          alt="Receipt preview"
                          className="w-6 h-6 rounded object-cover border border-[var(--app-glass-border)]"
                        />
                        <span>{language === 'my' ? 'ပြေစာပုံ ကြည့်မည်' : 'View Receipt'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentProofByOrder((prev) => {
                            const next = { ...prev };
                            delete next[order.id];
                            return next;
                          })
                        }
                        className="p-1 text-[var(--app-text-muted)] hover:text-rose-500 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <label className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg glass-input border-dashed hover:border-[var(--app-accent)] text-xs text-[var(--app-text)] cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5 text-[var(--app-accent-text)]" />
                      <span>
                        {language === 'my' ? 'ပြေစာ Screenshot တင်မည်' : 'Upload Receipt Image'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadPaymentProof(order.id, file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-1">
              <RippleButton
                variant="primary"
                disabled={submittingPaymentId === order.id}
                onClick={() => handleConfirmOrderPayment(order)}
                className="px-4 py-2 text-xs"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>
                  {submittingPaymentId === order.id
                    ? '...'
                    : language === 'my'
                      ? 'ငွေရှင်းပြီးကြောင်း အတည်ပြုမည်'
                      : 'Confirm Payment'}
                </span>
              </RippleButton>
            </div>
          </div>
        )}

        {isApprovedOrActive && isPaid && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs">
              <div className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {language === 'my'
                    ? `ငွေရှင်းပြီးပါပြီ (${order.paymentMethodName || 'Paid'})`
                    : `Payment Verified (${order.paymentMethodName || 'Paid'})`}
                </span>
              </div>
              <div className="text-[11px] text-[var(--app-text-muted)]">
                (15 မိနစ်မှ - မိနစ်30) အတွင်း ပို့ဆောင်ပေးပါမည်
                {order.paymentReference ? ` · Ref: ${order.paymentReference}` : ''}
              </div>
            </div>
            {order.paymentProofUrl && (
              <RippleButton
                variant="secondary"
                onClick={() =>
                  setQrPreviewModal({
                    title: `${order.id} Payment Receipt`,
                    subtitle: order.paymentMethodName || undefined,
                    url: order.paymentProofUrl!,
                  })
                }
                className="px-2.5 py-1 text-[11px]"
              >
                <Receipt className="w-3.5 h-3.5 text-emerald-500" />
                <span>{language === 'my' ? 'ပြေစာကြည့်မည်' : 'View Receipt'}</span>
              </RippleButton>
            )}
          </div>
        )}

        {/* Price Summary & Footer */}
        <div className="pt-2 border-t border-[var(--app-glass-border)] flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[var(--app-text-muted)] flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[var(--app-accent-text)] shrink-0" />
            <span>{order.userLocation}</span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 ml-auto">
            <div className="text-right font-mono-tabular">
              {order.discountAmount > 0 && (
                <div className="text-[11px] text-[var(--app-text-muted)] line-through">
                  {order.subtotal.toLocaleString()} MMK
                </div>
              )}
              <div className="text-sm font-bold text-[var(--app-magenta-text)]">
                {language === 'my' ? 'စုစုပေါင်း - ' : 'Total: '}
                {order.totalPrice.toLocaleString()} MMK
              </div>
            </div>
            {(order.status === 'pending' ||
              order.status === 'approved' ||
              order.status === 'preparing') && (
              <RippleButton
                variant="danger"
                onClick={() => handleOpenCancelModal(order)}
                className="px-3 py-1.5 text-xs"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>{language === 'my' ? 'အော်ဒါပယ်ဖျက်မည်' : 'Cancel Order'}</span>
              </RippleButton>
            )}
            <RippleButton
              variant="secondary"
              onClick={() => handleReorder(order)}
              className="px-3 py-1.5 text-xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{language === 'my' ? 'ထပ်မှာမည်' : 'Reorder'}</span>
            </RippleButton>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-[var(--app-glass-border)]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open navigation"
            className="lg:hidden p-2 rounded-lg glass-surface-sub cursor-pointer"
          >
            <MenuIcon className="w-5 h-5" />
          </button>
          <div>
            <div className="text-xs text-[var(--app-text-muted)]">
              <span>{language === 'my' ? settings.restaurantNameMy : settings.restaurantNameEn}</span>
              <span aria-hidden="true"> · </span>
              <span className={isVip ? 'text-[var(--app-magenta-text)] font-semibold' : ''}>
                {!user
                  ? language === 'my'
                    ? 'အများသုံး စားသောက်ဆိုင် ဝဘ်ဆိုက်'
                    : 'Official Restaurant Website'
                  : isVip
                    ? t(language, 'vipAccount')
                    : t(language, 'standardAccount')}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {activeTab === 'menu'
                ? t(language, 'customerNavMenu')
                : activeTab === 'orders'
                  ? t(language, 'customerNavOrders')
                  : activeTab === 'coupons'
                    ? t(language, 'customerNavCoupons')
                    : activeTab === 'guide'
                      ? t(language, 'customerNavGuide')
                      : t(language, 'customerNavSettings')}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!user && (
            <RippleButton
              variant="secondary"
              onClick={onOpenLogin}
              className="px-3 py-2 text-xs"
            >
              <LogIn className="w-4 h-4 text-[var(--app-accent-text)]" />
              <span>{language === 'my' ? 'အကောင့်ဝင်မည်' : 'Sign In'}</span>
            </RippleButton>
          )}
          {userGuide.enabled && (
            <RippleButton
              variant={activeTab === 'guide' ? 'primary' : 'secondary'}
              onClick={() => onSelectTab('guide')}
              className="px-3 py-2 text-xs"
            >
              <HelpCircle className="w-4 h-4" />
              <span>{t(language, 'customerNavGuide')}</span>
            </RippleButton>
          )}
          <RippleButton
            variant="secondary"
            onClick={() => setHistoryModalOpen(true)}
            className="px-3 py-2 text-xs"
          >
            <History className="w-4 h-4 text-[var(--app-accent-text)]" />
            <span>
              {language === 'my' ? 'အော်ဒါမှတ်တမ်း' : 'Order History'}
              {orders.length > 0 ? ` (${orders.length})` : ''}
            </span>
          </RippleButton>
          <RippleButton
            variant="secondary"
            onClick={() =>
              handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
            }
            className="px-3 py-2 text-xs"
          >
            {settings.theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-[var(--app-magenta-text)]" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-[var(--app-text)]" />
            )}
          </RippleButton>
          <RippleButton
            variant="secondary"
            onClick={() => handleUpdateSettings({ language: language === 'en' ? 'my' : 'en' })}
            className="px-3 py-2 text-xs"
          >
            <span>{language === 'en' ? 'မြန်မာ' : 'EN'}</span>
          </RippleButton>
          <RippleButton
            variant="primary"
            onClick={() => setCartOpen(true)}
            className="px-4 py-2 text-xs"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>
              {t(language, 'checkout')} ({totalItemsInCart})
            </span>
          </RippleButton>
        </div>
      </header>

      {/* ==================== TAB 1: MENU SHOWCASE ==================== */}
      {activeTab === 'menu' && (
        <div className="space-y-6">
          {/* Just Ordered & Most Ordered Top Showcase */}
          {spotlightDishes.length > 0 && (
            <section
              aria-label={language === 'my' ? 'အမှာများဆုံးနှင့် လတ်တလော အော်ဒါများ' : 'Most Ordered & Just Ordered'}
              className="p-4 sm:p-5 rounded-2xl glass-panel border-[var(--app-magenta-border)] shadow-sm space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[var(--app-magenta-soft)] border border-[var(--app-magenta-border)] text-[var(--app-magenta-text)] flex items-center justify-center shrink-0">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-sm sm:text-base leading-tight">
                      {language === 'my'
                        ? 'အမှာများဆုံးနှင့် အခုလေးတင် မှာယူထားသော ဟင်းလျာများ'
                        : 'Most Ordered & Just Ordered'}
                    </h2>
                    <p className="text-[11px] text-[var(--app-text-muted)]">
                      {language === 'my'
                        ? 'Customer များ အများဆုံး မှာယူသော ဟင်းလျာနှင့် လတ်တလော အမှာတင်ထားသော ဟင်းလျာများ'
                        : 'Top-ordered dishes and freshly placed customer favorites shown first'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {spotlightDishes.map((item) => {
                  const hl = highlightMap.get(item.id);
                  const qty = cartQtyMap.get(item.id) || 0;
                  const isNewest = justOrderedIds[0] === item.id;
                  return (
                    <div
                      key={`spot-${item.id}`}
                      className="p-3 rounded-xl glass-product-card flex items-center gap-3 hover:border-[var(--app-accent-border)] transition-colors"
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.nameEn}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-lg object-cover shrink-0 border border-[var(--app-glass-border)]"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div
                          className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide ${
                            isNewest ? 'text-[var(--app-accent-text)]' : 'text-[var(--app-magenta-text)]'
                          }`}
                        >
                          {isNewest ? (
                            <>
                              <Clock className="w-3 h-3" />
                              <span>
                                {language === 'my' ? 'အခုလေးတင် မှာထား' : 'Just Ordered'}
                                {hl ? ` · ${formatRelativeOrderTime(hl.lastOrderedAt, language)}` : ''}
                              </span>
                            </>
                          ) : (
                            <>
                              <Flame className="w-3 h-3" />
                              <span>
                                {language === 'my' ? 'အမှာများဆုံး' : 'Popular'}
                                {hl ? ` · ${hl.totalOrderedQty}×` : ''}
                              </span>
                            </>
                          )}
                        </div>
                        <div className="text-xs font-bold truncate">
                          {language === 'my' ? item.nameMy : item.nameEn}
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="font-mono-tabular text-xs font-semibold text-[var(--app-text)]">
                            {item.priceMmk.toLocaleString()} MMK
                          </span>
                          {qty === 0 ? (
                            <RippleButton
                              variant="primary"
                              onClick={() => addItem(item)}
                              className="px-2.5 py-1 text-[11px]"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{language === 'my' ? 'ထည့်' : 'Add'}</span>
                            </RippleButton>
                          ) : (
                            <div className="flex items-center gap-1">
                              <RippleButton
                                variant="secondary"
                                onClick={() => setItemQty(item.id, qty - 1)}
                                className="!p-1"
                              >
                                <Minus className="w-3 h-3" />
                              </RippleButton>
                              <span className="font-mono-tabular text-xs font-bold w-4 text-center">
                                {qty}
                              </span>
                              <RippleButton
                                variant="primary"
                                onClick={() => setItemQty(item.id, qty + 1)}
                                className="!p-1"
                              >
                                <Plus className="w-3 h-3" />
                              </RippleButton>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Hero Feast Banner */}
          <div className="relative rounded-2xl overflow-hidden border border-[var(--app-glass-border)] h-[220px] sm:h-[260px]">
            <img
              src="/src/assets/images/hero_myanmar_grill_1794755934858.jpg"
              alt="Shwe Mandalay Myanmar Traditional and Charcoal Grill Feast"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#020306]/95 via-[#020306]/75 to-transparent flex flex-col justify-center px-6 sm:px-10">
              <div className="max-w-xl space-y-2">
                {isVip && (
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FC36BE]">
                    <Crown className="w-4 h-4" />
                    <span>
                      {language === 'my'
                        ? 'VIP ကူပွန်အကောင့် အထူးခံစားခွင့် ရရှိထားပါသည်'
                        : 'VIP Coupon Member · Exclusive Discounts Unlocked'}
                    </span>
                  </div>
                )}
                <h2 className="font-display text-2xl sm:text-4xl font-bold text-[#EFE7DA] leading-tight [text-wrap:balance]">
                  {language === 'my'
                    ? `စစ်မှန်သော မြန်မာ့ရိုးရာနှင့် မီးသွေးကင် ဟင်းလျာ ${menu.length} မျိုး`
                    : 'Authentic Myanmar Heritage & Hardwood Charcoal Grill'}
                </h2>
                <p className="text-xs sm:text-sm text-[#7CE6FC]/90">
                  {language === 'my'
                    ? 'အော်ဒါတင်ပြီးသည်နှင့် စားဖိုမှူးမှ လတ်လတ်ဆတ်ဆတ် ချက်ပြုတ်ပေးပါမည်။'
                    : 'Freshly prepared to order — track instant kitchen approval & apply member coupons at checkout.'}
                </p>
              </div>
            </div>
          </div>

          {/* Category Filter + Search */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg glass-surface-sub">
              {(
                [
                  { id: 'all', label: t(language, 'allCategories') },
                  { id: 'traditional', label: t(language, 'catTraditional') },
                  { id: 'grill', label: t(language, 'catGrill') },
                  { id: 'sides', label: t(language, 'catSides') },
                  { id: 'drinks', label: t(language, 'catDrinks') },
                ] as const
              ).map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                    categoryFilter === cat.id
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-border)] shadow-xs font-semibold'
                      : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t(language, 'searchMenu')}
                className="w-full pl-8 pr-3 py-2 rounded-lg glass-input text-xs outline-none"
              />
            </div>
          </div>

          {/* 30-Dish Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredMenu.map((item) => {
              const qty = cartQtyMap.get(item.id) || 0;
              const hl = highlightMap.get(item.id);
              const isNewest = justOrderedIds[0] === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-xl glass-product-card overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 ${
                    hl
                      ? isNewest
                        ? 'border-[var(--app-accent-border)]'
                        : 'border-[var(--app-magenta-border)]'
                      : ''
                  }`}
                >
                  <div className="relative aspect-[4/3] bg-[#020306] overflow-hidden">
                    <img
                      src={item.imageUrl}
                      alt={item.nameEn}
                      referrerPolicy="no-referrer"
                      className={`w-full h-full object-cover ${
                        item.available ? '' : 'opacity-40 grayscale'
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                    {hl && (
                      <div
                        className={`absolute top-3 left-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold backdrop-blur-md border ${
                          isNewest
                            ? 'bg-[#020306]/85 border-[#7CE6FC]/70 text-[#7CE6FC]'
                            : 'bg-[#020306]/85 border-[#FC36BE]/70 text-[#FF7AD6]'
                        }`}
                      >
                        {isNewest ? <Clock className="w-3 h-3" /> : <Flame className="w-3 h-3" />}
                        <span>
                          {isNewest
                            ? language === 'my'
                              ? `အခုလေးတင် မှာထား · ${formatRelativeOrderTime(hl.lastOrderedAt, language)}`
                              : `Just Ordered · ${formatRelativeOrderTime(hl.lastOrderedAt, language)}`
                            : language === 'my'
                              ? `အမှာများဆုံး · ${hl.totalOrderedQty} ကြိမ်`
                              : `Most Ordered · ${hl.totalOrderedQty}×`}
                        </span>
                      </div>
                    )}
                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      <div className="text-[11px] uppercase tracking-wider text-[#7CE6FC]">
                        {item.category}
                        {item.isSignature ? ' · Signature' : ''}
                        {' · '}
                        {item.spiceLevel}
                      </div>
                      <h3 className="font-semibold text-base leading-snug mt-0.5">
                        {language === 'my' ? item.nameMy : item.nameEn}
                      </h3>
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <p className="text-xs text-[var(--app-text-muted)] leading-relaxed">
                      {language === 'my' ? item.descriptionMy : item.descriptionEn}
                    </p>

                    <div className="flex items-center justify-between pt-3 border-t border-[var(--app-glass-border)]">
                      <div className="font-mono-tabular text-base font-bold text-[var(--app-text)]">
                        {item.priceMmk.toLocaleString()} MMK
                      </div>

                      {!item.available ? (
                        <span className="text-xs font-semibold text-rose-500">Sold Out</span>
                      ) : qty === 0 ? (
                        <RippleButton
                          variant="primary"
                          onClick={() => addItem(item)}
                          className="px-3.5 py-1.5 text-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t(language, 'addToCart')}</span>
                        </RippleButton>
                      ) : (
                        <div className="flex items-center gap-2">
                          <RippleButton
                            variant="secondary"
                            onClick={() => setItemQty(item.id, qty - 1)}
                            className="!p-1.5"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </RippleButton>
                          <span className="font-mono-tabular text-sm font-bold w-5 text-center">
                            {qty}
                          </span>
                          <RippleButton
                            variant="primary"
                            onClick={() => setItemQty(item.id, qty + 1)}
                            className="!p-1.5"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </RippleButton>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: MY ORDERS & ORDER HISTORY SUB-TABS ==================== */}
      {activeTab === 'orders' && (
        <div className="space-y-5">
          {/* Summary Strip + Sub-Tab Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl glass-panel">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg glass-surface-sub">
              {(
                [
                  {
                    id: 'all',
                    label: language === 'my' ? `အားလုံး (${orders.length})` : `All Orders (${orders.length})`,
                  },
                  {
                    id: 'active',
                    label:
                      language === 'my'
                        ? `လုပ်ဆောင်နေဆဲ (${activeOrders.length})`
                        : `Active (${activeOrders.length})`,
                  },
                  {
                    id: 'history',
                    label:
                      language === 'my'
                        ? `ယခင်အော်ဒါမှတ်တမ်း (${pastOrders.length})`
                        : `Previous History (${pastOrders.length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOrderSubTab(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                    orderSubTab === tab.id
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-border)] shadow-xs font-semibold'
                      : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 text-xs">
              <div>
                <span className="text-[var(--app-text-muted)]">
                  {language === 'my' ? 'စုစုပေါင်းသုံးစွဲငွေ: ' : 'Total Spent: '}
                </span>
                <span className="font-mono-tabular font-bold text-[var(--app-magenta-text)]">
                  {totalSpentAllTime.toLocaleString()} MMK
                </span>
              </div>
              <RippleButton
                variant="secondary"
                onClick={() => setHistoryModalOpen(true)}
                className="px-3 py-1.5 text-xs"
              >
                <Receipt className="w-3.5 h-3.5 text-[var(--app-accent-text)]" />
                <span>{language === 'my' ? 'မှတ်တမ်း Popup ဖွင့်မည်' : 'Open History Modal'}</span>
              </RippleButton>
            </div>
          </div>

          {filterOrdersList(orderSubTab).length === 0 ? (
            <div className="p-10 rounded-xl glass-panel text-center space-y-3">
              <p className="text-sm text-[var(--app-text-muted)]">
                {!user
                  ? language === 'my'
                    ? 'သင့်အော်ဒါမှတ်တမ်းများနှင့် အခြေအနေများကို ကြည့်ရှုရန် အကောင့်ဝင်ပါ။'
                    : 'Sign in to view your previous order history and live status updates.'
                  : orderSubTab === 'active'
                    ? language === 'my'
                      ? 'လက်ရှိ လုပ်ဆောင်နေဆဲ အော်ဒါ မရှိသေးပါ။'
                      : 'No active orders right now.'
                    : orderSubTab === 'history'
                      ? language === 'my'
                        ? 'ပြီးစီးခဲ့သော ယခင်အော်ဒါမှတ်တမ်း မရှိသေးပါ။'
                        : 'No completed or past orders yet.'
                      : language === 'my'
                        ? 'အော်ဒါတင်ထားခြင်း မရှိသေးပါ။'
                        : 'You have not placed any orders yet.'}
              </p>
              <div className="flex items-center justify-center gap-2">
                {!user && (
                  <RippleButton variant="primary" onClick={onOpenLogin} className="px-4 py-2 text-xs">
                    <LogIn className="w-3.5 h-3.5" />
                    <span>{language === 'my' ? 'အကောင့်ဝင်မည်' : 'Sign In / Register'}</span>
                  </RippleButton>
                )}
                <RippleButton
                  variant={user ? 'primary' : 'secondary'}
                  onClick={() => onSelectTab('menu')}
                  className="px-4 py-2 text-xs"
                >
                  {t(language, 'customerNavMenu')}
                </RippleButton>
              </div>
            </div>
          ) : (
            <div className="space-y-4">{filterOrdersList(orderSubTab).map(renderOrderCard)}</div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: MY COUPONS ==================== */}
      {activeTab === 'coupons' && (
        <div className="space-y-5">
          <div
            className={`p-5 rounded-xl glass-panel ${
              isVip ? 'border-[var(--app-magenta-border)]' : ''
            }`}
          >
            <div className="flex items-center gap-2.5">
              {isVip ? (
                <Crown className="w-6 h-6 text-[var(--app-magenta-text)]" />
              ) : (
                <Sparkles className="w-6 h-6 text-[var(--app-accent-text)]" />
              )}
              <div>
                <h2 className="font-display font-bold text-lg">
                  {isVip ? t(language, 'vipAccount') : t(language, 'standardAccount')}
                </h2>
                <p className="text-xs text-[var(--app-text-muted)]">
                  {language === 'my'
                    ? 'သင့်ထံတွင် ကူပွန်ကုဒ်ရှိပါက (+) ကိုနှိပ်၍ ထည့်သွင်းအသုံးပြုနိုင်ပါသည်။'
                    : 'Tap (+) to add a coupon code you received, then apply it at checkout.'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {claimedCoupons.map((c) => (
              <div
                key={c.id}
                className={`p-5 rounded-xl glass-panel flex items-center justify-between gap-4 ${
                  c.vipOnly ? 'border-[var(--app-magenta-border)]' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-base font-bold text-[var(--app-accent-text)]">
                      {c.code}
                    </span>
                    {c.vipOnly && (
                      <span className="text-xs font-semibold text-[var(--app-magenta-text)] inline-flex items-center gap-1">
                        <Crown className="w-3.5 h-3.5" />
                        VIP
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-medium mt-1">
                    {language === 'my' ? c.titleMy : c.titleEn}
                  </div>
                  <div className="text-xs text-[var(--app-text-muted)] font-mono-tabular mt-1">
                    Min spend: {c.minSpend.toLocaleString()} MMK
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <RippleButton
                    variant={c.vipOnly ? 'vip' : 'primary'}
                    onClick={() => {
                      setCouponCode(c.code);
                      onSelectTab('menu');
                      setCartOpen(true);
                    }}
                    className="px-3.5 py-2 text-xs"
                  >
                    Use Code
                  </RippleButton>
                  <button
                    type="button"
                    onClick={() => handleRemoveClaimedCoupon(c.code)}
                    aria-label={`Remove ${c.code}`}
                    className="p-2 rounded-lg text-[var(--app-text-muted)] hover:text-rose-500 hover:bg-[var(--app-glass-hover)] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}

            {/* (+) Add Coupon Code Button Card */}
            <button
              type="button"
              onClick={() => {
                if (!user) {
                  onOpenLogin();
                  return;
                }
                setCouponModalError(null);
                setNewCouponInput('');
                setAddCouponOpen(true);
              }}
              aria-label={language === 'my' ? 'ကူပွန်ကုဒ် ထည့်သွင်းမည်' : 'Add coupon code'}
              className="min-h-[120px] p-6 rounded-xl border-2 border-dashed border-[var(--app-accent-border)] glass-surface-sub hover:bg-[var(--app-accent-soft)] transition-colors flex flex-col items-center justify-center gap-2.5 cursor-pointer group"
            >
              <div className="w-11 h-11 rounded-full border-2 border-[var(--app-magenta-border)] bg-[var(--app-magenta-soft)] text-[var(--app-magenta-text)] flex items-center justify-center group-hover:scale-110 transition-transform">
                <Plus className="w-6 h-6" />
              </div>
              <span className="text-xs font-semibold text-[var(--app-text)]">
                {language === 'my' ? 'ကူပွန်ကုဒ် ထည့်သွင်းမည်' : 'Add Coupon Code'}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* ==================== TAB 4: USER GUIDE (TELEGRAM BOT AUTO-REPLY) ==================== */}
      {activeTab === 'guide' && (
        <UserGuideChat
          guide={userGuide}
          language={language}
          onGoToMenu={() => onSelectTab('menu')}
          onGoToOrders={() => onSelectTab('orders')}
        />
      )}

      {/* ==================== TAB 5: PREFERENCES (COLOR THEORY & THEME) ==================== */}
      {activeTab === 'settings' && (() => {
        const palettes: Array<{
          id: BackgroundPresetId;
          theme: 'dark' | 'light';
          labelEn: string;
          labelMy: string;
          bgHex: string;
          textHex: string;
          buttonHex: string;
          previewBg: string;
        }> = [
          {
            id: 'midnight_neon',
            theme: 'dark',
            labelEn: 'Dark Mode · Black / Cyan / Magenta',
            labelMy: 'Dark Mode · အနက် / Cyan / Magenta',
            bgHex: '#020306',
            textHex: '#7CE6FC',
            buttonHex: '#FC36BE',
            previewBg: 'linear-gradient(135deg, #020306 0%, #071624 55%, #2b0722 100%)',
          },
          {
            id: 'alabaster_day',
            theme: 'light',
            labelEn: 'Light Mode · Bone / Indigo / Amber',
            labelMy: 'Light Mode · Bone / Indigo Black / Amber',
            bgHex: '#EFE7DA',
            textHex: '#070C29',
            buttonHex: '#FF9E0D',
            previewBg: 'linear-gradient(135deg, #EFE7DA 0%, #FFF7EB 55%, #FF9E0D 100%)',
          },
        ];
        return (
        <div className="max-w-2xl p-5 rounded-2xl glass-panel space-y-5">
          <h2 className="font-display font-bold text-lg">{t(language, 'customerNavSettings')}</h2>
          <div className="flex items-center justify-between py-2 border-b border-[var(--app-glass-border)]">
            <span className="text-sm font-medium">Theme Mode</span>
            <RippleButton
              variant="secondary"
              onClick={() =>
                handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
              }
              className="px-3 py-1.5 text-xs"
            >
              {settings.theme === 'dark' ? 'Switch Light' : 'Switch Dark'}
            </RippleButton>
          </div>
          <div className="flex items-center justify-between py-2 border-b border-[var(--app-glass-border)]">
            <span className="text-sm font-medium">{t(language, 'languageLabel')}</span>
            <RippleButton
              variant="secondary"
              onClick={() => handleUpdateSettings({ language: language === 'en' ? 'my' : 'en' })}
              className="px-3 py-1.5 text-xs"
            >
              {language === 'en' ? 'Switch မြန်မာ' : 'Switch English'}
            </RippleButton>
          </div>
          <div className="space-y-3">
            <div>
              <div className="text-sm font-semibold">
                {language === 'my'
                  ? 'Dark & Light Color System'
                  : 'Color Theme System'}
              </div>
              <p className="text-xs text-[var(--app-text-muted)]">
                {language === 'my'
                  ? 'Dark (Black #020306 · Cyan #7CE6FC · Magenta #FC36BE) နှင့် Light (Bone #EFE7DA · Indigo #070C29 · Amber #FF9E0D)'
                  : 'Dark (Black #020306 · Cyan #7CE6FC · Magenta #FC36BE) & Light (Bone #EFE7DA · Indigo #070C29 · Amber #FF9E0D)'}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {palettes.map((p) => {
                const active = settings.theme === p.theme;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      handleUpdateSettings({
                        backgroundPreset: p.id,
                        theme: p.theme,
                      })
                    }
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer glass-surface-sub ${
                      active
                        ? 'ring-2 ring-[var(--app-accent)] border-[var(--app-accent-border)]'
                        : 'hover:border-[var(--app-accent-border)]'
                    }`}
                  >
                    <div
                      className="h-12 rounded-lg mb-2 p-2 flex items-end justify-between border border-white/20"
                      style={{ background: p.previewBg }}
                    >
                      <span className="text-xs font-bold" style={{ color: p.textHex }}>
                        Aa
                      </span>
                      <span
                        className="w-7 h-3 rounded-sm border border-white/30"
                        style={{ backgroundColor: p.buttonHex }}
                      />
                    </div>
                    <div className="text-xs font-semibold truncate">
                      {language === 'my' ? p.labelMy : p.labelEn}
                    </div>
                    <div className="text-[10px] font-mono-tabular text-[var(--app-text-muted)] mt-0.5">
                      {p.bgHex} · {p.textHex} · {p.buttonHex}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
        );
      })()}

      {/* ==================== SLIDE-OVER CART & CHECKOUT DRAWER ==================== */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs">
          <div className="w-full max-w-md h-full glass-sidebar border-l border-[var(--app-glass-border)] flex flex-col justify-between p-5 overflow-y-auto">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[var(--app-glass-border)]">
                <h3 className="font-display font-bold text-xl">
                  {t(language, 'checkout')} ({totalItemsInCart})
                </h3>
                <button
                  type="button"
                  onClick={() => setCartOpen(false)}
                  className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:bg-[var(--app-glass-hover)] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {cart.length === 0 ? (
                <div className="py-16 text-center text-sm text-[var(--app-text-muted)]">
                  {language === 'my'
                    ? 'သင့်အော်ဒါခြင်းထဲတွင် ဟင်းပွဲမရှိသေးပါ။'
                    : 'Your cart is empty. Add dishes from the menu.'}
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {cart.map(({ item, quantity }) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 pb-3 border-b border-[var(--app-glass-border)]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">
                          {language === 'my' ? item.nameMy : item.nameEn}
                        </div>
                        <div className="text-xs font-mono-tabular text-[var(--app-text-muted)]">
                          {item.priceMmk.toLocaleString()} MMK × {quantity}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <RippleButton
                          variant="secondary"
                          onClick={() => setItemQty(item.id, quantity - 1)}
                          className="!p-1.5"
                        >
                          <Minus className="w-3 h-3" />
                        </RippleButton>
                        <span className="font-mono-tabular text-xs font-bold w-5 text-center">
                          {quantity}
                        </span>
                        <RippleButton
                          variant="primary"
                          onClick={() => setItemQty(item.id, quantity + 1)}
                          className="!p-1.5"
                        >
                          <Plus className="w-3 h-3" />
                        </RippleButton>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {cart.length > 0 && (
              <form onSubmit={handlePlaceOrder} className="pt-4 mt-4 border-t border-[var(--app-glass-border)] space-y-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[var(--app-accent-text)]" />
                      Delivery Location
                    </span>
                  </label>
                  <input
                    type="text"
                    required
                    value={deliveryLocation}
                    onChange={(e) => setDeliveryLocation(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">
                    <span className="inline-flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5 text-[var(--app-magenta-text)]" />
                      {t(language, 'applyCoupon')}
                    </span>
                  </label>
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    placeholder={
                      language === 'my' ? 'ကူပွန်ကုဒ် ရိုက်ထည့်ပါ' : 'Enter your coupon code'
                    }
                    className="w-full px-3 py-2 rounded-lg glass-input text-xs font-mono-tabular outline-none"
                  />
                  {couponCode.trim() && (
                    <div
                      className={`text-[11px] mt-1 font-medium ${
                        couponValidation.valid ? 'text-emerald-500' : 'text-rose-500'
                      }`}
                    >
                      {couponValidation.message}
                    </div>
                  )}
                  {claimedCoupons.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {claimedCoupons.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setCouponCode(c.code)}
                          className="px-2 py-1 rounded border border-[var(--app-magenta-border)] text-[var(--app-magenta-text)] text-[11px] font-mono-tabular hover:bg-[var(--app-magenta-soft)] cursor-pointer"
                        >
                          {c.code}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold mb-1">Kitchen Notes (Optional)</label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Spice level, no peanuts, etc."
                    className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                  />
                </div>

                <div className="p-3 rounded-xl glass-surface-sub space-y-1.5 text-xs font-mono-tabular">
                  <div className="flex justify-between text-[var(--app-text-muted)]">
                    <span>Subtotal</span>
                    <span>{subtotal.toLocaleString()} MMK</span>
                  </div>
                  {couponValidation.valid && (
                    <div className="flex justify-between text-[var(--app-magenta-text)] font-semibold">
                      <span>Coupon Discount</span>
                      <span>-{couponValidation.discount.toLocaleString()} MMK</span>
                    </div>
                  )}
                  <div className="flex justify-between text-base font-bold pt-1 border-t border-[var(--app-glass-border)]">
                    <span>Total</span>
                    <span className="text-[var(--app-magenta-text)]">{finalTotal.toLocaleString()} MMK</span>
                  </div>
                </div>

                <RippleButton
                  type="submit"
                  disabled={placingOrder}
                  className="w-full py-3 text-sm font-bold"
                >
                  {user ? <Flame className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
                  <span>
                    {!user
                      ? language === 'my'
                        ? 'အော်ဒါတင်ရန် အကောင့်ဝင်မည်'
                        : 'Sign In to Place Order'
                      : placingOrder
                        ? 'Submitting...'
                        : t(language, 'placeOrder')}
                  </span>
                </RippleButton>
              </form>
            )}
          </div>
        </div>
      )}
      {/* ==================== ADD COUPON CODE MODAL ==================== */}
      {addCouponOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl glass-panel p-6 shadow-2xl text-[var(--app-text)]">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--app-glass-border)]">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-[var(--app-magenta-text)]" />
                <h3 className="font-display font-bold text-lg">
                  {language === 'my' ? 'ကူပွန်ကုဒ် ထည့်သွင်းရန်' : 'Enter Coupon Code'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAddCouponOpen(false)}
                className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:bg-[var(--app-glass-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddCouponSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  {language === 'my' ? 'သင့်ကူပွန်ကုဒ်' : 'Coupon Code'}
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newCouponInput}
                  onChange={(e) => setNewCouponInput(e.target.value.toUpperCase())}
                  placeholder={language === 'my' ? 'ကူပွန်ကုဒ် ရိုက်ထည့်ပါ' : 'Enter code'}
                  className="w-full px-3.5 py-2.5 rounded-lg glass-input text-sm font-mono-tabular uppercase outline-none"
                />
                {couponModalError && (
                  <p className="text-xs text-rose-500 mt-1.5 font-medium">{couponModalError}</p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <RippleButton
                  variant="ghost"
                  onClick={() => setAddCouponOpen(false)}
                  className="px-4 py-2 text-xs"
                >
                  {language === 'my' ? 'ပယ်ဖျက်မည်' : 'Cancel'}
                </RippleButton>
                <RippleButton
                  type="submit"
                  variant="primary"
                  disabled={verifyingCoupon || !newCouponInput.trim()}
                  className="px-4 py-2 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    {verifyingCoupon
                      ? '...'
                      : language === 'my'
                        ? 'ကူပွန်ထည့်မည်'
                        : 'Add Coupon'}
                  </span>
                </RippleButton>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ==================== ORDER HISTORY MODAL ==================== */}
      {historyModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={language === 'my' ? 'ယခင်အော်ဒါမှတ်တမ်း' : 'Order History'}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs"
        >
          <div className="w-full max-w-3xl max-h-[88vh] rounded-2xl glass-panel shadow-2xl flex flex-col overflow-hidden text-[var(--app-text)]">
            {/* Modal Header */}
            <div className="p-5 border-b border-[var(--app-glass-border)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--app-accent-soft)] border border-[var(--app-accent-border)] flex items-center justify-center text-[var(--app-accent-text)]">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-lg leading-tight">
                    {language === 'my' ? 'ယခင်အော်ဒါမှတ်တမ်းနှင့် အခြေအနေ' : 'Previous Order History'}
                  </h3>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    {language === 'my'
                      ? `အော်ဒါ ${orders.length} ခု · စုစုပေါင်း ${totalSpentAllTime.toLocaleString()} MMK`
                      : `${orders.length} total orders · ${totalSpentAllTime.toLocaleString()} MMK spent`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalOpen(false)}
                aria-label="Close order history"
                className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:bg-[var(--app-glass-hover)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Sub-tab Filter Bar */}
            <div className="px-5 py-3 border-b border-[var(--app-glass-border)] glass-surface-sub flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg glass-surface-sub">
                {(
                  [
                    {
                      id: 'all',
                      label: language === 'my' ? `အားလုံး (${orders.length})` : `All (${orders.length})`,
                    },
                    {
                      id: 'active',
                      label:
                        language === 'my'
                          ? `လုပ်ဆောင်နေဆဲ (${activeOrders.length})`
                          : `In Progress (${activeOrders.length})`,
                    },
                    {
                      id: 'history',
                      label:
                        language === 'my'
                          ? `ပြီးစီး / ပယ်ဖျက် (${pastOrders.length})`
                          : `Past Orders (${pastOrders.length})`,
                    },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryModalFilter(f.id)}
                    className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      historyModalFilter === f.id
                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-border)] shadow-xs font-semibold'
                        : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] text-[var(--app-text-muted)]">
                {language === 'my' ? 'အော်ဒါအခြေအနေ ၅ စက္ကန့်တိုင်း အလိုအလျောက် ပြင်ဆင်ပေးသည်' : 'Status auto-refreshes every 5s'}
              </span>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              {filterOrdersList(historyModalFilter).length === 0 ? (
                <div className="py-12 text-center space-y-3">
                  <p className="text-sm text-[var(--app-text-muted)]">
                    {!user
                      ? language === 'my'
                        ? 'သင့်ယခင်အော်ဒါမှတ်တမ်းများကို ကြည့်ရှုရန် အကောင့်ဝင်ပါ။'
                        : 'Sign in to view your previous order history and live status updates.'
                      : language === 'my'
                        ? 'ရွေးချယ်ထားသော အမျိုးအစားတွင် အော်ဒါမှတ်တမ်း မရှိသေးပါ။'
                        : 'No matching orders found in this view.'}
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    {!user && (
                      <RippleButton
                        variant="primary"
                        onClick={() => {
                          setHistoryModalOpen(false);
                          onOpenLogin();
                        }}
                        className="px-4 py-2 text-xs"
                      >
                        <LogIn className="w-3.5 h-3.5" />
                        <span>{language === 'my' ? 'အကောင့်ဝင်မည်' : 'Sign In / Register'}</span>
                      </RippleButton>
                    )}
                    <RippleButton
                      variant={user ? 'primary' : 'secondary'}
                      onClick={() => {
                        setHistoryModalOpen(false);
                        onSelectTab('menu');
                      }}
                      className="px-4 py-2 text-xs"
                    >
                      {t(language, 'customerNavMenu')}
                    </RippleButton>
                  </div>
                </div>
              ) : (
                filterOrdersList(historyModalFilter).map(renderOrderCard)
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== QR CODE / RECEIPT LIGHTBOX MODAL ==================== */}
      {qrPreviewModal && (
        <div
          onClick={() => setQrPreviewModal(null)}
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl glass-panel p-5 shadow-2xl space-y-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h4 className="font-display font-bold text-base">{qrPreviewModal.title}</h4>
                {qrPreviewModal.subtitle && (
                  <p className="text-xs text-[var(--app-text-muted)] font-mono-tabular">
                    {qrPreviewModal.subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setQrPreviewModal(null)}
                className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:bg-[var(--app-glass-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-white p-2 border border-[var(--app-glass-border)] flex items-center justify-center">
              <img
                src={qrPreviewModal.url}
                alt={qrPreviewModal.title}
                className="max-h-[60vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* ==================== CUSTOMER CANCEL ORDER & REASON MODAL ==================== */}
      {cancelTargetOrder && (
        <div
          onClick={() => !cancellingOrder && setCancelTargetOrder(null)}
          className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl glass-panel p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[var(--app-glass-border)]">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base">
                    {language === 'my' ? 'အော်ဒါ ပယ်ဖျက်မည်' : 'Cancel Order'}
                  </h3>
                  <div className="text-xs font-mono-tabular text-[var(--app-magenta-text)] font-semibold">
                    {cancelTargetOrder.id} · {cancelTargetOrder.totalPrice.toLocaleString()} MMK
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={cancellingOrder}
                onClick={() => setCancelTargetOrder(null)}
                aria-label="Close cancel modal"
                className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:bg-[var(--app-glass-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmCancelOrder} className="space-y-4">
              <div className="p-3 rounded-xl bg-[var(--app-magenta-soft)] border border-[var(--app-magenta-border)] text-xs text-[var(--app-text)] leading-relaxed space-y-1">
                <p className="font-semibold text-[var(--app-magenta-text)]">
                  {language === 'my'
                    ? 'ဘာများအဆင်မပြေလို့လည်းခင်ဗျာ?'
                    : 'What went wrong? Why are you cancelling this order?'}
                </p>
                <p className="text-[11px] text-[var(--app-text-muted)]">
                  {cancelTargetOrder.status === 'approved' || cancelTargetOrder.status === 'preparing'
                    ? language === 'my'
                      ? 'ဆိုင်ရှင်မှ အော်ဒါကို အတည်ပြုထားပြီးဖြစ်သော်လည်း Cancel လုပ်နိုင်ပါသည်။ သင့်အကြောင်းပြချက်ကို Admin Telegram ဆီသို့ တိုက်ရိုက်ပေးပို့ပေးပါမည်။'
                      : 'Even though this order was already approved, you can still cancel it. Your reason will be sent directly to the Admin on Telegram.'
                    : language === 'my'
                      ? 'အဆင်မပြေသည့် အကြောင်းပြချက်ကို ရေးသားပေးပါက Admin Telegram ဆီသို့ ချက်ချင်းပေးပို့အကြောင်းကြားပေးပါမည်။'
                      : 'Please share your reason below — it will be sent immediately to the Admin on Telegram.'}
                </p>
              </div>

              {/* Quick Reason Suggestions */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-[var(--app-text-muted)]">
                  {language === 'my' ? 'အမြန်ရွေးချယ်ရန်' : 'Quick Reasons'}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(language === 'my'
                    ? [
                        'အချိန်ကြာမြင့်နေလို့',
                        'မှာယူမည့်ဟင်းပွဲ ပြောင်းချင်လို့',
                        'လိပ်စာ / အစီအစဉ် ပြောင်းလဲသွားလို့',
                        'ငွေပေးချေမှု အဆင်မပြေလို့',
                      ]
                    : [
                        'Taking longer than expected',
                        'Want to change dishes / quantity',
                        'Plans or delivery address changed',
                        'Payment / pricing issue',
                      ]
                  ).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCancelReasonInput(preset)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] border transition-colors cursor-pointer ${
                        cancelReasonInput === preset
                          ? 'bg-rose-500/15 border-rose-500 text-rose-500 font-semibold'
                          : 'glass-surface-sub text-[var(--app-text)] hover:border-rose-500/40'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">
                  {language === 'my'
                    ? 'ဘာများအဆင်မပြေလို့လည်း (အကြောင်းပြချက်) *'
                    : 'Reason for cancelling *'}
                </label>
                <textarea
                  rows={3}
                  required
                  value={cancelReasonInput}
                  onChange={(e) => setCancelReasonInput(e.target.value)}
                  placeholder={
                    language === 'my'
                      ? 'ဥပမာ - ဟင်းပွဲထပ်တိုးချင်လို့ / အချိန်ကြာနေလို့ / အစီအစဉ်ပြောင်းသွားလို့...'
                      : 'Please let the shop know why you are cancelling...'
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <RippleButton
                  variant="secondary"
                  type="button"
                  disabled={cancellingOrder}
                  onClick={() => setCancelTargetOrder(null)}
                  className="px-4 py-2 text-xs"
                >
                  {language === 'my' ? 'မဖျက်တော့ပါ' : 'Keep Order'}
                </RippleButton>
                <RippleButton
                  variant="danger"
                  type="submit"
                  disabled={cancellingOrder}
                  className="px-4 py-2 text-xs"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>
                    {cancellingOrder
                      ? '...'
                      : language === 'my'
                        ? 'Cancel လုပ်ပြီး Admin ဆီပို့မည်'
                        : 'Confirm Cancel & Notify Admin'}
                  </span>
                </RippleButton>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
