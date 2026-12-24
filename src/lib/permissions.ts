import type { ModuleKey, PermissionAction, UserRole } from '@/types';

export const ROLE_LABELS: Record<UserRole, string> = {
  owner: 'Store Owner',
  groomer: 'Groomer',
  receptionist: 'Receptionist',
  stock_clerk: 'Stock Clerk',
  cashier: 'Cashier',
};

export const ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  owner: 'Full access across branches, finances, staff, settings, and exports.',
  groomer: 'Focus on grooming appointments, pet handling notes, and consumables.',
  receptionist: 'Manages customers, pet profiles, appointment bookings, and reminders.',
  stock_clerk: 'Maintains retail catalogue, purchase receiving, transfers, and adjustments.',
  cashier: 'Handles billing, fast item lookup, payments, deposits, and memberships.',
};

const ALL_ACTIONS: PermissionAction[] = ['view', 'create', 'edit', 'approve', 'archive', 'export'];

export const PERMISSIONS_MATRIX: Record<UserRole, Record<ModuleKey, PermissionAction[]>> = {
  owner: {
    dashboard: ALL_ACTIONS,
    customers: ALL_ACTIONS,
    appointments: ALL_ACTIONS,
    packages: ALL_ACTIONS,
    inventory: ALL_ACTIONS,
    billing: ALL_ACTIONS,
    groomingNotes: ALL_ACTIONS,
    reports: ALL_ACTIONS,
    settings: ALL_ACTIONS,
  },
  groomer: {
    dashboard: ['view'],
    customers: ['view'],
    appointments: ['view', 'edit'],
    packages: ['view'],
    inventory: ['view'],
    billing: [],
    groomingNotes: ['view', 'create', 'edit', 'approve'],
    reports: ['view'],
    settings: [],
  },
  receptionist: {
    dashboard: ['view'],
    customers: ['view', 'create', 'edit', 'export'],
    appointments: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    packages: ['view'],
    inventory: ['view'],
    billing: ['view', 'create'],
    groomingNotes: ['view'],
    reports: ['view', 'export'],
    settings: [],
  },
  stock_clerk: {
    dashboard: ['view'],
    customers: [],
    appointments: [],
    packages: ['view'],
    inventory: ['view', 'create', 'edit', 'approve', 'archive', 'export'],
    billing: [],
    groomingNotes: ['view'],
    reports: ['view', 'export'],
    settings: [],
  },
  cashier: {
    dashboard: ['view'],
    customers: ['view', 'create', 'edit'],
    appointments: ['view'],
    packages: ['view'],
    inventory: ['view'],
    billing: ['view', 'create', 'edit', 'approve', 'export'],
    groomingNotes: [],
    reports: ['view', 'export'],
    settings: [],
  },
};

export function canAccess(role: UserRole, module: ModuleKey, action: PermissionAction = 'view'): boolean {
  const perms = PERMISSIONS_MATRIX[role]?.[module] ?? [];
  return perms.includes(action);
}
