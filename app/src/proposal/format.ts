/** Deterministic formatting without Intl, identical in browsers and Hermes. No currency conversion. */
import type { Customer } from './schema';

export function formatMoney(amount: number, currency: Customer['currency']): string {
  const [whole, decimals] = amount.toFixed(2).split('.');
  // INR groups as 12,34,567; AUD as 1,234,567.
  const grouped = currency === 'INR'
    ? whole.replace(/\B(?=(\d\d)*\d{3}$)/g, ',')
    : whole.replace(/\B(?=(\d{3})+$)/g, ',');
  return `${currency === 'INR' ? '₹' : 'A$'}${grouped}.${decimals}`;
}

/** ISO yyyy-mm-dd to dd/mm/yyyy, with no time zone involved. */
export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}
