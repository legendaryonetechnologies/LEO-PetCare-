import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  ReceiptIndianRupee,
  Printer,
  Send,
  Trash2,
  CheckCircle2,
  Ban,
  CreditCard,
  Download,
} from 'lucide-react';
import { usePetCareStore } from '@/store/usePetCareStore';
import { filterByBranch } from '@/store/selectors';
import { canAccess } from '@/lib/permissions';
import { exportToCsv } from '@/lib/exportUtils';
import {
  calculateInvoiceTotals,
  formatDateDisplay,
  formatDateTimeDisplay,
  formatINR,
  generateId,
} from '@/lib/utils';
import type { InvoiceLineItem, PaymentMethod } from '@/types';
import {
  Badge,
  BrandLogo,
  Button,
  Drawer,
  EmptyState,
  FormField,
  Modal,
  StatusChip,
  inputCls,
  selectCls,
} from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';

export function BillingPage() {
  const store = usePetCareStore();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const role = store.preferences.activeRole;
  const branchId = store.preferences.activeBranchId;

  const [tab, setTab] = useState<'invoices' | 'memberships'>('invoices');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [voidModalOpen, setVoidModalOpen] = useState(false);
  const [reminderModalOpen, setReminderModalOpen] = useState(false);

  // Create invoice form
  const [invBranchId, setInvBranchId] = useState(branchId !== 'all' ? branchId : store.branches[0]?.id ?? 'br_adyar');
  const [invCustomerId, setInvCustomerId] = useState('');
  const [invAppointmentId, setInvAppointmentId] = useState<string>('');
  const [lineItems, setLineItems] = useState<InvoiceLineItem[]>([]);
  const [invNotes, setInvNotes] = useState('');
  const [depositAmt, setDepositAmt] = useState('');
  const [depositMethod, setDepositMethod] = useState<PaymentMethod>('upi');
  const [addItemType, setAddItemType] = useState<'product' | 'service'>('product');
  const [addItemId, setAddItemId] = useState('');

  // Payment form
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('upi');
  const [payRef, setPayRef] = useState('');
  const [payNote, setPayNote] = useState('');
  const [isRefund, setIsRefund] = useState(false);

  // Void form
  const [voidReason, setVoidReason] = useState('');

  // Reminder form
  const [remChannel, setRemChannel] = useState<'WhatsApp' | 'SMS' | 'Email'>('WhatsApp');
  const [remMessage, setRemMessage] = useState('');

  const openCreateModal = (preselectedApptId?: string) => {
    const apt = preselectedApptId ? store.appointments.find((a) => a.id === preselectedApptId) : undefined;
    setInvBranchId(apt?.branchId ?? (branchId !== 'all' ? branchId : store.branches[0]?.id ?? 'br_adyar'));
    setInvCustomerId(apt?.customerId ?? store.customers.find((c) => !c.archived)?.id ?? '');
    setInvAppointmentId(apt?.id ?? '');
    setInvNotes(apt ? `Grooming invoice for ${apt.refId}` : '');
    setDepositAmt('');
    setAddItemId(store.products.find((p) => !p.archived)?.id ?? '');
    if (apt) {
      setLineItems([
        {
          id: generateId('li'),
          type: 'service',
          itemId: apt.servicePackageId,
          nameSnapshot: `${apt.serviceNameSnapshot} (${store.pets.find((p) => p.id === apt.petId)?.name ?? 'Pet'})`,
          quantity: 1,
          rate: apt.priceSnapshot,
          discountAmount: 0,
          taxPercent: store.settings.defaultTaxPercent,
        },
      ]);
    } else {
      setLineItems([]);
    }
    setCreateOpen(true);
  };

  useEffect(() => {
    const invParam = searchParams.get('invoice');
    if (invParam) {
      setSelectedInvoiceId(invParam);
      setTab('invoices');
    }
    if (searchParams.get('new') === '1' && canAccess(role, 'billing', 'create')) {
      const aptId = searchParams.get('appointmentId') ?? undefined;
      openCreateModal(aptId);
      searchParams.delete('new');
      searchParams.delete('appointmentId');
      setSearchParams(searchParams, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return filterByBranch(store.invoices, branchId)
      .filter((i) => !i.archived)
      .filter((i) => (statusFilter === 'all' ? true : i.status === statusFilter))
      .filter((i) => {
        if (!q) return true;
        const cust = store.customers.find((c) => c.id === i.customerId);
        return (
          i.refId.toLowerCase().includes(q) ||
          (cust?.name ?? '').toLowerCase().includes(q) ||
          (cust?.phone ?? '').toLowerCase().includes(q)
        );
      });
  }, [store.invoices, store.customers, branchId, statusFilter, search]);

  const selectedInvoice = store.invoices.find((i) => i.id === selectedInvoiceId) ?? null;

  const selectedCustomerObj = store.customers.find((c) => c.id === invCustomerId);
  const memberDiscountPct = useMemo(() => {
    if (!selectedCustomerObj || selectedCustomerObj.membershipTier === 'none') return 0;
    if (selectedCustomerObj.membershipExpiry && new Date(selectedCustomerObj.membershipExpiry).getTime() < Date.now()) return 0;
    return store.settings.membershipDiscounts[selectedCustomerObj.membershipTier] ?? 0;
  }, [selectedCustomerObj, store.settings.membershipDiscounts]);

  const liveTotals = useMemo(
    () => calculateInvoiceTotals(lineItems, memberDiscountPct),
    [lineItems, memberDiscountPct],
  );

  const addLineItem = () => {
    if (addItemType === 'product') {
      const p = store.products.find((x) => x.id === addItemId);
      if (!p) return;
      setLineItems((prev) => [
        ...prev,
        {
          id: generateId('li'),
          type: 'product',
          itemId: p.id,
          nameSnapshot: p.name,
          skuOrCode: p.sku,
          quantity: 1,
          rate: p.price,
          discountAmount: 0,
          taxPercent: p.taxPercent,
        },
      ]);
    } else {
      const s = store.packages.find((x) => x.id === addItemId);
      if (!s) return;
      setLineItems((prev) => [
        ...prev,
        {
          id: generateId('li'),
          type: 'service',
          itemId: s.id,
          nameSnapshot: s.name,
          skuOrCode: s.serviceCode,
          quantity: 1,
          rate: s.price,
          discountAmount: 0,
          taxPercent: store.settings.defaultTaxPercent,
        },
      ]);
    }
  };

  const handleCreateInvoice = (postImmediately: boolean) => {
    if (!invCustomerId) {
      showToast('Select a customer', 'error');
      return;
    }
    if (!lineItems.length) {
      showToast('Add at least one line item', 'error');
      return;
    }
    const res = store.createInvoice({
      branchId: invBranchId,
      customerId: invCustomerId,
      appointmentId: invAppointmentId || undefined,
      lineItems,
      dueDate: new Date().toISOString().slice(0, 10),
      notes: invNotes.trim(),
      postImmediately,
      initialDeposit:
        Number(depositAmt) > 0
          ? { amount: Number(depositAmt), method: depositMethod, reference: `DEP-${Date.now().toString().slice(-4)}` }
          : undefined,
    });
    if (!res.ok) {
      showToast(res.error ?? 'Could not create invoice', 'error');
      return;
    }
    showToast(`Created ${res.data?.refId} (${res.data?.status})`, 'success');
    setCreateOpen(false);
    setSelectedInvoiceId(res.data?.id ?? null);
  };

  const submitPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    const res = store.recordPayment({
      invoiceId: selectedInvoice.id,
      amount: Number(payAmount),
      method: payMethod,
      reference: payRef.trim(),
      note: payNote.trim() || (isRefund ? 'Refund recorded' : 'Counter payment'),
      isRefund,
    });
    if (!res.ok) {
      showToast(res.error ?? 'Payment error', 'error');
      return;
    }
    showToast(isRefund ? 'Refund logged' : 'Payment recorded', 'success');
    setPaymentModalOpen(false);
  };

  const submitVoid = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    const res = store.voidInvoice(selectedInvoice.id, voidReason.trim() || 'Voided by staff');
    if (!res.ok) {
      showToast(res.error ?? 'Void failed', 'error');
      return;
    }
    showToast(`Voided ${selectedInvoice.refId} and reversed stock`, 'info');
    setVoidModalOpen(false);
  };

  const submitReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    store.sendSimulatedReminder(selectedInvoice.id, remChannel, remMessage.trim());
    showToast(`Simulated ${remChannel} reminder logged`, 'info', 'No external message was sent (demo only).');
    setReminderModalOpen(false);
  };

  const handleExport = () => {
    exportToCsv(
      'leo-petcare-invoices.csv',
      ['Invoice #', 'Date', 'Customer', 'Subtotal', 'Discount', 'Tax', 'Grand Total', 'Paid', 'Balance', 'Status'],
      filteredInvoices.map((i) => [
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
    );
    showToast('Invoices CSV exported', 'info');
  };

  const canCreate = canAccess(role, 'billing', 'create');
  const canApprove = canAccess(role, 'billing', 'approve');

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="surface-card rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-line p-0.5 bg-[var(--bg-subtle)]">
            <button
              type="button"
              onClick={() => setTab('invoices')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${tab === 'invoices' ? 'bg-lavender-600 text-white' : 'text-ink-secondary'}`}
            >
              Invoices ({filteredInvoices.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('memberships')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${tab === 'memberships' ? 'bg-lavender-600 text-white' : 'text-ink-secondary'}`}
            >
              Memberships
            </button>
          </div>

          <div className="relative min-w-[200px] flex-1">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice #, customer, phone…"
              className={`${inputCls} pl-9 py-1.5`}
            />
          </div>

          {tab === 'invoices' && (
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className={`${selectCls} w-auto py-1.5`} aria-label="Filter status">
              <option value="all">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="posted">Posted</option>
              <option value="partial">Partial</option>
              <option value="paid">Paid</option>
              <option value="voided">Voided</option>
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={handleExport}>
            <Download className="w-4 h-4" /> Export
          </Button>
          {canCreate && (
            <Button size="sm" onClick={() => openCreateModal()}>
              <Plus className="w-4 h-4" /> New Invoice
            </Button>
          )}
        </div>
      </div>

      {tab === 'invoices' ? (
        <div className="surface-card rounded-2xl overflow-hidden">
          {filteredInvoices.length === 0 ? (
            <EmptyState icon={ReceiptIndianRupee} title="No invoices match" description="Create a new invoice or adjust filters." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-ink-muted border-b border-line">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Invoice #</th>
                    <th className="px-4 py-3 font-semibold">Customer</th>
                    <th className="px-4 py-3 font-semibold">Date</th>
                    <th className="px-4 py-3 font-semibold text-right">Discount</th>
                    <th className="px-4 py-3 font-semibold text-right">Total</th>
                    <th className="px-4 py-3 font-semibold text-right">Paid</th>
                    <th className="px-4 py-3 font-semibold text-right">Balance</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredInvoices.map((inv) => {
                    const cust = store.customers.find((c) => c.id === inv.customerId);
                    return (
                      <tr key={inv.id} className="hover:bg-lavender-50/50 dark:hover:bg-lavender-900/15">
                        <td className="px-4 py-3 text-xs font-mono font-semibold text-lavender-700 dark:text-lavender-300">{inv.refId}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{cust?.name ?? '—'}</div>
                          <div className="text-[11px] text-ink-muted">{inv.lineItems.length} item(s){inv.appointmentId ? ' • Linked Appt' : ''}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-secondary whitespace-nowrap">{formatDateDisplay(inv.issueDate)}</td>
                        <td className="px-4 py-3 text-right text-xs text-mint-700 dark:text-mint-400">{inv.discountTotal > 0 ? `-${formatINR(inv.discountTotal)}` : '—'}</td>
                        <td className="px-4 py-3 text-right text-xs font-bold text-ink">{formatINR(inv.grandTotal)}</td>
                        <td className="px-4 py-3 text-right text-xs text-ink-secondary">{formatINR(inv.paidAmount)}</td>
                        <td className="px-4 py-3 text-right text-xs font-semibold text-rose-600 dark:text-rose-400">
                          {inv.balanceDue > 0 ? formatINR(inv.balanceDue) : '—'}
                        </td>
                        <td className="px-4 py-3"><StatusChip status={inv.status} /></td>
                        <td className="px-4 py-3 text-right">
                          <Button size="xs" variant="secondary" onClick={() => setSelectedInvoiceId(inv.id)}>Open</Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Memberships Directory */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {store.customers
            .filter((c) => !c.archived && c.membershipTier !== 'none')
            .map((c) => {
              const expired = c.membershipExpiry && new Date(c.membershipExpiry).getTime() < Date.now();
              return (
                <div key={c.id} className="surface-card rounded-2xl p-5 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-display font-bold text-base text-ink">{c.name}</h3>
                      <p className="text-xs text-ink-muted">{c.phone} • {c.city}</p>
                    </div>
                    <StatusChip status={expired ? 'expired' : c.membershipTier} />
                  </div>
                  <div className="surface-subtle rounded-xl p-3 text-xs space-y-1">
                    <div className="flex justify-between"><span className="text-ink-muted">Discount Benefit</span><span className="font-bold text-lavender-700 dark:text-lavender-300">{store.settings.membershipDiscounts[c.membershipTier]}% off</span></div>
                    <div className="flex justify-between"><span className="text-ink-muted">Expiry Date</span><span className={expired ? 'text-rose-600 font-semibold' : 'text-ink'}>{formatDateDisplay(c.membershipExpiry)}</span></div>
                    <div className="flex justify-between"><span className="text-ink-muted">Loyalty Points</span><span className="font-semibold text-ink">{c.loyaltyPoints} pts</span></div>
                  </div>
                </div>
              );
            })}
        </div>
      )}

      {/* Invoice Detail Drawer (with Printable View) */}
      <Drawer
        open={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoiceId(null)}
        title={selectedInvoice ? `Invoice ${selectedInvoice.refId}` : ''}
        subtitle={selectedInvoice ? `${store.customers.find((c) => c.id === selectedInvoice.customerId)?.name ?? ''} • ${selectedInvoice.issueDate}` : ''}
        footer={
          selectedInvoice && (
            <>
              <Button size="sm" variant="outline" onClick={() => window.print()}>
                <Printer className="w-4 h-4" /> Print
              </Button>
              {selectedInvoice.status === 'draft' && canApprove && (
                <Button
                  size="sm"
                  variant="mint"
                  onClick={() => {
                    const r = store.postInvoice(selectedInvoice.id);
                    showToast(r.ok ? `Posted ${selectedInvoice.refId}` : (r.error ?? 'Error'), r.ok ? 'success' : 'error');
                  }}
                >
                  <CheckCircle2 className="w-4 h-4" /> Post Invoice
                </Button>
              )}
              {['posted', 'partial'].includes(selectedInvoice.status) && canApprove && (
                <Button
                  size="sm"
                  onClick={() => {
                    setIsRefund(false);
                    setPayAmount(String(selectedInvoice.balanceDue));
                    setPayRef('');
                    setPayNote('');
                    setPaymentModalOpen(true);
                  }}
                >
                  <CreditCard className="w-4 h-4" /> Record Payment
                </Button>
              )}
            </>
          )
        }
      >
        {selectedInvoice && (() => {
          const cust = store.customers.find((c) => c.id === selectedInvoice.customerId);
          const br = store.branches.find((b) => b.id === selectedInvoice.branchId);
          return (
            <div className="space-y-5 print-surface">
              {/* Header for printouts */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-line">
                <BrandLogo size="md" />
                <div className="text-right text-[11px] text-ink-muted">
                  <div className="font-semibold text-ink">{br?.name}</div>
                  <div>{store.settings.gstinDemo}</div>
                  <StatusChip status={selectedInvoice.status} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="surface-subtle rounded-xl p-3">
                  <div className="text-ink-muted">Billed To</div>
                  <div className="font-bold text-ink mt-0.5">{cust?.name}</div>
                  <div className="text-ink-secondary">{cust?.phone}</div>
                </div>
                <div className="surface-subtle rounded-xl p-3 text-right">
                  <div className="text-ink-muted">Invoice Date</div>
                  <div className="font-bold text-ink mt-0.5">{formatDateDisplay(selectedInvoice.issueDate)}</div>
                  <div className="text-ink-secondary">Stock: {selectedInvoice.stockDeducted ? 'Deducted' : 'Pending'}</div>
                </div>
              </div>

              {selectedInvoice.membershipBenefitNote && (
                <div className="rounded-xl p-2.5 bg-lavender-50 dark:bg-lavender-900/25 text-xs text-lavender-800 dark:text-lavender-200 font-medium">
                  {selectedInvoice.membershipBenefitNote}
                </div>
              )}

              {/* Line Items */}
              <div className="border border-line rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-[var(--bg-subtle)] text-ink-muted border-b border-line">
                    <tr>
                      <th className="px-3 py-2 text-left">Item</th>
                      <th className="px-2 py-2 text-center">Qty</th>
                      <th className="px-2 py-2 text-right">Rate</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {selectedInvoice.lineItems.map((li) => (
                      <tr key={li.id}>
                        <td className="px-3 py-2">
                          <div className="font-medium text-ink">{li.nameSnapshot}</div>
                          <div className="text-[10.5px] text-ink-muted">GST {li.taxPercent}%</div>
                        </td>
                        <td className="px-2 py-2 text-center">{li.quantity}</td>
                        <td className="px-2 py-2 text-right">{formatINR(li.rate)}</td>
                        <td className="px-3 py-2 text-right font-semibold">{formatINR(li.quantity * li.rate - li.discountAmount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="surface-subtle rounded-xl p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between"><span className="text-ink-muted">Subtotal</span><span>{formatINR(selectedInvoice.subtotal)}</span></div>
                <div className="flex justify-between text-mint-700 dark:text-mint-400"><span>Discounts</span><span>-{formatINR(selectedInvoice.discountTotal)}</span></div>
                <div className="flex justify-between"><span className="text-ink-muted">Tax (GST Demo)</span><span>{formatINR(selectedInvoice.taxTotal)}</span></div>
                <div className="flex justify-between pt-2 border-t border-line font-display font-bold text-base text-ink">
                  <span>Grand Total</span><span>{formatINR(selectedInvoice.grandTotal)}</span>
                </div>
                <div className="flex justify-between text-ink-secondary"><span>Paid</span><span>{formatINR(selectedInvoice.paidAmount)}</span></div>
                <div className="flex justify-between font-bold text-rose-600"><span>Balance Due</span><span>{formatINR(selectedInvoice.balanceDue)}</span></div>
              </div>

              {/* Payment History */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-ink uppercase tracking-wider">Payments ({selectedInvoice.payments.length})</div>
                {selectedInvoice.payments.length === 0 ? (
                  <p className="text-xs text-ink-muted">No payments recorded yet.</p>
                ) : (
                  selectedInvoice.payments.map((p) => (
                    <div key={p.id} className="p-2.5 rounded-xl border border-line text-xs flex items-center justify-between">
                      <div>
                        <div className="font-semibold text-ink uppercase">{p.method} • {p.reference}</div>
                        <div className="text-[10.5px] text-ink-muted">{formatDateTimeDisplay(p.date)} • {p.recordedBy}</div>
                      </div>
                      <span className={`font-bold ${p.amount < 0 ? 'text-rose-600' : 'text-mint-600'}`}>
                        {formatINR(p.amount)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {/* Secondary Actions */}
              <div className="no-print flex flex-wrap gap-2 pt-2 border-t border-line">
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => {
                    setRemMessage(`Friendly reminder: Balance of ${formatINR(selectedInvoice.balanceDue)} on ${selectedInvoice.refId} at LEO PetCare.`);
                    setReminderModalOpen(true);
                  }}
                >
                  <Send className="w-3.5 h-3.5" /> Simulate Reminder
                </Button>
                {selectedInvoice.status !== 'voided' && canApprove && (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setVoidReason('');
                      setVoidModalOpen(true);
                    }}
                  >
                    <Ban className="w-3.5 h-3.5 text-rose-500" /> Void &amp; Reverse
                  </Button>
                )}
              </div>

              {selectedInvoice.remindersSent.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-ink">Simulated Reminder History</div>
                  {selectedInvoice.remindersSent.map((r, i) => (
                    <div key={i} className="p-2 rounded-lg bg-sky-50 dark:bg-sky-900/20 text-[11px] text-sky-800 dark:text-sky-200">
                      <span className="font-bold">{r.channel}:</span> {r.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </Drawer>

      {/* Create Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Invoice"
        subtitle="Automatic INR GST & membership discount calculation."
        maxWidth="max-w-3xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="secondary" size="sm" onClick={() => handleCreateInvoice(false)}>Save Draft</Button>
            <Button size="sm" onClick={() => handleCreateInvoice(true)}>Post Invoice</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <FormField label="Customer" required>
              <select value={invCustomerId} onChange={(e) => setInvCustomerId(e.target.value)} className={selectCls}>
                <option value="">Select customer…</option>
                {store.customers.filter((c) => !c.archived).map((c) => (
                  <option key={c.id} value={c.id}>{c.name} ({c.membershipTier})</option>
                ))}
              </select>
            </FormField>
            <FormField label="Branch" required>
              <select value={invBranchId} onChange={(e) => setInvBranchId(e.target.value)} className={selectCls}>
                {store.branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </FormField>
            <FormField label="Link Appointment (optional)">
              <select value={invAppointmentId} onChange={(e) => setInvAppointmentId(e.target.value)} className={selectCls}>
                <option value="">None (Counter Sale)</option>
                {store.appointments.filter((a) => !a.archived && a.status !== 'cancelled').map((a) => (
                  <option key={a.id} value={a.id}>{a.refId} — {a.serviceNameSnapshot}</option>
                ))}
              </select>
            </FormField>
          </div>

          {/* Add Line Item Bar */}
          <div className="surface-subtle rounded-xl p-3 flex flex-col sm:flex-row gap-2">
            <select
              value={addItemType}
              onChange={(e) => {
                const t = e.target.value as 'product' | 'service';
                setAddItemType(t);
                setAddItemId(
                  t === 'product'
                    ? (store.products.find((p) => !p.archived)?.id ?? '')
                    : (store.packages.find((p) => !p.archived)?.id ?? ''),
                );
              }}
              className={`${selectCls} sm:w-36 py-1.5`}
            >
              <option value="product">Retail SKU</option>
              <option value="service">Grooming Service</option>
            </select>
            <select value={addItemId} onChange={(e) => setAddItemId(e.target.value)} className={`${selectCls} flex-1 py-1.5`}>
              {addItemType === 'product'
                ? store.products.filter((p) => !p.archived).map((p) => (
                    <option key={p.id} value={p.id}>{p.sku} — {p.name} ({formatINR(p.price)})</option>
                  ))
                : store.packages.filter((p) => !p.archived).map((p) => (
                    <option key={p.id} value={p.id}>{p.serviceCode} — {p.name} ({formatINR(p.price)})</option>
                  ))}
            </select>
            <Button size="sm" variant="secondary" onClick={addLineItem}>+ Add Line</Button>
          </div>

          {/* Line Items List */}
          {lineItems.length > 0 && (
            <div className="border border-line rounded-xl overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[var(--bg-subtle)] text-ink-muted border-b border-line">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-2 py-2 text-center w-20">Qty</th>
                    <th className="px-2 py-2 text-right w-24">Rate</th>
                    <th className="px-2 py-2 text-right w-24">Disc ₹</th>
                    <th className="px-3 py-2 text-right">Line Net</th>
                    <th className="px-2 py-2 w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {lineItems.map((li) => (
                    <tr key={li.id}>
                      <td className="px-3 py-2 font-medium text-ink">{li.nameSnapshot}</td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min="1"
                          value={li.quantity}
                          onChange={(e) => setLineItems((prev) => prev.map((x) => (x.id === li.id ? { ...x, quantity: Math.max(1, Number(e.target.value)) } : x)))}
                          className="w-16 rounded-lg border border-line bg-[var(--bg-surface)] px-2 py-1 text-center"
                        />
                      </td>
                      <td className="px-2 py-2 text-right">{formatINR(li.rate)}</td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min="0"
                          value={li.discountAmount}
                          onChange={(e) => setLineItems((prev) => prev.map((x) => (x.id === li.id ? { ...x, discountAmount: Math.max(0, Number(e.target.value)) } : x)))}
                          className="w-20 rounded-lg border border-line bg-[var(--bg-surface)] px-2 py-1 text-right"
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-semibold">{formatINR(li.quantity * li.rate - li.discountAmount)}</td>
                      <td className="px-2 py-2">
                        <button type="button" onClick={() => setLineItems((prev) => prev.filter((x) => x.id !== li.id))} className="text-rose-500 cursor-pointer" aria-label="Remove line">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Deposit & Totals */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <FormField label="Deposit / Paid Now (₹)">
                  <input type="number" min="0" value={depositAmt} onChange={(e) => setDepositAmt(e.target.value)} className={inputCls} placeholder="0" />
                </FormField>
                <FormField label="Payment Method">
                  <select value={depositMethod} onChange={(e) => setDepositMethod(e.target.value as PaymentMethod)} className={selectCls}>
                    <option value="upi">UPI</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Bank Transfer</option>
                  </select>
                </FormField>
              </div>
              <FormField label="Notes">
                <input value={invNotes} onChange={(e) => setInvNotes(e.target.value)} className={inputCls} placeholder="Receipt notes…" />
              </FormField>
            </div>

            <div className="surface-subtle rounded-xl p-3.5 text-xs space-y-1.5">
              <div className="flex justify-between"><span className="text-ink-muted">Subtotal</span><span>{formatINR(liveTotals.subtotal)}</span></div>
              {memberDiscountPct > 0 && (
                <div className="flex justify-between text-lavender-700 dark:text-lavender-300">
                  <span>Member Discount ({memberDiscountPct}%)</span>
                  <span>-{formatINR(liveTotals.membershipDiscountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between"><span className="text-ink-muted">Total Discount</span><span>-{formatINR(liveTotals.discountTotal)}</span></div>
              <div className="flex justify-between"><span className="text-ink-muted">GST (Demo)</span><span>{formatINR(liveTotals.taxTotal)}</span></div>
              <div className="flex justify-between pt-2 border-t border-line font-display font-bold text-base text-ink">
                <span>Payable</span><span>{formatINR(liveTotals.grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        title={`Record Payment — ${selectedInvoice?.refId ?? ''}`}
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPaymentModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={submitPayment}>Save Payment</Button>
          </>
        }
      >
        <form onSubmit={submitPayment} className="space-y-3.5">
          <div className="text-xs text-ink-muted">
            Outstanding balance: <span className="font-bold text-ink">{formatINR(selectedInvoice?.balanceDue ?? 0)}</span>
          </div>
          <FormField label="Amount (₹)" required>
            <input type="number" step="0.01" min="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className={inputCls} />
          </FormField>
          <FormField label="Method">
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)} className={selectCls}>
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="bank_transfer">Bank Transfer</option>
            </select>
          </FormField>
          <FormField label="Reference #">
            <input value={payRef} onChange={(e) => setPayRef(e.target.value)} className={inputCls} placeholder="e.g., UPI-DEMO-9012" />
          </FormField>
          <FormField label="Note">
            <input value={payNote} onChange={(e) => setPayNote(e.target.value)} className={inputCls} />
          </FormField>
        </form>
      </Modal>

      {/* Void Modal */}
      <Modal
        open={voidModalOpen}
        onClose={() => setVoidModalOpen(false)}
        title={`Void Invoice ${selectedInvoice?.refId ?? ''}`}
        subtitle="Retail stock will be restored via append-only reversal ledger entries."
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setVoidModalOpen(false)}>Cancel</Button>
            <Button variant="danger" size="sm" onClick={submitVoid}>Confirm Void</Button>
          </>
        }
      >
        <form onSubmit={submitVoid}>
          <FormField label="Reason for Voiding" required>
            <input value={voidReason} onChange={(e) => setVoidReason(e.target.value)} className={inputCls} placeholder="e.g., Duplicate invoice entry" />
          </FormField>
        </form>
      </Modal>

      {/* Simulated Reminder Modal */}
      <Modal
        open={reminderModalOpen}
        onClose={() => setReminderModalOpen(false)}
        title="Simulated Payment / Pickup Reminder"
        subtitle="Demo only — no external SMS, WhatsApp, or email will be sent."
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setReminderModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={submitReminder}>Log Simulated Reminder</Button>
          </>
        }
      >
        <form onSubmit={submitReminder} className="space-y-3.5">
          <Badge tone="amber">Simulated Integration (Local Preview Only)</Badge>
          <FormField label="Channel">
            <select value={remChannel} onChange={(e) => setRemChannel(e.target.value as 'WhatsApp' | 'SMS' | 'Email')} className={selectCls}>
              <option value="WhatsApp">WhatsApp</option>
              <option value="SMS">SMS</option>
              <option value="Email">Email</option>
            </select>
          </FormField>
          <FormField label="Message Preview">
            <textarea rows={3} value={remMessage} onChange={(e) => setRemMessage(e.target.value)} className={inputCls} />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
