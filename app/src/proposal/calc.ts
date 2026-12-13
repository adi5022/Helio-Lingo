import type { Customer } from './schema';

/** Half-up to 2 decimals for non-negative amounts, immune to cases like 1.005. */
export const round2 = (x: number) => Math.round(Number(`${x.toFixed(8)}e2`)) / 100;

export function calculate(customer: Customer) {
  const lines = customer.services
    .filter((s) => customer.hasBattery || s.serviceId !== 'battery_inspection')
    .map((s) => ({ ...s, lineTotal: round2(s.quantity * s.unitPrice) }));
  const subtotal = round2(lines.reduce((sum, l) => sum + l.lineTotal, 0));
  const discount = round2((subtotal * customer.discountPercent) / 100);
  const tax = round2(((subtotal - discount) * customer.taxPercent) / 100);
  const total = round2(subtotal - discount + tax);
  return { lines, subtotal, discount, tax, total };
}
