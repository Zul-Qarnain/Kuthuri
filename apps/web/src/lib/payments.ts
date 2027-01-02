export interface PromotionTier {
  days: number;
  amount_bdt: number;
  label: string;
}

/**
 * Web-side demo pricing choices. The current API has no duration field and
 * activates a paid promotion for 30 days; PromotionPanel says so explicitly.
 */
export const PROMOTION_TIERS: PromotionTier[] = [
  { days: 7, amount_bdt: 499, label: '7-day boost' },
  { days: 30, amount_bdt: 1490, label: '30-day promotion' },
  { days: 60, amount_bdt: 2490, label: '60-day priority' }
];

export function paymentStatusLabel(status: string): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}
