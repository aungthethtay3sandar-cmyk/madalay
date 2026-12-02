import React from 'react';
import {
  Bot,
  ChefHat,
  CreditCard,
  Crown,
  FileSpreadsheet,
  HelpCircle,
  LayoutDashboard,
  Link2,
  LogIn,
  LogOut,
  Send,
  Settings,
  ShoppingBag,
  Sparkles,
  Tag,
  User as UserIcon,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { t } from '../i18n/translations';
import type {
  AppSettings,
  IntegrationNode,
  Language,
  PublicUser,
} from '../types';
import { RippleButton } from './RippleButton';

export type AdminTab =
  | 'overview'
  | 'orders'
  | 'customers'
  | 'payments'
  | 'menu'
  | 'coupons'
  | 'ai_agent'
  | 'user_guide'
  | 'settings';

export type CustomerTab = 'menu' | 'orders' | 'coupons' | 'guide' | 'settings';

interface SidebarProps {
  user: PublicUser | null;
  settings: AppSettings;
  language: Language;
  integrations: IntegrationNode[];
  activeTab: string;
  pendingOrdersCount: number;
  cartCount: number;
  userGuideEnabled?: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onSelectTab: (tab: string) => void;
  onInspectIntegration: (node: IntegrationNode) => void;
  onOpenProfileModal: () => void;
  onOpenLogin?: () => void;
  onSignOut: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  settings,
  language,
  integrations,
  activeTab,
  pendingOrdersCount,
  cartCount,
  userGuideEnabled = true,
  mobileOpen,
  onCloseMobile,
  onSelectTab,
  onInspectIntegration,
  onOpenProfileModal,
  onOpenLogin,
  onSignOut,
}) => {
  const isAdmin = user?.role === 'admin';
  const isVip = user?.accountTier === 'vip_coupon';

  const adminNav: Array<{ id: AdminTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: t(language, 'navOverview'), icon: <LayoutDashboard className="w-4 h-4" /> },
    {
      id: 'orders',
      label: t(language, 'navOrders'),
      icon: <ShoppingBag className="w-4 h-4" />,
      badge: pendingOrdersCount > 0 ? pendingOrdersCount : undefined,
    },
    { id: 'customers', label: t(language, 'navCustomers'), icon: <Users className="w-4 h-4" /> },
    { id: 'payments', label: t(language, 'navPayments'), icon: <CreditCard className="w-4 h-4" /> },
    { id: 'menu', label: t(language, 'navMenu'), icon: <UtensilsCrossed className="w-4 h-4" /> },
    { id: 'coupons', label: t(language, 'navCoupons'), icon: <Tag className="w-4 h-4" /> },
    { id: 'ai_agent', label: t(language, 'navAiAgent'), icon: <Bot className="w-4 h-4" /> },
    { id: 'user_guide', label: t(language, 'navUserGuide'), icon: <HelpCircle className="w-4 h-4" /> },
    { id: 'settings', label: t(language, 'navSettings'), icon: <Settings className="w-4 h-4" /> },
  ];

  const customerNav: Array<{ id: CustomerTab; label: string; icon: React.ReactNode; badge?: number }> = [
    {
      id: 'menu',
      label: t(language, 'customerNavMenu'),
      icon: <ChefHat className="w-4 h-4" />,
      badge: cartCount > 0 ? cartCount : undefined,
    },
    { id: 'orders', label: t(language, 'customerNavOrders'), icon: <ShoppingBag className="w-4 h-4" /> },
    { id: 'coupons', label: t(language, 'customerNavCoupons'), icon: <Tag className="w-4 h-4" /> },
    ...(userGuideEnabled
      ? [{ id: 'guide' as CustomerTab, label: t(language, 'customerNavGuide'), icon: <HelpCircle className="w-4 h-4" /> }]
      : []),
    { id: 'settings', label: t(language, 'customerNavSettings'), icon: <Settings className="w-4 h-4" /> },
  ];

  const navItems = isAdmin ? adminNav : customerNav;

  const serviceIcon = (type: IntegrationNode['type']) => {
    if (type === 'api') return <Link2 className="w-3.5 h-3.5 text-[var(--app-magenta-text)]" />;
    if (type === 'telegram') return <Send className="w-3.5 h-3.5 text-[var(--app-accent-text)]" />;
    if (type === 'google_sheet') return <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-500" />;
    return <Sparkles className="w-3.5 h-3.5 text-[var(--app-accent-text)]" />;
  };

  const content = (
    <aside className="glass-sidebar w-[276px] h-full flex flex-col justify-between relative overflow-hidden">
      {/* Subtle top-edge liquid glass specular highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-32 opacity-60"
        style={{
          background:
            'radial-gradient(ellipse at 30% 0%, var(--app-accent-soft), transparent 72%)',
        }}
      />

      {/* Top Zone (Focus selector: aside > div:nth-of-type(1)): Glass Header + Connected Services */}
      <div className="relative z-10 p-4 border-b border-[var(--app-glass-border)] bg-[var(--app-glass-elevated)] backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/src/assets/images/restaurant_logo_emblem_1794755921418.jpg"
              alt="Shwe Mandalay Grill"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover shadow-md shrink-0"
              style={{ border: '1.5px solid var(--app-accent-border)' }}
            />
            <div className="min-w-0">
              <div className="font-display font-bold text-base leading-tight truncate text-[var(--app-text)]">
                {language === 'my' ? settings.restaurantNameMy : settings.restaurantNameEn}
              </div>
              <div className="text-[11px] text-[var(--app-text-muted)] truncate mt-0.5">
                {t(language, 'brandSubtitle')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="lg:hidden glass-btn glass-btn-secondary p-1.5 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Connected Service Glass Buttons directly underneath main restaurant logo (Admin only) */}
        {isAdmin && (
          <div className="mt-3 pt-3 border-t border-[var(--app-glass-border)]">
            <div className="text-[11px] font-medium text-[var(--app-text-muted)] mb-2">
              {t(language, 'connectedServices')}
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {integrations.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => onInspectIntegration(node)}
                  title={`${node.name} (${node.connected ? 'Connected' : 'Setup required'})`}
                  className={`glass-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-medium cursor-pointer ${
                    node.connected
                      ? 'bg-[var(--app-accent-soft)] border-[var(--app-accent-border)] text-[var(--app-text)]'
                      : 'glass-btn-secondary opacity-80 hover:opacity-100'
                  }`}
                  style={
                    node.connected
                      ? {
                          background: 'var(--app-accent-soft)',
                          borderColor: 'var(--app-accent-border)',
                        }
                      : undefined
                  }
                >
                  {serviceIcon(node.type)}
                  <span className="max-w-[90px] truncate">
                    {node.type === 'api'
                      ? node.name || 'API'
                      : node.type === 'telegram'
                        ? 'Telegram'
                        : node.type === 'google_sheet'
                          ? 'Sheets'
                          : 'AI Agent'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Middle Zone (Focus selector: aside > nav:nth-of-type(1)): Liquid Glass Navigation Menu */}
      <nav className="relative z-10 flex-1 overflow-y-auto p-3 space-y-1.5 bg-transparent">
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <RippleButton
              key={item.id}
              variant={active ? 'primary' : 'ghost'}
              onClick={() => {
                onSelectTab(item.id);
                onCloseMobile();
              }}
              className={`w-full !justify-between px-3.5 py-2.5 text-sm ${
                active
                  ? 'font-semibold'
                  : 'text-[var(--app-text-muted)] hover:text-[var(--app-text)] hover:bg-[var(--app-glass-hover)]'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span
                  className={
                    active ? 'opacity-100' : 'text-[var(--app-text-muted)] opacity-85'
                  }
                >
                  {item.icon}
                </span>
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge !== undefined && (
                <span
                  className="font-mono-tabular text-[11px] font-bold px-2 py-0.5 rounded-md border"
                  style={{
                    background: active ? 'rgba(255,255,255,0.16)' : 'var(--app-magenta-soft)',
                    borderColor: active ? 'var(--btn-primary-border)' : 'var(--app-magenta-border)',
                    color: active ? 'var(--btn-primary-text)' : 'var(--app-magenta-text)',
                  }}
                >
                  {item.badge}
                </span>
              )}
            </RippleButton>
          );
        })}
      </nav>

      {/* Bottom-Left Corner: Frosted Glass Profile Dock */}
      <div
        className="relative z-10 p-3.5 m-3 rounded-2xl glass-surface-sub transition-all"
        style={{
          borderColor: isAdmin
            ? 'var(--app-accent-border)'
            : isVip
              ? 'var(--app-magenta-border)'
              : 'var(--app-glass-border)',
          boxShadow: 'inset 0 1px 0 var(--app-glass-highlight)',
        }}
      >
        {user ? (
          <>
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2"
                style={{
                  background: isVip && !isAdmin ? 'var(--app-magenta-soft)' : 'var(--app-accent-soft)',
                  borderColor: isVip && !isAdmin ? 'var(--app-magenta-border)' : 'var(--app-accent-border)',
                  color: isVip && !isAdmin ? 'var(--app-magenta-text)' : 'var(--app-accent-text)',
                }}
              >
                {isVip && !isAdmin ? (
                  <Crown className="w-5 h-5" />
                ) : (
                  <UserIcon className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-sm truncate text-[var(--app-text)]">
                  {user.name}
                </div>
                <div className="text-[11px] text-[var(--app-text-muted)] truncate">
                  {user.email}
                </div>
                <div
                  className="text-[11px] font-semibold mt-0.5"
                  style={{
                    color: isAdmin
                      ? 'var(--app-accent-text)'
                      : isVip
                        ? 'var(--app-magenta-text)'
                        : 'var(--app-text-muted)',
                  }}
                >
                  {isAdmin
                    ? t(language, 'masterAdmin')
                    : isVip
                      ? t(language, 'vipAccount')
                      : t(language, 'standardAccount')}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mt-3">
              <RippleButton
                variant="secondary"
                onClick={onOpenProfileModal}
                className="px-2.5 py-1.5 text-xs"
              >
                <Settings className="w-3.5 h-3.5" />
                <span className="truncate">{language === 'my' ? 'ပရိုဖိုင်' : 'Account'}</span>
              </RippleButton>
              <RippleButton
                variant="danger"
                onClick={onSignOut}
                className="px-2.5 py-1.5 text-xs"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="truncate">{t(language, 'signOut')}</span>
              </RippleButton>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 border-2"
                style={{
                  background: 'var(--app-accent-soft)',
                  borderColor: 'var(--app-accent-border)',
                  color: 'var(--app-accent-text)',
                }}
              >
                <UserIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-sm truncate text-[var(--app-text)]">
                  {language === 'my' ? 'ဧည့်သည်တော်' : 'Website Visitor'}
                </div>
                <div className="text-[11px] text-[var(--app-text-muted)] truncate">
                  {language === 'my'
                    ? 'အော်ဒါတင်ရန် အကောင့်ဝင်ပါ'
                    : 'Sign in to order or manage'}
                </div>
              </div>
            </div>

            <RippleButton
              variant="primary"
              onClick={() => {
                onOpenLogin?.();
                onCloseMobile();
              }}
              className="w-full mt-3 px-3 py-2 text-xs font-semibold"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{language === 'my' ? 'အကောင့်ဝင်မည် / ဖွင့်မည်' : 'Sign In / Register'}</span>
            </RippleButton>
          </>
        )}
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop persistent left glass rail */}
      <div className="hidden lg:block h-screen sticky top-0 shrink-0 z-30">{content}</div>

      {/* Mobile slide-over glass drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
