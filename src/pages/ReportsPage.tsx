import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText, Printer, BarChart3 } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { usePetCareStore } from '@/store/usePetCareStore';
import {
  filterByBranch,
  getLowStockProducts,
  getOverduePickups,
  getRepeatCustomersCount,
  getRetailSalesSummary,
  getUpcomingAppointments,
} from '@/store/selectors';
import { exportToCsv, exportToExcel, exportToPdfTable } from '@/lib/exportUtils';
import { formatDateDisplay, formatDateTimeDisplay, formatINR, getBranchStock } from '@/lib/utils';
import { Badge, Button, StatusChip } from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';

type ReportKey = 'sales' | 'upcoming' | 'low_stock' | 'overdue' | 'repeat';

const REPORT_CARDS: Array<{ key: ReportKey; title: string; subtitle: string }> = [
  { key: 'sales', title: 'Retail & Grooming Sales', subtitle: 'Posted invoices breakdown' },
  { key: 'upcoming', title: 'Upcoming Grooming', subtitle: 'Scheduled & in-salon slots' },
  { key: 'low_stock', title: 'Low Stock SKUs', subtitle: 'Items at or below reorder level' },
  { key: 'overdue', title: 'Overdue Pickups', subtitle: 'Ready pets awaiting collection' },
  { key: 'repeat', title: 'Repeat Customers', subtitle: 'Loyalty & visit frequency' },
];

