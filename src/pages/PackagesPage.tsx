import { useMemo, useState } from 'react';
import { Plus, Search, Sparkles, Edit3, Copy, Archive, RotateCcw, Clock } from 'lucide-react';
import { usePetCareStore } from '@/store/usePetCareStore';
import { canAccess } from '@/lib/permissions';
import { formatINR } from '@/lib/utils';
import type { PetSpecies, ServicePackage } from '@/types';
import { Badge, Button, EmptyState, FormField, Modal, StatusChip, inputCls } from '@/components/ui';
import { useToast } from '@/components/ui/ToastProvider';

const ALL_SPECIES: PetSpecies[] = ['Dog', 'Cat', 'Bird', 'Rabbit', 'Small Pet'];

export function PackagesPage() {
  const store = usePetCareStore();
  const { showToast } = useToast();
  const role = store.preferences.activeRole;

  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServicePackage | null>(null);

  const [form, setForm] = useState({
    serviceCode: '',
    name: '',
    speciesEligibility: ['Dog'] as PetSpecies[],
    durationMinutes: '60',
    price: '990',
    combinationText: '',
    description: '',
    active: true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.packages.filter((p) => {
      if (p.archived !== showArchived) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.serviceCode.toLowerCase().includes(q) ||
        p.speciesEligibility.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [store.packages, search, showArchived]);

  const openNew = () => {
    setEditing(null);
    setForm({
      serviceCode: '',
      name: '',
      speciesEligibility: ['Dog'],
      durationMinutes: '60',
      price: '950',
      combinationText: 'Warm Bath, Blow Dry, Nail Trim, Ear Wipe',
      description: '',
      active: true,
    });
    setErrors({});
    setModalOpen(true);
  };

  const openEdit = (pkg: ServicePackage) => {
    setEditing(pkg);
    setForm({
      serviceCode: pkg.serviceCode,
      name: pkg.name,
      speciesEligibility: pkg.speciesEligibility,
      durationMinutes: String(pkg.durationMinutes),
      price: String(pkg.price),
      combinationText: pkg.combination.join(', '),
      description: pkg.description,
      active: pkg.active,
    });
    setErrors({});
    setModalOpen(true);
  };

  const toggleSpecies = (sp: PetSpecies) => {
    setForm((prev) => ({
      ...prev,
      speciesEligibility: prev.speciesEligibility.includes(sp)
        ? prev.speciesEligibility.filter((s) => s !== sp)
        : [...prev.speciesEligibility, sp],
    }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.serviceCode.trim()) errs.serviceCode = 'Service code is required.';
    if (!form.name.trim()) errs.name = 'Package name is required.';
    if (!form.speciesEligibility.length) errs.species = 'Select at least one eligible species.';
    if (Number(form.durationMinutes) <= 0) errs.duration = 'Duration must be positive.';
    if (Number(form.price) < 0) errs.price = 'Price cannot be negative.';
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const payload = {
      serviceCode: form.serviceCode.trim().toUpperCase(),
      name: form.name.trim(),
      speciesEligibility: form.speciesEligibility,
      durationMinutes: Number(form.durationMinutes),
      price: Number(form.price),
      combination: form.combinationText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      description: form.description.trim(),
      suggestedConsumables: editing?.suggestedConsumables ?? [],
      active: form.active,
    };

    const res = editing ? store.updatePackage(editing.id, payload) : store.addPackage(payload);
    if (!res.ok) {
      showToast(res.error ?? 'Could not save package', 'error');
      return;
    }
    showToast(editing ? `Updated ${payload.name}` : `Created ${payload.name}`, 'success');
    setModalOpen(false);
  };

  const canCreate = canAccess(role, 'packages', 'create');
  const canEdit = canAccess(role, 'packages', 'edit');
  const canArchive = canAccess(role, 'packages', 'archive');

  return (
    <div className="space-y-5">
      <div className="surface-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search service code, package name, species…"
              className={`${inputCls} pl-9 py-1.5`}
            />
          </div>
          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary cursor-pointer">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} className="accent-lavender-600 rounded" />
            Archived
          </label>
        </div>
        {canCreate && (
          <Button size="sm" onClick={openNew}>
            <Plus className="w-4 h-4" /> New Package
          </Button>
        )}
      </div>

      <p className="text-xs text-ink-muted px-1">
        Cosmetic grooming &amp; hygiene packages only — no medical or veterinary treatment advice.
      </p>

      {filtered.length === 0 ? (
        <div className="surface-card rounded-2xl">
          <EmptyState icon={Sparkles} title="No service packages match" description="Create a grooming package to use in appointment booking." />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((pkg) => (
            <div key={pkg.id} className="surface-card rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-lavender-400 transition">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-mono text-lavender-600 dark:text-lavender-400 font-semibold">{pkg.serviceCode}</span>
                    <h3 className="font-display font-bold text-base text-ink leading-snug mt-0.5">{pkg.name}</h3>
                  </div>
                  <StatusChip status={pkg.active ? 'active' : 'inactive'} />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pkg.speciesEligibility.map((sp) => (
                    <Badge key={sp} tone="lavender">{sp}</Badge>
                  ))}
                  <Badge tone="mint"><Clock className="w-3 h-3" /> {pkg.durationMinutes} min</Badge>
                </div>
                <p className="text-xs text-ink-secondary leading-relaxed">{pkg.description || 'Standard salon grooming package.'}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {pkg.combination.map((step, i) => (
                    <span key={i} className="text-[11px] px-2 py-0.5 rounded-lg bg-[var(--bg-subtle)] text-ink-secondary border border-line">
                      {step}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-line flex items-center justify-between">
                <div className="font-display text-xl font-bold text-ink">{formatINR(pkg.price)}</div>
                <div className="flex items-center gap-1">
                  {canCreate && (
                    <Button
                      size="xs"
                      variant="ghost"
                      title="Duplicate package"
                      onClick={() => {
                        const r = store.duplicatePackage(pkg.id);
                        showToast(r.ok ? `Duplicated as ${r.data?.serviceCode}` : (r.error ?? 'Error'), r.ok ? 'info' : 'error');
                      }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  {canEdit && (
                    <Button size="xs" variant="ghost" onClick={() => openEdit(pkg)} aria-label="Edit package">
                      <Edit3 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  {canArchive && (
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        store.toggleArchivePackage(pkg.id, !pkg.archived);
                        showToast(pkg.archived ? 'Package restored' : 'Package archived', 'info');
                      }}
                    >
                      {pkg.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Package — ${editing.serviceCode}` : 'New Service Package'}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={submit}>{editing ? 'Save Changes' : 'Create Package'}</Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <FormField label="Service Code" required error={errors.serviceCode}>
              <input value={form.serviceCode} onChange={(e) => setForm({ ...form, serviceCode: e.target.value })} className={inputCls} placeholder="e.g., GR-SPA-XL" />
            </FormField>
            <FormField label="Package Name" required error={errors.name}>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} placeholder="e.g., Deluxe Coat Spa" />
            </FormField>
            <FormField label="Duration (minutes)" required error={errors.duration}>
              <input type="number" min="15" step="5" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} className={inputCls} />
            </FormField>
            <FormField label="Price (₹)" required error={errors.price}>
              <input type="number" min="0" step="10" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className={inputCls} />
            </FormField>
          </div>

          <FormField label="Species Eligibility" required error={errors.species}>
            <div className="flex flex-wrap gap-2 pt-1">
              {ALL_SPECIES.map((sp) => {
                const active = form.speciesEligibility.includes(sp);
                return (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => toggleSpecies(sp)}
                    className={`px-3 py-1 rounded-xl text-xs font-semibold border cursor-pointer transition ${
                      active
                        ? 'bg-lavender-600 text-white border-lavender-600'
                        : 'border-line text-ink-secondary hover:bg-lavender-50'
                    }`}
                  >
                    {sp}
                  </button>
                );
              })}
            </div>
          </FormField>

          <FormField label="Included Combination (comma separated)">
            <input value={form.combinationText} onChange={(e) => setForm({ ...form, combinationText: e.target.value })} className={inputCls} placeholder="Bath, Blow Dry, Nail Trim" />
          </FormField>

          <FormField label="Description">
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={inputCls} />
          </FormField>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} className="accent-mint-600 rounded" />
            Active &amp; available for booking
          </label>
        </form>
      </Modal>
    </div>
  );
}
