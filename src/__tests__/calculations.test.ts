import { describe, expect, it } from 'vitest';
import { calculateInvoiceTotals, hasTimeOverlap, roundINR, validateIndianPhone } from '@/lib/utils';

describe('LEO PetCare Business Calculations', () => {
  it('computes invoice subtotal, membership discount, GST, and grand total accurately', () => {
    const res = calculateInvoiceTotals(
      [
        {
          id: 'li_1',
          type: 'service',
          itemId: 'pkg_4',
          nameSnapshot: 'Feline Plush Groom',
          quantity: 1,
          rate: 1450,
          discountAmount: 0,
          taxPercent: 18,
        },
        {
          id: 'li_2',
          type: 'product',
          itemId: 'prod_2',
          nameSnapshot: 'Cat Food 3kg',
          quantity: 1,
          rate: 1490,
          discountAmount: 0,
          taxPercent: 18,
        },
      ],
      10, // Platinum 10%
    );

    expect(res.subtotal).toBe(2940);
    expect(res.membershipDiscountAmount).toBe(294);
    expect(res.discountTotal).toBe(294);
    expect(res.taxTotal).toBe(476.28);
    expect(res.grandTotal).toBe(3122.28);
  });

  it('caps line discount at line gross and avoids negative totals', () => {
    const res = calculateInvoiceTotals(
      [
        {
          id: 'li_1',
          type: 'product',
          itemId: 'p1',
          nameSnapshot: 'Toy',
          quantity: 1,
          rate: 200,
          discountAmount: 500,
          taxPercent: 12,
        },
      ],
      0,
    );
    expect(res.subtotal).toBe(200);
    expect(res.discountTotal).toBe(200);
    expect(res.taxTotal).toBe(0);
    expect(res.grandTotal).toBe(0);
  });

  it('detects overlapping groomer appointment slots accurately', () => {
    const aStart = '2026-12-24T10:00:00.000Z';
    const aEnd = '2026-12-24T11:30:00.000Z';

    // Overlapping inside
    expect(hasTimeOverlap(aStart, aEnd, '2026-12-24T10:30:00.000Z', '2026-12-24T12:00:00.000Z')).toBe(true);
    // Back-to-back touching boundary should NOT overlap
    expect(hasTimeOverlap(aStart, aEnd, '2026-12-24T11:30:00.000Z', '2026-12-24T12:30:00.000Z')).toBe(false);
    // Separate slot
    expect(hasTimeOverlap(aStart, aEnd, '2026-12-24T14:00:00.000Z', '2026-12-24T15:00:00.000Z')).toBe(false);
  });

  it('validates Indian phone numbers and INR rounding', () => {
    expect(validateIndianPhone('98401 44512')).toBe(true);
    expect(validateIndianPhone('+91 98401 44512')).toBe(true);
    expect(validateIndianPhone('12345')).toBe(false);
    expect(roundINR(100.005)).toBe(100.01);
  });
});
