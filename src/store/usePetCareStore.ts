import { create } from 'zustand';
import { createSeedDatabase, SCHEMA_VERSION } from '@/data/seed';
import {
  calculateInvoiceTotals,
  generateId,
  hasTimeOverlap,
  nextRefId,
  roundINR,
} from '@/lib/utils';
import type {
  ActivityLogEntry,
  AppPreferences,
  AppointmentStatus,
  Branch,
  BusinessSettings,
  Customer,
  GroomingAppointment,
  GroomingNote,
  InventoryMovement,
  Invoice,
  InvoiceLineItem,
  ModuleKey,
  PaymentMethod,
  PersistedDatabase,
  PetProfile,
  RetailProduct,
  ServicePackage,
  StaffMember,
  StockMovementType,
  UserRole,
} from '@/types';

const STORAGE_KEY = 'leo_petcare_demo_db_v1';

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

function loadDatabase(): PersistedDatabase {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
    if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== SCHEMA_VERSION) {
      const seed = createSeedDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    if (!Array.isArray(parsed.customers) || !Array.isArray(parsed.pets) || !Array.isArray(parsed.products)) {
      const seed = createSeedDatabase();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed as PersistedDatabase;
  } catch {
    return createSeedDatabase();
  }
}

function saveDatabase(db: PersistedDatabase): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors gracefully in demo environment
  }
}

const VALID_APPT_TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  scheduled: ['checked_in', 'cancelled', 'no_show'],
  checked_in: ['in_progress', 'cancelled'],
  in_progress: ['ready', 'cancelled'],
  ready: ['collected'],
  collected: [],
  cancelled: ['scheduled'],
  no_show: ['scheduled'],
};

function getActorName(db: PersistedDatabase): string {
  const match = db.staff.find((s) => s.role === db.preferences.activeRole && s.active);
  return match?.name ?? 'Demo Admin';
}

function makeActivity(
  db: PersistedDatabase,
  module: ModuleKey,
  action: string,
  entityType: string,
  summary: string,
  entityId?: string,
  entityRef?: string,
  branchId?: string,
): ActivityLogEntry {
  return {
    id: generateId('act'),
    timestamp: new Date().toISOString(),
    actor: getActorName(db),
    role: db.preferences.activeRole,
    module,
    action,
    entityType,
    entityId,
    entityRef,
    summary,
    branchId: branchId ?? (db.preferences.activeBranchId !== 'all' ? db.preferences.activeBranchId : db.branches[0]?.id),
  };
}

function ensureBranchBucket(product: RetailProduct, branchId: string) {
  const existing = product.branchStock[branchId];
  return existing
    ? { ...existing }
    : { available: 0, reserved: 0, damaged: 0, sold: 0 };
}

interface PetCareStore extends PersistedDatabase {
  // Preferences
  setTheme: (theme: AppPreferences['theme']) => void;
  setActiveRole: (role: UserRole) => void;
  setActiveBranch: (branchId: string) => void;
  setSidebarCollapsed: (collapsed: boolean) => void;

  // Customers
  addCustomer: (input: Omit<Customer, 'id' | 'refId' | 'archived' | 'createdAt' | 'updatedAt' | 'loyaltyPoints'> & { loyaltyPoints?: number }) => ActionResult<Customer>;
  updateCustomer: (id: string, patch: Partial<Customer>) => ActionResult<Customer>;
  toggleArchiveCustomer: (id: string, archived: boolean) => ActionResult;

  // Pets
  addPet: (input: Omit<PetProfile, 'id' | 'refId' | 'archived' | 'createdAt' | 'updatedAt'>) => ActionResult<PetProfile>;
  updatePet: (id: string, patch: Partial<PetProfile>) => ActionResult<PetProfile>;
  toggleArchivePet: (id: string, archived: boolean) => ActionResult;

  // Service Packages
  addPackage: (input: Omit<ServicePackage, 'id' | 'refId' | 'archived' | 'createdAt' | 'updatedAt'>) => ActionResult<ServicePackage>;
  updatePackage: (id: string, patch: Partial<ServicePackage>) => ActionResult<ServicePackage>;
  toggleArchivePackage: (id: string, archived: boolean) => ActionResult;
  duplicatePackage: (id: string) => ActionResult<ServicePackage>;

  // Grooming Appointments
  addAppointment: (input: {
    branchId: string;
    customerId: string;
    petId: string;
    servicePackageId: string;
    groomerId: string;
    startTime: string;
    endTime: string;
    notes: string;
  }) => ActionResult<GroomingAppointment>;
  updateAppointment: (id: string, patch: Partial<GroomingAppointment>) => ActionResult<GroomingAppointment>;
  transitionAppointmentStatus: (id: string, nextStatus: AppointmentStatus, reason?: string) => ActionResult<GroomingAppointment>;
  toggleArchiveAppointment: (id: string, archived: boolean) => ActionResult;

  // Retail Products & Inventory Movement Ledger
  addProduct: (input: Omit<RetailProduct, 'id' | 'refId' | 'archived' | 'createdAt' | 'updatedAt'>) => ActionResult<RetailProduct>;
  updateProduct: (id: string, patch: Partial<RetailProduct>) => ActionResult<RetailProduct>;
  toggleArchiveProduct: (id: string, archived: boolean) => ActionResult;
  recordStockMovement: (input: {
    productId: string;
    branchId: string;
    type: StockMovementType;
    qty: number; // positive integer
    unitCost?: number;
    note: string;
    referenceLabel?: string;
    referenceEntityType?: InventoryMovement['referenceEntityType'];
    referenceEntityId?: string;
  }) => ActionResult<InventoryMovement>;
  transferStock: (input: {
    productId: string;
    fromBranchId: string;
    toBranchId: string;
    qty: number;
    note: string;
  }) => ActionResult;

