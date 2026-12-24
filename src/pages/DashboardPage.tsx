import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  Users,
  IndianRupee,
  AlertTriangle,
  Clock,
  ArrowRight,
  Plus,
  PawPrint,
  Package,
  ReceiptIndianRupee,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { isToday, parseISO, subDays, format } from 'date-fns';
import { usePetCareStore } from '@/store/usePetCareStore';
import {
  filterByBranch,
  getLowStockProducts,
  getOverduePickups,
  getRepeatCustomersCount,
  getRetailSalesSummary,
  getUpcomingAppointments,
  getExpiringProducts,
} from '@/store/selectors';
import { formatINR, formatTimeDisplay, formatDateTimeDisplay, getBranchStock } from '@/lib/utils';
import { Badge, Button, StatusChip } from '@/components/ui';

const PIE_COLORS = ['#7c3aed', '#10b981', '#a78bfa', '#34d399', '#f59e0b', '#f43f5e'];

export function DashboardPage() {
  const navigate = useNavigate();
  const state = usePetCareStore();
  const branchId = state.preferences.activeBranchId;

  const upcoming = useMemo(() => getUpcomingAppointments(state, branchId), [state, branchId]);
  const overduePickups = useMemo(() => getOverduePickups(state, branchId), [state, branchId]);
  const lowStock = useMemo(() => getLowStockProducts(state, branchId), [state, branchId]);
  const expiring = useMemo(() => getExpiringProducts(state), [state]);
  const repeatCustomers = useMemo(() => getRepeatCustomersCount(state, branchId), [state, branchId]);
  const branchInvoices = useMemo(() => filterByBranch(state.invoices, branchId), [state.invoices, branchId]);
  const salesSummary = useMemo(() => getRetailSalesSummary(branchInvoices), [branchInvoices]);

  const todaysAppts = useMemo(
    () =>
      filterByBranch(state.appointments, branchId)
        .filter((a) => !a.archived && isToday(parseISO(a.startTime)))
        .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()),
    [state.appointments, branchId],
  );

  // Revenue trend over last 7 days computed from real stored invoices
  const revenueChartData = useMemo(() => {
    const days = Array.from({ length: 7 }, (_, i) => subDays(new Date(), 6 - i));
    return days.map((d) => {
      const key = format(d, 'yyyy-MM-dd');
      const dayInvoices = branchInvoices.filter(
        (inv) => !inv.archived && inv.status !== 'voided' && inv.status !== 'draft' && inv.issueDate === key,
      );
      let retail = 0;
      let grooming = 0;
      for (const inv of dayInvoices) {
        for (const li of inv.lineItems) {
          const val = li.quantity * li.rate - li.discountAmount;
          if (li.type === 'product') retail += val;
          else grooming += val;
        }
      }
      return {
        label: format(d, 'dd MMM'),
        Retail: Math.round(retail),
        Grooming: Math.round(grooming),
      };
    });
  }, [branchInvoices]);

  // Appointment status breakdown
  const statusChartData = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of filterByBranch(state.appointments, branchId)) {
      if (a.archived) continue;
      const label = a.status.replace('_', ' ');
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([name, value]) => ({ name, value }));
  }, [state.appointments, branchId]);

  const kpis = [
    {
      label: 'Upcoming Grooming',
      value: String(upcoming.length),
      sub: `${todaysAppts.length} scheduled today`,
      icon: CalendarDays,
      accent: 'bg-lavender-100 text-lavender-700 dark:bg-lavender-900/40 dark:text-lavender-300',
      onClick: () => navigate('/appointments'),
    },
    {
      label: 'Repeat Customers',
      value: String(repeatCustomers),
      sub: `of ${state.customers.filter((c) => !c.archived).length} total owners`,
      icon: Users,
      accent: 'bg-mint-100 text-mint-700 dark:bg-mint-900/40 dark:text-mint-300',
      onClick: () => navigate('/customers'),
    },
    {
      label: 'Retail & Grooming Sales',
      value: formatINR(salesSummary.totalBilled),
      sub: `Retail: ${formatINR(salesSummary.retailRevenue)}`,
      icon: IndianRupee,
      accent: 'bg-lavender-100 text-lavender-700 dark:bg-lavender-900/40 dark:text-lavender-300',
      onClick: () => navigate('/reports'),
    },
    {
      label: 'Low Stock SKUs',
      value: String(lowStock.length),
      sub: `${expiring.length} expiring soon`,
      icon: AlertTriangle,
      accent: lowStock.length > 0
        ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
        : 'bg-mint-100 text-mint-700 dark:bg-mint-900/40 dark:text-mint-300',
      onClick: () => navigate('/inventory?filter=low_stock'),
    },
    {
      label: 'Overdue Pickups',
      value: String(overduePickups.length),
      sub: overduePickups.length > 0 ? 'Waiting at pickup desk' : 'All pickups on time',
      icon: Clock,
      accent: overduePickups.length > 0
        ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
        : 'bg-mint-100 text-mint-700 dark:bg-mint-900/40 dark:text-mint-300',
      onClick: () => navigate('/appointments?status=ready'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Quick Actions Banner */}
      <div className="surface-card rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-lavender-200/80 dark:border-lavender-800/40">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-lavender-700 dark:text-lavender-300 bg-lavender-100 dark:bg-lavender-900/40 px-2.5 py-0.5 rounded-full mb-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            {state.settings.productName} • {branchId === 'all' ? 'All Tamil Nadu Branches' : state.branches.find((b) => b.id === branchId)?.name}
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-ink">
            Salon &amp; Retail Operations Today
          </h2>
          <p className="text-sm text-ink-secondary mt-0.5">
            Track grooming slots, ready pickups, branch-aware stock, and live counter billing.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => navigate('/appointments?new=1')}>
            <Plus className="w-4 h-4" /> Book Grooming
          </Button>
          <Button size="sm" variant="mint" onClick={() => navigate('/customers?newPet=1')}>
            <PawPrint className="w-4 h-4" /> New Pet
          </Button>
          <Button size="sm" variant="secondary" onClick={() => navigate('/billing?new=1')}>
            <ReceiptIndianRupee className="w-4 h-4" /> New Bill
          </Button>
          <Button size="sm" variant="outline" onClick={() => navigate('/inventory')}>
            <Package className="w-4 h-4" /> SKU Lookup
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              className="surface-card rounded-2xl p-4 text-left hover:border-lavender-400 dark:hover:border-lavender-600 transition-all hover:shadow-sm group cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">{kpi.label}</span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${kpi.accent}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3">
                <div className="font-display text-2xl font-bold text-ink tracking-tight">{kpi.value}</div>
                <div className="flex items-center justify-between gap-1 mt-1">
                  <span className="text-[11.5px] text-ink-muted truncate">{kpi.sub}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-lavender-500 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-bold text-base text-ink">7-Day Revenue Trend</h3>
              <p className="text-xs text-ink-muted">Computed from posted invoices (INR ₹, excl. voided &amp; drafts)</p>
            </div>
            <Badge tone="lavender">Live Store</Badge>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueChartData} margin={{ top: 5, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Bar dataKey="Retail" fill="#10b981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Grooming" fill="#7c3aed" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="mb-3">
            <h3 className="font-display font-bold text-base text-ink">Appointment Stages</h3>
            <p className="text-xs text-ink-muted">Current distribution across salon workflow</p>
          </div>
          {statusChartData.length === 0 ? (
            <div className="h-[240px] flex items-center justify-center text-sm text-ink-muted">No appointments in view.</div>
          ) : (
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusChartData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={3}
                  >
                    {statusChartData.map((_, i) => (
                      <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-wrap justify-center gap-2 -mt-2">
                {statusChartData.map((entry, i) => (
                  <span key={entry.name} className="inline-flex items-center gap-1.5 text-[11px] text-ink-secondary capitalize">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                    {entry.name} ({entry.value})
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Operational Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Today's Schedule */}
        <div className="xl:col-span-2 surface-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-line flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-base text-ink">Today&apos;s Grooming Schedule</h3>
              <p className="text-xs text-ink-muted">{todaysAppts.length} appointment(s) today</p>
            </div>
            <Button size="xs" variant="ghost" onClick={() => navigate('/appointments')}>
              Open Calendar <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
          {todaysAppts.length === 0 ? (
            <div className="p-8 text-center text-sm text-ink-muted">No appointments scheduled for today in this branch.</div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] overflow-x-auto">
              {todaysAppts.map((apt) => {
                const pet = state.pets.find((p) => p.id === apt.petId);
                const owner = state.customers.find((c) => c.id === apt.customerId);
                const groomer = state.staff.find((s) => s.id === apt.groomerId);
                return (
                  <button
                    key={apt.id}
                    type="button"
                    onClick={() => navigate(`/appointments?highlight=${apt.id}`)}
                    className="w-full px-5 py-3.5 hover:bg-lavender-50/70 dark:hover:bg-lavender-900/15 flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-xs shrink-0"
                        style={{ backgroundColor: pet?.avatarColor ?? '#7c3aed' }}
                      >
                        {(pet?.name ?? 'P').slice(0, 2).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-ink truncate">
                          {pet?.name ?? 'Pet'} <span className="font-normal text-ink-muted">• {apt.serviceNameSnapshot}</span>
                        </div>
                        <div className="text-xs text-ink-muted truncate">
                          {owner?.name} • Groomer: {groomer?.name ?? 'Unassigned'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right hidden sm:block">
                        <div className="text-xs font-semibold text-ink">
                          {formatTimeDisplay(apt.startTime)} – {formatTimeDisplay(apt.endTime)}
                        </div>
                        <div className="text-[11px] text-ink-muted">{formatINR(apt.priceSnapshot)}</div>
                      </div>
                      <StatusChip status={apt.status} />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Alerts & Recent Activity */}
        <div className="space-y-5">
          {/* Low Stock & Overdue */}
          <div className="surface-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-ink">Action Needed</h3>
              <Badge tone={overduePickups.length + lowStock.length > 0 ? 'amber' : 'mint'}>
                {overduePickups.length + lowStock.length} items
              </Badge>
            </div>
            <div className="space-y-2">
              {overduePickups.slice(0, 2).map((apt) => {
                const pet = state.pets.find((p) => p.id === apt.petId);
                return (
                  <button
                    key={apt.id}
                    type="button"
                    onClick={() => navigate(`/appointments?highlight=${apt.id}`)}
                    className="w-full p-2.5 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800/50 text-left hover:opacity-90 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-rose-800 dark:text-rose-200">
                      Overdue Pickup: {pet?.name} ({apt.refId})
                    </div>
                    <div className="text-[11px] text-rose-700/80 dark:text-rose-300/80 mt-0.5">
                      Ready since {formatDateTimeDisplay(apt.readyAt)}
                    </div>
                  </button>
                );
              })}
              {lowStock.slice(0, 3).map((prod) => {
                const st = getBranchStock(prod, branchId);
                return (
                  <button
                    key={prod.id}
                    type="button"
                    onClick={() => navigate(`/inventory?q=${encodeURIComponent(prod.sku)}`)}
                    className="w-full p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 text-left hover:opacity-90 cursor-pointer flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-amber-900 dark:text-amber-200 truncate">{prod.name}</div>
                      <div className="text-[11px] text-amber-700 dark:text-amber-300">{prod.sku} • Reorder ≤ {prod.reorderLevel}</div>
                    </div>
                    <Badge tone="amber">{st.available} left</Badge>
                  </button>
                );
              })}
              {overduePickups.length === 0 && lowStock.length === 0 && (
                <div className="text-xs text-ink-muted py-2">No overdue pickups or low stock items!</div>
              )}
            </div>
          </div>

          {/* Recent Activity */}
          <div className="surface-card rounded-2xl p-5">
            <h3 className="font-display font-bold text-base text-ink mb-3">Recent Activity</h3>
            <div className="space-y-3">
              {state.activityLog.slice(0, 5).map((act) => (
                <div key={act.id} className="flex items-start gap-2.5 text-xs">
                  <span className="w-2 h-2 rounded-full bg-lavender-500 mt-1.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-ink leading-snug">{act.summary}</p>
                    <p className="text-[10.5px] text-ink-muted mt-0.5">
                      {act.actor} • {formatDateTimeDisplay(act.timestamp)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
