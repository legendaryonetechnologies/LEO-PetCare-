import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  PawPrint,
  CalendarDays,
  Sparkles,
  Package,
  ReceiptIndianRupee,
  ClipboardCheck,
  BarChart3,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Menu,
  X,
  Building2,
  ShieldCheck,
  ChevronDown,
} from 'lucide-react';
import { usePetCareStore } from '@/store/usePetCareStore';
import { computeNotifications } from '@/store/selectors';
import { canAccess, ROLE_LABELS } from '@/lib/permissions';
import type { ModuleKey, UserRole } from '@/types';
import { BrandLogo, Badge } from '@/components/ui';

interface NavItem {
  key: ModuleKey;
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'operations' | 'commerce' | 'insights';
}

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Dashboard', to: '/', icon: LayoutDashboard, group: 'operations' },
  { key: 'customers', label: 'Customers & Pets', to: '/customers', icon: PawPrint, group: 'operations' },
  { key: 'appointments', label: 'Appointments', to: '/appointments', icon: CalendarDays, group: 'operations' },
  { key: 'groomingNotes', label: 'Grooming Notes', to: '/grooming-notes', icon: ClipboardCheck, group: 'operations' },
  { key: 'packages', label: 'Service Packages', to: '/packages', icon: Sparkles, group: 'commerce' },
  { key: 'inventory', label: 'Retail & Stock', to: '/inventory', icon: Package, group: 'commerce' },
  { key: 'billing', label: 'Billing & Members', to: '/billing', icon: ReceiptIndianRupee, group: 'commerce' },
  { key: 'reports', label: 'Report Center', to: '/reports', icon: BarChart3, group: 'insights' },
  { key: 'settings', label: 'Settings', to: '/settings', icon: Settings, group: 'insights' },
];