export function ReportsPage() {
  const store = usePetCareStore();
  const { showToast } = useToast();
  const branchId = store.preferences.activeBranchId;

  const [activeReport, setActiveReport] = useState<ReportKey>('sales');

  const branchInvoices = useMemo(
    () =>
      filterByBranch(store.invoices, branchId).filter(
        (i) => !i.archived && i.status !== 'voided' && i.status !== 'draft',
      ),
    [store.invoices, branchId],
  );
  const salesSummary = useMemo(() => getRetailSalesSummary(branchInvoices), [branchInvoices]);
  const upcoming = useMemo(() => getUpcomingAppointments(store, branchId), [store, branchId]);
  const lowStock = useMemo(() => getLowStockProducts(store, branchId), [store, branchId]);
  const overdue = useMemo(() => getOverduePickups(store, branchId), [store, branchId]);
  const repeatCount = useMemo(() => getRepeatCustomersCount(store, branchId), [store, branchId]);

  const repeatRows = useMemo(() => {
    const counts = new Map<string, { visits: number; spend: number }>();
    for (const a of filterByBranch(store.appointments, branchId)) {
      if (a.archived || a.status === 'cancelled') continue;
      const cur = counts.get(a.customerId) ?? { visits: 0, spend: 0 };
      counts.set(a.customerId, { visits: cur.visits + 1, spend: cur.spend });
    }
    for (const inv of branchInvoices) {
      const cur = counts.get(inv.customerId) ?? { visits: inv.appointmentId ? 0 : 1, spend: 0 };
      counts.set(inv.customerId, {
        visits: cur.visits + (inv.appointmentId ? 0 : 1),
        spend: cur.spend + inv.grandTotal,
      });
    }
    return Array.from(counts.entries())
      .map(([customerId, stats]) => ({
        customer: store.customers.find((c) => c.id === customerId),
        ...stats,
      }))
      .filter((r) => r.customer)
      .sort((a, b) => b.visits - a.visits);
  }, [store.appointments, store.customers, branchInvoices, branchId]);

  const exportPayload = useMemo<{
    title: string;
    headers: string[];
    rows: Array<Array<string | number>>;
  }>(() => {
    switch (activeReport) {
      case 'sales':
        return {
          title: 'Retail & Grooming Sales Report',
          headers: ['Invoice #', 'Date', 'Customer', 'Subtotal', 'Discount', 'Tax', 'Total', 'Paid', 'Balance', 'Status'],
          rows: branchInvoices.map((i) => [
            i.refId,
            i.issueDate,
            store.customers.find((c) => c.id === i.customerId)?.name ?? '',
            i.subtotal,
            i.discountTotal,
            i.taxTotal,
            i.grandTotal,
            i.paidAmount,
            i.balanceDue,
            i.status,
          ]),
        };
      case 'upcoming':
        return {
          title: 'Upcoming Grooming Schedule',
          headers: ['Ref ID', 'Pet', 'Owner', 'Service', 'Groomer', 'Start', 'Price', 'Status'],
          rows: upcoming.map((a) => [
            a.refId,
            store.pets.find((p) => p.id === a.petId)?.name ?? '',
            store.customers.find((c) => c.id === a.customerId)?.name ?? '',
            a.serviceNameSnapshot,
            store.staff.find((s) => s.id === a.groomerId)?.name ?? '',
            formatDateTimeDisplay(a.startTime),
            a.priceSnapshot,
            a.status,
          ]),
        };
      case 'low_stock':
        return {
          title: 'Low Stock Alert Report',
          headers: ['SKU', 'Product', 'Category', 'Available', 'Reserved', 'Reorder Level', 'Price'],
          rows: lowStock.map((p) => {
            const st = getBranchStock(p, branchId);
            return [p.sku, p.name, p.category, st.available, st.reserved, p.reorderLevel, p.price];
          }),
        };
      case 'overdue':
        return {
          title: 'Overdue Pickups Report',
          headers: ['Ref ID', 'Pet', 'Owner', 'Service', 'Ready Since', 'Status'],
          rows: overdue.map((a) => [
            a.refId,
            store.pets.find((p) => p.id === a.petId)?.name ?? '',
            store.customers.find((c) => c.id === a.customerId)?.name ?? '',
            a.serviceNameSnapshot,
            formatDateTimeDisplay(a.readyAt ?? a.endTime),
            a.status,
          ]),
        };
      case 'repeat':
        return {
          title: 'Customer Repeat Visits & Spend',
          headers: ['Customer', 'Phone', 'Membership', 'Visits / Orders', 'Total Spend (INR)'],
          rows: repeatRows.map((r) => [
            r.customer?.name ?? '',
            r.customer?.phone ?? '',
            r.customer?.membershipTier ?? 'none',
            r.visits,
            Number(r.spend.toFixed(2)),
          ]),
        };
    }
  }, [activeReport, branchInvoices, upcoming, lowStock, overdue, repeatRows, store, branchId]);

  const branchLabel =
    branchId === 'all'
      ? 'All Branches'
      : (store.branches.find((b) => b.id === branchId)?.name ?? branchId);

  const salesChartData = [
    { name: 'Retail Sales', Amount: Math.round(salesSummary.retailRevenue) },
    { name: 'Grooming Services', Amount: Math.round(salesSummary.serviceRevenue) },
    { name: 'Collected', Amount: Math.round(salesSummary.totalCollected) },
    { name: 'Outstanding', Amount: Math.round(salesSummary.totalOutstanding) },
  ];

  return (
    <div className="space-y-5">
      {/* Report Selector Cards */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {REPORT_CARDS.map((card) => {
          const active = activeReport === card.key;
          const metric =
            card.key === 'sales'
              ? formatINR(salesSummary.totalBilled)
              : card.key === 'upcoming'
                ? String(upcoming.length)
                : card.key === 'low_stock'
                  ? String(lowStock.length)
                  : card.key === 'overdue'
                    ? String(overdue.length)
                    : String(repeatCount);
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => setActiveReport(card.key)}
              className={`rounded-2xl p-4 text-left border transition cursor-pointer ${
                active
                  ? 'bg-lavender-600 text-white border-lavender-600 shadow-sm'
                  : 'surface-card border-line hover:border-lavender-400'
              }`}
            >
              <div className={`text-[11px] font-semibold ${active ? 'text-lavender-100' : 'text-ink-muted'}`}>
                {card.title}
              </div>
              <div className={`font-display text-xl font-bold mt-1 ${active ? 'text-white' : 'text-ink'}`}>
                {metric}
              </div>
              <div className={`text-[10.5px] mt-0.5 ${active ? 'text-lavender-100' : 'text-ink-muted'}`}>
                {card.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* Report Header & Exports */}
      <div className="surface-card rounded-2xl p-5 space-y-4 print-surface">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-line">
          <div>
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-lavender-600" />
              <h2 className="font-display font-bold text-lg text-ink">{exportPayload.title}</h2>
              <Badge tone="lavender">{branchLabel}</Badge>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              Generated from live local store • Exact same filtered rows used for charts and exports.
            </p>
          </div>
          <div className="no-print flex flex-wrap gap-2">
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                exportToCsv(`leo-petcare-${activeReport}.csv`, exportPayload.headers, exportPayload.rows);
                showToast('CSV downloaded', 'info');
              }}
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                exportToExcel(`leo-petcare-${activeReport}.xlsx`, exportPayload.title, exportPayload.headers, exportPayload.rows);
                showToast('Excel workbook downloaded', 'info');
              }}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" /> Excel
            </Button>
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                exportToPdfTable(
                  `leo-petcare-${activeReport}.pdf`,
                  exportPayload.title,
                  `Branch: ${branchLabel} • Date: ${formatDateDisplay(new Date().toISOString())}`,
                  exportPayload.headers,
                  exportPayload.rows,
                );
                showToast('PDF report downloaded', 'info');
              }}
            >
              <FileText className="w-3.5 h-3.5" /> PDF
            </Button>
            <Button size="xs" variant="secondary" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" /> Print
            </Button>
          </div>
        </div>

        {/* Visualization for Sales Report */}
        {activeReport === 'sales' && (
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={salesChartData}>
                <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip formatter={(val: number) => formatINR(val)} />
                <Bar dataKey="Amount" fill="#7c3aed" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {/* Filtered Report Table */}
        <div className="overflow-x-auto border border-line rounded-xl">
          <table className="w-full text-xs text-left">
            <thead className="bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-ink-muted border-b border-line">
              <tr>
                {exportPayload.headers.map((h) => (
                  <th key={h} className="px-3.5 py-2.5 font-semibold whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {exportPayload.rows.length === 0 ? (
                <tr>
                  <td colSpan={exportPayload.headers.length} className="px-4 py-8 text-center text-ink-muted">
                    No matching records for the current branch filter.
                  </td>
                </tr>
              ) : (
                exportPayload.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-lavender-50/40 dark:hover:bg-lavender-900/10">
                    {row.map((cell, cIdx) => {
                      const colName = exportPayload.headers[cIdx];
                      const isStatus = colName === 'Status' || colName === 'Membership';
                      return (
                        <td key={cIdx} className="px-3.5 py-2.5 whitespace-nowrap text-ink-secondary">
                          {isStatus ? <StatusChip status={String(cell)} /> : String(cell)}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
