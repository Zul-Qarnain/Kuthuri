<script lang="ts">
  import { formatBdt, formatDateTime } from '$lib/format';
  import { paymentStatusLabel } from '$lib/payments';
  import type { Payment } from '$lib/types';
  import Icon from './Icon.svelte';

  let { payments, title = 'Payment history' }: { payments: Payment[]; title?: string } = $props();

  function statusClass(status: Payment['status']): string {
    if (status === 'paid') return 'badge-tint';
    if (status === 'failed' || status === 'cancelled') return 'badge-terracotta';
    return 'badge-accent';
  }
</script>

<section class="payment-section" aria-label={title}>
  <div class="section-head">
    <div>
      <h2>{title}</h2>
      <p>Promotion payments and their gateway status.</p>
    </div>
    <span class="chip">{payments.length} total</span>
  </div>

  {#if payments.length === 0}
    <div class="state-box">
      <span class="empty-icon"><Icon name="credit-card" size={25} /></span>
      <h3>No payments yet</h3>
      <p>Promotion payments will appear here after checkout.</p>
    </div>
  {:else}
    <div class="payment-list">
      {#each payments as payment (payment.id)}
        <a href="/payments/{payment.id}" class="payment-row card">
          <span class="payment-icon"><Icon name="credit-card" size={20} /></span>
          <span class="payment-main">
            <span class="payment-title">
              Listing promotion
              <span class="badge {statusClass(payment.status)}">{paymentStatusLabel(payment.status)}</span>
            </span>
            <span class="payment-sub">
              {payment.tran_id} · {formatDateTime(payment.created_at)}
            </span>
          </span>
          <span class="payment-amount">{formatBdt(payment.amount_bdt)}</span>
          <Icon name="arrow" size={16} />
        </a>
      {/each}
    </div>
  {/if}
</section>

<style>
  .payment-section {
    margin-bottom: 36px;
    scroll-margin-top: 90px;
  }

  .section-head h2 {
    color: var(--primary);
    font-size: 22px;
  }

  .section-head p {
    font-size: 13px;
  }

  .payment-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .payment-row {
    display: flex;
    align-items: center;
    gap: 13px;
    padding: 15px 17px;
    color: var(--ink);
    transition: transform 0.15s ease, box-shadow 0.15s ease;
  }

  .payment-row:hover {
    transform: translateY(-2px);
    box-shadow: var(--shadow);
  }

  .payment-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    flex-shrink: 0;
    border-radius: 12px;
    background: var(--tint);
    color: var(--primary);
  }

  .payment-main {
    display: flex;
    flex: 1;
    min-width: 0;
    flex-direction: column;
    gap: 4px;
  }

  .payment-title {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 14px;
    font-weight: 700;
  }

  .payment-sub {
    overflow: hidden;
    color: var(--secondary);
    font-size: 12px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .payment-amount {
    color: var(--primary);
    font-size: 15px;
    font-weight: 800;
    white-space: nowrap;
  }

  .empty-icon {
    display: inline-flex;
    margin-bottom: 12px;
    color: var(--primary);
  }

  @media (max-width: 640px) {
    .payment-row {
      flex-wrap: wrap;
    }

    .payment-amount {
      margin-left: 53px;
    }
  }
</style>