  // Grooming Notes & Supplies
  saveGroomingNote: (input: Omit<GroomingNote, 'id' | 'refId' | 'archived' | 'createdAt' | 'updatedAt' | 'consumablesDeducted' | 'status'> & { id?: string; complete?: boolean }) => ActionResult<GroomingNote>;
  toggleArchiveGroomingNote: (id: string, archived: boolean) => ActionResult;

  // Billing & Invoices
  createInvoice: (input: {
    branchId: string;
    customerId: string;
    appointmentId?: string;
    lineItems: InvoiceLineItem[];
    dueDate: string;
    notes: string;
    postImmediately?: boolean;
    initialDeposit?: { amount: number; method: PaymentMethod; reference: string };
  }) => ActionResult<Invoice>;
  postInvoice: (id: string) => ActionResult<Invoice>;
  recordPayment: (input: {
    invoiceId: string;
    amount: number;
    method: PaymentMethod;
    reference: string;
    note: string;
    isDeposit?: boolean;
    isRefund?: boolean;
  }) => ActionResult<Invoice>;
  voidInvoice: (id: string, reason: string) => ActionResult<Invoice>;
  sendSimulatedReminder: (invoiceId: string, channel: 'SMS' | 'WhatsApp' | 'Email', message: string) => ActionResult;

  // Settings, Branch, Staff
  updateSettings: (patch: Partial<BusinessSettings>) => void;
  addBranch: (branch: Omit<Branch, 'id'>) => ActionResult<Branch>;
  updateBranch: (id: string, patch: Partial<Branch>) => void;
  addStaff: (member: Omit<StaffMember, 'id'>) => ActionResult<StaffMember>;
  updateStaff: (id: string, patch: Partial<StaffMember>) => void;

  // Backup / Restore / Reset
  exportBackupJson: () => string;
  importBackupJson: (jsonString: string) => ActionResult;
  resetDemoData: () => void;
}

function extractDb(state: PetCareStore): PersistedDatabase {
  return {
    schemaVersion: state.schemaVersion,
    lastSeededAt: state.lastSeededAt,
    branches: state.branches,
    staff: state.staff,
    customers: state.customers,
    pets: state.pets,
    packages: state.packages,
    appointments: state.appointments,
    products: state.products,
    movements: state.movements,
    invoices: state.invoices,
    groomingNotes: state.groomingNotes,
    activityLog: state.activityLog,
    settings: state.settings,
    preferences: state.preferences,
  };
}

