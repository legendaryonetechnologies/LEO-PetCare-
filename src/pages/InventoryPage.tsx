import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Package,
  ArrowLeftRight,
  History,
  AlertTriangle,
  Clock,
  Download,
  PackagePlus,
} from 'lucide-react';
import { differenceInDays, parseISO, startOfDay } from 'date-fns';
import { usePetCareStore } from '@/store/usePetCareStore';
import { canAccess } from '@/lib/permissions';
import { exportToCsv } from '@/lib/exportUtils';
import { formatDateDisplay, formatDateTimeDisplay, formatINR, getBranchStock } from '@/lib/utils';
import type { ProductCategory, RetailProduct, StockMovementType } from '@/types';
import { Badge, Button, EmptyState, FormField, Modal, inputCls, selectCls } from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';

const CATEGORIES: ProductCategory[] = [
  'Food',
  'Treats',
  'Grooming Supply',
  'Hygiene',
  'Accessories',
  'Toys',
  'Supplements',
  'Litter & Bedding',
];

export function InventoryPage() {
  const store = usePetCareStore();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const role = store.preferences.activeRole;
  const branchId = store.preferences.activeBranchId;

  const [tab, setTab] = useState<'catalogue' | 'ledger'>('catalogue');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [stockFilter, setStockFilter] = useState<'all' | 'low_stock' | 'expiring'>('all');

  // Modals
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [activeProduct, setActiveProduct] = useState<RetailProduct | null>(null);

  useEffect(() => {
    const q = searchParams.get('q');
    if (q) setSearch(q);
    const flt = searchParams.get('filter');
    if (flt === 'low_stock' || flt === 'expiring') {
      setStockFilter(flt);
      searchParams.delete('filter');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // New Product Form
  const [prodForm, setProdForm] = useState({
    sku: '',
    barcode: '',
    name: '',
    category: 'Food' as ProductCategory,
    brand: '',
    unit: 'Pack',
    batch: '',
    expiryDate: '',
    costPrice: '200',
    price: '399',
    taxPercent: '12',
    reorderLevel: '8',
    isConsumable: false,
    supplierName: '',
    initialQty: '10',
  });

  // Movement Form
  const [movForm, setMovForm] = useState({
    branchId: branchId !== 'all' ? branchId : store.branches[0]?.id ?? 'br_adyar',
    type: 'purchase_receive' as StockMovementType,
    qty: '5',
    referenceLabel: '',
    note: '',
  });

  // Transfer Form
  const [trfForm, setTrfForm] = useState({
    fromBranchId: store.branches[0]?.id ?? 'br_adyar',
    toBranchId: store.branches[1]?.id ?? 'br_rspuram',
    qty: '2',
    note: '',
  });

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const today = startOfDay(new Date());
    return store.products.filter((p) => {
      if (p.archived) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      const st = getBranchStock(p, branchId);
      const threshold = branchId === 'all' ? p.reorderLevel * Math.max(1, store.branches.length - 1) : p.reorderLevel;
      if (stockFilter === 'low_stock' && st.available > threshold) return false;
      if (stockFilter === 'expiring') {
        if (!p.expiryDate) return false;
        const diff = differenceInDays(parseISO(p.expiryDate), today);
        if (diff > store.settings.expiryAlertDays) return false;
      }
      if (!q) return true;
      return (
        p.sku.toLowerCase().includes(q) ||
        p.barcode.includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.batch.toLowerCase().includes(q)
      );
    });
  }, [store.products, store.branches.length, store.settings.expiryAlertDays, branchId, categoryFilter, stockFilter, search]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.movements
      .filter((m) => branchId === 'all' || m.branchId === branchId)
      .filter((m) => {
        if (!q) return true;
        const prod = store.products.find((p) => p.id === m.productId);
        return (
          m.refId.toLowerCase().includes(q) ||
          (prod?.sku ?? '').toLowerCase().includes(q) ||
          (prod?.name ?? '').toLowerCase().includes(q) ||
          m.note.toLowerCase().includes(q)
        );
      });
  }, [store.movements, store.products, branchId, search]);

  const submitNewProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const targetBranch = branchId !== 'all' ? branchId : store.branches[0]?.id ?? 'br_adyar';
    const branchStock: RetailProduct['branchStock'] = {};
    for (const b of store.branches) {
      branchStock[b.id] = {
        available: b.id === targetBranch ? Math.max(0, Number(prodForm.initialQty) || 0) : 0,
        reserved: 0,
        damaged: 0,
        sold: 0,
      };
    }
    const res = store.addProduct({
      sku: prodForm.sku.trim(),
      barcode: prodForm.barcode.trim() || `890${Date.now().toString().slice(-9)}`,
      name: prodForm.name.trim(),
      category: prodForm.category,
      brand: prodForm.brand.trim() || 'House Brand',
      unit: prodForm.unit.trim() || 'Piece',
      batch: prodForm.batch.trim() || 'B-NEW',
      expiryDate: prodForm.expiryDate || undefined,
      costPrice: Number(prodForm.costPrice) || 0,
      price: Number(prodForm.price) || 0,
      taxPercent: Number(prodForm.taxPercent) || 0,
      reorderLevel: Number(prodForm.reorderLevel) || 5,
      isConsumable: prodForm.isConsumable,
      supplierName: prodForm.supplierName.trim() || 'Local Supplier',
      branchStock,
    });
    if (!res.ok) {
      showToast(res.error ?? 'Could not add product', 'error');
      return;
    }
    showToast(`Added ${res.data?.sku} to catalogue`, 'success');
    setProductModalOpen(false);
  };

  const openMovement = (product: RetailProduct) => {
    setActiveProduct(product);
    setMovForm({
      branchId: branchId !== 'all' ? branchId : store.branches[0]?.id ?? 'br_adyar',
      type: 'purchase_receive',
      qty: '10',
      referenceLabel: '',
      note: '',
    });
    setMovementModalOpen(true);
  };

  const submitMovement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    const res = store.recordStockMovement({
      productId: activeProduct.id,
      branchId: movForm.branchId,
      type: movForm.type,
      qty: Number(movForm.qty),
      referenceLabel: movForm.referenceLabel.trim() || undefined,
      note: movForm.note.trim() || `Manual ${movForm.type.replace('_', ' ')}`,
    });
    if (!res.ok) {
      showToast(res.error ?? 'Movement failed', 'error');
      return;
    }
    showToast(`Ledger entry ${res.data?.refId} recorded`, 'success');
    setMovementModalOpen(false);
  };

  const openTransfer = (product: RetailProduct) => {
    setActiveProduct(product);
    setTrfForm({
      fromBranchId: store.branches[0]?.id ?? 'br_adyar',
      toBranchId: store.branches[1]?.id ?? 'br_rspuram',
      qty: '2',
      note: '',
    });
    setTransferModalOpen(true);
  };

  const submitTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    const res = store.transferStock({
      productId: activeProduct.id,
      fromBranchId: trfForm.fromBranchId,
      toBranchId: trfForm.toBranchId,
      qty: Number(trfForm.qty),
      note: trfForm.note.trim(),
    });
    if (!res.ok) {
      showToast(res.error ?? 'Transfer failed', 'error');
      return;
    }
    showToast(`Transferred ${trfForm.qty} × ${activeProduct.sku}`, 'success');
    setTransferModalOpen(false);
  };

  const handleExport = () => {
    if (tab === 'catalogue') {
      exportToCsv(
        'leo-petcare-inventory.csv',
        ['SKU', 'Name', 'Category', 'Brand', 'Batch', 'Expiry', 'Available', 'Reserved', 'Damaged', 'Sold', 'Price'],
        filteredProducts.map((p) => {
          const st = getBranchStock(p, branchId);
          return [p.sku, p.name, p.category, p.brand, p.batch, p.expiryDate ?? '', st.available, st.reserved, st.damaged, st.sold, p.price];
        }),
      );
    } else {
      exportToCsv(
        'leo-petcare-stock-ledger.csv',
        ['Ref ID', 'Date', 'SKU', 'Branch', 'Type', 'Delta', 'Bucket', 'Reference', 'Note', 'By'],
        filteredMovements.map((m) => [
          m.refId,
          formatDateTimeDisplay(m.createdAt),
          store.products.find((p) => p.id === m.productId)?.sku ?? '',
          store.branches.find((b) => b.id === m.branchId)?.code ?? '',
          m.type,
          m.qtyDelta,
          m.bucket,
          m.referenceLabel ?? '',
          m.note,
          m.performedBy,
        ]),
      );
    }
    showToast('CSV exported', 'info');
  };

  const canCreate = canAccess(role, 'inventory', 'create');
  const canEdit = canAccess(role, 'inventory', 'edit');

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="surface-card rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-line p-0.5 bg-[var(--bg-subtle)]">
            <button
              type="button"
              onClick={() => setTab('catalogue')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'catalogue' ? 'bg-lavender-600 text-white shadow-xs' : 'text-ink-secondary'
              }`}
            >
              <Package className="w-3.5 h-3.5" /> Catalogue ({filteredProducts.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('ledger')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                tab === 'ledger' ? 'bg-lavender-600 text-white shadow-xs' : 'text-ink-secondary'
              }`}
            >
              <History className="w-3.5 h-3.5" /> Movement Ledger ({filteredMovements.length})
            </button>
          </div>

          <div className="relative min-w-[210px] flex-1">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Fast lookup: SKU, barcode, name, batch…"
              className={`${inputCls} pl-9 py-1.5`}
            />
          </div>

          {tab === 'catalogue' && (
            <>
              <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className={`${selectCls} w-auto py-1.5`} aria-label="Filter category">
                <option value="all">All Categories</option>
                {CATEGORIES.map((cat) => <option key={cat} value={cat}>{cat}</option>)}
              </select>
              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value as 'all' | 'low_stock' | 'expiring')}
                className={`${selectCls} w-auto py-1.5`}
                aria-label="Filter stock status"
              >
                <option value="all">All Stock</option>
                <option value="low_stock">Low Stock Only</option>
                <option value="expiring">Expiring ≤ {store.settings.expiryAlertDays}d</option>
              </select>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={handleExport}>
            <Download className="w-4 h-4" /> Export CSV
          </Button>
          {canCreate && (
            <Button size="sm" onClick={() => setProductModalOpen(true)}>
              <Plus className="w-4 h-4" /> Add SKU
            </Button>
          )}
        </div>
      </div>

      {/* Catalogue Table */}
      {tab === 'catalogue' ? (
        <div className="surface-card rounded-2xl overflow-hidden">
          {filteredProducts.length === 0 ? (
            <EmptyState icon={Package} title="No products match" description="Adjust search or stock filters, or add a new SKU." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-ink-muted border-b border-line">
                  <tr>
                    <th className="px-4 py-3 font-semibold">SKU / Barcode</th>
                    <th className="px-4 py-3 font-semibold">Product</th>
                    <th className="px-4 py-3 font-semibold">Category</th>
                    <th className="px-4 py-3 font-semibold">Batch / Expiry</th>
                    <th className="px-4 py-3 font-semibold text-center">Avail</th>
                    <th className="px-4 py-3 font-semibold text-center">Rsv</th>
                    <th className="px-4 py-3 font-semibold text-center">Dmg</th>
                    <th className="px-4 py-3 font-semibold text-center">Sold</th>
                    <th className="px-4 py-3 font-semibold text-right">Price</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredProducts.map((p) => {
                    const st = getBranchStock(p, branchId);
                    const threshold = branchId === 'all' ? p.reorderLevel * Math.max(1, store.branches.length - 1) : p.reorderLevel;
                    const isLow = st.available <= threshold;
                    const daysToExp = p.expiryDate ? differenceInDays(parseISO(p.expiryDate), startOfDay(new Date())) : null;
                    const isExpiring = daysToExp !== null && daysToExp <= store.settings.expiryAlertDays;
                    return (
                      <tr key={p.id} className="hover:bg-lavender-50/50 dark:hover:bg-lavender-900/15">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="text-xs font-mono font-semibold text-lavender-700 dark:text-lavender-300">{p.sku}</div>
                          <div className="text-[10.5px] text-ink-muted">{p.barcode}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-ink">{p.name}</div>
                          <div className="text-[11px] text-ink-muted flex items-center gap-1.5">
                            {p.brand} • {p.unit}
                            {p.isConsumable && <Badge tone="lavender">Consumable</Badge>}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-secondary whitespace-nowrap">{p.category}</td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          <div className="text-ink font-mono">{p.batch}</div>
                          {p.expiryDate ? (
                            <div className={`text-[11px] flex items-center gap-1 ${isExpiring ? 'text-amber-600 font-semibold' : 'text-ink-muted'}`}>
                              {isExpiring && <Clock className="w-3 h-3" />}
                              {formatDateDisplay(p.expiryDate)}
                            </div>
                          ) : (
                            <span className="text-[11px] text-ink-muted">No expiry</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold ${isLow ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200' : 'bg-mint-100 text-mint-800 dark:bg-mint-900/40 dark:text-mint-200'}`}>
                            {isLow && <AlertTriangle className="w-3 h-3" />}
                            {st.available}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center text-xs font-medium text-sky-700 dark:text-sky-300">{st.reserved}</td>
                        <td className="px-4 py-3 text-center text-xs font-medium text-rose-600 dark:text-rose-400">{st.damaged}</td>
                        <td className="px-4 py-3 text-center text-xs font-medium text-ink-secondary">{st.sold}</td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="font-semibold text-ink">{formatINR(p.price)}</div>
                          <div className="text-[10.5px] text-ink-muted">GST {p.taxPercent}%</div>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {canEdit && (
                            <div className="inline-flex items-center gap-1">
                              <Button size="xs" variant="secondary" onClick={() => openMovement(p)} title="Receive / Adjust">
                                <PackagePlus className="w-3.5 h-3.5" />
                              </Button>
                              <Button size="xs" variant="ghost" onClick={() => openTransfer(p)} title="Transfer Branch">
                                <ArrowLeftRight className="w-3.5 h-3.5" />
                              </Button>
                            </div>
                          )}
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
        /* Append-Only Movement Ledger */
        <div className="surface-card rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-ink-muted border-b border-line">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ref ID</th>
                  <th className="px-4 py-3 font-semibold">Date &amp; Time</th>
                  <th className="px-4 py-3 font-semibold">SKU / Product</th>
                  <th className="px-4 py-3 font-semibold">Branch</th>
                  <th className="px-4 py-3 font-semibold">Movement</th>
                  <th className="px-4 py-3 font-semibold text-right">Qty Delta</th>
                  <th className="px-4 py-3 font-semibold">Note / Ref</th>
                  <th className="px-4 py-3 font-semibold">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredMovements.map((m) => {
                  const prod = store.products.find((p) => p.id === m.productId);
                  const br = store.branches.find((b) => b.id === m.branchId);
                  return (
                    <tr key={m.id} className="hover:bg-lavender-50/40 dark:hover:bg-lavender-900/10">
                      <td className="px-4 py-3 text-xs font-mono text-ink-muted">{m.refId}</td>
                      <td className="px-4 py-3 text-xs text-ink-secondary whitespace-nowrap">{formatDateTimeDisplay(m.createdAt)}</td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-mono font-semibold text-ink">{prod?.sku ?? '—'}</div>
                        <div className="text-[11px] text-ink-muted truncate max-w-[180px]">{prod?.name}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-secondary">{br?.code ?? m.branchId}</td>
                      <td className="px-4 py-3">
                        <Badge tone={m.qtyDelta >= 0 ? 'mint' : 'lavender'}>{m.type.replace(/_/g, ' ')}</Badge>
                      </td>
                      <td className={`px-4 py-3 text-right text-xs font-bold ${m.qtyDelta >= 0 ? 'text-mint-600' : 'text-rose-600'}`}>
                        {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-secondary max-w-[220px] truncate" title={m.note}>
                        {m.referenceLabel ? <span className="font-mono text-lavender-600 mr-1">[{m.referenceLabel}]</span> : null}
                        {m.note}
                      </td>
                      <td className="px-4 py-3 text-xs text-ink-muted whitespace-nowrap">{m.performedBy}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add SKU Modal */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title="Add Retail Product / Consumable"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setProductModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={submitNewProduct}>Create SKU</Button>
          </>
        }
      >
        <form onSubmit={submitNewProduct} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="SKU" required>
            <input value={prodForm.sku} onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value })} className={inputCls} placeholder="e.g., LP-TR-MN01" />
          </FormField>
          <FormField label="Product Name" required>
            <input value={prodForm.name} onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })} className={inputCls} placeholder="Product title" />
          </FormField>
          <FormField label="Category">
            <select value={prodForm.category} onChange={(e) => setProdForm({ ...prodForm, category: e.target.value as ProductCategory })} className={selectCls}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </FormField>
          <FormField label="Brand">
            <input value={prodForm.brand} onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })} className={inputCls} />
          </FormField>
          <FormField label="Batch">
            <input value={prodForm.batch} onChange={(e) => setProdForm({ ...prodForm, batch: e.target.value })} className={inputCls} placeholder="B26-01" />
          </FormField>
          <FormField label="Expiry Date">
            <input type="date" value={prodForm.expiryDate} onChange={(e) => setProdForm({ ...prodForm, expiryDate: e.target.value })} className={inputCls} />
          </FormField>
          <FormField label="Cost Price (₹)">
            <input type="number" min="0" value={prodForm.costPrice} onChange={(e) => setProdForm({ ...prodForm, costPrice: e.target.value })} className={inputCls} />
          </FormField>
          <FormField label="Selling Price (₹)">
            <input type="number" min="0" value={prodForm.price} onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })} className={inputCls} />
          </FormField>
          <FormField label="Opening Qty (active branch)">
            <input type="number" min="0" value={prodForm.initialQty} onChange={(e) => setProdForm({ ...prodForm, initialQty: e.target.value })} className={inputCls} />
          </FormField>
          <FormField label="Reorder Alert Level">
            <input type="number" min="0" value={prodForm.reorderLevel} onChange={(e) => setProdForm({ ...prodForm, reorderLevel: e.target.value })} className={inputCls} />
          </FormField>
          <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
            <input type="checkbox" checked={prodForm.isConsumable} onChange={(e) => setProdForm({ ...prodForm, isConsumable: e.target.checked })} className="accent-lavender-600 rounded" />
            Also used as grooming salon consumable
          </label>
        </form>
      </Modal>

      {/* Stock Movement Modal */}
      <Modal
        open={movementModalOpen}
        onClose={() => setMovementModalOpen(false)}
        title={`Record Stock Movement — ${activeProduct?.sku ?? ''}`}
        subtitle={activeProduct?.name}
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setMovementModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={submitMovement}>Post Ledger Entry</Button>
          </>
        }
      >
        <form onSubmit={submitMovement} className="space-y-3.5">
          <FormField label="Branch">
            <select value={movForm.branchId} onChange={(e) => setMovForm({ ...movForm, branchId: e.target.value })} className={selectCls}>
              {store.branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </FormField>
          <FormField label="Movement Type">
            <select value={movForm.type} onChange={(e) => setMovForm({ ...movForm, type: e.target.value as StockMovementType })} className={selectCls}>
              <option value="purchase_receive">Purchase Receive (+Available)</option>
              <option value="return_restock">Customer Return Restock (+Available)</option>
              <option value="reserve">Reserve Stock (-Available / +Reserved)</option>
              <option value="release_reserve">Release Reserve (+Available / -Reserved)</option>
              <option value="damage">Mark Damaged (-Available / +Damaged)</option>
              <option value="adjustment">Positive Adjustment (+Available)</option>
            </select>
          </FormField>
          <FormField label="Quantity">
            <input type="number" min="1" value={movForm.qty} onChange={(e) => setMovForm({ ...movForm, qty: e.target.value })} className={inputCls} />
          </FormField>
          <FormField label="Reference (PO / Return #)">
            <input value={movForm.referenceLabel} onChange={(e) => setMovForm({ ...movForm, referenceLabel: e.target.value })} className={inputCls} placeholder="e.g., PO-2026-088" />
          </FormField>
          <FormField label="Note">
            <input value={movForm.note} onChange={(e) => setMovForm({ ...movForm, note: e.target.value })} className={inputCls} placeholder="Reason or supplier batch note" />
          </FormField>
        </form>
      </Modal>

      {/* Inter-branch Transfer Modal */}
      <Modal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        title={`Transfer Stock — ${activeProduct?.sku ?? ''}`}
        subtitle="Atomically records transfer_out and transfer_in ledger movements."
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setTransferModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={submitTransfer}>Confirm Transfer</Button>
          </>
        }
      >
        <form onSubmit={submitTransfer} className="space-y-3.5">
          <FormField label="From Branch">
            <select value={trfForm.fromBranchId} onChange={(e) => setTrfForm({ ...trfForm, fromBranchId: e.target.value })} className={selectCls}>
              {store.branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name} ({activeProduct ? getBranchStock(activeProduct, b.id).available : 0} avail)</option>)}
            </select>
          </FormField>
          <FormField label="To Branch">
            <select value={trfForm.toBranchId} onChange={(e) => setTrfForm({ ...trfForm, toBranchId: e.target.value })} className={selectCls}>
              {store.branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </FormField>
          <FormField label="Quantity">
            <input type="number" min="1" value={trfForm.qty} onChange={(e) => setTrfForm({ ...trfForm, qty: e.target.value })} className={inputCls} />
          </FormField>
          <FormField label="Note">
            <input value={trfForm.note} onChange={(e) => setTrfForm({ ...trfForm, note: e.target.value })} className={inputCls} placeholder="e.g., Replenishing weekend stock" />
          </FormField>
        </form>
      </Modal>
    </div>
  );
}
