<script lang="ts">
  import {
    createOffer,
    demoMode,
    decideOffer,
    getOffers,
    withdrawOffer
  } from '$lib/api';
  import { auth } from '$lib/auth.svelte';
  import { formatBdt, formatDateTime } from '$lib/format';
  import Icon from './Icon.svelte';
  import type { Listing, Offer, OfferStatus } from '$lib/types';

  let { listing }: { listing: Listing } = $props();

  let offers = $state<Offer[]>([]);
  let loading = $state(true);
  let error = $state('');
  let amount = $state(0);
  let message = $state('');
  let submitting = $state(false);
  let submitted = $state(false);
  let counterAmounts = $state<Record<string, number>>({});
  let busyId = $state('');

  const canManage = $derived(
    auth.isAdmin ||
      auth.user?.id === listing.owner.id ||
      ($demoMode && auth.isHomeowner)
  );
  const canOffer = $derived(
    auth.isAuthenticated && auth.hasRole('customer') && !canManage
  );

  $effect(() => {
    const listingId = listing.id;
    const userId = auth.user?.id ?? null;
    amount = listing.price_bdt;
    void load(listingId, userId);
  });

  async function load(listingId: string, _userId: string | null) {
    loading = true;
    error = '';
    try {
      offers = await getOffers(listingId);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not load offers.';
    } finally {
      loading = false;
    }
  }

  async function submitOffer() {
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      error = 'Enter a valid offer amount in BDT.';
      return;
    }
    submitting = true;
    error = '';
    submitted = false;
    try {
      await createOffer(listing.id, amount, message);
      message = '';
      submitted = true;
      await load(listing.id, auth.user?.id ?? null);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not send your offer.';
    } finally {
      submitting = false;
    }
  }

  async function decide(offer: Offer, decision: 'accept' | 'decline' | 'counter') {
    const counterAmount = counterAmounts[offer.id] ?? offer.counter_amount_bdt ?? offer.amount_bdt;
    if (decision === 'counter' && (!Number.isSafeInteger(counterAmount) || counterAmount <= 0)) {
      error = 'Enter a valid counter-offer amount.';
      return;
    }
    busyId = offer.id;
    error = '';
    try {
      await decideOffer(offer.id, decision, decision === 'counter' ? counterAmount : undefined);
      await load(listing.id, auth.user?.id ?? null);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not update the offer.';
    } finally {
      busyId = '';
    }
  }

  async function withdraw(offer: Offer) {
    busyId = offer.id;
    error = '';
    try {
      await withdrawOffer(offer.id);
      await load(listing.id, auth.user?.id ?? null);
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not withdraw the offer.';
    } finally {
      busyId = '';
    }
  }

  function statusClass(status: OfferStatus): string {
    if (status === 'accepted') return 'badge-tint';
    if (status === 'declined' || status === 'withdrawn') return 'badge-terracotta';
    return 'badge-accent';
  }
</script>