export const usePetCareStore = create<PetCareStore>((set, get) => {
  const initial = loadDatabase();

  const commit = (partial: Partial<PersistedDatabase>) => {
    set(partial as Partial<PetCareStore>);
    const nextDb = extractDb(get());
    saveDatabase(nextDb);
  };

  return {
    ...initial,

    setTheme: (theme) => {
      const state = get();
      commit({ preferences: { ...state.preferences, theme } });
    },
    setActiveRole: (activeRole) => {
      const state = get();
      commit({ preferences: { ...state.preferences, activeRole } });
    },
    setActiveBranch: (activeBranchId) => {
      const state = get();
      commit({ preferences: { ...state.preferences, activeBranchId } });
    },
    setSidebarCollapsed: (sidebarCollapsed) => {
      const state = get();
      commit({ preferences: { ...state.preferences, sidebarCollapsed } });
    },

    addCustomer: (input) => {
      const state = get();
      if (!input.name.trim()) return { ok: false, error: 'Customer name is required.' };
      if (!input.phone.trim()) return { ok: false, error: 'Phone number is required.' };
      const now = new Date().toISOString();
      const customer: Customer = {
        ...input,
        id: generateId('cust'),
        refId: nextRefId(state.settings.customerPrefix, state.customers.map((c) => c.refId)),
        loyaltyPoints: input.loyaltyPoints ?? 0,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      const act = makeActivity(state, 'customers', 'create', 'customer', `Created customer ${customer.name} (${customer.refId})`, customer.id, customer.refId, customer.branchId);
      commit({
        customers: [customer, ...state.customers],
        activityLog: [act, ...state.activityLog].slice(0, 250),
      });
      return { ok: true, data: customer };
    },

    updateCustomer: (id, patch) => {
      const state = get();
      const idx = state.customers.findIndex((c) => c.id === id);
      if (idx === -1) return { ok: false, error: 'Customer not found.' };
      const updated: Customer = { ...state.customers[idx], ...patch, updatedAt: new Date().toISOString() };
      const next = [...state.customers];
      next[idx] = updated;
      const act = makeActivity(state, 'customers', 'update', 'customer', `Updated customer ${updated.name}`, updated.id, updated.refId, updated.branchId);
      commit({ customers: next, activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true, data: updated };
    },

    toggleArchiveCustomer: (id, archived) => {
      const state = get();
      const target = state.customers.find((c) => c.id === id);
      if (!target) return { ok: false, error: 'Customer not found.' };
      const next = state.customers.map((c) => (c.id === id ? { ...c, archived, updatedAt: new Date().toISOString() } : c));
      const act = makeActivity(state, 'customers', archived ? 'archive' : 'restore', 'customer', `${archived ? 'Archived' : 'Restored'} customer ${target.name}`, target.id, target.refId, target.branchId);
      commit({ customers: next, activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true };
    },

    addPet: (input) => {
      const state = get();
      if (!input.name.trim()) return { ok: false, error: 'Pet name is required.' };
      const owner = state.customers.find((c) => c.id === input.customerId);
      if (!owner) return { ok: false, error: 'Valid owner is required.' };
      const now = new Date().toISOString();
      const pet: PetProfile = {
        ...input,
        id: generateId('pet'),
        refId: nextRefId(state.settings.petPrefix, state.pets.map((p) => p.refId)),
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      const act = makeActivity(state, 'customers', 'create', 'pet', `Added pet profile ${pet.name} (${pet.species}) for ${owner.name}`, pet.id, pet.refId, owner.branchId);
      commit({ pets: [pet, ...state.pets], activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true, data: pet };
    },

    updatePet: (id, patch) => {
      const state = get();
      const idx = state.pets.findIndex((p) => p.id === id);
      if (idx === -1) return { ok: false, error: 'Pet profile not found.' };
      const updated: PetProfile = { ...state.pets[idx], ...patch, updatedAt: new Date().toISOString() };
      const next = [...state.pets];
      next[idx] = updated;
      const act = makeActivity(state, 'customers', 'update', 'pet', `Updated pet profile ${updated.name}`, updated.id, updated.refId);
      commit({ pets: next, activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true, data: updated };
    },

    toggleArchivePet: (id, archived) => {
      const state = get();
      const target = state.pets.find((p) => p.id === id);
      if (!target) return { ok: false, error: 'Pet profile not found.' };
      const next = state.pets.map((p) => (p.id === id ? { ...p, archived, updatedAt: new Date().toISOString() } : p));
      const act = makeActivity(state, 'customers', archived ? 'archive' : 'restore', 'pet', `${archived ? 'Archived' : 'Restored'} pet profile ${target.name}`, target.id, target.refId);
      commit({ pets: next, activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true };
    },

    addPackage: (input) => {
      const state = get();
      if (!input.name.trim() || !input.serviceCode.trim()) {
        return { ok: false, error: 'Service code and name are required.' };
      }
      if (state.packages.some((p) => p.serviceCode.toLowerCase() === input.serviceCode.trim().toLowerCase() && !p.archived)) {
        return { ok: false, error: `Service code ${input.serviceCode} already exists.` };
      }
      const now = new Date().toISOString();
      const pkg: ServicePackage = {
        ...input,
        id: generateId('pkg'),
        refId: nextRefId('SRV', state.packages.map((p) => p.refId)),
        serviceCode: input.serviceCode.trim().toUpperCase(),
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      const act = makeActivity(state, 'packages', 'create', 'service_package', `Created service package ${pkg.name} (${pkg.serviceCode})`, pkg.id, pkg.refId);
      commit({ packages: [pkg, ...state.packages], activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true, data: pkg };
    },

    updatePackage: (id, patch) => {
      const state = get();
      const idx = state.packages.findIndex((p) => p.id === id);
      if (idx === -1) return { ok: false, error: 'Service package not found.' };
      const updated: ServicePackage = { ...state.packages[idx], ...patch, updatedAt: new Date().toISOString() };
      const next = [...state.packages];
      next[idx] = updated;
      const act = makeActivity(state, 'packages', 'update', 'service_package', `Updated service package ${updated.name}`, updated.id, updated.refId);
      commit({ packages: next, activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true, data: updated };
    },

    toggleArchivePackage: (id, archived) => {
      const state = get();
      const target = state.packages.find((p) => p.id === id);
      if (!target) return { ok: false, error: 'Service package not found.' };
      const next = state.packages.map((p) => (p.id === id ? { ...p, archived, updatedAt: new Date().toISOString() } : p));
      const act = makeActivity(state, 'packages', archived ? 'archive' : 'restore', 'service_package', `${archived ? 'Archived' : 'Restored'} package ${target.name}`, target.id, target.refId);
      commit({ packages: next, activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true };
    },

    duplicatePackage: (id) => {
      const state = get();
      const orig = state.packages.find((p) => p.id === id);
      if (!orig) return { ok: false, error: 'Package not found.' };
      return get().addPackage({
        ...orig,
        serviceCode: `${orig.serviceCode}-C`,
        name: `${orig.name} (Copy)`,
        active: false,
      });
    },

    addAppointment: (input) => {
      const state = get();
      const pet = state.pets.find((p) => p.id === input.petId);
      const pkg = state.packages.find((p) => p.id === input.servicePackageId);
      const groomer = state.staff.find((s) => s.id === input.groomerId);
      if (!pet) return { ok: false, error: 'Select a valid pet profile.' };
      if (!pkg) return { ok: false, error: 'Select a valid service package.' };
      if (!groomer) return { ok: false, error: 'Assign a valid groomer.' };
      if (new Date(input.endTime).getTime() <= new Date(input.startTime).getTime()) {
        return { ok: false, error: 'End time must be after start time.' };
      }

      // Enforce non-overlapping groomer slot rule
      const clash = state.appointments.find(
        (a) =>
          !a.archived &&
          a.groomerId === input.groomerId &&
          !['cancelled', 'no_show', 'collected'].includes(a.status) &&
          hasTimeOverlap(a.startTime, a.endTime, input.startTime, input.endTime),
      );
      if (clash) {
        return {
          ok: false,
          error: `Overlap blocked: ${groomer.name} is already booked (${clash.refId}) during this time slot.`,
        };
      }

      const now = new Date().toISOString();
      const durationMinutes = Math.max(
        15,
        Math.round((new Date(input.endTime).getTime() - new Date(input.startTime).getTime()) / 60000),
      );
      const appt: GroomingAppointment = {
        id: generateId('apt'),
        refId: nextRefId(state.settings.appointmentPrefix, state.appointments.map((a) => a.refId)),
        branchId: input.branchId,
        customerId: input.customerId,
        petId: input.petId,
        servicePackageId: pkg.id,
        serviceNameSnapshot: pkg.name,
        groomerId: groomer.id,
        startTime: input.startTime,
        endTime: input.endTime,
        durationMinutes,
        priceSnapshot: pkg.price,
        status: 'scheduled',
        notes: input.notes,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      const act = makeActivity(state, 'appointments', 'create', 'appointment', `Booked ${appt.refId} for ${pet.name} (${pkg.name}) with ${groomer.name}`, appt.id, appt.refId, appt.branchId);
      commit({ appointments: [appt, ...state.appointments], activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true, data: appt };
    },

    updateAppointment: (id, patch) => {
      const state = get();
      const existing = state.appointments.find((a) => a.id === id);
      if (!existing) return { ok: false, error: 'Appointment not found.' };
      const merged = { ...existing, ...patch };
      if (patch.startTime || patch.endTime || patch.groomerId) {
        if (new Date(merged.endTime).getTime() <= new Date(merged.startTime).getTime()) {
          return { ok: false, error: 'End time must be after start time.' };
        }
        const clash = state.appointments.find(
          (a) =>
            a.id !== id &&
            !a.archived &&
            a.groomerId === merged.groomerId &&
            !['cancelled', 'no_show', 'collected'].includes(a.status) &&
            hasTimeOverlap(a.startTime, a.endTime, merged.startTime, merged.endTime),
        );
        if (clash) {
          return { ok: false, error: `Overlap blocked: conflict with existing booking ${clash.refId}.` };
        }
      }
      merged.updatedAt = new Date().toISOString();
      const next = state.appointments.map((a) => (a.id === id ? merged : a));
      const act = makeActivity(state, 'appointments', 'update', 'appointment', `Updated appointment ${merged.refId}`, merged.id, merged.refId, merged.branchId);
      commit({ appointments: next, activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true, data: merged };
    },

    transitionAppointmentStatus: (id, nextStatus, reason) => {
      const state = get();
      const appt = state.appointments.find((a) => a.id === id);
      if (!appt) return { ok: false, error: 'Appointment not found.' };
      const allowed = VALID_APPT_TRANSITIONS[appt.status] ?? [];
      if (!allowed.includes(nextStatus)) {
        return { ok: false, error: `Cannot move from "${appt.status.replace('_', ' ')}" to "${nextStatus.replace('_', ' ')}".` };
      }
      const now = new Date().toISOString();
      const updated: GroomingAppointment = {
        ...appt,
        status: nextStatus,
        updatedAt: now,
        checkedInAt: nextStatus === 'checked_in' ? now : appt.checkedInAt,
        startedAt: nextStatus === 'in_progress' ? now : appt.startedAt,
        readyAt: nextStatus === 'ready' ? now : appt.readyAt,
        collectedAt: nextStatus === 'collected' ? now : appt.collectedAt,
        cancelledReason: nextStatus === 'cancelled' ? (reason ?? appt.cancelledReason) : appt.cancelledReason,
      };
      const next = state.appointments.map((a) => (a.id === id ? updated : a));
      const pet = state.pets.find((p) => p.id === appt.petId);
      const act = makeActivity(
        state,
        'appointments',
        'status_change',
        'appointment',
        `Moved ${appt.refId} (${pet?.name ?? 'Pet'}) to ${nextStatus.replace('_', ' ')}`,
        appt.id,
        appt.refId,
        appt.branchId,
      );
      commit({ appointments: next, activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true, data: updated };
    },

    toggleArchiveAppointment: (id, archived) => {
      const state = get();
      const target = state.appointments.find((a) => a.id === id);
      if (!target) return { ok: false, error: 'Appointment not found.' };
      if (target.status === 'collected' && target.invoiceId && archived) {
        return { ok: false, error: 'Completed appointment linked to an invoice should be kept for history.' };
      }
      const next = state.appointments.map((a) => (a.id === id ? { ...a, archived, updatedAt: new Date().toISOString() } : a));
      const act = makeActivity(state, 'appointments', archived ? 'archive' : 'restore', 'appointment', `${archived ? 'Archived' : 'Restored'} appointment ${target.refId}`, target.id, target.refId, target.branchId);
      commit({ appointments: next, activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true };
    },

    addProduct: (input) => {
      const state = get();
      if (!input.sku.trim() || !input.name.trim()) {
        return { ok: false, error: 'SKU and product name are required.' };
      }
      if (state.products.some((p) => p.sku.toLowerCase() === input.sku.trim().toLowerCase() && !p.archived)) {
        return { ok: false, error: `SKU ${input.sku} already exists.` };
      }
      const now = new Date().toISOString();
      const product: RetailProduct = {
        ...input,
        id: generateId('prod'),
        refId: nextRefId('SKU', state.products.map((p) => p.refId)),
        sku: input.sku.trim().toUpperCase(),
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      const act = makeActivity(state, 'inventory', 'create', 'product', `Added SKU ${product.sku} — ${product.name}`, product.id, product.sku);
      commit({ products: [product, ...state.products], activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true, data: product };
    },

    updateProduct: (id, patch) => {
      const state = get();
      const idx = state.products.findIndex((p) => p.id === id);
      if (idx === -1) return { ok: false, error: 'Product not found.' };
      const updated: RetailProduct = { ...state.products[idx], ...patch, updatedAt: new Date().toISOString() };
      const next = [...state.products];
      next[idx] = updated;
      const act = makeActivity(state, 'inventory', 'update', 'product', `Updated SKU ${updated.sku}`, updated.id, updated.sku);
      commit({ products: next, activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true, data: updated };
    },

    toggleArchiveProduct: (id, archived) => {
      const state = get();
      const target = state.products.find((p) => p.id === id);
      if (!target) return { ok: false, error: 'Product not found.' };
      const next = state.products.map((p) => (p.id === id ? { ...p, archived, updatedAt: new Date().toISOString() } : p));
      const act = makeActivity(state, 'inventory', archived ? 'archive' : 'restore', 'product', `${archived ? 'Archived' : 'Restored'} SKU ${target.sku}`, target.id, target.sku);
      commit({ products: next, activityLog: [act, ...state.activityLog].slice(0, 250) });
      return { ok: true };
    },

    recordStockMovement: (input) => {
      const state = get();
      const product = state.products.find((p) => p.id === input.productId);
      if (!product) return { ok: false, error: 'Product not found.' };
      const qty = Math.round(Number(input.qty));
      if (!Number.isFinite(qty) || qty <= 0) {
        return { ok: false, error: 'Quantity must be a positive number.' };
      }

      const bucket = ensureBranchBucket(product, input.branchId);
      let delta = qty;
      let targetBucket: InventoryMovement['bucket'] = 'available';

      switch (input.type) {
        case 'purchase_receive':
        case 'return_restock':
        case 'transfer_in':
          bucket.available += qty;
          delta = qty;
          break;
        case 'sale':
          if (bucket.available < qty) return { ok: false, error: `Insufficient available stock (${bucket.available}).` };
          bucket.available -= qty;
          bucket.sold += qty;
          delta = -qty;
          targetBucket = 'sold';
          break;
        case 'consumable_use':
          if (bucket.available < qty) return { ok: false, error: `Insufficient consumable stock (${bucket.available}).` };
          bucket.available -= qty;
          delta = -qty;
          break;
        case 'reserve':
          if (bucket.available < qty) return { ok: false, error: `Only ${bucket.available} available to reserve.` };
          bucket.available -= qty;
          bucket.reserved += qty;
          delta = qty;
          targetBucket = 'reserved';
          break;
        case 'release_reserve':
          if (bucket.reserved < qty) return { ok: false, error: `Only ${bucket.reserved} reserved to release.` };
          bucket.reserved -= qty;
          bucket.available += qty;
          delta = qty;
          targetBucket = 'available';
          break;
        case 'damage':
          if (bucket.available < qty) return { ok: false, error: `Only ${bucket.available} available to mark damaged.` };
          bucket.available -= qty;
          bucket.damaged += qty;
          delta = -qty;
          targetBucket = 'damaged';
          break;
        case 'transfer_out':
          if (bucket.available < qty) return { ok: false, error: `Only ${bucket.available} available to transfer.` };
          bucket.available -= qty;
          delta = -qty;
          break;
        case 'adjustment':
          bucket.available += qty;
          delta = qty;
          break;
      }

      const now = new Date().toISOString();
      const updatedProduct: RetailProduct = {
        ...product,
        branchStock: { ...product.branchStock, [input.branchId]: bucket },
        updatedAt: now,
      };
      const movement: InventoryMovement = {
        id: generateId('mov'),
        refId: nextRefId(state.settings.movementPrefix, state.movements.map((m) => m.refId)),
        productId: product.id,
        branchId: input.branchId,
        type: input.type,
        qtyDelta: delta,
        bucket: targetBucket,
        unitCost: input.unitCost,
        referenceEntityType: input.referenceEntityType ?? 'manual',
        referenceEntityId: input.referenceEntityId,
        referenceLabel: input.referenceLabel,
        note: input.note,
        performedBy: getActorName(state),
        createdAt: now,
      };
      const act = makeActivity(
        state,
        'inventory',
        input.type,
        'inventory_movement',
        `${movement.refId}: ${input.type.replace('_', ' ')} ${qty} × ${product.sku}`,
        movement.id,
        movement.refId,
        input.branchId,
      );
      commit({
        products: state.products.map((p) => (p.id === product.id ? updatedProduct : p)),
        movements: [movement, ...state.movements],
        activityLog: [act, ...state.activityLog].slice(0, 250),
      });
      return { ok: true, data: movement };
    },

    transferStock: ({ productId, fromBranchId, toBranchId, qty, note }) => {
      const state = get();
      if (fromBranchId === toBranchId) return { ok: false, error: 'Source and destination branches must differ.' };
      const product = state.products.find((p) => p.id === productId);
      if (!product) return { ok: false, error: 'Product not found.' };
      const fromBucket = ensureBranchBucket(product, fromBranchId);
      if (fromBucket.available < qty || qty <= 0) {
        return { ok: false, error: `Insufficient available stock (${fromBucket.available}) at source branch.` };
      }
      const refLabel = `TRF-${Date.now().toString().slice(-5)}`;
      const resOut = get().recordStockMovement({
        productId,
        branchId: fromBranchId,
        type: 'transfer_out',
        qty,
        note: note || `Transfer out to branch`,
        referenceLabel: refLabel,
        referenceEntityType: 'transfer',
      });
      if (!resOut.ok) return { ok: false, error: resOut.error };
      const resIn = get().recordStockMovement({
        productId,
        branchId: toBranchId,
        type: 'transfer_in',
        qty,
        note: note || `Transfer in from branch`,
        referenceLabel: refLabel,
        referenceEntityType: 'transfer',
      });
      return resIn.ok ? { ok: true } : { ok: false, error: resIn.error };
    },

    saveGroomingNote: (input) => {
      const state = get();
      const appt = state.appointments.find((a) => a.id === input.appointmentId);
      if (!appt) return { ok: false, error: 'Select a valid appointment.' };
      const now = new Date().toISOString();
      const existing = input.id
        ? state.groomingNotes.find((g) => g.id === input.id)
        : state.groomingNotes.find((g) => g.appointmentId === input.appointmentId && !g.archived);

      let note: GroomingNote;
      const nextProducts = [...state.products];
      const nextMovements = [...state.movements];

      if (existing) {
        note = {
          ...existing,
          ...input,
          status: input.complete ? 'completed' : existing.status,
          completedAt: input.complete ? (existing.completedAt ?? now) : existing.completedAt,
          updatedAt: now,
        };
      } else {
        note = {
          ...input,
          id: generateId('gn'),
          refId: nextRefId(state.settings.groomingNotePrefix, state.groomingNotes.map((g) => g.refId)),
          consumablesDeducted: false,
          status: input.complete ? 'completed' : 'draft',
          completedAt: input.complete ? now : undefined,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
      }

      // Deduct consumables ONCE when completed
      if (input.complete && !note.consumablesDeducted) {
        const movRefs = state.movements.map((m) => m.refId);
        for (const item of note.consumables) {
          if (item.qty <= 0) continue;
          const pIdx = nextProducts.findIndex((p) => p.id === item.productId);
          if (pIdx === -1) continue;
          const prod = nextProducts[pIdx];
          const b = ensureBranchBucket(prod, note.branchId);
          if (b.available < item.qty) {
            return { ok: false, error: `Insufficient stock for consumable "${prod.name}" (available: ${b.available}).` };
          }
          b.available -= item.qty;
          nextProducts[pIdx] = {
            ...prod,
            branchStock: { ...prod.branchStock, [note.branchId]: b },
            updatedAt: now,
          };
          const mRef = nextRefId(state.settings.movementPrefix, movRefs);
          movRefs.push(mRef);
          nextMovements.unshift({
            id: generateId('mov'),
            refId: mRef,
            productId: prod.id,
            branchId: note.branchId,
            type: 'consumable_use',
            qtyDelta: -item.qty,
            bucket: 'available',
            referenceEntityType: 'grooming_note',
            referenceEntityId: note.id,
            referenceLabel: note.refId,
            note: `Auto-deducted on completion of ${note.refId}`,
            performedBy: getActorName(state),
            createdAt: now,
          });
        }
        note.consumablesDeducted = true;
      }

      const nextNotes = existing
        ? state.groomingNotes.map((g) => (g.id === existing.id ? note : g))
        : [note, ...state.groomingNotes];

      // Link back to appointment
      const nextAppts = state.appointments.map((a) =>
        a.id === appt.id
          ? {
              ...a,
              groomingNoteId: note.id,
              updatedAt: now,
            }
          : a,
      );

      const act = makeActivity(
        state,
        'groomingNotes',
        input.complete ? 'complete_note' : 'save_note',
        'grooming_note',
        `${input.complete ? 'Completed' : 'Saved'} grooming note ${note.refId} (${appt.refId})`,
        note.id,
        note.refId,
        note.branchId,
      );

      commit({
        groomingNotes: nextNotes,
        appointments: nextAppts,
        products: nextProducts,
        movements: nextMovements,
        activityLog: [act, ...state.activityLog].slice(0, 250),
      });
      return { ok: true, data: note };
    },

    toggleArchiveGroomingNote: (id, archived) => {
      const state = get();
      const target = state.groomingNotes.find((g) => g.id === id);
      if (!target) return { ok: false, error: 'Grooming note not found.' };
      const next = state.groomingNotes.map((g) => (g.id === id ? { ...g, archived, updatedAt: new Date().toISOString() } : g));
      commit({ groomingNotes: next });
      return { ok: true };
    },

    createInvoice: (input) => {
      const state = get();
      const customer = state.customers.find((c) => c.id === input.customerId);
      if (!customer) return { ok: false, error: 'Select a valid customer.' };
      if (!input.lineItems.length) return { ok: false, error: 'Add at least one service or product line item.' };

      const membershipExpired =
        customer.membershipExpiry && new Date(customer.membershipExpiry).getTime() < Date.now();
      const discountPct = membershipExpired ? 0 : (state.settings.membershipDiscounts[customer.membershipTier] ?? 0);
      const totals = calculateInvoiceTotals(input.lineItems, discountPct);
      const now = new Date().toISOString();

      const payments: Invoice['payments'] = [];
      let paidAmount = 0;
      let depositAmount = 0;

      if (input.initialDeposit && input.initialDeposit.amount > 0) {
        const dep = roundINR(Math.min(input.initialDeposit.amount, totals.grandTotal));
        payments.push({
          id: generateId('pay'),
          date: now,
          amount: dep,
          method: input.initialDeposit.method,
          reference: input.initialDeposit.reference || `DEP-${Date.now().toString().slice(-4)}`,
          isDeposit: true,
          note: 'Initial deposit at billing',
          recordedBy: getActorName(state),
        });
        paidAmount = dep;
        depositAmount = dep;
      }

      const balanceDue = roundINR(Math.max(0, totals.grandTotal - paidAmount));
      const status: Invoice['status'] = !input.postImmediately
        ? 'draft'
        : balanceDue <= 0
          ? 'paid'
          : paidAmount > 0
            ? 'partial'
            : 'posted';

      const inv: Invoice = {
        id: generateId('inv'),
        refId: nextRefId(state.settings.invoicePrefix, state.invoices.map((i) => i.refId)),
        branchId: input.branchId,
        customerId: customer.id,
        appointmentId: input.appointmentId,
        lineItems: input.lineItems,
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        taxTotal: totals.taxTotal,
        grandTotal: totals.grandTotal,
        depositAmount,
        paidAmount,
        balanceDue,
        status,
        membershipBenefitNote:
          discountPct > 0
            ? `${customer.membershipTier.toUpperCase()} Membership — ${discountPct}% discount applied`
            : undefined,
        membershipExpirySnapshot: customer.membershipExpiry,
        payments,
        issueDate: now.slice(0, 10),
        dueDate: input.dueDate || now.slice(0, 10),
        notes: input.notes,
        stockDeducted: false,
        remindersSent: [],
        archived: false,
        createdAt: now,
        updatedAt: now,
      };

      const nextProducts = [...state.products];
      const nextMovements = [...state.movements];

      // Deduct retail product stock ONLY if posted immediately
      if (input.postImmediately) {
        const movRefs = state.movements.map((m) => m.refId);
        for (const li of inv.lineItems) {
          if (li.type !== 'product') continue;
          const pIdx = nextProducts.findIndex((p) => p.id === li.itemId);
          if (pIdx === -1) continue;
          const prod = nextProducts[pIdx];
          const b = ensureBranchBucket(prod, inv.branchId);
          if (b.available < li.quantity) {
            return { ok: false, error: `Insufficient stock for ${prod.name} (available: ${b.available}).` };
          }
          b.available -= li.quantity;
          b.sold += li.quantity;
          nextProducts[pIdx] = { ...prod, branchStock: { ...prod.branchStock, [inv.branchId]: b }, updatedAt: now };
          const mRef = nextRefId(state.settings.movementPrefix, movRefs);
          movRefs.push(mRef);
          nextMovements.unshift({
            id: generateId('mov'),
            refId: mRef,
            productId: prod.id,
            branchId: inv.branchId,
            type: 'sale',
            qtyDelta: -li.quantity,
            bucket: 'sold',
            referenceEntityType: 'invoice',
            referenceEntityId: inv.id,
            referenceLabel: inv.refId,
            note: `Sold on invoice ${inv.refId}`,
            performedBy: getActorName(state),
            createdAt: now,
          });
        }
        inv.stockDeducted = true;
      }

      const nextAppts = input.appointmentId
        ? state.appointments.map((a) => (a.id === input.appointmentId ? { ...a, invoiceId: inv.id, updatedAt: now } : a))
        : state.appointments;

      const act = makeActivity(
        state,
        'billing',
        input.postImmediately ? 'post_invoice' : 'create_draft',
        'invoice',
        `Created ${inv.status} invoice ${inv.refId} for ${customer.name} (₹${inv.grandTotal.toFixed(2)})`,
        inv.id,
        inv.refId,
        inv.branchId,
      );

      commit({
        invoices: [inv, ...state.invoices],
        products: nextProducts,
        movements: nextMovements,
        appointments: nextAppts,
        activityLog: [act, ...state.activityLog].slice(0, 250),
      });
      return { ok: true, data: inv };
    },

    postInvoice: (id) => {
      const state = get();
      const inv = state.invoices.find((i) => i.id === id);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status !== 'draft') return { ok: false, error: 'Only draft invoices can be posted.' };
      const now = new Date().toISOString();
      const nextProducts = [...state.products];
      const nextMovements = [...state.movements];

      if (!inv.stockDeducted) {
        const movRefs = state.movements.map((m) => m.refId);
        for (const li of inv.lineItems) {
          if (li.type !== 'product') continue;
          const pIdx = nextProducts.findIndex((p) => p.id === li.itemId);
          if (pIdx === -1) continue;
          const prod = nextProducts[pIdx];
          const b = ensureBranchBucket(prod, inv.branchId);
          if (b.available < li.quantity) {
            return { ok: false, error: `Insufficient stock for ${prod.name} (available: ${b.available}).` };
          }
          b.available -= li.quantity;
          b.sold += li.quantity;
          nextProducts[pIdx] = { ...prod, branchStock: { ...prod.branchStock, [inv.branchId]: b }, updatedAt: now };
          const mRef = nextRefId(state.settings.movementPrefix, movRefs);
          movRefs.push(mRef);
          nextMovements.unshift({
            id: generateId('mov'),
            refId: mRef,
            productId: prod.id,
            branchId: inv.branchId,
            type: 'sale',
            qtyDelta: -li.quantity,
            bucket: 'sold',
            referenceEntityType: 'invoice',
            referenceEntityId: inv.id,
            referenceLabel: inv.refId,
            note: `Sold on posted invoice ${inv.refId}`,
            performedBy: getActorName(state),
            createdAt: now,
          });
        }
      }

      const updated: Invoice = {
        ...inv,
        status: inv.balanceDue <= 0 ? 'paid' : inv.paidAmount > 0 ? 'partial' : 'posted',
        stockDeducted: true,
        updatedAt: now,
      };
      const act = makeActivity(state, 'billing', 'post_invoice', 'invoice', `Posted invoice ${inv.refId}`, inv.id, inv.refId, inv.branchId);
      commit({
        invoices: state.invoices.map((i) => (i.id === id ? updated : i)),
        products: nextProducts,
        movements: nextMovements,
        activityLog: [act, ...state.activityLog].slice(0, 250),
      });
      return { ok: true, data: updated };
    },

    recordPayment: ({ invoiceId, amount, method, reference, note, isDeposit, isRefund }) => {
      const state = get();
      const inv = state.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status === 'voided') return { ok: false, error: 'Cannot record payment on a voided invoice.' };
      const cleanAmt = roundINR(Math.abs(amount));
      if (cleanAmt <= 0) return { ok: false, error: 'Amount must be greater than zero.' };
      if (!isRefund && cleanAmt > inv.balanceDue + 0.01) {
        return { ok: false, error: `Amount exceeds outstanding balance of ₹${inv.balanceDue.toFixed(2)}.` };
      }

      const signedAmount = isRefund ? -cleanAmt : cleanAmt;
      const now = new Date().toISOString();
      const payment = {
        id: generateId('pay'),
        date: now,
        amount: signedAmount,
        method,
        reference: reference || `${isRefund ? 'REF' : 'PAY'}-${Date.now().toString().slice(-4)}`,
        isDeposit,
        isRefund,
        note,
        recordedBy: getActorName(state),
      };
      const nextPaid = roundINR(Math.max(0, inv.paidAmount + signedAmount));
      const nextBalance = roundINR(Math.max(0, inv.grandTotal - nextPaid));
      const nextStatus: Invoice['status'] = isRefund && nextPaid === 0
        ? 'refunded'
        : nextBalance <= 0
          ? 'paid'
          : nextPaid > 0
            ? 'partial'
            : 'posted';

      const updated: Invoice = {
        ...inv,
        payments: [...inv.payments, payment],
        paidAmount: nextPaid,
        balanceDue: nextBalance,
        depositAmount: isDeposit ? roundINR(inv.depositAmount + cleanAmt) : inv.depositAmount,
        status: nextStatus,
        updatedAt: now,
      };
      const act = makeActivity(
        state,
        'billing',
        isRefund ? 'refund' : 'payment',
        'invoice',
        `${isRefund ? 'Refunded' : 'Recorded payment'} ₹${cleanAmt.toFixed(2)} on ${inv.refId} (${method.toUpperCase()})`,
        inv.id,
        inv.refId,
        inv.branchId,
      );
      commit({
        invoices: state.invoices.map((i) => (i.id === invoiceId ? updated : i)),
        activityLog: [act, ...state.activityLog].slice(0, 250),
      });
      return { ok: true, data: updated };
    },

    voidInvoice: (id, reason) => {
      const state = get();
      const inv = state.invoices.find((i) => i.id === id);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      if (inv.status === 'voided') return { ok: false, error: 'Invoice is already voided.' };
      const now = new Date().toISOString();
      const nextProducts = [...state.products];
      const nextMovements = [...state.movements];

      // Restore stock via reversal ledger entries if previously deducted
      if (inv.stockDeducted) {
        const movRefs = state.movements.map((m) => m.refId);
        for (const li of inv.lineItems) {
          if (li.type !== 'product') continue;
          const pIdx = nextProducts.findIndex((p) => p.id === li.itemId);
          if (pIdx === -1) continue;
          const prod = nextProducts[pIdx];
          const b = ensureBranchBucket(prod, inv.branchId);
          b.available += li.quantity;
          b.sold = Math.max(0, b.sold - li.quantity);
          nextProducts[pIdx] = { ...prod, branchStock: { ...prod.branchStock, [inv.branchId]: b }, updatedAt: now };
          const mRef = nextRefId(state.settings.movementPrefix, movRefs);
          movRefs.push(mRef);
          nextMovements.unshift({
            id: generateId('mov'),
            refId: mRef,
            productId: prod.id,
            branchId: inv.branchId,
            type: 'return_restock',
            qtyDelta: li.quantity,
            bucket: 'available',
            referenceEntityType: 'invoice',
            referenceEntityId: inv.id,
            referenceLabel: inv.refId,
            note: `Stock reversed on void of ${inv.refId}: ${reason}`,
            performedBy: getActorName(state),
            createdAt: now,
          });
        }
      }

      const updated: Invoice = {
        ...inv,
        status: 'voided',
        balanceDue: 0,
        voidReason: reason || 'Voided by user',
        updatedAt: now,
      };
      const act = makeActivity(state, 'billing', 'void_invoice', 'invoice', `Voided invoice ${inv.refId} (${reason})`, inv.id, inv.refId, inv.branchId);
      commit({
        invoices: state.invoices.map((i) => (i.id === id ? updated : i)),
        products: nextProducts,
        movements: nextMovements,
        activityLog: [act, ...state.activityLog].slice(0, 250),
      });
      return { ok: true, data: updated };
    },

    sendSimulatedReminder: (invoiceId, channel, message) => {
      const state = get();
      const inv = state.invoices.find((i) => i.id === invoiceId);
      if (!inv) return { ok: false, error: 'Invoice not found.' };
      const now = new Date().toISOString();
      const reminder = {
        sentAt: now,
        channel,
        message: `[SIMULATED] ${message}`,
        simulated: true as const,
      };
      const act = makeActivity(
        state,
        'billing',
        'simulated_reminder',
        'invoice',
        `Simulated ${channel} reminder logged for ${inv.refId} (no external message sent)`,
        inv.id,
        inv.refId,
        inv.branchId,
      );
      commit({
        invoices: state.invoices.map((i) =>
          i.id === invoiceId ? { ...i, remindersSent: [reminder, ...i.remindersSent], updatedAt: now } : i,
        ),
        activityLog: [act, ...state.activityLog].slice(0, 250),
      });
      return { ok: true };
    },

    updateSettings: (patch) => {
      const state = get();
      const act = makeActivity(state, 'settings', 'update', 'settings', 'Updated business profile / demo configuration');
      commit({
        settings: { ...state.settings, ...patch },
        activityLog: [act, ...state.activityLog].slice(0, 250),
      });
    },

    addBranch: (branch) => {
      const state = get();
      if (!branch.name.trim() || !branch.code.trim()) {
        return { ok: false, error: 'Branch code and name are required.' };
      }
      const created: Branch = { ...branch, id: generateId('br') };
      commit({ branches: [...state.branches, created] });
      return { ok: true, data: created };
    },

    updateBranch: (id, patch) => {
      const state = get();
      commit({ branches: state.branches.map((b) => (b.id === id ? { ...b, ...patch } : b)) });
    },

    addStaff: (member) => {
      const state = get();
      if (!member.name.trim()) return { ok: false, error: 'Staff name is required.' };
      const created: StaffMember = { ...member, id: generateId('st') };
      commit({ staff: [...state.staff, created] });
      return { ok: true, data: created };
    },

    updateStaff: (id, patch) => {
      const state = get();
      commit({ staff: state.staff.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
    },

    exportBackupJson: () => {
      return JSON.stringify(extractDb(get()), null, 2);
    },

    importBackupJson: (jsonString) => {
      try {
        const parsed = JSON.parse(jsonString) as Partial<PersistedDatabase>;
        if (!parsed || typeof parsed !== 'object') {
          return { ok: false, error: 'Invalid JSON file.' };
        }
        if (parsed.schemaVersion !== SCHEMA_VERSION) {
          return { ok: false, error: `Schema mismatch. Expected v${SCHEMA_VERSION}, found v${String(parsed.schemaVersion)}.` };
        }
        if (!Array.isArray(parsed.customers) || !Array.isArray(parsed.pets) || !Array.isArray(parsed.products) || !Array.isArray(parsed.invoices)) {
          return { ok: false, error: 'Backup file is missing required data collections.' };
        }
        commit(parsed as PersistedDatabase);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Could not parse JSON backup file.' };
      }
    },

    resetDemoData: () => {
      const fresh = createSeedDatabase(new Date());
      saveDatabase(fresh);
      set(fresh as Partial<PetCareStore>);
    },
  };
});
