import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Banknote,
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  CreditCard,
  Crown,
  Edit3,
  Eye,
  ExternalLink,
  FileSpreadsheet,
  Flame,
  HelpCircle,
  ImagePlus,
  KeyRound,
  Mail,
  MapPin,
  Menu as MenuIcon,
  Moon,
  Plus,
  Power,
  QrCode,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  TrendingUp,
  User as UserIcon,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { t } from '../i18n/translations';
import type {
  AnalyticsSummary,
  AppSettings,
  BackgroundPresetId,
  Coupon,
  CustomerLedgerRow,
  IntegrationNode,
  Language,
  MenuCategory,
  MenuItem,
  Order,
  OrderPaymentStatus,
  OrderStatus,
  PaymentConfig,
  PaymentMethodItem,
  PublicUser,
  UserGuideButton,
  UserGuideConfig,
} from '../types';
import { apiFetch } from '../utils/api';
import {
  buildDailyAccountingReport,
  buildDateTabTitle,
  exportDailyLedgerToSpreadsheet,
  extractSpreadsheetId,
  getCachedSheetsToken,
  signInGoogleSheets,
} from '../utils/googleSheets';
import { compressImageToJpegDataUrl } from '../utils/imageCompress';
import { AdminTab } from './Sidebar';
import { RippleButton } from './RippleButton';
import { UserGuideChat } from './UserGuideChat';

