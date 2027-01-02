<script lang="ts">
  import { createPromotionPayment } from '$lib/api';
  import { formatBdt } from '$lib/format';
  import { PROMOTION_TIERS } from '$lib/payments';
  import type { Listing, Payment } from '$lib/types';
  import Icon from './Icon.svelte';

  let { listings, oncreated }: { listings: Listing[]; oncreated?: () => void } = $props();

  const published = $derived(listings.filter((listing) => listing.status === 'published'));
  let selectedId = $state('');
  let tierDays = $state('30');
  let busy = $state(false);
  let error = $state('');
  let result = $state<{ payment: Payment; redirect_url: string } | null>(null);

  const selectedTier = $derived(
    PROMOTION_TIERS.find((tier) => String(tier.days) === tierDays) ?? PROMOTION_TIERS[1]!
  );

  $effect(() => {
    if (!published.some((listing) => listing.id === selectedId)) {
      selectedId = published[0]?.id ?? '';
    }
  });

  async function createPayment() {
    if (!selectedId) return;
    busy = true;
    error = '';
    result = null;
    try {
      result = await createPromotionPayment(selectedId, selectedTier.amount_bdt);
      oncreated?.();
    } catch (err) {
      error = err instanceof Error ? err.message : 'Could not create the promotion payment.';
    } finally {
      busy = false;
    }
  }
</script>

<section class="card promotion-panel" aria-labelledby="promotion-title">
  <div class="promotion-head">
    <span class="promotion-icon"><Icon name="tag" size={21} /></span>
    <div>
      <h2 id="promotion-title">Promote a listing</h2>
      <p class="muted">Choose a demo duration and price tier for featured placement.</p>
    </div>
  </div>

  {#if published.length === 0}
    <div class="promotion-empty">
      <p>No published listings are available to promote yet.</p>
      <a href="/owner/new" class="btn btn-primary btn-sm">Add a listing</a>
    </div>
  {:else}
    <form
      class="promotion-form"
      onsubmit={(event) => {
        event.preventDefault();
        void createPayment();
      }}
    >
      <div class="field">
        <label class="label" for="promote-listing">Listing to promote</label>
        <select id="promote-listing" class="select" bind:value={selectedId}>
          {#each published as listing (listing.id)}
            <option value={listing.id}>{listing.title}</option>
          {/each}
        </select>
      </div>
      <div class="field">
        <label class="label" for="promote-tier">Promotion tier</label>
        <select id="promote-tier" class="select" bind:value={tierDays}>
          {#each PROMOTION_TIERS as tier (tier.days)}
            <option value={String(tier.days)}>
              {tier.label} · {formatBdt(tier.amount_bdt)}
            </option>
          {/each}
        </select>
      </div>
      <button type="submit" class="btn btn-accent" disabled={busy || !selectedId}>
        <Icon name="credit-card" size={17} />
        {busy ? 'Creating payment…' : 'Create promotion payment'}
      </button>
    </form>
    <p class="duration-note">
      The current API activates a paid promotion for 30 days. Duration choices are demo pricing
      until the API accepts a duration.
    </p>
  {/if}

  {#if error}
    <p class="form-error" role="alert">{error}</p>
  {/if}

  {#if result}
    <div class="payment-created" aria-live="polite">
      <div>
        <strong>Payment created: {result.payment.status}</strong>
        <p>{formatBdt(result.payment.amount_bdt)} · {result.payment.tran_id}</p>
      </div>
      <a
        href={result.redirect_url}
        class="btn btn-primary btn-sm"
        target={result.redirect_url.startsWith('http') ? '_blank' : undefined}
        rel={result.redirect_url.startsWith('http') ? 'noreferrer' : undefined}
      >
        Continue to secure checkout
        <Icon name="arrow" size={15} />
      </a>
    </div>
  {/if}
</section>

<style>
  .promotion-panel {
    padding: 24px;
    margin-bottom: 32px;
    background: linear-gradient(135deg, #ffffff 0%, #f2f8f4 100%);
  }

  .promotion-head {
    display: flex;
    align-items: flex-start;
    gap: 13px;
    margin-bottom: 18px;
  }

  .promotion-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    border-radius: 14px;
    background: var(--tint);
    color: var(--primary);
  }

  .promotion-head h2 {
    color: var(--primary);
    font-size: 20px;
  }

  .promotion-head p {
    margin-top: 3px;
    font-size: 13px;
  }

  .promotion-form {
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(180px, 1fr) auto;
    gap: 14px;
    align-items: end;
  }

  .duration-note {
    margin-top: 12px;
    color: var(--secondary);
    font-size: 12px;
    line-height: 1.5;
  }

  .form-error {
    margin-top: 12px;
    color: #ba1a1a;
    font-size: 13px;
  }

  .payment-created {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-top: 18px;
    padding: 15px;
    border: 1px solid var(--border);
    border-radius: var(--radius-control);
    background: var(--card);
    flex-wrap: wrap;
  }

  .payment-created strong {
    color: var(--primary);
    font-size: 14px;
  }

  .payment-created p {
    margin-top: 3px;
    color: var(--secondary);
    font-size: 12px;
  }

  .promotion-empty {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    color: var(--secondary);
    font-size: 14px;
    flex-wrap: wrap;
  }

  @media (max-width: 900px) {
    .promotion-form {
      grid-template-columns: 1fr 1fr;
    }

    .promotion-form button {
      grid-column: 1 / -1;
    }
  }

  @media (max-width: 640px) {
    .promotion-panel {
      padding: 18px;
    }

    .promotion-form {
      grid-template-columns: 1fr;
    }

    .promotion-form button {
      grid-column: auto;
    }
  }
</style>
