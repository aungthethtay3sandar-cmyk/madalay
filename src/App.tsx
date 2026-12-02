import React, { useCallback, useEffect, useState } from 'react';
import { AccountModal } from './components/AccountModal';
import { AdminDashboard } from './components/AdminDashboard';
import { CartEntry, CustomerStorefront } from './components/CustomerStorefront';
import { NeonPlugLogin } from './components/NeonPlugLogin';
import { AdminTab, CustomerTab, Sidebar } from './components/Sidebar';
import { TopRightFab } from './components/TopRightFab';
import {
  DEFAULT_PAYMENT_CONFIG,
  DEFAULT_SETTINGS,
  DEFAULT_USER_GUIDE_CONFIG,
  INITIAL_INTEGRATIONS,
  INITIAL_MENU_30,
} from './lib/seedData';
import type {
  AnalyticsSummary,
  AppSettings,
  BackgroundPresetId,
  Coupon,
  CustomerLedgerRow,
  IntegrationNode,
  Language,
  MenuItem,
  MenuOrderHighlight,
  Order,
  PaymentConfig,
  PublicUser,
  UserGuideConfig,
} from './types';
import { apiFetch, setStoredSessionToken } from './utils/api';

const MASTER_ADMIN_EMAIL = 'aungthethtay3sandar@gmail.com';

interface BootstrapPayload {
  user: PublicUser | null;
  menu: MenuItem[];
  menuHighlights?: MenuOrderHighlight[];
  settings: AppSettings;
  paymentConfig?: PaymentConfig;
  userGuide?: UserGuideConfig;
  coupons: Coupon[];
  orders: Order[];
  integrations: IntegrationNode[];
  customersLedger: CustomerLedgerRow[];
  analytics: AnalyticsSummary | null;
}

function resolveEffectivePreset(
  _preset: BackgroundPresetId,
  theme: 'dark' | 'light'
): BackgroundPresetId {
  return theme === 'light' ? 'alabaster_day' : 'midnight_neon';
}

