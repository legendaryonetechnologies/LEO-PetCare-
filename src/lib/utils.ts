import { format, parseISO, isValid, differenceInMinutes } from 'date-fns';
import type { BusinessSettings, InvoiceLineItem, ProductStockByBranch, RetailProduct } from '@/types';

export function roundINR(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

export function formatINR(amount: number, symbol = '₹'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(safe));
  return `${safe < 0 ? '-' : ''}${symbol}${formatted}`;
}

export function formatDateDisplay(
  dateStr?: string,
  pattern: BusinessSettings['dateFormat'] = 'dd MMM yyyy',
): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, pattern);
}

export function formatDateTimeDisplay(dateStr?: string): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, 'dd MMM yyyy, hh:mm a');
}

export function formatTimeDisplay(dateStr?: string): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(parsed, 'hh:mm a');
}

export function generateId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function nextRefId(prefix: string, existingRefs: string[]): string {
  let maxNum = 100;
  const regex = new RegExp(`^${prefix}-(\\d+)$`);
  for (const ref of existingRefs) {
    const match = ref.match(regex);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `${prefix}-${String(maxNum + 1).padStart(4, '0')}`;
}

export function calculateInvoiceTotals(
  lineItems: InvoiceLineItem[],
  membershipDiscountPercent = 0,
): {
  subtotal: number;
  lineDiscountTotal: number;
  membershipDiscountAmount: number;
  discountTotal: number;
  taxTotal: number;
  grandTotal: number;
} {
  let subtotal = 0;
  let lineDiscountTotal = 0;
  let taxableAfterLine = 0;
  let taxTotal = 0;

  for (const item of lineItems) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const rate = Math.max(0, Number(item.rate) || 0);
    const lineGross = roundINR(qty * rate);
    const lineDisc = Math.min(lineGross, Math.max(0, Number(item.discountAmount) || 0));
    const lineNet = roundINR(lineGross - lineDisc);
    subtotal = roundINR(subtotal + lineGross);
    lineDiscountTotal = roundINR(lineDiscountTotal + lineDisc);
    taxableAfterLine = roundINR(taxableAfterLine + lineNet);
  }

  const membershipDiscountAmount = roundINR(
    (taxableAfterLine * Math.max(0, Math.min(50, membershipDiscountPercent))) / 100,
  );
  const ratio = taxableAfterLine > 0 ? (taxableAfterLine - membershipDiscountAmount) / taxableAfterLine : 1;

  for (const item of lineItems) {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const rate = Math.max(0, Number(item.rate) || 0);
    const lineGross = roundINR(qty * rate);
    const lineDisc = Math.min(lineGross, Math.max(0, Number(item.discountAmount) || 0));
    const lineNet = roundINR(lineGross - lineDisc);
    const discountedNet = roundINR(lineNet * ratio);
    const itemTax = roundINR((discountedNet * Math.max(0, Number(item.taxPercent) || 0)) / 100);
    taxTotal = roundINR(taxTotal + itemTax);
  }

  const discountTotal = roundINR(lineDiscountTotal + membershipDiscountAmount);
  const grandTotal = roundINR(Math.max(0, subtotal - discountTotal + taxTotal));

  return {
    subtotal,
    lineDiscountTotal,
    membershipDiscountAmount,
    discountTotal,
    taxTotal,
    grandTotal,
  };
}

export function getBranchStock(product: RetailProduct, branchId: string): ProductStockByBranch {
  if (branchId === 'all') {
    return Object.values(product.branchStock).reduce<ProductStockByBranch>(
      (acc, cur) => ({
        available: acc.available + (cur?.available ?? 0),
        reserved: acc.reserved + (cur?.reserved ?? 0),
        damaged: acc.damaged + (cur?.damaged ?? 0),
        sold: acc.sold + (cur?.sold ?? 0),
      }),
      { available: 0, reserved: 0, damaged: 0, sold: 0 },
    );
  }
  return product.branchStock[branchId] ?? { available: 0, reserved: 0, damaged: 0, sold: 0 };
}

export function hasTimeOverlap(
  aStartIso: string,
  aEndIso: string,
  bStartIso: string,
  bEndIso: string,
): boolean {
  const aStart = new Date(aStartIso).getTime();
  const aEnd = new Date(aEndIso).getTime();
  const bStart = new Date(bStartIso).getTime();
  const bEnd = new Date(bEndIso).getTime();
  if (Number.isNaN(aStart) || Number.isNaN(aEnd) || Number.isNaN(bStart) || Number.isNaN(bEnd)) {
    return false;
  }
  return aStart < bEnd && bStart < aEnd;
}

export function validateIndianPhone(phone: string): boolean {
  const digits = phone.replace(/[^\d]/g, '');
  return digits.length === 10 || (digits.length === 12 && digits.startsWith('91'));
}

export function validateEmail(email: string): boolean {
  if (!email.trim()) return true; // optional in some forms
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function computeDurationMinutes(startIso: string, endIso: string): number {
  const s = parseISO(startIso);
  const e = parseISO(endIso);
  if (!isValid(s) || !isValid(e)) return 0;
  return Math.max(0, differenceInMinutes(e, s));
}

export function csvEscape(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
