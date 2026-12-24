export type UserRole = 'owner' | 'groomer' | 'receptionist' | 'stock_clerk' | 'cashier';

export type ModuleKey =
  | 'dashboard'
  | 'customers'
  | 'appointments'
  | 'packages'
  | 'inventory'
  | 'billing'
  | 'groomingNotes'
  | 'reports'
  | 'settings';

export type PermissionAction = 'view' | 'create' | 'edit' | 'approve' | 'archive' | 'export';

export type PetSpecies = 'Dog' | 'Cat' | 'Bird' | 'Rabbit' | 'Small Pet';

export type AppointmentStatus =
  | 'scheduled'
  | 'checked_in'
  | 'in_progress'
  | 'ready'
  | 'collected'
  | 'cancelled'
  | 'no_show';

export type ProductCategory =
  | 'Food'
  | 'Treats'
  | 'Grooming Supply'
  | 'Hygiene'
  | 'Accessories'
  | 'Toys'
  | 'Supplements'
  | 'Litter & Bedding';

export type StockMovementType =
  | 'purchase_receive'
  | 'sale'
  | 'consumable_use'
  | 'reserve'
  | 'release_reserve'
  | 'damage'
  | 'return_restock'
  | 'transfer_out'
  | 'transfer_in'
  | 'adjustment';

export type InvoiceStatus = 'draft' | 'posted' | 'partial' | 'paid' | 'voided' | 'refunded';

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'bank_transfer' | 'membership_credit';

export type MembershipTier = 'none' | 'silver' | 'gold' | 'platinum';

export interface Branch {
  id: string;
  code: string;
  name: string;
  city: string;
  address: string;
  phone: string;
  isMain: boolean;
  active: boolean;
}

export interface StaffMember {
  id: string;
  code: string;
  name: string;
  role: UserRole;
  branchId: string;
  phone: string;
  email: string;
  specialty?: string;
  active: boolean;
}