{#if listing.kind === 'sale'}
  <section class="card engagement-panel" id="offers" aria-labelledby="offers-title">
    <div class="engagement-head">
      <div>
        <h2 id="offers-title">Offers</h2>
        <p class="muted">Negotiate directly with the listing owner.</p>
      </div>
      <span class="chip">{offers.length} total</span>
    </div>

    {#if error}
      <p class="form-error" role="alert">{error}</p>
    {/if}
    {#if submitted}
      <p class="success-message" aria-live="polite">Your offer was sent.</p>
    {/if}

    {#if loading}
      <div class="offer-skeletons" aria-label="Loading offers">
        <span class="skeleton"></span><span class="skeleton"></span>
      </div>
    {:else if offers.length === 0}
      <div class="engagement-empty">
        <Icon name="tag" size={23} />
        <h3>No offers yet</h3>
        <p>Make the first offer or wait for the owner to review one.</p>
      </div>
    {:else}
      <div class="offer-list">
        {#each offers as offer (offer.id)}
          <article class="offer-item">
            <div class="offer-top">
              <div>
                <strong>{formatBdt(offer.amount_bdt)}</strong>
                {#if offer.counter_amount_bdt}
                  <span class="counter-label">Counter: {formatBdt(offer.counter_amount_bdt)}</span>
                {/if}
              </div>
              <span class="badge {statusClass(offer.status)}">{offer.status}</span>
            </div>
            {#if offer.message}<p class="offer-message">{offer.message}</p>{/if}
            <p class="offer-date">{formatDateTime(offer.created_at)} · {offer.customer_id === auth.user?.id ? 'Your offer' : 'Customer offer'}</p>

            {#if canManage && ['pending', 'countered'].includes(offer.status)}
              <div class="offer-actions owner-actions">
                <button type="button" class="btn btn-primary btn-sm" disabled={busyId === offer.id} onclick={() => decide(offer, 'accept')}>
                  Accept
                </button>
                <button type="button" class="btn btn-outline btn-sm" disabled={busyId === offer.id} onclick={() => decide(offer, 'decline')}>
                  Decline
                </button>
                <div class="counter-control">
                  <label class="label" for="counter-{offer.id}">Counter amount (BDT)</label>
                  <input
                    id="counter-{offer.id}"
                    class="input"
                    type="number"
                    min="1"
                    bind:value={counterAmounts[offer.id]}
                    placeholder={String(offer.counter_amount_bdt ?? offer.amount_bdt)}
                  />
                  <button type="button" class="btn btn-accent btn-sm" disabled={busyId === offer.id} onclick={() => decide(offer, 'counter')}>
                    Send counter
                  </button>
                </div>
              </div>
            {:else if offer.customer_id === auth.user?.id && offer.status === 'countered'}
              <div class="offer-actions">
                <button type="button" class="btn btn-primary btn-sm" disabled={busyId === offer.id} onclick={() => decide(offer, 'accept')}>
                  Accept counter
                </button>
                <button type="button" class="btn btn-outline btn-sm" disabled={busyId === offer.id} onclick={() => decide(offer, 'decline')}>
                  Decline
                </button>
              </div>
            {/if}

            {#if offer.customer_id === auth.user?.id && ['pending', 'countered'].includes(offer.status) && !canManage}
              <button type="button" class="withdraw-button" disabled={busyId === offer.id} onclick={() => withdraw(offer)}>
                Withdraw offer
              </button>
            {/if}
          </article>
        {/each}
      </div>
    {/if}

    {#if canOffer}
      <form
        class="offer-form"
        onsubmit={(event) => {
          event.preventDefault();
          void submitOffer();
        }}
      >
        <h3>Make an offer</h3>
        <div class="offer-form-grid">
          <div class="field">
            <label class="label" for="offer-amount">Your amount (BDT)</label>
            <input id="offer-amount" class="input" type="number" min="1" bind:value={amount} />
          </div>
          <div class="field">
            <label class="label" for="offer-message">Message (optional)</label>
            <input id="offer-message" class="input" type="text" bind:value={message} placeholder="Add context for the owner" />
          </div>
        </div>
        <button type="submit" class="btn btn-accent" disabled={submitting}>
          {submitting ? 'Sending…' : 'Send offer'}
        </button>
      </form>
    {:else if !auth.isAuthenticated}
      <div class="signin-prompt">
        <p>Sign in as a customer to make an offer on this sale listing.</p>
        <a href="/login" class="btn btn-outline btn-sm">Sign in</a>
      </div>
    {/if}
  </section>
{/if}

<style>
  .engagement-panel {
    padding: 28px;
    scroll-margin-top: 90px;
  }

  .engagement-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 14px;
    margin-bottom: 18px;
  }

  .engagement-head h2 {
    color: var(--primary);
    font-size: 21px;
  }

  .engagement-head p {
    margin-top: 3px;
    font-size: 13px;
  }

  .offer-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .offer-item {
    padding: 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--canvas);
  }

  .offer-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .offer-top strong {
    color: var(--primary);
    font-size: 19px;
  }

  .counter-label {
    display: block;
    margin-top: 3px;
    color: var(--terracotta);
    font-size: 12px;
    font-weight: 700;
  }

  .offer-message {
    margin-top: 9px;
    font-size: 14px;
    line-height: 1.5;
  }

  .offer-date {
    margin-top: 7px;
    color: var(--secondary);
    font-size: 12px;
  }

  .offer-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 14px;
    flex-wrap: wrap;
  }

  .counter-control {
    display: grid;
    grid-template-columns: minmax(130px, 1fr) auto;
    gap: 7px;
    align-items: end;
    width: 100%;
    margin-top: 5px;
  }

  .counter-control .label {
    grid-column: 1 / -1;
    margin-bottom: 0;
  }

  .withdraw-button {
    margin-top: 12px;
    border: none;
    background: none;
    padding: 0;
    color: var(--terracotta);
    font-size: 12px;
    font-weight: 700;
  }

  .offer-form {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 13px;
    margin-top: 22px;
    padding-top: 20px;
    border-top: 1px solid var(--border);
  }

  .offer-form h3 {
    color: var(--primary);
    font-size: 17px;
  }

  .offer-form-grid {
    display: grid;
    grid-template-columns: 1fr 1.5fr;
    gap: 12px;
    width: 100%;
  }

  .form-error {
    margin-bottom: 12px;
    color: #ba1a1a;
    font-size: 13px;
  }

  .success-message {
    margin-bottom: 12px;
    color: var(--primary);
    font-size: 13px;
    font-weight: 700;
  }

  .engagement-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 7px;
    padding: 24px 12px;
    color: var(--secondary);
    text-align: center;
  }

  .engagement-empty h3 {
    color: var(--ink);
    font-size: 16px;
  }

  .engagement-empty p {
    font-size: 13px;
  }

  .signin-prompt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-top: 20px;
    padding-top: 18px;
    border-top: 1px solid var(--border);
    color: var(--secondary);
    font-size: 13px;
    flex-wrap: wrap;
  }

  .offer-skeletons {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .skeleton {
    display: block;
    height: 80px;
    border-radius: 12px;
    background: linear-gradient(90deg, var(--sand), var(--tint), var(--sand));
    background-size: 200% 100%;
    animation: shimmer 1.4s infinite;
  }

  @keyframes shimmer {
    to { background-position: -200% 0; }
  }

  @media (max-width: 640px) {
    .engagement-panel {
      padding: 20px;
    }

    .offer-form-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