function getBackgroundStyle(customUrl: string): React.CSSProperties {
  if (customUrl.trim()) {
    return {
      backgroundColor: 'var(--app-bg)',
      backgroundImage: `linear-gradient(rgba(2,3,6,0.74), rgba(2,3,6,0.82)), url(${customUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed',
      color: 'var(--app-text)',
    };
  }
  return {
    backgroundColor: 'var(--app-bg)',
    backgroundImage: 'var(--app-bg-gradient)',
    color: 'var(--app-text)',
  };
}

export default function App() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [menu, setMenu] = useState<MenuItem[]>(INITIAL_MENU_30);
  const [menuHighlights, setMenuHighlights] = useState<MenuOrderHighlight[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig>(DEFAULT_PAYMENT_CONFIG);
  const [userGuide, setUserGuide] = useState<UserGuideConfig>(DEFAULT_USER_GUIDE_CONFIG);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customersLedger, setCustomersLedger] = useState<CustomerLedgerRow[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationNode[]>(INITIAL_INTEGRATIONS);

  const [loginLang, setLoginLang] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem('smg_guest_lang');
      return saved === 'my' ? 'my' : 'en';
    } catch {
      return 'en';
    }
  });
  const [guestTheme, setGuestTheme] = useState<'dark' | 'light' | null>(() => {
    try {
      const saved = window.localStorage.getItem('smg_guest_theme');
      return saved === 'light' || saved === 'dark' ? saved : null;
    } catch {
      return null;
    }
  });
  const [guestPreset, setGuestPreset] = useState<BackgroundPresetId | null>(() => {
    try {
      const saved = window.localStorage.getItem('smg_guest_preset');
      if (
        saved === 'midnight_neon' ||
        saved === 'charcoal_ember' ||
        saved === 'jade_obsidian' ||
        saved === 'warm_teak' ||
        saved === 'alabaster_day'
      ) {
        return saved;
      }
      return null;
    } catch {
      return null;
    }
  });
  const [loginOpen, setLoginOpen] = useState(false);
  const [adminTab, setAdminTab] = useState<AdminTab>('overview');
  const [customerTab, setCustomerTab] = useState<CustomerTab>('menu');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [inspectedNode, setInspectedNode] = useState<IntegrationNode | null>(null);
  const [cart, setCart] = useState<CartEntry[]>([]);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    window.setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 3800);
  }, []);

  const refreshData = useCallback(async () => {
    try {
      const data = await apiFetch<BootstrapPayload>('/api/bootstrap');
      setUser(data.user);
      setMenu(data.menu);
      setMenuHighlights(data.menuHighlights || []);
      setSettings(data.settings);
      if (data.paymentConfig) setPaymentConfig(data.paymentConfig);
      if (data.userGuide) {
        setUserGuide(data.userGuide);
        if (!data.userGuide.enabled) {
          setCustomerTab((prev) => (prev === 'guide' ? 'menu' : prev));
        }
      }
      setCoupons(data.coupons);
      setOrders(data.orders);
      setIntegrations(data.integrations);
      setCustomersLedger(data.customersLedger || []);
      setAnalytics(data.analytics || null);
    } catch (err: any) {
      console.error('Bootstrap refresh error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const isAdmin = Boolean(
    user &&
      user.role === 'admin' &&
      user.email.toLowerCase() === MASTER_ADMIN_EMAIL.toLowerCase()
  );

  // Live refresh on focus and periodically (5s signed in, 15s guest)
  useEffect(() => {
    const onFocus = () => {
      void refreshData();
    };
    window.addEventListener('focus', onFocus);
    const intervalMs = user ? 5000 : 15000;
    const intervalId = window.setInterval(() => {
      void refreshData();
    }, intervalMs);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.clearInterval(intervalId);
    };
  }, [user, refreshData]);

  const effectiveTheme: 'dark' | 'light' = user
    ? settings.backgroundPreset === 'alabaster_day'
      ? 'light'
      : settings.theme
    : guestTheme || (settings.backgroundPreset === 'alabaster_day' ? 'light' : settings.theme);

  const effectivePreset: BackgroundPresetId = resolveEffectivePreset(
    user ? settings.backgroundPreset : guestPreset || settings.backgroundPreset,
    effectiveTheme
  );

  const effectiveSettings: AppSettings = {
    ...settings,
    theme: effectiveTheme,
    backgroundPreset: effectivePreset,
    language: user ? settings.language : loginLang || settings.language,
  };

  // Keep Tailwind dark class and Color Theory CSS data-theme-preset synced dynamically
  useEffect(() => {
    const root = document.documentElement;
    if (loginOpen && !user) {
      root.classList.add('dark');
      root.setAttribute('data-theme-preset', 'midnight_neon');
    } else if (effectiveSettings.theme === 'light' || effectivePreset === 'alabaster_day') {
      root.classList.remove('dark');
      root.setAttribute('data-theme-preset', 'alabaster_day');
    } else {
      root.classList.add('dark');
      root.setAttribute('data-theme-preset', effectivePreset);
    }
  }, [effectiveSettings.theme, effectivePreset, loginOpen, user]);

  const handleGuestSettingsChange = (patch: Partial<AppSettings>) => {
    if (patch.theme) {
      setGuestTheme(patch.theme);
      try {
        window.localStorage.setItem('smg_guest_theme', patch.theme);
      } catch {
        // ignore
      }
      if (patch.theme === 'light') {
        setGuestPreset('alabaster_day');
      } else if (guestPreset === 'alabaster_day' || !guestPreset) {
        setGuestPreset('midnight_neon');
      }
    }
    if (patch.backgroundPreset) {
      setGuestPreset(patch.backgroundPreset);
      const syncedTheme = patch.backgroundPreset === 'alabaster_day' ? 'light' : 'dark';
      setGuestTheme(syncedTheme);
      try {
        window.localStorage.setItem('smg_guest_preset', patch.backgroundPreset);
        window.localStorage.setItem('smg_guest_theme', syncedTheme);
      } catch {
        // ignore
      }
    }
    if (patch.language) {
      setLoginLang(patch.language);
      try {
        window.localStorage.setItem('smg_guest_lang', patch.language);
      } catch {
        // ignore
      }
    }
  };

  const handleAuthenticated = async (authedUser: PublicUser) => {
    setUser(authedUser);
    setLoginOpen(false);
    setAdminTab('overview');
    setCustomerTab('menu');
    await refreshData();
  };

  const handleSignOut = async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore signout error
    }
    setStoredSessionToken(null);
    setUser(null);
    setOrders([]);
    setCoupons([]);
    setCustomersLedger([]);
    setAnalytics(null);
    setCart([]);
    setCustomerTab('menu');
    setLoginOpen(false);
  };

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: 'var(--app-bg)', color: 'var(--app-accent)' }}
      >
        <div
          className="w-10 h-10 rounded-full border-2 animate-spin"
          style={{
            borderColor: 'var(--app-accent-soft)',
            borderTopColor: 'var(--app-accent)',
          }}
        />
      </div>
    );
  }

  if (loginOpen && !user) {
    return (
      <NeonPlugLogin
        language={loginLang}
        onToggleLanguage={() =>
          handleGuestSettingsChange({ language: loginLang === 'en' ? 'my' : 'en' })
        }
        onAuthenticated={handleAuthenticated}
        onClose={() => setLoginOpen(false)}
      />
    );
  }

  const activeLanguage = effectiveSettings.language || 'en';
  const pendingOrdersCount = orders.filter((o) => o.status === 'pending').length;
  const cartCount = cart.reduce((acc, c) => acc + c.quantity, 0);

  return (
    <div
      className="min-h-screen w-full flex transition-colors duration-300"
      style={getBackgroundStyle(effectiveSettings.customBackgroundUrl)}
    >
      {/* Leftmost Glass Navigation Sidebar */}
      <Sidebar
        user={user}
        settings={effectiveSettings}
        language={activeLanguage}
        integrations={integrations}
        activeTab={isAdmin ? adminTab : customerTab}
        pendingOrdersCount={pendingOrdersCount}
        cartCount={cartCount}
        userGuideEnabled={userGuide.enabled}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        onSelectTab={(tab) => {
          if (isAdmin) setAdminTab(tab as AdminTab);
          else setCustomerTab(tab as CustomerTab);
        }}
        onInspectIntegration={(node) => {
          if (isAdmin) setInspectedNode(node);
        }}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onOpenLogin={() => setLoginOpen(true)}
        onSignOut={handleSignOut}
      />

      {/* Right Main Area */}
      {isAdmin && user ? (
        <AdminDashboard
          activeTab={adminTab}
          user={user}
          language={activeLanguage}
          settings={effectiveSettings}
          paymentConfig={paymentConfig}
          userGuide={userGuide}
          menu={menu}
          orders={orders}
          coupons={coupons}
          customersLedger={customersLedger}
          analytics={analytics}
          integrations={integrations}
          onOpenIntegration={(node) => setInspectedNode(node)}
          onRefresh={refreshData}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onNotify={notify}
        />
      ) : (
        <CustomerStorefront
          activeTab={customerTab}
          user={user}
          language={activeLanguage}
          settings={effectiveSettings}
          paymentConfig={paymentConfig}
          userGuide={userGuide}
          menu={menu}
          menuHighlights={menuHighlights}
          orders={orders}
          coupons={coupons}
          cart={cart}
          onUpdateCart={setCart}
          onRefresh={refreshData}
          onSelectTab={setCustomerTab}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          onOpenLogin={() => setLoginOpen(true)}
          onGuestSettingsChange={handleGuestSettingsChange}
          onNotify={notify}
        />
      )}

      {/* Top-Right Circular Cascading FAB + (+) Node Connector (Admin only) */}
      {isAdmin && (
        <TopRightFab
          isAdmin={isAdmin}
          language={activeLanguage}
          restaurantName={effectiveSettings.restaurantNameEn}
          adminName={user?.name || 'Admin'}
          integrations={integrations}
          orders={orders}
          inspectedNode={inspectedNode}
          onClearInspected={() => setInspectedNode(null)}
          onIntegrationsUpdated={refreshData}
          onNotify={notify}
        />
      )}

      {/* Bottom-Left Profile Modal */}
      {profileModalOpen && user && (
        <AccountModal
          user={user}
          language={activeLanguage}
          onClose={() => setProfileModalOpen(false)}
          onUpdated={(u) => setUser(u)}
          onNotify={notify}
        />
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-[70] px-4 py-3 rounded-xl border shadow-xl text-xs font-semibold backdrop-blur-md transition-all ${
            toast.type === 'error'
              ? 'bg-rose-950/90 border-rose-500/60 text-rose-100'
              : 'glass-panel border-[var(--app-accent-border)]'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