const GROUP_LABELS: Record<NavItem['group'], string> = {
  operations: 'Salon & Pet Care',
  commerce: 'Retail & Billing',
  insights: 'Analytics & System',
};

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Dashboard',
  '/customers': 'Customers & Pet Profiles',
  '/appointments': 'Grooming Appointments',
  '/packages': 'Service Packages',
  '/inventory': 'Retail Catalogue & Stock',
  '/billing': 'Billing & Memberships',
  '/grooming-notes': 'Grooming Notes & Supplies',
  '/reports': 'Report Center',
  '/settings': 'Settings & Demo Controls',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const state = usePetCareStore();
  const { preferences, branches, customers, pets, products, appointments, invoices } = state;

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);

  const notifications = useMemo(() => computeNotifications(state), [state]);

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
  }, [preferences.theme]);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: Array<{ label: string; sub: string; badge: string; to: string }> = [];

    for (const p of pets) {
      if (p.archived) continue;
      if (p.name.toLowerCase().includes(q) || p.breed.toLowerCase().includes(q) || p.refId.toLowerCase().includes(q)) {
        const owner = customers.find((c) => c.id === p.customerId);
        results.push({ label: p.name, sub: `${p.species} • ${p.breed} • ${owner?.name ?? ''}`, badge: 'Pet', to: `/customers?pet=${p.id}` });
      }
    }
    for (const c of customers) {
      if (c.archived) continue;
      if (c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q) || c.refId.toLowerCase().includes(q)) {
        results.push({ label: c.name, sub: `${c.refId} • ${c.phone}`, badge: 'Owner', to: `/customers?customer=${c.id}` });
      }
    }
    for (const prod of products) {
      if (prod.archived) continue;
      if (prod.name.toLowerCase().includes(q) || prod.sku.toLowerCase().includes(q) || prod.barcode.includes(q)) {
        results.push({ label: prod.name, sub: `${prod.sku} • ₹${prod.price}`, badge: 'SKU', to: `/inventory?q=${encodeURIComponent(prod.sku)}` });
      }
    }
    for (const a of appointments) {
      if (a.archived) continue;
      if (a.refId.toLowerCase().includes(q) || a.serviceNameSnapshot.toLowerCase().includes(q)) {
        results.push({ label: a.refId, sub: `${a.serviceNameSnapshot} • ${a.status.replace('_', ' ')}`, badge: 'Appt', to: `/appointments?highlight=${a.id}` });
      }
    }
    for (const inv of invoices) {
      if (inv.archived) continue;
      if (inv.refId.toLowerCase().includes(q)) {
        results.push({ label: inv.refId, sub: `₹${inv.grandTotal.toFixed(2)} • ${inv.status}`, badge: 'Bill', to: `/billing?invoice=${inv.id}` });
      }
    }
    return results.slice(0, 8);
  }, [searchQuery, pets, customers, products, appointments, invoices]);

  const currentTitle = ROUTE_TITLES[location.pathname] ?? 'LEO PetCare';
  const collapsed = preferences.sidebarCollapsed;

  const visibleNav = NAV_ITEMS.filter((item) => canAccess(preferences.activeRole, item.key, 'view'));
  const groups: Array<NavItem['group']> = ['operations', 'commerce', 'insights'];

  const sidebarContent = (isMobile = false) => (
    <div className="flex flex-col h-full">
      <div className={`px-3.5 py-4 border-b border-line flex items-center ${collapsed && !isMobile ? 'justify-center' : 'justify-between'}`}>
        <BrandLogo size="md" showText={!collapsed || isMobile} />
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink hover:bg-lavender-100/60"
          >
            <X className="w-5 h-5" />
          </button>
        ) : null}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4" aria-label="Main navigation">
        {groups.map((grp) => {
          const items = visibleNav.filter((n) => n.group === grp);
          if (!items.length) return null;
          return (
            <div key={grp} className="space-y-1">
              {(!collapsed || isMobile) && (
                <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  {GROUP_LABELS[grp]}
                </div>
              )}
              {items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.key}
                    to={item.to}
                    end={item.to === '/'}
                    title={collapsed && !isMobile ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-lavender-600 text-white shadow-xs'
                          : 'text-ink-secondary hover:bg-lavender-100/70 dark:hover:bg-lavender-900/30 hover:text-ink'
                      } ${collapsed && !isMobile ? 'justify-center' : ''}`
                    }
                  >
                    <Icon className="w-4.5 h-4.5 shrink-0" />
                    {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* Bottom demo status & collapse control */}
      <div className="p-2.5 border-t border-line space-y-2">
        {(!collapsed || isMobile) && (
          <div className="rounded-xl bg-mint-50 dark:bg-mint-900/20 border border-mint-200 dark:border-mint-800/50 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-mint-800 dark:text-mint-300">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              Frontend Demo Mode
            </div>
            <p className="text-[10.5px] text-mint-700/80 dark:text-mint-400/80 mt-0.5 leading-snug">
              Data persisted locally in browser. Simulated roles &amp; alerts.
            </p>
          </div>
        )}
        {!isMobile && (
          <button
            type="button"
            onClick={() => state.setSidebarCollapsed(!collapsed)}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-xs font-medium text-ink-muted hover:text-ink hover:bg-lavender-100/60 dark:hover:bg-lavender-900/30 transition-colors cursor-pointer"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <><ChevronLeft className="w-4 h-4" /> Collapse</>}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-ink">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:flex flex-col shrink-0 surface-card border-r border-line sticky top-0 h-screen transition-all duration-200 ${
          collapsed ? 'w-[70px]' : 'w-[244px]'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileOpen && (
        <div
          className="no-print fixed inset-0 z-50 lg:hidden flex bg-slate-950/50 backdrop-blur-[1px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <aside className="w-[260px] max-w-[85vw] h-full surface-card border-r border-line shadow-2xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header */}
        <header className="no-print sticky top-0 z-30 surface-card border-b border-line px-3 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-xl text-ink-secondary hover:bg-lavender-100/70 dark:hover:bg-lavender-900/30"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-muted">
                <span>LEO PetCare</span>
                <span>/</span>
                <span className="text-lavender-600 dark:text-lavender-400 truncate">{currentTitle}</span>
              </div>
              <h1 className="font-display font-bold text-sm sm:text-base text-ink truncate leading-tight">
                {currentTitle}
              </h1>
            </div>
          </div>

          {/* Global Search */}
          <div ref={searchRef} className="hidden md:block relative flex-1 max-w-md mx-2">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => setSearchFocused(true)}
              placeholder="Lookup pet, owner, SKU, appointment, invoice…"
              aria-label="Global search"
              className="w-full rounded-xl border border-line bg-[var(--bg-subtle)] pl-9 pr-3 py-1.5 text-sm text-ink placeholder:text-ink-muted focus:border-lavender-500 focus:bg-[var(--bg-surface)] focus:ring-2 focus:ring-lavender-500/20 outline-none transition"
            />
            {searchFocused && searchQuery.trim().length >= 2 && (
              <div className="absolute left-0 right-0 mt-1.5 surface-card rounded-2xl border border-line shadow-xl overflow-hidden z-40">
                {searchResults.length === 0 ? (
                  <div className="p-4 text-xs text-ink-muted text-center">No matching records found.</div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)] max-h-80 overflow-y-auto">
                    {searchResults.map((r, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          setSearchFocused(false);
                          setSearchQuery('');
                          navigate(r.to);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-lavender-50 dark:hover:bg-lavender-900/25 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ink truncate">{r.label}</div>
                          <div className="text-xs text-ink-muted truncate">{r.sub}</div>
                        </div>
                        <Badge tone="lavender">{r.badge}</Badge>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Branch Filter */}
            <div className="hidden xl:flex items-center gap-1.5 rounded-xl border border-line bg-[var(--bg-subtle)] px-2.5 py-1.5">
              <Building2 className="w-3.5 h-3.5 text-lavender-600 dark:text-lavender-400 shrink-0" />
              <select
                value={preferences.activeBranchId}
                onChange={(e) => state.setActiveBranch(e.target.value)}
                aria-label="Select branch filter"
                className="bg-transparent text-xs font-semibold text-ink outline-none cursor-pointer pr-1"
              >
                <option value="all" className="bg-[var(--bg-surface)]">All Branches</option>
                {branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id} className="bg-[var(--bg-surface)]">
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Role Switcher */}
            <div className="relative hidden sm:flex items-center gap-1 rounded-xl border border-lavender-200 dark:border-lavender-800/60 bg-lavender-50 dark:bg-lavender-900/25 px-2.5 py-1.5">
              <select
                value={preferences.activeRole}
                onChange={(e) => state.setActiveRole(e.target.value as UserRole)}
                aria-label="Switch demo role"
                title="Simulated frontend role switcher (demo only)"
                className="bg-transparent text-xs font-semibold text-lavender-800 dark:text-lavender-200 outline-none cursor-pointer appearance-none pr-4"
              >
                {(Object.keys(ROLE_LABELS) as UserRole[]).map((role) => (
                  <option key={role} value={role} className="bg-[var(--bg-surface)] text-ink">
                    {ROLE_LABELS[role]} (Demo)
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-lavender-600 dark:text-lavender-300 pointer-events-none absolute right-2" />
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={() => state.setTheme(preferences.theme === 'light' ? 'dark' : 'light')}
              aria-label={`Switch to ${preferences.theme === 'light' ? 'dark' : 'light'} mode`}
              className="p-2 rounded-xl border border-line surface-card hover:bg-lavender-50 dark:hover:bg-lavender-900/25 text-ink-secondary cursor-pointer"
            >
              {preferences.theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4 text-amber-400" />}
            </button>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Open notifications"
                className="relative p-2 rounded-xl border border-line surface-card hover:bg-lavender-50 dark:hover:bg-lavender-900/25 text-ink-secondary cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4.5 h-4.5 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
                    {notifications.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] surface-card rounded-2xl border border-line shadow-2xl overflow-hidden z-40">
                  <div className="px-4 py-3 border-b border-line flex items-center justify-between">
                    <span className="font-display font-bold text-sm text-ink">Alerts &amp; Reminders</span>
                    <Badge tone="lavender">{notifications.length} active</Badge>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                    {notifications.length === 0 ? (
                      <div className="p-5 text-center text-xs text-ink-muted">All caught up! No active alerts.</div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            navigate(n.linkTo);
                          }}
                          className="w-full px-4 py-3 text-left hover:bg-lavender-50 dark:hover:bg-lavender-900/20 cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-ink">{n.title}</span>
                            <Badge tone={n.severity === 'danger' ? 'rose' : n.severity === 'warning' ? 'amber' : 'sky'}>
                              {n.type.replace('_', ' ')}
                            </Badge>
                          </div>
                          <p className="text-[11.5px] text-ink-muted mt-1 leading-snug">{n.message}</p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
