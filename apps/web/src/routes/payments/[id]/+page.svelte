<script lang="ts">
  import { page } from '$app/state';
  import { getPayment } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { formatBdt, formatDateTime } from '$lib/format';
  import { paymentStatusLabel } from '$lib/payments';
  import Icon from '$lib/components/Icon.svelte';
  import type { Payment } from '$lib/types';

  let payment = $state<Payment | null>(null);
  let loading = $state(true);
  let error = $state('');

  const paymentId = $derived(page.params.id);

  $effect(() => {
    const id = paymentId;
    if (!id) return;
    loading = true;
    error = '';
    void getPayment(id)
      .then((result) => {
        payment = result;
      })
      .catch((err) => {
        error = err instanceof Error ? err.message : 'Could not load this payment.';
      })
      .finally(() => {
        loading = false;
      });
  });
</script>

<svelte:head>
  <title>Payment status — Kuthuri</title>
</svelte:head>

<div class="container page">
  {#if loading}
    <div class="state-box" aria-label="Loading payment">
      <span class="spinner"></span>
      <p class="muted">Loading payment…</p>
    </div>
  {:else if error || !payment}
    <div class="state-box" role="alert">
      <h3>Payment unavailable</h3>
      <p>{error || 'Payment not found.'}</p>
      <a href={auth.dashboardPath} class="btn btn-primary">Back to dashboard</a>
    </div>
  {:else}
    <article class="payment-status card">
      <span class="status-icon"><Icon name="credit-card" size={28} /></span>
      <p class="kicker">Promotion payment</p>
      <h1>{paymentStatusLabel(payment.status)}</h1>
      <p class="amount">{formatBdt(payment.amount_bdt)} <span>{payment.currency}</span></p>
      <p class="muted">
        {payment.status === 'paid'
          ? 'Your listing promotion is active.'
          : payment.status === 'pending' || payment.status === 'processing'
            ? 'Complete checkout to activate the promotion.'
            : 'This payment did not complete. You can try another promotion.'}
      </p>

      <dl class="payment-details">
        <div><dt>Transaction</dt><dd>{payment.tran_id}</dd></div>
        <div><dt>Listing</dt><dd><a href="/listings/{payment.listing_id}">View listing</a></dd></div>
        <div><dt>Created</dt><dd>{formatDateTime(payment.created_at)}</dd></div>
        {#if payment.paid_at}<div><dt>Paid</dt><dd>{formatDateTime(payment.paid_at)}</dd></div>{/if}
      </dl>

      <div class="status-actions">
        <a href={auth.dashboardPath} class="btn btn-primary">Back to dashboard</a>
        <a href="/owner#payments" class="btn btn-outline">Payment history</a>
      </div>
    </article>
  {/if}
</div>

<style>
  .page {
    max-width: 760px;
    padding-top: 36px;
    padding-bottom: 24px;
  }

  .payment-status {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 42px;
    text-align: center;
  }

  .status-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 64px;
    height: 64px;
    margin-bottom: 18px;
    border-radius: 20px;
    background: var(--tint);
    color: var(--primary);
  }

  .kicker {
    color: var(--secondary);
    font-size: 13px;
  }

  h1 {
    margin-top: 4px;
    color: var(--primary);
    font-size: 30px;
  }

  .amount {
    margin-top: 14px;
    color: var(--primary);
    font-size: 32px;
    font-weight: 800;
  }

  .amount span {
    font-size: 14px;
    font-weight: 600;
  }

  .payment-status > .muted {
    max-width: 480px;
    margin-top: 10px;
    font-size: 14px;
  }

  .payment-details {
    width: 100%;
    margin: 28px 0;
    border-top: 1px solid var(--border);
  }

  .payment-details div {
    display: flex;
    justify-content: space-between;
    gap: 18px;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
    text-align: left;
  }

  dt {
    color: var(--secondary);
    font-size: 13px;
  }

  dd {
    margin: 0;
    font-size: 13px;
    font-weight: 700;
    text-align: right;
    overflow-wrap: anywhere;
  }

  .status-actions {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    justify-content: center;
  }

  @media (max-width: 640px) {
    .payment-status {
      padding: 28px 20px;
    }

    h1 {
      font-size: 25px;
    }
  }
</style>
