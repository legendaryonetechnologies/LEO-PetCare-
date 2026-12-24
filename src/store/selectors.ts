import { differenceInDays, differenceInMinutes, isAfter, isToday, parseISO, startOfDay } from 'date-fns';
import { getBranchStock, roundINR } from '@/lib/utils';
import type {
  GroomingAppointment,
  Invoice,
  NotificationItem,
  PersistedDatabase,
  RetailProduct,
} from '@/types';

export function filterByBranch<T extends { branchId: string }>(items: T[], branchId: string): T[] {
  if (branchId === 'all') return items;
  return items.filter((item) => item.branchId === branchId);
}

export function getLowStockProducts(db: PersistedDatabase, branchId: string): RetailProduct[] {
  return db.products.filter((p) => {
    if (p.archived) return false;
    const stock = getBranchStock(p, branchId);
    const threshold = branchId === 'all' ? p.reorderLevel * Math.max(1, db.branches.filter((b) => b.active).length - 1) : p.reorderLevel;
    return stock.available <= threshold;
  });
}

export function getExpiringProducts(db: PersistedDatabase, daysWindow?: number): RetailProduct[] {
  const window = daysWindow ?? db.settings.expiryAlertDays;
  const today = startOfDay(new Date());
  return db.products.filter((p) => {
    if (p.archived || !p.expiryDate) return false;
    const exp = parseISO(p.expiryDate);
    const diff = differenceInDays(exp, today);
    return diff <= window;
  });
}

export function getUpcomingAppointments(db: PersistedDatabase, branchId: string): GroomingAppointment[] {
  const now = new Date();
  return filterByBranch(db.appointments, branchId)
    .filter((a) => !a.archived && ['scheduled', 'checked_in', 'in_progress'].includes(a.status))
    .filter((a) => isAfter(parseISO(a.endTime), now) || isToday(parseISO(a.startTime)))
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
}

export function getOverduePickups(db: PersistedDatabase, branchId: string): GroomingAppointment[] {
  const now = new Date();
  const grace = db.settings.overdueGraceMinutes;
  return filterByBranch(db.appointments, branchId)
    .filter((a) => !a.archived && a.status === 'ready')
    .filter((a) => {
      const readyAt = a.readyAt ? parseISO(a.readyAt) : parseISO(a.endTime);
      return differenceInMinutes(now, readyAt) > grace;
    })
    .sort((a, b) => new Date(a.readyAt ?? a.endTime).getTime() - new Date(b.readyAt ?? b.endTime).getTime());
}

export function getRepeatCustomersCount(db: PersistedDatabase, branchId: string): number {
  const counts = new Map<string, number>();
  const appts = filterByBranch(db.appointments, branchId).filter((a) => !a.archived && a.status !== 'cancelled');
  const invs = filterByBranch(db.invoices, branchId).filter((i) => !i.archived && i.status !== 'voided');

  for (const a of appts) counts.set(a.customerId, (counts.get(a.customerId) ?? 0) + 1);
  for (const i of invs) {
    if (!i.appointmentId) {
      counts.set(i.customerId, (counts.get(i.customerId) ?? 0) + 1);
    }
  }
  let repeat = 0;
  for (const [, total] of counts) {
    if (total >= 2) repeat++;
  }
  return repeat;
}

export function getRetailSalesSummary(invoices: Invoice[]): {
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  retailRevenue: number;
  serviceRevenue: number;
} {
  let totalBilled = 0;
  let totalCollected = 0;
  let totalOutstanding = 0;
  let retailRevenue = 0;
  let serviceRevenue = 0;

  for (const inv of invoices) {
    if (inv.archived || inv.status === 'voided' || inv.status === 'draft') continue;
    totalBilled = roundINR(totalBilled + inv.grandTotal);
    totalCollected = roundINR(totalCollected + inv.paidAmount);
    totalOutstanding = roundINR(totalOutstanding + inv.balanceDue);
    for (const li of inv.lineItems) {
      const gross = roundINR(li.quantity * li.rate - li.discountAmount);
      if (li.type === 'product') retailRevenue = roundINR(retailRevenue + gross);
      else serviceRevenue = roundINR(serviceRevenue + gross);
    }
  }

  return { totalBilled, totalCollected, totalOutstanding, retailRevenue, serviceRevenue };
}

export function computeNotifications(db: PersistedDatabase): NotificationItem[] {
  const notifications: NotificationItem[] = [];
  const branchId = db.preferences.activeBranchId;

  if (db.settings.enableOverduePickupAlerts) {
    const overdue = getOverduePickups(db, branchId);
    for (const apt of overdue.slice(0, 3)) {
      const pet = db.pets.find((p) => p.id === apt.petId);
      notifications.push({
        id: `notif_overdue_${apt.id}`,
        type: 'overdue_pickup',
        title: `Overdue Pickup: ${pet?.name ?? apt.refId}`,
        message: `${apt.refId} (${apt.serviceNameSnapshot}) is ready and waiting for owner collection.`,
        linkTo: `/appointments?highlight=${apt.id}`,
        severity: 'danger',
        read: false,
        createdAt: apt.readyAt ?? apt.endTime,
      });
    }
  }

  if (db.settings.enableLowStockAlerts) {
    const low = getLowStockProducts(db, branchId);
    if (low.length > 0) {
      notifications.push({
        id: `notif_low_stock`,
        type: 'low_stock',
        title: `${low.length} Low Stock SKU${low.length > 1 ? 's' : ''}`,
        message: low.slice(0, 3).map((p) => p.sku).join(', ') + (low.length > 3 ? '…' : ''),
        linkTo: '/inventory?filter=low_stock',
        severity: 'warning',
        read: false,
        createdAt: new Date().toISOString(),
      });
    }
  }

  if (db.settings.enableExpiryAlerts) {
    const expiring = getExpiringProducts(db);
    if (expiring.length > 0) {
      notifications.push({
        id: `notif_expiry`,
        type: 'expiry',
        title: `${expiring.length} Batch${expiring.length > 1 ? 'es' : ''} Expiring Soon`,
        message: `Within ${db.settings.expiryAlertDays} days: ${expiring.slice(0, 2).map((p) => p.name).join(', ')}`,
        linkTo: '/inventory?filter=expiring',
        severity: 'warning',
        read: false,
        createdAt: new Date().toISOString(),
      });
    }
  }

  const expiringMembers = db.customers.filter((c) => {
    if (c.archived || !c.membershipExpiry || c.membershipTier === 'none') return false;
    const days = differenceInDays(parseISO(c.membershipExpiry), startOfDay(new Date()));
    return days <= 30;
  });
  if (expiringMembers.length > 0) {
    notifications.push({
      id: 'notif_members',
      type: 'reminder',
      title: `${expiringMembers.length} Membership Renewal${expiringMembers.length > 1 ? 's' : ''}`,
      message: `${expiringMembers[0].name} and others expire within 30 days.`,
      linkTo: '/billing',
      severity: 'info',
      read: false,
      createdAt: new Date().toISOString(),
    });
  }

  return notifications;
}