export interface Customer {
  id: string;
  refId: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  branchId: string;
  membershipTier: MembershipTier;
  membershipExpiry?: string; // ISO date YYYY-MM-DD
  loyaltyPoints: number;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PetProfile {
  id: string;
  refId: string;
  customerId: string;
  name: string;
  species: PetSpecies;
  breed: string;
  age: string; // e.g., "3 yrs 2 mos"
  weightKg?: number;
  gender: 'Male' | 'Female' | 'Unknown';
  coatType: string;
  groomingPreferences: string;
  documentedRestrictions: string; // non-medical handling/allergy restrictions only
  consentSigned: boolean;
  consentDate?: string;
  avatarColor: string;
  notes: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ServicePackage {
  id: string;
  refId: string;
  serviceCode: string;
  name: string;
  speciesEligibility: PetSpecies[];
  durationMinutes: number;
  price: number;
  combination: string[]; // included services list
  description: string;
  suggestedConsumables: Array<{ productId: string; qty: number }>;
  active: boolean;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GroomingAppointment {
  id: string;
  refId: string;
  branchId: string;
  customerId: string;
  petId: string;
  servicePackageId: string;
  serviceNameSnapshot: string;
  groomerId: string;
  startTime: string; // ISO datetime
  endTime: string;   // ISO datetime
  durationMinutes: number;
  priceSnapshot: number;
  status: AppointmentStatus;
  notes: string;
  checkedInAt?: string;
  startedAt?: string;
  readyAt?: string;
  collectedAt?: string;
  cancelledReason?: string;
  invoiceId?: string;
  groomingNoteId?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductStockByBranch {
  available: number;
  reserved: number;
  damaged: number;
  sold: number;
}

export interface RetailProduct {
  id: string;
  refId: string;
  sku: string;
  barcode: string;
  name: string;
  category: ProductCategory;
  brand: string;
  unit: string; // e.g., "Pack", "Bottle", "Can", "Piece"
  batch: string;
  expiryDate?: string; // ISO date YYYY-MM-DD
  costPrice: number;
  price: number; // retail selling price INR
  taxPercent: number;
  reorderLevel: number;
  isConsumable: boolean;
  supplierName: string;
  branchStock: Record<string, ProductStockByBranch>;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryMovement {
  id: string;
  refId: string;
  productId: string;
  branchId: string;
  type: StockMovementType;
  qtyDelta: number; // signed change to available (or relevant bucket noted)
  bucket: 'available' | 'reserved' | 'damaged' | 'sold';
  unitCost?: number;
  referenceEntityType?: 'appointment' | 'invoice' | 'grooming_note' | 'purchase' | 'transfer' | 'manual';
  referenceEntityId?: string;
  referenceLabel?: string;
  note: string;
  performedBy: string;
  createdAt: string;
}

export interface InvoiceLineItem {
  id: string;
  type: 'service' | 'product';
  itemId: string;
  nameSnapshot: string;
  skuOrCode?: string;
  quantity: number;
  rate: number;
  discountAmount: number;
  taxPercent: number;
}

export interface PaymentRecord {
  id: string;
  date: string;
  amount: number; // negative for refund
  method: PaymentMethod;
  reference: string;
  isDeposit?: boolean;
  isRefund?: boolean;
  note: string;
  recordedBy: string;
}

export interface Invoice {
  id: string;
  refId: string;
  branchId: string;
  customerId: string;
  appointmentId?: string;
  lineItems: InvoiceLineItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
  depositAmount: number;
  paidAmount: number;
  balanceDue: number;
  status: InvoiceStatus;
  membershipBenefitNote?: string;
  membershipExpirySnapshot?: string;
  payments: PaymentRecord[];
  issueDate: string; // ISO date
  dueDate: string;   // ISO date
  notes: string;
  voidReason?: string;
  stockDeducted: boolean;
  remindersSent: Array<{ sentAt: string; channel: 'SMS' | 'WhatsApp' | 'Email'; message: string; simulated: true }>;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface GroomingChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface GroomingNoteConsumable {
  productId: string;
  productNameSnapshot: string;
  qty: number;
  unit: string;
}

export interface GroomingNote {
  id: string;
  refId: string;
  appointmentId: string;
  petId: string;
  branchId: string;
  assignedStaffId: string;
  checklist: GroomingChecklistItem[];
  beforeNote: string;
  afterNote: string;
  consumables: GroomingNoteConsumable[];
  consumablesDeducted: boolean;
  issueFlag: boolean;
  issueSummary?: string;
  status: 'draft' | 'completed';
  completedAt?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: UserRole;
  module: ModuleKey;
  action: string;
  entityType: string;
  entityId?: string;
  entityRef?: string;
  summary: string;
  branchId?: string;
}

export interface BusinessSettings {
  companyName: string;
  productName: string;
  tagline: string;
  gstinDemo: string;
  phone: string;
  email: string;
  website: string;
  address: string;
  currencySymbol: string;
  dateFormat: 'dd/MM/yyyy' | 'dd MMM yyyy' | 'yyyy-MM-dd';
  defaultTaxPercent: number;
  invoicePrefix: string;
  petPrefix: string;
  customerPrefix: string;
  appointmentPrefix: string;
  groomingNotePrefix: string;
  movementPrefix: string;
  operatingHoursStart: string; // "09:00"
  operatingHoursEnd: string;   // "20:00"
  weeklyOffDay: string;
  holidays: string[];
  enableLowStockAlerts: boolean;
  enableExpiryAlerts: boolean;
  expiryAlertDays: number;
  enableOverduePickupAlerts: boolean;
  overdueGraceMinutes: number;
  membershipDiscounts: Record<MembershipTier, number>; // percentage discount
  demoNoticeAccepted: boolean;
}

export interface AppPreferences {
  theme: 'light' | 'dark';
  activeRole: UserRole;
  activeBranchId: string; // 'all' or branch id
  sidebarCollapsed: boolean;
  language: 'en-IN' | 'en-GB';
}

export interface NotificationItem {
  id: string;
  type: 'low_stock' | 'expiry' | 'overdue_pickup' | 'reminder' | 'info';
  title: string;
  message: string;
  linkTo: string;
  severity: 'info' | 'warning' | 'danger';
  read: boolean;
  createdAt: string;
}

export interface PersistedDatabase {
  schemaVersion: number;
  lastSeededAt: string;
  branches: Branch[];
  staff: StaffMember[];
  customers: Customer[];
  pets: PetProfile[];
  packages: ServicePackage[];
  appointments: GroomingAppointment[];
  products: RetailProduct[];
  movements: InventoryMovement[];
  invoices: Invoice[];
  groomingNotes: GroomingNote[];
  activityLog: ActivityLogEntry[];
  settings: BusinessSettings;
  preferences: AppPreferences;
}
