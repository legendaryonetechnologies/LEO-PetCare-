import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  PawPrint,
  Users,
  LayoutGrid,
  List,
  Edit3,
  Archive,
  RotateCcw,
  CalendarPlus,
  Phone,
  Mail,
  Download,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { usePetCareStore } from '@/store/usePetCareStore';
import { canAccess } from '@/lib/permissions';
import { exportToCsv } from '@/lib/exportUtils';
import { formatDateDisplay, validateEmail, validateIndianPhone } from '@/lib/utils';
import type { Customer, MembershipTier, PetProfile, PetSpecies } from '@/types';
import {
  Badge,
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

const SPECIES_OPTIONS: PetSpecies[] = ['Dog', 'Cat', 'Bird', 'Rabbit', 'Small Pet'];
const AVATAR_COLORS = ['#a78bfa', '#34d399', '#60a5fa', '#f472b6', '#fbbf24', '#2dd4bf', '#818cf8', '#fb923c'];

export function CustomersPage() {
  const store = usePetCareStore();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const role = store.preferences.activeRole;

  const [tab, setTab] = useState<'pets' | 'owners'>('pets');
  const [viewMode, setViewMode] = useState<'table' | 'gallery'>('table');
  const [search, setSearch] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState<string>('all');
  const [showArchived, setShowArchived] = useState(false);

  // Modals & Drawers
  const [petModalOpen, setPetModalOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<PetProfile | null>(null);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [editingOwner, setEditingOwner] = useState<Customer | null>(null);
  const [selectedPetId, setSelectedPetId] = useState<string | null>(null);
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>(null);

  // Handle query params from header search or quick actions
  useEffect(() => {
    if (searchParams.get('newPet') === '1' && canAccess(role, 'customers', 'create')) {
      setEditingPet(null);
      setPetModalOpen(true);
      searchParams.delete('newPet');
      setSearchParams(searchParams, { replace: true });
    }
    const petParam = searchParams.get('pet');
    if (petParam) {
      setSelectedPetId(petParam);
      setTab('pets');
    }
    const custParam = searchParams.get('customer');
    if (custParam) {
      setSelectedOwnerId(custParam);
      setTab('owners');
    }
  }, [searchParams, setSearchParams, role]);

  // Pet form state
  const [petForm, setPetForm] = useState({
    customerId: '',
    name: '',
    species: 'Dog' as PetSpecies,
    breed: '',
    age: '',
    weightKg: '',
    gender: 'Male' as PetProfile['gender'],
    coatType: '',
    groomingPreferences: '',
    documentedRestrictions: '',
    consentSigned: true,
    notes: '',
    avatarColor: AVATAR_COLORS[0],
  });
  const [petErrors, setPetErrors] = useState<Record<string, string>>({});

  // Owner form state
  const [ownerForm, setOwnerForm] = useState({
    name: '',
    phone: '',
    email: '',
    address: '',
    city: 'Chennai',
    branchId: store.branches[0]?.id ?? 'br_adyar',
    membershipTier: 'none' as MembershipTier,
    membershipExpiry: '',
    notes: '',
  });
  const [ownerErrors, setOwnerErrors] = useState<Record<string, string>>({});

  const filteredPets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.pets.filter((p) => {
      if (p.archived !== showArchived) return false;
      if (speciesFilter !== 'all' && p.species !== speciesFilter) return false;
      const owner = store.customers.find((c) => c.id === p.customerId);
      if (store.preferences.activeBranchId !== 'all' && owner && owner.branchId !== store.preferences.activeBranchId) {
        return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.refId.toLowerCase().includes(q) ||
        p.breed.toLowerCase().includes(q) ||
        (owner?.name ?? '').toLowerCase().includes(q) ||
        (owner?.phone ?? '').toLowerCase().includes(q)
      );
    });
  }, [store.pets, store.customers, search, speciesFilter, showArchived, store.preferences.activeBranchId]);

  const filteredOwners = useMemo(() => {
    const q = search.trim().toLowerCase();
    return store.customers.filter((c) => {
      if (c.archived !== showArchived) return false;
      if (store.preferences.activeBranchId !== 'all' && c.branchId !== store.preferences.activeBranchId) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.refId.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
      );
    });
  }, [store.customers, search, showArchived, store.preferences.activeBranchId]);

  const openNewPet = (preselectedOwnerId?: string) => {
    setEditingPet(null);
    setPetForm({
      customerId: preselectedOwnerId ?? store.customers.find((c) => !c.archived)?.id ?? '',
      name: '',
      species: 'Dog',
      breed: '',
      age: '',
      weightKg: '',
      gender: 'Male',
      coatType: '',
      groomingPreferences: '',
      documentedRestrictions: '',
      consentSigned: true,
      notes: '',
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
    });
    setPetErrors({});
    setPetModalOpen(true);
  };

  const openEditPet = (pet: PetProfile) => {
    setEditingPet(pet);
    setPetForm({
      customerId: pet.customerId,
      name: pet.name,
      species: pet.species,
      breed: pet.breed,
      age: pet.age,
      weightKg: pet.weightKg ? String(pet.weightKg) : '',
      gender: pet.gender,
      coatType: pet.coatType,
      groomingPreferences: pet.groomingPreferences,
      documentedRestrictions: pet.documentedRestrictions,
      consentSigned: pet.consentSigned,
      notes: pet.notes,
      avatarColor: pet.avatarColor,
    });
    setPetErrors({});
    setPetModalOpen(true);
  };

  const submitPet = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!petForm.customerId) errs.customerId = 'Select an owner.';
    if (!petForm.name.trim()) errs.name = 'Pet name is required.';
    if (!petForm.breed.trim()) errs.breed = 'Breed is required.';
    if (petForm.weightKg && (Number.isNaN(Number(petForm.weightKg)) || Number(petForm.weightKg) < 0)) {
      errs.weightKg = 'Weight must be a nonnegative number.';
    }
    setPetErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const payload = {
      customerId: petForm.customerId,
      name: petForm.name.trim(),
      species: petForm.species,
      breed: petForm.breed.trim(),
      age: petForm.age.trim() || 'Unknown',
      weightKg: petForm.weightKg ? Number(petForm.weightKg) : undefined,
      gender: petForm.gender,
      coatType: petForm.coatType.trim(),
      groomingPreferences: petForm.groomingPreferences.trim(),
      documentedRestrictions: petForm.documentedRestrictions.trim(),
      consentSigned: petForm.consentSigned,
      consentDate: petForm.consentSigned ? new Date().toISOString().slice(0, 10) : undefined,
      notes: petForm.notes.trim(),
      avatarColor: petForm.avatarColor,
    };

    const res = editingPet ? store.updatePet(editingPet.id, payload) : store.addPet(payload);
    if (!res.ok) {
      showToast(res.error ?? 'Could not save pet', 'error');
      return;
    }
    showToast(editingPet ? `Updated ${payload.name}` : `Created pet profile for ${payload.name}`, 'success');
    setPetModalOpen(false);
  };

  const openNewOwner = () => {
    setEditingOwner(null);
    setOwnerForm({
      name: '',
      phone: '',
      email: '',
      address: '',
      city: 'Chennai',
      branchId: store.preferences.activeBranchId !== 'all' ? store.preferences.activeBranchId : store.branches[0]?.id ?? 'br_adyar',
      membershipTier: 'none',
      membershipExpiry: '',
      notes: '',
    });
    setOwnerErrors({});
    setOwnerModalOpen(true);
  };

  const openEditOwner = (owner: Customer) => {
    setEditingOwner(owner);
    setOwnerForm({
      name: owner.name,
      phone: owner.phone,
      email: owner.email,
      address: owner.address,
      city: owner.city,
      branchId: owner.branchId,
      membershipTier: owner.membershipTier,
      membershipExpiry: owner.membershipExpiry ?? '',
      notes: owner.notes,
    });
    setOwnerErrors({});
    setOwnerModalOpen(true);
  };

  const submitOwner = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!ownerForm.name.trim()) errs.name = 'Owner name is required.';
    if (!validateIndianPhone(ownerForm.phone)) errs.phone = 'Enter a valid 10-digit Indian phone number.';
    if (!validateEmail(ownerForm.email)) errs.email = 'Enter a valid email address.';
    setOwnerErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const payload = {
      name: ownerForm.name.trim(),
      phone: ownerForm.phone.trim(),
      email: ownerForm.email.trim(),
      address: ownerForm.address.trim(),
      city: ownerForm.city.trim(),
      branchId: ownerForm.branchId,
      membershipTier: ownerForm.membershipTier,
      membershipExpiry: ownerForm.membershipExpiry || undefined,
      notes: ownerForm.notes.trim(),
    };

    const res = editingOwner ? store.updateCustomer(editingOwner.id, payload) : store.addCustomer(payload);
    if (!res.ok) {
      showToast(res.error ?? 'Could not save customer', 'error');
      return;
    }
    showToast(editingOwner ? `Updated ${payload.name}` : `Added customer ${payload.name}`, 'success');
    setOwnerModalOpen(false);
  };

  const handleExport = () => {
    if (tab === 'pets') {
      exportToCsv(
        'leo-petcare-pets.csv',
        ['Ref ID', 'Pet Name', 'Owner', 'Species', 'Breed', 'Age', 'Consent', 'Restrictions'],
        filteredPets.map((p) => {
          const owner = store.customers.find((c) => c.id === p.customerId);
          return [p.refId, p.name, owner?.name ?? '', p.species, p.breed, p.age, p.consentSigned ? 'Signed' : 'Pending', p.documentedRestrictions];
        }),
      );
    } else {
      exportToCsv(
        'leo-petcare-customers.csv',
        ['Ref ID', 'Owner Name', 'Phone', 'Email', 'City', 'Membership', 'Expiry', 'Pets'],
        filteredOwners.map((c) => [
          c.refId,
          c.name,
          c.phone,
          c.email,
          c.city,
          c.membershipTier,
          c.membershipExpiry ?? '',
          store.pets.filter((p) => p.customerId === c.id && !p.archived).length,
        ]),
      );
    }
    showToast('CSV export downloaded', 'info');
  };

  const selectedPet = store.pets.find((p) => p.id === selectedPetId) ?? null;
  const selectedPetOwner = selectedPet ? store.customers.find((c) => c.id === selectedPet.customerId) : null;
  const selectedOwner = store.customers.find((c) => c.id === selectedOwnerId) ?? null;

  const canCreate = canAccess(role, 'customers', 'create');
  const canEdit = canAccess(role, 'customers', 'edit');
  const canArchive = canAccess(role, 'customers', 'archive');

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="surface-card rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-line p-0.5 bg-[var(--bg-subtle)]">
            <button
              type="button"
              onClick={() => setTab('pets')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === 'pets' ? 'bg-lavender-600 text-white shadow-xs' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <PawPrint className="w-3.5 h-3.5" /> Pet Profiles ({filteredPets.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('owners')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === 'owners' ? 'bg-lavender-600 text-white shadow-xs' : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Users className="w-3.5 h-3.5" /> Owners ({filteredOwners.length})
            </button>
          </div>

          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'pets' ? 'Search pet, breed, owner, ref ID…' : 'Search owner, phone, city…'}
              className={`${inputCls} pl-9 py-1.5`}
            />
          </div>

          {tab === 'pets' && (
            <select
              value={speciesFilter}
              onChange={(e) => setSpeciesFilter(e.target.value)}
              aria-label="Filter by species"
              className={`${selectCls} w-auto py-1.5`}
            >
              <option value="all">All Species</option>
              {SPECIES_OPTIONS.map((sp) => (
                <option key={sp} value={sp}>{sp}</option>
              ))}
            </select>
          )}

          <label className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary cursor-pointer px-2">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded accent-lavender-600"
            />
            Archived
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tab === 'pets' && (
            <div className="inline-flex rounded-xl border border-line p-0.5 bg-[var(--bg-subtle)]">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                className={`p-1.5 rounded-lg cursor-pointer ${viewMode === 'table' ? 'bg-[var(--bg-surface)] text-lavender-600 shadow-xs' : 'text-ink-muted'}`}
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                aria-label="Gallery view"
                className={`p-1.5 rounded-lg cursor-pointer ${viewMode === 'gallery' ? 'bg-[var(--bg-surface)] text-lavender-600 shadow-xs' : 'text-ink-muted'}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          )}
          <Button size="sm" variant="outline" onClick={handleExport}>
            <Download className="w-4 h-4" /> Export CSV
          </Button>
          {canCreate && (
            <>
              <Button size="sm" variant="secondary" onClick={openNewOwner}>
                <Plus className="w-4 h-4" /> New Owner
              </Button>
              <Button size="sm" onClick={() => openNewPet()}>
                <Plus className="w-4 h-4" /> New Pet
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Pets View */}
      {tab === 'pets' ? (
        filteredPets.length === 0 ? (
          <div className="surface-card rounded-2xl">
            <EmptyState
              icon={PawPrint}
              title="No pet profiles match"
              description="Try adjusting your search or species filter, or create a new pet profile."
              action={canCreate ? <Button size="sm" onClick={() => openNewPet()}>Add Pet Profile</Button> : undefined}
            />
          </div>
        ) : viewMode === 'gallery' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredPets.map((pet) => {
              const owner = store.customers.find((c) => c.id === pet.customerId);
              return (
                <div
                  key={pet.id}
                  onClick={() => setSelectedPetId(pet.id)}
                  className="surface-card rounded-2xl p-4 hover:border-lavender-400 dark:hover:border-lavender-600 transition cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="w-12 h-12 rounded-2xl flex items-center justify-center text-white font-display font-bold text-base shrink-0 shadow-xs"
                      style={{ backgroundColor: pet.avatarColor }}
                    >
                      {pet.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display font-bold text-sm text-ink truncate">{pet.name}</h3>
                        <Badge tone={pet.consentSigned ? 'mint' : 'amber'}>
                          {pet.consentSigned ? 'Consent OK' : 'Pending'}
                        </Badge>
                      </div>
                      <p className="text-xs text-ink-secondary truncate">{pet.species} • {pet.breed}</p>
                      <p className="text-[11px] text-ink-muted truncate mt-0.5">Owner: {owner?.name ?? '—'}</p>
                    </div>
                  </div>
                  <div className="text-[11.5px] text-ink-secondary bg-[var(--bg-subtle)] rounded-xl p-2.5 line-clamp-2">
                    <span className="font-semibold text-ink">Pref:</span> {pet.groomingPreferences || 'Standard groom'}
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-ink-muted">
                    <span>{pet.refId} • {pet.age}</span>
                    {pet.documentedRestrictions && pet.documentedRestrictions.toLowerCase() !== 'none documented.' && (
                      <span className="text-amber-600 dark:text-amber-400 font-semibold flex items-center gap-0.5">
                        <AlertCircle className="w-3 h-3" /> Handling Note
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="surface-card rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-ink-muted border-b border-line">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Ref ID</th>
                    <th className="px-4 py-3 font-semibold">Pet Name</th>
                    <th className="px-4 py-3 font-semibold">Owner</th>
                    <th className="px-4 py-3 font-semibold">Species / Breed</th>
                    <th className="px-4 py-3 font-semibold">Age</th>
                    <th className="px-4 py-3 font-semibold">Notes / Restrictions</th>
                    <th className="px-4 py-3 font-semibold">Consent</th>
                    <th className="px-4 py-3 font-semibold">Updated</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredPets.map((pet) => {
                    const owner = store.customers.find((c) => c.id === pet.customerId);
                    return (
                      <tr
                        key={pet.id}
                        className="hover:bg-lavender-50/50 dark:hover:bg-lavender-900/15 transition-colors"
                      >
                        <td className="px-4 py-3 text-xs font-mono text-ink-muted">{pet.refId}</td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setSelectedPetId(pet.id)}
                            className="flex items-center gap-2.5 text-left cursor-pointer group"
                          >
                            <span
                              className="w-8 h-8 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0"
                              style={{ backgroundColor: pet.avatarColor }}
                            >
                              {pet.name.slice(0, 2).toUpperCase()}
                            </span>
                            <span className="font-semibold text-ink group-hover:text-lavender-600">{pet.name}</span>
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-ink font-medium">{owner?.name ?? '—'}</div>
                          <div className="text-[11px] text-ink-muted">{owner?.phone}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-ink">{pet.species}</div>
                          <div className="text-[11px] text-ink-muted">{pet.breed}</div>
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-secondary whitespace-nowrap">{pet.age}</td>
                        <td className="px-4 py-3 text-xs text-ink-secondary max-w-[220px] truncate" title={pet.documentedRestrictions || pet.notes}>
                          {pet.documentedRestrictions || pet.notes || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={pet.consentSigned ? 'mint' : 'amber'}>
                            {pet.consentSigned ? 'Signed' : 'Pending'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-muted whitespace-nowrap">
                          {formatDateDisplay(pet.updatedAt)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {canEdit && (
                              <Button size="xs" variant="ghost" onClick={() => openEditPet(pet)} aria-label={`Edit ${pet.name}`}>
                                <Edit3 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            {canArchive && (
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => {
                                  store.toggleArchivePet(pet.id, !pet.archived);
                                  showToast(pet.archived ? `Restored ${pet.name}` : `Archived ${pet.name}`, 'info');
                                }}
                                aria-label={pet.archived ? 'Restore' : 'Archive'}
                              >
                                {pet.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        /* Owners Table */
        <div className="surface-card rounded-2xl overflow-hidden">
          {filteredOwners.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No customers found"
              description="Add a new pet owner to begin booking grooming or counter sales."
              action={canCreate ? <Button size="sm" onClick={openNewOwner}>New Owner</Button> : undefined}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[var(--bg-subtle)] text-[11px] uppercase tracking-wider text-ink-muted border-b border-line">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Ref ID</th>
                    <th className="px-4 py-3 font-semibold">Owner</th>
                    <th className="px-4 py-3 font-semibold">Contact</th>
                    <th className="px-4 py-3 font-semibold">City / Branch</th>
                    <th className="px-4 py-3 font-semibold">Pets</th>
                    <th className="px-4 py-3 font-semibold">Membership</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {filteredOwners.map((c) => {
                    const petCount = store.pets.filter((p) => p.customerId === c.id && !p.archived).length;
                    const branch = store.branches.find((b) => b.id === c.branchId);
                    return (
                      <tr key={c.id} className="hover:bg-lavender-50/50 dark:hover:bg-lavender-900/15">
                        <td className="px-4 py-3 text-xs font-mono text-ink-muted">{c.refId}</td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => setSelectedOwnerId(c.id)}
                            className="font-semibold text-ink hover:text-lavender-600 cursor-pointer text-left"
                          >
                            {c.name}
                          </button>
                          <div className="text-[11px] text-ink-muted">{c.loyaltyPoints} pts</div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="text-ink flex items-center gap-1"><Phone className="w-3 h-3 text-ink-muted" /> {c.phone}</div>
                          {c.email && <div className="text-ink-muted flex items-center gap-1 mt-0.5"><Mail className="w-3 h-3" /> {c.email}</div>}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div className="text-ink">{c.city}</div>
                          <div className="text-ink-muted">{branch?.code}</div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone="lavender">{petCount} pet{petCount === 1 ? '' : 's'}</Badge>
                        </td>
                        <td className="px-4 py-3">
                          <StatusChip status={c.membershipTier} />
                          {c.membershipExpiry && (
                            <div className="text-[10.5px] text-ink-muted mt-0.5">Exp: {formatDateDisplay(c.membershipExpiry)}</div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {canCreate && (
                              <Button size="xs" variant="secondary" onClick={() => openNewPet(c.id)}>
                                + Pet
                              </Button>
                            )}
                            {canEdit && (
                              <Button size="xs" variant="ghost" onClick={() => openEditOwner(c)} aria-label={`Edit ${c.name}`}>
                                <Edit3 className="w-3.5 h-3.5" />
                              </Button>
                            )}
                            {canArchive && (
                              <Button
                                size="xs"
                                variant="ghost"
                                onClick={() => {
                                  store.toggleArchiveCustomer(c.id, !c.archived);
                                  showToast(c.archived ? `Restored ${c.name}` : `Archived ${c.name}`, 'info');
                                }}
                              >
                                {c.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Pet Detail Drawer */}
      <Drawer
        open={Boolean(selectedPet)}
        onClose={() => setSelectedPetId(null)}
        title={selectedPet ? `${selectedPet.name} (${selectedPet.refId})` : ''}
        subtitle={selectedPet ? `${selectedPet.species} • ${selectedPet.breed} • Owner: ${selectedPetOwner?.name ?? '—'}` : ''}
        footer={
          selectedPet && (
            <>
              {canEdit && (
                <Button size="sm" variant="outline" onClick={() => { setSelectedPetId(null); openEditPet(selectedPet); }}>
                  <Edit3 className="w-4 h-4" /> Edit Profile
                </Button>
              )}
              <Button size="sm" onClick={() => navigate(`/appointments?new=1&petId=${selectedPet.id}`)}>
                <CalendarPlus className="w-4 h-4" /> Book Grooming
              </Button>
            </>
          )
        }
      >
        {selectedPet && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center text-white font-display font-bold text-xl shrink-0"
                style={{ backgroundColor: selectedPet.avatarColor }}
              >
                {selectedPet.name.slice(0, 2).toUpperCase()}
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="lavender">{selectedPet.species}</Badge>
                  <Badge tone={selectedPet.consentSigned ? 'mint' : 'amber'}>
                    {selectedPet.consentSigned ? 'Consent Signed' : 'Consent Pending'}
                  </Badge>
                </div>
                <div className="text-xs text-ink-muted">
                  Age: {selectedPet.age} • Gender: {selectedPet.gender} {selectedPet.weightKg ? `• ${selectedPet.weightKg} kg` : ''}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 text-xs">
              <div className="surface-subtle rounded-xl p-3">
                <div className="font-semibold text-ink mb-1">Grooming Preferences</div>
                <p className="text-ink-secondary">{selectedPet.groomingPreferences || 'No specific preferences noted.'}</p>
              </div>
              <div className="rounded-xl p-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50">
                <div className="font-semibold text-amber-900 dark:text-amber-200 mb-1 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> Documented Restrictions (Non-Medical)
                </div>
                <p className="text-amber-800 dark:text-amber-300">{selectedPet.documentedRestrictions || 'None documented.'}</p>
              </div>
              {selectedPetOwner && (
                <div className="surface-subtle rounded-xl p-3">
                  <div className="font-semibold text-ink mb-1">Owner Details</div>
                  <p className="text-ink-secondary">{selectedPetOwner.name} • {selectedPetOwner.phone}</p>
                  <p className="text-ink-muted mt-0.5">{selectedPetOwner.address}, {selectedPetOwner.city}</p>
                </div>
              )}
            </div>

            <div>
              <h4 className="font-display font-semibold text-sm text-ink mb-2">Linked Appointments</h4>
              <div className="space-y-2">
                {store.appointments
                  .filter((a) => a.petId === selectedPet.id && !a.archived)
                  .map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => navigate(`/appointments?highlight=${a.id}`)}
                      className="w-full p-3 rounded-xl border border-line hover:border-lavender-400 flex items-center justify-between text-left cursor-pointer"
                    >
                      <div>
                        <div className="text-xs font-semibold text-ink">{a.refId} — {a.serviceNameSnapshot}</div>
                        <div className="text-[11px] text-ink-muted">{formatDateDisplay(a.startTime)}</div>
                      </div>
                      <StatusChip status={a.status} />
                    </button>
                  ))}
                {store.appointments.filter((a) => a.petId === selectedPet.id).length === 0 && (
                  <p className="text-xs text-ink-muted">No appointments recorded yet.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Owner Detail Drawer */}
      <Drawer
        open={Boolean(selectedOwner)}
        onClose={() => setSelectedOwnerId(null)}
        title={selectedOwner?.name ?? ''}
        subtitle={selectedOwner ? `${selectedOwner.refId} • ${selectedOwner.phone}` : ''}
        footer={
          selectedOwner && canCreate && (
            <Button size="sm" onClick={() => { const id = selectedOwner.id; setSelectedOwnerId(null); openNewPet(id); }}>
              <Plus className="w-4 h-4" /> Add Pet for Owner
            </Button>
          )
        }
      >
        {selectedOwner && (
          <div className="space-y-5">
            <div className="surface-subtle rounded-xl p-3.5 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-ink">Membership</span>
                <StatusChip status={selectedOwner.membershipTier} />
              </div>
              {selectedOwner.membershipExpiry && (
                <div className="text-ink-muted">Expires: {formatDateDisplay(selectedOwner.membershipExpiry)}</div>
              )}
              <div className="text-ink-secondary">{selectedOwner.address}, {selectedOwner.city}</div>
              {selectedOwner.notes && <div className="text-ink-muted italic">{selectedOwner.notes}</div>}
            </div>
            <div>
              <h4 className="font-display font-semibold text-sm text-ink mb-2">Pets ({store.pets.filter((p) => p.customerId === selectedOwner.id).length})</h4>
              <div className="space-y-2">
                {store.pets
                  .filter((p) => p.customerId === selectedOwner.id)
                  .map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => { setSelectedOwnerId(null); setSelectedPetId(p.id); }}
                      className="w-full p-3 rounded-xl border border-line hover:border-lavender-400 flex items-center justify-between cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl flex items-center justify-center text-white text-xs font-bold" style={{ backgroundColor: p.avatarColor }}>
                          {p.name.slice(0, 2).toUpperCase()}
                        </span>
                        <div>
                          <div className="text-xs font-semibold text-ink">{p.name}</div>
                          <div className="text-[11px] text-ink-muted">{p.species} • {p.breed}</div>
                        </div>
                      </div>
                      {p.consentSigned ? <CheckCircle2 className="w-4 h-4 text-mint-500" /> : <AlertCircle className="w-4 h-4 text-amber-500" />}
                    </button>
                  ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* Pet Create/Edit Modal */}
      <Modal
        open={petModalOpen}
        onClose={() => setPetModalOpen(false)}
        title={editingPet ? `Edit Pet — ${editingPet.name}` : 'New Pet Profile'}
        subtitle="Document grooming preferences & non-medical handling restrictions only."
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setPetModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={submitPet}>{editingPet ? 'Save Changes' : 'Create Pet'}</Button>
          </>
        }
      >
        <form onSubmit={submitPet} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="Owner" required error={petErrors.customerId}>
            <select
              value={petForm.customerId}
              onChange={(e) => setPetForm({ ...petForm, customerId: e.target.value })}
              className={selectCls}
            >
              <option value="">Select owner…</option>
              {store.customers.filter((c) => !c.archived).map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
              ))}
            </select>
          </FormField>
          <FormField label="Pet Name" required error={petErrors.name}>
            <input value={petForm.name} onChange={(e) => setPetForm({ ...petForm, name: e.target.value })} className={inputCls} placeholder="e.g., Bruno" />
          </FormField>
          <FormField label="Species" required>
            <select value={petForm.species} onChange={(e) => setPetForm({ ...petForm, species: e.target.value as PetSpecies })} className={selectCls}>
              {SPECIES_OPTIONS.map((sp) => <option key={sp} value={sp}>{sp}</option>)}
            </select>
          </FormField>
          <FormField label="Breed" required error={petErrors.breed}>
            <input value={petForm.breed} onChange={(e) => setPetForm({ ...petForm, breed: e.target.value })} className={inputCls} placeholder="e.g., Golden Retriever" />
          </FormField>
          <FormField label="Age">
            <input value={petForm.age} onChange={(e) => setPetForm({ ...petForm, age: e.target.value })} className={inputCls} placeholder="e.g., 2 yrs 4 mos" />
          </FormField>
          <FormField label="Weight (kg)" error={petErrors.weightKg}>
            <input type="number" step="0.1" min="0" value={petForm.weightKg} onChange={(e) => setPetForm({ ...petForm, weightKg: e.target.value })} className={inputCls} placeholder="e.g., 12.5" />
          </FormField>
          <FormField label="Gender">
            <select value={petForm.gender} onChange={(e) => setPetForm({ ...petForm, gender: e.target.value as PetProfile['gender'] })} className={selectCls}>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Unknown">Unknown</option>
            </select>
          </FormField>
          <FormField label="Coat Type">
            <input value={petForm.coatType} onChange={(e) => setPetForm({ ...petForm, coatType: e.target.value })} className={inputCls} placeholder="e.g., Long Double Coat" />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Grooming Preferences">
              <input value={petForm.groomingPreferences} onChange={(e) => setPetForm({ ...petForm, groomingPreferences: e.target.value })} className={inputCls} placeholder="e.g., Low-heat blow dry, teddy bear trim" />
            </FormField>
          </div>
          <div className="sm:col-span-2">
            <FormField label="Documented Restrictions (non-medical only)">
              <textarea rows={2} value={petForm.documentedRestrictions} onChange={(e) => setPetForm({ ...petForm, documentedRestrictions: e.target.value })} className={inputCls} placeholder="e.g., Sensitive to citrus fragrance; quiet bay preferred." />
            </FormField>
          </div>
          <div className="sm:col-span-2">
            <FormField label="General Notes">
              <textarea rows={2} value={petForm.notes} onChange={(e) => setPetForm({ ...petForm, notes: e.target.value })} className={inputCls} placeholder="Temperament, favorite treats…" />
            </FormField>
          </div>
          <div className="sm:col-span-2 flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
              <input type="checkbox" checked={petForm.consentSigned} onChange={(e) => setPetForm({ ...petForm, consentSigned: e.target.checked })} className="accent-mint-600 rounded" />
              Handling &amp; Grooming Consent Form Signed
            </label>
            <div className="flex items-center gap-1.5">
              {AVATAR_COLORS.slice(0, 5).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => setPetForm({ ...petForm, avatarColor: col })}
                  className={`w-5 h-5 rounded-full cursor-pointer ${petForm.avatarColor === col ? 'ring-2 ring-offset-1 ring-lavender-600' : ''}`}
                  style={{ backgroundColor: col }}
                  aria-label="Pick avatar color"
                />
              ))}
            </div>
          </div>
        </form>
      </Modal>

      {/* Owner Create/Edit Modal */}
      <Modal
        open={ownerModalOpen}
        onClose={() => setOwnerModalOpen(false)}
        title={editingOwner ? `Edit Owner — ${editingOwner.name}` : 'New Customer / Pet Owner'}
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setOwnerModalOpen(false)}>Cancel</Button>
            <Button size="sm" onClick={submitOwner}>{editingOwner ? 'Save Changes' : 'Create Owner'}</Button>
          </>
        }
      >
        <form onSubmit={submitOwner} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <FormField label="Full Name" required error={ownerErrors.name}>
            <input value={ownerForm.name} onChange={(e) => setOwnerForm({ ...ownerForm, name: e.target.value })} className={inputCls} placeholder="e.g., Priya Nair" />
          </FormField>
          <FormField label="Phone (India)" required error={ownerErrors.phone}>
            <input value={ownerForm.phone} onChange={(e) => setOwnerForm({ ...ownerForm, phone: e.target.value })} className={inputCls} placeholder="e.g., 98401 23456" />
          </FormField>
          <FormField label="Email" error={ownerErrors.email}>
            <input type="email" value={ownerForm.email} onChange={(e) => setOwnerForm({ ...ownerForm, email: e.target.value })} className={inputCls} placeholder="owner@example.in" />
          </FormField>
          <FormField label="Home Branch">
            <select value={ownerForm.branchId} onChange={(e) => setOwnerForm({ ...ownerForm, branchId: e.target.value })} className={selectCls}>
              {store.branches.filter((b) => b.active).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </FormField>
          <FormField label="Address">
            <input value={ownerForm.address} onChange={(e) => setOwnerForm({ ...ownerForm, address: e.target.value })} className={inputCls} placeholder="Street & area" />
          </FormField>
          <FormField label="City">
            <input value={ownerForm.city} onChange={(e) => setOwnerForm({ ...ownerForm, city: e.target.value })} className={inputCls} placeholder="Chennai" />
          </FormField>
          <FormField label="Membership Tier">
            <select value={ownerForm.membershipTier} onChange={(e) => setOwnerForm({ ...ownerForm, membershipTier: e.target.value as MembershipTier })} className={selectCls}>
              <option value="none">None</option>
              <option value="silver">Silver ({store.settings.membershipDiscounts.silver}% off)</option>
              <option value="gold">Gold ({store.settings.membershipDiscounts.gold}% off)</option>
              <option value="platinum">Platinum ({store.settings.membershipDiscounts.platinum}% off)</option>
            </select>
          </FormField>
          <FormField label="Membership Expiry">
            <input type="date" value={ownerForm.membershipExpiry} onChange={(e) => setOwnerForm({ ...ownerForm, membershipExpiry: e.target.value })} className={inputCls} />
          </FormField>
          <div className="sm:col-span-2">
            <FormField label="Notes">
              <textarea rows={2} value={ownerForm.notes} onChange={(e) => setOwnerForm({ ...ownerForm, notes: e.target.value })} className={inputCls} />
            </FormField>
          </div>
        </form>
      </Modal>
    </div>
  );
}
