export type Language = 'en' | 'my';
export type ThemeMode = 'dark' | 'light';
export type UserRole = 'admin' | 'customer';
export type AccountTier = 'vip_coupon' | 'standard';
export type MenuCategory = 'traditional' | 'grill' | 'sides' | 'drinks';
export type OrderStatus = 'pending' | 'approved' | 'rejected' | 'preparing' | 'delivered' | 'cancelled';
export type OrderPaymentStatus = 'unpaid' | 'paid';
export type PricingType = 'coupon' | 'regular';
export type IntegrationType = 'telegram' | 'google_sheet' | 'ai_agent' | 'api';

export interface PaymentMethodItem {
  id: string;
  bankName: string;
  accountName: string;
  phoneNumber: string;
  notes: string;
  qrCodeUrl: string;
  active: boolean;
  createdAt: string;
}

export interface PaymentConfig {
  cashOnDelivery: boolean;
  requireDeposit: boolean;
  depositAmount: number;
  methods: PaymentMethodItem[];
}

export type BackgroundPresetId =
  | 'midnight_neon'
  | 'charcoal_ember'
  | 'jade_obsidian'
  | 'warm_teak'
  | 'alabaster_day';

export interface PublicUser {
  id: string;
  uid?: string;
  email: string;
  name: string;
  location: string;
  role: UserRole;
  accountTier: AccountTier;
  verified: boolean;
  createdAt: string;
}

export interface CustomerLedgerRow extends PublicUser {
  orderCount: number;
  totalQuantity: number;
  totalSpent: number;
  couponOrdersCount: number;
  regularOrdersCount: number;
  lastOrderAt: string | null;
  orders: Order[];
}

export interface MenuItem {
  id: string;
  nameEn: string;
  nameMy: string;
  descriptionEn: string;
  descriptionMy: string;
  category: MenuCategory;
  priceMmk: number;
  imageUrl: string;
  spiceLevel: 'mild' | 'medium' | 'fiery';
  isSignature: boolean;
  available: boolean;
}

export interface MenuOrderHighlight {
  menuItemId: string;
  totalOrderedQty: number;
  orderCount: number;
  lastOrderedAt: string;
}

export interface OrderItem {
  menuItemId: string;
  nameEn: string;
  nameMy: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  userId: string;
  userUid?: string;
  userEmail: string;
  userName: string;
  userLocation: string;
  userTier: AccountTier;
  items: OrderItem[];
  subtotal: number;
  discountAmount: number;
  totalPrice: number;
  totalQuantity: number;
  pricingType: PricingType;
  couponCode: string | null;
  status: OrderStatus;
  paymentStatus?: OrderPaymentStatus;
  paymentMethodId?: string | null;
  paymentMethodName?: string | null;
  paymentReference?: string | null;
  paymentProofUrl?: string | null;
  paidAt?: string | null;
  notes: string;
  cancelReason?: string | null;
  cancelledAt?: string | null;
  cancelledBy?: 'customer' | 'admin' | null;
  createdAt: string;
  updatedAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  titleEn: string;
  titleMy: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minSpend: number;
  vipOnly: boolean;
  active: boolean;
  usageCount: number;
  createdAt: string;
}

export interface IntegrationNode {
  id: string;
  type: IntegrationType;
  name: string;
  subtitle: string;
  connected: boolean;
  lastSyncAt: string | null;
  config: {
    botToken?: string;
    botUsername?: string;
    chatId?: string;
    websiteUrl?: string;
    spreadsheetId?: string;
    sheetTab?: string;
    webhookUrl?: string;
    agentRole?: string;
    model?: string;
    apiUrl?: string;
    apiMethod?: 'POST' | 'GET' | 'PUT';
    apiKey?: string;
    apiType?: 'url' | 'api' | 'file' | 'telegram_user';
    fileName?: string;
    fileSize?: number;
    fileMimeType?: string;
    fileContent?: string;
  };
}

export interface AppSettings {
  restaurantNameEn: string;
  restaurantNameMy: string;
  theme: ThemeMode;
  backgroundPreset: BackgroundPresetId;
  customBackgroundUrl: string;
  language: Language;
}

export interface AnalyticsSummary {
  totalRevenue: number;
  todayRevenue: number;
  totalOrders: number;
  todayOrders: number;
  pendingOrders: number;
  approvedOrders: number;
  rejectedOrders: number;
  couponOrdersCount: number;
  regularOrdersCount: number;
  totalDiscountGiven: number;
  uniqueDailyBuyers: number;
  dailyTrend: Array<{
    date: string;
    label: string;
    revenue: number;
    orders: number;
    couponOrders: number;
  }>;
  topDishes: Array<{
    menuItemId: string;
    nameEn: string;
    nameMy: string;
    quantity: number;
    revenue: number;
  }>;
  locationBreakdown: Array<{
    location: string;
    orders: number;
    revenue: number;
  }>;
}

export interface UserGuideButton {
  id: string;
  labelEn: string;
  labelMy: string;
  answerEn: string;
  answerMy: string;
  active: boolean;
}

export interface UserGuideConfig {
  enabled: boolean;
  botNameEn: string;
  botNameMy: string;
  welcomeMessageEn: string;
  welcomeMessageMy: string;
  fallbackMessageEn: string;
  fallbackMessageMy: string;
  buttons: UserGuideButton[];
  updatedAt: string;
}

