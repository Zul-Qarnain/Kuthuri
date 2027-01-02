import type { Listing } from './types';

/** ৳ with en-IN (lakh/crore style) digit grouping, e.g. 45000 -> "৳45,000" */
export function formatBdt(n: number): string {
  return `৳${Math.round(n).toLocaleString('en-IN')}`;
}

function trimNumber(n: number, decimals: number): string {
  const fixed = n.toFixed(decimals);
  return fixed.replace(/\.?0+$/, '');
}

/**
 * Human price for a listing:
 * - rent  -> "৳45,000/month"
 * - sale  -> "৳1.85 crore" (>= 1 crore), "৳85 lakh" (>= 1 lakh), else grouped ৳
 */
export function formatPrice(listing: Pick<Listing, 'kind' | 'price_bdt'>): string {
  const { kind, price_bdt } = listing;
  if (kind === 'rent') return `${formatBdt(price_bdt)}/month`;
  if (price_bdt >= 10000000) return `৳${trimNumber(price_bdt / 10000000, 2)} crore`;
  if (price_bdt >= 100000) return `৳${trimNumber(price_bdt / 100000, 1)} lakh`;
  return formatBdt(price_bdt);
}

/** Short price for map pins, e.g. 45000 -> "৳45k", 18500000 -> "৳1.85cr" */
export function formatPriceShort(price: number, kind: Listing['kind']): string {
  if (kind === 'rent') {
    if (price >= 100000) return `৳${trimNumber(price / 100000, 1)}L`;
    return `৳${Math.round(price / 1000)}k`;
  }
  if (price >= 10000000) return `৳${trimNumber(price / 10000000, 2)}cr`;
  if (price >= 100000) return `৳${trimNumber(price / 100000, 1)}L`;
  return formatBdt(price);
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function timeAgo(iso: string): string {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

/** Initials for avatar circles, e.g. "Farhana Rahman" -> "FR" */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('');
}

/** Capitalize the first letter, e.g. "customer" -> "Customer" */
export function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