interface AdminDashboardProps {
  activeTab: AdminTab;
  user: PublicUser;
  language: Language;
  settings: AppSettings;
  paymentConfig: PaymentConfig;
  userGuide: UserGuideConfig;
  menu: MenuItem[];
  orders: Order[];
  coupons: Coupon[];
  customersLedger: CustomerLedgerRow[];
  analytics: AnalyticsSummary | null;
  integrations?: IntegrationNode[];
  onOpenIntegration?: (node: IntegrationNode) => void;
  onRefresh: () => Promise<void>;
  onOpenMobileNav: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const DISH_IMAGE_PRESETS = [
  { label: 'Mohinga', url: '/src/assets/images/dish_traditional_mohinga_1794755945408.jpg' },
  { label: 'Meeshay Claypot', url: '/src/assets/images/mandalay_meeshay_claypot_1794975564354.jpg' },
  { label: 'Coconut Noodles', url: '/src/assets/images/coconut_chicken_noodles_1794975564085.jpg' },
  { label: 'Pork Curry', url: '/src/assets/images/braised_pork_curry_1794975565358.jpg' },
  { label: 'Danbauk Biryani', url: '/src/assets/images/danbauk_chicken_biryani_1794975566447.jpg' },
  { label: 'Mala Seabass', url: '/src/assets/images/mala_grilled_seabass_1794975566062.jpg' },
  { label: 'Pork Skewers', url: '/src/assets/images/dish_charcoal_grill_1794755955559.jpg' },
  { label: 'Beef Satay', url: '/src/assets/images/spiced_beef_satay_1794975566060.jpg' },
  { label: 'Charcoal Chicken', url: '/src/assets/images/lemongrass_half_chicken_1794975566959.jpg' },
  { label: 'River Prawns', url: '/src/assets/images/garlic_river_prawns_1794975568005.jpg' },
  { label: 'Tea Leaf Salad', url: '/src/assets/images/dish_tea_leaf_salad_1794755969419.jpg' },
  { label: 'Ginger Salad', url: '/src/assets/images/burmese_ginger_salad_1794975569101.jpg' },
  { label: 'Shan Tofu Fries', url: '/src/assets/images/shan_tofu_fries_1794975568626.jpg' },
  { label: 'Balachaung Rice', url: '/src/assets/images/balachaung_fried_rice_1794975569668.jpg' },
  { label: 'Pennywort Salad', url: '/src/assets/images/pennywort_peanut_salad_1794975570409.jpg' },
  { label: 'Royal Milk Tea', url: '/src/assets/images/dish_burmese_milk_tea_1794755980508.jpg' },
  { label: 'Rose Falooda', url: '/src/assets/images/royal_rose_falooda_1794975570275.jpg' },
  { label: 'Palm Sago', url: '/src/assets/images/palm_sago_coconut_1794975571318.jpg' },
  { label: 'Cane Cooler', url: '/src/assets/images/cane_calamansi_cooler_1794975571289.jpg' },
  { label: 'Tamarind Soda', url: '/src/assets/images/tamarind_ginger_soda_1794975572090.jpg' },
];

const BACKGROUND_PRESETS: Array<{
  id: BackgroundPresetId;
  labelEn: string;
  labelMy: string;
  harmonyEn: string;
  harmonyMy: string;
  bgHex: string;
  textHex: string;
  buttonHex: string;
  previewClass: string;
}> = [
  {
    id: 'midnight_neon',
    labelEn: 'Obsidian Cyan & Magenta (Dark)',
    labelMy: 'အနက် (#020306) · Cyan (#7CE6FC) · Magenta (#FC36BE)',
    harmonyEn: 'Dark Mode · Black Background · Cyan Text & Design · Magenta CTA Glass Buttons',
    harmonyMy: 'Dark Mode · Black နောက်ခံ · Cyan စာသားနှင့်ဒီဇိုင်း · Magenta ဖန်သားခလုတ်',
    bgHex: '#020306',
    textHex: '#7CE6FC',
    buttonHex: '#FC36BE',
    previewClass: 'bg-gradient-to-br from-[#020306] via-[#071824] to-[#2b0922]',
  },
  {
    id: 'alabaster_day',
    labelEn: 'Bone Indigo & Amber (Light)',
    labelMy: 'Bone (#EFE7DA) · Indigo Black (#070C29) · Amber (#FF9E0D)',
    harmonyEn: 'Light Mode · Bone Background · Indigo Black Text · Amber Product & Glass Buttons',
    harmonyMy: 'Light Mode · Bone နောက်ခံ · Indigo Black စာသား · Amber Product နှင့် ဖန်သားခလုတ်',
    bgHex: '#EFE7DA',
    textHex: '#070C29',
    buttonHex: '#FF9E0D',
    previewClass: 'bg-gradient-to-br from-[#EFE7DA] via-[#F7EFE2] to-[#FF9E0D]/45',
  },
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  activeTab,
  user,
  language,
  settings,
  paymentConfig,
  userGuide,
  menu,
  orders,
  coupons,
  customersLedger,
  analytics,
  integrations = [],
  onOpenIntegration,
  onRefresh,
  onOpenMobileNav,
  onNotify,
}) => {
  // Orders filtering
  const [orderStatusFilter, setOrderStatusFilter] = useState<'all' | OrderStatus>('all');
  const [orderPaymentFilter, setOrderPaymentFilter] = useState<'all' | OrderPaymentStatus>('all');
  const [orderPricingFilter, setOrderPricingFilter] = useState<'all' | 'coupon' | 'regular'>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resettingDaily, setResettingDaily] = useState(false);

  // Daily Google Sheet Export state
  const [sheetExportModalOpen, setSheetExportModalOpen] = useState(false);
  const [sheetExportDate, setSheetExportDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sheetExportScope, setSheetExportScope] = useState<'date' | 'all'>('date');
  const [sheetExporting, setSheetExporting] = useState(false);
  const [lastExportedSheetUrl, setLastExportedSheetUrl] = useState<string | null>(null);

  // Payments Studio state
  const [depositDraft, setDepositDraft] = useState<number>(paymentConfig.depositAmount || 5000);
  const [savingPaymentSettings, setSavingPaymentSettings] = useState(false);

  // Admin Gmail SMTP settings state
  const [smtpStatus, setSmtpStatus] = useState<{
    configured: boolean;
    source: 'env' | 'admin' | 'none';
    gmailUser: string;
  }>({ configured: false, source: 'none', gmailUser: '' });
  const [smtpEmailInput, setSmtpEmailInput] = useState('');
  const [smtpAppPassInput, setSmtpAppPassInput] = useState('');
  const [savingSmtp, setSavingSmtp] = useState(false);

  useEffect(() => {
    if (activeTab !== 'settings') return;
    let active = true;
    apiFetch<{ configured: boolean; source: 'env' | 'admin' | 'none'; gmailUser: string }>(
      '/api/admin/email-settings'
    )
      .then((res) => {
        if (!active) return;
        setSmtpStatus(res);
        if (res.gmailUser) setSmtpEmailInput(res.gmailUser);
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, [activeTab]);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [editingPaymentMethod, setEditingPaymentMethod] = useState<PaymentMethodItem | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    bankName: '',
    accountName: '',
    phoneNumber: '',
    notes: '',
    qrCodeUrl: '',
    active: true,
  });
  const [savingPaymentMethod, setSavingPaymentMethod] = useState(false);
  const [previewImageModal, setPreviewImageModal] = useState<{ title: string; url: string } | null>(null);

  // Customers & Daily Buyers filtering
  const [customerFilter, setCustomerFilter] = useState<'all' | 'today' | 'vip' | 'standard'>('all');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [customerSearch, setCustomerSearch] = useState('');
  const [expandedCustomer, setExpandedCustomer] = useState<CustomerLedgerRow | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<CustomerLedgerRow | null>(null);
  const [editCustName, setEditCustName] = useState('');
  const [editCustLoc, setEditCustLoc] = useState('');
  const [editCustTier, setEditCustTier] = useState<'vip_coupon' | 'standard'>('standard');
  const [passwordTarget, setPasswordTarget] = useState<CustomerLedgerRow | null>(null);
  const [newCustomerPassword, setNewCustomerPassword] = useState('');
  const [deleteConfirm, setDeleteConfirm] = useState<{
    type: 'user' | 'menu' | 'coupon' | 'payment_method';
    id: string;
    label: string;
  } | null>(null);

  // Menu Studio state
  const [menuCategoryFilter, setMenuCategoryFilter] = useState<'all' | MenuCategory>('all');
  const [menuSearch, setMenuSearch] = useState('');
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState<MenuItem | null>(null);
  const [dishForm, setDishForm] = useState({
    nameEn: '',
    nameMy: '',
    descriptionEn: '',
    descriptionMy: '',
    category: 'traditional' as MenuCategory,
    priceMmk: 6000,
    imageUrl: DISH_IMAGE_PRESETS[0].url,
    spiceLevel: 'mild' as 'mild' | 'medium' | 'fiery',
    isSignature: false,
    available: true,
  });

  // Coupon Engine state
  const [couponForm, setCouponForm] = useState({
    code: '',
    titleEn: '',
    titleMy: '',
    discountType: 'percent' as 'percent' | 'fixed',
    discountValue: 15,
    minSpend: 10000,
    vipOnly: false,
  });

  // AI Accounting Assistant state
  const [aiMessages, setAiMessages] = useState<
    Array<{ role: 'user' | 'assistant'; text: string; time: string }>
  >([
    {
      role: 'assistant',
      text:
        language === 'my'
          ? 'မင်္ဂလာပါ! ကျွန်ုပ်သည် ရွှေမန္တလေး စားသောက်ဆိုင်၏ AI စာရင်းကိုင်နှင့် လုပ်ငန်းလည်ပတ်မှု အကူအညီ Agent ဖြစ်ပါတယ်။ ယနေ့ဝင်ငွေ၊ ကူပွန်လျှော့ဈေး၊ ဝယ်ယူသူစာရင်းနှင့် ဟင်းပွဲရောင်းအားများကို မေးမြန်းနိုင်ပါသည်။'
          : 'Hello! I am your Shwe Mandalay Grill AI Accounting & Operations Agent. Ask me to calculate today’s net revenue, coupon discount impact, location sales breakdown, or draft a daily closing report.',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);

  // User Guide Bot Configurator state
  const [guideDraft, setGuideDraft] = useState<UserGuideConfig>(userGuide);
  const [savingGuide, setSavingGuide] = useState(false);

  useEffect(() => {
    if (activeTab !== 'user_guide') {
      setGuideDraft(userGuide);
    }
  }, [userGuide, activeTab]);

  // Chart hover state
  const [hoveredDayIdx, setHoveredDayIdx] = useState<number | null>(null);

  // --- Filtered Lists ---
  const paidOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) => o.status !== 'rejected' && o.status !== 'cancelled' && o.paymentStatus === 'paid'
      ).length,
    [orders]
  );

  const unpaidOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) => o.status !== 'rejected' && o.status !== 'cancelled' && o.paymentStatus !== 'paid'
      ).length,
    [orders]
  );

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderStatusFilter !== 'all' && o.status !== orderStatusFilter) return false;
      if (orderPaymentFilter === 'paid' && o.paymentStatus !== 'paid') return false;
      if (
        orderPaymentFilter === 'unpaid' &&
        (o.paymentStatus === 'paid' || o.status === 'rejected' || o.status === 'cancelled')
      )
        return false;
      if (orderPricingFilter !== 'all' && o.pricingType !== orderPricingFilter) return false;
      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase();
        return (
          o.id.toLowerCase().includes(q) ||
          o.userName.toLowerCase().includes(q) ||
          o.userLocation.toLowerCase().includes(q) ||
          (o.paymentMethodName || '').toLowerCase().includes(q) ||
          (o.cancelReason || '').toLowerCase().includes(q) ||
          (o.couponCode || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, orderStatusFilter, orderPaymentFilter, orderPricingFilter, orderSearch]);

  const filteredCustomers = useMemo(() => {
    return customersLedger.filter((c) => {
      if (customerFilter === 'today') {
        const boughtOnDate = c.orders.some(
          (o) =>
            o.createdAt.slice(0, 10) === selectedDate &&
            o.status !== 'rejected' &&
            o.status !== 'cancelled'
        );
        if (!boughtOnDate) return false;
      }
      if (customerFilter === 'vip' && c.accountTier !== 'vip_coupon') return false;
      if (customerFilter === 'standard' && c.accountTier !== 'standard') return false;
      if (customerSearch.trim()) {
        const q = customerSearch.toLowerCase();
        return (
          c.id.toLowerCase().includes(q) ||
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.location.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [customersLedger, customerFilter, selectedDate, customerSearch]);

  const filteredMenu = useMemo(() => {
    return menu.filter((m) => {
      if (menuCategoryFilter !== 'all' && m.category !== menuCategoryFilter) return false;
      if (menuSearch.trim()) {
        const q = menuSearch.toLowerCase();
        return (
          m.nameEn.toLowerCase().includes(q) ||
          m.nameMy.toLowerCase().includes(q) ||
          m.descriptionEn.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [menu, menuCategoryFilter, menuSearch]);

  // --- Handlers ---
  const handleSaveSmtpSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSmtp(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        configured: boolean;
        source: 'env' | 'admin' | 'none';
        gmailUser: string;
      }>('/api/admin/email-settings', {
        method: 'PUT',
        body: JSON.stringify({
          gmailUser: smtpEmailInput.trim(),
          appPassword: smtpAppPassInput.trim(),
          verify: true,
        }),
      });
      setSmtpStatus({
        configured: res.configured,
        source: res.source || 'admin',
        gmailUser: res.gmailUser,
      });
      setSmtpAppPassInput('');
      onNotify(
        language === 'my'
          ? 'Gmail SMTP ချိတ်ဆက်ပြီးပါပြီ — Password Reset Code များ ပေးပို့နိုင်ပါပြီ'
          : 'Gmail SMTP verified & saved for password reset codes',
        'success'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save Gmail SMTP settings', 'error');
    } finally {
      setSavingSmtp(false);
    }
  };

  const handleClearSmtpSettings = async () => {
    setSavingSmtp(true);
    try {
      const res = await apiFetch<{ configured: boolean; gmailUser: string }>(
        '/api/admin/email-settings',
        {
          method: 'PUT',
          body: JSON.stringify({ clear: true }),
        }
      );
      setSmtpStatus({
        configured: res.configured,
        source: res.configured ? 'env' : 'none',
        gmailUser: res.gmailUser || '',
      });
      setSmtpEmailInput(res.gmailUser || '');
      setSmtpAppPassInput('');
      onNotify(
        language === 'my' ? 'Gmail SMTP ဖယ်ရှားပြီးပါပြီ' : 'Saved Gmail SMTP credentials removed',
        'success'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Failed to remove SMTP settings', 'error');
    } finally {
      setSavingSmtp(false);
    }
  };

  const handleOrderStatus = async (orderId: string, status: OrderStatus) => {
    setUpdatingOrderId(orderId);
    try {
      await apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await onRefresh();
      onNotify(`Order ${orderId} marked as ${status.toUpperCase()}`, 'success');
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleToggleOrderPayment = async (order: Order) => {
    const nextStatus: OrderPaymentStatus = order.paymentStatus === 'paid' ? 'unpaid' : 'paid';
    setUpdatingOrderId(order.id);
    try {
      await apiFetch(`/api/orders/${order.id}/payment-status`, {
        method: 'PATCH',
        body: JSON.stringify({
          paymentStatus: nextStatus,
          paymentMethodName: nextStatus === 'paid' ? order.paymentMethodName || 'Cash / Verified by Admin' : undefined,
        }),
      });
      await onRefresh();
      onNotify(
        nextStatus === 'paid'
          ? language === 'my'
            ? `Order ${order.id} ငွေရှင်းပြီးစာရင်းသို့ မှတ်သားပြီးပါပြီ`
            : `Order ${order.id} recorded as PAID`
          : language === 'my'
            ? `Order ${order.id} ငွေမရှင်းရသေးစာရင်းသို့ ပြန်ပြောင်းပါပြီ`
            : `Order ${order.id} marked as UNPAID`,
        'success'
      );
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleRestartDailyLedger = async () => {
    setResettingDaily(true);
    try {
      const res = await apiFetch<{ ok: boolean; clearedOrders: number; resetAt: string }>(
        '/api/admin/reset-orders',
        { method: 'POST' }
      );
      setResetConfirmOpen(false);
      await onRefresh();
      onNotify(
        language === 'my'
          ? `နေ့စဉ်စာရင်းနှင့် Order ${res.clearedOrders} ခုကို ရှင်းလင်းပြီး အစမှပြန်လည်စတင်လိုက်ပါပြီ။`
          : `Cleared ${res.clearedOrders} orders — daily ledger & Admin Panel restarted fresh!`,
        'success'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Failed to restart daily records', 'error');
    } finally {
      setResettingDaily(false);
    }
  };

  const sheetNode = useMemo(
    () => integrations.find((n) => n.type === 'google_sheet') || null,
    [integrations]
  );
  const linkedSpreadsheetId = extractSpreadsheetId(sheetNode?.config.spreadsheetId || '');
  const linkedWebhookUrl = (sheetNode?.config.webhookUrl || '').trim();
  const isGoogleSheetConfigured = Boolean(linkedSpreadsheetId || linkedWebhookUrl);

  const dailyExportPreview = useMemo(
    () => buildDailyAccountingReport(orders, sheetExportDate, sheetExportScope),
    [orders, sheetExportDate, sheetExportScope]
  );

  const openDailySheetExportModal = (preferredDate?: string) => {
    if (!isGoogleSheetConfigured) {
      onNotify(
        language === 'my'
          ? 'Google Sheet မချိတ်ဆက်ရသေးပါ — Sheet Link ထည့်ပါ (သို့) Google Sheet အသစ်ဖွင့်ပြီး ချိတ်ဆက်ပါ။'
          : 'No Google Sheet linked yet — please connect or create a Google Sheet first.',
        'error'
      );
      if (sheetNode && onOpenIntegration) {
        onOpenIntegration(sheetNode);
      }
      return;
    }

    const targetDate = preferredDate || new Date().toISOString().slice(0, 10);
    setSheetExportDate(targetDate);
    const hasDateOrders = orders.some((o) => o.createdAt.slice(0, 10) === targetDate);
    setSheetExportScope(hasDateOrders || orders.length === 0 ? 'date' : 'all');
    setLastExportedSheetUrl(
      linkedSpreadsheetId
        ? `https://docs.google.com/spreadsheets/d/${linkedSpreadsheetId}`
        : null
    );
    setSheetExportModalOpen(true);
  };

  const handleConfirmExportDailySheet = async () => {
    if (!sheetNode) return;
    setSheetExporting(true);
    try {
      let exportedUrl = linkedSpreadsheetId
        ? `https://docs.google.com/spreadsheets/d/${linkedSpreadsheetId}`
        : null;

      if (linkedSpreadsheetId) {
        let token = getCachedSheetsToken();
        if (!token) {
          const authRes = await signInGoogleSheets();
          token = authRes.accessToken;
        }
        const res = await exportDailyLedgerToSpreadsheet({
          accessToken: token,
          spreadsheetId: linkedSpreadsheetId,
          ordersTabName: sheetNode.config.sheetTab || 'Orders',
          orders,
          dateKey: sheetExportDate,
          scope: sheetExportScope,
          restaurantName: settings.restaurantNameEn || 'Shwe Mandalay Grill',
          exportedBy: user.name || 'Admin',
        });
        exportedUrl = res.spreadsheetUrl;
      }

      if (linkedWebhookUrl) {
        await apiFetch('/api/integrations/google-sheet/export-daily', {
          method: 'POST',
          body: JSON.stringify({ dateKey: sheetExportDate, scope: sheetExportScope }),
        });
      }

      await apiFetch(`/api/integrations/${sheetNode.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          connected: true,
          lastSyncAt: new Date().toISOString(),
        }),
      });
      await onRefresh();
      setLastExportedSheetUrl(exportedUrl);

      onNotify(
        language === 'my'
          ? `Google Sheet ထဲသို့ ${dailyExportPreview.dateLabel} စာရင်း Table များ (Order ${dailyExportPreview.totalOrdersCount} ခု · ${dailyExportPreview.netRevenueMmk.toLocaleString()} MMK) မှတ်သားပြီးပါပြီ!`
          : `Exported ${dailyExportPreview.dateLabel} accounting tables (${dailyExportPreview.totalOrdersCount} orders · ${dailyExportPreview.netRevenueMmk.toLocaleString()} MMK) to Google Sheet!`,
        'success'
      );
    } catch (err: any) {
      onNotify(err?.message || 'Failed to export daily ledger to Google Sheet', 'error');
    } finally {
      setSheetExporting(false);
    }
  };

  const handleUpdatePaymentSettings = async (patch: Partial<PaymentConfig>) => {
    setSavingPaymentSettings(true);
    try {
      await apiFetch('/api/payments/settings', {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
      await onRefresh();
      onNotify(language === 'my' ? 'ငွေပေးချေမှု စည်းကမ်းချက် သိမ်းဆည်းပြီးပါပြီ' : 'Payment settings saved', 'success');
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setSavingPaymentSettings(false);
    }
  };

  const openAddPaymentMethod = () => {
    setEditingPaymentMethod(null);
    setPaymentForm({
      bankName: '',
      accountName: '',
      phoneNumber: '',
      notes: '',
      qrCodeUrl: '',
      active: true,
    });
    setPaymentModalOpen(true);
  };

  const openEditPaymentMethod = (method: PaymentMethodItem) => {
    setEditingPaymentMethod(method);
    setPaymentForm({
      bankName: method.bankName,
      accountName: method.accountName,
      phoneNumber: method.phoneNumber,
      notes: method.notes,
      qrCodeUrl: method.qrCodeUrl,
      active: method.active,
    });
    setPaymentModalOpen(true);
  };

  const handleQrFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToJpegDataUrl(file, 720, 0.84);
      setPaymentForm((prev) => ({ ...prev, qrCodeUrl: compressed }));
    } catch (err: any) {
      onNotify(err?.message || 'Could not process QR code image', 'error');
    }
  };

  const handleSavePaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPaymentMethod(true);
    try {
      if (editingPaymentMethod) {
        await apiFetch(`/api/payments/methods/${editingPaymentMethod.id}`, {
          method: 'PUT',
          body: JSON.stringify(paymentForm),
        });
        onNotify(language === 'my' ? `${paymentForm.bankName} ပြင်ဆင်ပြီးပါပြီ` : `Updated ${paymentForm.bankName}`, 'success');
      } else {
        await apiFetch('/api/payments/methods', {
          method: 'POST',
          body: JSON.stringify(paymentForm),
        });
        onNotify(language === 'my' ? `${paymentForm.bankName} ထည့်သွင်းပြီးပါပြီ` : `Added ${paymentForm.bankName}`, 'success');
      }
      await onRefresh();
      setPaymentModalOpen(false);
    } catch (err: any) {
      onNotify(err.message, 'error');
    } finally {
      setSavingPaymentMethod(false);
    }
  };

  const handleTogglePaymentMethodActive = async (method: PaymentMethodItem) => {
    try {
      await apiFetch(`/api/payments/methods/${method.id}`, {
        method: 'PUT',
        body: JSON.stringify({ active: !method.active }),
      });
      await onRefresh();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const openEditCustomer = (c: CustomerLedgerRow) => {
    setEditingCustomer(c);
    setEditCustName(c.name);
    setEditCustLoc(c.location);
    setEditCustTier(c.accountTier);
  };

  const handleSaveCustomerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    try {
      await apiFetch(`/api/users/${editingCustomer.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editCustName,
          location: editCustLoc,
          accountTier: editCustTier,
        }),
      });
      await onRefresh();
      setEditingCustomer(null);
      onNotify('Customer account updated', 'success');
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleToggleVipQuick = async (c: CustomerLedgerRow) => {
    const nextTier = c.accountTier === 'vip_coupon' ? 'standard' : 'vip_coupon';
    try {
      await apiFetch(`/api/users/${c.id}`, {
        method: 'PUT',
        body: JSON.stringify({ accountTier: nextTier }),
      });
      await onRefresh();
      onNotify(
        `${c.name} is now ${nextTier === 'vip_coupon' ? 'VIP Coupon Account' : 'Standard Account'}`,
        'success'
      );
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleResetCustomerPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    try {
      await apiFetch(`/api/users/${passwordTarget.id}/password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: newCustomerPassword }),
      });
      setPasswordTarget(null);
      setNewCustomerPassword('');
      onNotify(`Password updated for ${passwordTarget.name}`, 'success');
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const executeConfirmedDelete = async () => {
    if (!deleteConfirm) return;
    try {
      const endpoint =
        deleteConfirm.type === 'user'
          ? `/api/users/${deleteConfirm.id}`
          : deleteConfirm.type === 'menu'
            ? `/api/menu/${deleteConfirm.id}`
            : deleteConfirm.type === 'payment_method'
              ? `/api/payments/methods/${deleteConfirm.id}`
              : `/api/coupons/${deleteConfirm.id}`;
      await apiFetch(endpoint, { method: 'DELETE' });
      await onRefresh();
      onNotify(`Deleted ${deleteConfirm.label}`, 'success');
      setDeleteConfirm(null);
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const openAddDish = (defaultCategory: MenuCategory = 'traditional') => {
    setEditingDish(null);
    setDishForm({
      nameEn: '',
      nameMy: '',
      descriptionEn: '',
      descriptionMy: '',
      category: defaultCategory,
      priceMmk: 7500,
      imageUrl: DISH_IMAGE_PRESETS[0].url,
      spiceLevel: 'mild',
      isSignature: false,
      available: true,
    });
    setMenuModalOpen(true);
  };

  const openEditDish = (item: MenuItem) => {
    setEditingDish(item);
    setDishForm({
      nameEn: item.nameEn,
      nameMy: item.nameMy,
      descriptionEn: item.descriptionEn,
      descriptionMy: item.descriptionMy,
      category: item.category,
      priceMmk: item.priceMmk,
      imageUrl: item.imageUrl,
      spiceLevel: item.spiceLevel,
      isSignature: item.isSignature,
      available: item.available,
    });
    setMenuModalOpen(true);
  };

  const handleSaveDish = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingDish) {
        await apiFetch(`/api/menu/${editingDish.id}`, {
          method: 'PUT',
          body: JSON.stringify(dishForm),
        });
        onNotify(`Updated ${dishForm.nameEn}`, 'success');
      } else {
        await apiFetch('/api/menu', {
          method: 'POST',
          body: JSON.stringify(dishForm),
        });
        onNotify(`Added ${dishForm.nameEn} to menu`, 'success');
      }
      await onRefresh();
      setMenuModalOpen(false);
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleToggleDishAvailability = async (item: MenuItem) => {
    try {
      await apiFetch(`/api/menu/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({ available: !item.available }),
      });
      await onRefresh();
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/coupons', {
        method: 'POST',
        body: JSON.stringify(couponForm),
      });
      setCouponForm({
        code: '',
        titleEn: '',
        titleMy: '',
        discountType: 'percent',
        discountValue: 15,
        minSpend: 10000,
        vipOnly: false,
      });
      await onRefresh();
      onNotify('Coupon created!', 'success');
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const handleToggleCoupon = async (c: Coupon) => {
    try {
      await apiFetch(`/api/coupons/${c.id}`, {
        method: 'PUT',
        body: JSON.stringify({ active: !c.active }),
      });
      await onRefresh();
    } catch (err: any) {
      onNotify(err.message, 'error');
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
    try {
      await apiFetch('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(normalizedPatch),
      });
      await onRefresh();
      onNotify(language === 'my' ? 'ဆက်တင် ပြောင်းလဲပြီးပါပြီ' : 'Settings saved', 'success');
    } catch (err: any) {
      onNotify(err.message, 'error');
    }
  };

  const sendAiPrompt = async (customPrompt?: string) => {
    const text = (customPrompt ?? aiPrompt).trim();
    if (!text || aiLoading) return;
    if (!customPrompt) setAiPrompt('');

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setAiMessages((prev) => [...prev, { role: 'user', text, time: nowTime }]);
    setAiLoading(true);

    try {
      const res = await apiFetch<{ reply: string }>('/api/ai/assistant', {
        method: 'POST',
        body: JSON.stringify({ prompt: text, language }),
      });
      setAiMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.reply,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err: any) {
      setAiMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Error: ${err.message}`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setAiLoading(false);
    }
  };

  // --- SVG Chart Calculations ---
  const trendData = analytics?.dailyTrend || [];
  const maxTrendRev = Math.max(1, ...trendData.map((d) => d.revenue));
  const totalOrderTypeCount =
    (analytics?.couponOrdersCount || 0) + (analytics?.regularOrdersCount || 0);
  const couponSharePct =
    totalOrderTypeCount > 0
      ? Math.round(((analytics?.couponOrdersCount || 0) / totalOrderTypeCount) * 100)
      : 0;
  const regularSharePct = totalOrderTypeCount > 0 ? 100 - couponSharePct : 0;

  const statusTextStyle = (status: OrderStatus) => {
    switch (status) {
      case 'approved':
        return 'text-[var(--app-accent-text)]';
      case 'preparing':
        return 'text-[var(--app-magenta-text)]';
      case 'delivered':
        return 'text-emerald-500';
      case 'cancelled':
      case 'rejected':
        return 'text-rose-500';
      default:
        return 'text-[var(--app-magenta-text)]';
    }
  };

  const handleAddGuideButton = () => {
    const newBtn: UserGuideButton = {
      id: `UGB-${Date.now().toString(36).toUpperCase()}`,
      labelEn: '',
      labelMy: '',
      answerEn: '',
      answerMy: '',
      active: true,
    };
    setGuideDraft((prev) => ({
      ...prev,
      buttons: [...prev.buttons, newBtn],
    }));
  };

  const handleUpdateGuideButton = (id: string, patch: Partial<UserGuideButton>) => {
    setGuideDraft((prev) => ({
      ...prev,
      buttons: prev.buttons.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  };

  const handleMoveGuideButton = (idx: number, dir: -1 | 1) => {
    setGuideDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.buttons.length) return prev;
      const copy = [...prev.buttons];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return { ...prev, buttons: copy };
    });
  };

  const handleDeleteGuideButton = (id: string) => {
    setGuideDraft((prev) => ({
      ...prev,
      buttons: prev.buttons.filter((b) => b.id !== id),
    }));
  };

  const handleSaveUserGuide = async () => {
    setSavingGuide(true);
    try {
      const saved = await apiFetch<UserGuideConfig>('/api/admin/user-guide', {
        method: 'PUT',
        body: JSON.stringify(guideDraft),
      });
      setGuideDraft(saved);
      await onRefresh();
      onNotify(
        language === 'my'
          ? 'Customer User Guide Bot ကို သိမ်းဆည်းပြီးပါပြီ'
          : 'User Guide Bot configuration saved!',
        'success'
      );
    } catch (err: any) {
      onNotify(err.message || 'Failed to save User Guide', 'error');
    } finally {
      setSavingGuide(false);
    }
  };

  const tabHeading: Record<AdminTab, string> = {
    overview: t(language, 'navOverview'),
    orders: t(language, 'navOrders'),
    customers: t(language, 'navCustomers'),
    payments: t(language, 'navPayments'),
    menu: t(language, 'navMenu'),
    coupons: t(language, 'navCoupons'),
    ai_agent: t(language, 'navAiAgent'),
    user_guide: t(language, 'navUserGuide'),
    settings: t(language, 'navSettings'),
  };

  return (
    <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pr-4 sm:pr-20">
      {/* Top Contextual Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 pb-5 mb-6 border-b border-[var(--app-glass-border)]">
        <div className="flex items-center gap-3 min-w-0">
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
              <span>{settings.restaurantNameEn}</span>
              <span aria-hidden="true"> · </span>
              <span>Admin Operations</span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {tabHeading[activeTab]}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pr-14">
          <RippleButton
            variant="success"
            onClick={() => openDailySheetExportModal()}
            className="px-3 py-2 text-xs font-semibold"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>{language === 'my' ? 'နေ့စဉ်စာရင်းထုတ်မည်' : 'Export Daily Sheet'}</span>
          </RippleButton>
          <RippleButton
            variant="danger"
            onClick={() => setResetConfirmOpen(true)}
            className="px-3 py-2 text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{language === 'my' ? 'စာရင်းအသစ်စမည်' : 'Restart Daily'}</span>
          </RippleButton>
          <RippleButton
            variant="secondary"
            onClick={() => handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
            className="px-3 py-2 text-xs"
          >
            {settings.theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-[var(--app-magenta-text)]" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-[var(--app-text)]" />
            )}
            <span>{settings.theme === 'dark' ? 'Light' : 'Dark'}</span>
          </RippleButton>
          <RippleButton
            variant="secondary"
            onClick={() => handleUpdateSettings({ language: language === 'en' ? 'my' : 'en' })}
            className="px-3 py-2 text-xs"
          >
            <span>{language === 'en' ? 'မြန်မာ' : 'EN'}</span>
          </RippleButton>
        </div>
      </header>

      {/* ==================== TAB 1: OVERVIEW & VISUALIZATIONS ==================== */}
      {activeTab === 'overview' && analytics && (
        <div className="space-y-6">
          {/* KPI Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="p-5 rounded-xl glass-panel">
              <div className="text-xs text-[var(--app-text-muted)]">
                {t(language, 'totalRevenue')}
              </div>
              <div className="font-mono-tabular text-2xl font-bold mt-2 text-[var(--app-text)]">
                {analytics.totalRevenue.toLocaleString()} MMK
              </div>
              <div
                className={`text-xs mt-2 ${
                  analytics.totalOrders > 0
                    ? 'text-emerald-500'
                    : 'text-[var(--app-text-muted)]'
                }`}
              >
                {analytics.totalOrders > 0
                  ? `${analytics.approvedOrders} ${language === 'my' ? 'အော်ဒါအောင်မြင်ပြီး' : 'approved / completed'}`
                  : language === 'my'
                    ? 'အော်ဒါမရှိသေးပါ · စောင့်ဆိုင်းနေသည်'
                    : '0 orders yet · awaiting orders'}
              </div>
            </div>

            <div className="p-5 rounded-xl glass-panel">
              <div className="text-xs text-[var(--app-text-muted)]">
                {t(language, 'todayRevenue')}
              </div>
              <div className="font-mono-tabular text-2xl font-bold mt-2 text-[var(--app-accent-text)]">
                {analytics.todayRevenue.toLocaleString()} MMK
              </div>
              <div className="text-xs text-[var(--app-text-muted)] mt-2">
                {analytics.todayOrders} {language === 'my' ? 'ယနေ့အော်ဒါ' : 'orders today'} ·{' '}
                {analytics.uniqueDailyBuyers} {language === 'my' ? 'ဝယ်ယူသူ' : 'daily buyers'}
              </div>
            </div>

            <div className="p-5 rounded-xl glass-panel">
              <div className="text-xs text-[var(--app-text-muted)]">
                {t(language, 'couponVsRegular')}
              </div>
              <div className="font-mono-tabular text-2xl font-bold mt-2">
                {analytics.couponOrdersCount} / {analytics.regularOrdersCount}
              </div>
              <div className="text-xs text-[var(--app-magenta-text)] mt-2">
                {analytics.totalDiscountGiven > 0 ? `-${analytics.totalDiscountGiven.toLocaleString()}` : '0'} MMK{' '}
                {language === 'my' ? 'ကူပွန်လျှော့ဈေး' : 'coupon savings'}
              </div>
            </div>

            <div className="p-5 rounded-xl glass-panel">
              <div className="text-xs text-[var(--app-text-muted)]">
                {t(language, 'pendingApproval')}
              </div>
              <div className="font-mono-tabular text-2xl font-bold mt-2 text-[var(--app-magenta-text)]">
                {analytics.pendingOrders}
              </div>
              <div className="text-xs text-[var(--app-text-muted)] mt-2">
                {menu.length} {language === 'my' ? 'မီနူးဟင်းပွဲများ' : 'active menu dishes'}
              </div>
            </div>
          </div>

          {/* Visualizations Row: 7-Day Revenue SVG Chart + Coupon vs Regular Split */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 p-5 rounded-xl glass-panel">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-display font-bold text-lg flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[var(--app-accent)]" />
                    <span>
                      {language === 'my'
                        ? '၇ ရက်အတွင်း ဝင်ငွေနှင့် အော်ဒါဂရပ်'
                        : '7-Day Revenue & Order Volume'}
                    </span>
                  </h2>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    {analytics.totalOrders === 0
                      ? language === 'my'
                        ? 'Customer မှ အော်ဒါတင်ပြီးသည်နှင့် ဂရပ်အလိုအလျောက် တက်လာပါမည်'
                        : 'No orders yet — bars update live when customers place orders'
                      : 'Hover bars for daily coupon vs total breakdown'}
                  </p>
                </div>
                {hoveredDayIdx !== null && trendData[hoveredDayIdx] && (
                  <div className="text-right font-mono-tabular text-xs">
                    <div className="font-semibold text-[var(--app-accent-text)]">
                      {trendData[hoveredDayIdx].label} ·{' '}
                      {trendData[hoveredDayIdx].revenue.toLocaleString()} MMK
                    </div>
                    <div className="text-[var(--app-text-muted)]">
                      {trendData[hoveredDayIdx].orders} orders ({trendData[hoveredDayIdx].couponOrders}{' '}
                      coupon)
                    </div>
                  </div>
                )}
              </div>

              <div className="h-56 flex items-end gap-3 pt-4 pb-2 border-b border-[var(--app-glass-border)]">
                {trendData.map((day, idx) => {
                  const pct =
                    day.revenue > 0
                      ? Math.max(6, Math.round((day.revenue / maxTrendRev) * 100))
                      : 0;
                  const isHovered = hoveredDayIdx === idx;
                  return (
                    <div
                      key={day.date}
                      onMouseEnter={() => setHoveredDayIdx(idx)}
                      onMouseLeave={() => setHoveredDayIdx(null)}
                      className="flex-1 flex flex-col items-center justify-end h-full gap-2 cursor-pointer"
                    >
                      <div className="w-full flex-1 flex items-end justify-center">
                        {pct > 0 ? (
                          <div
                            className={`w-full max-w-[44px] rounded-t-lg transition-all duration-200 border border-[var(--app-glass-border)] ${
                              isHovered ? 'brightness-110 shadow-md' : 'opacity-90'
                            }`}
                            style={{
                              height: `${pct}%`,
                              background: isHovered
                                ? 'var(--app-magenta)'
                                : 'linear-gradient(180deg, var(--app-accent), var(--app-magenta))',
                            }}
                          />
                        ) : (
                          <div className="w-full max-w-[44px] h-[2px] rounded-full bg-[var(--app-glass-border)]" />
                        )}
                      </div>
                      <span className="text-[11px] font-mono-tabular text-[var(--app-text-muted)] whitespace-nowrap">
                        {day.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Coupon vs Regular & Location Distribution */}
            <div className="p-5 rounded-xl glass-panel flex flex-col justify-between gap-5">
              <div>
                <h2 className="font-display font-bold text-lg">
                  {language === 'my' ? 'ကူပွန်နှင့် ရိုးရိုးဝယ်ယူမှု အချိုး' : 'Coupon vs Regular Split'}
                </h2>
                <div className="mt-4 flex items-center justify-between text-xs font-mono-tabular">
                  <span className="text-[var(--app-magenta-text)] font-semibold">
                    Coupon ({couponSharePct}%)
                  </span>
                  <span className="text-[var(--app-accent-text)] font-semibold">
                    Regular ({regularSharePct}%)
                  </span>
                </div>
                <div
                  className={`w-full h-3 rounded-full overflow-hidden mt-2 flex ${
                    totalOrderTypeCount > 0
                      ? 'bg-[var(--app-accent-soft)]'
                      : 'bg-[var(--app-glass-border)]'
                  }`}
                >
                  {totalOrderTypeCount > 0 && (
                    <div
                      className="h-full bg-[var(--app-magenta)] transition-all duration-300"
                      style={{ width: `${couponSharePct}%` }}
                    />
                  )}
                </div>
              </div>

              <div className="border-t border-[var(--app-glass-border)] pt-4">
                <h3 className="text-xs font-semibold text-[var(--app-text-muted)] mb-3">
                  {language === 'my' ? 'မြို့နယ်အလိုက် ရောင်းအား' : 'Top Delivery Locations'}
                </h3>
                {analytics.locationBreakdown.length === 0 ? (
                  <p className="text-xs text-[var(--app-text-muted)]">
                    {language === 'my'
                      ? 'အော်ဒါများ တက်လာပါက မြို့နယ်အလိုက် စာရင်းပေါ်လာပါမည်။'
                      : 'No customer orders placed yet.'}
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {analytics.locationBreakdown.slice(0, 4).map((loc) => (
                      <div key={loc.location} className="flex items-center justify-between text-xs">
                        <span className="truncate pr-2 text-[var(--app-text)]">
                          {loc.location}
                        </span>
                        <span className="font-mono-tabular font-semibold shrink-0">
                          {loc.revenue.toLocaleString()} MMK ({loc.orders})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Top-Selling Dishes */}
          <div className="p-5 rounded-xl glass-panel">
            <h2 className="font-display font-bold text-lg mb-4">
              {language === 'my' ? 'ရောင်းအားအကောင်းဆုံး ဟင်းပွဲများ' : 'Top Revenue Dishes'}
            </h2>
            {analytics.topDishes.length === 0 ? (
              <p className="text-xs text-[var(--app-text-muted)] py-3">
                {language === 'my'
                  ? 'Customer များ မှာယူပြီးသည်နှင့် ရောင်းအားအကောင်းဆုံး ဟင်းပွဲစာရင်း ပေါ်လာပါမည်။'
                  : 'No dishes ordered yet — top-selling dishes will appear here once customers place orders.'}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {analytics.topDishes.map((dish) => {
                  const maxDishRev = Math.max(1, analytics.topDishes[0]?.revenue || 1);
                  const barPct = Math.round((dish.revenue / maxDishRev) * 100);
                  return (
                    <div key={dish.menuItemId} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-medium truncate pr-2">
                          {language === 'my' ? dish.nameMy : dish.nameEn}
                        </span>
                        <span className="font-mono-tabular text-xs text-[var(--app-text-muted)] shrink-0">
                          {dish.quantity} sold · {dish.revenue.toLocaleString()} MMK
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--app-glass-border)] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${barPct}%`,
                            background: 'linear-gradient(90deg, var(--app-magenta), var(--app-accent))',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: ORDERS QUEUE (PAID vs UNPAID + APPROVE / REJECT) ==================== */}
      {activeTab === 'orders' && (
        <div className="space-y-5">
          {/* Paid vs Unpaid Customer Order Split Tabs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setOrderPaymentFilter('all')}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer glass-panel ${
                orderPaymentFilter === 'all'
                  ? 'ring-2 ring-[var(--app-accent)] border-[var(--app-accent-border)]'
                  : 'hover:border-[var(--app-accent-border)]'
              }`}
            >
              <div className="text-xs text-[var(--app-text-muted)]">
                {language === 'my' ? 'အော်ဒါစာရင်း အားလုံး' : 'All Customer Orders'}
              </div>
              <div className="font-mono-tabular text-xl font-bold mt-1">{orders.length}</div>
            </button>

            <button
              type="button"
              onClick={() => setOrderPaymentFilter('unpaid')}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer glass-panel ${
                orderPaymentFilter === 'unpaid'
                  ? 'ring-2 ring-[var(--app-magenta)] border-[var(--app-magenta-border)]'
                  : 'hover:border-[var(--app-magenta-border)]'
              }`}
            >
              <div className="text-xs font-semibold text-[var(--app-magenta-text)]">
                {language === 'my' ? 'ငွေမရှင်းရသေးသော Customer များ' : 'Unpaid Customers'}
              </div>
              <div className="flex items-baseline justify-between mt-1">
                <span className="font-mono-tabular text-xl font-bold text-[var(--app-magenta-text)]">
                  {unpaidOrdersCount}
                </span>
                <span className="text-[11px] text-[var(--app-text-muted)]">
                  {language === 'my' ? 'ငွေချေရန် ကျန်ရှိ' : 'Awaiting Payment'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setOrderPaymentFilter('paid')}
              className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer glass-panel ${
                orderPaymentFilter === 'paid'
                  ? 'ring-2 ring-emerald-500 border-emerald-500'
                  : 'hover:border-emerald-500/40'
              }`}
            >
              <div className="text-xs font-semibold text-emerald-500">
                {language === 'my' ? 'ငွေရှင်းပြီးသား Customer များ' : 'Paid Customers'}
              </div>
              <div className="flex items-baseline justify-between mt-1">
                <span className="font-mono-tabular text-xl font-bold text-emerald-500">
                  {paidOrdersCount}
                </span>
                <span className="text-[11px] text-[var(--app-text-muted)]">
                  {language === 'my' ? 'အလိုအလျောက် စာရင်းသွင်းပြီး' : 'Auto-Recorded'}
                </span>
              </div>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg glass-surface-sub">
              {(
                ['all', 'pending', 'approved', 'preparing', 'delivered', 'cancelled', 'rejected'] as const
              ).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize cursor-pointer transition-colors ${
                      orderStatusFilter === st
                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-border)] shadow-xs'
                        : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 rounded-lg glass-surface-sub">
                {(['all', 'coupon', 'regular'] as const).map((pt) => (
                  <button
                    key={pt}
                    type="button"
                    onClick={() => setOrderPricingFilter(pt)}
                    className={`px-2.5 py-1 rounded text-xs font-medium capitalize cursor-pointer ${
                      orderPricingFilter === pt
                        ? 'bg-[var(--app-magenta-soft)] text-[var(--app-magenta-text)] border border-[var(--app-magenta-border)]'
                        : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                    }`}
                  >
                    {pt === 'all' ? 'All Pricing' : pt === 'coupon' ? 'Coupon Only' : 'Regular Only'}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  placeholder="Order ID, name, location..."
                  className="pl-8 pr-3 py-1.5 rounded-lg glass-input text-xs outline-none"
                />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {filteredOrders.length === 0 ? (
              <div className="p-10 text-center rounded-xl glass-panel text-sm text-[var(--app-text-muted)]">
                {orderPaymentFilter === 'paid'
                  ? language === 'my'
                    ? 'ငွေရှင်းပြီးသား Customer အော်ဒါ မရှိသေးပါ။'
                    : 'No paid orders recorded yet.'
                  : orderPaymentFilter === 'unpaid'
                    ? language === 'my'
                      ? 'ငွေမရှင်းရသေးသော Customer အော်ဒါ မရှိသေးပါ။'
                      : 'No unpaid customer orders right now.'
                    : 'No matching orders found.'}
              </div>
            ) : (
              filteredOrders.map((order) => {
                const isPaid = order.paymentStatus === 'paid';
                return (
                  <div
                    key={order.id}
                    className={`p-5 rounded-xl glass-panel transition-colors ${
                      isPaid
                        ? 'border-emerald-500/45'
                        : order.pricingType === 'coupon'
                          ? 'border-[var(--app-magenta-border)]'
                          : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono-tabular font-bold text-sm text-[var(--app-accent-text)]">
                            {order.id}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-sm">{order.userName}</span>
                          {order.userTier === 'vip_coupon' && (
                            <span className="inline-flex items-center gap-1 text-[var(--app-magenta-text)] font-semibold">
                              <Crown className="w-3.5 h-3.5" />
                              VIP
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--app-text-muted)]">
                            {order.userLocation}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular text-[var(--app-text-muted)]">
                            {new Date(order.createdAt).toLocaleString()}
                          </span>
                        </div>

                        {/* Clear Coupon vs Regular + Payment Status Indicator */}
                        <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                          {order.pricingType === 'coupon' ? (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--app-magenta-text)]">
                              <Tag className="w-3.5 h-3.5" />
                              {t(language, 'couponApplied')}: {order.couponCode} (-
                              {order.discountAmount.toLocaleString()} MMK)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-[var(--app-text-muted)] font-medium">
                              {t(language, 'regularPrice')}
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className={`font-semibold uppercase ${statusTextStyle(order.status)}`}>
                            {order.status}
                          </span>
                          <span aria-hidden="true">·</span>
                          {isPaid ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-500 font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>
                                {language === 'my' ? 'ငွေရှင်းပြီး' : 'PAID'}
                                {order.paymentMethodName ? ` · ${order.paymentMethodName}` : ''}
                              </span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--app-magenta-soft)] border border-[var(--app-magenta-border)] text-[var(--app-magenta-text)] font-semibold">
                              <Banknote className="w-3.5 h-3.5" />
                              <span>{language === 'my' ? 'ငွေမရှင်းရသေး' : 'UNPAID'}</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-right font-mono-tabular">
                        {order.discountAmount > 0 && (
                          <div className="text-xs line-through text-[var(--app-text-muted)]">
                            {order.subtotal.toLocaleString()} MMK
                          </div>
                        )}
                        <div className="text-lg font-bold text-[var(--app-text)]">
                          {order.totalPrice.toLocaleString()} MMK
                        </div>
                        <div className="text-xs text-[var(--app-text-muted)]">{order.totalQuantity} items</div>
                      </div>
                    </div>

                    {/* Customer Payment Details Strip when Paid */}
                    {isPaid && (order.paymentReference || order.paymentProofUrl || order.paidAt) && (
                      <div className="mt-3 p-3 rounded-lg bg-emerald-500/8 border border-emerald-500/25 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="space-y-0.5">
                          <div className="font-semibold text-emerald-500">
                            {order.paymentMethodName || 'Payment Confirmed'}
                            {order.paidAt && (
                              <span className="font-mono-tabular font-normal text-[var(--app-text-muted)] ml-2">
                                ({new Date(order.paidAt).toLocaleString()})
                              </span>
                            )}
                          </div>
                          {order.paymentReference && (
                            <div className="text-[var(--app-text)] font-mono-tabular">
                              Ref / Note: {order.paymentReference}
                            </div>
                          )}
                        </div>
                        {order.paymentProofUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewImageModal({
                                title: `${order.id} — Payment Receipt (${order.userName})`,
                                url: order.paymentProofUrl!,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg glass-surface-sub border-emerald-500/40 text-emerald-500 font-semibold hover:bg-emerald-500/10 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>{language === 'my' ? 'ငွေလွှဲပြေစာကြည့်မည်' : 'View Receipt'}</span>
                          </button>
                        )}
                      </div>
                    )}

                    {/* Customer Cancellation Reason Strip */}
                    {order.status === 'cancelled' && (
                      <div className="mt-3 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs space-y-1">
                        <div className="font-semibold text-rose-500 flex items-center gap-1.5">
                          <XCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {language === 'my'
                              ? 'Customer မှ အော်ဒါ Cancel လုပ်ထားပါသည်'
                              : 'Customer Cancelled This Order'}
                            {order.cancelledAt && (
                              <span className="font-mono-tabular font-normal text-[var(--app-text-muted)] ml-2">
                                ({new Date(order.cancelledAt).toLocaleString()})
                              </span>
                            )}
                          </span>
                        </div>
                        {order.cancelReason && (
                          <div className="text-[var(--app-text)]">
                            <span className="font-semibold text-rose-500">
                              {language === 'my' ? 'အကြောင်းပြချက်: ' : 'Reason: '}
                            </span>
                            {order.cancelReason}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Order Items */}
                    <div className="mt-3 pt-3 border-t border-[var(--app-glass-border)] flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-[var(--app-text)] space-y-1">
                        {order.items.map((item, idx) => (
                          <div key={idx}>
                            <span>
                              {language === 'my' ? item.nameMy : item.nameEn} × {item.quantity}
                            </span>
                            <span className="font-mono-tabular text-[var(--app-text-muted)] ml-2">
                              ({item.lineTotal.toLocaleString()} MMK)
                            </span>
                          </div>
                        ))}
                        {order.notes && (
                          <div className="text-[var(--app-magenta-text)] pt-1">
                            Note: {order.notes}
                          </div>
                        )}
                      </div>

                      {/* Approve / Reject / Fulfillment / Payment Toggle Actions */}
                      <div className="flex flex-wrap items-center gap-2">
                        {order.status !== 'rejected' && order.status !== 'cancelled' && (
                          <RippleButton
                            variant={isPaid ? 'secondary' : 'success'}
                            disabled={updatingOrderId === order.id}
                            onClick={() => handleToggleOrderPayment(order)}
                            className="px-3 py-1.5 text-xs"
                          >
                            <CreditCard className="w-3.5 h-3.5" />
                            <span>
                              {isPaid
                                ? language === 'my'
                                  ? 'ငွေမရှင်းသေးပြောင်းမည်'
                                  : 'Mark Unpaid'
                                : language === 'my'
                                  ? 'ငွေရှင်းပြီးမှတ်မည်'
                                  : 'Mark Paid'}
                            </span>
                          </RippleButton>
                        )}

                        {order.status === 'pending' && (
                          <>
                            <RippleButton
                              variant="success"
                              disabled={updatingOrderId === order.id}
                              onClick={() => handleOrderStatus(order.id, 'approved')}
                              className="px-3.5 py-1.5 text-xs"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{t(language, 'approveOrder')}</span>
                            </RippleButton>
                            <RippleButton
                              variant="danger"
                              disabled={updatingOrderId === order.id}
                              onClick={() => handleOrderStatus(order.id, 'rejected')}
                              className="px-3.5 py-1.5 text-xs"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>{t(language, 'rejectOrder')}</span>
                            </RippleButton>
                          </>
                        )}
                        {order.status === 'approved' && (
                          <RippleButton
                            variant="primary"
                            disabled={updatingOrderId === order.id}
                            onClick={() => handleOrderStatus(order.id, 'preparing')}
                            className="px-3.5 py-1.5 text-xs"
                          >
                            <span>{t(language, 'markPreparing')}</span>
                          </RippleButton>
                        )}
                        {(order.status === 'approved' || order.status === 'preparing') && (
                          <RippleButton
                            variant="success"
                            disabled={updatingOrderId === order.id}
                            onClick={() => handleOrderStatus(order.id, 'delivered')}
                            className="px-3.5 py-1.5 text-xs"
                          >
                            <span>{t(language, 'markDelivered')}</span>
                          </RippleButton>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: DAILY BUYERS & CUSTOMER ACCOUNTS ==================== */}
      {activeTab === 'customers' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg glass-surface-sub">
              {(
                [
                  { id: 'all', label: language === 'my' ? 'အကောင့်အားလုံး' : 'All Users' },
                  { id: 'today', label: language === 'my' ? 'နေ့စဉ်ဝယ်ယူသူစာရင်း' : 'Daily Buyers' },
                  { id: 'vip', label: language === 'my' ? 'VIP ကူပွန်အကောင့်' : 'VIP Coupon' },
                  { id: 'standard', label: language === 'my' ? 'သာမန်အကောင့်' : 'Standard' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCustomerFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                    customerFilter === tab.id
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-border)] shadow-xs'
                      : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {customerFilter === 'today' && (
                <>
                  <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg glass-input">
                    <Calendar className="w-3.5 h-3.5 text-[var(--app-accent-text)]" />
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="bg-transparent text-xs font-mono-tabular outline-none"
                    />
                  </div>
                  <RippleButton
                    variant="success"
                    onClick={() => openDailySheetExportModal(selectedDate)}
                    className="px-3 py-1.5 text-xs font-semibold"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>
                      {language === 'my' ? 'Google Sheet ထုတ်မည်' : 'Export Date to Sheet'}
                    </span>
                  </RippleButton>
                </>
              )}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="ID, name, location..."
                  className="pl-8 pr-3 py-1.5 rounded-lg glass-input text-xs outline-none"
                />
              </div>
            </div>
          </div>

          {/* Customer Ledger Table */}
          <div className="rounded-xl glass-panel overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[820px]">
              <thead>
                <tr className="border-b border-[var(--app-glass-border)] text-xs text-[var(--app-text-muted)]">
                  <th className="py-3 px-4 font-semibold">User ID</th>
                  <th className="py-3 px-4 font-semibold">Name & Account Tier</th>
                  <th className="py-3 px-4 font-semibold">Location</th>
                  <th className="py-3 px-4 font-semibold text-right">Orders</th>
                  <th className="py-3 px-4 font-semibold text-right">Qty</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Price</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--app-glass-border)] text-sm">
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-4 text-center text-xs text-[var(--app-text-muted)]">
                      {language === 'my'
                        ? 'Customer အကောင့်သစ်များ Gmail ဖြင့် ဝင်ရောက်မှာယူပြီးပါက ဤနေရာတွင် ပေါ်လာပါမည်။'
                        : 'No customer accounts yet — customers who verify via Gmail and place orders will appear here.'}
                    </td>
                  </tr>
                ) : (
                  filteredCustomers.map((c) => {
                    const isVip = c.accountTier === 'vip_coupon';
                    const isMaster = c.role === 'admin';
                  return (
                    <tr
                      key={c.id}
                      className={`hover:bg-[var(--app-glass-hover)] transition-colors ${
                        isVip && !isMaster ? 'bg-[var(--app-magenta-soft)]' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-mono-tabular text-xs text-[var(--app-accent-text)] font-semibold">
                        {c.id}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          {isVip ? (
                            <Crown className="w-4 h-4 text-[var(--app-magenta-text)] shrink-0" />
                          ) : (
                            <UserIcon className="w-4 h-4 text-[var(--app-text-muted)] shrink-0" />
                          )}
                          <div>
                            <div className="font-semibold flex items-center gap-1.5">
                              <span>{c.name}</span>
                              <span
                                className={`text-[11px] font-semibold ${
                                  isMaster
                                    ? 'text-[var(--app-accent-text)]'
                                    : isVip
                                      ? 'text-[var(--app-magenta-text)]'
                                      : 'text-[var(--app-text-muted)]'
                                }`}
                              >
                                · {isMaster ? 'Admin' : isVip ? 'VIP Coupon' : 'Standard'}
                              </span>
                            </div>
                            <div className="text-xs text-[var(--app-text-muted)]">{c.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[var(--app-text)]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[var(--app-text-muted)]" />
                          {c.location}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular">
                        <button
                          type="button"
                          onClick={() => setExpandedCustomer(c)}
                          className="inline-flex items-center gap-1 text-[var(--app-accent-text)] hover:underline cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{c.orderCount}</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular">{c.totalQuantity}</td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold">
                        {c.totalSpent.toLocaleString()} MMK
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {!isMaster && (
                            <RippleButton
                              variant={isVip ? 'vip' : 'secondary'}
                              onClick={() => handleToggleVipQuick(c)}
                              title="Toggle VIP Coupon Account"
                              className="px-2 py-1 text-[11px]"
                            >
                              <Crown className="w-3 h-3" />
                              <span>{isVip ? 'VIP' : 'Set VIP'}</span>
                            </RippleButton>
                          )}
                          <RippleButton
                            variant="secondary"
                            onClick={() => openEditCustomer(c)}
                            title="Edit User"
                            className="px-2 py-1 text-xs"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </RippleButton>
                          <RippleButton
                            variant="secondary"
                            onClick={() => {
                              setPasswordTarget(c);
                              setNewCustomerPassword('');
                            }}
                            title="Change Password"
                            className="px-2 py-1 text-xs"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                          </RippleButton>
                          {!isMaster && (
                            <RippleButton
                              variant="danger"
                              onClick={() =>
                                setDeleteConfirm({
                                  type: 'user',
                                  id: c.id,
                                  label: c.name,
                                })
                              }
                              title="Delete Account"
                              className="px-2 py-1 text-xs"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </RippleButton>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                }))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== TAB 3B: PAYMENTS CONFIGURATION & RECEIVING METHODS ==================== */}
      {activeTab === 'payments' && (
        <div className="space-y-6">
          {/* Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg">
                {language === 'my'
                  ? 'ငွေပေးချေမှု နည်းလမ်းများနှင့် စည်းကမ်းချက်များ'
                  : 'Payment Rules & Receiving Methods'}
              </h2>
              <p className="text-xs text-[var(--app-text-muted)]">
                {language === 'my'
                  ? 'Admin မှ Order Approve လုပ်လိုက်သည်နှင့် Customer ထံသို့ ဤငွေပေးချေမှုနည်းလမ်းများ အလိုအလျောက် ပို့ပေးပါမည်။'
                  : 'Active methods added here are automatically sent to customers once you approve their order.'}
              </p>
            </div>
            <RippleButton
              variant="primary"
              onClick={openAddPaymentMethod}
              className="px-4 py-2.5 text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>{language === 'my' ? '+ ငွေလက်ခံနည်းလမ်း အသစ်ထည့်မည်' : 'Add Payment Method'}</span>
            </RippleButton>
          </div>

          {/* Payment Rules Card: Cash on Delivery + Require Deposit (စရံငွေ) */}
          <div className="p-5 rounded-2xl glass-panel divide-y divide-[var(--app-glass-border)]">
            {/* Row 1: Cash on Delivery */}
            <div className="pb-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-semibold text-sm">
                    {language === 'my' ? 'Cash on Delivery (ပစ္စည်းရောက်မှ ငွေရှင်း)' : 'Cash on Delivery'}
                  </div>
                  <div className="text-xs text-[var(--app-text-muted)] mt-0.5">
                    {language === 'my'
                      ? 'Customer များ ပစ္စည်းလက်ခံရရှိမှ ငွေသားဖြင့် ပေးချေနိုင်ပါသည်'
                      : 'Customers pay in cash when they receive the package'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={paymentConfig.cashOnDelivery}
                disabled={savingPaymentSettings}
                onClick={() =>
                  handleUpdatePaymentSettings({ cashOnDelivery: !paymentConfig.cashOnDelivery })
                }
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                  paymentConfig.cashOnDelivery ? 'bg-emerald-500' : 'bg-[var(--app-glass-border)]'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    paymentConfig.cashOnDelivery ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>

            {/* Row 2: Require Deposit (စရံငွေ) */}
            <div className="pt-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">
                      {language === 'my' ? 'Require Deposit (စရံငွေ)' : 'Require Deposit (စရံငွေ)'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        paymentConfig.requireDeposit
                          ? 'bg-emerald-500/15 text-emerald-500'
                          : 'glass-surface-sub text-[var(--app-text-muted)]'
                      }`}
                    >
                      {paymentConfig.requireDeposit ? 'Active' : 'Off'}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--app-text-muted)] mt-0.5">
                    {language === 'my'
                      ? 'Customer များ ကြိုတင်စရံငွေလွှဲပြီး ငွေလွှဲပြေစာ Screenshot ပူးတွဲပေးပို့ရန် သတ်မှတ်ပါသည်'
                      : 'Customers must transfer a partial deposit upfront and attach payment receipt screenshot'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={paymentConfig.requireDeposit}
                  disabled={savingPaymentSettings}
                  onClick={() =>
                    handleUpdatePaymentSettings({ requireDeposit: !paymentConfig.requireDeposit })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    paymentConfig.requireDeposit ? 'bg-emerald-500' : 'bg-[var(--app-glass-border)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      paymentConfig.requireDeposit ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl glass-input w-56">
                  <span className="text-xs font-semibold text-[var(--app-text-muted)]">MMK</span>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={depositDraft}
                    onChange={(e) => setDepositDraft(Number(e.target.value))}
                    className="w-full bg-transparent text-sm font-mono-tabular outline-none"
                  />
                </div>
                <RippleButton
                  variant="success"
                  disabled={savingPaymentSettings}
                  onClick={() => handleUpdatePaymentSettings({ depositAmount: depositDraft })}
                  className="px-4 py-2 text-xs font-semibold"
                >
                  <span>{language === 'my' ? 'ပမာဏ သိမ်းမည်' : 'Save Amount'}</span>
                </RippleButton>
              </div>
            </div>
          </div>

          {/* Saved Payment Methods List or Empty State */}
          {paymentConfig.methods.length === 0 ? (
            <div className="p-12 rounded-2xl glass-panel flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-14 h-14 rounded-2xl glass-surface-sub flex items-center justify-center text-[var(--app-text-muted)]">
                <CreditCard className="w-7 h-7" />
              </div>
              <div>
                <h3 className="font-display font-bold text-base">
                  {language === 'my' ? 'ငွေလက်ခံနည်းလမ်း မရှိသေးပါ' : 'No payment methods'}
                </h3>
                <p className="text-xs text-[var(--app-text-muted)] mt-1 max-w-sm">
                  {language === 'my'
                    ? 'KBZPay၊ WavePay၊ Bank Account စသည့် ငွေလက်ခံနည်းလမ်းများ ထည့်သွင်းပြီး Customer အော်ဒါများ လက်ခံပါ။'
                    : 'Add your first payment method to start receiving orders.'}
                </p>
              </div>
              <RippleButton
                variant="primary"
                onClick={openAddPaymentMethod}
                className="px-4 py-2 text-xs"
              >
                <Plus className="w-4 h-4" />
                <span>{language === 'my' ? 'Add Payment Method' : 'Add Payment Method'}</span>
              </RippleButton>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {paymentConfig.methods.map((method) => (
                <div
                  key={method.id}
                  className={`p-5 rounded-2xl glass-panel flex flex-col justify-between gap-4 transition-colors ${
                    method.active
                      ? 'border-[var(--app-accent-border)]'
                      : 'opacity-75'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-xl bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] flex items-center justify-center shrink-0">
                        <Wallet className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-display font-bold text-base truncate">
                            {method.bankName}
                          </h3>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              method.active
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : 'glass-surface-sub text-[var(--app-text-muted)]'
                            }`}
                          >
                            {method.active ? 'Active' : 'Paused'}
                          </span>
                        </div>
                        <div className="text-xs text-[var(--app-text)] mt-1">
                          {method.accountName}
                        </div>
                        <div className="font-mono-tabular text-sm font-bold text-[var(--app-accent-text)] mt-0.5">
                          {method.phoneNumber}
                        </div>
                        {method.notes && (
                          <p className="text-xs text-[var(--app-text-muted)] mt-1.5">
                            {method.notes}
                          </p>
                        )}
                      </div>
                    </div>

                    {method.qrCodeUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewImageModal({
                            title: `${method.bankName} — QR Code`,
                            url: method.qrCodeUrl,
                          })
                        }
                        className="w-16 h-16 rounded-xl overflow-hidden border border-[var(--app-glass-border)] bg-white shrink-0 hover:ring-2 hover:ring-[var(--app-accent)] cursor-pointer"
                        title="View QR Code"
                      >
                        <img
                          src={method.qrCodeUrl}
                          alt={`${method.bankName} QR`}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--app-glass-border)]">
                    <button
                      type="button"
                      onClick={() => handleTogglePaymentMethodActive(method)}
                      className="text-xs font-semibold text-[var(--app-text-muted)] hover:text-[var(--app-accent-text)] cursor-pointer"
                    >
                      {method.active
                        ? language === 'my'
                          ? 'ခေတ္တပိတ်မည်'
                          : 'Pause Method'
                        : language === 'my'
                          ? 'ပြန်ဖွင့်မည်'
                          : 'Enable Method'}
                    </button>

                    <div className="flex items-center gap-2">
                      <RippleButton
                        variant="secondary"
                        onClick={() => openEditPaymentMethod(method)}
                        className="px-2.5 py-1.5 text-xs"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </RippleButton>
                      <RippleButton
                        variant="danger"
                        onClick={() =>
                          setDeleteConfirm({
                            type: 'payment_method',
                            id: method.id,
                            label: method.bankName,
                          })
                        }
                        className="px-2.5 py-1.5 text-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </RippleButton>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: MENU STUDIO (CATEGORY-ORGANIZED, ADMIN ONLY) ==================== */}
      {activeTab === 'menu' && (() => {
        const categoriesMeta: Array<{
          id: MenuCategory;
          label: string;
          accent: string;
        }> = [
          { id: 'traditional', label: t(language, 'catTraditional'), accent: 'text-[var(--app-magenta-text)] border-[var(--app-magenta-border)]' },
          { id: 'grill', label: t(language, 'catGrill'), accent: 'text-rose-500 border-rose-500/35' },
          { id: 'sides', label: t(language, 'catSides'), accent: 'text-emerald-500 border-emerald-500/35' },
          { id: 'drinks', label: t(language, 'catDrinks'), accent: 'text-[var(--app-accent-text)] border-[var(--app-accent-border)]' },
        ];

        const renderDishCard = (item: MenuItem) => (
          <div
            key={item.id}
            className="rounded-xl glass-product-card overflow-hidden flex flex-col"
          >
            <div className="relative aspect-[16/10] bg-[#020306] overflow-hidden">
              <img
                src={item.imageUrl}
                alt={item.nameEn}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover transition-opacity ${
                  item.available ? 'opacity-100' : 'opacity-40 grayscale'
                }`}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-[#020306]/75 backdrop-blur-xs text-[11px] font-mono-tabular font-bold text-[#FF9E0D] dark:text-[#FC36BE] border border-white/15">
                {item.priceMmk.toLocaleString()} MMK
              </div>
              <div className="absolute bottom-2.5 left-3 right-3 text-white">
                <div className="text-[11px] uppercase tracking-wider text-[#7CE6FC] flex items-center gap-1.5">
                  <span>{item.spiceLevel}</span>
                  {item.isSignature && <span>· Signature</span>}
                </div>
                <div className="font-semibold text-sm leading-snug line-clamp-1">
                  {language === 'my' ? item.nameMy : item.nameEn}
                </div>
              </div>
            </div>

            <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
              <p className="text-xs text-[var(--app-text-muted)] line-clamp-2">
                {language === 'my' ? item.descriptionMy : item.descriptionEn}
              </p>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--app-glass-border)]">
                <RippleButton
                  variant={item.available ? 'success' : 'secondary'}
                  onClick={() => handleToggleDishAvailability(item)}
                  className="px-2.5 py-1 text-[11px]"
                >
                  {item.available ? 'In Stock' : 'Sold Out'}
                </RippleButton>
                <div className="flex items-center gap-1.5">
                  <RippleButton
                    variant="secondary"
                    onClick={() => openEditDish(item)}
                    className="px-2.5 py-1 text-xs"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </RippleButton>
                  <RippleButton
                    variant="danger"
                    onClick={() =>
                      setDeleteConfirm({ type: 'menu', id: item.id, label: item.nameEn })
                    }
                    className="px-2 py-1 text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </RippleButton>
                </div>
              </div>
            </div>
          </div>
        );

        const showGrouped = menuCategoryFilter === 'all' && !menuSearch.trim();

        return (
          <div className="space-y-6">
            {/* Category Quota Summary Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              {categoriesMeta.map((cat) => {
                const catItems = menu.filter((m) => m.category === cat.id);
                const availCount = catItems.filter((m) => m.available).length;
                const active = menuCategoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      setMenuCategoryFilter(active ? 'all' : cat.id)
                    }
                    className={`p-4 rounded-xl border text-left transition-all cursor-pointer glass-panel ${
                      active
                        ? 'ring-2 ring-[var(--app-accent)] border-[var(--app-accent-border)]'
                        : 'hover:border-[var(--app-accent-border)]'
                    }`}
                  >
                    <div className="text-xs text-[var(--app-text-muted)] truncate">
                      {cat.label}
                    </div>
                    <div className="flex items-baseline justify-between mt-1.5">
                      <span className="font-mono-tabular text-xl font-bold">
                        {catItems.length}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-emerald-500">
                        {availCount} {language === 'my' ? 'ရရှိနိုင်' : 'available'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Filter Tabs & Search */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg glass-surface-sub">
                <button
                  type="button"
                  onClick={() => setMenuCategoryFilter('all')}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                    menuCategoryFilter === 'all'
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-border)] shadow-xs'
                      : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                  }`}
                >
                  {t(language, 'allCategories')} ({menu.length})
                </button>
                {categoriesMeta.map((cat) => {
                  const count = menu.filter((m) => m.category === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setMenuCategoryFilter(cat.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                        menuCategoryFilter === cat.id
                          ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-border)] shadow-xs'
                          : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)]'
                      }`}
                    >
                      {cat.label} ({count})
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--app-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder={language === 'my' ? 'ဟင်းပွဲရှာရန်...' : 'Filter dishes...'}
                    className="pl-8 pr-3 py-1.5 rounded-lg glass-input text-xs outline-none"
                  />
                </div>
                <RippleButton
                  variant="primary"
                  onClick={() =>
                    openAddDish(menuCategoryFilter === 'all' ? 'traditional' : menuCategoryFilter)
                  }
                  className="px-3.5 py-2 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{language === 'my' ? 'ဟင်းပွဲအသစ်ထည့်' : 'Add Dish'}</span>
                </RippleButton>
              </div>
            </div>

            {showGrouped ? (
              <div className="space-y-8">
                {categoriesMeta.map((cat) => {
                  const catItems = menu.filter((m) => m.category === cat.id);
                  return (
                    <section key={cat.id} className="space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-[var(--app-glass-border)]">
                        <div className="flex items-center gap-2.5">
                          <h2 className="font-display font-bold text-lg">{cat.label}</h2>
                          <span className="font-mono-tabular text-xs font-semibold px-2 py-0.5 rounded glass-surface-sub">
                            {catItems.length} {language === 'my' ? 'မျိုး' : 'items'}
                          </span>
                        </div>
                        <RippleButton
                          variant="secondary"
                          onClick={() => openAddDish(cat.id)}
                          className="px-2.5 py-1 text-xs"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{language === 'my' ? 'ထပ်ထည့်' : 'Add'}</span>
                        </RippleButton>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {catItems.map(renderDishCard)}
                      </div>
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredMenu.map(renderDishCard)}
              </div>
            )}
          </div>
        );
      })()}

      {/* ==================== TAB 5: COUPONS & VIP ACCOUNTS ==================== */}
      {activeTab === 'coupons' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 p-5 rounded-xl glass-panel h-fit">
            <h2 className="font-display font-bold text-lg mb-4">
              {language === 'my' ? 'ကူပွန်အသစ် ဖန်တီးရန်' : 'Create Coupon Type'}
            </h2>
            <form onSubmit={handleCreateCoupon} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Coupon Code</label>
                <input
                  type="text"
                  required
                  value={couponForm.code}
                  onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
                  placeholder="SHWEVIP25"
                  className="w-full px-3 py-2 rounded-lg glass-input text-sm font-mono-tabular outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Title (English)</label>
                <input
                  type="text"
                  required
                  value={couponForm.titleEn}
                  onChange={(e) => setCouponForm({ ...couponForm, titleEn: e.target.value })}
                  placeholder="Weekend Charcoal Grill Special"
                  className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Title (Burmese)</label>
                <input
                  type="text"
                  value={couponForm.titleMy}
                  onChange={(e) => setCouponForm({ ...couponForm, titleMy: e.target.value })}
                  placeholder="စနေ/တနင်္ဂနွေ အထူးလျှော့ဈေး"
                  className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">Discount Type</label>
                  <select
                    value={couponForm.discountType}
                    onChange={(e) =>
                      setCouponForm({
                        ...couponForm,
                        discountType: e.target.value as 'percent' | 'fixed',
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="fixed">Fixed (MMK)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Value</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={couponForm.discountValue}
                    onChange={(e) =>
                      setCouponForm({ ...couponForm, discountValue: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-lg glass-input text-sm font-mono-tabular outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Minimum Spend (MMK)</label>
                <input
                  type="number"
                  min={0}
                  value={couponForm.minSpend}
                  onChange={(e) =>
                    setCouponForm({ ...couponForm, minSpend: Number(e.target.value) })
                  }
                  className="w-full px-3 py-2 rounded-lg glass-input text-sm font-mono-tabular outline-none"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={couponForm.vipOnly}
                  onChange={(e) => setCouponForm({ ...couponForm, vipOnly: e.target.checked })}
                  className="rounded border-[var(--app-glass-border)]"
                />
                <Crown className="w-3.5 h-3.5 text-[var(--app-magenta-text)]" />
                <span>Exclusive to VIP Coupon Accounts only</span>
              </label>

              <RippleButton type="submit" variant="primary" className="w-full py-2.5 text-xs">
                <Plus className="w-4 h-4" />
                <span>Create Coupon</span>
              </RippleButton>
            </form>
          </div>

          <div className="lg:col-span-2 space-y-4">
            {coupons.map((c) => (
              <div
                key={c.id}
                className={`p-4 rounded-xl glass-panel flex flex-wrap items-center justify-between gap-4 ${
                  c.vipOnly ? 'border-[var(--app-magenta-border)]' : ''
                }`}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular font-bold text-base text-[var(--app-accent-text)]">
                      {c.code}
                    </span>
                    {c.vipOnly && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--app-magenta-text)]">
                        <Crown className="w-3.5 h-3.5" />
                        VIP Only
                      </span>
                    )}
                    <span className="text-xs text-[var(--app-text-muted)]">· Used {c.usageCount}×</span>
                  </div>
                  <div className="text-sm font-medium mt-0.5">
                    {language === 'my' ? c.titleMy : c.titleEn}
                  </div>
                  <div className="text-xs text-[var(--app-text-muted)] font-mono-tabular mt-1">
                    {c.discountType === 'percent'
                      ? `${c.discountValue}% off`
                      : `${c.discountValue.toLocaleString()} MMK off`}{' '}
                    · Min spend {c.minSpend.toLocaleString()} MMK
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <RippleButton
                    variant={c.active ? 'success' : 'secondary'}
                    onClick={() => handleToggleCoupon(c)}
                    className="px-3 py-1.5 text-xs"
                  >
                    {c.active ? 'Active' : 'Paused'}
                  </RippleButton>
                  <RippleButton
                    variant="danger"
                    onClick={() => setDeleteConfirm({ type: 'coupon', id: c.id, label: c.code })}
                    className="px-2.5 py-1.5 text-xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </RippleButton>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================== TAB 6: AI ACCOUNTING ASSISTANT ==================== */}
      {activeTab === 'ai_agent' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 space-y-3">
            <div className="p-5 rounded-xl glass-panel">
              <div className="flex items-center gap-2.5 mb-2">
                <div className="w-9 h-9 rounded-full bg-[var(--app-accent-soft)] text-[var(--app-accent-text)] flex items-center justify-center">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base">
                    {language === 'my' ? 'အမြန်စာရင်းတွက်ချက်မှု' : 'Quick Accounting Prompts'}
                  </h2>
                  <p className="text-xs text-[var(--app-text-muted)]">Live database-grounded Gemini 4</p>
                </div>
              </div>

              <div className="space-y-2 mt-4">
                {[
                  {
                    en: "Calculate today's net revenue, coupon discounts, and pending orders",
                    my: 'ယနေ့ ဝင်ငွေစုစုပေါင်း၊ ကူပွန်လျှော့ဈေးနှင့် အတည်ပြုရန်ကျန်အော်ဒါများကို တွက်ချက်ပေးပါ',
                  },
                  {
                    en: 'List daily purchasing users by location and total spent',
                    my: 'နေ့စဉ်ဝယ်ယူသူစာရင်းနှင့် မြို့နယ်အလိုက် ဝယ်ယူမှုပမာဏကို တွက်ပြပါ',
                  },
                  {
                    en: 'Compare VIP Coupon customers vs Regular customers revenue',
                    my: 'VIP ကူပွန်အကောင့်များနှင့် သာမန်အကောင့်များ၏ ဝယ်ယူမှုကွာခြားချက်ကို သုံးသပ်ပေးပါ',
                  },
                  {
                    en: 'Recommend top dishes to promote for higher daily profit',
                    my: 'နေ့စဉ်အမြတ်အစွန်းတိုးစေရန် အရောင်းမြှင့်သင့်သော ဟင်းပွဲများကို အကြံပြုပါ',
                  },
                ].map((q, idx) => (
                  <RippleButton
                    key={idx}
                    variant="secondary"
                    onClick={() => sendAiPrompt(language === 'my' ? q.my : q.en)}
                    disabled={aiLoading}
                    className="w-full !justify-start !text-left !whitespace-normal px-3 py-2.5 text-xs leading-relaxed"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[var(--app-magenta-text)] shrink-0" />
                    <span>{language === 'my' ? q.my : q.en}</span>
                  </RippleButton>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 flex flex-col h-[580px] rounded-xl glass-panel overflow-hidden">
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {aiMessages.map((msg, i) => (
                <div
                  key={i}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-border)] font-medium'
                        : 'glass-surface-sub text-[var(--app-text)]'
                    }`}
                  >
                    {msg.text}
                  </div>
                  <span className="text-[11px] font-mono-tabular text-[var(--app-text-muted)] mt-1 px-1">
                    {msg.time}
                  </span>
                </div>
              ))}
              {aiLoading && (
                <div className="text-xs text-[var(--app-accent-text)] font-mono-tabular">
                  Analyzing live orders, coupons & daily ledger...
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendAiPrompt();
              }}
              className="p-3 border-t border-[var(--app-glass-border)] flex items-center gap-2"
            >
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder={
                  language === 'my'
                    ? 'စာရင်းတွက်ချက်မှုအကြောင်း မေးမြန်းပါ...'
                    : 'Ask AI Agent about revenue, margins, coupons, or daily buyers...'
                }
                className="flex-1 px-3.5 py-2.5 rounded-lg glass-input text-sm outline-none"
              />
              <RippleButton type="submit" disabled={aiLoading || !aiPrompt.trim()} className="px-4 py-2.5 text-xs">
                <Send className="w-4 h-4" />
                <span>{language === 'my' ? 'မေးမည်' : 'Ask AI'}</span>
              </RippleButton>
            </form>
          </div>
        </div>
      )}

      {/* ==================== TAB 7: CUSTOMER USER GUIDE BOT CONFIGURATOR ==================== */}
      {activeTab === 'user_guide' && (
        <div className="space-y-6">
          {/* Top Action Strip */}
          <div className="p-4 sm:p-5 rounded-xl glass-panel flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--app-accent-soft)] border border-[var(--app-accent-border)] text-[var(--app-accent-text)] flex items-center justify-center shrink-0">
                <HelpCircle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-base sm:text-lg">
                  {language === 'my'
                    ? 'Customer အသုံးပြုနည်း Auto-Reply Bot စီမံခန့်ခွဲရန်'
                    : 'Customer User Guide (Telegram Bot Auto-Reply)'}
                </h2>
                <p className="text-xs text-[var(--app-text-muted)]">
                  {language === 'my'
                    ? 'Customer ဘက်မှ မေးခွန်းခလုတ်များ နှိပ်လိုက်သည်နှင့် ချက်ချင်းပြန်ပို့မည့် အဖြေစာသားများကို ဤနေရာတွင် ပြင်ဆင်နိုင်ပါသည်။'
                    : 'Configure bottom question buttons and instant auto-reply messages shown to customers.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  setGuideDraft((prev) => ({ ...prev, enabled: !prev.enabled }))
                }
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                  guideDraft.enabled
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                    : 'glass-surface-sub text-[var(--app-text-muted)]'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>
                  {guideDraft.enabled
                    ? language === 'my'
                      ? 'Customer ဘက်တွင် ဖွင့်ထားသည်'
                      : 'Guide Enabled'
                    : language === 'my'
                      ? 'Customer ဘက်တွင် ပိတ်ထားသည်'
                      : 'Guide Paused'}
                </span>
              </button>

              <RippleButton
                variant="primary"
                disabled={savingGuide}
                onClick={handleSaveUserGuide}
                className="px-4 py-2 text-xs font-semibold"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {savingGuide
                    ? '...'
                    : language === 'my'
                      ? 'ပြင်ဆင်မှု သိမ်းဆည်းမည်'
                      : 'Save User Guide'}
                </span>
              </RippleButton>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
            {/* Left Editor Column */}
            <div className="xl:col-span-7 space-y-6">
              {/* Bot Name & Greeting Messages */}
              <div className="p-5 rounded-xl glass-panel space-y-4">
                <h3 className="font-display font-bold text-base flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[var(--app-accent-text)]" />
                  <span>
                    {language === 'my'
                      ? 'Bot အမည်နှင့် ကြိုဆိုစာသား'
                      : 'Bot Identity & Welcome Greeting'}
                  </span>
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {language === 'my' ? 'Bot အမည် (မြန်မာ)' : 'Bot Name (Burmese)'}
                    </label>
                    <input
                      type="text"
                      value={guideDraft.botNameMy}
                      onChange={(e) =>
                        setGuideDraft((prev) => ({ ...prev, botNameMy: e.target.value }))
                      }
                      placeholder="ရွှေမန္တလေး အသုံးပြုနည်း Bot"
                      className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {language === 'my' ? 'Bot အမည် (English)' : 'Bot Name (English)'}
                    </label>
                    <input
                      type="text"
                      value={guideDraft.botNameEn}
                      onChange={(e) =>
                        setGuideDraft((prev) => ({ ...prev, botNameEn: e.target.value }))
                      }
                      placeholder="Shwe Mandalay Guide Bot"
                      className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {language === 'my'
                        ? 'ပထမဆုံး ကြိုဆိုစာသား (မြန်မာ)'
                        : 'Welcome Message (Burmese)'}
                    </label>
                    <textarea
                      rows={3}
                      value={guideDraft.welcomeMessageMy}
                      onChange={(e) =>
                        setGuideDraft((prev) => ({
                          ...prev,
                          welcomeMessageMy: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {language === 'my'
                        ? 'ပထမဆုံး ကြိုဆိုစာသား (English)'
                        : 'Welcome Message (English)'}
                    </label>
                    <textarea
                      rows={3}
                      value={guideDraft.welcomeMessageEn}
                      onChange={(e) =>
                        setGuideDraft((prev) => ({
                          ...prev,
                          welcomeMessageEn: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {language === 'my'
                        ? 'မေးခွန်းမကိုက်ညီပါက ပြန်ပို့မည့်စာ (မြန်မာ)'
                        : 'Fallback Reply (Burmese)'}
                    </label>
                    <textarea
                      rows={2}
                      value={guideDraft.fallbackMessageMy}
                      onChange={(e) =>
                        setGuideDraft((prev) => ({
                          ...prev,
                          fallbackMessageMy: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1">
                      {language === 'my'
                        ? 'မေးခွန်းမကိုက်ညီပါက ပြန်ပို့မည့်စာ (English)'
                        : 'Fallback Reply (English)'}
                    </label>
                    <textarea
                      rows={2}
                      value={guideDraft.fallbackMessageEn}
                      onChange={(e) =>
                        setGuideDraft((prev) => ({
                          ...prev,
                          fallbackMessageEn: e.target.value,
                        }))
                      }
                      className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Bottom Question Buttons & Auto-Reply Answers List */}
              <div className="p-5 rounded-xl glass-panel space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display font-bold text-base">
                      {language === 'my'
                        ? `Bottom မေးခွန်းခလုတ်များနှင့် Auto-Reply အဖြေများ (${guideDraft.buttons.length})`
                        : `Bottom Question Buttons & Auto-Reply Answers (${guideDraft.buttons.length})`}
                    </h3>
                    <p className="text-[11px] text-[var(--app-text-muted)]">
                      {language === 'my'
                        ? 'မြန်မာဘာသာ တစ်မျိုးတည်းသာ ရေးလိုပါက English အကွက်ကို ဗလာထားနိုင်ပါသည် (အလိုအလျောက် ကူးယူဖော်ပြပေးပါမည်)။'
                        : 'You can fill Burmese only or both languages — empty fields mirror automatically on save.'}
                    </p>
                  </div>
                  <RippleButton
                    variant="secondary"
                    onClick={handleAddGuideButton}
                    className="px-3.5 py-2 text-xs font-semibold"
                  >
                    <Plus className="w-4 h-4 text-[var(--app-accent-text)]" />
                    <span>
                      {language === 'my' ? 'မေးခွန်းအသစ်ထည့်မည်' : 'Add Question Button'}
                    </span>
                  </RippleButton>
                </div>

                {guideDraft.buttons.length === 0 ? (
                  <div className="p-8 rounded-xl border border-dashed border-[var(--app-glass-border)] text-center space-y-2">
                    <p className="text-xs text-[var(--app-text-muted)]">
                      {language === 'my'
                        ? 'မေးခွန်းခလုတ် မရှိသေးပါ။ အသစ်ထည့်သွင်းပါ။'
                        : 'No bottom question buttons yet. Add your first question.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {guideDraft.buttons.map((btn, idx) => (
                      <div
                        key={btn.id}
                        className={`p-4 rounded-xl border space-y-3 transition-opacity glass-surface-sub ${
                          btn.active ? '' : 'opacity-65'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tabular text-xs font-bold px-2 py-0.5 rounded bg-[var(--app-accent-soft)] text-[var(--app-accent-text)]">
                              #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateGuideButton(btn.id, { active: !btn.active })
                              }
                              className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                                btn.active
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : 'glass-surface-sub text-[var(--app-text-muted)]'
                              }`}
                            >
                              {btn.active
                                ? language === 'my'
                                  ? 'ဖွင့်ထား'
                                  : 'Active'
                                : language === 'my'
                                  ? 'ပိတ်ထား'
                                  : 'Paused'}
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveGuideButton(idx, -1)}
                              title="Move up"
                              className="p-1.5 rounded-lg glass-surface-sub text-[var(--app-text-muted)] hover:text-[var(--app-accent-text)] disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === guideDraft.buttons.length - 1}
                              onClick={() => handleMoveGuideButton(idx, 1)}
                              title="Move down"
                              className="p-1.5 rounded-lg glass-surface-sub text-[var(--app-text-muted)] hover:text-[var(--app-accent-text)] disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteGuideButton(btn.id)}
                              title="Delete question"
                              className="p-1.5 rounded-lg border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-[var(--app-text-muted)] mb-1">
                              {language === 'my'
                                ? 'Bottom ခလုတ် မေးခွန်းစာသား (မြန်မာ)'
                                : 'Bottom Button Question (Burmese)'}
                            </label>
                            <input
                              type="text"
                              value={btn.labelMy}
                              onChange={(e) =>
                                handleUpdateGuideButton(btn.id, { labelMy: e.target.value })
                              }
                              placeholder="ဥပမာ - 🍽️ ဘယ်လို မှာယူရမလဲ?"
                              className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[var(--app-text-muted)] mb-1">
                              {language === 'my'
                                ? 'Bottom ခလုတ် မေးခွန်းစာသား (English - Optional)'
                                : 'Bottom Button Question (English)'}
                            </label>
                            <input
                              type="text"
                              value={btn.labelEn}
                              onChange={(e) =>
                                handleUpdateGuideButton(btn.id, { labelEn: e.target.value })
                              }
                              placeholder="e.g. How to Place an Order?"
                              className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-[var(--app-text-muted)] mb-1">
                              {language === 'my'
                                ? 'Auto-Reply ပြန်ပို့မည့် အဖြေစာသား (မြန်မာ)'
                                : 'Auto-Reply Answer Message (Burmese)'}
                            </label>
                            <textarea
                              rows={3}
                              value={btn.answerMy}
                              onChange={(e) =>
                                handleUpdateGuideButton(btn.id, { answerMy: e.target.value })
                              }
                              placeholder="Customer ဒီခလုတ်ကို နှိပ်ရင် Bot က ပြန်ပို့ပေးမယ့် အဖြေစာသားကို ရေးပါ..."
                              className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-[var(--app-text-muted)] mb-1">
                              {language === 'my'
                                ? 'Auto-Reply ပြန်ပို့မည့် အဖြေစာသား (English - Optional)'
                                : 'Auto-Reply Answer Message (English)'}
                            </label>
                            <textarea
                              rows={3}
                              value={btn.answerEn}
                              onChange={(e) =>
                                handleUpdateGuideButton(btn.id, { answerEn: e.target.value })
                              }
                              placeholder="Auto-reply message in English..."
                              className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex justify-end pt-2">
                  <RippleButton
                    variant="primary"
                    disabled={savingGuide}
                    onClick={handleSaveUserGuide}
                    className="px-5 py-2.5 text-xs font-semibold"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {savingGuide
                        ? '...'
                        : language === 'my'
                          ? 'ပြင်ဆင်မှုအားလုံး သိမ်းဆည်းမည်'
                          : 'Save All Guide Changes'}
                    </span>
                  </RippleButton>
                </div>
              </div>
            </div>

            {/* Right Live Customer Telegram Bot Preview */}
            <div className="xl:col-span-5 xl:sticky xl:top-6 space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <span className="text-xs font-bold uppercase tracking-wider text-[var(--app-accent-text)]">
                  {language === 'my' ? 'Customer ဘက်တွင် မြင်ရမည့် Live Preview' : 'Live Customer Bot Preview'}
                </span>
                <span className="text-[11px] text-[var(--app-text-muted)]">
                  {language === 'my' ? 'ခလုတ်နှိပ်၍ စမ်းသပ်နိုင်သည်' : 'Click buttons below to test'}
                </span>
              </div>
              <UserGuideChat
                guide={guideDraft}
                language={language}
                compactPreview
              />
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 8: SETTINGS (COLOR THEORY, THEME & BACKGROUND) ==================== */}
      {activeTab === 'settings' && (() => {
        const activePalette =
          BACKGROUND_PRESETS.find((p) => p.id === settings.backgroundPreset) || BACKGROUND_PRESETS[0];
        return (
        <div className="max-w-3xl space-y-6">
          <div className="p-5 rounded-2xl glass-panel space-y-4">
            <h2 className="font-display font-bold text-lg">
              {language === 'my' ? 'အလင်း / အမှောင် နှင့် ဘာသာစကား' : 'Appearance & Language'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex items-center justify-between p-3.5 rounded-xl glass-surface-sub">
                <div>
                  <div className="text-sm font-semibold">Theme Mode</div>
                  <div className="text-xs text-[var(--app-text-muted)]">Light & Dark Mode</div>
                </div>
                <RippleButton
                  variant="secondary"
                  onClick={() =>
                    handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
                  }
                  className="px-3 py-1.5 text-xs"
                >
                  {settings.theme === 'dark' ? <Sun className="w-4 h-4 text-[var(--app-magenta-text)]" /> : <Moon className="w-4 h-4" />}
                  <span>{settings.theme === 'dark' ? 'Switch Light' : 'Switch Dark'}</span>
                </RippleButton>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-xl glass-surface-sub">
                <div>
                  <div className="text-sm font-semibold">{t(language, 'languageLabel')}</div>
                  <div className="text-xs text-[var(--app-text-muted)]">English / မြန်မာ</div>
                </div>
                <RippleButton
                  variant="secondary"
                  onClick={() => handleUpdateSettings({ language: language === 'en' ? 'my' : 'en' })}
                  className="px-3 py-1.5 text-xs"
                >
                  <span>{language === 'en' ? 'Switch မြန်မာ' : 'Switch English'}</span>
                </RippleButton>
              </div>
            </div>
          </div>

          <div className="p-5 rounded-2xl glass-panel space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-lg">
                  {language === 'my'
                    ? 'Color Theory အရောင်တွဲဖက်မှု နှင့် နောက်ခံဒီဇိုင်း'
                    : 'Color Theory Palette & Background Switcher'}
                </h2>
                <p className="text-xs text-[var(--app-text-muted)] mt-0.5">
                  {language === 'my'
                    ? 'နောက်ခံအရောင် ပြောင်းလိုက်သည်နှင့် စာသားအရောင်နှင့် ဖန်သားခလုတ် (Glass Button) အရောင်များ အလိုအလျောက် လိုက်ဖက်ညီစွာ ပြောင်းလဲပါမည်'
                    : 'Changing the background automatically adapts text contrast, glass panels, and Glass Button colors via 60-30-10 Color Theory'}
                </p>
              </div>
            </div>

            {/* Active Color Theory Harmony Breakdown (Background -> Text -> Glass Button) */}
            <div className="p-3.5 rounded-xl glass-surface-sub flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-0.5">
                <div className="font-semibold">
                  {language === 'my' ? activePalette.labelMy : activePalette.labelEn}
                </div>
                <div className="text-[11px] text-[var(--app-text-muted)]">
                  {language === 'my' ? activePalette.harmonyMy : activePalette.harmonyEn}
                </div>
              </div>
              <div className="flex items-center gap-3 font-mono-tabular text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-4 h-4 rounded-md border border-[var(--app-glass-border)]"
                    style={{ backgroundColor: activePalette.bgHex }}
                  />
                  <span>BG {activePalette.bgHex}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-4 h-4 rounded-md border border-[var(--app-glass-border)]"
                    style={{ backgroundColor: activePalette.textHex }}
                  />
                  <span>Text {activePalette.textHex}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-4 h-4 rounded-md border border-[var(--app-glass-border)]"
                    style={{ backgroundColor: activePalette.buttonHex }}
                  />
                  <span>Accent {activePalette.buttonHex}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {BACKGROUND_PRESETS.map((preset) => {
                const active = settings.backgroundPreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() =>
                      handleUpdateSettings({
                        backgroundPreset: preset.id,
                        theme: preset.id === 'alabaster_day' ? 'light' : 'dark',
                        customBackgroundUrl: '',
                      })
                    }
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer glass-surface-sub ${
                      active
                        ? 'ring-2 ring-[var(--app-accent)] border-[var(--app-accent-border)]'
                        : 'hover:border-[var(--app-accent-border)]'
                    }`}
                  >
                    <div className={`h-14 rounded-lg mb-2 border border-white/15 p-2 flex items-end justify-between ${preset.previewClass}`}>
                      <span
                        className="text-[10px] font-bold"
                        style={{ color: preset.textHex }}
                      >
                        Aa
                      </span>
                      <span
                        className="w-6 h-3 rounded-sm border border-white/30"
                        style={{ backgroundColor: preset.buttonHex }}
                      />
                    </div>
                    <div className="text-xs font-semibold">
                      {language === 'my' ? preset.labelMy : preset.labelEn}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="pt-2">
              <label className="block text-xs font-semibold mb-1.5">
                Custom Background Image URL (Optional)
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  defaultValue={settings.customBackgroundUrl}
                  id="custom-bg-input"
                  placeholder="https://... or /src/assets/images/hero_myanmar_grill_1794755934858.jpg"
                  className="flex-1 px-3 py-2 rounded-lg glass-surface-sub text-xs outline-none focus:border-[var(--app-accent)]"
                />
                <RippleButton
                  variant="primary"
                  onClick={() => {
                    const el = document.getElementById('custom-bg-input') as HTMLInputElement | null;
                    handleUpdateSettings({ customBackgroundUrl: el?.value || '' });
                  }}
                  className="px-4 py-2 text-xs"
                >
                  Apply Background
                </RippleButton>
              </div>
            </div>
          </div>

          {/* Gmail Verification Code Sender (SMTP) */}
          <div className="p-5 rounded-xl glass-panel space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[var(--app-magenta-soft)] border border-[var(--app-magenta-border)] text-[var(--app-magenta-text)] flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-lg">
                    {language === 'my'
                      ? 'Gmail Password Reset Code စနစ် (SMTP)'
                      : 'Gmail Password Reset Code Sender (SMTP)'}
                  </h2>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    {language === 'my'
                      ? 'Password မေ့သွားသူများ၏ Gmail ထံသို့ ဂဏန်း ၆ လုံး Verification Code ပို့ပေးရန်'
                      : 'Sends 6-digit verification codes to customer or admin Gmail when resetting passwords'}
                  </p>
                </div>
              </div>
              <span
                className={`px-2.5 py-1 rounded-md border text-[11px] font-bold ${
                  smtpStatus.configured
                    ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                    : 'bg-[var(--app-magenta-soft)] text-[var(--app-magenta-text)] border-[var(--app-magenta-border)]'
                }`}
              >
                {smtpStatus.configured
                  ? `Active (${smtpStatus.gmailUser})`
                  : language === 'my'
                    ? 'ချိတ်ဆက်ရန် လိုအပ်သည်'
                    : 'Not Configured'}
              </span>
            </div>

            <form onSubmit={handleSaveSmtpSettings} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  {language === 'my' ? 'ပို့မည့် Gmail လိပ်စာ' : 'Sender Gmail Address'}
                </label>
                <input
                  type="email"
                  required
                  value={smtpEmailInput}
                  onChange={(e) => setSmtpEmailInput(e.target.value)}
                  placeholder="yourshop@gmail.com"
                  className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  {language === 'my' ? 'Google App Password (၁၆ လုံး)' : 'Google App Password (16-char)'}
                </label>
                <input
                  type="password"
                  value={smtpAppPassInput}
                  onChange={(e) => setSmtpAppPassInput(e.target.value)}
                  placeholder={smtpStatus.configured ? '•••••••••••• (leave blank to keep)' : 'xxxx xxxx xxxx xxxx'}
                  className="w-full px-3 py-2 rounded-lg glass-input text-xs font-mono-tabular outline-none"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-[var(--app-text-muted)]">
                  {language === 'my'
                    ? 'Google Account → Security → 2-Step Verification → App Passwords မှ ၁၆ လုံး Password ယူ၍ ထည့်သွင်းပါ။'
                    : 'Generate a 16-character App Password in Google Account → Security → 2-Step Verification → App passwords.'}
                </p>
                <div className="flex items-center gap-2">
                  {smtpStatus.source === 'admin' && (
                    <RippleButton
                      variant="ghost"
                      disabled={savingSmtp}
                      onClick={handleClearSmtpSettings}
                      className="px-3 py-2 text-xs text-rose-500"
                    >
                      {language === 'my' ? 'ဖယ်ရှားမည်' : 'Remove'}
                    </RippleButton>
                  )}
                  <RippleButton
                    type="submit"
                    variant="primary"
                    disabled={savingSmtp}
                    className="px-4 py-2 text-xs"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {savingSmtp
                        ? '...'
                        : language === 'my'
                          ? 'Verify & Save Gmail'
                          : 'Verify & Save Gmail'}
                    </span>
                  </RippleButton>
                </div>
              </div>
            </form>
          </div>

          {/* Daily Accounting & Order Restart Card */}
          <div className="p-5 rounded-xl glass-panel border-rose-500/35 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-500 flex items-center justify-center shrink-0">
                  <RotateCcw className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-lg">
                    {language === 'my'
                      ? 'နေ့စဉ်စာရင်းနှင့် Order များ အစကပြန်စရန် (Restart)'
                      : 'Daily Accounting & Order Restart'}
                  </h2>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    {language === 'my'
                      ? 'နေ့စဉ်စာရင်းရှင်းလင်းရန် (သို့) Demo ပြသရန် Order နှင့် ဝင်ငွေစာရင်းများကို 0 မှ ပြန်စနိုင်ပါသည်'
                      : 'Clear current local orders, daily revenue, and coupon usage counters to start a fresh daily ledger'}
                  </p>
                </div>
              </div>

              <RippleButton
                variant="danger"
                onClick={() => setResetConfirmOpen(true)}
                className="px-4 py-2 text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{language === 'my' ? 'စာရင်းအသစ်ပြန်စမည်' : 'Restart Daily Records'}</span>
              </RippleButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-lg glass-surface-sub">
                <div className="text-[var(--app-text-muted)]">
                  {language === 'my' ? 'လက်ရှိ Order စုစုပေါင်း' : 'Current Local Orders'}
                </div>
                <div className="font-mono-tabular text-base font-bold mt-1">
                  {orders.length} {language === 'my' ? 'ခု' : 'orders'}
                </div>
              </div>
              <div className="p-3 rounded-lg glass-surface-sub">
                <div className="text-[var(--app-text-muted)]">
                  {language === 'my' ? 'လက်ရှိ ဝင်ငွေစုစုပေါင်း' : 'Current Recorded Revenue'}
                </div>
                <div className="font-mono-tabular text-base font-bold text-[var(--app-accent-text)] mt-1">
                  {(analytics?.totalRevenue || 0).toLocaleString()} MMK
                </div>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* ==================== MODALS ==================== */}
      {/* Expanded Customer Order History Modal */}
      {expandedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl glass-panel p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--app-glass-border)]">
              <div>
                <h3 className="font-display font-bold text-lg">
                  {expandedCustomer.name} — Order History
                </h3>
                <p className="text-xs text-[var(--app-text-muted)] font-mono-tabular">
                  {expandedCustomer.id} · {expandedCustomer.location}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExpandedCustomer(null)}
                className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:bg-[var(--app-glass-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {expandedCustomer.orders.length === 0 ? (
                <p className="text-sm text-[var(--app-text-muted)] py-6 text-center">No orders placed yet.</p>
              ) : (
                expandedCustomer.orders.map((o) => (
                  <div
                    key={o.id}
                    className="p-3.5 rounded-xl glass-surface-sub text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between font-mono-tabular">
                      <span className="font-bold text-[var(--app-accent-text)]">{o.id}</span>
                      <span className="font-bold">{o.totalPrice.toLocaleString()} MMK</span>
                    </div>
                    <div className="text-[var(--app-text-muted)]">
                      {new Date(o.createdAt).toLocaleString()} ·{' '}
                      {o.pricingType === 'coupon' ? `Coupon (${o.couponCode})` : 'Regular'} ·{' '}
                      <span className="uppercase font-semibold">{o.status}</span>
                    </div>
                    <div>
                      {o.items.map((i) => `${i.nameEn} x${i.quantity}`).join(', ')}
                    </div>
                    {o.status === 'cancelled' && o.cancelReason && (
                      <div className="text-rose-500">
                        {language === 'my' ? 'Cancel အကြောင်းပြချက်: ' : 'Cancel Reason: '}
                        {o.cancelReason}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl glass-panel p-6 shadow-2xl">
            <h3 className="font-display font-bold text-lg pb-3 border-b border-[var(--app-glass-border)]">
              Edit Customer ({editingCustomer.id})
            </h3>
            <form onSubmit={handleSaveCustomerEdit} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Customer Name</label>
                <input
                  type="text"
                  required
                  value={editCustName}
                  onChange={(e) => setEditCustName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Location</label>
                <input
                  type="text"
                  required
                  value={editCustLoc}
                  onChange={(e) => setEditCustLoc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                />
              </div>
              {editingCustomer.role !== 'admin' && (
                <div>
                  <label className="block text-xs font-semibold mb-1">Account Tier</label>
                  <select
                    value={editCustTier}
                    onChange={(e) =>
                      setEditCustTier(e.target.value as 'vip_coupon' | 'standard')
                    }
                    className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                  >
                    <option value="standard">Standard Customer</option>
                    <option value="vip_coupon">VIP Coupon Account</option>
                  </select>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-3">
                <RippleButton
                  variant="ghost"
                  onClick={() => setEditingCustomer(null)}
                  className="px-4 py-2 text-xs"
                >
                  Cancel
                </RippleButton>
                <RippleButton type="submit" className="px-4 py-2 text-xs">
                  Save Customer
                </RippleButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Customer Password Modal */}
      {passwordTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl glass-panel p-6 shadow-2xl">
            <h3 className="font-display font-bold text-lg pb-3 border-b border-[var(--app-glass-border)]">
              Change Password ({passwordTarget.name})
            </h3>
            <form onSubmit={handleResetCustomerPassword} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">New Password (Min 6 chars)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newCustomerPassword}
                  onChange={(e) => setNewCustomerPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3">
                <RippleButton
                  variant="ghost"
                  onClick={() => setPasswordTarget(null)}
                  className="px-4 py-2 text-xs"
                >
                  Cancel
                </RippleButton>
                <RippleButton type="submit" className="px-4 py-2 text-xs">
                  Update Password
                </RippleButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Dish Modal */}
      {menuModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl glass-panel p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--app-glass-border)]">
              <h3 className="font-display font-bold text-lg">
                {editingDish ? `Edit: ${editingDish.nameEn}` : 'Add New Menu Dish'}
              </h3>
              <button
                type="button"
                onClick={() => setMenuModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:bg-[var(--app-glass-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveDish} className="mt-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">Dish Name (English)</label>
                  <input
                    type="text"
                    required
                    value={dishForm.nameEn}
                    onChange={(e) => setDishForm({ ...dishForm, nameEn: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Dish Name (Burmese)</label>
                  <input
                    type="text"
                    required
                    value={dishForm.nameMy}
                    onChange={(e) => setDishForm({ ...dishForm, nameMy: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg glass-input text-sm outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold mb-1">Category</label>
                  <select
                    value={dishForm.category}
                    onChange={(e) =>
                      setDishForm({ ...dishForm, category: e.target.value as MenuCategory })
                    }
                    className="w-full px-2.5 py-2 rounded-lg glass-input text-xs outline-none"
                  >
                    <option value="traditional">Traditional</option>
                    <option value="grill">Charcoal Grill</option>
                    <option value="sides">Sides & Salads</option>
                    <option value="drinks">Drinks & Desserts</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Price (MMK)</label>
                  <input
                    type="number"
                    min={500}
                    required
                    value={dishForm.priceMmk}
                    onChange={(e) => setDishForm({ ...dishForm, priceMmk: Number(e.target.value) })}
                    className="w-full px-2.5 py-2 rounded-lg glass-input text-xs font-mono-tabular outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Spice</label>
                  <select
                    value={dishForm.spiceLevel}
                    onChange={(e) =>
                      setDishForm({
                        ...dishForm,
                        spiceLevel: e.target.value as 'mild' | 'medium' | 'fiery',
                      })
                    }
                    className="w-full px-2.5 py-2 rounded-lg glass-input text-xs outline-none"
                  >
                    <option value="mild">Mild</option>
                    <option value="medium">Medium</option>
                    <option value="fiery">Fiery</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Description (English)</label>
                <textarea
                  rows={2}
                  value={dishForm.descriptionEn}
                  onChange={(e) => setDishForm({ ...dishForm, descriptionEn: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Description (Burmese)</label>
                <textarea
                  rows={2}
                  value={dishForm.descriptionMy}
                  onChange={(e) => setDishForm({ ...dishForm, descriptionMy: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg glass-input text-xs outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">Dish Photography</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {DISH_IMAGE_PRESETS.map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => setDishForm({ ...dishForm, imageUrl: p.url })}
                      className={`px-2 py-1 rounded text-[11px] border cursor-pointer ${
                        dishForm.imageUrl === p.url
                          ? 'border-[var(--app-accent-border)] bg-[var(--app-accent-soft)] text-[var(--app-accent-text)]'
                          : 'border-[var(--app-glass-border)] text-[var(--app-text-muted)]'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  value={dishForm.imageUrl}
                  onChange={(e) => setDishForm({ ...dishForm, imageUrl: e.target.value })}
                  className="w-full px-3 py-1.5 rounded-lg glass-input text-xs outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={dishForm.isSignature}
                  onChange={(e) => setDishForm({ ...dishForm, isSignature: e.target.checked })}
                />
                <Flame className="w-3.5 h-3.5 text-[var(--app-magenta-text)]" />
                <span>Mark as Chef Signature Dish</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--app-glass-border)]">
                <RippleButton
                  variant="ghost"
                  onClick={() => setMenuModalOpen(false)}
                  className="px-4 py-2 text-xs"
                >
                  Cancel
                </RippleButton>
                <RippleButton type="submit" className="px-4 py-2 text-xs">
                  {editingDish ? 'Update Dish' : 'Add to Menu'}
                </RippleButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Payment Method Modal */}
      {paymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl glass-panel p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-[var(--app-glass-border)]">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-[var(--app-accent-text)]" />
                <h3 className="font-display font-bold text-lg">
                  {editingPaymentMethod
                    ? language === 'my'
                      ? 'ငွေပေးချေမှုနည်းလမ်း ပြင်ဆင်ရန်'
                      : 'Edit Method'
                    : language === 'my'
                      ? 'ငွေပေးချေမှုနည်းလမ်း အသစ်ထည့်ရန်'
                      : 'Add Method'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:bg-[var(--app-glass-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSavePaymentMethod} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Wallet / Bank Name</label>
                <input
                  type="text"
                  required
                  value={paymentForm.bankName}
                  onChange={(e) => setPaymentForm({ ...paymentForm, bankName: e.target.value })}
                  placeholder="e.g. KBZPay"
                  className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Account Name</label>
                <input
                  type="text"
                  required
                  value={paymentForm.accountName}
                  onChange={(e) => setPaymentForm({ ...paymentForm, accountName: e.target.value })}
                  placeholder="Your Account Name"
                  className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">Account Phone Number</label>
                <input
                  type="text"
                  required
                  value={paymentForm.phoneNumber}
                  onChange={(e) => setPaymentForm({ ...paymentForm, phoneNumber: e.target.value })}
                  placeholder="09xxxxxxxxx"
                  className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm font-mono-tabular outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Notes <span className="font-normal text-[var(--app-text-muted)]">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  placeholder="e.g. Please double check the number before transferring"
                  className="w-full px-3.5 py-2.5 rounded-xl glass-input text-sm outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1.5">QR Code</label>
                {paymentForm.qrCodeUrl ? (
                  <div className="p-3 rounded-xl glass-surface-sub flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={paymentForm.qrCodeUrl}
                        alt="QR Code Preview"
                        className="w-16 h-16 rounded-lg object-cover bg-white border border-[var(--app-glass-border)]"
                      />
                      <span className="text-xs font-medium text-emerald-500">QR Code Ready</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPaymentForm({ ...paymentForm, qrCodeUrl: '' })}
                      className="text-xs text-rose-500 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center gap-1.5 px-4 py-6 rounded-xl border-2 border-dashed border-[var(--app-glass-border)] glass-surface-sub hover:border-[var(--app-accent-border)] cursor-pointer transition-colors">
                    <ImagePlus className="w-6 h-6 text-[var(--app-text-muted)]" />
                    <span className="text-xs font-semibold text-[var(--app-text)]">
                      Upload QR Code
                    </span>
                    <span className="text-[11px] text-[var(--app-text-muted)]">
                      Auto-compress if &gt;720px • JPEG
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleQrFileUpload}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div className="p-3.5 rounded-xl glass-surface-sub flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
                    <Check className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold">Active Status</div>
                    <div className="text-[10px] font-semibold tracking-wider text-[var(--app-text-muted)] uppercase">
                      Enable Method
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={paymentForm.active}
                  onClick={() => setPaymentForm({ ...paymentForm, active: !paymentForm.active })}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    paymentForm.active ? 'bg-[var(--app-accent)]' : 'bg-[var(--app-glass-border)]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      paymentForm.active ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--app-glass-border)]">
                <RippleButton
                  variant="ghost"
                  onClick={() => setPaymentModalOpen(false)}
                  className="px-4 py-2 text-xs"
                >
                  Cancel
                </RippleButton>
                <RippleButton
                  type="submit"
                  variant="primary"
                  disabled={savingPaymentMethod}
                  className="px-5 py-2 text-xs font-semibold"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{savingPaymentMethod ? 'Saving...' : 'Save Method'}</span>
                </RippleButton>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QR / Receipt Image Preview Lightbox */}
      {previewImageModal && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          onClick={() => setPreviewImageModal(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl glass-panel p-4 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-sm truncate pr-2">
                {previewImageModal.title}
              </h4>
              <button
                type="button"
                onClick={() => setPreviewImageModal(null)}
                className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:bg-[var(--app-glass-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl overflow-hidden bg-white flex items-center justify-center max-h-[70vh]">
              <img
                src={previewImageModal.url}
                alt={previewImageModal.title}
                className="max-w-full max-h-[68vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl glass-panel p-6 shadow-2xl">
            <h4 className="font-display font-bold text-lg">Confirm Deletion</h4>
            <p className="text-sm text-[var(--app-text-muted)] mt-2">
              Are you sure you want to permanently remove <strong>{deleteConfirm.label}</strong>?
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <RippleButton
                variant="ghost"
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 text-xs"
              >
                Cancel
              </RippleButton>
              <RippleButton variant="danger" onClick={executeConfirmedDelete} className="px-4 py-2 text-xs">
                Delete
              </RippleButton>
            </div>
          </div>
        </div>
      )}

      {/* Daily Ledger / Orders Restart Confirmation Modal */}
      {resetConfirmOpen && (
        <div
          onClick={() => !resettingDaily && setResetConfirmOpen(false)}
          className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl glass-panel border-rose-500/40 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-display font-bold text-base">
                    {language === 'my'
                      ? 'နေ့စဉ်စာရင်း အစမှပြန်စမည်လား?'
                      : 'Restart Daily Ledger & Orders?'}
                  </h4>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    {language === 'my'
                      ? `လက်ရှိ Order ${orders.length} ခုကို ရှင်းလင်းပါမည်`
                      : `Will clear ${orders.length} current local orders`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={resettingDaily}
                onClick={() => setResetConfirmOpen(false)}
                aria-label="Close restart modal"
                className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:bg-[var(--app-glass-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl glass-surface-sub text-xs space-y-2 leading-relaxed">
              <div className="font-semibold text-rose-500">
                {language === 'my' ? '0 မှ ပြန်စမည့်အရာများ:' : 'Will be reset to zero:'}
              </div>
              <ul className="list-disc pl-4 text-[var(--app-text)] space-y-0.5">
                <li>
                  {language === 'my'
                    ? 'Orders Queue နှင့် Customer မှာယူမှုစာရင်းများ'
                    : 'All local Orders & Customer order history'}
                </li>
                <li>
                  {language === 'my'
                    ? 'ယနေ့ဝင်ငွေ၊ စုစုပေါင်းဝင်ငွေ နှင့် ဂရပ်စာရင်းများ'
                    : 'Today & Total Revenue analytics and trend charts'}
                </li>
                <li>
                  {language === 'my'
                    ? 'Coupon အသုံးပြုမှုအရေအတွက်နှင့် Top/Recent Menu Highlights'
                    : 'Coupon usage counts & Most/Just Ordered highlights'}
                </li>
              </ul>
              <div className="font-semibold text-emerald-500 pt-1">
                {language === 'my' ? 'မပျက်စီးဘဲ ကျန်ရှိမည့်အရာများ:' : 'Preserved safely:'}
              </div>
              <div className="text-[var(--app-text-muted)]">
                {language === 'my'
                  ? 'Menu ဟင်းပွဲများ၊ Customer/Admin အကောင့်များ၊ Payment QR နည်းလမ်းများနှင့် Telegram Bot ဆက်တင်များ အားလုံးမပျက်ဘဲ ကျန်ရှိပါမည်။'
                  : 'Menu dishes, Customer & Admin accounts, Payment QR methods, and Telegram Bot / Integrations remain intact.'}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <RippleButton
                variant="ghost"
                disabled={resettingDaily}
                onClick={() => setResetConfirmOpen(false)}
                className="px-4 py-2 text-xs"
              >
                {language === 'my' ? 'မလုပ်တော့ပါ' : 'Cancel'}
              </RippleButton>
              <RippleButton
                variant="danger"
                disabled={resettingDaily}
                onClick={handleRestartDailyLedger}
                className="px-4 py-2 text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {resettingDaily
                    ? '...'
                    : language === 'my'
                      ? 'အတည်ပြုပြီး အသစ်စမည်'
                      : 'Confirm Restart'}
                </span>
              </RippleButton>
            </div>
          </div>
        </div>
      )}

      {/* Daily Google Sheet Export Preview & Confirm Modal */}
      {sheetExportModalOpen && (
        <div
          onClick={() => !sheetExporting && setSheetExportModalOpen(false)}
          className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl glass-panel border-emerald-500/40 p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-display font-bold text-base">
                    {language === 'my'
                      ? 'Google Sheet သို့ နေ့စဉ်စာရင်း ထုတ်မည်'
                      : 'Export Daily Ledger to Google Sheet'}
                  </h4>
                  <p className="text-xs text-[var(--app-text-muted)]">
                    {language === 'my'
                      ? 'တစ်ရက်တာစာရင်းချုပ်၊ ဟင်းပွဲရောင်းအား နှင့် Order Table များ အလိုအလျောက် မှတ်သားပေးပါမည်'
                      : 'Automatically builds formatted Daily Summary, Dish Breakdown & Orders tables'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={sheetExporting}
                onClick={() => setSheetExportModalOpen(false)}
                aria-label="Close export modal"
                className="p-1.5 rounded-lg text-[var(--app-text-muted)] hover:bg-[var(--app-glass-hover)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Scope & Date Selector */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl glass-surface-sub">
              <div className="flex items-center gap-1 p-1 rounded-lg glass-surface-sub text-xs">
                <button
                  type="button"
                  onClick={() => setSheetExportScope('date')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    sheetExportScope === 'date'
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-border)] shadow-xs'
                      : 'text-[var(--app-text-muted)]'
                  }`}
                >
                  {language === 'my' ? 'နေ့စွဲအလိုက်' : 'Selected Date'}
                </button>
                <button
                  type="button"
                  onClick={() => setSheetExportScope('all')}
                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                    sheetExportScope === 'all'
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-border)] shadow-xs'
                      : 'text-[var(--app-text-muted)]'
                  }`}
                >
                  {language === 'my' ? `အားလုံး (${orders.length})` : `All Orders (${orders.length})`}
                </button>
              </div>

              {sheetExportScope === 'date' && (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg glass-input">
                  <Calendar className="w-3.5 h-3.5 text-[var(--app-accent-text)]" />
                  <input
                    type="date"
                    value={sheetExportDate}
                    onChange={(e) => setSheetExportDate(e.target.value)}
                    className="bg-transparent text-xs font-mono-tabular outline-none"
                  />
                </div>
              )}
            </div>

            {/* Preview Summary Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="p-3 rounded-xl glass-surface-sub">
                <div className="text-[var(--app-text-muted)]">
                  {language === 'my' ? 'အော်ဒါ (အောင်မြင်)' : 'Valid Orders'}
                </div>
                <div className="font-mono-tabular font-bold text-base mt-0.5">
                  {dailyExportPreview.validOrdersCount}
                  <span className="text-[11px] font-normal text-[var(--app-text-muted)] ml-1">
                    / {dailyExportPreview.totalOrdersCount}
                  </span>
                </div>
              </div>
              <div className="p-3 rounded-xl glass-surface-sub">
                <div className="text-[var(--app-text-muted)]">
                  {language === 'my' ? 'အသားတင် ဝင်ငွေ' : 'Net Revenue'}
                </div>
                <div className="font-mono-tabular font-bold text-base text-emerald-500 mt-0.5">
                  {dailyExportPreview.netRevenueMmk.toLocaleString()} MMK
                </div>
              </div>
              <div className="p-3 rounded-xl glass-surface-sub col-span-2 sm:col-span-1">
                <div className="text-[var(--app-text-muted)]">
                  {language === 'my' ? 'ငွေရှင်းပြီး / ကျန်' : 'Paid / Unpaid'}
                </div>
                <div className="font-mono-tabular font-semibold text-xs mt-1">
                  <span className="text-emerald-500">
                    {dailyExportPreview.paidAmountMmk.toLocaleString()}
                  </span>
                  <span className="text-[var(--app-text-muted)]"> / </span>
                  <span className="text-[var(--app-magenta-text)]">
                    {dailyExportPreview.unpaidAmountMmk.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>

            {/* Structured Tables Info */}
            <div className="p-3.5 rounded-xl bg-emerald-500/8 border border-emerald-500/25 text-xs space-y-1.5">
              <div className="font-semibold text-emerald-500">
                {language === 'my'
                  ? 'လက်ရှိ Google Sheet ဖိုင်ထဲတွင် Date Tab အသစ်ဖြင့် မှတ်သားမည့် Table များ:'
                  : 'Tables written to a dated sub-tab inside your connected Google Spreadsheet:'}
              </div>
              <ul className="list-disc pl-4 text-[var(--app-text)] space-y-0.5">
                <li>
                  <span className="font-mono-tabular font-semibold text-emerald-500">
                    {buildDateTabTitle(sheetExportDate, sheetExportScope)}
                  </span>{' '}
                  —{' '}
                  {language === 'my'
                    ? `Spreadsheet အသစ်မဖွင့်ဘဲ ဤနေ့စွဲ Tab ထဲတွင် ငွေစာရင်းအချုပ် + ဟင်းပွဲ ${dailyExportPreview.dishBreakdown.length} မျိုး + ငွေပေးချေမှု/မြို့နယ် + Order ${dailyExportPreview.totalOrdersCount} ခု Table များကို ရှင်းလင်းစွာ ဆွဲပေးပါမည်`
                    : `Creates/updates this dated tab inside the same spreadsheet with KPI Summary + ${dailyExportPreview.dishBreakdown.length} Dish rows + Payment/Location + ${dailyExportPreview.totalOrdersCount} Order rows`}
                </li>
                <li>
                  <span className="font-mono-tabular font-semibold">Daily History</span> —{' '}
                  {language === 'my'
                    ? `${dailyExportPreview.dateLabel} နေ့စွဲအတွက် Master Index မှတ်တမ်း Update`
                    : `Upserts master calendar log row for ${dailyExportPreview.dateLabel}`}
                </li>
              </ul>
            </div>

            {lastExportedSheetUrl && (
              <div className="flex items-center justify-between text-xs px-3 py-2 rounded-lg glass-surface-sub">
                <span className="font-mono-tabular text-[var(--app-text-muted)] truncate pr-2">
                  Sheet: {linkedSpreadsheetId}
                </span>
                <a
                  href={lastExportedSheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--app-accent-text)] font-semibold hover:underline shrink-0"
                >
                  <span>{language === 'my' ? 'Google Sheet ဖွင့်ကြည့်မည်' : 'Open Sheet'}</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <RippleButton
                variant="ghost"
                disabled={sheetExporting}
                onClick={() => setSheetExportModalOpen(false)}
                className="px-4 py-2 text-xs"
              >
                {language === 'my' ? 'ပိတ်မည်' : 'Close'}
              </RippleButton>
              <RippleButton
                variant="success"
                disabled={sheetExporting}
                onClick={handleConfirmExportDailySheet}
                className="px-4 py-2 text-xs font-semibold"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>
                  {sheetExporting
                    ? language === 'my'
                      ? 'Google Sheet ပို့နေပါသည်...'
                      : 'Exporting Tables...'
                    : language === 'my'
                      ? 'Google Sheet ထဲသို့ မှတ်သားမည်'
                      : 'Export to Google Sheet'}
                </span>
              </RippleButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
